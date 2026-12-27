"""Tests für Strategie-Vergleich und Parameter-Sweep (A7)."""

from __future__ import annotations

import functools
import json
import pathlib
import socketserver
import subprocess
import sys
import threading
import urllib.error
import urllib.request

import pytest

ROOT = pathlib.Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import agent_bridge  # noqa: E402
import pine_loop  # noqa: E402
import pine_sweep  # noqa: E402
import serve  # noqa: E402

DATASET_ID = "alpaca-stock_test_5m"
TOKEN = "sweep-test-token"
STRATEGY = (
    "//@version=5\n"
    "strategy(\"Sweep\", overlay=true)\n"
    "fastLen = input.int(10, \"SMA fast\")\n"
    "slowLen = input.int(30, \"SMA slow\")\n"
    "plot(ta.sma(close, fastLen), \"Fast\")\n"
    "plot(ta.sma(close, slowLen), \"Slow\")\n"
)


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
            "title": "Test", "symbol": "TEST · 5m", "short": "TEST", "timeframe": "5m",
            "intervalMs": 300000, "provider": "alpaca-stock", "bars": len(bars),
            "from": times[0], "to": times[-1], "strategy": "Old", "smaLabels": ["SMA 10", "SMA 30"],
            "rsiLabel": "RSI 21", "generatedAt": "old",
        },
        "bars": bars,
        "pineSma": {"fast": [None] * 6, "slow": [None] * 6},
        "pineRsi": {"rsi": [50.0] * 6},
        "trades": [],
        "walletTrades": [],
        "performance": {},
    }
    (ds / f"{DATASET_ID}.js").write_text(
        "// Automatisch erzeugt\nwindow.LUMEN_PINE = " + json.dumps(payload) + ";\n", encoding="utf-8"
    )
    state = base / "state"
    state.mkdir(parents=True)
    (state / f"{DATASET_ID}.json").write_text(json.dumps({
        "version": 1, "datasetId": DATASET_ID, "updatedAt": "2026-01-01T00:00:00Z",
        "drawings": {"version": 3, "drawings": [["horizontal", [times[1], 100.5], [times[1], 100.5], "105", {}]]},
        "indicators": {"version": 1, "rows": [{"key": "indicator-1", "id": "PINE_SMA", "params": {}}]},
        "appearance": None, "effects": None, "volumeProfiles": [],
    }), encoding="utf-8")
    return base


def make_runner(fail_markers=()):
    def runner(source, df, out_dir):
        out = pathlib.Path(out_dir)
        m = __import__("re").search(r"fastLen\s*=\s*input\.int\((\d+)", source)
        fast = int(m.group(1)) if m else 10
        if str(fast) in {str(x) for x in fail_markers}:
            raise RuntimeError(f"compile failed for fast={fast}")
        cols = ["time", "open", "high", "low", "close", "volume", "Fast", "Slow"]
        rows = [",".join(cols)]
        for i, row in enumerate(df.itertuples(index=False)):
            t = row.time.strftime("%Y-%m-%dT%H:%M:%S.000Z")
            rows.append(f"{t},100,102,99,101,1000,{10 + i + fast},{12 + i}")
        (out / "chart.csv").write_text("\n".join(rows) + "\n", encoding="utf-8")
        (out / "trades.csv").write_text(
            "Trade #,Type,Signal,Date/Time,Price,Contracts,Profit,Profit %,Cum. Profit\n"
            f"1,Entry Long,Long,2025-12-26T00:00:00.000Z,101,1,0,0,0\n"
            f"1,Exit Long,Close Long,2025-12-26T01:00:00.000Z,{101 + fast},1,{fast},3.96,{fast}\n",
            encoding="utf-8",
        )
        (out / "summary.json").write_text(json.dumps({
            "net_profit": fast * 10.0, "net_profit_percent": float(fast),
            "total_closed_trades": 1, "win_rate": 50.0 + fast,
            "max_drawdown_percent": 10.0 - fast, "profit_factor": 1.5,
        }), encoding="utf-8")
        return {}
    return runner


