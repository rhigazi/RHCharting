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
import threading
from datetime import datetime, timezone
from pathlib import Path

import pine_loop
from focus_marks import clean_focus_marks

DEFAULT_LIMITS = {"bars": 20, "focusBars": 500, "drawings": 20, "trades": 10, "indicators": 20}
MAX_LIMITS = {"bars": 200, "focusBars": 1000, "drawings": 200, "trades": 100, "indicators": 50}
DATASET_RE = pine_loop.DATASET_RE
MAX_FOCUS_SCREENSHOT_BYTES = 2 * 1024 * 1024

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
        for key in ("points", "price", "time", "color", "label", "text"):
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


def _collect_focus_marks(marks, dataset_id, bars, bar_budget, notes):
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
        else:
            item["t1"] = mark["t1"]
            item["t2"] = mark["t2"]
            item["t1Iso"] = _iso_time(mark["t1"])
            item["t2Iso"] = _iso_time(mark["t2"])
            item["p1"] = mark["p1"]
            item["p2"] = mark["p2"]
        mark_bars = _bars_for_mark(mark, bars)
        if span_bars:
            # Zwei oder mehr Pins definieren eine gemeinsame Spanne.
            mark_bars = span_bars
        shown = mark_bars[:remaining] if remaining > 0 else []
        if len(mark_bars) > len(shown):
            notes.append(f"Fokus-Bars von #{i + 1} auf {len(shown)} von {len(mark_bars)} gekürzt")
        remaining -= len(shown)
        item["bars"] = [x for x in (_compact_bar(b) for b in shown) if x is not None]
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
                  focus=False, screenshot_path=None):
    """Erzeugt den kompakten Kontext für ein Dataset.

    ``workspace_state``/``chart_state``/``plugin_state`` sind injizierbar, damit
    derselbe Builder ohne HTTP-Server und mit Fixture-Daten testbar ist.
    """
    dataset_id = str(dataset_id or "").strip()
    if not DATASET_RE.match(dataset_id):
        raise ContextError("VALIDATION", "Ungültige Dataset-ID", 400)
    lim = normalize_limits(limits)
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

    bar_limit = lim["bars"]
    shown_bars = bars[-bar_limit:] if bar_limit > 0 else []
    if len(bars) > len(shown_bars):
        notes.append(f"Bars auf die letzten {len(shown_bars)} von {len(bars)} begrenzt")

    all_indicators = _collect_indicators(payload)
    ind_limit = lim["indicators"]
    indicators = all_indicators[:ind_limit]
    if len(all_indicators) > len(indicators):
        notes.append(f"Indikatoren auf {len(indicators)} von {len(all_indicators)} gekürzt")

    compact_chart = _compact_chart_state(chart_state)
    if compact_chart is None:
        notes.append("Live-Chart-State nicht verfügbar (sichtbarer Bereich aus Chart-State fehlt)")
        range_out = None
    else:
        range_out = compact_chart.get("range")

    focus_items = _collect_focus_marks(marks, dataset_id, bars, lim["focusBars"], notes)
    range_iso = None
    if isinstance(range_out, dict):
        range_iso = {
            "from": _iso_time(range_out.get("from")),
            "to": _iso_time(range_out.get("to")),
        }
    context = {
        "ok": True,
        "datasetId": dataset_id,
        "dataset": _safe_meta(meta, dataset_id),
        "range": range_out,
        "rangeIso": range_iso,
        "liveState": compact_chart,
        "priceSummary": _price_summary(bars),
        "lastBars": [x for x in (_compact_bar(b) for b in shown_bars) if x is not None],
        "indicators": indicators,
        "drawings": _collect_drawings(workspace_state, lim["drawings"], notes),
        "trades": _collect_trades(payload, base_dir, dataset_id, lim["trades"], notes),
        "plugins": _collect_plugins(base_dir, workspace_state, plugin_state, notes, ind_limit),
        "focusMarks": focus_items,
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
            if len(focus_bars) > focus_bar_limit:
                notes.append(f"Fokus-Bars auf die letzten {focus_bar_limit} von {len(focus_bars)} begrenzt")
                focus_bars = focus_bars[-focus_bar_limit:] if focus_bar_limit > 0 else []
            if not focus_bars:
                notes.append("Keine Bars im markierten Zeitraum gefunden")
            mark_times = []
            for mark in marks:
                if mark["kind"] == "pin":
                    mark_times.append(mark["time"])
                else:
                    mark_times.extend([mark["t1"], mark["t2"]])
            context["priceSummary"] = _price_summary(focus_bars) if focus_bars else None
            context["lastBars"] = [x for x in (_compact_bar(b) for b in focus_bars) if x is not None]
            context["focusIndicators"] = _focus_indicator_stats(payload, bars, focus_bars)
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
    """Kompakte Textfassung des Kontexts für Prompts."""
    if not isinstance(context, dict):
        return ""
    ds = context.get("dataset") or {}
    lines = []
    title = ds.get("symbol") or ds.get("short") or context.get("datasetId")
    lines.append(f"# Chart-Kontext: {title} ({context.get('datasetId')})")
    lines.append("")
    lines.append("## Überblick")
    for key, label in (("symbol", "Symbol"), ("timeframe", "Timeframe"), ("provider", "Provider"),
                       ("strategy", "Strategie"), ("barCount", "Bars"), ("generatedAt", "Generiert")):
        value = ds.get(key) if key != "barCount" else ds.get("bars")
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
            lines.append("- Fokusmodus: angefordert, aber keine Markierungen – Vollkontext verwendet")
    lines.append("")

    marks = context.get("focusMarks") or []
    focus_active = isinstance(focus_info, dict) and bool(focus_info.get("active"))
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
            mark_bars = mark.get("bars") or []
            lines.append(
                f"- #{mark.get('number')} {mark.get('kind')} ({mark.get('id')}, {mark.get('datasetId')}) "
                f"{where}{note} · {mark.get('barCount', len(mark_bars))} Bars"
            )
            summary = mark.get("summary")
            if isinstance(summary, dict):
                lines.append(
                    f"  - Bereich: Open {_fmt(summary.get('firstClose'))}, "
                    f"Close {_fmt(summary.get('lastClose'))}, "
                    f"Δ {_fmt(summary.get('changePercent'))} %, "
                    f"High {_fmt(summary.get('high'))}, Low {_fmt(summary.get('low'))}"
                )
            if not focus_active and mark_bars:
                lines.append("  - Bars im markierten Bereich:")
                lines.append("    | Zeit (UTC) | Epoch ms | O | H | L | C | V |")
                lines.append("    |---|---|---|---|---|---|---|")
                for b in mark_bars:
                    lines.append(
                        f"    | {_iso_time(b.get('time')) or '–'} | {b.get('time')} | {_fmt(b.get('open'))} | "
                        f"{_fmt(b.get('high'))} | {_fmt(b.get('low'))} | {_fmt(b.get('close'))} | "
                        f"{_fmt(b.get('volume'), 0)} |"
                    )
        lines.append("")

    bars = context.get("lastBars") or []
    lines.append(f"## Letzte Bars ({len(bars)})")
    if bars:
        lines.append("| Zeit (UTC) | Epoch ms | O | H | L | C | V |")
        lines.append("|---|---|---|---|---|---|---|")
        for b in bars:
            lines.append(
                f"| {_iso_time(b.get('time')) or '–'} | {b.get('time')} | {_fmt(b.get('open'))} | "
                f"{_fmt(b.get('high'))} | {_fmt(b.get('low'))} | {_fmt(b.get('close'))} | "
                f"{_fmt(b.get('volume'), 0)} |"
            )
    else:
        lines.append("- keine Bars")
    lines.append("")

    indicators = context.get("indicators") or []
    lines.append(f"## Indikatoren ({len(indicators)})")
    if indicators:
        for ind in indicators:
            lines.append(f"- {ind.get('id')} · {ind.get('label')} ({ind.get('pane')}): {_fmt(ind.get('latest'), 4)}")
    else:
        lines.append("- keine Indikatoren")
    lines.append("")

    focus_indicators = context.get("focusIndicators") or []
    if focus_indicators:
        lines.append(f"## Indikatoren im Fokuszeitraum ({len(focus_indicators)})")
        for ind in focus_indicators:
            lines.append(
                f"- {ind.get('id')} · {ind.get('label')}: Start {_fmt(ind.get('first'), 4)}, "
                f"Ende {_fmt(ind.get('last'), 4)}, Min {_fmt(ind.get('min'), 4)}, "
                f"Max {_fmt(ind.get('max'), 4)}"
            )
        lines.append("")

    drawings = context.get("drawings") or {}
    lines.append(f"## Zeichnungen ({drawings.get('count', 0)})")
    lines.append("(Zeichnungen werden als Z1, Z2, … referenziert – niemals als #N.)")
    for d in drawings.get("items") or []:
        pts = d.get("points")
        pts_text = " → ".join(f"({p[0]}, {_fmt(p[1])})" for p in pts) if pts else ""
        extra = f" · {d.get('label')}" if d.get("label") else ""
        ref = d.get("ref") or f"Z{int(d.get('index', 0)) + 1}"
        label = d.get("typeLabel") or d.get("type")
        lines.append(f"- {ref} (Zeichnung {int(d.get('index', 0)) + 1}) {label} {pts_text}{extra}".rstrip())
    if not (drawings.get("items") or []):
        lines.append("- keine Zeichnungen")
    lines.append("")

    trades = context.get("trades") or {}
    lines.append(f"## Trades & Backtest ({trades.get('count', 0)} Trades, {trades.get('closed', 0)} geschlossen)")
    perf = trades.get("performance") or {}
    if perf:
        lines.append("- Kennzahlen: " + ", ".join(f"{k}={v}" for k, v in sorted(perf.items())
                                                   if isinstance(v, (int, float, str, bool))))
    else:
        lines.append("- keine Kennzahlen")
    for t in trades.get("items") or []:
        label = t.get("kind") or t.get("side") or "trade"
        lines.append(
            f"- {label} {t.get('no', '')} @ {_fmt(t.get('price', t.get('entryPrice')))} "
            f"profit={_fmt(t.get('profit'))}"
        )
    lines.append("")

    plugins = context.get("plugins") or {}
    lines.append("## Plugins")
    lines.append(f"- globalLines: {len(plugins.get('globalLines') or [])}, "
                 f"rsiLines: {len(plugins.get('rsiLines') or [])}, "
                 f"volumeProfiles: {len(plugins.get('volumeProfiles') or [])}, "
                 f"indicatorRows: {len(plugins.get('indicatorRows') or [])}")
    for line in plugins.get("rsiLines") or []:
        if isinstance(line, dict):
            lines.append(f"- RSI-Linie {line.get('id')}: {_fmt(line.get('value'))}")
    notes = context.get("notes") or []
    if notes:
        lines.append("")
        lines.append("## Hinweise")
        for note in notes:
            lines.append(f"- {note}")
    return "\n".join(lines).rstrip() + "\n"
