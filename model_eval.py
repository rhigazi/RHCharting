"""Unabhängige Qualitätsbewertung für Modellpakete (ohne Modellcode).

Berechnet Turning-Point-Labels selbst aus OHLCV-Bars (swing_high_low), vergleicht mit den
Modell-Ausgaben und erzeugt JSON-/Markdown-Reports. Siehe docs/rhcharting-model-package-v1.md.
"""
from __future__ import annotations

import math
from datetime import datetime, timezone


def _finite(x):
    return isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(float(x))


def atr_wilder(high, low, close, period=14):
    n = len(close)
    out = [None] * n
    if n == 0 or period <= 0:
        return out
    tr = [0.0] * n
    tr[0] = high[0] - low[0]
    for i in range(1, n):
        tr[i] = max(
            high[i] - low[i],
            abs(high[i] - close[i - 1]),
            abs(low[i] - close[i - 1]),
        )
    if n < period:
        return out
    first = sum(tr[:period]) / period
    out[period - 1] = first
    prev = first
    for i in range(period, n):
        prev = (prev * (period - 1) + tr[i]) / period
        out[i] = prev
    return out


def swing_labels(high, low, close, rule):
    """Liefert label_turn: -1 Hoch, +1 Tief, 0 neutral, None ausgeschlossen."""
    n = len(close)
    wl = int(rule.get("window_left", 6))
    wr = int(rule.get("window_right", rule.get("future_horizon_bars", 6)))
    min_move = float(rule.get("min_move_atr", 1.5))
    atr_period = int(rule.get("atr_period", 14))
    atr = atr_wilder(high, low, close, atr_period)
    labels = [None] * n
    moves = [None] * n
    for i in range(wl, n - wr):
        a = atr[i]
        if not _finite(a) or a == 0:
            continue
        window_high = max(high[i - wl:i + wr + 1])
        window_low = min(low[i - wl:i + wr + 1])
        fut_min_low = min(low[i + 1:i + wr + 1])
        fut_max_high = max(high[i + 1:i + wr + 1])
        drop = high[i] - fut_min_low
        rise = fut_max_high - low[i]
        high_mask = (high[i] == window_high) and (drop >= min_move * a)
        low_mask = (low[i] == window_low) and (rise >= min_move * a)
        if high_mask and low_mask:
            if drop / a > rise / a:
                low_mask = False
            elif rise / a > drop / a:
                high_mask = False
            else:
                high_mask = False
                low_mask = False
        if high_mask:
            labels[i] = -1
            moves[i] = drop / a
        elif low_mask:
            labels[i] = 1
            moves[i] = rise / a
        else:
            labels[i] = 0
            moves[i] = max(rise, drop) / a
    return labels, moves, atr


def _class_counts(y_true, y_pred, cls):
    tp = fp = fn = 0
    for t, p in zip(y_true, y_pred):
        if p == cls and t == cls:
            tp += 1
        elif p == cls and t != cls:
            fp += 1
        elif p != cls and t == cls:
            fn += 1
    precision = tp / (tp + fp) if (tp + fp) else 0.0
    recall = tp / (tp + fn) if (tp + fn) else 0.0
    f1 = 2 * precision * recall / (precision + recall) if (precision + recall) else 0.0
    return {"tp": tp, "fp": fp, "fn": fn, "precision": precision, "recall": recall, "f1": f1}