def read_payload(base):
    raw = (base / "site" / "datasets" / f"{DATASET_ID}.js").read_text(encoding="utf-8")
    marker = "window.LUMEN_PINE = "
    return json.loads(raw[raw.index(marker) + len(marker):].strip().rstrip(";"))


def test_grid_validation_and_variant_generation():
    with pytest.raises(pine_sweep.PineSweepError) as exc:
        pine_sweep.validate_grid({})
    assert exc.value.code == "VALIDATION"
    with pytest.raises(pine_sweep.PineSweepError):
        pine_sweep.validate_grid({"fast": []})
    with pytest.raises(pine_sweep.PineSweepError):
        pine_sweep.validate_grid({"bad key": [1]})
    with pytest.raises(pine_sweep.PineSweepError):
        pine_sweep.validate_grid({"fast": [1, 2, 3, 4, 5]}, max_runs=4)
    with pytest.raises(pine_sweep.PineSweepError):
        pine_sweep.validate_grid({"fast": [1]}, max_runs=31)
    clean, total = pine_sweep.validate_grid({"slow": [20, 40], "fast": [5, 10]})
    assert total == 4 and list(clean) == ["fast", "slow"]

    variants = pine_sweep.generate_variants(STRATEGY, {"fast": [5, 10], "slow": [20, 40]})
    assert len(variants) == 4
    assert [v["params"] for v in variants] == [
        {"fast": 5, "slow": 20}, {"fast": 5, "slow": 40},
        {"fast": 10, "slow": 20}, {"fast": 10, "slow": 40},
    ]
    assert "fastLen = input.int(5," in variants[0]["source"]
    assert "slowLen = input.int(20," in variants[0]["source"]
    assert len({v["id"] for v in variants}) == 4

    # Titel-Match statt Variablenname
    titled = 'x = input.int(3, "Period")\nplot(close)\n'
    applied = pine_sweep.apply_params(titled, {"period": 7})
    assert "input.int(7," in applied
    # Platzhalter
    placeholder = "len = {{len}}\n"
    assert pine_sweep.apply_params(placeholder, {"len": 9}) == "len = 9\n"
    with pytest.raises(pine_sweep.PineSweepError):
        pine_sweep.apply_params(STRATEGY, {"unknown": 1})
    with pytest.raises(pine_sweep.PineSweepError):
        pine_sweep.apply_params(STRATEGY, {"fast": 2.5})
    with pytest.raises(pine_sweep.PineSweepError):
        pine_sweep.generate_variants("", {"fast": [1]})


def test_sweep_aggregates_metrics_and_sorts(tmp_path):
    base = make_base(tmp_path)
    result = pine_sweep.run_sweep(
        base, DATASET_ID, "sweep_demo", STRATEGY, {"fast": [5, 20, 10]}, max_runs=10,
        run_backtest=make_runner(),
    )
    assert result["ok"] is True
    assert result["runs"] == 3 and result["succeeded"] == 3 and result["failed"] == 0
    assert result["errors"] == []
    assert [r["params"]["fast"] for r in result["rows"]] == [20, 10, 5]
    best = result["best"]
    assert best["params"] == {"fast": 20}
    assert best["metrics"]["netProfit"] == 200.0
    assert best["metrics"]["netProfitPercent"] == 20.0
    assert best["metrics"]["totalTrades"] == 1
    assert best["metrics"]["winRate"] == 70.0
    assert best["metrics"]["maxDrawdownPercent"] == -10.0
    assert best["metrics"]["trades"] == 1

    sweep_root = base / "results" / "sweeps" / "sweep_demo" / DATASET_ID
    assert (sweep_root / "comparison.json").is_file()
    assert (sweep_root / "comparison.md").is_file()
    assert (base / "pine" / "sweep_demo.pine").is_file()
    for row in result["rows"]:
        d = base / row["resultsDir"]
        assert (d / "chart.csv").is_file() and (d / "trades.csv").is_file()
        assert (d / "summary.json").is_file() and (d / "variant.json").is_file()
    md = result["markdown"]
    assert "# Sweep: sweep_demo · " + DATASET_ID in md
    assert "| 1 |" in md and "20" in md
    assert "**Beste Variante:**" in md


