#!/usr/bin/env python3
"""KI-Screener und Watchlist (A8).

Durchsucht die vorhandenen Datasets (Ticker × Timeframe) nach technischen
Kriterien (RSI, SMA-Crossover, prozentuale Veränderung, Volumen-Ausbruch)
und liefert Treffer als JSON/Markdown für Agent, CLI und UI-Watchlist.
"""

from __future__ import annotations

import json
import math
from pathlib import Path

import pine_loop

def _compare(a, b, op):
    close = math.isclose(a, b, rel_tol=1e-9, abs_tol=1e-9)
    if op in (">", "above"):
        return a > b and not close
    if op == ">=":
        return a > b or close
    if op == "<":
        return a < b and not close
    if op in ("<=", "below"):
        return a < b or close
    return False


OPS = {
    ">": lambda a, b: _compare(a, b, ">"),
    ">=": lambda a, b: _compare(a, b, ">="),
    "<": lambda a, b: _compare(a, b, "<"),
    "<=": lambda a, b: _compare(a, b, "<="),
    "above": lambda a, b: _compare(a, b, ">"),
    "below": lambda a, b: _compare(a, b, "<"),
}
SORTABLE = {"score", "rsi", "smaFast", "smaSlow", "pctChange", "volumeRatio", "close", "bars"}


class ScreenerError(Exception):
    def __init__(self, code, message, status=400):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status


def _finite(value):
    try:
        out = float(value)
    except (TypeError, ValueError):
        return None
    return out if math.isfinite(out) else None


def _int_field(obj, key, default, lo, hi):
    value = obj.get(key, default)
    if isinstance(value, bool) or not isinstance(value, int):
        if isinstance(value, float) and value.is_integer():
            value = int(value)
        else:
            raise ScreenerError("VALIDATION", f"{key} muss eine ganze Zahl sein", 400)
    if value < lo or value > hi:
        raise ScreenerError("VALIDATION", f"{key} muss zwischen {lo} und {hi} liegen", 400)
    return value


def _num_field(obj, key, default, lo=None, hi=None, exclusive_lo=False):
    value = obj.get(key, default)
    if isinstance(value, bool):
        raise ScreenerError("VALIDATION", f"{key} muss eine Zahl sein", 400)
    number = _finite(value)
    if number is None:
        raise ScreenerError("VALIDATION", f"{key} muss eine endliche Zahl sein", 400)
    if lo is not None and ((exclusive_lo and number <= lo) or (not exclusive_lo and number < lo)):
        raise ScreenerError("VALIDATION", f"{key} ist zu klein", 400)
    if hi is not None and number > hi:
        raise ScreenerError("VALIDATION", f"{key} ist zu groß", 400)
    return number


def _op_field(obj, default=None):
    op = obj.get("op", obj.get("operator", default))
    if not isinstance(op, str) or op.strip().lower() not in OPS:
        raise ScreenerError(
            "VALIDATION", "op muss einer von >, >=, <, <=, above, below sein", 400
        )
    return op.strip().lower()


def validate_criterion(item):
    if not isinstance(item, dict):
        raise ScreenerError("VALIDATION", "Kriterium muss ein JSON-Objekt sein", 400)
    typ = item.get("type")
    if typ == "rsi":
        return {
            "type": "rsi",
            "period": _int_field(item, "period", 14, 2, 500),
            "op": _op_field(item, "above"),
            "value": _num_field(item, "value", 70, 0, 100),
        }
    if typ == "sma_cross":
        fast = _int_field(item, "fast", 20, 1, 1000)
        slow = _int_field(item, "slow", 50, 2, 2000)
        if slow <= fast:
            raise ScreenerError("VALIDATION", "slow muss größer als fast sein", 400)
        direction = item.get("direction", "bullish")
        if direction not in ("bullish", "bearish", "any"):
            raise ScreenerError("VALIDATION", "direction muss bullish, bearish oder any sein", 400)
        return {
            "type": "sma_cross",
            "fast": fast,
            "slow": slow,
            "direction": direction,
            "lookback": _int_field(item, "lookback", 1, 1, 500),
        }
    if typ == "pct_change":
        return {
            "type": "pct_change",
            "bars": _int_field(item, "bars", 1, 1, 5000),
            "op": _op_field(item, ">="),
            "value": _num_field(item, "value", 0.0, -100000, 100000),
        }
    if typ == "volume_breakout":
        return {
            "type": "volume_breakout",
            "bars": _int_field(item, "bars", 20, 1, 5000),
            "multiplier": _num_field(item, "multiplier", 1.5, 0, exclusive_lo=True),
        }
    raise ScreenerError("VALIDATION", f"unbekannter Kriteriumstyp: {typ!r}", 400)


