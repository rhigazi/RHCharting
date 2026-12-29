#!/usr/bin/env python3
"""Alarm-Regelwerk und Polling-Engine (A25, Schema ``rhcharting.alerts`` v1).

- Regelmodell + Validierung (deutsche Fehlermeldungen)
- Reine Auswertung von Kurs-/Indikatorbedingungen mit Durchbruchsemantik
- Persistenz unter ``.rhcharting/alerts/`` (per ENV ``RHCHARTING_ALERTS_DIR``
  überschreibbar), atomar über Lock-Datei + ``os.replace``
- Hintergrund-Worker mit Lock gegen Doppel-Worker, Backoff und Status
- Signalzustellung an ui/chart (Ereignis-API), log (Agent-Log) und optional Telegram

Details: ``docs/rhcharting-alerts-v1.md``.
"""

from __future__ import annotations

import contextlib
import copy
import fcntl
import importlib.util
import json
import math
import os
import re
import threading
import time
from datetime import datetime, timezone

import screener
from alpaca_poll import (
    ALERT_TIMEFRAMES,
    TIMEFRAME_MAP,
    AlpacaClient,
    AlpacaError,
    iso_ts,
    parse_ts,
)

SCHEMA = "rhcharting.alerts"
SCHEMA_VERSION = 1
MAX_CONDITIONS = 20
MAX_EVENTS = 1000
CHANNELS = ("ui", "chart", "log", "telegram")
REARM_MODES = ("auto", "manual")
LOGICS = ("all", "any")
FEEDS = ("iex", "sip")
SYMBOL_RE = re.compile(r"^[A-Z][A-Z0-9.\-]{0,9}$")
RULE_ID_RE = re.compile(r"^[a-z0-9][a-z0-9_-]{1,63}$")
CONDITION_ID_RE = re.compile(r"^[A-Za-z0-9_-]{1,40}$")
CONDITION_TYPES = ("price", "pct_change", "rsi", "sma_cross", "volume_breakout")
OPS = (">", ">=", "<", "<=")
OP_ALIASES = {"above": ">", "below": "<", "up": ">", "down": "<",
              "über": ">", "unter": "<"}
DEFAULT_FEED = "iex"
DEFAULT_CHANNELS = ["ui", "chart", "log"]
BACKOFF_BASE = 2.0
BACKOFF_MAX = 300.0
MISSING_KEYS_RETRY = 30.0


class AlertError(Exception):
    def __init__(self, code, message, status=400, path="$"):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = int(status)
        self.path = path


def now_ts():
    return time.time()


def now_iso(ts=None):
    return iso_ts(now_ts() if ts is None else ts)


def alerts_dir(base_dir=".", override=None):
    raw = override or os.environ.get("RHCHARTING_ALERTS_DIR") or os.path.join(
        base_dir or ".", ".rhcharting", "alerts"
    )
    return os.path.abspath(os.path.expanduser(str(raw)))


def worker_enabled_from_env(default=True):
    raw = os.environ.get("RHCHARTING_ALERTS_WORKER")
    if raw is None or not str(raw).strip():
        return bool(default)
    return str(raw).strip().lower() not in ("0", "false", "no", "off")


def default_feed(base_dir="."):
    """Liest den Standard-Feed aus config/data.json (Fallback iex)."""
    path = os.path.join(base_dir or ".", "config", "data.json")
    try:
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
        feed = str(data.get("feed") or DEFAULT_FEED).lower()
        return feed if feed in FEEDS else DEFAULT_FEED
    except Exception:
        return DEFAULT_FEED


def _finite_number(value, message, path):
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise AlertError("VALIDATION", message, 400, path)
    number = float(value)
    if not math.isfinite(number):
        raise AlertError("VALIDATION", message, 400, path)
    return number


def _int_value(value, lo, hi, label, path):
    if isinstance(value, bool) or not isinstance(value, int):
        if isinstance(value, float) and value.is_integer():
            value = int(value)
        else:
            raise AlertError("VALIDATION", f"{label} muss eine ganze Zahl sein", 400, path)
    if value < lo or value > hi:
        raise AlertError("VALIDATION", f"{label} muss zwischen {lo} und {hi} liegen", 400, path)
    return int(value)


def _normalize_op(raw, default, path):
    if raw is None:
        raw = default
    if not isinstance(raw, str):
        raise AlertError("VALIDATION", "Operator muss ein Text sein (>, >=, <, <=)", 400, path)
    op = raw.strip().lower()
    op = OP_ALIASES.get(op, op)
    if op not in OPS:
        raise AlertError(
            "VALIDATION",
            "Operator muss einer von >, >=, <, <=, above, below sein",
            400,
            path,
        )
    return op


def _normalize_channels(raw, path="$.channels"):
    if raw is None:
        return list(DEFAULT_CHANNELS)
    if isinstance(raw, dict):
        selected = []
        for key, value in raw.items():
            if key not in CHANNELS:
                raise AlertError("VALIDATION", f"unbekannter Kanal: {key!r}", 400, f"{path}.{key}")
            if not isinstance(value, bool):
                raise AlertError("VALIDATION", f"Kanal {key!r} muss true/false sein", 400,
                                 f"{path}.{key}")
            if value:
                selected.append(key)
        raw = selected
    if not isinstance(raw, list):
        raise AlertError("VALIDATION",
                         "channels muss eine Liste oder ein Objekt mit Kanal-Schaltern sein",
                         400, path)
    seen = set()
    for item in raw:
        if not isinstance(item, str) or item not in CHANNELS:
            raise AlertError(
                "VALIDATION",
                "Kanäle müssen aus ui, chart, log, telegram gewählt werden",
                400,
                path,
            )
        if item in seen:
            raise AlertError("VALIDATION", f"Kanal {item!r} ist doppelt", 400, path)
        seen.add(item)
    return [channel for channel in CHANNELS if channel in seen]


