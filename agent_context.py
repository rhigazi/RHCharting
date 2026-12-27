#!/usr/bin/env python3
"""Kompakter, deterministischer Chart-Kontext (A6).

Baut aus Dataset-Payload, Workspace-State und optionalem Live-Chart-State
(getState) einen größenbegrenzten Kontext für Analyse/Prompts — als JSON
oder kompaktes Markdown. Fehlende Daten/Plugins ergeben Hinweise statt
Exceptions; Secrets werden nie aufgenommen.
"""

from __future__ import annotations

import io
import json
import math
import os
import re
import threading
from datetime import datetime, timezone
from pathlib import Path

import pine_loop
from focus_marks import clean_focus_marks

DEFAULT_LIMITS = {"bars": 20, "focusBars": 500, "drawings": 20, "trades": 10, "indicators": 20}
MAX_LIMITS = {"bars": 200, "focusBars": 1000, "drawings": 200, "trades": 100, "indicators": 50}
DATASET_RE = pine_loop.DATASET_RE
MAX_FOCUS_SCREENSHOT_BYTES = 2 * 1024 * 1024
INCLUDE_SECTIONS = ("bars", "indicators", "focusIndicators", "drawings", "trades", "plugins")
DATA_RESOURCES = (
    "bars", "indicators", "drawings", "trades", "pine", "results", "sweeps",
    "datasets", "watchlist",
)
DATA_RESOURCE_ALIASES = {"sweep": "sweeps", "result": "results", "dataset": "datasets"}
DEFAULT_DATA_LIMIT = 200
MAX_DATA_LIMIT = 2000
RESULT_NAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$")
DATA_TOOL_HINT = (
    "Daten nur bei Bedarf über Tools holen (nichts erfinden): "
    "`python3 tools/chartctl.py data bars|indicators|drawings|trades|pine|sweeps|datasets|watchlist …`, "
    "`chartctl state`, `chartctl shot --out PATH`, `chartctl screen …`, "
    "`chartctl context --include bars,indicators,drawings,trades`"
)

# Rohe Zeichnungstypen (u. a. chinesische Chart-Typen) lesbar übersetzen.
DRAWING_TYPE_LABELS = {
    "horizontal": "Horizontale Linie",
    "horizontal_line": "Horizontale Linie",
    "rectangle": "Rechteck",
    "rect": "Rechteck",
    "trendline": "Trendlinie",
    "trend_line": "Trendlinie",
    "ray": "Strahl",
    "arrow": "Pfeil",
    "channel": "Kanal",
    "fibonacci": "Fibonacci",
    "text": "Text",
    "文字": "Text",
    "趋势线": "Trendlinie",
    "矩形": "Rechteck",
    "水平线": "Horizontale Linie",
    "射线": "Strahl",
    "箭头": "Pfeil",
    "通道": "Kanal",
    "斐波那契": "Fibonacci",
    "FiboRH": "Fibonacci (FiboRH)",
    "trend channel": "Kanal",
}


def _iso_time(value):
    """Epoch-Millisekunden als UTC-ISO-Zeit (mit Millisekunden), sonst None."""
    number = _num(value)
    if number is None:
        return None
    try:
        dt = datetime.fromtimestamp(number / 1000.0, tz=timezone.utc)
    except (OverflowError, OSError, ValueError):
        return None
    return dt.strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"


def _drawing_type_label(kind):
    raw = str(kind or "").strip()
    if not raw:
        return "Zeichnung"
    return DRAWING_TYPE_LABELS.get(raw) or DRAWING_TYPE_LABELS.get(raw.lower()) or raw


class ContextError(Exception):
    def __init__(self, code, message, status=400):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status


def _num(value):
    try:
        out = float(value)
    except (TypeError, ValueError):
        return None
    return out if math.isfinite(out) else None


def _round(value, digits=4):
    value = _num(value)
    return None if value is None else round(value, digits)


def _last_finite(values):
    if not isinstance(values, (list, tuple)):
        return None
    for raw in reversed(values):
        value = _num(raw)
        if value is not None:
            return round(value, 4)
    return None


def parse_limit(value, name, default=None, maximum=None):
    default = DEFAULT_LIMITS.get(name, 20) if default is None else default
    maximum = MAX_LIMITS.get(name, 200) if maximum is None else maximum
    if value is None or value == "":
        return default
    try:
        if isinstance(value, bool):
            raise ValueError
        number = int(value)
    except (TypeError, ValueError):
        raise ContextError("VALIDATION", f"limit '{name}' muss eine ganze Zahl sein", 400)
    if number < 0 or number > maximum:
        raise ContextError("VALIDATION", f"limit '{name}' muss zwischen 0 und {maximum} liegen", 400)
    return number


def normalize_limits(raw=None):
    raw = raw if isinstance(raw, dict) else {}
    return {name: parse_limit(raw.get(name), name) for name in DEFAULT_LIMITS}


def normalize_include(raw=None):
    """Explizit angeforderte Detail-Abschnitte; Standard bleibt leer (tool-first)."""
    if raw is None or raw == "":
        return set()
    if isinstance(raw, str):
        parts = [part.strip() for part in raw.split(",") if part.strip()]
    elif isinstance(raw, (list, tuple, set)):
        parts = [str(part).strip() for part in raw if str(part).strip()]
    else:
        raise ContextError("VALIDATION", "include muss eine Komma-Liste oder Liste sein", 400)
    out = set()
    for part in parts:
        key = part.lower()
        if key in ("all", "*"):
            return set(INCLUDE_SECTIONS)
        if key in ("focusbars", "focus_bars", "focus"):
            key = "bars"
        elif key == "focusindicators":
            key = "focusIndicators"
        if key not in INCLUDE_SECTIONS:
            raise ContextError(
                "VALIDATION",
                f"Unbekannter include-Abschnitt '{part}' (erlaubt: {', '.join(INCLUDE_SECTIONS)}, all)",
                400,
            )
        out.add(key)
    return out


def parse_time_ms(value, name="time"):
    """Akzeptiert Epoch-Millisekunden oder ISO-8601 (UTC) und liefert UTC-Millisekunden."""
    if value is None or value == "":
        return None
    if isinstance(value, bool):
        raise ContextError("VALIDATION", f"{name} muss ein Zeitstempel (UTC ms oder ISO) sein", 400)
    if isinstance(value, (int, float)):
        number = float(value)
    else:
        text = str(value).strip()
        try:
            number = float(text)
        except ValueError:
            try:
                dt = datetime.fromisoformat(text.replace("Z", "+00:00"))
            except ValueError:
                raise ContextError(
                    "VALIDATION",
                    f"{name} ist kein gültiger Zeitstempel (UTC ms oder ISO-8601): {text}",
                    400,
                )
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            return int(round(dt.timestamp() * 1000))
    if not math.isfinite(number) or number <= 0:
        raise ContextError("VALIDATION", f"{name} muss > 0 sein", 400)
    return int(round(number))


def parse_int_param(value, name, default, minimum=0, maximum=MAX_DATA_LIMIT):
    if value is None or value == "":
        return default
    if isinstance(value, bool):
        raise ContextError("VALIDATION", f"{name} muss eine ganze Zahl sein", 400)
    try:
        number = int(value)
    except (TypeError, ValueError):
        raise ContextError("VALIDATION", f"{name} muss eine ganze Zahl sein", 400)
    if number < minimum or number > maximum:
        raise ContextError("VALIDATION", f"{name} muss zwischen {minimum} und {maximum} liegen", 400)
    return number


def _dataset_path(base_dir, dataset_id):
    return Path(base_dir) / "site" / "datasets" / f"{dataset_id}.js"


def _read_optional_json(path):
    try:
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
        return data if isinstance(data, dict) else None
    except (OSError, ValueError):
        return None


def _state_file(base_dir, dataset_id):
    return Path(base_dir) / "state" / f"{dataset_id}.json"


def _safe_meta(meta, dataset_id):
    keys = (
        "title", "symbol", "short", "timeframe", "intervalMs", "provider",
        "bars", "from", "to", "strategy", "smaLabels", "rsiLabel", "rsi",
        "fast", "slow", "source", "engine", "generatedAt", "levels",
        "agentStrategy",
    )
    out = {k: meta.get(k) for k in keys if k in meta}
    out["datasetId"] = dataset_id
    return out


def _compact_bar(bar):
    if not isinstance(bar, dict):
        return None
    out = {}
    for key in ("time", "open", "high", "low", "close", "volume"):
        if key in bar:
            out[key] = bar.get(key)
    return out


def _price_summary(bars):
    closes = [_num(b.get("close")) for b in bars if isinstance(b, dict)]
    closes = [c for c in closes if c is not None]
    if not closes:
        return None
    first, last = closes[0], closes[-1]
    highs = [_num(b.get("high")) for b in bars if isinstance(b, dict)]
    lows = [_num(b.get("low")) for b in bars if isinstance(b, dict)]
    highs = [x for x in highs if x is not None]
    lows = [x for x in lows if x is not None]
    out = {"firstClose": round(first, 4), "lastClose": round(last, 4)}
    if first:
        out["changePercent"] = round((last / first - 1.0) * 100.0, 2)
    if highs:
        out["high"] = round(max(highs), 4)
    if lows:
        out["low"] = round(min(lows), 4)
    if len(closes) >= 2 and closes[-2]:
        out["lastBarChangePercent"] = round((last / closes[-2] - 1.0) * 100.0, 2)
    return out