def validate_criteria(criteria):
    if isinstance(criteria, dict):
        if "all" in criteria:
            raw = criteria.get("all")
        elif "type" in criteria:
            raw = [criteria]
        else:
            raise ScreenerError("VALIDATION", "criteria muss ein Kriterium oder {all:[...]} sein", 400)
    else:
        raw = criteria
    if not isinstance(raw, list) or not raw:
        raise ScreenerError("VALIDATION", "criteria muss eine nicht leere Liste sein", 400)
    if len(raw) > 20:
        raise ScreenerError("VALIDATION", "maximal 20 Kriterien pro Screen", 400)
    return [validate_criterion(item) for item in raw]


def _closes_volumes(payload):
    bars = payload.get("bars") if isinstance(payload.get("bars"), list) else []
    closes, volumes, times = [], [], []
    for bar in bars:
        if not isinstance(bar, dict):
            closes.append(None)
            volumes.append(None)
            times.append(None)
            continue
        closes.append(_finite(bar.get("close")))
        volumes.append(_finite(bar.get("volume")))
        times.append(bar.get("time"))
    return closes, volumes, times


def _sma(values, period):
    out = [None] * len(values)
    window = 0.0
    count = 0
    for i, value in enumerate(values):
        if value is None:
            window = 0.0
            count = 0
            continue
        window += value
        count += 1
        if count > period:
            old = values[i - period]
            window -= old if old is not None else 0.0
            count = period
        if i >= period - 1 and count == period:
            # Sicherstellen, dass das gesamte Fenster endlich ist.
            chunk = values[i - period + 1:i + 1]
            if all(v is not None for v in chunk):
                out[i] = sum(chunk) / period
    return out


def calc_rsi(values, period):
    out = [None] * len(values)
    if len(values) <= period:
        return out
    gains, losses = [], []
    for i in range(1, len(values)):
        prev, cur = values[i - 1], values[i]
        if prev is None or cur is None:
            gains.append(None)
            losses.append(None)
        else:
            delta = cur - prev
            gains.append(max(delta, 0.0))
            losses.append(max(-delta, 0.0))
    start = period
    if len(gains) < start or any(g is None for g in gains[:period]) or any(l is None for l in losses[:period]):
        return out
    avg_gain = sum(gains[:period]) / period
    avg_loss = sum(losses[:period]) / period
    for i in range(start, len(gains)):
        if gains[i] is None:
            avg_gain = avg_loss = None
            continue
        if avg_gain is None:
            # Neue Berechnung nach Datenlücke starten.
            window_g = gains[i - period + 1:i + 1]
            window_l = losses[i - period + 1:i + 1]
            if any(x is None for x in window_g) or any(x is None for x in window_l):
                continue
            avg_gain = sum(window_g) / period
            avg_loss = sum(window_l) / period
        else:
            avg_gain = (avg_gain * (period - 1) + gains[i]) / period
            avg_loss = (avg_loss * (period - 1) + losses[i]) / period
        if avg_loss == 0:
            rsi = 100.0 if avg_gain > 0 else 50.0
        else:
            rs = avg_gain / avg_loss
            rsi = 100.0 - 100.0 / (1.0 + rs)
        out[i + 1] = rsi
    return out


def _cross_at(fast, slow, index):
    if index < 1 or index >= len(fast):
        return None
    f0, s0, f1, s1 = fast[index - 1], slow[index - 1], fast[index], slow[index]
    if None in (f0, s0, f1, s1):
        return None
    if f0 <= s0 and f1 > s1:
        return "bullish"
    if f0 >= s0 and f1 < s1:
        return "bearish"
    return None