def _validate_condition(item, index, used_ids):
    path = f"$.conditions[{index}]"
    if not isinstance(item, dict):
        raise AlertError("VALIDATION", "Bedingung muss ein JSON-Objekt sein", 400, path)
    typ = item.get("type")
    if not isinstance(typ, str) or not typ:
        raise AlertError("VALIDATION", "Bedingung hat keinen Typ", 400, f"{path}.type")
    if typ not in CONDITION_TYPES:
        raise AlertError("VALIDATION", f"unbekannter Bedingungstyp: {typ!r}", 400, f"{path}.type")
    raw_id = item.get("id")
    if raw_id is None or raw_id == "":
        n = index + 1
        cid = f"c{n}"
        while cid in used_ids:
            n += 1
            cid = f"c{n}"
    else:
        if not isinstance(raw_id, str) or not CONDITION_ID_RE.fullmatch(raw_id.strip()):
            raise AlertError(
                "VALIDATION",
                "Bedingungs-ID muss 1–40 Zeichen aus Buchstaben, Ziffern, _ und - haben",
                400,
                f"{path}.id",
            )
        cid = raw_id.strip()
        if cid in used_ids:
            raise AlertError("VALIDATION", f"doppelte Bedingungs-ID: {cid}", 400, f"{path}.id")
    used_ids.add(cid)
    base = {"id": cid, "type": typ}

    if typ == "price":
        op = _normalize_op(item.get("op", item.get("operator", item.get("direction"))),
                           None, f"{path}.op")
        if "value" not in item:
            raise AlertError("VALIDATION", "price benötigt einen Wert (value)", 400, f"{path}.value")
        value = _finite_number(item.get("value"), "value muss eine Zahl sein", f"{path}.value")
        if value <= 0:
            raise AlertError("VALIDATION", "value muss größer als 0 sein", 400, f"{path}.value")
        return {**base, "op": op, "value": value}

    if typ == "pct_change":
        op = _normalize_op(item.get("op", item.get("operator", item.get("direction"))),
                           ">=", f"{path}.op")
        value = _finite_number(item.get("value", 0.0), "value muss eine Zahl sein",
                               f"{path}.value")
        if value < -100000 or value > 100000:
            raise AlertError("VALIDATION", "value liegt außerhalb des Wertebereichs",
                             400, f"{path}.value")
        bars = _int_value(item.get("bars", 1), 1, 5000, "bars", f"{path}.bars")
        return {**base, "op": op, "value": value, "bars": bars}

    if typ == "rsi":
        op = _normalize_op(item.get("op", item.get("operator", item.get("direction"))),
                           ">", f"{path}.op")
        value = _finite_number(item.get("value", 70.0), "value muss eine Zahl sein",
                               f"{path}.value")
        if value < 0 or value > 100:
            raise AlertError("VALIDATION", "value muss zwischen 0 und 100 liegen",
                             400, f"{path}.value")
        period = _int_value(item.get("period", 14), 2, 500, "period", f"{path}.period")
        return {**base, "op": op, "value": value, "period": period}

    if typ == "sma_cross":
        fast = _int_value(item.get("fast", 20), 1, 1000, "fast", f"{path}.fast")
        slow = _int_value(item.get("slow", 50), 2, 2000, "slow", f"{path}.slow")
        if slow <= fast:
            raise AlertError("VALIDATION", "slow muss größer als fast sein", 400, f"{path}.slow")
        direction = item.get("direction", "bullish")
        if direction not in ("bullish", "bearish", "any"):
            raise AlertError(
                "VALIDATION",
                "direction muss bullish, bearish oder any sein",
                400,
                f"{path}.direction",
            )
        return {**base, "fast": fast, "slow": slow, "direction": direction}

    # volume_breakout
    bars = _int_value(item.get("bars", 20), 1, 5000, "bars", f"{path}.bars")
    multiplier = _finite_number(item.get("multiplier", 1.5), "multiplier muss eine Zahl sein",
                                f"{path}.multiplier")
    if multiplier <= 0:
        raise AlertError("VALIDATION", "multiplier muss größer als 0 sein", 400,
                         f"{path}.multiplier")
    if multiplier > 1000000:
        raise AlertError("VALIDATION", "multiplier ist zu groß", 400, f"{path}.multiplier")
    return {**base, "bars": bars, "multiplier": multiplier}


def _normalize_trigger(raw, path="$.trigger"):
    if raw is None:
        raw = {}
    if not isinstance(raw, dict):
        raise AlertError("VALIDATION", "trigger muss ein JSON-Objekt sein", 400, path)
    cooldown = _int_value(raw.get("cooldownSeconds", 0), 0, 604800, "cooldownSeconds",
                          f"{path}.cooldownSeconds")
    rearm = raw.get("rearm", "auto")
    if rearm not in REARM_MODES:
        raise AlertError("VALIDATION", "rearm muss auto oder manual sein", 400, f"{path}.rearm")
    stale = _int_value(raw.get("maxStalenessSeconds", 300), 1, 86400, "maxStalenessSeconds",
                       f"{path}.maxStalenessSeconds")
    return {"cooldownSeconds": cooldown, "rearm": rearm, "maxStalenessSeconds": stale}


def validate_rule(raw, *, existing=None, feed_default=DEFAULT_FEED):
    """Validiert und normalisiert eine Regel; wirft AlertError bei Fehlern."""
    if not isinstance(raw, dict):
        raise AlertError("VALIDATION", "Regel muss ein JSON-Objekt sein", 400, "$")
    merged = copy.deepcopy(existing) if isinstance(existing, dict) else {}
    for key, value in raw.items():
        if (key == "trigger" and isinstance(value, dict)
                and isinstance(merged.get("trigger"), dict)):
            merged["trigger"] = {**merged["trigger"], **value}
        else:
            merged[key] = value
    # Kompatible Schreibweise: Bedingungen als {"all":[...]} bzw. {"any":[...]}
    if isinstance(merged.get("conditions"), dict):
        cond_obj = merged["conditions"]
        if "all" in cond_obj and "any" in cond_obj:
            raise AlertError("VALIDATION",
                             "conditions darf nicht gleichzeitig all und any enthalten",
                             400, "$.conditions")
        if "all" in cond_obj:
            merged["conditions"] = cond_obj["all"]
            merged.setdefault("logic", "all")
        elif "any" in cond_obj:
            merged["conditions"] = cond_obj["any"]
            merged.setdefault("logic", "any")
        elif "type" in cond_obj:
            merged["conditions"] = [cond_obj]
    # Kompatible Schreibweise: Trigger-Felder auch auf oberster Ebene akzeptieren
    top_trigger = {k: merged[k] for k in
                   ("cooldownSeconds", "rearm", "maxStalenessSeconds") if k in merged}
    if top_trigger:
        trig = dict(merged.get("trigger")) if isinstance(merged.get("trigger"), dict) else {}
        for key, value in top_trigger.items():
            if key not in trig:
                trig[key] = value
        merged["trigger"] = trig

    name = merged.get("name")
    if not isinstance(name, str) or not name.strip():
        raise AlertError("VALIDATION", "name fehlt oder ist leer", 400, "$.name")
    name = name.strip()
    if len(name) > 120:
        raise AlertError("VALIDATION", "name darf höchstens 120 Zeichen haben", 400, "$.name")

    enabled = merged.get("enabled", True)
    if not isinstance(enabled, bool):
        raise AlertError("VALIDATION", "enabled muss true oder false sein", 400, "$.enabled")

    symbol = merged.get("symbol")
    if not isinstance(symbol, str):
        raise AlertError("VALIDATION", "symbol fehlt", 400, "$.symbol")
    symbol = symbol.strip().upper()
    if not SYMBOL_RE.fullmatch(symbol):
        raise AlertError(
            "VALIDATION",
            "Symbol muss ein US-Ticker sein (1–10 Zeichen: A–Z, 0–9, Punkt oder Bindestrich)",
            400,
            "$.symbol",
        )

    feed = merged.get("feed", feed_default or DEFAULT_FEED)
    if not isinstance(feed, str):
        raise AlertError("VALIDATION", "feed muss iex oder sip sein", 400, "$.feed")
    feed = feed.strip().lower()
    if feed not in FEEDS:
        raise AlertError("VALIDATION", "feed muss iex oder sip sein", 400, "$.feed")

    timeframe = merged.get("timeframe")
    if isinstance(timeframe, str):
        timeframe = timeframe.strip().lower()
    if timeframe not in ALERT_TIMEFRAMES:
        raise AlertError(
            "VALIDATION",
            "timeframe muss einer von 5m, 15m, 1h, 4h, 1d, 1w sein",
            400,
            "$.timeframe",
        )

    poll = _int_value(merged.get("pollSeconds", 60), 1, 86400, "pollSeconds", "$.pollSeconds")

    logic = merged.get("logic", "all")
    if logic not in LOGICS:
        raise AlertError("VALIDATION", "logic muss all (UND) oder any (ODER) sein",
                         400, "$.logic")

    conditions_raw = merged.get("conditions")
    if not isinstance(conditions_raw, list) or not conditions_raw:
        raise AlertError("VALIDATION", "conditions muss eine nicht leere Liste sein",
                         400, "$.conditions")
    if len(conditions_raw) > MAX_CONDITIONS:
        raise AlertError("VALIDATION", f"maximal {MAX_CONDITIONS} Bedingungen je Regel",
                         400, "$.conditions")
    used = set()
    conditions = [
        _validate_condition(item, i, used) for i, item in enumerate(conditions_raw)
    ]

    trigger = _normalize_trigger(merged.get("trigger"))
    channels = _normalize_channels(merged.get("channels"))

    out = {
        "name": name,
        "enabled": enabled,
        "symbol": symbol,
        "feed": feed,
        "timeframe": timeframe,
        "pollSeconds": poll,
        "logic": logic,
        "conditions": conditions,
        "trigger": trigger,
        "channels": channels,
    }
    if isinstance(merged.get("id"), str) and merged["id"].strip():
        rule_id = merged["id"].strip()
        if not RULE_ID_RE.fullmatch(rule_id):
            raise AlertError(
                "VALIDATION",
                "Regel-ID muss 2–64 Zeichen (klein: a–z, 0–9, _ und -) haben",
                400,
                "$.id",
            )
        out["id"] = rule_id
    return out