def _indicator_series(payload):
    """Indikator-Reihen (Werte index-aligned zu den Bars) aus Legacy/Generic-Datasets."""
    series = []
    if isinstance(payload.get("indicators"), list):
        for ind in payload["indicators"]:
            if not isinstance(ind, dict):
                continue
            for out in ind.get("outputs") or []:
                if not isinstance(out, dict):
                    continue
                series.append({
                    "id": ind.get("id"),
                    "label": out.get("label") or out.get("key") or ind.get("name") or ind.get("id"),
                    "pane": ind.get("pane") or "overlay",
                    "values": out.get("values") if isinstance(out.get("values"), list) else [],
                })
        return series
    sma_labels = payload.get("meta", {}).get("smaLabels") or ["SMA fast", "SMA slow"]
    sma = payload.get("pineSma") if isinstance(payload.get("pineSma"), dict) else {}
    for key, label in zip(("fast", "slow"), (sma_labels + ["SMA slow"])[:2]):
        if key in sma:
            series.append({
                "id": "PINE_SMA", "label": label, "pane": "overlay",
                "values": sma.get(key) if isinstance(sma.get(key), list) else [],
            })
    rsi = payload.get("pineRsi") if isinstance(payload.get("pineRsi"), dict) else {}
    rsi_label = payload.get("meta", {}).get("rsiLabel") or "RSI"
    for key, values in rsi.items():
        if isinstance(values, list):
            series.append({
                "id": "PINE_RSI21" if key == "rsi" else f"PINE_{str(key).upper()}",
                "label": rsi_label if key == "rsi" else str(key),
                "pane": "separate",
                "values": values,
            })
    for extra in payload.get("extraPlots") or []:
        if isinstance(extra, dict):
            series.append({
                "id": "PINE_EXTRA",
                "label": extra.get("label") or extra.get("key") or "Plot",
                "pane": "overlay",
                "values": extra.get("values") if isinstance(extra.get("values"), list) else [],
            })
    return series


def _collect_indicators(payload):
    """Aktuelle Indikatorwerte aus Legacy-Pine- und generischen Bundle-Datasets."""
    items = []
    for item in _indicator_series(payload):
        items.append({
            "id": item["id"], "label": item["label"], "pane": item["pane"],
            "latest": _last_finite(item["values"]),
        })
    return items


def _focus_indicator_stats(payload, bars, focus_bars):
    if not focus_bars:
        return []
    focus_times = {t for t in (_bar_time(b) for b in focus_bars) if t is not None}
    indices = [i for i, b in enumerate(bars) if _bar_time(b) in focus_times]
    if not indices:
        return []
    lo, hi = min(indices), max(indices)
    out = []
    for item in _indicator_series(payload):
        values = item.get("values") or []
        chunk = []
        for i in range(lo, min(hi + 1, len(values))):
            v = _num(values[i])
            if v is not None:
                chunk.append(v)
        if not chunk:
            continue
        out.append({
            "id": item["id"], "label": item["label"], "pane": item["pane"],
            "first": round(chunk[0], 4),
            "last": round(chunk[-1], 4),
            "min": round(min(chunk), 4),
            "max": round(max(chunk), 4),
            "latest": round(chunk[-1], 4),
            "samples": len(chunk),
        })
    return out


def _compact_drawing(item, index):
    if isinstance(item, (list, tuple)):
        kind = str(item[0]) if item else "drawing"
        points = [p for p in item[1:3] if isinstance(p, (list, tuple)) and len(p) >= 2]
        out = {
            "index": index,
            "ref": f"Z{index + 1}",
            "type": kind,
            "typeLabel": _drawing_type_label(kind),
        }
        if points:
            out["points"] = [
                [_round(p[0], 0), _round(p[1], 4)] for p in points
            ]
        if len(item) > 3 and isinstance(item[3], str):
            out["label"] = item[3][:120]
        if len(item) > 4 and isinstance(item[4], dict):
            meta = {}
            for key in ("color", "style", "width", "text", "label"):
                if key in item[4]:
                    meta[key] = item[4][key]
            if meta:
                out["meta"] = meta
        return out
    if isinstance(item, dict):
        kind = str(item.get("type") or item.get("kind") or "drawing")
        out = {
            "index": index,
            "ref": f"Z{index + 1}",
            "type": kind,
            "typeLabel": _drawing_type_label(kind),
        }
        for key in ("id", "points", "price", "time", "color", "label", "text"):
            if key in item:
                out[key] = item[key]
        return out
    return {"index": index, "ref": f"Z{index + 1}", "type": "unknown", "typeLabel": "Unbekannt"}


def _collect_drawings(workspace_state, limit, notes):
    raw = workspace_state.get("drawings") if isinstance(workspace_state, dict) else None
    if isinstance(raw, dict):
        items = raw.get("drawings")
    else:
        items = raw
    if not isinstance(items, list):
        items = []
    total = len(items)
    shown = items[:limit] if limit > 0 else []
    if total > len(shown):
        notes.append(f"drawings auf {len(shown)} von {total} gekürzt")
    return {"count": total, "items": [_compact_drawing(item, i) for i, item in enumerate(shown)]}


def _trade_item(item):
    if not isinstance(item, dict):
        return None
    out = {}
    for key in ("no", "kind", "type", "time", "timeLabel", "price", "qty", "profit", "profitPct", "cumProfit",
                "side", "entryTime", "exitTime", "entryPrice", "exitPrice"):
        if key in item:
            out[key] = item[key]
    return out


def _collect_trades(payload, base_dir, dataset_id, limit, notes):
    trades = payload.get("trades")
    if not isinstance(trades, list):
        trades = payload.get("tradeList") if isinstance(payload.get("tradeList"), list) else []
    total = len(trades)
    shown = trades[-limit:] if limit > 0 else []
    if total > len(shown):
        notes.append(f"trades auf die letzten {len(shown)} von {total} begrenzt")
    performance = payload.get("performance")
    if not isinstance(performance, dict) or not performance:
        performance = None
        agent = (payload.get("meta") or {}).get("agentStrategy") if isinstance(payload.get("meta"), dict) else None
        name = agent.get("name") if isinstance(agent, dict) else None
        if name:
            summary = _read_optional_json(Path(base_dir) / "results" / str(name) / dataset_id / "summary.json")
            if summary:
                performance = summary
    if performance is None:
        notes.append("keine Backtest-Kennzahlen vorhanden")
        performance = {}
    closed = sum(1 for t in trades if isinstance(t, dict) and (
        t.get("kind") == "exit" or t.get("exitTime") is not None
    ))
    return {
        "count": total,
        "closed": closed,
        "items": [x for x in (_trade_item(t) for t in shown) if x is not None],
        "performance": performance,
    }


def _collect_plugins(base_dir, workspace_state, plugin_state, notes, limit):
    plugin_state = plugin_state if isinstance(plugin_state, dict) else {}
    global_lines = plugin_state.get("globalLines")
    if global_lines is None:
        global_lines = _read_optional_json(Path(base_dir) / "state" / "_global_lines.json")
        if global_lines is None:
            notes.append("Plugin-State globalLines fehlt")
    rsi_lines = plugin_state.get("rsiLines")
    if rsi_lines is None:
        rsi_lines = _read_optional_json(Path(base_dir) / "state" / "_rsi_lines.json")
        if rsi_lines is None:
            notes.append("Plugin-State rsiLines fehlt")
    profiles = workspace_state.get("volumeProfiles") if isinstance(workspace_state, dict) else None
    profiles = profiles if isinstance(profiles, list) else []
    indicator_rows = []
    ind = workspace_state.get("indicators") if isinstance(workspace_state, dict) else None
    if isinstance(ind, dict) and isinstance(ind.get("rows"), list):
        indicator_rows = [r for r in ind.get("rows", [])[:limit] if isinstance(r, dict)]
    gl = global_lines.get("lines", []) if isinstance(global_lines, dict) else []
    rl = rsi_lines.get("lines", []) if isinstance(rsi_lines, dict) else []
    gl_limited = gl[:limit] if isinstance(gl, list) and limit > 0 else []
    rl_limited = rl[:limit] if isinstance(rl, list) and limit > 0 else []
    if isinstance(gl, list) and len(gl) > len(gl_limited):
        notes.append(f"globalLines auf {len(gl_limited)} von {len(gl)} gekürzt")
    return {
        "globalLines": gl_limited,
        "rsiLines": rl_limited,
        "volumeProfiles": profiles[:limit] if limit > 0 else [],
        "indicatorRows": indicator_rows,
        "counts": {
            "globalLines": len(gl) if isinstance(gl, list) else 0,
            "rsiLines": len(rl) if isinstance(rl, list) else 0,
            "volumeProfiles": len(profiles),
            "indicatorRows": len(ind.get("rows", [])) if isinstance(ind, dict) and isinstance(ind.get("rows"), list) else 0,
        },
        "appearanceConfigured": bool(isinstance(workspace_state, dict) and workspace_state.get("appearance")),
        "effects": workspace_state.get("effects") if isinstance(workspace_state, dict) else None,
    }


def _compact_chart_state(chart_state):
    if not isinstance(chart_state, dict):
        return None
    out = {}
    rng = chart_state.get("range")
    if isinstance(rng, dict):
        out["range"] = {k: rng.get(k) for k in ("from", "to", "bars", "count") if k in rng}
    for key in ("symbol", "interval", "lastPrice"):
        if key in chart_state:
            out[key] = chart_state.get(key)
    if isinstance(chart_state.get("indicators"), list):
        out["indicatorCount"] = len(chart_state["indicators"])
    if isinstance(chart_state.get("alerts"), list):
        out["alertCount"] = len(chart_state["alerts"])
    return out


def _finite_or_none(value):
    number = _num(value)
    return number


def _bar_time(bar):
    return _num(bar.get("time")) if isinstance(bar, dict) else None