def test_sweep_individual_errors_do_not_abort(tmp_path):
    base = make_base(tmp_path)
    result = pine_sweep.run_sweep(
        base, DATASET_ID, "with_error", STRATEGY, {"fast": [5, 99, 10]},
        run_backtest=make_runner(fail_markers=(99,)),
    )
    assert result["ok"] is True
    assert result["runs"] == 3 and result["succeeded"] == 2 and result["failed"] == 1
    assert len(result["rows"]) == 2
    assert result["errors"][0]["params"] == {"fast": 99}
    assert result["errors"][0]["error"]["code"] == "PINE_ERROR"
    assert "compile failed" in result["errors"][0]["error"]["message"]
    sweep_root = base / "results" / "sweeps" / "with_error" / DATASET_ID
    leftovers = [p for p in sweep_root.iterdir() if p.name.startswith(".")]
    assert leftovers == []
    assert "## Fehler" in result["markdown"]


def test_load_best_variant_updates_dataset_and_preserves_workspace(tmp_path):
    base = make_base(tmp_path)
    result = pine_sweep.run_sweep(
        base, DATASET_ID, "load_demo", STRATEGY, {"fast": [5, 15]}, run_backtest=make_runner(),
    )
    best = result["best"]
    state_path = base / "state" / f"{DATASET_ID}.json"
    state_before = state_path.read_text(encoding="utf-8")
    loaded = pine_sweep.load_variant(base, DATASET_ID, "load_demo", best["variantId"])
    assert loaded["ok"] is True
    assert loaded["variantId"] == best["variantId"]
    assert loaded["trades"] == 2
    payload = read_payload(base)
    assert "load_demo [" + best["variantId"] + "]" in payload["meta"]["strategy"]
    assert payload["meta"]["agentStrategy"]["variantId"] == best["variantId"]
    assert payload["pineSma"]["fast"][-1] is not None
    assert len(payload["trades"]) == 2
    assert payload["performance"]["net_profit"] == 150.0
    assert state_path.read_text(encoding="utf-8") == state_before
    with pytest.raises(pine_sweep.PineSweepError) as exc:
        pine_sweep.load_variant(base, DATASET_ID, "load_demo", "missing")
    assert exc.value.code == "VARIANT_NOT_FOUND" and exc.value.status == 404


class RunningServer:
    def __init__(self, bridge):
        self.bridge = bridge

    def __enter__(self):
        self._old_agent = serve.AGENT
        serve.AGENT = self.bridge
        socketserver.ThreadingTCPServer.allow_reuse_address = True
        self.server = socketserver.ThreadingTCPServer(
            ("127.0.0.1", 0), functools.partial(serve.Handler, directory=str(serve.ROOT))
        )
        self.server.daemon_threads = True
        self.port = self.server.server_address[1]
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        return self

    def __exit__(self, *exc):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=3)
        serve.AGENT = self._old_agent


def http_json(port, method, path, payload=None, headers=None):
    hdrs = dict(headers or {})
    data = None
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        hdrs["Content-Type"] = "application/json"
    req = urllib.request.Request(f"http://127.0.0.1:{port}{path}", data=data, headers=hdrs, method=method)
    try:
        with urllib.request.urlopen(req, timeout=8) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        return exc.code, json.loads(exc.read().decode("utf-8"))


@pytest.fixture(autouse=True)
def _token_env(monkeypatch):
    monkeypatch.setenv("RH_AGENT_TOKEN", TOKEN)
    monkeypatch.delenv("RH_AGENT_READONLY", raising=False)