def evaluate_dataset(payload, criteria):
    """Prüft alle Kriterien (AND); liefert (matched, metrics, details)."""
    criteria = validate_criteria(criteria) if not (
        isinstance(criteria, list) and all(isinstance(c, dict) and "type" in c for c in criteria)
    ) else criteria
    closes, volumes, _times = _closes_volumes(payload)
    metrics = {"close": None, "barCount": len(closes)}
    finite_closes = [c for c in closes if c is not None]
    if finite_closes:
        metrics["close"] = round(finite_closes[-1], 4)
    details = []
    matched = True
    for crit in criteria:
        typ = crit["type"]
        ok = False
        if typ == "rsi":
            values = calc_rsi(closes, crit["period"])
            current = values[-1] if values else None
            if current is None:
                matched = False
                details.append({"type": typ, "matched": False, "reason": "zu wenig Bars"})
                continue
            ok = OPS[crit["op"]](current, crit["value"])
            metrics["rsi"] = round(current, 4)
            strength = max(0.0, (current - crit["value"]) if crit["op"] in (">", ">=", "above")
                           else (crit["value"] - current)) / 10.0
            details.append({"type": typ, "matched": ok, "value": round(current, 4),
                            "op": crit["op"], "threshold": crit["value"], "strength": round(strength, 4)})
        elif typ == "sma_cross":
            fast = _sma(closes, crit["fast"])
            slow = _sma(closes, crit["slow"])
            if fast[-1] is None or slow[-1] is None:
                matched = False
                details.append({"type": typ, "matched": False, "reason": "zu wenig Bars"})
                continue
            metrics["smaFast"] = round(fast[-1], 4)
            metrics["smaSlow"] = round(slow[-1], 4)
            start = max(1, len(closes) - crit["lookback"])
            found = None
            for i in range(start, len(closes)):
                direction = _cross_at(fast, slow, i)
                if direction and (crit["direction"] == "any" or direction == crit["direction"]):
                    found = i
                    break
            ok = found is not None
            strength = abs(fast[-1] - slow[-1]) / slow[-1] * 100.0 if slow[-1] else 0.0
            details.append({"type": typ, "matched": ok, "direction": crit["direction"],
                            "lookback": crit["lookback"], "crossBar": found,
                            "strength": round(max(0.0, strength), 4)})
        elif typ == "pct_change":
            need = crit["bars"]
            if len(closes) <= need or closes[-1] is None or closes[-1 - need] is None or closes[-1 - need] == 0:
                matched = False
                details.append({"type": typ, "matched": False, "reason": "zu wenig Bars"})
                continue
            change = (closes[-1] / closes[-1 - need] - 1.0) * 100.0
            ok = OPS[crit["op"]](change, crit["value"])
            metrics["pctChange"] = round(change, 4)
            strength = max(0.0, (change - crit["value"]) if crit["op"] in (">", ">=", "above")
                           else (crit["value"] - change))
            details.append({"type": typ, "matched": ok, "value": round(change, 4),
                            "op": crit["op"], "threshold": crit["value"], "bars": need,
                            "strength": round(strength, 4)})
        elif typ == "volume_breakout":
            need = crit["bars"]
            if len(volumes) <= need or volumes[-1] is None:
                matched = False
                details.append({"type": typ, "matched": False, "reason": "zu wenig Bars"})
                continue
            window = volumes[-(need + 1):-1]
            if any(v is None for v in window) or not window:
                matched = False
                details.append({"type": typ, "matched": False, "reason": "ungültige Volumendaten"})
                continue
            avg = sum(window) / len(window)
            if avg <= 0:
                matched = False
                details.append({"type": typ, "matched": False, "reason": "Durchschnittsvolumen 0"})
                continue
            ratio = volumes[-1] / avg
            ok = ratio >= crit["multiplier"]
            metrics["volumeRatio"] = round(ratio, 4)
            strength = max(0.0, ratio - crit["multiplier"])
            details.append({"type": typ, "matched": ok, "value": round(ratio, 4),
                            "multiplier": crit["multiplier"], "bars": need,
                            "strength": round(strength, 4)})
        else:  # pragma: no cover - validate_criteria verhindert das
            matched = False
        if not ok:
            matched = False
    strengths = [d.get("strength") for d in details if isinstance(d.get("strength"), (int, float))]
    score = sum(strengths) / len(strengths) if strengths and matched else 0.0
    metrics["score"] = round(score, 4)
    return matched, metrics, details


def _sort_value(hit, sort_by):
    if sort_by == "score":
        return _finite(hit.get("score")) or 0.0
    value = (hit.get("metrics") or {}).get(sort_by)
    return _finite(value) if _finite(value) is not None else float("-inf")


def render_markdown(result):
    matches = result.get("matches") or []
    warnings = result.get("warnings") or []
    lines = [
        f"# Screener: {result.get('scanned')} Datasets geprüft, {result.get('count')} Treffer",
        "",
    ]
    if matches:
        lines.append("| # | Dataset | Symbol | TF | Close | Score | Kennzahlen |")
        lines.append("|---|---|---|---|---|---|---|")
        for i, hit in enumerate(matches, start=1):
            m = hit.get("metrics") or {}
            keys = [k for k in ("rsi", "smaFast", "smaSlow", "pctChange", "volumeRatio") if k in m]
            detail = ", ".join(f"{k}={m[k]}" for k in keys) or "–"
            lines.append(
                f"| {i} | {hit.get('id')} | {hit.get('symbol')} | {hit.get('timeframe')} | "
                f"{hit.get('close')} | {hit.get('score')} | {detail} |"
            )
    else:
        lines.append("Keine Treffer für die gewählten Kriterien.")
    if warnings:
        lines.append("")
        lines.append("## Hinweise")
        for warning in warnings:
            lines.append(f"- {warning.get('id') or 'manifest'}: {warning.get('message')}")
    return "\n".join(lines) + "\n"


