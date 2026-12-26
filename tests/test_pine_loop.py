"""Tests für den Pine-Strategie-Loop (A3)."""

from __future__ import annotations

import json
import pathlib
import sys

import pytest

ROOT = pathlib.Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import pine_loop  # noqa: E402

DATASET_ID = "alpaca-stock_test_5m"


def make_base(tmp_path):
    base = tmp_path
    ds = base / "site" / "datasets"
    ds.mkdir(parents=True)
    times = [1766700000000 + i * 300000 for i in range(6)]
    bars = [
        {"time": t, "open": 100 + i, "high": 102 + i, "low": 99 + i, "close": 101 + i, "volume": 1000 + i}
        for i, t in enumerate(times)
    ]
    payload = {
        "meta": {
            "title": "Lumen × OpenPineScript", "symbol": "TEST · 5m · Alpaca IEX", "short": "TEST",
            "timeframe": "5m", "intervalMs": 300000, "provider": "alpaca-stock",
            "bars": len(bars), "from": times[0], "to": times[-1],
            "strategy": "Old Strategy", "fast": 38, "slow": 80, "rsi": 21,
            "smaLabels": ["SMA 38", "SMA 80"], "rsiLabel": "RSI 21",
            "levels": [{"value": 70, "label": "70"}], "source": "test", "generatedAt": "old",
        },
        "bars": bars,
        "pineSma": {"fast": [None] * 6, "slow": [None] * 6},
        "pineRsi": {"rsi": [50.0] * 6},
        "trades": [],
        "walletTrades": [],
        "performance": {"net_profit": 0},
    }
    blob = "// Automatisch erzeugt\nwindow.LUMEN_PINE = " + json.dumps(payload) + ";\n"
    (ds / f"{DATASET_ID}.js").write_text(blob, encoding="utf-8")
    return base, payload


def read_payload(base):
    raw = (base / "site" / "datasets" / f"{DATASET_ID}.js").read_text(encoding="utf-8")
    marker = "window.LUMEN_PINE = "
    text = raw[raw.index(marker) + len(marker):].strip().rstrip(";")
    return json.loads(text)


def make_fake_runner(base, *, plots=("Plot A", "Plot B", "Plot C"), raise_error=None,
                     align_offset=0, write_trades=True):
    def runner(source, df, out_dir):
        if raise_error:
            raise RuntimeError(raise_error)
        out = pathlib.Path(out_dir)
        cols = ["time", "open", "high", "low", "close", "volume"] + list(plots)
        rows = [",".join(cols)]
        for i, row in enumerate(df.itertuples(index=False)):
            t = row.time.strftime("%Y-%m-%dT%H:%M:%S.000Z")
            vals = [t, "100", "102", "99", "101", "1000"]
            vals += [str(10 + i + p + align_offset) for p in range(len(plots))]
            rows.append(",".join(vals))
        (out / "chart.csv").write_text("\n".join(rows) + "\n", encoding="utf-8")
        if write_trades:
            (out / "trades.csv").write_text(
                "Trade #,Type,Signal,Date/Time,Price,Contracts,Profit,Profit %,Cum. Profit\n"
                "1,Entry Long,Long,2025-12-26T00:00:00.000Z,101,1,0,0,0\n"
                "1,Exit Long,Close Long,2025-12-26T01:00:00.000Z,105,1,4,3.96,4\n",
                encoding="utf-8",
            )
        (out / "summary.json").write_text(json.dumps({
            "net_profit": 4.0, "net_profit_percent": 0.04, "total_closed_trades": 1,
        }), encoding="utf-8")
        return {"performance": {"net_profit": 4.0}}
    return runner


def test_run_pine_updates_dataset_and_results(tmp_path):
    base, _ = make_base(tmp_path)
    result = pine_loop.run_pine(
        base, DATASET_ID, "My_Strategy", "//@version=5\nstrategy('t')\nplot(close)\n",
        run_backtest=make_fake_runner(base),
    )
    assert result["ok"] is True
    assert result["name"] == "my_strategy"
    assert result["datasetId"] == DATASET_ID
    assert (base / "pine" / "my_strategy.pine").is_file()
    results_dir = base / "results" / "my_strategy" / DATASET_ID
    assert results_dir.is_dir()
    assert (results_dir / "chart.csv").is_file()
    assert (results_dir / "trades.csv").is_file()
    assert (results_dir / "summary.json").is_file()
    assert result["resultsDir"] == f"results/my_strategy/{DATASET_ID}"
    assert result["plots"] == ["Plot A", "Plot B", "Plot C"]
    assert result["trades"] == 2

    payload = read_payload(base)
    assert payload["meta"]["strategy"] == "my_strategy (Pine Script v5)"
    assert payload["meta"]["smaLabels"] == ["Plot A", "Plot B"]
    assert payload["pineSma"]["fast"][0] == 10.0
    assert payload["pineSma"]["slow"][0] == 11.0
    assert payload["extraPlots"][0]["label"] == "Plot C"
    assert payload["extraPlots"][0]["values"][0] == 12.0
    assert payload["pineRsi"]["rsi"] == [50.0] * 6
    assert len(payload["walletTrades"]) == 2
    assert payload["performance"]["net_profit"] == 4.0
    assert "buyAndHoldPercent" in payload["performance"]