def _bars_for_mark(mark, bars):
    if not isinstance(mark, dict):
        return []
    times = [(i, _bar_time(b)) for i, b in enumerate(bars) if _bar_time(b) is not None]
    if not times:
        return []
    if mark.get("kind") == "pin":
        target = _num(mark.get("time"))
        if target is None:
            return []
        exact = [b for i, b in enumerate(bars) if _bar_time(b) == target]
        if exact:
            return exact[:1]
        idx, _ = min(times, key=lambda pair: abs(pair[1] - target))
        return [bars[idx]]
    if mark.get("kind") == "rect":
        t1, t2 = _num(mark.get("t1")), _num(mark.get("t2"))
        if t1 is None or t2 is None:
            return []
        lo, hi = min(t1, t2), max(t1, t2)
        return [b for b in bars if _bar_time(b) is not None and lo <= _bar_time(b) <= hi]
    return []


def _focus_intervals(marks):
    """Zeitintervalle des Fokus: Rechtecke plus Spanne zwischen >=2 Pins."""
    intervals = []
    pins = []
    for mark in marks:
        if mark.get("kind") == "rect":
            intervals.append((min(mark["t1"], mark["t2"]), max(mark["t1"], mark["t2"]), False))
        elif mark.get("kind") == "pin":
            pins.append(mark["time"])
    if len(pins) >= 2:
        intervals.append((min(pins), max(pins), False))
    else:
        for t in pins:
            intervals.append((t, t, True))
    return intervals


def _focus_bars_for_marks(marks, bars):
    """Alle Bars im markierten Fokus: Rechtecke und Spanne zwischen Pins."""
    intervals = _focus_intervals(marks)
    if not intervals:
        return []
    times = [t for t in (_bar_time(b) for b in bars) if t is not None]
    out = []
    for bar in bars:
        t = _bar_time(bar)
        if t is None:
            continue
        matched = False
        for lo, hi, exact in intervals:
            if exact:
                if t == lo:
                    matched = True
                    break
            elif lo <= t <= hi:
                matched = True
                break
        if not matched and len([m for m in marks if m.get("kind") == "pin"]) == 1:
            # Ein einzelner Pin: nächstgelegener Bar, falls Zeit nicht exakt passt.
            mark = next(m for m in marks if m.get("kind") == "pin")
            nearest = min(range(len(bars)), key=lambda i: abs((_bar_time(bars[i]) or 0) - mark["time"]))
            if bars[nearest] is bar:
                matched = True
        if matched:
            out.append(bar)
    return out


def _collect_focus_marks(marks, dataset_id, bars, bar_budget, notes, include_bars=False):
    out = []
    remaining = max(0, int(bar_budget))
    pin_count = sum(1 for m in marks if m.get("kind") == "pin")
    span_bars = _focus_bars_for_marks(marks, bars) if pin_count >= 2 else None
    for i, mark in enumerate(marks):
        item = {
            "number": i + 1,
            "id": mark["id"],
            "datasetId": dataset_id,
            "kind": mark["kind"],
            "note": mark.get("note") or "",
        }
        if mark["kind"] == "pin":
            item["time"] = mark["time"]
            item["timeIso"] = _iso_time(mark["time"])
            item["price"] = mark["price"]
            item["from"] = mark["time"]
            item["to"] = mark["time"]
            item["fromIso"] = item["timeIso"]
            item["toIso"] = item["timeIso"]
        else:
            item["t1"] = mark["t1"]
            item["t2"] = mark["t2"]
            item["t1Iso"] = _iso_time(mark["t1"])
            item["t2Iso"] = _iso_time(mark["t2"])
            item["p1"] = mark["p1"]
            item["p2"] = mark["p2"]
            item["from"] = min(mark["t1"], mark["t2"])
            item["to"] = max(mark["t1"], mark["t2"])
            item["fromIso"] = _iso_time(item["from"])
            item["toIso"] = _iso_time(item["to"])
        mark_bars = _bars_for_mark(mark, bars)
        if span_bars:
            # Zwei oder mehr Pins definieren eine gemeinsame Spanne.
            mark_bars = span_bars
        shown = []
        if include_bars:
            shown = mark_bars[:remaining] if remaining > 0 else []
            if len(mark_bars) > len(shown):
                notes.append(f"Fokus-Bars von #{i + 1} auf {len(shown)} von {len(mark_bars)} gekürzt")
            remaining -= len(shown)
        item["bars"] = [x for x in (_compact_bar(b) for b in shown) if x is not None] if include_bars else []
        item["barCount"] = len(mark_bars)
        item["summary"] = _price_summary(mark_bars) if mark_bars else None
        out.append(item)
    return out


def focus_boxes_from_marks(marks, *, time_min, time_max, price_min, price_max,
                           width, height, pad_ratio=0.0):
    """Projiziert Fokus-Markierungen auf Pixel-Boxen im Screenshot."""
    t_min, t_max = _num(time_min), _num(time_max)
    p_min, p_max = _num(price_min), _num(price_max)
    w, h = _num(width), _num(height)
    if None in (t_min, t_max, p_min, p_max, w, h) or w <= 0 or h <= 0:
        return []
    if t_max <= t_min:
        t_max = t_min + 1.0
    if p_max <= p_min:
        p_max = p_min + 1.0

    def px_time(t):
        return (float(t) - t_min) / (t_max - t_min) * w

    def px_price(p):
        return (p_max - float(p)) / (p_max - p_min) * h

    min_box = max(8.0, min(w, h) * 0.04)
    boxes = []
    for mark in marks:
        if mark.get("kind") == "pin":
            cx, cy = px_time(mark["time"]), px_price(mark["price"])
            half_w = max(w * 0.08, min_box)
            half_h = max(h * 0.12, min_box)
            box = [cx - half_w, cy - half_h, cx + half_w, cy + half_h]
        elif mark.get("kind") == "rect":
            xs = [px_time(mark["t1"]), px_time(mark["t2"])]
            ys = [px_price(mark["p1"]), px_price(mark["p2"])]
            left, right = min(xs), max(xs)
            top, bottom = min(ys), max(ys)
            if right - left < min_box:
                mid = (left + right) / 2
                left, right = mid - min_box / 2, mid + min_box / 2
            if bottom - top < min_box:
                mid = (top + bottom) / 2
                top, bottom = mid - min_box / 2, mid + min_box / 2
            box = [left, top, right, bottom]
        else:
            continue
        if pad_ratio:
            pad_x = w * pad_ratio
            pad_y = h * pad_ratio
            box = [box[0] - pad_x, box[1] - pad_y, box[2] + pad_x, box[3] + pad_y]
        box = [
            max(0.0, min(float(w), box[0])),
            max(0.0, min(float(h), box[1])),
            max(0.0, min(float(w), box[2])),
            max(0.0, min(float(h), box[3])),
        ]
        if box[2] - box[0] >= 1 and box[3] - box[1] >= 1:
            boxes.append(box)
    return boxes


def _image_size(path):
    try:
        from PIL import Image
    except Exception:
        return None, "Bildzuschnitt nicht verfügbar (Pillow fehlt)"
    try:
        with Image.open(path) as img:
            width, height = img.size
        if width <= 0 or height <= 0:
            return None, "Screenshot hat ungültige Abmessungen"
        return (int(width), int(height)), None
    except Exception:
        return None, "Screenshot nicht lesbar oder ungültig"


