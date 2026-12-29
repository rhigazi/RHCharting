"""Tests für A24: unabhängige Modellbewertung (Labels, Metriken, Reports)."""
from __future__ import annotations

import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import model_eval  # noqa: E402


def test_atr_and_swing_labels_conflict_tie():
    high = [10, 11, 12, 10, 10, 10]
    low = [9, 8, 7, 9, 9, 9]
    close = [9.5, 9.5, 9.5, 9.5, 9.5, 9.5]
    rule = {"window_left": 1, "window_right": 1, "min_move_atr": 0.1, "atr_period": 2}
    labels, moves, atr = model_eval.swing_labels(high, low, close, rule)
    assert atr[0] is None and atr[1] is not None
    # Bar 2 ist Hoch- und Tief-Kandidat mit Gleichstand -> weder Hoch noch Tief (neutral).
    assert labels[2] == 0
    # Ränder ohne vollständiges Fenster werden ausgeschlossen.
    assert labels[0] is None and labels[5] is None
    # Klares Tief: niedrigster Low im Fenster, Aufwärtsbewegung dominiert.
    labels2, moves2, _ = model_eval.swing_labels(
        [10, 10, 10, 10, 10, 10], [9, 8, 7, 8, 9, 9], close, rule)
    assert labels2[2] == 1
    assert moves2[2] is not None


def test_metrics_perfect_and_zero():
    labels = [None, 1, 0, -1, 0, 1, None]
    moves = [None, 2.0, 0.5, 2.0, 0.4, 1.5, None]
    atr = [None, 1.0, 1.0, 1.0, 1.0, 1.0, None]
    valid = [False, True, True, True, True, True, False]
    perfect = [0, 1, 0, -1, 0, 1, 0]
    m = model_eval.compute_metrics(labels, moves, atr, perfect, valid, tolerance=0)
    assert m["turnF1"] == 1.0
    assert m["event_f1"] == 1.0
    assert m["extra_rate"] == 0.0
    assert m["signals"] == 3
    assert m["hit_rate_bull"] == 1.0 and m["hit_rate_bear"] == 1.0
    zero = [0] * 7
    m0 = model_eval.compute_metrics(labels, moves, atr, zero, valid, tolerance=0)
    assert m0["turnF1"] == 0.0
    assert m0["signals"] == 0
    assert m0["event_recall"] == 0.0


def test_evaluate_report_and_render_markdown():
    n = 40
    bars = []
    for i in range(n):
        # klarer Abwärts-/Aufwärts-Zyklus mit einem Hoch und einem Tief
        price = 100.0 + (i if i < 10 else 19 - i if i < 20 else i - 21 if i < 30 else 39 - i)
        high = price + 2.0 + (8.0 if i == 9 else 0.0)
        low = price - 2.0 - (8.0 if i == 29 else 0.0)
        close = price
        bars.append({"t": 1766700000000 + i * 300000, "o": price, "h": high,
                     "l": low, "c": close, "v": 1000.0})
    # Labels direkt berechnen und als perfekte Vorhersage liefern
    rule = {"type": "swing_high_low", "window_left": 3, "window_right": 3,
            "min_move_atr": 0.5, "atr_period": 5, "future_horizon_bars": 3}
    labels, _, _ = model_eval.swing_labels(
        [b["h"] for b in bars], [b["l"] for b in bars], [b["c"] for b in bars], rule)
    signals = [0 if lab is None else int(lab) for lab in labels]
    valid = [True] * n
    manifest = {
        "id": "demo", "name": "Demo", "version": "1.0.0", "task": "turning_point",
        "inputs": {"timeframes": ["5m"]},
        "outputs": [
            {"key": "prob_high", "kind": "probability", "semantic": "high_probability"},
            {"key": "prob_neutral", "kind": "probability", "semantic": "neutral_probability"},
            {"key": "prob_low", "kind": "probability", "semantic": "low_probability"},
            {"key": "signal", "kind": "signal", "semantic": "signal"},
            {"key": "valid_features", "kind": "boolean", "semantic": "valid"},
        ],
        "evaluation": {"type": "turning_point", "label_rule": rule,
                       "threshold": 0.5, "cooldown_bars": 5},
        "training": {"splits": {"train": {"start": "2025-01-01T00:00:00Z",
                                          "end": "2026-12-31T00:00:00Z"}}},
        "reference_metrics": {"val_f1": 0.4},
    }
    payload = {"meta": {"short": "TEST", "timeframe": "5m"}}
    response = {"bars": n, "outputs": {
        "prob_high": [0.0] * n, "prob_neutral": [1.0] * n, "prob_low": [0.0] * n,
        "signal": signals, "valid_features": valid,
    }}
    rep = model_eval.evaluate(manifest, payload, bars, response, {})
    assert rep["metrics"]["turnF1"] == 1.0
    assert rep["warnings"]  # Trainings-Split überlappt -> Warnung
    assert rep["referenceMetrics"]["val_f1"] == 0.4
    rep.update({"modelId": "demo", "modelVersion": "1.0.0", "datasetId": "ds",
                "evaluatedAt": "2026-12-29T00:00:00Z"})
    md = model_eval.render_markdown(rep)
    assert "Turn-F1" in md and "Warnungen" in md and "Referenzwerte" in md


def test_split_warnings_no_overlap():
    manifest = {"training": {"splits": {
        "train": {"start": "2025-01-01T00:00:00Z", "end": "2025-06-01T00:00:00Z"},
    }}}
    bars = [{"t": 1766700000000}, {"t": 1766700300000}]
    assert model_eval.split_overlap_warnings(manifest, bars, "ds", "TEST") == []