# ---------------------------------------------------------------------------
# Reine Auswertung


def _finite(value):
    if isinstance(value, bool):
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if math.isfinite(number) else None


def _cmp(value, op, threshold):
    """Exakter Vergleich (kein Epsilon): Gleichheit ist deterministisch."""
    if op == ">":
        return value > threshold
    if op == ">=":
        return value >= threshold
    if op == "<":
        return value < threshold
    if op == "<=":
        return value <= threshold
    return False


def _bar_close(bar):
    if not isinstance(bar, dict):
        return None
    return _finite(bar.get("close", bar.get("c")))


def _bar_volume(bar):
    if not isinstance(bar, dict):
        return None
    return _finite(bar.get("volume", bar.get("v")))


def _bar_ts(bar):
    if not isinstance(bar, dict):
        return None
    raw = bar.get("ts")
    if raw is not None:
        try:
            return parse_ts(raw)
        except ValueError:
            return None
    raw = bar.get("t")
    if raw is not None:
        try:
            return parse_ts(raw)
        except ValueError:
            return None
    raw = bar.get("time")
    if raw is not None:
        try:
            return parse_ts(raw)
        except ValueError:
            return None
    return None


def evaluate_conditions(rule, snapshot=None, bars=None):
    """Wertet alle Bedingungen aus (rein, ohne Persistenz/Netzwerk)."""
    bars = list(bars or [])
    closes = [_bar_close(bar) for bar in bars]
    volumes = [_bar_volume(bar) for bar in bars]
    snapshot = snapshot if isinstance(snapshot, dict) else {}
    price = _finite(snapshot.get("price"))
    details = []

    for crit in rule.get("conditions") or []:
        cid = crit.get("id")
        typ = crit.get("type")
        entry = {"id": cid, "type": typ, "matched": False}
        ok = False
        if typ == "price":
            threshold = float(crit["value"])
            op = crit["op"]
            entry.update({"op": op, "threshold": threshold})
            if price is None:
                entry["reason"] = "kein aktueller Kurs"
            else:
                ok = _cmp(price, op, threshold)
                entry["value"] = price
        elif typ == "pct_change":
            need = int(crit["bars"])
            threshold = float(crit["value"])
            op = crit["op"]
            entry.update({"op": op, "threshold": threshold, "bars": need})
            if len(closes) <= need or closes[-1] is None or closes[-1 - need] is None:
                entry["reason"] = "zu wenig Bars"
            elif closes[-1 - need] == 0:
                entry["reason"] = "Vorwert ist 0"
            else:
                change = ((closes[-1] - closes[-1 - need]) / closes[-1 - need]) * 100.0
                ok = _cmp(change, op, threshold)
                entry["value"] = round(change, 6)
        elif typ == "rsi":
            period = int(crit["period"])
            threshold = float(crit["value"])
            op = crit["op"]
            entry.update({"op": op, "threshold": threshold, "period": period})
            values = screener.calc_rsi(closes, period)
            current = values[-1] if values else None
            if current is None:
                entry["reason"] = "zu wenig Bars"
            else:
                ok = _cmp(current, op, threshold)
                entry["value"] = round(current, 6)
        elif typ == "sma_cross":
            fast_n = int(crit["fast"])
            slow_n = int(crit["slow"])
            direction = crit.get("direction", "bullish")
            fast_vals = screener._sma(closes, fast_n)
            slow_vals = screener._sma(closes, slow_n)
            entry.update({"fast": fast_n, "slow": slow_n, "direction": direction})
            if len(closes) < 2 or fast_vals[-1] is None or slow_vals[-1] is None:
                entry["reason"] = "zu wenig Bars"
            elif (len(fast_vals) < 2 or fast_vals[-2] is None or slow_vals[-2] is None):
                entry["reason"] = "zu wenig Bars"
            else:
                f0, s0 = fast_vals[-2], slow_vals[-2]
                f1, s1 = fast_vals[-1], slow_vals[-1]
                cross = None
                if f0 <= s0 and f1 > s1:
                    cross = "bullish"
                elif f0 >= s0 and f1 < s1:
                    cross = "bearish"
                entry["cross"] = cross
                entry["fastValue"] = round(f1, 6)
                entry["slowValue"] = round(s1, 6)
                if direction == "any":
                    ok = cross in ("bullish", "bearish")
                else:
                    ok = cross == direction
                if cross is None:
                    entry["reason"] = "kein Crossover am letzten Bar"
        elif typ == "volume_breakout":
            need = int(crit["bars"])
            multiplier = float(crit["multiplier"])
            entry.update({"bars": need, "multiplier": multiplier})
            if len(volumes) <= need or volumes[-1] is None:
                entry["reason"] = "zu wenig Bars"
            else:
                window = volumes[-(need + 1):-1]
                if any(v is None for v in window) or not window:
                    entry["reason"] = "ungültige Volumendaten"
                else:
                    avg = sum(window) / len(window)
                    if avg <= 0:
                        entry["reason"] = "Durchschnittsvolumen 0"
                    else:
                        ratio = volumes[-1] / avg
                        ok = ratio >= multiplier
                        entry["value"] = round(ratio, 6)
        else:  # pragma: no cover - Validierung verhindert das
            entry["reason"] = "unbekannter Typ"
        entry["matched"] = bool(ok)
        details.append(entry)

    matched_flags = [d["matched"] for d in details]
    if rule.get("logic", "all") == "any":
        matched = any(matched_flags)
    else:
        matched = bool(matched_flags) and all(matched_flags)
    return {"matched": bool(matched), "details": details}


def describe_condition(crit):
    typ = crit.get("type")
    if typ == "price":
        return f"price {crit.get('op')} {crit.get('value')}"
    if typ == "pct_change":
        return (f"pct_change({crit.get('bars')}) {crit.get('op')} "
                f"{crit.get('value')}%")
    if typ == "rsi":
        return f"rsi({crit.get('period')}) {crit.get('op')} {crit.get('value')}"
    if typ == "sma_cross":
        return (f"sma_cross({crit.get('fast')}/{crit.get('slow')}) "
                f"{crit.get('direction')}")
    if typ == "volume_breakout":
        return (f"volume_breakout({crit.get('bars')}, x{crit.get('multiplier')})")
    return str(typ)


def summarize_triggered(rule, result):
    details = result.get("details") or []
    by_id = {d.get("id"): d for d in details}
    summaries = []
    matched_details = []
    for crit in rule.get("conditions") or []:
        detail = by_id.get(crit.get("id"))
        if detail and detail.get("matched"):
            summaries.append(describe_condition(crit))
            matched_details.append(detail)
    if not summaries:
        summaries = [describe_condition(c) for c in rule.get("conditions") or []]
    joiner = " OR " if rule.get("logic") == "any" else " AND "
    return joiner.join(summaries), matched_details


def infer_direction(rule, result):
    by_id = {d.get("id"): d for d in result.get("details") or []}
    for crit in rule.get("conditions") or []:
        detail = by_id.get(crit.get("id"))
        if not detail or not detail.get("matched"):
            continue
        typ = crit.get("type")
        if typ == "price":
            return "above" if crit.get("op") in (">", ">=") else "below"
        if typ == "pct_change":
            return "up" if crit.get("op") in (">", ">=") else "down"
        if typ == "rsi":
            return "above" if crit.get("op") in (">", ">=") else "below"
        if typ == "sma_cross":
            return detail.get("cross") or (
                "bearish" if crit.get("direction") == "bearish" else "bullish"
            )
        if typ == "volume_breakout":
            return "breakout"
    return "neutral"


