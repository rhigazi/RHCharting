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
import agent_chat  # noqa: E402
import agent_context  # noqa: E402
import serve  # noqa: E402
import storage  # noqa: E402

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
    include = ["bars", "indicators", "drawings", "trades", "plugins"]
    first = agent_context.build_context(base, DATASET_ID, chart_state=chart_state, include=include)
    second = agent_context.build_context(base, DATASET_ID, chart_state=chart_state, include=include)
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


def test_a19_default_context_is_lean_metadata_without_bulk(tmp_path):
    base = make_fixture(tmp_path)
    ctx = agent_context.build_context(base, DATASET_ID)
    assert ctx["ok"] is True
    assert ctx["included"] == []
    assert ctx["lastBars"] == []
    assert ctx["indicators"] == []
    assert ctx["drawings"]["count"] == 2 and ctx["drawings"]["items"] == []
    assert ctx["trades"]["count"] == 2 and ctx["trades"]["closed"] == 1
    assert ctx["trades"]["items"] == [] and ctx["trades"]["performance"] == {}
    assert ctx["counts"]["bars"] == 8
    assert ctx["dataset"]["bars"] == 8
    assert ctx["dataset"]["lastBarIso"].endswith("Z")
    assert ctx["focusMarks"] == []
    # Markdown: kompakte Metadaten, keine Bulk-Tabellen/-Listen
    md = agent_context.render_markdown(ctx)
    assert "## Überblick" in md
    assert "## Daten-Tools (bei Bedarf)" in md
    assert "data bars" in md and "data drawings" in md and "data trades" in md
    assert "| Zeit (UTC)" not in md
    assert "PINE_RSI21" not in md
    assert "Zeichnungen: 2" in md and "Trades: 2 (1 geschlossen)" in md
    assert len(md) < 2500


def test_a19_invalid_include_is_rejected(tmp_path):
    base = make_fixture(tmp_path)
    with pytest.raises(agent_context.ContextError) as exc:
        agent_context.build_context(base, DATASET_ID, include="bars,geheim")
    assert exc.value.code == "VALIDATION"