def compute_metrics(labels, moves, atr, predictions, valid, tolerance):
    n = len(labels)
    idx = [i for i in range(n) if labels[i] is not None]
    y_true = [labels[i] for i in idx]
    y_pred = []
    for i in idx:
        p = predictions[i] if i < len(predictions) else None
        y_pred.append(int(p) if p in (-1, 0, 1) else 0)
    high = _class_counts(y_true, y_pred, -1)
    low = _class_counts(y_true, y_pred, 1)
    macro_f1 = (high["f1"] + low["f1"]) / 2.0
    macro_precision = (high["precision"] + low["precision"]) / 2.0
    macro_recall = (high["recall"] + low["recall"]) / 2.0

    pred_sig = {i: int(predictions[i]) for i in range(n)
                if i < len(predictions) and predictions[i] in (-1, 0, 1) and predictions[i] != 0}
    label_sig = {i: labels[i] for i in idx if labels[i] != 0}
    tol = max(0, int(tolerance))
    # Event matching within +/- tolerance bars, same side.
    pred_hit = {}
    for i, s in pred_sig.items():
        pred_hit[i] = any(label_sig.get(j) == s for j in range(i - tol, i + tol + 1))
    label_hit = {}
    for j, s in label_sig.items():
        label_hit[j] = any(pred_sig.get(i) == s for i in range(j - tol, j + tol + 1))
    hits_high = sum(1 for j, s in label_sig.items() if s == -1 and label_hit.get(j))
    misses_high = sum(1 for j, s in label_sig.items() if s == -1 and not label_hit.get(j))
    hits_low = sum(1 for j, s in label_sig.items() if s == 1 and label_hit.get(j))
    misses_low = sum(1 for j, s in label_sig.items() if s == 1 and not label_hit.get(j))
    hits_pred = sum(1 for i, ok in pred_hit.items() if ok)
    extra = sum(1 for i, ok in pred_hit.items() if not ok)
    model_sigs = len(pred_sig)
    labels_total = len(label_sig)
    hits = hits_high + hits_low
    event_precision = hits / (hits + extra) if (hits + extra) else 0.0
    event_recall = hits / labels_total if labels_total else 0.0
    event_precision2 = hits_pred / model_sigs if model_sigs else 0.0
    event_recall2 = hits / labels_total if labels_total else 0.0
    event_f1 = (2 * event_precision2 * event_recall2 / (event_precision2 + event_recall2)
                if (event_precision2 + event_recall2) else 0.0)
    hit_rate_high = hits_high / (hits_high + misses_high) if (hits_high + misses_high) else 0.0
    hit_rate_low = hits_low / (hits_low + misses_low) if (hits_low + misses_low) else 0.0
    hit_avg = (hit_rate_high + hit_rate_low) / 2.0 if (hits_high + misses_high + hits_low + misses_low) else 0.0
    extra_rate = extra / model_sigs if model_sigs else 0.0
    dists = []
    for i in pred_sig:
        if i < len(atr) and _finite(atr[i]) and atr[i] != 0 and moves[i] is not None:
            dists.append(float(moves[i]))
    mean_atr_dist = sum(dists) / len(dists) if dists else None
    atr_quality = (1.0 / (1.0 + mean_atr_dist)) if mean_atr_dist is not None else 0.0
    valid_bars = sum(1 for v in valid if v) if valid is not None else n
    eval_count = len(idx)
    return {
        "bars": n,
        "evaluatedBars": eval_count,
        "excludedBars": n - eval_count,
        "signalRate": round(model_sigs / eval_count, 4) if eval_count else 0.0,
        "validRate": round(valid_bars / n, 4) if n else 0.0,
        "signals": model_sigs,
        "labelsTotal": labels_total,
        "labelsHigh": high["tp"] + high["fn"],
        "labelsLow": low["tp"] + low["fn"],
        "turnF1": round(macro_f1, 4),
        "turnPrecision": round(macro_precision, 4),
        "turnRecall": round(macro_recall, 4),
        "high": {k: (round(v, 4) if isinstance(v, float) else v) for k, v in high.items()},
        "low": {k: (round(v, 4) if isinstance(v, float) else v) for k, v in low.items()},
        "event_precision": round(event_precision2, 4),
        "event_recall": round(event_recall2, 4),
        "event_f1": round(event_f1, 4),
        "labelEventPrecision": round(event_precision, 4),
        "labelEventRecall": round(event_recall, 4),
        "hits_bull": hits_low,
        "misses_bull": misses_low,
        "hits_bear": hits_high,
        "misses_bear": misses_high,
        "hit_rate_bull": round(hit_rate_low, 4),
        "hit_rate_bear": round(hit_rate_high, 4),
        "hit_avg": round(hit_avg, 4),
        "extra": extra,
        "extra_rate": round(extra_rate, 4),
        "mean_atr_dist": round(mean_atr_dist, 4) if mean_atr_dist is not None else None,
        "atr_quality": round(atr_quality, 4),
    }