# ---------------------------------------------------------------------------
# Persistenz


def default_rule_state():
    return {
        "wasTrue": False,
        "armed": True,
        "status": "idle",
        "lastCheckedAt": None,
        "lastCheckedTs": None,
        "nextCheckAt": None,
        "nextCheckTs": None,
        "lastError": None,
        "lastErrorCode": None,
        "lastPrice": None,
        "lastPriceAt": None,
        "lastBarTime": None,
        "lastDetails": [],
        "lastTriggeredAt": None,
        "lastTriggeredTs": None,
        "lastTriggerKey": None,
        "lastEventId": None,
        "consecutiveFailures": 0,
        "backoffUntil": None,
        "lastSuppressed": None,
    }


def default_state():
    return {
        "schema": SCHEMA,
        "schemaVersion": SCHEMA_VERSION,
        "nextRuleSeq": 1,
        "nextEventId": 1,
        "rules": [],
        "states": {},
        "events": [],
        "worker": {},
        "updatedAt": None,
    }


class AlertStore:
    def __init__(self, base_dir=".", alerts_dir_override=None, max_events=MAX_EVENTS):
        self.base_dir = os.path.abspath(base_dir or ".")
        self.dir = alerts_dir(self.base_dir, alerts_dir_override)
        self.max_events = int(max_events)
        self.state_path = os.path.join(self.dir, "state.json")
        self.lock_path = os.path.join(self.dir, "state.lock")
        self.worker_lock_path = os.path.join(self.dir, "worker.lock")

    def _ensure_dir(self):
        os.makedirs(self.dir, exist_ok=True)

    @contextlib.contextmanager
    def _state_lock(self):
        self._ensure_dir()
        with open(self.lock_path, "a+", encoding="utf-8") as handle:
            fcntl.flock(handle.fileno(), fcntl.LOCK_EX)
            try:
                yield
            finally:
                fcntl.flock(handle.fileno(), fcntl.LOCK_UN)

    def _read_unlocked(self):
        if not os.path.exists(self.state_path):
            return default_state()
        try:
            with open(self.state_path, encoding="utf-8") as f:
                data = json.load(f)
        except (OSError, json.JSONDecodeError):
            # Defekten Zustand sichern und leer starten (kein Server-Crash).
            try:
                backup = self.state_path + ".corrupt.json"
                os.replace(self.state_path, backup)
            except OSError:
                pass
            return default_state()
        if not isinstance(data, dict):
            return default_state()
        base = default_state()
        base.update(data)
        if not isinstance(base.get("rules"), list):
            base["rules"] = []
        if not isinstance(base.get("states"), dict):
            base["states"] = {}
        if not isinstance(base.get("events"), list):
            base["events"] = []
        if not isinstance(base.get("worker"), dict):
            base["worker"] = {}
        return base

    def _write_unlocked(self, data):
        self._ensure_dir()
        data["updatedAt"] = now_iso()
        tmp = f"{self.state_path}.{os.getpid()}.{threading.get_ident()}.tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
            f.write("\n")
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, self.state_path)

    def _mutate(self, fn):
        with self._state_lock():
            data = self._read_unlocked()
            result = fn(data)
            self._write_unlocked(data)
            return result

    def read(self):
        with self._state_lock():
            return copy.deepcopy(self._read_unlocked())

    def list_rules(self):
        data = self.read()
        return data.get("rules") or []

    def get_rule(self, rule_id):
        for rule in self.list_rules():
            if rule.get("id") == rule_id:
                return rule
        return None

    def add_rule(self, raw):
        normalized = validate_rule(raw, feed_default=default_feed(self.base_dir))

        def apply(data):
            requested_id = normalized.get("id")
            rules = data["rules"]
            if requested_id:
                if any(r.get("id") == requested_id for r in rules):
                    raise AlertError("VALIDATION", f"Regel-ID existiert bereits: {requested_id}",
                                     409, "$.id")
                rule_id = requested_id
            else:
                while True:
                    seq = int(data.get("nextRuleSeq") or 1)
                    data["nextRuleSeq"] = seq + 1
                    candidate = f"rule-{seq}"
                    if not any(r.get("id") == candidate for r in rules):
                        rule_id = candidate
                        break
            rule = {"id": rule_id, **normalized}
            stamp = now_iso()
            rule["createdAt"] = stamp
            rule["updatedAt"] = stamp
            rules.append(rule)
            data["states"][rule_id] = default_rule_state()
            return copy.deepcopy(rule)

        return self._mutate(apply)

    def update_rule(self, rule_id, patch):
        if not isinstance(patch, dict):
            raise AlertError("VALIDATION", "Regel muss ein JSON-Objekt sein", 400, "$")

        def apply(data):
            rules = data["rules"]
            idx = next((i for i, r in enumerate(rules) if r.get("id") == rule_id), None)
            if idx is None:
                raise AlertError("NOT_FOUND", f"Regel nicht gefunden: {rule_id}", 404, "$.id")
            existing = rules[idx]
            candidate = {**patch, "id": rule_id}
            normalized = validate_rule(candidate, existing=existing,
                                       feed_default=default_feed(self.base_dir))
            old_state = data["states"].get(rule_id) or default_rule_state()
            preserved = {}
            for key in ("lastCheckedAt", "lastCheckedTs", "nextCheckAt", "nextCheckTs",
                        "lastError", "lastErrorCode", "lastPrice", "lastPriceAt",
                        "lastBarTime", "lastDetails", "lastTriggeredAt",
                        "lastTriggeredTs", "lastTriggerKey", "lastEventId",
                        "consecutiveFailures", "backoffUntil"):
                preserved[key] = old_state.get(key)
            new_rule = {"id": rule_id, **normalized,
                        "createdAt": existing.get("createdAt"),
                        "updatedAt": now_iso()}
            rules[idx] = new_rule
            reset_keys = ("conditions", "logic", "symbol", "timeframe", "feed")
            reset = any(new_rule.get(k) != existing.get(k) for k in reset_keys)
            if reset or existing.get("trigger", {}).get("rearm") != new_rule["trigger"].get("rearm"):
                fresh = default_rule_state()
                fresh.update({k: v for k, v in preserved.items()
                              if k in ("lastCheckedAt", "lastCheckedTs", "lastPrice",
                                       "lastPriceAt", "lastTriggeredAt", "lastTriggeredTs",
                                       "lastEventId")})
                fresh["status"] = "idle" if new_rule.get("enabled", True) else "disabled"
                data["states"][rule_id] = fresh
            else:
                state = {**default_rule_state(), **old_state}
                if new_rule.get("enabled") is False:
                    state["status"] = "disabled"
                elif old_state.get("status") == "disabled":
                    state["status"] = "idle"
                data["states"][rule_id] = state
            return copy.deepcopy(new_rule)

        return self._mutate(apply)

    def remove_rule(self, rule_id):
        def apply(data):
            rules = data["rules"]
            for i, rule in enumerate(rules):
                if rule.get("id") == rule_id:
                    removed = rules.pop(i)
                    data["states"].pop(rule_id, None)
                    return copy.deepcopy(removed)
            raise AlertError("NOT_FOUND", f"Regel nicht gefunden: {rule_id}", 404, "$.id")

        return self._mutate(apply)

    def set_enabled(self, rule_id, enabled):
        if not isinstance(enabled, bool):
            raise AlertError("VALIDATION", "enabled muss true oder false sein", 400, "$.enabled")

        def apply(data):
            rule = next((r for r in data["rules"] if r.get("id") == rule_id), None)
            if rule is None:
                raise AlertError("NOT_FOUND", f"Regel nicht gefunden: {rule_id}", 404, "$.id")
            rule["enabled"] = enabled
            rule["updatedAt"] = now_iso()
            state = {**default_rule_state(), **(data["states"].get(rule_id) or {})}
            if enabled:
                state.update({"wasTrue": False, "armed": True, "status": "idle",
                              "lastError": None, "lastErrorCode": None,
                              "nextCheckAt": None, "nextCheckTs": None,
                              "backoffUntil": None, "consecutiveFailures": 0})
            else:
                state["status"] = "disabled"
                state["nextCheckAt"] = None
                state["nextCheckTs"] = None
            data["states"][rule_id] = state
            return copy.deepcopy(rule)

        return self._mutate(apply)

    def arm_rule(self, rule_id):
        def apply(data):
            rule = next((r for r in data["rules"] if r.get("id") == rule_id), None)
            if rule is None:
                raise AlertError("NOT_FOUND", f"Regel nicht gefunden: {rule_id}", 404, "$.id")
            state = {**default_rule_state(), **(data["states"].get(rule_id) or {})}
            state.update({
                "armed": True,
                "wasTrue": False,
                "status": "armed" if rule.get("enabled", True) else "disabled",
                "nextCheckAt": None,
                "nextCheckTs": None,
                "backoffUntil": None,
                "consecutiveFailures": 0,
                "lastSuppressed": None,
            })
            data["states"][rule_id] = state
            return copy.deepcopy(rule), copy.deepcopy(state)

        return self._mutate(apply)

    def events(self, after=0, limit=100, rule_id=None):
        try:
            after = int(after)
        except (TypeError, ValueError):
            raise AlertError("VALIDATION", "after muss eine ganze Zahl sein", 400, "$.after")
        try:
            limit = int(limit)
        except (TypeError, ValueError):
            raise AlertError("VALIDATION", "limit muss eine ganze Zahl sein", 400, "$.limit")
        if after < 0:
            raise AlertError("VALIDATION", "after muss >= 0 sein", 400, "$.after")
        if limit < 1:
            raise AlertError("VALIDATION", "limit muss >= 1 sein", 400, "$.limit")
        limit = min(limit, 500)
        data = self.read()
        events = sorted(
            (e for e in data.get("events") or [] if isinstance(e, dict)
             and int(e.get("id") or 0) > after
             and (rule_id is None or e.get("ruleId") == rule_id)),
            key=lambda e: int(e.get("id") or 0),
        )
        page = events[:limit]
        last_id = int(page[-1]["id"]) if page else after
        return {
            "events": copy.deepcopy(page),
            "after": after,
            "lastId": last_id,
            "nextAfter": last_id,
            "hasMore": len(events) > len(page),
        }

    def save_evaluation(self, rule_id, expected_updated_at, new_state, trigger=None):
        def apply(data):
            rule = next((r for r in data["rules"] if r.get("id") == rule_id), None)
            if rule is None:
                return {"skipped": True, "reason": "rule_missing"}
            if expected_updated_at and rule.get("updatedAt") != expected_updated_at:
                return {"skipped": True, "reason": "rule_changed"}
            state = copy.deepcopy(new_state)
            event = None
            current = data["states"].get(rule_id) or {}
            if trigger is not None and current.get("lastTriggerKey") == state.get("lastTriggerKey"):
                # Paralleler Poll hat denselben Bar/denselben Kurs bereits ausgelöst.
                return {"skipped": True, "reason": "already_triggered", "event": None}
            if trigger is not None:
                event_id = int(data.get("nextEventId") or 1)
                data["nextEventId"] = event_id + 1
                event = {"id": event_id, **copy.deepcopy(trigger)}
                state["lastEventId"] = event_id
                data["events"].append(event)
                if len(data["events"]) > self.max_events:
                    data["events"] = data["events"][-self.max_events:]
            data["states"][rule_id] = state
            return {"skipped": False, "event": copy.deepcopy(event) if event else None}

        return self._mutate(apply)

    def update_event_channels(self, event_id, updates):
        if not isinstance(updates, dict):
            return None

        def apply(data):
            for event in data.get("events") or []:
                if isinstance(event, dict) and event.get("id") == event_id:
                    channels = event.get("channels")
                    if not isinstance(channels, dict):
                        channels = {}
                        event["channels"] = channels
                    channels.update(updates)
                    return copy.deepcopy(event)
            return None

        return self._mutate(apply)

    def set_worker_info(self, fields):
        if not isinstance(fields, dict):
            return

        def apply(data):
            worker = data.get("worker") if isinstance(data.get("worker"), dict) else {}
            worker.update(fields)
            data["worker"] = worker
            return copy.deepcopy(worker)

        return self._mutate(apply)