def test_results_are_namespaced_per_dataset(tmp_path):
    base, _ = make_base(tmp_path)
    # zweites Dataset mit gleicher Strategie
    other = "alpaca-stock_other_15m"
    old = (base / "site" / "datasets" / f"{DATASET_ID}.js").read_text(encoding="utf-8")
    (base / "site" / "datasets" / f"{other}.js").write_text(old, encoding="utf-8")
    r1 = pine_loop.run_pine(base, DATASET_ID, "same", "//@version=5\nplot(close)\n",
                            run_backtest=make_fake_runner(base))
    r2 = pine_loop.run_pine(base, other, "same", "//@version=5\nplot(close)\n",
                            run_backtest=make_fake_runner(base))
    assert r1["resultsDir"] != r2["resultsDir"]
    assert (base / "results" / "same" / DATASET_ID).is_dir()
    assert (base / "results" / "same" / other).is_dir()


def test_validation_and_missing_dataset(tmp_path):
    base, _ = make_base(tmp_path)
    with pytest.raises(pine_loop.PineLoopError) as exc:
        pine_loop.run_pine(base, DATASET_ID, "bad name!", "//@version=5\nplot(close)\n")
    assert exc.value.code == "VALIDATION"
    with pytest.raises(pine_loop.PineLoopError) as exc:
        pine_loop.run_pine(base, DATASET_ID, "ok", "   ")
    assert exc.value.code == "VALIDATION"
    with pytest.raises(pine_loop.PineLoopError) as exc:
        pine_loop.run_pine(base, "missing-ds", "ok", "//@version=5\nplot(close)\n")
    assert exc.value.code == "DATASET_NOT_FOUND"


def test_backtest_error_keeps_dataset_and_cleans_temp(tmp_path):
    base, _ = make_base(tmp_path)
    before = (base / "site" / "datasets" / f"{DATASET_ID}.js").read_text(encoding="utf-8")
    with pytest.raises(pine_loop.PineLoopError) as exc:
        pine_loop.run_pine(base, DATASET_ID, "broken", "//@version=5\nplot(\n",
                           run_backtest=make_fake_runner(base, raise_error="compile failed"))
    assert exc.value.code == "PINE_ERROR"
    assert "compile failed" in str(exc.value)
    assert (base / "site" / "datasets" / f"{DATASET_ID}.js").read_text(encoding="utf-8") == before
    parent = base / "results" / "broken"
    leftovers = list(parent.glob(".*")) if parent.exists() else []
    assert leftovers == []
    assert not (parent / DATASET_ID).exists()


def test_real_time_misalignment_is_rejected(tmp_path):
    base, _ = make_base(tmp_path)
    before = (base / "site" / "datasets" / f"{DATASET_ID}.js").read_text(encoding="utf-8")

    def runner(source, df, out_dir):
        out = pathlib.Path(out_dir)
        rows = ["time,open,high,low,close,volume,Plot"]
        for i, row in enumerate(df.itertuples(index=False)):
            t = (row.time + __import__("datetime").timedelta(seconds=60)).strftime("%Y-%m-%dT%H:%M:%S.000Z")
            rows.append(f"{t},1,2,0.5,1.5,10,50")
        (out / "chart.csv").write_text("\n".join(rows) + "\n", encoding="utf-8")
        return {}

    with pytest.raises(pine_loop.PineLoopError) as exc:
        pine_loop.run_pine(base, DATASET_ID, "badtimes", "//@version=5\nplot(close)\n",
                           run_backtest=runner)
    assert exc.value.code == "PINE_ERROR"
    assert "Misalignment" in exc.value.message
    assert (base / "site" / "datasets" / f"{DATASET_ID}.js").read_text(encoding="utf-8") == before


def test_real_openpinescript_smoke(tmp_path):
    pytest.importorskip("openpinescript")
    base, payload = make_base(tmp_path)
    # genügend Bars für einen echten Lauf
    bars = []
    for i in range(60):
        price = 100 + (i % 10) * 0.5 + i * 0.1
        bars.append({
            "time": 1766700000000 + i * 300000,
            "open": price, "high": price + 1, "low": price - 1, "close": price + 0.2, "volume": 1000,
        })
    payload["bars"] = bars
    payload["pineSma"] = {"fast": [None] * len(bars), "slow": [None] * len(bars)}
    payload["pineRsi"] = {"rsi": [50.0] * len(bars)}
    blob = "// Automatisch erzeugt\nwindow.LUMEN_PINE = " + json.dumps(payload) + ";\n"
    (base / "site" / "datasets" / f"{DATASET_ID}.js").write_text(blob, encoding="utf-8")
    source = (
        "//@version=5\n"
        "strategy(\"Smoke\", overlay=true)\n"
        "fast = ta.sma(close, 3)\n"
        "slow = ta.sma(close, 5)\n"
        "plot(fast, \"Fast\")\nplot(slow, \"Slow\")\n"
        "if ta.crossover(fast, slow)\n    strategy.entry(\"L\", strategy.long)\n"
        "if ta.crossunder(fast, slow)\n    strategy.close(\"L\")\n"
    )
    result = pine_loop.run_pine(base, DATASET_ID, "smoke", source)
    assert result["ok"] is True
    assert result["plots"] == ["Fast", "Slow"]
    updated = read_payload(base)
    assert len(updated["bars"]) == 60
    assert updated["pineSma"]["fast"][-1] is not None