def test_limits_truncate_bars_drawings_and_trades(tmp_path):
    base = make_fixture(tmp_path)
    ctx = agent_context.build_context(
        base, DATASET_ID, chart_state={"range": {"from": 1, "to": 2, "bars": 2}},
        limits={"bars": 3, "drawings": 1, "trades": 1, "indicators": 2},
        include=["bars", "drawings", "trades", "indicators"],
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


def test_markdown_format_contains_compact_sections_and_no_tables(tmp_path):
    base = make_fixture(tmp_path)
    ctx = agent_context.build_context(
        base, DATASET_ID, chart_state={"range": {"from": 10, "to": 20, "bars": 5}},
    )
    md = agent_context.render_markdown(ctx)
    assert md.startswith(f"# Chart-Kontext: TEST · 5m ({DATASET_ID})")
    assert "## Überblick" in md
    assert "Sichtbarer Bereich: 10 – 20 (5 Bars)" in md
    assert "Letzter Stand:" in md
    assert "## Bestand (Details per Tool)" in md
    assert "Indikatoren: 4" in md and "Zeichnungen: 2" in md
    assert "Trades: 2 (1 geschlossen)" in md
    assert "## Daten-Tools (bei Bedarf)" in md
    assert "data bars" in md and "data indicators" in md and "data drawings" in md
    assert "## Letzte Bars" not in md and "## Indikatoren (" not in md
    assert "| Zeit (UTC)" not in md
    assert "PINE_RSI21" not in md and "net_profit" not in md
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
        assert raw.startswith(f"# Chart-Kontext:") and "## Daten-Tools (bei Bedarf)" in raw
        assert "| Zeit (UTC)" not in raw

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
        assert "## Daten-Tools (bei Bedarf)" in proc.stdout
        assert "| Zeit (UTC)" not in proc.stdout


def test_a19_data_bars_indicators_drawings_trades_with_ranges_and_errors(tmp_path):
    base = make_fixture(tmp_path)
    times = [1766700000000 + i * 300000 for i in range(8)]
    state_path = base / "state" / f"{DATASET_ID}.json"
    state = json.loads(state_path.read_text(encoding="utf-8"))
    state["focusMarks"] = [
        {"id": "fm-rect", "kind": "rect", "t1": times[4], "t2": times[5], "p1": 104, "p2": 107},
    ]
    state_path.write_text(json.dumps(state), encoding="utf-8")

    # Bars per from/to + Limit/Pagination
    bars = agent_context.fetch_data(
        base, "bars", dataset=DATASET_ID,
        params={"from": times[2], "to": times[4], "limit": 2},
    )
    assert bars["ok"] is True and bars["total"] == 3 and bars["count"] == 2
    assert [b["time"] for b in bars["bars"]] == [times[2], times[3]]
    assert bars["truncated"] is True and bars["fromIso"].endswith("Z")
    bars_page = agent_context.fetch_data(
        base, "bars", dataset=DATASET_ID,
        params={"from": times[2], "to": times[4], "limit": 2, "offset": 1},
    )
    assert [b["time"] for b in bars_page["bars"]] == [times[3], times[4]]
    # Markierungsbereich #1 und ISO-Zeit
    bars_mark = agent_context.fetch_data(
        base, "bars", dataset=DATASET_ID, params={"mark": "#1", "limit": 10},
    )
    assert [b["time"] for b in bars_mark["bars"]] == [times[4], times[5]]
    assert bars_mark["fromIso"] == "2025-12-25T22:20:00.000Z"

    # Indikatoren im Zeitraum
    inds = agent_context.fetch_data(
        base, "indicators", dataset=DATASET_ID,
        params={"from": times[2], "to": times[4], "limit": 10},
    )
    assert inds["totalBars"] == 3 and inds["count"] == 3
    assert inds["times"] == [times[2], times[3], times[4]]
    sma2 = next(i for i in inds["items"] if i["label"] == "SMA 2")
    assert sma2["values"] == [10.0, 11.0, 12.0]
    assert (sma2["first"], sma2["last"], sma2["min"], sma2["max"]) == (10.0, 12.0, 10.0, 12.0)

    # Zeichnungen Liste + einzeln
    drawings = agent_context.fetch_data(base, "drawings", dataset=DATASET_ID, params={})
    assert drawings["total"] == 2 and [d["ref"] for d in drawings["items"]] == ["Z1", "Z2"]
    one = agent_context.fetch_data(base, "drawings", dataset=DATASET_ID, params={"ref": "Z2"})
    assert one["drawing"]["type"] == "rectangle"
    assert one["drawing"]["points"][0][1] == 99

    # Trades im Zeitraum + Performance
    trades = agent_context.fetch_data(
        base, "trades", dataset=DATASET_ID,
        params={"from": times[2], "to": times[5], "limit": 10},
    )
    assert trades["total"] == 2 and trades["matched"] == 1 and trades["count"] == 1
    assert trades["items"][0]["kind"] == "exit"
    assert trades["closed"] == 1
    assert trades["performance"]["net_profit"] == 7.0

    # Fehlerfälle sind klar und validiert
    for params, code, status in (
        ({"limit": 0}, "VALIDATION", 400),
        ({"limit": "viele"}, "VALIDATION", 400),
        ({"from": "kein-datum"}, "VALIDATION", 400),
        ({"mark": 9}, "MARK_NOT_FOUND", 404),
        ({"mark": 1, "from": times[2]}, "VALIDATION", 400),
    ):
        with pytest.raises(agent_context.ContextError) as exc:
            agent_context.fetch_data(base, "bars", dataset=DATASET_ID, params=params)
        assert exc.value.code == code and exc.value.status == status
    with pytest.raises(agent_context.ContextError) as exc:
        agent_context.fetch_data(base, "drawings", dataset=DATASET_ID, params={"ref": "Z9"})
    assert exc.value.code == "DRAWING_NOT_FOUND" and exc.value.status == 404
    with pytest.raises(agent_context.ContextError) as exc:
        agent_context.fetch_data(base, "unbekannt", dataset=DATASET_ID)
    assert exc.value.code == "VALIDATION"


def test_a19_data_results_sweeps_datasets_watchlist(tmp_path):
    base = make_fixture(tmp_path)
    manifest = [{
        "id": DATASET_ID, "symbol": "TEST", "timeframe": "5m", "provider": "alpaca-stock",
        "label": "TEST", "bars": 8, "to": "2025-12-25T22:35:00Z",
    }, {
        "id": "alpaca-stock_other_1h", "symbol": "OTHER", "timeframe": "1h",
        "provider": "alpaca-stock", "label": "OTHER", "bars": 10,
    }]
    (base / "site" / "datasets" / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")
    cfg = base / "config"
    cfg.mkdir()
    (cfg / "data.json").write_text(json.dumps({
        "symbols": ["TEST"], "timeframes": ["5m"], "feed": "iex",
    }), encoding="utf-8")

    summary_dir = base / "results" / "teststrategy" / DATASET_ID
    summary_dir.mkdir(parents=True)
    (summary_dir / "summary.json").write_text(json.dumps({"net_profit": 12.5, "win_rate": 60}), encoding="utf-8")
    sweep_dir = base / "results" / "sweeps" / "testsweep" / DATASET_ID
    sweep_dir.mkdir(parents=True)
    (sweep_dir / "comparison.json").write_text(json.dumps({
        "ok": True, "name": "testsweep", "datasetId": DATASET_ID,
        "resultDir": f"results/sweeps/testsweep/{DATASET_ID}",
        "runs": 2, "succeeded": 2, "failed": 0, "sortBy": "netProfitPercent",
        "rows": [
            {"variantId": "a", "label": "a=1", "metrics": {"netProfitPercent": 3.0}},
            {"variantId": "b", "label": "b=2", "metrics": {"netProfitPercent": 1.0}},
        ],
    }), encoding="utf-8")

    results = agent_context.fetch_data(base, "results", params={})
    assert results["names"][0]["name"] == "teststrategy"
    assert results["sweeps"][0]["name"] == "testsweep"
    detail = agent_context.fetch_data(
        base, "pine", dataset=DATASET_ID, params={"name": "teststrategy"},
    )
    assert detail["datasets"][0]["summary"]["net_profit"] == 12.5
    sweeps = agent_context.fetch_data(
        base, "sweeps", dataset=DATASET_ID, params={"name": "testsweep", "limit": 1},
    )
    assert sweeps["runs"] == 2 and sweeps["totalRows"] == 2 and sweeps["count"] == 1
    assert sweeps["rows"][0]["variantId"] == "a" and sweeps["truncated"] is True

    datasets = agent_context.fetch_data(base, "datasets", params={"symbol": "test"})
    assert datasets["total"] == 1 and datasets["datasets"][0]["id"] == DATASET_ID
    watch = agent_context.fetch_data(base, "watchlist", params={})
    assert watch["symbols"] == ["TEST"] and watch["timeframes"] == ["5m"]
    assert watch["count"] == 1 and watch["datasets"][0]["id"] == DATASET_ID

    for resource, params in (
        ("results", {"name": "../evil"}),
        ("results", {"name": "fehlt"}),
        ("sweeps", {"name": "fehlt"}),
    ):
        with pytest.raises(agent_context.ContextError) as exc:
            agent_context.fetch_data(base, resource, params=params)
        assert exc.value.status in (400, 404)


def test_a19_data_http_cli_audit_and_permissions(tmp_path, monkeypatch):
    base = make_fixture(tmp_path)
    times = [1766700000000 + i * 300000 for i in range(8)]
    old_storage = serve.STORAGE
    monkeypatch.setattr(serve, "BASE", str(base))
    monkeypatch.setattr(serve, "STORAGE", storage.StorageManager(base))
    log_path = tmp_path / "agent_log.jsonl"
    bridge = agent_bridge.AgentBridge(str(base), log_path=str(log_path))
    headers = {"X-Agent-Token": TOKEN}
    try:
        with RunningServer(bridge) as srv:
            status, raw, _ = http_get(
                srv.port, f"/api/agent/data?resource=bars&dataset={DATASET_ID}",
            )
            assert status == 401
            status, raw, ctype = http_get(
                srv.port,
                f"/api/agent/data?resource=bars&dataset={DATASET_ID}"
                f"&from={times[2]}&to={times[4]}&limit=2",
                headers,
            )
            assert status == 200 and "application/json" in ctype
            body = json.loads(raw)
            assert body["ok"] is True and body["count"] == 2
            assert [b["time"] for b in body["bars"]] == [times[2], times[3]]

            status, raw, _ = http_get(
                srv.port, f"/api/agent/data?resource=bars&dataset={DATASET_ID}&limit=0", headers,
            )
            assert status == 400 and json.loads(raw)["error"]["code"] == "VALIDATION"
            status, raw, _ = http_get(
                srv.port, f"/api/agent/data?resource=bars&dataset={DATASET_ID}&mark=4", headers,
            )
            assert status == 404 and json.loads(raw)["error"]["code"] == "MARK_NOT_FOUND"

            status, raw, ctype = http_get(
                srv.port,
                f"/api/agent/data?resource=bars&dataset={DATASET_ID}"
                f"&from={times[2]}&to={times[4]}&limit=2&format=md",
                headers,
            )
            assert status == 200 and "text/markdown" in ctype
            assert "# Datenabruf: bars" in raw and "| Zeit (UTC) |" in raw

            proc = subprocess.run(
                [sys.executable, str(ROOT / "tools" / "chartctl.py"), "--url", f"http://127.0.0.1:{srv.port}",
                 "--token", TOKEN, "data", "bars", "--dataset", DATASET_ID,
                 "--from", str(times[2]), "--to", str(times[4]), "--limit", "2"],
                capture_output=True, text=True, timeout=20,
            )
            assert proc.returncode == 0, proc.stderr + proc.stdout
            cli = json.loads(proc.stdout)
            assert cli["ok"] is True and cli["count"] == 2

            # Audit: jeder Abruf (auch Fehlerfälle) landet im Agent-Log
            entries = [json.loads(line) for line in log_path.read_text(encoding="utf-8").splitlines() if line]
            data_entries = [e for e in entries if e.get("event") == "data"]
            assert len(data_entries) >= 5
            ok_entries = [e for e in data_entries if e.get("result", {}).get("ok") is True]
            assert ok_entries and all(e.get("resource") == "bars" for e in ok_entries)
            assert any(e.get("dataset") == DATASET_ID and e.get("command", {}).get("limit") == "2"
                       for e in ok_entries)
            assert any(e.get("result", {}).get("ok") is False for e in data_entries)
            assert all("token" not in json.dumps(e).lower() for e in data_entries if "token" not in str(e.get("command", {})))
    finally:
        serve.STORAGE = old_storage


def test_a19_chat_prompt_full_mode_is_lean_with_focus_mark_metadata_and_tool_hints(tmp_path):
    base = make_fixture(tmp_path)
    times = [1766700000000 + i * 300000 for i in range(8)]
    state_path = base / "state" / f"{DATASET_ID}.json"
    state = json.loads(state_path.read_text(encoding="utf-8"))
    state["focusMarks"] = [
        {"id": "fm-1", "kind": "pin", "time": times[2], "price": 103.5, "note": "Ausbruch"},
    ]
    state_path.write_text(json.dumps(state), encoding="utf-8")
    ctx = agent_context.build_context(base, DATASET_ID, focus=False)
    assert ctx["focusMarks"][0]["number"] == 1
    assert ctx["focusMarks"][0]["bars"] == []
    prompt = agent_chat.build_prompt(
        "Was siehst du in #1?",
        {
            "datasetId": DATASET_ID,
            "markdown": agent_context.render_markdown(ctx),
            "focusMarks": ctx["focusMarks"],
            "focus": {"requested": False, "active": False},
            "notes": ctx["notes"],
        },
    )
    assert "#1 pin" in prompt and "2025-12-25T22:10:00.000Z" in prompt
    assert "Preis 103.5" in prompt
    assert "Daten-Tools (tool-first)" in prompt and "chartctl.py data bars" in prompt
    assert "Fokus-Markierungen #N" in prompt
    assert "| Zeit (UTC)" not in prompt
    assert "PINE_RSI21" not in prompt and "net_profit" not in prompt