def test_sweep_endpoints_and_cli(tmp_path, monkeypatch):
    bridge = agent_bridge.AgentBridge(ROOT, screenshot_dir=str(tmp_path), log_path=str(tmp_path / "log.jsonl"))
    dataset = "alpaca-stock_aapl_5m"
    client = bridge.register_client(dataset=dataset)
    calls = []

    def fake_run(base, dataset_id, name, source, grid, **kwargs):
        calls.append(("run", dataset_id, name, grid, source))
        return {
            "ok": True, "name": name, "datasetId": dataset_id, "resultDir": "results/sweeps/demo/x",
            "runs": 2, "succeeded": 2, "failed": 0, "sortBy": "netProfitPercent",
            "rows": [{"variantId": "01_fast-5", "label": "fast=5", "params": {"fast": 5}, "ok": True,
                      "metrics": {"netProfitPercent": 5.0}}],
            "errors": [], "best": {"variantId": "01_fast-5", "label": "fast=5", "params": {"fast": 5}},
            "markdown": "# Sweep: demo\n\n| 1 | 01_fast-5 |\n",
        }

    def fake_load(base, dataset_id, name, variant_id):
        calls.append(("load", dataset_id, name, variant_id))
        return {
            "ok": True, "name": name, "variantId": variant_id, "datasetId": dataset_id,
            "resultsDir": "results/sweeps/demo/x/01_fast-5", "plots": ["Fast", "Slow"],
            "trades": 2, "bars": 10, "metrics": {"net_profit": 5.0},
        }

    monkeypatch.setattr(serve.pine_sweep, "run_sweep", fake_run)
    monkeypatch.setattr(serve.pine_sweep, "load_variant", fake_load)
    with RunningServer(bridge) as srv:
        status, body = http_json(srv.port, "POST", "/api/agent/pine/sweep", {
            "name": "demo", "source": STRATEGY, "grid": {"fast": [5, 10]},
        })
        assert status == 401
        status, body = http_json(srv.port, "POST", "/api/agent/pine/sweep", {
            "name": "demo", "source": STRATEGY, "grid": {"fast": [5, 10]},
        }, {"X-Agent-Token": TOKEN})
        assert status == 200 and body["ok"] is True
        assert "reloaded" not in body
        assert calls[0][1] == dataset and calls[0][2] == "demo"

        status, body = http_json(srv.port, "POST", "/api/agent/pine/sweep/load", {
            "name": "demo", "variantId": "01_fast-5",
        }, {"X-Agent-Token": TOKEN})
        assert status == 200 and body["ok"] is True and body["reloaded"] is True
        event = client.queue.get(timeout=2)
        assert event["type"] == "reload" and event["datasetId"] == dataset

        proc = subprocess.run(
            [sys.executable, str(ROOT / "tools" / "chartctl.py"), "--url", f"http://127.0.0.1:{srv.port}",
             "--token", TOKEN, "pine", "sweep", "--name", "demo", "--source", STRATEGY,
             "--grid", '{"fast":[5,10]}', "--format", "md"],
            capture_output=True, text=True, timeout=20,
        )
        assert proc.returncode == 0, proc.stderr + proc.stdout
        assert proc.stdout.startswith("# Sweep: demo")
        proc = subprocess.run(
            [sys.executable, str(ROOT / "tools" / "chartctl.py"), "--url", f"http://127.0.0.1:{srv.port}",
             "--token", TOKEN, "pine", "load", "--name", "demo", "--variant", "01_fast-5"],
            capture_output=True, text=True, timeout=20,
        )
        assert proc.returncode == 0 and '"ok": true' in proc.stdout

    monkeypatch.setenv("RH_AGENT_READONLY", "1")
    bridge2 = agent_bridge.AgentBridge(ROOT, read_only=True, screenshot_dir=str(tmp_path))
    with RunningServer(bridge2) as srv:
        status, body = http_json(srv.port, "POST", "/api/agent/pine/sweep", {
            "dataset": dataset, "name": "demo", "source": STRATEGY, "grid": {"fast": [5]},
        }, {"X-Agent-Token": TOKEN})
        assert status == 403 and body["error"]["code"] == "READ_ONLY"