def _parse_iso_ms(value):
    if not isinstance(value, str) or not value.strip():
        return None
    s = value.strip().replace("Z", "+00:00")
    try:
        dt = datetime.fromisoformat(s)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return int(dt.timestamp() * 1000)
    except Exception:
        return None


def split_overlap_warnings(manifest, bars, dataset_id, symbol=""):
    warnings = []
    training = manifest.get("training")
    if not isinstance(training, dict):
        return warnings
    splits = training.get("splits")
    if not isinstance(splits, dict) or not bars:
        return warnings
    data_from = min(int(b["t"]) for b in bars)
    data_to = max(int(b["t"]) for b in bars)
    for name, spec in splits.items():
        if not isinstance(spec, dict):
            continue
        start = _parse_iso_ms(spec.get("start"))
        end = _parse_iso_ms(spec.get("end"))
        if start is None or end is None:
            continue
        overlap = max(start, data_from) <= min(end, data_to)
        if overlap:
            syms = spec.get("symbols") if isinstance(spec.get("symbols"), list) else None
            sym_note = ""
            if syms and symbol:
                inside = symbol.upper() in {str(s).upper() for s in syms}
                sym_note = " (Symbol im Split)" if inside else " (Symbol nicht in Split-Symbolen, Zeitraum überlappt)"
            warnings.append(
                f"Dataset-Zeitraum überlappt Trainings-Split '{name}'{sym_note}; "
                "Ergebnis ist keine Out-of-Sample-Bewertung."
            )
    return warnings


def evaluate(manifest, payload, request_bars, response, params):
    outputs = response["outputs"]
    n = len(request_bars)
    high = [float(b["h"]) for b in request_bars]
    low = [float(b["l"]) for b in request_bars]
    close = [float(b["c"]) for b in request_bars]
    ev = manifest.get("evaluation") or {}
    rule = ev.get("label_rule") or {}
    labels, moves, atr = swing_labels(high, low, close, rule)
    tolerance = int(rule.get("window_right", rule.get("future_horizon_bars", 6)))
    pred_key = "signal"
    for spec in manifest["outputs"]:
        if spec.get("semantic") == "signal":
            pred_key = spec["key"]
            break
    predictions = outputs.get(pred_key, [0] * n)
    valid = None
    for spec in manifest["outputs"]:
        if spec.get("semantic") == "valid" and spec["kind"] == "boolean":
            valid = outputs.get(spec["key"])
            break
    if valid is None:
        valid = [True] * n
    # Only evaluate bars with valid_features true and a defined label.
    if valid is not None:
        labels = [labels[i] if valid[i] else None for i in range(n)]
    metrics = compute_metrics(labels, moves, atr, predictions, valid, tolerance)
    symbol = str((payload.get("meta") or {}).get("short") or "").upper()
    warnings = split_overlap_warnings(manifest, request_bars, "", symbol)
    train = manifest.get("inputs", {}).get("timeframes") or []
    tf = str((payload.get("meta") or {}).get("timeframe") or "")
    if tf and train and tf not in train:
        warnings.append(f"Timeframe {tf} ist nicht in den trainierten Timeframes {train}.")
    params_out = {
        "threshold": (params or {}).get("threshold", ev.get("threshold")),
        "cooldown_bars": (params or {}).get("cooldown_bars", ev.get("cooldown_bars")),
    }
    return {
        "schema": "rhcharting.model-eval",
        "schema_version": 1,
        "model": {
            "id": manifest["id"], "name": manifest["name"], "version": manifest["version"],
            "task": manifest["task"],
        },
        "params": params_out,
        "labelRule": rule,
        "metrics": metrics,
        "warnings": warnings,
        "referenceMetrics": manifest.get("reference_metrics") or {},
        "validRate": metrics["validRate"],
        "signalRate": metrics["signalRate"],
    }


