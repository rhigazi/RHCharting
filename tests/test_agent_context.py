"""Tests für KI-Kontext und Chart-Analyse (A6)."""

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
import agent_context  # noqa: E402
import serve  # noqa: E402

DATASET_ID = "alpaca-stock_test_5m"
TOKEN = "context-test-token"


def make_fixture(tmp_path):
    base = tmp_path
    ds = base / "site" / "datasets"
    ds.mkdir(parents=True)
    times = [1766700000000 + i * 300000 for i in range(8)]
    bars = [
        {"time": t, "open": 100 + i, "high": 102 + i, "low": 99 + i, "close": 101 + i, "volume": 1000 + i}
        for i, t in enumerate(times)
    ]
    payload = {
        "meta": {
            "title": "Test", "symbol": "TEST · 5m", "short": "TEST", "timeframe": "5m",
            "intervalMs": 300000, "provider": "alpaca-stock", "bars": len(bars),
            "from": times[0], "to": times[-1], "strategy": "Test Strategy",
            "smaLabels": ["SMA 2", "SMA 4"], "rsiLabel": "RSI 3",
            "generatedAt": "2026-01-01 00:00 UTC",
        },
        "bars": bars,
        "pineSma": {
            "fast": [None, None, 10.0, 11.0, 12.0, 13.0, 14.0, 15.5],
            "slow": [None, None, None, 9.0, 9.5, 10.0, 10.5, 11.25],
        },
        "pineRsi": {"rsi": [50.0] * 7 + [63.25]},
        "extraPlots": [{"key": "plot3", "label": "Signal", "values": [None] * 7 + [1.5]}],
        "trades": [
            {"no": 1, "kind": "entry", "type": "Entry Long", "time": times[1], "timeLabel": "a", "price": 101, "qty": 1, "profit": 0, "profitPct": 0, "cumProfit": 0},
            {"no": 1, "kind": "exit", "type": "Exit Long", "time": times[4], "timeLabel": "b", "price": 108, "qty": 1, "profit": 7, "profitPct": 6.9, "cumProfit": 7},
        ],
        "performance": {"net_profit": 7.0, "total_closed_trades": 1, "win_rate": 100},
    }
    blob = "// Automatisch erzeugt\nwindow.LUMEN_PINE = " + json.dumps(payload) + ";\n"
    (ds / f"{DATASET_ID}.js").write_text(blob, encoding="utf-8")

    state = base / "state"
    state.mkdir(parents=True)
    workspace = {
        "version": 1, "datasetId": DATASET_ID, "updatedAt": "2026-01-01T00:00:00Z",
        "drawings": {"version": 3, "drawings": [
            ["horizontal", [times[1], 100.5], [times[1], 100.5], "105", {}],
            {"type": "rectangle", "points": [[times[2], 99], [times[3], 102]], "color": "accent"},
        ]},
        "indicators": {"version": 1, "rows": [{"key": "indicator-1", "id": "PINE_SMA", "params": {}}]},
        "appearance": {"version": 2, "appearance": {"symbol": {"style": "candles"}}},
        "effects": None,
        "volumeProfiles": [{"id": "vp-1", "t1": times[1], "t2": times[4], "bins": 24}],
    }
    (state / f"{DATASET_ID}.json").write_text(json.dumps(workspace), encoding="utf-8")
    (state / "_global_lines.json").write_text(json.dumps({"version": 1, "lines": [{"id": "gl-1", "time": times[2]}]}), encoding="utf-8")
    (state / "_rsi_lines.json").write_text(json.dumps({"version": 1, "lines": [{"id": "rsi-high", "value": 70}, {"id": "rsi-low", "value": 30}]}), encoding="utf-8")
    return base