def screenshot_info(path, kind="full", fallback=False):
    """Metadaten eines Screenshots (Abmessungen, Bytes, Zeitpunkt) für UI/Prompt."""
    if not isinstance(path, str) or not path.strip():
        return None
    abs_path = os.path.abspath(path.strip())
    size, err = _image_size(abs_path)
    if size is None:
        return None
    try:
        bytes_size = os.path.getsize(abs_path)
        mtime = os.path.getmtime(abs_path)
        captured = datetime.fromtimestamp(mtime, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")
    except OSError:
        return None
    return {
        "path": abs_path,
        "kind": kind,
        "fallback": bool(fallback),
        "mimeType": "image/png",
        "width": size[0],
        "height": size[1],
        "bytes": bytes_size,
        "capturedAt": captured,
    }


def crop_screenshot_regions(source_path, boxes, out_path=None, *,
                            max_bytes=MAX_FOCUS_SCREENSHOT_BYTES):
    """Schneidet die Union der Pixel-Boxen aus einem Screenshot aus."""
    if not isinstance(source_path, str) or not source_path.strip():
        return {"ok": False, "error": "Kein Screenshot-Pfad vorhanden"}
    try:
        from PIL import Image
    except Exception:
        return {"ok": False, "error": "Bildzuschnitt nicht verfügbar (Pillow fehlt)"}
    if not isinstance(boxes, list) or not boxes:
        return {"ok": False, "error": "Keine gültigen Bildbereiche für den Zuschnitt"}
    try:
        with Image.open(source_path) as raw:
            raw.load()
            img = raw.convert("RGB")
    except Exception:
        return {"ok": False, "error": "Screenshot nicht lesbar oder ungültig"}
    width, height = img.size
    cleaned = []
    for box in boxes:
        if not isinstance(box, (list, tuple)) or len(box) != 4:
            continue
        try:
            left, top, right, bottom = (float(box[0]), float(box[1]), float(box[2]), float(box[3]))
        except (TypeError, ValueError):
            continue
        if not all(math.isfinite(v) for v in (left, top, right, bottom)):
            continue
        left, right = sorted((left, right))
        top, bottom = sorted((top, bottom))
        left, right = max(0, min(width, left)), max(0, min(width, right))
        top, bottom = max(0, min(height, top)), max(0, min(height, bottom))
        if right - left >= 1 and bottom - top >= 1:
            cleaned.append((int(round(left)), int(round(top)), int(round(right)), int(round(bottom))))
    if not cleaned:
        return {"ok": False, "error": "Keine gültigen Bildbereiche für den Zuschnitt"}
    left = min(b[0] for b in cleaned)
    top = min(b[1] for b in cleaned)
    right = max(b[2] for b in cleaned)
    bottom = max(b[3] for b in cleaned)
    if right - left < 1 or bottom - top < 1:
        return {"ok": False, "error": "Zuschnitt ergibt eine leere Fläche"}
    cropped = img.crop((left, top, right, bottom))
    resized = False
    data = b""
    for _ in range(8):
        buf = io.BytesIO()
        cropped.save(buf, format="PNG", optimize=True)
        data = buf.getvalue()
        if max_bytes is None or len(data) <= max_bytes:
            break
        cropped = cropped.resize(
            (max(16, int(cropped.width * 0.75)), max(16, int(cropped.height * 0.75))),
            Image.Resampling.LANCZOS,
        )
        resized = True
    target = out_path
    if not target:
        src = Path(source_path)
        target = str(src.with_name("chart-focus.png"))
    try:
        os.makedirs(os.path.dirname(os.path.abspath(target)), exist_ok=True)
        tmp = f"{target}.{os.getpid()}.{threading.get_ident()}.tmp"
        with open(tmp, "wb") as f:
            f.write(data)
        os.replace(tmp, target)
    except OSError:
        return {"ok": False, "error": "Fokus-Screenshot konnte nicht gespeichert werden"}
    return {
        "ok": True,
        "path": os.path.abspath(target),
        "mimeType": "image/png",
        "bytes": len(data),
        "width": cropped.width,
        "height": cropped.height,
        "resized": resized,
    }


def crop_focus_screenshot(source_path, marks, *, bars=None, chart_state=None,
                          output_dir=None, max_bytes=MAX_FOCUS_SCREENSHOT_BYTES):
    """Berechnet den Fokus-Ausschnitt aus Markierungen + Bars und schneidet das PNG."""
    if not marks:
        return {"ok": False, "error": "Keine Fokus-Markierungen für den Zuschnitt"}
    size, err = _image_size(source_path)
    if size is None:
        return {"ok": False, "error": err or "Screenshot nicht lesbar oder ungültig"}
    width, height = size
    bars = bars if isinstance(bars, list) else []
    time_values = [t for t in (_bar_time(b) for b in bars) if t is not None]
    range_cfg = chart_state.get("range") if isinstance(chart_state, dict) else None
    t_from = _num(range_cfg.get("from")) if isinstance(range_cfg, dict) else None
    t_to = _num(range_cfg.get("to")) if isinstance(range_cfg, dict) else None
    if t_from is not None and t_to is not None and t_to > t_from:
        time_min, time_max = t_from, t_to
    elif time_values:
        time_min, time_max = min(time_values), max(time_values)
    else:
        mark_times = []
        for m in marks:
            if m.get("kind") == "pin":
                mark_times.append(m["time"])
            elif m.get("kind") == "rect":
                mark_times.extend([m["t1"], m["t2"]])
        if not mark_times:
            return {"ok": False, "error": "Kein Zeitbereich für den Fokus-Zuschnitt bestimmbar"}
        time_min, time_max = min(mark_times), max(mark_times)
    visible_bars = [b for b in bars if _bar_time(b) is not None
                    and time_min <= _bar_time(b) <= time_max] or bars
    lows = [_num(b.get("low")) for b in visible_bars if isinstance(b, dict)]
    highs = [_num(b.get("high")) for b in visible_bars if isinstance(b, dict)]
    lows = [v for v in lows if v is not None]
    highs = [v for v in highs if v is not None]
    if lows and highs:
        price_min, price_max = min(lows), max(highs)
    else:
        prices = []
        for m in marks:
            if m.get("kind") == "pin":
                prices.append(m["price"])
            elif m.get("kind") == "rect":
                prices.extend([m["p1"], m["p2"]])
        if not prices:
            return {"ok": False, "error": "Kein Preisbereich für den Fokus-Zuschnitt bestimmbar"}
        price_min, price_max = min(prices), max(prices)
    if price_max <= price_min:
        price_min -= 1.0
        price_max += 1.0
    boxes = focus_boxes_from_marks(
        marks,
        time_min=time_min, time_max=time_max,
        price_min=price_min, price_max=price_max,
        width=width, height=height, pad_ratio=0.02,
    )
    out_path = None
    if output_dir:
        out_path = str(Path(output_dir) / "chart-focus.png")
    return crop_screenshot_regions(source_path, boxes, out_path=out_path, max_bytes=max_bytes)


def build_context(base_dir, dataset_id, *, workspace_state=None, chart_state=None,
                  plugin_state=None, limits=None, state_exists=None,
                  focus=False, screenshot_path=None, include=None,
                  time_from=None, time_to=None):
    """Erzeugt den kompakten Kontext für ein Dataset.

    ``workspace_state``/``chart_state``/``plugin_state`` sind injizierbar, damit
    derselbe Builder ohne HTTP-Server und mit Fixture-Daten testbar ist.

    Tool-first (A19): Standard liefert nur kompakte Metadaten (Dataset, Überblick,
    Fokus-Markierungen #N mit Grenzen/Preisbereich/Summary, Bestandszähler und
    Tool-Hinweise). Große Details (Bars, Indikatoren, Zeichnungen, Trades, Plugins)
    werden nur über ``include`` explizit mitgeliefert.
    """
    dataset_id = str(dataset_id or "").strip()
    if not DATASET_RE.match(dataset_id):
        raise ContextError("VALIDATION", "Ungültige Dataset-ID", 400)
    lim = normalize_limits(limits)
    included = normalize_include(include)
    t_from = parse_time_ms(time_from, "from")
    t_to = parse_time_ms(time_to, "to")
    if t_from is not None and t_to is not None and t_from > t_to:
        raise ContextError("VALIDATION", "from muss <= to sein", 400)
    dataset_path = _dataset_path(base_dir, dataset_id)
    if not dataset_path.is_file():
        raise ContextError("DATASET_NOT_FOUND", f"Dataset nicht gefunden: {dataset_id}", 404)
    try:
        payload = pine_loop.read_dataset_payload(dataset_path)
    except pine_loop.PineLoopError as exc:
        raise ContextError(exc.code, exc.message, exc.status) from exc
    meta = payload.get("meta") or {}
    bars = payload.get("bars") if isinstance(payload.get("bars"), list) else []
    notes = []

    if workspace_state is None:
        workspace_state = _read_optional_json(_state_file(base_dir, dataset_id)) or {}
        state_exists = bool(workspace_state)
        if not state_exists:
            notes.append(f"Workspace-State fehlt: state/{dataset_id}.json")
    elif state_exists is False:
        notes.append(f"Workspace-State fehlt: state/{dataset_id}.json")

    raw_marks = workspace_state.get("focusMarks") if isinstance(workspace_state, dict) else None
    marks = clean_focus_marks(raw_marks)
    if isinstance(raw_marks, list) and len(raw_marks) > len(marks):
        notes.append(f"Fokus-Markierungen auf {len(marks)} von {len(raw_marks)} gültige Einträge bereinigt")

    range_bars = bars
    if t_from is not None or t_to is not None:
        range_bars = [
            b for b in bars
            if _bar_time(b) is not None
            and (t_from is None or _bar_time(b) >= t_from)
            and (t_to is None or _bar_time(b) <= t_to)
        ]

    bar_limit = lim["bars"]
    shown_bars = []
    if "bars" in included:
        shown_bars = range_bars[-bar_limit:] if bar_limit > 0 else []
        if len(range_bars) > len(shown_bars):
            notes.append(f"Bars auf die letzten {len(shown_bars)} von {len(range_bars)} begrenzt")

    all_indicators = _collect_indicators(payload)
    ind_limit = lim["indicators"]
    indicators = []
    if "indicators" in included:
        indicators = all_indicators[:ind_limit]
        if len(all_indicators) > len(indicators):
            notes.append(f"Indikatoren auf {len(indicators)} von {len(all_indicators)} gekürzt")

    compact_chart = _compact_chart_state(chart_state)
    if compact_chart is None:
        notes.append("Live-Chart-State nicht verfügbar (sichtbarer Bereich aus Chart-State fehlt)")
        range_out = None
    else:
        range_out = compact_chart.get("range")

    focus_items = _collect_focus_marks(
        marks, dataset_id, bars, lim["focusBars"], notes,
        include_bars=("bars" in included),
    )

    drawing_notes = []
    drawings = _collect_drawings(
        workspace_state, lim["drawings"] if "drawings" in included else 0, drawing_notes,
    )
    if "drawings" in included:
        notes.extend(drawing_notes)
    else:
        drawings["items"] = []

    trade_notes = []
    trades = _collect_trades(
        payload, base_dir, dataset_id,
        lim["trades"] if "trades" in included else 0, trade_notes,
    )
    if "trades" in included:
        notes.extend(trade_notes)
    else:
        trades["items"] = []
        trades["performance"] = {}

    plugin_notes = []
    plugins = _collect_plugins(
        base_dir, workspace_state, plugin_state, plugin_notes,
        ind_limit if "plugins" in included else 0,
    )
    if "plugins" in included:
        notes.extend(plugin_notes)
    else:
        plugins["globalLines"] = []
        plugins["rsiLines"] = []
        plugins["volumeProfiles"] = []
        plugins["indicatorRows"] = []
        notes.extend(n for n in plugin_notes if "fehlt" in n)

    range_iso = None
    if isinstance(range_out, dict):
        range_iso = {
            "from": _iso_time(range_out.get("from")),
            "to": _iso_time(range_out.get("to")),
        }
    dataset_meta = _safe_meta(meta, dataset_id)
    dataset_meta["bars"] = meta.get("bars") if isinstance(meta.get("bars"), (int, float)) else len(bars)
    if bars:
        last_t = _bar_time(bars[-1])
        if last_t is not None:
            dataset_meta["lastBarIso"] = _iso_time(last_t)
    context = {
        "ok": True,
        "datasetId": dataset_id,
        "dataset": dataset_meta,
        "range": range_out,
        "rangeIso": range_iso,
        "liveState": compact_chart,
        "priceSummary": _price_summary(bars),
        "lastBars": [x for x in (_compact_bar(b) for b in shown_bars) if x is not None],
        "indicators": indicators,
        "drawings": drawings,
        "trades": trades,
        "plugins": plugins,
        "focusMarks": focus_items,
        "counts": {
            "bars": len(bars),
            "rangeBars": len(range_bars),
            "indicators": len(all_indicators),
            "drawings": drawings.get("count", 0),
            "trades": trades.get("count", 0),
            "closedTrades": trades.get("closed", 0),
            "focusMarks": len(focus_items),
        },
        "included": sorted(included),
        "limits": lim,
        "notes": notes,
    }
    if focus:
        if not marks:
            msg = "Keine Fokus-Markierungen gesetzt – normaler Kontext wird verwendet"
            notes.append(msg)
            context["focus"] = {
                "requested": True, "active": False, "markCount": 0, "note": msg,
            }
        else:
            focus_bar_map = {}
            for bar in _focus_bars_for_marks(marks, bars):
                t = _bar_time(bar)
                if t is not None:
                    focus_bar_map[t] = bar
            focus_bars = [focus_bar_map[t] for t in sorted(focus_bar_map)]
            focus_bar_limit = lim["focusBars"]
            display_bars = []
            if "bars" in included:
                if len(focus_bars) > focus_bar_limit:
                    notes.append(
                        f"Fokus-Bars auf die letzten {focus_bar_limit} von {len(focus_bars)} begrenzt"
                    )
                    display_bars = focus_bars[-focus_bar_limit:] if focus_bar_limit > 0 else []
                else:
                    display_bars = focus_bars
            if not focus_bars:
                notes.append("Keine Bars im markierten Zeitraum gefunden")
            mark_times = []
            for mark in marks:
                if mark["kind"] == "pin":
                    mark_times.append(mark["time"])
                else:
                    mark_times.extend([mark["t1"], mark["t2"]])
            context["priceSummary"] = _price_summary(focus_bars) if focus_bars else None
            context["lastBars"] = [x for x in (_compact_bar(b) for b in display_bars) if x is not None]
            context["focusIndicators"] = (
                _focus_indicator_stats(payload, bars, focus_bars)
                if "focusIndicators" in included else []
            )
            focus_from = min(mark_times) if mark_times else None
            focus_to = max(mark_times) if mark_times else None
            focus_info = {
                "requested": True,
                "active": True,
                "markCount": len(marks),
                "numbers": [m["number"] for m in focus_items],
                "ids": [m["id"] for m in focus_items],
                "from": focus_from,
                "to": focus_to,
                "fromIso": _iso_time(focus_from),
                "toIso": _iso_time(focus_to),
                "barCount": len(focus_bars),
            }
            if screenshot_path:
                shot = crop_focus_screenshot(
                    screenshot_path, marks, bars=bars, chart_state=chart_state,
                )
                focus_info["screenshot"] = shot
                if shot.get("ok"):
                    context["screenshotPath"] = shot["path"]
                    context["screenshotInfo"] = screenshot_info(shot["path"], kind="focus")
                else:
                    focus_info["screenshotFallback"] = True
                    notes.append(f"Fokus-Screenshot nicht verfügbar: {shot.get('error') or 'unbekannter Fehler'}")
                    full = screenshot_info(screenshot_path, kind="full", fallback=True)
                    if full is not None:
                        context["screenshotPath"] = full["path"]
                        context["screenshotInfo"] = full
                        notes.append("Voll-Screenshot wird als Fallback angehängt")
                    else:
                        notes.append("Auch kein Voll-Screenshot verfügbar – keine Bildanalyse möglich")
            else:
                notes.append("Fokus-Screenshot nicht verfügbar (kein Screenshot)")
                notes.append("Kein Screenshot verfügbar – keine Bildanalyse möglich")
            context["focus"] = focus_info
    return context

def _fmt(value, digits=2):
    number = _num(value)
    if number is None:
        return "–"
    if abs(number) >= 1000:
        return f"{number:.{digits}f}"
    text = f"{number:.{min(digits, 4)}f}".rstrip("0").rstrip(".")
    return text if text else "0"


def render_markdown(context):
    """Kompakte Textfassung des Kontexts für Prompts (tool-first, ohne Bulk-Tabellen)."""
    if not isinstance(context, dict):
        return ""
    ds = context.get("dataset") or {}
    dataset_id = context.get("datasetId") or ds.get("datasetId") or "<datasetId>"
    lines = []
    title = ds.get("symbol") or ds.get("short") or dataset_id
    lines.append(f"# Chart-Kontext: {title} ({dataset_id})")
    lines.append("")
    lines.append("## Überblick")
    for key, label in (
        ("symbol", "Symbol"), ("timeframe", "Timeframe"), ("provider", "Provider"),
        ("strategy", "Strategie"), ("bars", "Bars"), ("lastBarIso", "Letzter Stand"),
        ("generatedAt", "Generiert"),
    ):
        value = ds.get(key)
        if value is not None:
            lines.append(f"- {label}: {value}")
    rng = context.get("range")
    if isinstance(rng, dict):
        lines.append(f"- Sichtbarer Bereich: {rng.get('from')} – {rng.get('to')} ({rng.get('bars')} Bars)")
        rng_iso = context.get("rangeIso") if isinstance(context.get("rangeIso"), dict) else {}
        from_iso, to_iso = rng_iso.get("from"), rng_iso.get("to")
        if from_iso or to_iso:
            lines.append(f"- Sichtbarer Bereich (UTC): {from_iso or '–'} – {to_iso or '–'}")
    else:
        lines.append("- Sichtbarer Bereich: nicht verfügbar")
    price = context.get("priceSummary")
    if isinstance(price, dict):
        lines.append(
            f"- Preis: letzter Schluss {_fmt(price.get('lastClose'))}, "
            f"Veränderung {_fmt(price.get('changePercent'))} %"
        )
    focus_info = context.get("focus")
    if isinstance(focus_info, dict) and focus_info.get("requested"):
        if focus_info.get("active"):
            lines.append(
                f"- Fokusmodus: aktiv ({focus_info.get('markCount', 0)} Markierungen, "
                f"{focus_info.get('barCount', 0)} Bars)"
            )
            shot = focus_info.get("screenshot")
            if isinstance(shot, dict) and shot.get("ok"):
                lines.append(
                    f"- Fokus-Screenshot: {shot.get('width')}x{shot.get('height')} px "
                    f"({shot.get('bytes')} Bytes)"
                )
            elif isinstance(shot, dict):
                lines.append(f"- Fokus-Screenshot: nicht verfügbar ({shot.get('error') or 'Fehler'})")
                info = context.get("screenshotInfo")
                if isinstance(info, dict) and info.get("fallback"):
                    lines.append(
                        f"- Bildanhang: Voll-Screenshot als Fallback ({info.get('width')}x{info.get('height')} px)"
                    )
                else:
                    lines.append("- Bildanhang: kein Screenshot verfügbar")
        else:
            lines.append("- Fokusmodus: angefordert, aber keine Markierungen – normaler Kontext verwendet")
    lines.append("")

    marks = context.get("focusMarks") or []
    if marks:
        lines.append(f"## Fokus-Markierungen ({len(marks)})")
        for mark in marks:
            note = f" · Notiz: {mark.get('note')}" if mark.get("note") else ""
            if mark.get("kind") == "pin":
                when = mark.get("timeIso") or mark.get("time")
                where = f"Pin bei Zeit {when} (UTC) / Preis {_fmt(mark.get('price'), 4)}"
            else:
                t1 = mark.get("t1Iso") or mark.get("t1")
                t2 = mark.get("t2Iso") or mark.get("t2")
                where = (
                    f"Rechteck Zeit {t1}–{t2} (UTC) / "
                    f"Preisbereich {_fmt(mark.get('p1'))}–{_fmt(mark.get('p2'))}"
                )
            lines.append(
                f"- #{mark.get('number')} {mark.get('kind')} ({mark.get('id')}, {mark.get('datasetId')}) "
                f"{where}{note} · {mark.get('barCount', 0)} Bars"
            )
            summary = mark.get("summary")
            if isinstance(summary, dict):
                lines.append(
                    f"  - Bereich: Open {_fmt(summary.get('firstClose'))}, "
                    f"Close {_fmt(summary.get('lastClose'))}, "
                    f"Δ {_fmt(summary.get('changePercent'))} %, "
                    f"High {_fmt(summary.get('high'))}, Low {_fmt(summary.get('low'))}"
                )
        lines.append("- Zeichnungen sind Z1, Z2, … und werden nie als #N angesprochen.")
        lines.append("")

    lines.append("## Bestand (Details per Tool)")
    counts = context.get("counts") if isinstance(context.get("counts"), dict) else {}
    plugins = context.get("plugins") if isinstance(context.get("plugins"), dict) else {}
    pcounts = plugins.get("counts") if isinstance(plugins.get("counts"), dict) else {}
    lines.append(
        f"- Indikatoren: {counts.get('indicators', len(context.get('indicators') or []))}, "
        f"Zeichnungen: {counts.get('drawings', (context.get('drawings') or {}).get('count', 0))}, "
        f"Trades: {counts.get('trades', (context.get('trades') or {}).get('count', 0))} "
        f"({counts.get('closedTrades', (context.get('trades') or {}).get('closed', 0))} geschlossen)"
    )
    lines.append(
        f"- Plugins: globalLines {pcounts.get('globalLines', len(plugins.get('globalLines') or []))}, "
        f"rsiLines {pcounts.get('rsiLines', len(plugins.get('rsiLines') or []))}, "
        f"volumeProfiles {pcounts.get('volumeProfiles', len(plugins.get('volumeProfiles') or []))}, "
        f"indicatorRows {pcounts.get('indicatorRows', len(plugins.get('indicatorRows') or []))}"
    )
    lines.append("")
    lines.append("## Daten-Tools (bei Bedarf)")
    lines.append(
        f"- Bars/OHLCV (`python3 tools/chartctl.py …`): `data bars --dataset {dataset_id} --mark 1 --limit 200` "
        "(oder `--from`/`--to` UTC ms/ISO)"
    )
    lines.append(f"- Indikatoren: `data indicators --dataset {dataset_id} --mark 1`")
    lines.append("- Zeichnungen: `data drawings` (einzeln `--ref Z1` / `--id …`)")
    lines.append("- Trades/Backtest: `data trades --limit 50`")
    lines.append("- Pine/Sweeps: `data results [--name NAME]`, `data sweeps --name NAME`")
    lines.append("- Screener/Watchlist/Datasets: `screen …`, `data watchlist`, `data datasets`")
    lines.append(
        "- Chart-State/Bild: `state`, `shot --out /tmp/opencode/chart.png`; "
        "Details: `context --include bars,indicators,drawings,trades`"
    )
    notes = context.get("notes") or []
    if notes:
        lines.append("")
        lines.append("## Hinweise")
        for note in notes:
            lines.append(f"- {note}")
    return "\n".join(lines).rstrip() + "\n"


# ---------------------------------------------------------------------------
# Tool-first Datenabruf (A19): gezielte Abfragen über /api/agent/data
# ---------------------------------------------------------------------------

def _load_dataset_for_data(base_dir, dataset_id, resource):
    if not isinstance(dataset_id, str) or not dataset_id.strip():
        raise ContextError(
            "VALIDATION", f"dataset fehlt für resource '{resource}'", 400,
        )
    dataset_id = dataset_id.strip()
    if not DATASET_RE.match(dataset_id):
        raise ContextError("VALIDATION", "Ungültige Dataset-ID", 400)
    path = _dataset_path(base_dir, dataset_id)
    if not path.is_file():
        raise ContextError("DATASET_NOT_FOUND", f"Dataset nicht gefunden: {dataset_id}", 404)
    try:
        payload = pine_loop.read_dataset_payload(path)
    except pine_loop.PineLoopError as exc:
        raise ContextError(exc.code, exc.message, exc.status) from exc
    return dataset_id, payload


def _filter_times(items, time_from, time_to, time_getter=_bar_time):
    out = []
    for item in items:
        t = time_getter(item)
        if t is None:
            continue
        if time_from is not None and t < time_from:
            continue
        if time_to is not None and t > time_to:
            continue
        out.append(item)
    return out


def _mark_time_bounds(mark, bars):
    if mark.get("kind") == "rect":
        t1, t2 = mark.get("t1"), mark.get("t2")
        if t1 is None or t2 is None:
            return None, None
        return min(t1, t2), max(t1, t2)
    if mark.get("kind") == "pin":
        target = mark.get("time")
        if target is None:
            return None, None
        times = [t for t in (_bar_time(b) for b in bars) if t is not None]
        if not times or target in times:
            return target, target
        nearest = min(times, key=lambda t: abs(t - target))
        return nearest, nearest
    return None, None


def _resolve_data_range(params, bars, marks):
    raw_mark = params.get("mark")
    time_from = parse_time_ms(params.get("from"), "from")
    time_to = parse_time_ms(params.get("to"), "to")
    if raw_mark not in (None, ""):
        if time_from is not None or time_to is not None:
            raise ContextError("VALIDATION", "mark kann nicht mit from/to kombiniert werden", 400)
        text = str(raw_mark).strip()
        if text.startswith("#"):
            text = text[1:]
        try:
            number = int(text)
        except (TypeError, ValueError):
            raise ContextError("VALIDATION", "mark muss eine Markierungsnummer (#N) sein", 400)
        if number < 1:
            raise ContextError("VALIDATION", "mark muss >= 1 sein", 400)
        if not marks or number > len(marks):
            raise ContextError(
                "MARK_NOT_FOUND", f"Fokus-Markierung #{number} nicht gefunden", 404,
            )
        mark = marks[number - 1]
        time_from, time_to = _mark_time_bounds(mark, bars)
        if time_from is None or time_to is None:
            raise ContextError("VALIDATION", f"Fokus-Markierung #{number} hat keinen gültigen Zeitbereich", 400)
    if time_from is not None and time_to is not None and time_from > time_to:
        raise ContextError("VALIDATION", "from muss <= to sein", 400)
    return time_from, time_to


def _range_fields(time_from, time_to):
    return {
        "from": time_from,
        "to": time_to,
        "fromIso": _iso_time(time_from),
        "toIso": _iso_time(time_to),
    }


def _fetch_bars_data(dataset_id, payload, workspace_state, params):
    bars = payload.get("bars") if isinstance(payload.get("bars"), list) else []
    marks = clean_focus_marks(workspace_state.get("focusMarks") if isinstance(workspace_state, dict) else None)
    time_from, time_to = _resolve_data_range(params, bars, marks)
    filtered = _filter_times(bars, time_from, time_to)
    limit = parse_int_param(params.get("limit"), "limit", DEFAULT_DATA_LIMIT, 1, MAX_DATA_LIMIT)
    offset = parse_int_param(params.get("offset"), "offset", 0, 0, 10 ** 9)
    total = len(filtered)
    if time_from is None and time_to is None and offset == 0:
        selected = filtered[-limit:] if limit > 0 else []
        used_offset = max(0, total - len(selected))
    else:
        selected = filtered[offset:offset + limit] if limit > 0 else []
        used_offset = offset
    return {
        "ok": True,
        "resource": "bars",
        "datasetId": dataset_id,
        **_range_fields(time_from, time_to),
        "total": total,
        "offset": used_offset,
        "limit": limit,
        "count": len(selected),
        "truncated": used_offset > 0 or used_offset + len(selected) < total,
        "bars": [x for x in (_compact_bar(b) for b in selected) if x is not None],
    }


def _fetch_indicators_data(dataset_id, payload, workspace_state, params):
    bars = payload.get("bars") if isinstance(payload.get("bars"), list) else []
    marks = clean_focus_marks(workspace_state.get("focusMarks") if isinstance(workspace_state, dict) else None)
    time_from, time_to = _resolve_data_range(params, bars, marks)
    limit = parse_int_param(params.get("limit"), "limit", DEFAULT_DATA_LIMIT, 1, MAX_DATA_LIMIT)
    offset = parse_int_param(params.get("offset"), "offset", 0, 0, 10 ** 9)
    all_indices = [
        i for i, b in enumerate(bars)
        if _bar_time(b) is not None
        and (time_from is None or _bar_time(b) >= time_from)
        and (time_to is None or _bar_time(b) <= time_to)
    ]
    total = len(all_indices)
    if time_from is None and time_to is None and offset == 0:
        selected_indices = all_indices[-limit:] if limit > 0 else []
        used_offset = max(0, total - len(selected_indices))
    else:
        selected_indices = all_indices[offset:offset + limit] if limit > 0 else []
        used_offset = offset
    stat_indices = all_indices if (time_from is not None or time_to is not None) else selected_indices
    items = []
    for series in _indicator_series(payload):
        values = series.get("values") if isinstance(series.get("values"), list) else []
        chunk = []
        for idx in stat_indices:
            if 0 <= idx < len(values):
                value = _num(values[idx])
                if value is not None:
                    chunk.append(value)
        selected_values = []
        for idx in selected_indices:
            if 0 <= idx < len(values):
                value = _num(values[idx])
                selected_values.append(round(value, 6) if value is not None else None)
            else:
                selected_values.append(None)
        items.append({
            "id": series.get("id"),
            "label": series.get("label"),
            "pane": series.get("pane"),
            "first": round(chunk[0], 4) if chunk else None,
            "last": round(chunk[-1], 4) if chunk else None,
            "min": round(min(chunk), 4) if chunk else None,
            "max": round(max(chunk), 4) if chunk else None,
            "samples": len(chunk),
            "values": selected_values,
        })
    return {
        "ok": True,
        "resource": "indicators",
        "datasetId": dataset_id,
        **_range_fields(time_from, time_to),
        "totalBars": total,
        "offset": used_offset,
        "limit": limit,
        "count": len(selected_indices),
        "truncated": used_offset > 0 or used_offset + len(selected_indices) < total,
        "times": [_bar_time(bars[i]) for i in selected_indices],
        "timesIso": [_iso_time(_bar_time(bars[i])) for i in selected_indices],
        "items": items,
    }


def _workspace_drawing_items(workspace_state):
    raw = workspace_state.get("drawings") if isinstance(workspace_state, dict) else None
    items = raw.get("drawings") if isinstance(raw, dict) else raw
    return items if isinstance(items, list) else []


def _find_drawing_index(raw_items, params):
    ref = params.get("ref")
    ident = params.get("id")
    if ref not in (None, ""):
        text = str(ref).strip()
        if text[:1].lower() == "z":
            text = text[1:]
        if not text.isdigit():
            raise ContextError("VALIDATION", f"Ungültige Zeichnungs-Referenz: {ref}", 400)
        index = int(text) - 1
        if index < 0 or index >= len(raw_items):
            raise ContextError("DRAWING_NOT_FOUND", f"Zeichnung nicht gefunden: {ref}", 404)
        return index
    if ident not in (None, ""):
        for i, item in enumerate(raw_items):
            if isinstance(item, dict) and item.get("id") is not None and str(item.get("id")) == str(ident):
                return i
        text = str(ident).strip()
        if text[:1].lower() == "z" and text[1:].isdigit():
            index = int(text[1:]) - 1
            if 0 <= index < len(raw_items):
                return index
        raise ContextError("DRAWING_NOT_FOUND", f"Zeichnung nicht gefunden: {ident}", 404)
    return None


def _fetch_drawings_data(dataset_id, workspace_state, params):
    raw_items = _workspace_drawing_items(workspace_state)
    total = len(raw_items)
    wanted = _find_drawing_index(raw_items, params)
    if wanted is not None:
        return {
            "ok": True,
            "resource": "drawings",
            "datasetId": dataset_id,
            "total": total,
            "drawing": _compact_drawing(raw_items[wanted], wanted),
        }
    limit = parse_int_param(params.get("limit"), "limit", 100, 1, 200)
    offset = parse_int_param(params.get("offset"), "offset", 0, 0, 10 ** 9)
    selected = raw_items[offset:offset + limit]
    return {
        "ok": True,
        "resource": "drawings",
        "datasetId": dataset_id,
        "total": total,
        "offset": offset,
        "limit": limit,
        "count": len(selected),
        "truncated": offset > 0 or offset + len(selected) < total,
        "items": [_compact_drawing(item, offset + i) for i, item in enumerate(selected)],
    }


def _trade_time(item):
    if not isinstance(item, dict):
        return None
    for key in ("time", "entryTime", "exitTime"):
        value = _num(item.get(key))
        if value is not None:
            return value
    return None


def _fetch_trades_data(base_dir, dataset_id, payload, workspace_state, params):
    bars = payload.get("bars") if isinstance(payload.get("bars"), list) else []
    marks = clean_focus_marks(workspace_state.get("focusMarks") if isinstance(workspace_state, dict) else None)
    time_from, time_to = _resolve_data_range(params, bars, marks)
    trades = payload.get("trades")
    if not isinstance(trades, list):
        trades = payload.get("tradeList") if isinstance(payload.get("tradeList"), list) else []
    total = len(trades)
    matched = _filter_times(trades, time_from, time_to, _trade_time) if (time_from is not None or time_to is not None) else list(trades)
    kind = params.get("kind")
    side = params.get("side")
    if kind not in (None, ""):
        wanted = str(kind).strip().lower()
        matched = [t for t in matched if isinstance(t, dict) and str(t.get("kind") or "").lower() == wanted]
    if side not in (None, ""):
        wanted = str(side).strip().lower()
        matched = [t for t in matched if isinstance(t, dict) and str(t.get("side") or "").lower() == wanted]
    limit = parse_int_param(params.get("limit"), "limit", 50, 1, 500)
    offset = parse_int_param(params.get("offset"), "offset", 0, 0, 10 ** 9)
    matched_total = len(matched)
    if time_from is None and time_to is None and offset == 0 and not kind and not side:
        selected = matched[-limit:]
        used_offset = max(0, matched_total - len(selected))
    else:
        selected = matched[offset:offset + limit]
        used_offset = offset
    meta = _collect_trades(payload, base_dir, dataset_id, 0, [])
    closed = sum(1 for t in matched if isinstance(t, dict) and (
        t.get("kind") == "exit" or t.get("exitTime") is not None
    ))
    return {
        "ok": True,
        "resource": "trades",
        "datasetId": dataset_id,
        **_range_fields(time_from, time_to),
        "total": total,
        "matched": matched_total,
        "offset": used_offset,
        "limit": limit,
        "count": len(selected),
        "truncated": used_offset > 0 or used_offset + len(selected) < matched_total,
        "closed": closed,
        "performance": meta.get("performance") or {},
        "items": [x for x in (_trade_item(t) for t in selected) if x is not None],
    }


def _manifest_entries(base_dir):
    path = Path(base_dir) / "site" / "datasets" / "manifest.json"
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(data, list):
            return [x for x in data if isinstance(x, dict)]
    except (OSError, ValueError):
        pass
    out = []
    ds_dir = Path(base_dir) / "site" / "datasets"
    if ds_dir.is_dir():
        for file in sorted(ds_dir.glob("*.js")):
            try:
                payload = pine_loop.read_dataset_payload(file)
            except Exception:
                continue
            meta = payload.get("meta") if isinstance(payload.get("meta"), dict) else {}
            bars = payload.get("bars") if isinstance(payload.get("bars"), list) else []
            out.append({
                "id": file.stem,
                "symbol": meta.get("short") or meta.get("symbol"),
                "timeframe": meta.get("timeframe"),
                "provider": meta.get("provider"),
                "bars": meta.get("bars") if isinstance(meta.get("bars"), (int, float)) else len(bars),
                "from": _iso_time(meta.get("from")) if meta.get("from") else None,
                "to": _iso_time(meta.get("to")) if meta.get("to") else None,
            })
    return out


def _fetch_datasets_data(base_dir, params):
    entries = _manifest_entries(base_dir)
    symbol = params.get("symbol")
    timeframe = params.get("timeframe")
    if symbol not in (None, ""):
        wanted = str(symbol).strip().upper()
        entries = [x for x in entries if str(x.get("symbol") or "").upper() == wanted]
    if timeframe not in (None, ""):
        wanted = str(timeframe).strip()
        entries = [x for x in entries if str(x.get("timeframe") or "") == wanted]
    limit = parse_int_param(params.get("limit"), "limit", 100, 1, 500)
    offset = parse_int_param(params.get("offset"), "offset", 0, 0, 10 ** 9)
    total = len(entries)
    selected = entries[offset:offset + limit]
    return {
        "ok": True,
        "resource": "datasets",
        "total": total,
        "offset": offset,
        "limit": limit,
        "count": len(selected),
        "truncated": offset > 0 or offset + len(selected) < total,
        "datasets": selected,
    }


def _fetch_watchlist_data(base_dir):
    path = Path(base_dir) / "config" / "data.json"
    raw = _read_optional_json(path) or {}
    symbols = [str(s).upper() for s in raw.get("symbols") or [] if str(s).strip()] if isinstance(raw.get("symbols"), list) else []
    timeframes = [str(t) for t in raw.get("timeframes") or [] if str(t).strip()] if isinstance(raw.get("timeframes"), list) else []
    entries = _manifest_entries(base_dir)
    matches = [
        x for x in entries
        if (not symbols or str(x.get("symbol") or "").upper() in symbols)
        and (not timeframes or str(x.get("timeframe") or "") in timeframes)
    ]
    return {
        "ok": True,
        "resource": "watchlist",
        "symbols": symbols,
        "timeframes": timeframes,
        "feed": raw.get("feed"),
        "datasetId": None,
        "count": len(matches),
        "datasets": [
            {"id": x.get("id"), "symbol": x.get("symbol"), "timeframe": x.get("timeframe"),
             "bars": x.get("bars"), "to": x.get("to")}
            for x in matches
        ],
    }


def _safe_results_subpath(root, *parts):
    root_resolved = root.resolve()
    candidate = root_resolved.joinpath(*parts).resolve()
    try:
        candidate.relative_to(root_resolved)
    except ValueError:
        raise ContextError("VALIDATION", "Ungültiger Ergebnis-Pfad", 400)
    return candidate


def _validate_result_name(name, label="name"):
    text = str(name or "").strip()
    if not RESULT_NAME_RE.match(text):
        raise ContextError("VALIDATION", f"Ungültiger {label}: {name}", 400)
    return text


def _result_datasets(root, dataset_id=None):
    if dataset_id:
        sub = _safe_results_subpath(root, dataset_id)
        if not sub.is_dir():
            return []
        summary_path = sub / "summary.json"
        if not summary_path.is_file():
            return []
        return [{
            "datasetId": dataset_id,
            "summary": _read_optional_json(summary_path) or {},
            "resultsDir": f"results/{root.name}/{dataset_id}" if root.name != "sweeps" else f"results/sweeps/{root.name}/{dataset_id}",
        }]
    out = []
    if root.is_dir():
        for sub in sorted(root.iterdir(), key=lambda p: p.name):
            if not sub.is_dir():
                continue
            summary_path = sub / "summary.json"
            comparison_path = sub / "comparison.json"
            if summary_path.is_file():
                out.append({
                    "datasetId": sub.name,
                    "summary": _read_optional_json(summary_path) or {},
                })
            elif comparison_path.is_file():
                comp = _read_optional_json(comparison_path) or {}
                out.append({
                    "datasetId": sub.name,
                    "runs": comp.get("runs"),
                    "succeeded": comp.get("succeeded"),
                    "failed": comp.get("failed"),
                    "resultDir": comp.get("resultDir"),
                })
    return out


def _fetch_results_data(base_dir, dataset_id, params, resource="results"):
    results_root = Path(base_dir) / "results"
    name = params.get("name")
    if name in (None, ""):
        names = []
        if results_root.is_dir():
            for entry in sorted(results_root.iterdir(), key=lambda p: p.name):
                if not entry.is_dir() or entry.name == "sweeps":
                    continue
                datasets = _result_datasets(entry, dataset_id)
                if datasets:
                    names.append({"name": entry.name, "datasets": datasets})
        sweep_names = []
        sweeps_root = results_root / "sweeps"
        if sweeps_root.is_dir():
            for entry in sorted(sweeps_root.iterdir(), key=lambda p: p.name):
                if entry.is_dir():
                    datasets = _result_datasets(entry, dataset_id)
                    if datasets:
                        sweep_names.append({"name": entry.name, "datasets": datasets})
        return {
            "ok": True,
            "resource": resource,
            "names": names,
            "sweeps": sweep_names,
        }
    name = _validate_result_name(name)
    name_dir = _safe_results_subpath(results_root, name)
    if not name_dir.is_dir():
        raise ContextError("RESULT_NOT_FOUND", f"Ergebnis nicht gefunden: {name}", 404)
    if dataset_id:
        datasets = _result_datasets(name_dir, dataset_id)
    else:
        datasets = _result_datasets(name_dir)
    if not datasets:
        root_summary = name_dir / "summary.json"
        if root_summary.is_file():
            return {
                "ok": True,
                "resource": resource,
                "name": name,
                "datasetId": None,
                "summary": _read_optional_json(root_summary) or {},
                "datasets": [],
            }
        raise ContextError("RESULT_NOT_FOUND", f"Keine Ergebnisse für {name} gefunden", 404)
    return {
        "ok": True,
        "resource": resource,
        "name": name,
        "datasetId": dataset_id,
        "datasets": datasets,
    }


def _fetch_sweeps_data(base_dir, dataset_id, params):
    results_root = Path(base_dir) / "results"
    sweeps_root = results_root / "sweeps"
    name = params.get("name")
    if name in (None, ""):
        names = []
        if sweeps_root.is_dir():
            for entry in sorted(sweeps_root.iterdir(), key=lambda p: p.name):
                if entry.is_dir() and (not dataset_id or (entry / dataset_id).is_dir()):
                    names.append({"name": entry.name, "datasets": _result_datasets(entry, dataset_id)})
        return {"ok": True, "resource": "sweeps", "names": names}
    name = _validate_result_name(name)
    sweep_dir = _safe_results_subpath(sweeps_root, name)
    if not sweep_dir.is_dir():
        raise ContextError("RESULT_NOT_FOUND", f"Sweep nicht gefunden: {name}", 404)
    candidates = []
    if dataset_id:
        sub = _safe_results_subpath(sweep_dir, dataset_id)
        if (sub / "comparison.json").is_file():
            candidates = [sub]
    else:
        candidates = [
            sub for sub in sorted(sweep_dir.iterdir(), key=lambda p: p.name)
            if sub.is_dir() and (sub / "comparison.json").is_file()
        ]
    if not candidates:
        raise ContextError("RESULT_NOT_FOUND", f"Kein Sweep-Vergleich gefunden: {name}", 404)
    if len(candidates) > 1:
        return {
            "ok": True,
            "resource": "sweeps",
            "name": name,
            "datasets": [
                {"datasetId": sub.name, "resultDir": str((sub / "comparison.json").parent.relative_to(Path(base_dir)).as_posix())}
                for sub in candidates
            ],
        }
    sub = candidates[0]
    comparison = _read_optional_json(sub / "comparison.json") or {}
    rows = comparison.get("rows") if isinstance(comparison.get("rows"), list) else []
    limit = parse_int_param(params.get("limit"), "limit", 50, 1, 500)
    offset = parse_int_param(params.get("offset"), "offset", 0, 0, 10 ** 9)
    selected = rows[offset:offset + limit]
    return {
        "ok": True,
        "resource": "sweeps",
        "name": name,
        "datasetId": sub.name,
        "resultDir": comparison.get("resultDir"),
        "runs": comparison.get("runs"),
        "succeeded": comparison.get("succeeded"),
        "failed": comparison.get("failed"),
        "sortBy": comparison.get("sortBy"),
        "totalRows": len(rows),
        "offset": offset,
        "limit": limit,
        "count": len(selected),
        "truncated": offset > 0 or offset + len(selected) < len(rows),
        "rows": selected,
    }


def fetch_data(base_dir, resource, *, dataset=None, params=None, workspace_state=None):
    """Gezielter Datenabruf für den Chart-Agenten (A19, JSON-Fassade für chartctl data)."""
    params = params if isinstance(params, dict) else {}
    res = str(resource or "").strip().lower()
    res = DATA_RESOURCE_ALIASES.get(res, res)
    if res not in DATA_RESOURCES:
        raise ContextError(
            "VALIDATION",
            f"Unbekannte resource 'resource' (erlaubt: {', '.join(DATA_RESOURCES)})",
            400,
        )
    dataset = str(dataset or params.get("dataset") or params.get("datasetId") or "").strip() or None
    if dataset is not None and dataset != "" and not DATASET_RE.match(dataset):
        raise ContextError("VALIDATION", "Ungültige Dataset-ID", 400)

    if res == "datasets":
        return _fetch_datasets_data(base_dir, params)
    if res == "watchlist":
        return _fetch_watchlist_data(base_dir)
    if res in ("pine", "results"):
        if dataset is not None:
            _load_dataset_for_data(base_dir, dataset, res)
        return _fetch_results_data(base_dir, dataset, params, resource=res)
    if res == "sweeps":
        if dataset is not None:
            _load_dataset_for_data(base_dir, dataset, res)
        return _fetch_sweeps_data(base_dir, dataset, params)

    dataset_id, payload = _load_dataset_for_data(base_dir, dataset, res)
    if workspace_state is None:
        workspace_state = _read_optional_json(_state_file(base_dir, dataset_id)) or {}
    if res == "bars":
        return _fetch_bars_data(dataset_id, payload, workspace_state, params)
    if res == "indicators":
        return _fetch_indicators_data(dataset_id, payload, workspace_state, params)
    if res == "drawings":
        return _fetch_drawings_data(dataset_id, workspace_state, params)
    if res == "trades":
        return _fetch_trades_data(base_dir, dataset_id, payload, workspace_state, params)
    raise ContextError("VALIDATION", f"Unbekannte resource '{resource}'", 400)


def render_data_markdown(result):
    """Optionale kompakte Markdown-Ausgabe für chartctl data --format md."""
    if not isinstance(result, dict):
        return ""
    if result.get("ok") is False:
        err = result.get("error") if isinstance(result.get("error"), dict) else {}
        return f"Fehler ({err.get('code')}): {err.get('message')}\n"
    res = result.get("resource")
    lines = [f"# Datenabruf: {res}"]
    dataset = result.get("datasetId")
    if dataset:
        lines.append(f"- Dataset: {dataset}")
    if result.get("fromIso") or result.get("toIso"):
        lines.append(f"- Zeitraum (UTC): {result.get('fromIso') or '–'} – {result.get('toIso') or '–'}")
    if res == "bars":
        lines.append(f"- Bars: {result.get('count')} von {result.get('total')} (Offset {result.get('offset')})")
        lines.append("")
        lines.append("| Zeit (UTC) | O | H | L | C | V |")
        lines.append("|---|---|---|---|---|---|")
        for b in result.get("bars") or []:
            lines.append(
                f"| {_iso_time(b.get('time')) or '–'} | {_fmt(b.get('open'))} | {_fmt(b.get('high'))} | "
                f"{_fmt(b.get('low'))} | {_fmt(b.get('close'))} | {_fmt(b.get('volume'), 0)} |"
            )
    elif res == "indicators":
        lines.append(f"- Bars im Ausschnitt: {result.get('count')} von {result.get('totalBars')}")
        for item in result.get("items") or []:
            lines.append(
                f"- {item.get('id')} · {item.get('label')}: Start {_fmt(item.get('first'), 4)}, "
                f"Ende {_fmt(item.get('last'), 4)}, Min {_fmt(item.get('min'), 4)}, Max {_fmt(item.get('max'), 4)}"
            )
    elif res == "drawings":
        if isinstance(result.get("drawing"), dict):
            d = result["drawing"]
            lines.append(f"- {d.get('ref') or ('Z' + str(int(d.get('index', 0)) + 1))} "
                         f"{d.get('typeLabel') or d.get('type')} {d.get('points') or ''}".rstrip())
        else:
            lines.append(f"- Zeichnungen: {result.get('count')} von {result.get('total')}")
            for d in result.get("items") or []:
                lines.append(f"- {d.get('ref')} (Zeichnung {int(d.get('index', 0)) + 1}) "
                             f"{d.get('typeLabel') or d.get('type')} {d.get('points') or ''}".rstrip())
    elif res == "trades":
        lines.append(f"- Trades: {result.get('count')} von {result.get('matched')} (gesamt {result.get('total')}, {result.get('closed')} geschlossen)")
        perf = result.get("performance") or {}
        if perf:
            lines.append("- Kennzahlen: " + ", ".join(
                f"{k}={v}" for k, v in sorted(perf.items())
                if isinstance(v, (int, float, str, bool))
            ))
        for t in result.get("items") or []:
            lines.append(
                f"- {t.get('kind') or t.get('side') or 'trade'} {t.get('no', '')} @ "
                f"{_fmt(t.get('price', t.get('entryPrice')))} profit={_fmt(t.get('profit'))}"
            )
    elif res in ("pine", "results"):
        if result.get("names"):
            for item in result["names"]:
                lines.append(f"- {item.get('name')}: {len(item.get('datasets') or [])} Datasets")
        if result.get("sweeps"):
            for item in result["sweeps"]:
                lines.append(f"- Sweep {item.get('name')}: {len(item.get('datasets') or [])} Datasets")
        for item in result.get("datasets") or []:
            summary = item.get("summary") if isinstance(item.get("summary"), dict) else {}
            lines.append(f"- {item.get('datasetId')}: {summary or item.get('resultDir') or item}")
    elif res == "sweeps":
        if result.get("names"):
            for item in result["names"]:
                lines.append(f"- {item.get('name')}: {len(item.get('datasets') or [])} Datasets")
        if result.get("rows") is not None:
            lines.append(f"- Sweep {result.get('name')} ({result.get('datasetId')}): {result.get('count')} von {result.get('totalRows')} Varianten")
            for row in result.get("rows") or []:
                metrics = row.get("metrics") if isinstance(row.get("metrics"), dict) else {}
                lines.append(
                    f"- {row.get('variantId')}: {row.get('label')} · "
                    f"netProfitPercent={metrics.get('netProfitPercent')}, maxDrawdownPercent={metrics.get('maxDrawdownPercent')}"
                )
    elif res == "datasets":
        lines.append(f"- Datasets: {result.get('count')} von {result.get('total')}")
        for item in result.get("datasets") or []:
            lines.append(f"- {item.get('id')} · {item.get('symbol')} · {item.get('timeframe')} · {item.get('bars')} Bars")
    elif res == "watchlist":
        lines.append(f"- Symbole: {', '.join(result.get('symbols') or [])}")
        lines.append(f"- Timeframes: {', '.join(result.get('timeframes') or [])}")
        lines.append(f"- Passende Datasets: {result.get('count')}")
    return "\n".join(lines).rstrip() + "\n"