def render_markdown(report):
    m = report.get("metrics") or {}
    lines = [
        f"# Modell-Bewertung: {report.get('modelId')} {report.get('modelVersion')}",
        "",
        f"- **Dataset:** `{report.get('datasetId')}`",
        f"- **Datum:** {report.get('evaluatedAt')}",
        f"- **Parameter:** Threshold={report.get('params', {}).get('threshold')}, "
        f"Cooldown={report.get('params', {}).get('cooldown_bars')}",
        f"- **Label-Regel:** `{report.get('labelRule', {}).get('type')}` "
        f"(wl={report.get('labelRule', {}).get('window_left')}, "
        f"wr={report.get('labelRule', {}).get('window_right')}, "
        f"min_move_atr={report.get('labelRule', {}).get('min_move_atr')})",
        "",
        "## Kennzahlen",
        "",
        "| Metrik | Wert |",
        "|---|---|",
        f"| Bars / bewertet / ausgeschlossen | {m.get('bars')} / {m.get('evaluatedBars')} / {m.get('excludedBars')} |",
        f"| Signale / Signalrate | {m.get('signals')} / {round((m.get('signalRate') or 0) * 100, 2)} % |",
        f"| gültige Features | {round((m.get('validRate') or 0) * 100, 2)} % |",
        f"| Turn-F1 (Macro Hoch/Tief) | {m.get('turnF1')} |",
        f"| Precision / Recall (Macro) | {m.get('turnPrecision')} / {m.get('turnRecall')} |",
        f"| Event-F1 / Precision / Recall | {m.get('event_f1')} / {m.get('event_precision')} / {m.get('event_recall')} |",
        f"| Hit-Rate Hoch / Tief / Ø | {m.get('hit_rate_bear')} / {m.get('hit_rate_bull')} / {m.get('hit_avg')} |",
        f"| Extra-Rate | {m.get('extra_rate')} ({m.get('extra')} von {m.get('signals')}) |",
        f"| mean ATR-Abstand / ATR-Qualität | {m.get('mean_atr_dist')} / {m.get('atr_quality')} |",
        "",
    ]
    ref = report.get("referenceMetrics") or {}
    if ref:
        lines += ["## Referenzwerte des Erzeugers", ""]
        for k, v in ref.items():
            lines.append(f"- `{k}`: {v}")
        lines.append("")
    warnings = report.get("warnings") or []
    if warnings:
        lines += ["## Warnungen", ""]
        for w in warnings:
            lines.append(f"- {w}")
        lines.append("")
    return "\n".join(lines)


def compare_models(manager, model_ids, dataset_id, params=None, eval_prefix=None):
    rows = []
    reports = []
    for mid in model_ids:
        rep = manager.evaluate_model(mid, dataset_id, params,
                                     eval_id=(f"{eval_prefix}-{mid}" if eval_prefix else None))
        reports.append(rep)
        m = rep["metrics"]
        rows.append({
            "modelId": mid,
            "modelVersion": rep["modelVersion"],
            "datasetId": dataset_id,
            "turnF1": m["turnF1"],
            "turnPrecision": m["turnPrecision"],
            "turnRecall": m["turnRecall"],
            "event_f1": m["event_f1"],
            "hit_avg": m["hit_avg"],
            "extra_rate": m["extra_rate"],
            "signals": m["signals"],
            "signalRate": m["signalRate"],
            "validRate": m["validRate"],
            "jsonPath": rep.get("jsonPath"),
            "warnings": rep.get("warnings") or [],
        })
    return {"schema": "rhcharting.model-compare", "schema_version": 1,
            "datasetId": dataset_id, "params": params or {}, "rows": rows, "reports": reports}