def test_aggregation_expected_keys_and_deterministic(tmp_path):
    base = make_fixture(tmp_path)
    chart_state = {"range": {"from": 1, "to": 2, "bars": 5, "count": 8}, "symbol": "TEST", "interval": "5m"}
    first = agent_context.build_context(base, DATASET_ID, chart_state=chart_state)
    second = agent_context.build_context(base, DATASET_ID, chart_state=chart_state)
    assert json.dumps(first, sort_keys=True) == json.dumps(second, sort_keys=True)
    assert first["ok"] is True
    assert first["datasetId"] == DATASET_ID
    assert first["range"] == {"from": 1, "to": 2, "bars": 5, "count": 8}
    assert first["dataset"]["symbol"] == "TEST · 5m"
    assert first["priceSummary"]["lastClose"] == 108.0
    assert len(first["lastBars"]) == 8
    inds = {(i["id"], i["label"]): i["latest"] for i in first["indicators"]}
    assert inds[("PINE_SMA", "SMA 2")] == 15.5
    assert inds[("PINE_SMA", "SMA 4")] == 11.25
    assert inds[("PINE_RSI21", "RSI 3")] == 63.25
    assert inds[("PINE_EXTRA", "Signal")] == 1.5
    assert first["drawings"]["count"] == 2
    assert first["drawings"]["items"][0]["type"] == "horizontal"
    assert first["drawings"]["items"][1]["type"] == "rectangle"
    assert first["trades"]["count"] == 2
    assert first["trades"]["closed"] == 1
    assert first["trades"]["performance"]["net_profit"] == 7.0
    assert first["plugins"]["globalLines"][0]["id"] == "gl-1"
    assert len(first["plugins"]["rsiLines"]) == 2
    assert first["plugins"]["volumeProfiles"][0]["id"] == "vp-1"
    assert first["plugins"]["indicatorRows"][0]["id"] == "PINE_SMA"
    assert first["notes"] == []


def test_limits_truncate_bars_drawings_and_trades(tmp_path):
    base = make_fixture(tmp_path)
    ctx = agent_context.build_context(
        base, DATASET_ID, chart_state={"range": {"from": 1, "to": 2, "bars": 2}},
        limits={"bars": 3, "drawings": 1, "trades": 1, "indicators": 2},
    )
    assert len(ctx["lastBars"]) == 3
    assert ctx["lastBars"][-1]["close"] == 108
    assert ctx["drawings"]["count"] == 2
    assert len(ctx["drawings"]["items"]) == 1
    assert ctx["trades"]["count"] == 2
    assert len(ctx["trades"]["items"]) == 1
    assert ctx["trades"]["items"][0]["kind"] == "exit"
    assert len(ctx["indicators"]) == 2
    notes = " ".join(ctx["notes"])
    assert "Bars" in notes and "drawings" in notes and "trades" in notes and "Indikatoren" in notes
    with pytest.raises(agent_context.ContextError) as exc:
        agent_context.build_context(base, DATASET_ID, limits={"bars": -1})
    assert exc.value.code == "VALIDATION"
    with pytest.raises(agent_context.ContextError) as exc:
        agent_context.build_context(base, DATASET_ID, limits={"bars": "viele"})
    assert exc.value.code == "VALIDATION"


def test_missing_data_and_plugins_produce_notes(tmp_path):
    base = make_fixture(tmp_path)
    # Workspace-State und Plugin-Dateien entfernen -> Hinweise statt Exceptions
    (base / "state" / f"{DATASET_ID}.json").unlink()
    (base / "state" / "_global_lines.json").unlink()
    (base / "state" / "_rsi_lines.json").unlink()
    ctx = agent_context.build_context(base, DATASET_ID)
    notes = " | ".join(ctx["notes"])
    assert "Live-Chart-State nicht verfügbar" in notes
    assert f"Workspace-State fehlt: state/{DATASET_ID}.json" in notes
    assert "globalLines fehlt" in notes
    assert "rsiLines fehlt" in notes
    assert ctx["drawings"]["count"] == 0
    with pytest.raises(agent_context.ContextError) as exc:
        agent_context.build_context(base, "missing-dataset")
    assert exc.value.code == "DATASET_NOT_FOUND" and exc.value.status == 404
    with pytest.raises(agent_context.ContextError) as exc:
        agent_context.build_context(base, "../evil")
    assert exc.value.code == "VALIDATION"