def screen_datasets(base_dir, criteria, *, symbols=None, timeframes=None, sort_by="score", limit=100):
    """Screener-Kern für einen Datasets-Ordner unterhalb ``base_dir``."""
    base = Path(base_dir)
    clean_criteria = validate_criteria(criteria)
    if sort_by not in SORTABLE:
        raise ScreenerError("VALIDATION", f"sort muss einer von {', '.join(sorted(SORTABLE))} sein", 400)
    if isinstance(limit, bool) or not isinstance(limit, int) or limit < 1 or limit > 500:
        raise ScreenerError("VALIDATION", "limit muss zwischen 1 und 500 liegen", 400)

    def clean_filter(value, name):
        if value is None:
            return None
        if not isinstance(value, list) or any(not isinstance(v, str) or not v.strip() for v in value):
            raise ScreenerError("VALIDATION", f"{name} muss eine Liste von Texten sein", 400)
        return {v.strip().lower() for v in value}

    wanted_symbols = clean_filter(symbols, "symbols")
    wanted_timeframes = clean_filter(timeframes, "timeframes")
    manifest_path = base / "site" / "datasets" / "manifest.json"
    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise ScreenerError("DATASET_NOT_FOUND", f"Datasets-Manifest nicht lesbar: {exc}", 404) from exc
    if not isinstance(manifest, list):
        raise ScreenerError("DATASET_NOT_FOUND", "Datasets-Manifest ist keine Liste", 404)

    warnings, matches, scanned, skipped = [], [], 0, 0
    for entry in manifest:
        if not isinstance(entry, dict):
            warnings.append({"id": None, "message": "ungültiger Manifest-Eintrag übersprungen"})
            skipped += 1
            continue
        ident = entry.get("id")
        if not isinstance(ident, str) or not pine_loop.DATASET_RE.match(ident):
            warnings.append({"id": str(ident)[:80], "message": "ungültige Dataset-ID übersprungen"})
            skipped += 1
            continue
        symbol = str(entry.get("symbol") or "").strip()
        timeframe = str(entry.get("timeframe") or "").strip()
        if wanted_symbols is not None and symbol.lower() not in wanted_symbols:
            continue
        if wanted_timeframes is not None and timeframe.lower() not in wanted_timeframes:
            continue
        path = base / "site" / "datasets" / f"{ident}.js"
        if not path.is_file():
            warnings.append({"id": ident, "message": "Dataset-Datei fehlt – übersprungen"})
            skipped += 1
            continue
        try:
            payload = pine_loop.read_dataset_payload(path)
        except pine_loop.PineLoopError as exc:
            warnings.append({"id": ident, "message": f"Dataset nicht lesbar ({exc.code}) – übersprungen"})
            skipped += 1
            continue
        bars = payload.get("bars")
        if not isinstance(bars, list) or not bars:
            warnings.append({"id": ident, "message": "Dataset enthält keine Bars – übersprungen"})
            skipped += 1
            continue
        scanned += 1
        matched, metrics, details = evaluate_dataset(payload, clean_criteria)
        if not matched:
            continue
        meta = payload.get("meta") if isinstance(payload.get("meta"), dict) else {}
        matches.append({
            "id": ident,
            "symbol": symbol or meta.get("short") or ident,
            "timeframe": timeframe or meta.get("timeframe") or "",
            "provider": entry.get("provider") or meta.get("provider") or "",
            "label": entry.get("label") or meta.get("symbol") or ident,
            "close": metrics.get("close"),
            "score": metrics.get("score", 0.0),
            "metrics": metrics,
            "details": details,
        })

    matches.sort(key=lambda h: (-float(_sort_value(h, sort_by)), h["id"]))
    total_matches = len(matches)
    truncated = total_matches > limit
    if truncated:
        matches = matches[:limit]
    result = {
        "ok": True,
        "criteria": clean_criteria,
        "filters": {"symbols": sorted(wanted_symbols) if wanted_symbols else None,
                    "timeframes": sorted(wanted_timeframes) if wanted_timeframes else None},
        "totalDatasets": len(manifest),
        "scanned": scanned,
        "skipped": skipped,
        "count": total_matches,
        "truncated": truncated,
        "sortBy": sort_by,
        "matches": matches,
        "warnings": warnings,
    }
    result["markdown"] = render_markdown(result)
    return result