def _worker_lock_busy(path):
    """Prüft lesend, ob ein anderer Prozess den Worker-Lock hält."""
    if not os.path.exists(path):
        return False
    try:
        with open(path, "a+", encoding="utf-8") as fh:
            try:
                fcntl.flock(fh.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
            except (BlockingIOError, OSError):
                return True
            fcntl.flock(fh.fileno(), fcntl.LOCK_UN)
            return False
    except OSError:
        return False


class WorkerLock:
    def __init__(self, path):
        self.path = path
        self._fh = None

    @property
    def held(self):
        return self._fh is not None

    def acquire(self):
        if self._fh is not None:
            return
        os.makedirs(os.path.dirname(self.path), exist_ok=True)
        fh = open(self.path, "a+", encoding="utf-8")
        try:
            fcntl.flock(fh.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        except (BlockingIOError, OSError):
            fh.close()
            raise AlertError(
                "WORKER_LOCKED",
                "Ein Alarm-Worker läuft bereits für dieses Zustandsverzeichnis.",
                409,
                "$.worker",
            )
        fh.seek(0)
        fh.truncate()
        fh.write(json.dumps({"pid": os.getpid(), "startedAt": now_iso()}))
        fh.flush()
        self._fh = fh

    def release(self):
        fh, self._fh = self._fh, None
        if fh is None:
            return
        try:
            fcntl.flock(fh.fileno(), fcntl.LOCK_UN)
        finally:
            fh.close()


# ---------------------------------------------------------------------------
# Engine


def _agent_log_path(base_dir):
    return (
        os.environ.get("RH_AGENT_LOG_FILE", "").strip()
        or os.path.join(base_dir or ".", ".rhcharting", "agent_log.jsonl")
    )


def append_agent_log(base_dir, event, **fields):
    path = _agent_log_path(base_dir)
    entry = {"at": now_iso(), "event": event, **fields}
    try:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "a", encoding="utf-8") as f:
            f.write(json.dumps(entry, ensure_ascii=False, default=str) + "\n")
    except OSError:
        pass
    return entry


class TelegramNotConfigured(Exception):
    pass


def _load_telegram_module(base_dir):
    tool_path = os.path.join(base_dir or ".", "tools", "telegram_send.py")
    if not os.path.exists(tool_path):
        tool_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "tools",
                                 "telegram_send.py")
    spec = importlib.util.spec_from_file_location("rh_alert_telegram_send", tool_path)
    if spec is None or spec.loader is None:
        raise TelegramNotConfigured("Telegram-Modul nicht verfügbar")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def send_telegram_default(base_dir, text):
    """Sendet optional per Telegram; ohne config.json bleibt der Kanal inaktiv."""
    config_path = os.path.join(base_dir or ".", "config.json")
    if not os.path.exists(config_path):
        raise TelegramNotConfigured("nicht konfiguriert")
    module = _load_telegram_module(base_dir)
    try:
        cfg = module.load_config(config_path)
    except module.ConfigError as exc:
        raise RuntimeError(f"Telegram-Konfiguration ungültig: {exc}") from exc
    module.send_message(cfg["bot_token"], cfg["chat_id"], text)