def test_markdown_format_contains_sections_and_values(tmp_path):
    base = make_fixture(tmp_path)
    ctx = agent_context.build_context(
        base, DATASET_ID, chart_state={"range": {"from": 10, "to": 20, "bars": 5}},
    )
    md = agent_context.render_markdown(ctx)
    assert md.startswith(f"# Chart-Kontext: TEST · 5m ({DATASET_ID})")
    assert "## Überblick" in md
    assert "Sichtbarer Bereich: 10 – 20 (5 Bars)" in md
    assert "## Letzte Bars (8)" in md
    assert "## Indikatoren (4)" in md
    assert "PINE_RSI21 · RSI 3 (separate): 63.25" in md
    assert "## Zeichnungen (2)" in md
    assert "## Trades & Backtest (2 Trades, 1 geschlossen)" in md
    assert "net_profit=7.0" in md
    assert "## Plugins" in md
    assert "globalLines: 1" in md
    # keine Secrets / internen Pfade
    assert "agent_token" not in md.lower()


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


def http_get(port, path, headers=None):
    req = urllib.request.Request(f"http://127.0.0.1:{port}{path}", headers=dict(headers or {}))
    try:
        with urllib.request.urlopen(req, timeout=8) as resp:
            return resp.status, resp.read().decode("utf-8"), resp.headers.get("Content-Type", "")
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read().decode("utf-8"), exc.headers.get("Content-Type", "")


@pytest.fixture(autouse=True)
def _token_env(monkeypatch):
    monkeypatch.setenv("RH_AGENT_TOKEN", TOKEN)
    monkeypatch.delenv("RH_AGENT_READONLY", raising=False)


def test_context_endpoint_live_range_cli_and_auth(tmp_path):
    bridge = agent_bridge.AgentBridge(ROOT, screenshot_dir=str(tmp_path))
    real_dataset = "alpaca-stock_aapl_5m"
    client = bridge.register_client(dataset=real_dataset)
    live = {"range": {"from": 1000, "to": 2000, "bars": 42, "count": 4000}, "symbol": "AAPL"}
    holder = {}

    def respond():
        msg = client.queue.get(timeout=4)
        holder["cmd"] = msg["command"]
        bridge.deliver_result(msg["id"], {"ok": True, "data": live})

    thread = threading.Thread(target=respond)
    thread.start()
    with RunningServer(bridge) as srv:
        status, raw, _ = http_get(srv.port, f"/api/agent/context?dataset={real_dataset}")
        assert status == 401
        headers = {"X-Agent-Token": TOKEN}
        status, raw, ctype = http_get(
            srv.port, f"/api/agent/context?dataset={real_dataset}&bars=2&drawings=1&format=json", headers
        )
        assert status == 200 and "application/json" in ctype
        body = json.loads(raw)
        thread.join(timeout=4)
        assert holder["cmd"] == {"cmd": "getState"}
        assert body["ok"] is True
        assert body["range"] == live["range"]
        assert body["datasetId"] == real_dataset
        assert len(body["lastBars"]) == 2
        assert body["trades"]["count"] >= 0
        assert "notes" in body

        status, raw, ctype = http_get(
            srv.port, f"/api/agent/context?dataset={real_dataset}&format=md&bars=2", headers
        )
        assert status == 200 and "text/markdown" in ctype
        assert raw.startswith(f"# Chart-Kontext:") and "## Letzte Bars (2)" in raw

        status, raw, _ = http_get(
            srv.port, f"/api/agent/context?dataset={real_dataset}&format=xml", headers
        )
        assert status == 400 and json.loads(raw)["error"]["code"] == "VALIDATION"

    with RunningServer(bridge) as srv:
        proc = subprocess.run(
            [sys.executable, str(ROOT / "tools" / "chartctl.py"), "--url", f"http://127.0.0.1:{srv.port}",
             "--token", TOKEN, "--dataset", real_dataset, "context", "--format", "md", "--bars", "2"],
            capture_output=True, text=True, timeout=20,
        )
        assert proc.returncode == 0, proc.stderr + proc.stdout
        assert proc.stdout.startswith("# Chart-Kontext:")
        assert "## Letzte Bars (2)" in proc.stdout
