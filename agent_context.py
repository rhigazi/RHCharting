#!/usr/bin/env python3
"""Kompakter, deterministischer Chart-Kontext (A6).

Baut aus Dataset-Payload, Workspace-State und optionalem Live-Chart-State
(getState) einen größenbegrenzten Kontext für Analyse/Prompts — als JSON
oder kompaktes Markdown. Fehlende Daten/Plugins ergeben Hinweise statt
Exceptions; Secrets werden nie aufgenommen.
"""

from __future__ import annotations

import json
import math
from pathlib import Path

import pine_loop

DEFAULT_LIMITS = {"bars": 20, "drawings": 20, "trades": 10, "indicators": 20}
MAX_LIMITS = {"bars": 200, "drawings": 200, "trades": 100, "indicators": 50}
DATASET_RE = pine_loop.DATASET_RE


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


def _collect_indicators(payload):
    """Aktuelle Indikatorwerte aus Legacy-Pine- und generischen Bundle-Datasets."""
    items = []
    if isinstance(payload.get("indicators"), list):
        for ind in payload["indicators"]:
            if not isinstance(ind, dict):
                continue
            for out in ind.get("outputs") or []:
                if not isinstance(out, dict):
                    continue
                items.append({
                    "id": ind.get("id"),
                    "label": out.get("label") or out.get("key") or ind.get("name") or ind.get("id"),
                    "pane": ind.get("pane") or "overlay",
                    "latest": _last_finite(out.get("values")),
                })
        return items
    sma_labels = payload.get("meta", {}).get("smaLabels") or ["SMA fast", "SMA slow"]
    sma = payload.get("pineSma") if isinstance(payload.get("pineSma"), dict) else {}
    for key, label in zip(("fast", "slow"), (sma_labels + ["SMA slow"])[:2]):
        if key in sma:
            items.append({
                "id": "PINE_SMA", "label": label, "pane": "overlay",
                "latest": _last_finite(sma.get(key)),
            })
    rsi = payload.get("pineRsi") if isinstance(payload.get("pineRsi"), dict) else {}
    rsi_label = payload.get("meta", {}).get("rsiLabel") or "RSI"
    for key, values in rsi.items():
        if isinstance(values, list):
            items.append({
                "id": "PINE_RSI21" if key == "rsi" else f"PINE_{str(key).upper()}",
                "label": rsi_label if key == "rsi" else str(key),
                "pane": "separate",
                "latest": _last_finite(values),
            })
    for extra in payload.get("extraPlots") or []:
        if isinstance(extra, dict):
            items.append({
                "id": "PINE_EXTRA",
                "label": extra.get("label") or extra.get("key") or "Plot",
                "pane": "overlay",
                "latest": _last_finite(extra.get("values")),
            })
    return items


def _compact_drawing(item, index):
    if isinstance(item, (list, tuple)):
        kind = str(item[0]) if item else "drawing"
        points = [p for p in item[1:3] if isinstance(p, (list, tuple)) and len(p) >= 2]
        out = {"index": index, "type": kind}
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
        out = {"index": index, "type": str(item.get("type") or item.get("kind") or "drawing")}
        for key in ("points", "price", "time", "color", "label", "text"):
            if key in item:
                out[key] = item[key]
        return out
    return {"index": index, "type": "unknown"}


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


def build_context(base_dir, dataset_id, *, workspace_state=None, chart_state=None,
                  plugin_state=None, limits=None, state_exists=None):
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

    context = {
        "ok": True,
        "datasetId": dataset_id,
        "dataset": _safe_meta(meta, dataset_id),
        "range": range_out,
        "liveState": compact_chart,
        "priceSummary": _price_summary(bars),
        "lastBars": [x for x in (_compact_bar(b) for b in shown_bars) if x is not None],
        "indicators": indicators,
        "drawings": _collect_drawings(workspace_state, lim["drawings"], notes),
        "trades": _collect_trades(payload, base_dir, dataset_id, lim["trades"], notes),
        "plugins": _collect_plugins(base_dir, workspace_state, plugin_state, notes, ind_limit),
        "limits": lim,
        "notes": notes,
    }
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
    else:
        lines.append("- Sichtbarer Bereich: nicht verfügbar")
    price = context.get("priceSummary")
    if isinstance(price, dict):
        lines.append(
            f"- Preis: letzter Schluss {_fmt(price.get('lastClose'))}, "
            f"Veränderung {_fmt(price.get('changePercent'))} %"
        )
    lines.append("")

    bars = context.get("lastBars") or []
    lines.append(f"## Letzte Bars ({len(bars)})")
    if bars:
        lines.append("| Zeit (UTC ms) | O | H | L | C | V |")
        lines.append("|---|---|---|---|---|---|")
        for b in bars:
            lines.append(
                f"| {b.get('time')} | {_fmt(b.get('open'))} | {_fmt(b.get('high'))} | "
                f"{_fmt(b.get('low'))} | {_fmt(b.get('close'))} | {_fmt(b.get('volume'), 0)} |"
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

    drawings = context.get("drawings") or {}
    lines.append(f"## Zeichnungen ({drawings.get('count', 0)})")
    for d in drawings.get("items") or []:
        pts = d.get("points")
        pts_text = " → ".join(f"({p[0]}, {_fmt(p[1])})" for p in pts) if pts else ""
        extra = f" · {d.get('label')}" if d.get("label") else ""
        lines.append(f"- #{d.get('index')} {d.get('type')} {pts_text}{extra}".rstrip())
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