class AlertEngine:
    def __init__(self, store, *, base_dir=None, client=None, clock=None,
                 log_fn=None, telegram_sender=None, tick_interval=0.5):
        self.store = store
        self.base_dir = os.path.abspath(base_dir or store.base_dir or ".")
        self.clock = clock or now_ts
        if client is not None:
            self.client = client
        else:
            self.client = AlpacaClient(now=self.clock)
        self.log_fn = log_fn or (lambda event, **fields: append_agent_log(
            self.base_dir, event, **fields))
        self.telegram_sender = telegram_sender
        self.tick_interval = max(0.01, float(tick_interval))
        self._worker_lock = WorkerLock(store.worker_lock_path)
        self._thread = None
        self._stop = threading.Event()
        self._runtime_lock = threading.RLock()
        self._last_loop_error = None
        self._started_at = None

    # -- Worker-Lebenszyklus -------------------------------------------------

    @property
    def worker_lock_held(self):
        return self._worker_lock.held

    @property
    def running(self):
        return bool(self._thread and self._thread.is_alive())

    def start(self):
        if self.running:
            return self
        self._worker_lock.acquire()
        self._stop.clear()
        self._started_at = now_iso()
        self._last_loop_error = None
        self._thread = threading.Thread(
            target=self._loop, name="rhcharting-alerts-worker", daemon=True
        )
        self._thread.start()
        self.store.set_worker_info({"startedAt": self._started_at})
        return self

    def _loop(self):
        try:
            while not self._stop.is_set():
                try:
                    self.poll_due()
                    with self._runtime_lock:
                        self._last_loop_error = None
                except Exception as exc:  # pragma: no cover - defensiver Schutz
                    with self._runtime_lock:
                        self._last_loop_error = f"{type(exc).__name__}: {exc}"
                self._stop.wait(self.tick_interval)
        finally:
            # Läuft ggf. noch ein laufender Poll zu Ende, wird der Lock erst
            # danach freigegeben (kein Doppel-Worker in der Übergangszeit).
            if self._stop.is_set():
                self._worker_lock.release()
                try:
                    self.store.set_worker_info({"stoppedAt": now_iso()})
                except Exception:
                    pass

    def stop(self):
        self._stop.set()
        thread, self._thread = self._thread, None
        if thread is not None and thread.is_alive():
            thread.join(timeout=3.0)
            if thread.is_alive():
                # Thread gibt den Lock selbst frei, sobald der Poll endet.
                return
        self._worker_lock.release()
        try:
            self.store.set_worker_info({"stoppedAt": now_iso()})
        except Exception:
            pass

    # -- Auswertung ----------------------------------------------------------

    def _fetch_and_evaluate(self, rule, now, snapshot_cache=None, bars_cache=None):
        conditions = rule.get("conditions") or []
        has_price = any(c.get("type") == "price" for c in conditions)
        needs_bars = any(c.get("type") != "price" for c in conditions)
        snapshot = None
        bars = []
        max_stale = int(rule["trigger"]["maxStalenessSeconds"])
        if has_price:
            key = (rule["symbol"], rule["feed"])
            if snapshot_cache is not None and key in snapshot_cache:
                cached = snapshot_cache[key]
                if isinstance(cached, Exception):
                    raise cached
                snapshot = cached
            else:
                try:
                    snapshot = self.client.snapshot(rule["symbol"], rule["feed"])
                    if snapshot_cache is not None:
                        snapshot_cache[key] = snapshot
                except Exception as exc:
                    if snapshot_cache is not None:
                        snapshot_cache[key] = exc
                    raise
            if not isinstance(snapshot, dict) or _finite(snapshot.get("price")) is None:
                raise AlpacaError("NO_DATA", f"Kein gültiger Kurs für {rule['symbol']}.")
            price_ts = snapshot.get("ts")
            if price_ts is None:
                price_ts = _bar_ts(snapshot) or now
            age = now - float(price_ts)
            if age > max_stale:
                return {
                    "stale": True,
                    "reason": (f"Kurs ist veraltet ({int(max(0, age))}s alt, "
                               f"erlaubt {max_stale}s)."),
                    "price": float(snapshot["price"]),
                    "priceAt": iso_ts(float(price_ts)),
                    "bars": bars,
                    "result": None,
                    "key": None,
                }
        if needs_bars:
            bkey = (rule["symbol"], rule["timeframe"], rule["feed"])
            if bars_cache is not None and bkey in bars_cache:
                cached = bars_cache[bkey]
                if isinstance(cached, Exception):
                    raise cached
                bars = cached
            else:
                try:
                    bars = self.client.bars(rule["symbol"], rule["timeframe"],
                                            rule["feed"], limit=self._bars_limit(rule))
                    bars = list(bars or [])
                    if bars_cache is not None:
                        bars_cache[bkey] = bars
                except Exception as exc:
                    if bars_cache is not None:
                        bars_cache[bkey] = exc
                    raise
            if not bars:
                raise AlpacaError(
                    "NO_DATA",
                    f"Keine abgeschlossenen Bars für {rule['symbol']} "
                    f"({rule['timeframe']}, Feed {rule['feed']}).",
                )
            last_ts = _bar_ts(bars[-1])
            if last_ts is None:
                raise AlpacaError("BAD_RESPONSE", "Bar ohne gültigen Zeitstempel.")
            interval_s = TIMEFRAME_MAP[rule["timeframe"]][1]
            stale_limit = max(max_stale, 3 * interval_s)
            age = now - last_ts
            if age > stale_limit:
                return {
                    "stale": True,
                    "reason": (f"Bars sind veraltet (letzter Bar {int(max(0, age))}s alt, "
                               f"erlaubt {int(stale_limit)}s)."),
                    "price": _bar_close(bars[-1]),
                    "priceAt": iso_ts(last_ts),
                    "lastBarTime": iso_ts(last_ts),
                    "bars": bars,
                    "result": None,
                    "key": None,
                }
        result = evaluate_conditions(rule, snapshot=snapshot, bars=bars)
        if snapshot is not None:
            price = float(snapshot["price"])
            price_ts = float(snapshot.get("ts") or now)
        else:
            price = _bar_close(bars[-1])
            price_ts = float(_bar_ts(bars[-1]))
        if needs_bars:
            key = f"bar:{_bar_ts(bars[-1])}"
        else:
            key = f"price:{price_ts}"
        return {
            "stale": False,
            "reason": None,
            "price": price,
            "priceAt": iso_ts(price_ts),
            "priceTs": price_ts,
            "bars": bars,
            "lastBarTime": iso_ts(_bar_ts(bars[-1])) if needs_bars else None,
            "result": result,
            "key": key,
        }

    def _bars_limit(self, rule):
        need = 2
        for crit in rule.get("conditions") or []:
            typ = crit.get("type")
            if typ == "pct_change":
                need = max(need, int(crit.get("bars", 1)) + 2)
            elif typ == "rsi":
                need = max(need, int(crit.get("period", 14)) + 2)
            elif typ == "sma_cross":
                need = max(need, int(crit.get("slow", 50)) + 2)
            elif typ == "volume_breakout":
                need = max(need, int(crit.get("bars", 20)) + 2)
        return min(max(need, 20), 1000)

    def _poll_rule(self, rule, old_state, now, caches):
        state = {**default_rule_state(), **(old_state or {})}
        poll_s = int(rule["pollSeconds"])
        try:
            fetched = self._fetch_and_evaluate(
                rule, now,
                snapshot_cache=caches.get("snapshots"),
                bars_cache=caches.get("bars"),
            )
        except AlpacaError as exc:
            return self._error_state(state, rule, now, exc.code, exc.message, exc.retryable)
        except Exception as exc:  # unerwartete Fehler sichtbar machen, nicht crashen
            message = f"Interner Fehler bei der Auswertung: {type(exc).__name__}: {exc}"
            return self._error_state(state, rule, now, "INTERNAL", message, False)

        if fetched.get("stale"):
            state.update({
                "wasTrue": state.get("wasTrue", False),
                "status": "stale",
                "lastCheckedAt": now_iso(now),
                "lastCheckedTs": now,
                "nextCheckAt": now_iso(now + poll_s),
                "nextCheckTs": now + poll_s,
                "lastError": fetched["reason"],
                "lastErrorCode": "STALE",
                "lastPrice": fetched.get("price"),
                "lastPriceAt": fetched.get("priceAt"),
                "lastBarTime": fetched.get("lastBarTime"),
                "consecutiveFailures": 0,
                "backoffUntil": None,
                "lastDetails": [],
                "lastSuppressed": "stale",
            })
            return state, None

        result = fetched["result"]
        details = result["details"]
        matched = bool(result["matched"])
        state["lastCheckedAt"] = now_iso(now)
        state["lastCheckedTs"] = now
        state["nextCheckAt"] = now_iso(now + poll_s)
        state["nextCheckTs"] = now + poll_s
        state["lastError"] = None
        state["lastErrorCode"] = None
        state["lastPrice"] = fetched.get("price")
        state["lastPriceAt"] = fetched.get("priceAt")
        state["lastBarTime"] = fetched.get("lastBarTime")
        state["lastDetails"] = details
        state["consecutiveFailures"] = 0
        state["backoffUntil"] = None
        state["lastSuppressed"] = None

        prev_true = bool(state.get("wasTrue"))
        armed = state.get("armed", True) is not False
        last_ts = state.get("lastTriggeredTs")
        cooldown = int(rule["trigger"].get("cooldownSeconds") or 0)
        key = fetched.get("key")
        trigger = None
        suppressed = None
        if matched and not prev_true:
            if not armed:
                suppressed = "unarmed"
            elif last_ts is not None and cooldown > 0 and (now - float(last_ts)) < cooldown:
                suppressed = "cooldown"
            elif key is not None and state.get("lastTriggerKey") == key:
                suppressed = "same_bar"
            else:
                condition_text, matched_details = summarize_triggered(rule, result)
                trigger = {
                    "at": now_iso(now),
                    "ts": now,
                    "ruleId": rule["id"],
                    "ruleName": rule["name"],
                    "symbol": rule["symbol"],
                    "feed": rule["feed"],
                    "timeframe": rule["timeframe"],
                    "price": fetched.get("price"),
                    "direction": infer_direction(rule, result),
                    "condition": condition_text,
                    "conditions": matched_details,
                    "details": details,
                    "channels": {
                        channel: ("pending" if channel in ("log", "telegram") else "ok")
                        if channel in rule.get("channels", []) else "skipped"
                        for channel in CHANNELS
                    },
                }
                state["lastTriggeredAt"] = now_iso(now)
                state["lastTriggeredTs"] = now
                state["lastTriggerKey"] = key
                if rule["trigger"].get("rearm", "auto") == "manual":
                    state["armed"] = False
                state["status"] = "triggered"

        state["wasTrue"] = matched
        if trigger is None:
            state["lastSuppressed"] = suppressed
            if matched:
                if suppressed == "cooldown":
                    state["status"] = "cooldown"
                elif suppressed == "unarmed" or not state.get("armed", True):
                    state["status"] = "unarmed"
                elif suppressed == "same_bar":
                    state["status"] = "triggered"
                else:
                    state["status"] = "triggered" if state.get("status") == "triggered" else "ok"
            elif not state.get("armed", True):
                state["status"] = "unarmed"
            else:
                state["status"] = "ok"
        return state, trigger

    def _error_state(self, state, rule, now, code, message, retryable):
        failures = int(state.get("consecutiveFailures") or 0) + 1
        poll_s = int(rule["pollSeconds"])
        if code == "MISSING_KEYS":
            delay = max(float(poll_s), MISSING_KEYS_RETRY)
            status = "missing_keys"
        elif retryable:
            delay = min(BACKOFF_MAX, BACKOFF_BASE * (2 ** (failures - 1)))
            delay = max(delay, 0.01)
            status = "error"
        else:
            delay = float(poll_s)
            status = "no_data" if code == "NO_DATA" else "error"
        state.update({
            "status": status,
            "lastCheckedAt": now_iso(now),
            "lastCheckedTs": now,
            "lastError": message,
            "lastErrorCode": code,
            "nextCheckAt": now_iso(now + delay),
            "nextCheckTs": now + delay,
            "backoffUntil": (now + delay) if retryable else None,
            "consecutiveFailures": failures,
            "lastDetails": [],
        })
        return state, None

    def _is_due(self, rule, state, now, force=False):
        if not rule.get("enabled", True):
            return False
        if force:
            return True
        next_ts = state.get("nextCheckTs")
        if next_ts is not None and float(next_ts) > now:
            return False
        if state.get("backoffUntil") is not None and float(state["backoffUntil"]) > now:
            return False
        return True

    def poll_due(self, now=None, force=False):
        """Ein Poll-Zyklus: wertet fällige (oder alle mit force) Regeln aus."""
        clock_now = float(now if now is not None else self.clock())
        data = self.store.read()
        rules = data.get("rules") or []
        states = data.get("states") or {}
        caches = {"snapshots": {}, "bars": {}}
        results = []
        for rule in rules:
            rule_id = rule.get("id")
            old_state = states.get(rule_id) or default_rule_state()
            if not self._is_due(rule, old_state, clock_now, force=force):
                continue
            new_state, trigger = self._poll_rule(rule, old_state, clock_now, caches)
            saved = self.store.save_evaluation(
                rule_id, rule.get("updatedAt"), new_state, trigger=trigger
            )
            event = saved.get("event") if isinstance(saved, dict) else None
            if event:
                event = self._deliver(rule, event)
            results.append({
                "ruleId": rule_id,
                "status": new_state.get("status"),
                "matched": bool(new_state.get("wasTrue")),
                "triggered": bool(event),
                "eventId": event.get("id") if event else None,
                "error": new_state.get("lastError"),
                "errorCode": new_state.get("lastErrorCode"),
                "skipped": bool(saved.get("skipped")) if isinstance(saved, dict) else False,
            })
        tick_info = {
            "lastTickAt": now_iso(clock_now),
            "lastTickTs": clock_now,
            "lastTickTriggered": sum(1 for r in results if r.get("triggered")),
            "lastTickEvaluated": len(results),
        }
        self.store.set_worker_info(tick_info)
        with self._runtime_lock:
            self._last_tick = tick_info
        return {"ok": True, "at": tick_info["lastTickAt"], "results": results}

    def _deliver(self, rule, event):
        selected = set(rule.get("channels") or [])
        updates = {}
        if "log" in selected:
            try:
                self.log_fn(
                    "alert.triggered",
                    eventId=event.get("id"),
                    ruleId=event.get("ruleId"),
                    ruleName=event.get("ruleName"),
                    symbol=event.get("symbol"),
                    timeframe=event.get("timeframe"),
                    price=event.get("price"),
                    direction=event.get("direction"),
                    condition=event.get("condition"),
                )
                updates["log"] = "ok"
            except Exception as exc:
                updates["log"] = f"error: {type(exc).__name__}"
        if "telegram" in selected:
            text = (
                f"RHCharting-Alarm: {event.get('symbol')} · {event.get('ruleName')} · "
                f"Preis {event.get('price')} · {event.get('condition')}"
            )
            try:
                if self.telegram_sender is not None:
                    outcome = self.telegram_sender(text)
                    if outcome is None or outcome is True or outcome == "ok":
                        updates["telegram"] = "ok"
                    elif isinstance(outcome, str):
                        updates["telegram"] = outcome
                    else:
                        updates["telegram"] = "ok"
                else:
                    send_telegram_default(self.base_dir, text)
                    updates["telegram"] = "ok"
            except TelegramNotConfigured as exc:
                updates["telegram"] = f"skipped: {exc}"
            except Exception as exc:
                message = str(exc).strip() or type(exc).__name__
                message = re.sub(r"[0-9]{6,}:[A-Za-z0-9_-]+", "[token]", message)
                updates["telegram"] = f"error: {message[:160]}"
        if updates:
            updated = self.store.update_event_channels(event.get("id"), updates)
            if updated is not None:
                return updated
            event = {**event, "channels": {**(event.get("channels") or {}), **updates}}
        return event

    def poll_rule(self, rule_id, now=None):
        """Einmalige Auswertung einer einzelnen Regel (unabhängig von nextCheckAt)."""
        clock_now = float(now if now is not None else self.clock())
        data = self.store.read()
        rule = next((r for r in data.get("rules") or [] if r.get("id") == rule_id), None)
        if rule is None:
            raise AlertError("NOT_FOUND", f"Regel nicht gefunden: {rule_id}", 404, "$.id")
        if not rule.get("enabled", True):
            return {"ok": True, "ruleId": rule_id, "status": "disabled",
                    "matched": False, "triggered": False, "event": None,
                    "error": None, "errorCode": None}
        old_state = (data.get("states") or {}).get(rule_id) or default_rule_state()
        new_state, trigger = self._poll_rule(rule, old_state, clock_now, {})
        saved = self.store.save_evaluation(
            rule_id, rule.get("updatedAt"), new_state, trigger=trigger
        )
        event = saved.get("event") if isinstance(saved, dict) else None
        if event:
            event = self._deliver(rule, event)
        return {
            "ok": True,
            "ruleId": rule_id,
            "ruleName": rule.get("name"),
            "status": new_state.get("status"),
            "matched": bool(new_state.get("wasTrue")),
            "triggered": bool(event),
            "event": event,
            "error": new_state.get("lastError"),
            "errorCode": new_state.get("lastErrorCode"),
            "details": new_state.get("lastDetails") or [],
            "skipped": bool(saved.get("skipped")) if isinstance(saved, dict) else False,
        }

    def check_rule(self, rule_id_or_rule, now=None):
        """Trockenlauf: prüft eine Regel ohne Zustand/Ereignis zu verändern."""
        clock_now = float(now if now is not None else self.clock())
        if isinstance(rule_id_or_rule, str):
            rule = self.store.get_rule(rule_id_or_rule)
            if rule is None:
                raise AlertError("NOT_FOUND", f"Regel nicht gefunden: {rule_id_or_rule}",
                                 404, "$.id")
            state = (self.store.read().get("states") or {}).get(rule["id"]) \
                or default_rule_state()
        else:
            rule = validate_rule(rule_id_or_rule, feed_default=default_feed(self.base_dir))
            state = default_rule_state()
        base = {
            "ruleId": rule.get("id"),
            "ruleName": rule.get("name"),
            "symbol": rule.get("symbol"),
            "timeframe": rule.get("timeframe"),
            "checkedAt": now_iso(clock_now),
        }
        try:
            fetched = self._fetch_and_evaluate(rule, clock_now)
        except AlpacaError as exc:
            return {
                **base,
                "ok": True,
                "evaluated": False,
                "status": "missing_keys" if exc.code == "MISSING_KEYS" else "error",
                "matched": False,
                "wouldTrigger": False,
                "error": {"code": exc.code, "message": exc.message},
                "details": [],
            }
        except Exception as exc:
            return {
                **base,
                "ok": True,
                "evaluated": False,
                "status": "error",
                "matched": False,
                "wouldTrigger": False,
                "error": {"code": "INTERNAL",
                          "message": f"Interner Fehler bei der Auswertung: {type(exc).__name__}"},
                "details": [],
            }
        if fetched.get("stale"):
            return {
                **base,
                "ok": True,
                "evaluated": False,
                "status": "stale",
                "matched": False,
                "wouldTrigger": False,
                "error": {"code": "STALE", "message": fetched["reason"]},
                "price": fetched.get("price"),
                "priceAt": fetched.get("priceAt"),
                "details": [],
            }
        result = fetched["result"]
        armed = state.get("armed", True) is not False
        last_ts = state.get("lastTriggeredTs")
        cooldown = int(rule["trigger"].get("cooldownSeconds") or 0)
        cooldown_active = (
            last_ts is not None and cooldown > 0 and (clock_now - float(last_ts)) < cooldown
        )
        would_trigger = (
            bool(result["matched"])
            and not bool(state.get("wasTrue"))
            and armed
            and not cooldown_active
            and state.get("lastTriggerKey") != fetched.get("key")
        )
        return {
            **base,
            "ok": True,
            "evaluated": True,
            "status": "ok" if result["matched"] else "not_matched",
            "matched": bool(result["matched"]),
            "wouldTrigger": bool(would_trigger),
            "price": fetched.get("price"),
            "priceAt": fetched.get("priceAt"),
            "details": result["details"],
            "condition": summarize_triggered(rule, result)[0] if result["matched"] else None,
            "direction": infer_direction(rule, result) if result["matched"] else None,
        }

    def status(self):
        data = self.store.read()
        rules = data.get("rules") or []
        states = data.get("states") or {}
        entries = []
        for rule in rules:
            state = {**default_rule_state(), **(states.get(rule.get("id")) or {})}
            if not rule.get("enabled", True):
                status = "disabled"
            else:
                status = state.get("status") or "idle"
            entries.append({
                "id": rule.get("id"),
                "name": rule.get("name"),
                "symbol": rule.get("symbol"),
                "feed": rule.get("feed"),
                "timeframe": rule.get("timeframe"),
                "enabled": bool(rule.get("enabled", True)),
                "pollSeconds": rule.get("pollSeconds"),
                "logic": rule.get("logic"),
                "conditionCount": len(rule.get("conditions") or []),
                "channels": rule.get("channels") or [],
                "trigger": rule.get("trigger"),
                "status": status,
                "armed": state.get("armed", True) is not False,
                "matched": bool(state.get("wasTrue")),
                "lastCheckedAt": state.get("lastCheckedAt"),
                "nextCheckAt": state.get("nextCheckAt"),
                "nextCheckTs": state.get("nextCheckTs"),
                "lastError": state.get("lastError"),
                "lastErrorCode": state.get("lastErrorCode"),
                "lastErrorReason": state.get("lastError"),
                "lastPrice": state.get("lastPrice"),
                "lastPriceAt": state.get("lastPriceAt"),
                "lastBarTime": state.get("lastBarTime"),
                "lastTriggeredAt": state.get("lastTriggeredAt"),
                "lastEventId": state.get("lastEventId"),
                "consecutiveFailures": state.get("consecutiveFailures", 0),
                "backoffUntil": state.get("backoffUntil"),
            })
        worker_state = data.get("worker") or {}
        with self._runtime_lock:
            loop_error = self._last_loop_error
            started = self._started_at
        lock_active = self.worker_lock_held or _worker_lock_busy(self.store.worker_lock_path)
        worker = {
            "running": self.running,
            "lockHeld": self.worker_lock_held,
            "lockActive": bool(lock_active),
            "enabled": worker_enabled_from_env(),
            "lastTickAt": worker_state.get("lastTickAt"),
            "lastTickTs": worker_state.get("lastTickTs"),
            "lastTickEvaluated": worker_state.get("lastTickEvaluated"),
            "lastTickTriggered": worker_state.get("lastTickTriggered"),
            "startedAt": worker_state.get("startedAt") or started,
            "stoppedAt": worker_state.get("stoppedAt"),
            "loopError": loop_error,
            "tickInterval": self.tick_interval,
        }
        return {
            "ok": True,
            "schema": SCHEMA,
            "schemaVersion": SCHEMA_VERSION,
            "at": now_iso(),
            "alertsDir": self.store.dir,
            "worker": worker,
            "summary": {
                "rules": len(entries),
                "enabled": sum(1 for r in entries if r["enabled"]),
                "errors": sum(1 for r in entries if r["status"] in
                              ("error", "missing_keys", "no_data", "stale")),
                "triggeredEvents": len(data.get("events") or []),
                "lastEventId": max((int(e.get("id") or 0)
                                    for e in data.get("events") or []), default=0),
            },
            "rules": entries,
        }
