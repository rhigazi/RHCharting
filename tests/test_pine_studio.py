"""Tests für Pine-Studio (A22): Datei-API, UI-Controller und Integration."""

from __future__ import annotations

import functools
import json
import os
import pathlib
import socketserver
import subprocess
import sys
import threading
import urllib.error
import urllib.parse
import urllib.request

import pytest

ROOT = pathlib.Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import agent_bridge  # noqa: E402
import pine_files  # noqa: E402
import serve  # noqa: E402

DATASET_ID = "alpaca-stock_test_5m"
TOKEN = "pine-studio-test-token"
STRATEGY = (
    "//@version=5\n"
    "strategy(\"SMA Cross\", overlay=true)\n"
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
    pine = base / "pine"
    pine.mkdir()
    (pine / "sma_cross.pine").write_text(STRATEGY, encoding="utf-8")
    (pine / "rsi21.pine").write_text(
        "//@version=5\nindicator(\"RSI 21\", overlay=false)\nplot(close)\n", encoding="utf-8"
    )
    return base


def make_runner(fail_markers=()):
    def runner(source, df, out_dir):
        out = pathlib.Path(out_dir)
        if "RAISE" in source:
            raise RuntimeError("compile failed: unexpected token")
        if "fastLen = input.int(99" in source:
            raise RuntimeError("compile failed for fast=99")
        cols = ["time", "open", "high", "low", "close", "volume", "Fast", "Slow"]
        rows = [",".join(cols)]
        for i, row in enumerate(df.itertuples(index=False)):
            t = row.time.strftime("%Y-%m-%dT%H:%M:%S.000Z")
            rows.append(f"{t},100,102,99,101,1000,{10 + i},{12 + i}")
        (out / "chart.csv").write_text("\n".join(rows) + "\n", encoding="utf-8")
        (out / "trades.csv").write_text(
            "Trade #,Type,Signal,Date/Time,Price,Contracts,Profit,Profit %,Cum. Profit\n"
            "1,Entry Long,Long,2025-12-26T00:00:00.000Z,101,1,0,0,0\n"
            "1,Exit Long,Close Long,2025-12-26T01:00:00.000Z,105,1,4,3.96,4\n",
            encoding="utf-8",
        )
        (out / "summary.json").write_text(json.dumps({
            "net_profit": 4.0, "net_profit_percent": 4.0, "total_closed_trades": 1,
            "win_rate": 100.0, "max_drawdown_percent": -2.0, "profit_factor": 2.0,
        }), encoding="utf-8")
        return {}
    return runner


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


def _auth():
    return {"X-Agent-Token": TOKEN}


def test_pine_file_api_list_read_save_validation_limits_and_audit(tmp_path, monkeypatch):
    base = make_base(tmp_path)
    monkeypatch.setattr(serve, "BASE", str(base))
    (base / "pine" / "ignore.txt").write_text("nope", encoding="utf-8")
    (base / "pine" / "sub").mkdir()
    (base / "pine" / "sub" / "nested.pine").write_text("// nested\n", encoding="utf-8")
    os.symlink(base / "pine" / "sma_cross.pine", base / "pine" / "link.pine")
    (base / "secret.txt").write_text("TOP SECRET CONTENT", encoding="utf-8")
    (base / "pine" / "broken_utf8.pine").write_bytes(b"\xff\xfe\x00not utf8")

    log_path = tmp_path / "audit.jsonl"
    bridge = agent_bridge.AgentBridge(ROOT, screenshot_dir=str(tmp_path), log_path=str(log_path))
    with RunningServer(bridge) as srv:
        status, body = http_json(srv.port, "GET", "/api/pine/files")
        assert status == 401
        status, body = http_json(srv.port, "GET", "/api/pine/files", headers=_auth())
        assert status == 200 and body["ok"] is True
        names = [item["name"] for item in body["files"]]
        assert names == ["broken_utf8", "rsi21", "sma_cross"]
        by_name = {item["name"]: item for item in body["files"]}
        assert by_name["sma_cross"]["kind"] == "strategy"
        assert by_name["sma_cross"]["title"] == "SMA Cross"
        assert by_name["rsi21"]["kind"] == "indicator"
        assert by_name["rsi21"]["fileName"] == "rsi21.pine"
        assert by_name["sma_cross"]["modified"].endswith("Z")
        assert "link" not in names

        status, body = http_json(srv.port, "GET", "/api/pine/file?name=sma_cross", headers=_auth())
        assert status == 200 and body["source"] == STRATEGY and body["name"] == "sma_cross"
        status, body = http_json(srv.port, "GET", "/api/pine/file?name=sma_cross.pine", headers=_auth())
        assert status == 200 and body["name"] == "sma_cross"
        status, body = http_json(srv.port, "GET", "/api/pine/file?name=missing", headers=_auth())
        assert status == 404 and body["error"]["code"] == "NOT_FOUND"
        for bad_name in ("../serve.py", "../secret.txt", "sub/nested.pine", ".env", "sma_cross.txt",
                         "UPPER", "a/b", "link", "broken_utf8", "%2e%2e%2fserve.py"):
            status, body = http_json(
                srv.port, "GET", "/api/pine/file?name=" + urllib.parse.quote(bad_name, safe=""),
                headers=_auth(),
            )
            assert status == 400, (bad_name, status, body)
            assert body["error"]["code"] == "VALIDATION"
        assert "TOP SECRET" not in json.dumps(body)

        payload = {"name": "new_script", "source": "//@version=5\nstrategy(\"Neu\")\n"}
        status, body = http_json(srv.port, "POST", "/api/pine/file", payload)
        assert status == 401
        status, body = http_json(srv.port, "POST", "/api/pine/file", payload, _auth())
        assert status == 200 and body["ok"] is True and body["created"] is True
        assert body["name"] == "new_script" and body["fileName"] == "new_script.pine"
        assert (base / "pine" / "new_script.pine").read_text(encoding="utf-8") == payload["source"]

        updated = {"name": "sma_cross", "source": "//@version=5\nstrategy(\"Changed\")\n"}
        status, body = http_json(srv.port, "POST", "/api/pine/file", updated, _auth())
        assert status == 200 and body["created"] is False
        assert (base / "pine" / "sma_cross.pine").read_text(encoding="utf-8") == updated["source"]

        put_payload = {"name": "put_script", "source": "//@version=5\nindicator(\"PUT\")\n"}
        status, body = http_json(srv.port, "PUT", "/api/pine/file", put_payload, _auth())
        assert status == 200 and body["name"] == "put_script"
        assert (base / "pine" / "put_script.pine").is_file()

        for bad_payload in (
            {"name": "../serve.py", "source": "x"},
            {"name": "sub/nested.pine", "source": "x"},
            {"name": ".env", "source": "x"},
            {"name": "UPPER", "source": "x"},
            {"name": "sma_cross", "source": 123},
            {"name": "sma_cross"},
        ):
            status, body = http_json(srv.port, "POST", "/api/pine/file", bad_payload, _auth())
            assert status in (400, 413), (bad_payload, status, body)
            assert body["ok"] is False
        assert (base / "secret.txt").read_text(encoding="utf-8") == "TOP SECRET CONTENT"
        assert not (base / "pine" / "serve.py").exists()
        before_link = (base / "pine" / "sma_cross.pine").read_text(encoding="utf-8")
        status, body = http_json(
            srv.port, "POST", "/api/pine/file", {"name": "link", "source": "hacked"}, _auth()
        )
        assert status == 400 and body["error"]["code"] == "VALIDATION"
        assert (base / "pine" / "sma_cross.pine").read_text(encoding="utf-8") == before_link

        too_big = "a" * (pine_files.MAX_FILE_BYTES + 1)
        status, body = http_json(
            srv.port, "POST", "/api/pine/file", {"name": "big", "source": too_big}, _auth()
        )
        assert status == 413 and body["error"]["code"] == "TOO_LARGE"
        assert not (base / "pine" / "big.pine").exists()

    lines = [json.loads(line) for line in log_path.read_text(encoding="utf-8").splitlines() if line.strip()]
    pine_entries = [e for e in lines if e.get("event") == "pine"]
    commands = {e.get("command", {}).get("cmd") for e in pine_entries}
    assert {"pine.files.list", "pine.file.read", "pine.file.save"} <= commands
    assert all(isinstance(e.get("at"), str) and e["at"].endswith("Z") for e in pine_entries)
    read_ok = [e for e in pine_entries if e["command"].get("cmd") == "pine.file.read"
               and e["command"].get("name") == "sma_cross" and e["result"].get("ok") is True]
    assert read_ok and "bytes" in read_ok[0]["result"]
    save_ok = [e for e in pine_entries if e["command"].get("cmd") == "pine.file.save"
               and e["command"].get("name") == "new_script" and e["result"].get("ok") is True]
    assert save_ok and save_ok[0]["result"]["bytes"] > 0
    assert any(e.get("result", {}).get("ok") is False for e in pine_entries)
    audit_text = log_path.read_text(encoding="utf-8")
    assert "//@version=5" not in audit_text
    assert "TOP SECRET" not in audit_text


def test_pine_file_api_readonly_blocks_save_but_allows_list_and_read(tmp_path, monkeypatch):
    base = make_base(tmp_path)
    monkeypatch.setattr(serve, "BASE", str(base))
    log_path = tmp_path / "audit-ro.jsonl"
    bridge = agent_bridge.AgentBridge(
        ROOT, read_only=True, screenshot_dir=str(tmp_path), log_path=str(log_path)
    )
    with RunningServer(bridge) as srv:
        status, body = http_json(srv.port, "GET", "/api/pine/files", headers=_auth())
        assert status == 200 and len(body["files"]) == 2
        status, body = http_json(srv.port, "GET", "/api/pine/file?name=sma_cross", headers=_auth())
        assert status == 200 and body["source"] == STRATEGY
        for method in ("POST", "PUT"):
            status, body = http_json(
                srv.port, method, "/api/pine/file",
                {"name": "blocked", "source": "//@version=5\nplot(close)\n"}, _auth(),
            )
            assert status == 403 and body["error"]["code"] == "READ_ONLY"
        assert not (base / "pine" / "blocked.pine").exists()
    entries = [json.loads(line) for line in log_path.read_text(encoding="utf-8").splitlines() if line.strip()]
    assert any(e.get("result", {}).get("error", {}).get("code") == "READ_ONLY" for e in entries)


def test_pine_run_endpoint_saves_runs_reloads_and_reports_error(tmp_path, monkeypatch):
    base = make_base(tmp_path)
    monkeypatch.setattr(serve, "BASE", str(base))
    monkeypatch.setattr(serve.pine_loop, "run_openpinescript", make_runner())
    log_path = tmp_path / "audit-run.jsonl"
    bridge = agent_bridge.AgentBridge(ROOT, screenshot_dir=str(tmp_path), log_path=str(log_path))
    client = bridge.register_client(dataset=DATASET_ID)
    state_before = (base / "state" / f"{DATASET_ID}.json").read_text(encoding="utf-8")
    with RunningServer(bridge) as srv:
        source = "//@version=5\nstrategy(\"Run\")\nplot(close, \"Close\")\n"
        status, body = http_json(srv.port, "POST", "/api/agent/pine", {
            "name": "run_demo", "source": source, "dataset": DATASET_ID,
        }, _auth())
        assert status == 200 and body["ok"] is True
        assert body["name"] == "run_demo" and body["datasetId"] == DATASET_ID
        assert body["plots"] == ["Fast", "Slow"] and body["trades"] == 2
        assert body["reloaded"] is True
        assert (base / "pine" / "run_demo.pine").read_text(encoding="utf-8") == source
        assert (base / "results" / "run_demo" / DATASET_ID / "chart.csv").is_file()
        event = client.queue.get(timeout=2)
        assert event["type"] == "reload" and event["datasetId"] == DATASET_ID
        payload_raw = (base / "site" / "datasets" / f"{DATASET_ID}.js").read_text(encoding="utf-8")
        payload = json.loads(payload_raw[payload_raw.index("window.LUMEN_PINE = ") + len("window.LUMEN_PINE = "):].strip().rstrip(";"))
        assert payload["meta"]["agentStrategy"]["name"] == "run_demo"
        assert len(payload["trades"]) == 2
        assert (base / "state" / f"{DATASET_ID}.json").read_text(encoding="utf-8") == state_before

        dataset_before = (base / "site" / "datasets" / f"{DATASET_ID}.js").read_text(encoding="utf-8")
        status, body = http_json(srv.port, "POST", "/api/agent/pine", {
            "name": "broken", "source": "//@version=5\nRAISE\n", "dataset": DATASET_ID,
        }, _auth())
        assert status == 422 and body["ok"] is False
        assert body["error"]["code"] == "PINE_ERROR"
        assert "compile failed" in body["error"]["message"]
        assert (base / "site" / "datasets" / f"{DATASET_ID}.js").read_text(encoding="utf-8") == dataset_before


def test_pine_sweep_and_variant_load_preserve_workspace_state(tmp_path, monkeypatch):
    base = make_base(tmp_path)
    monkeypatch.setattr(serve, "BASE", str(base))
    monkeypatch.setattr(serve.pine_loop, "run_openpinescript", make_runner())
    log_path = tmp_path / "audit-sweep.jsonl"
    bridge = agent_bridge.AgentBridge(ROOT, screenshot_dir=str(tmp_path), log_path=str(log_path))
    client = bridge.register_client(dataset=DATASET_ID)
    state_path = base / "state" / f"{DATASET_ID}.json"
    state_before = state_path.read_text(encoding="utf-8")
    with RunningServer(bridge) as srv:
        status, body = http_json(srv.port, "POST", "/api/agent/pine/sweep", {
            "name": "sweep_demo", "source": STRATEGY, "grid": {"fast": [5, 99, 10]},
            "dataset": DATASET_ID,
        }, _auth())
        assert status == 200 and body["ok"] is True
        assert body["runs"] == 3 and body["succeeded"] == 2 and body["failed"] == 1
        assert [r["variantId"] for r in body["rows"]]
        assert body["errors"][0]["error"]["code"] == "PINE_ERROR"
        assert (base / "results" / "sweeps" / "sweep_demo" / DATASET_ID / "comparison.json").is_file()
        best = body["best"]
        assert best is not None
        status, loaded = http_json(srv.port, "POST", "/api/agent/pine/sweep/load", {
            "name": "sweep_demo", "variantId": best["variantId"], "dataset": DATASET_ID,
        }, _auth())
        assert status == 200 and loaded["ok"] is True and loaded["reloaded"] is True
        assert loaded["variantId"] == best["variantId"]
        event = client.queue.get(timeout=2)
        assert event["type"] == "reload" and event["datasetId"] == DATASET_ID
        assert state_path.read_text(encoding="utf-8") == state_before
        payload_raw = (base / "site" / "datasets" / f"{DATASET_ID}.js").read_text(encoding="utf-8")
        payload = json.loads(payload_raw[payload_raw.index("window.LUMEN_PINE = ") + len("window.LUMEN_PINE = "):].strip().rstrip(";"))
        assert payload["meta"]["agentStrategy"]["variantId"] == best["variantId"]


def test_pine_studio_frontend_dom_harness():
    code = r"""
import { createPineStudioController } from './site/pine-studio.mjs';

function makeEl(initial = {}) {
  const classes = new Set();
  return Object.assign({
    value: '', textContent: '', innerHTML: '', hidden: false, disabled: false,
    classList: {
      add: (c) => classes.add(c),
      remove: (...cs) => cs.forEach((c) => classes.delete(c)),
      has: (c) => classes.has(c),
    },
    setAttribute(k, v) { this[k] = v; },
    removeAttribute(k) { if (k === 'hidden') this.hidden = false; },
  }, initial);
}

const elements = {
  dialog: { open: false, showModal() { this.open = true; }, close() { this.open = false; } },
  status: makeEl(), files: makeEl(), meta: makeEl(), nameInput: makeEl(), editor: makeEl(),
  datasetSelect: makeEl(), saveBtn: makeEl(), saveTestBtn: makeEl(), runBtn: makeEl(),
  closeBtn: makeEl(), newBtn: makeEl(), error: makeEl({ hidden: true }), result: makeEl(),
  sweepGrid: makeEl(), sweepBtn: makeEl(), sweepStatus: makeEl(), sweepResult: makeEl(),
};

let files = [
  { name: 'sma_cross', fileName: 'sma_cross.pine', kind: 'strategy', title: 'SMA', modified: '2026-12-27T08:00:00Z', size: 40 },
  { name: 'rsi21', fileName: 'rsi21.pine', kind: 'indicator', title: 'RSI', modified: '2026-12-27T07:00:00Z', size: 35 },
];
const sources = {
  sma_cross: '//@version=5\nstrategy("SMA")\n',
  rsi21: '//@version=5\nindicator("RSI")\n',
};
let runError = false;
const calls = [];

function response(status, body) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

async function fetchImpl(url, opts = {}) {
  const method = opts.method || 'GET';
  const body = opts.body ? JSON.parse(opts.body) : null;
  calls.push({ url, method, body });
  if (url === '/api/pine/files' && method === 'GET') {
    return response(200, { ok: true, files: files.map((f) => ({ ...f })) });
  }
  if (url.startsWith('/api/agent/data?resource=datasets')) {
    return response(200, { ok: true, datasets: [
      { id: 'ds_5m', symbol: 'AAPL', timeframe: '5m' },
      { id: 'ds_1h', symbol: 'MSFT', timeframe: '1h' },
    ] });
  }
  if (url.startsWith('/api/pine/file?name=') && method === 'GET') {
    const name = decodeURIComponent(url.split('name=')[1]);
    if (!(name in sources)) return response(404, { ok: false, error: { code: 'NOT_FOUND', message: 'fehlt' } });
    return response(200, { ok: true, name, fileName: name + '.pine', source: sources[name], kind: 'strategy',
      title: 'Titel', modified: '2026-12-27T08:00:00Z', size: sources[name].length });
  }
  if (url === '/api/pine/file' && method === 'POST') {
    const name = body.name;
    const created = !(name in sources);
    sources[name] = body.source;
    if (!files.some((f) => f.name === name)) {
      files.push({ name, fileName: name + '.pine', kind: 'script', title: null,
        modified: '2026-12-27T09:00:00Z', size: body.source.length });
    }
    return response(200, { ok: true, name, fileName: name + '.pine', created, size: body.source.length });
  }
  if (url === '/api/agent/pine' && method === 'POST') {
    if (runError) {
      return response(422, { ok: false, error: { code: 'PINE_ERROR', message: 'compile failed: line 4' } });
    }
    sources[body.name] = body.source;
    return response(200, { ok: true, name: body.name, datasetId: body.dataset,
      pinePath: 'pine/' + body.name + '.pine', resultsDir: 'results/' + body.name + '/' + body.dataset,
      plots: ['Fast', 'Slow'], trades: 4, bars: 6,
      metrics: { net_profit_percent: 12.5, net_profit: 1250, total_closed_trades: 4,
        win_rate: 75, profit_factor: 1.8, max_drawdown_percent: -5.2 },
      reloaded: true });
  }
  if (url === '/api/agent/pine/sweep' && method === 'POST') {
    return response(200, { ok: true, name: body.name, datasetId: body.dataset, runs: 3, succeeded: 2, failed: 1,
      rows: [
        { variantId: '01_fast-5', label: 'fast=5', params: { fast: 5 }, ok: true,
          metrics: { netProfitPercent: 5, netProfit: 50, maxDrawdownPercent: -2, totalTrades: 1, winRate: 60, profitFactor: 1.5 } },
        { variantId: '02_fast-10', label: 'fast=10', params: { fast: 10 }, ok: true,
          metrics: { netProfitPercent: 10, netProfit: 100, maxDrawdownPercent: -1, totalTrades: 2, winRate: 70, profitFactor: 2.1 } },
      ],
      errors: [{ variantId: '03_fast-99', label: 'fast=99', params: { fast: 99 }, ok: false,
        error: { code: 'PINE_ERROR', message: 'compile failed' } }] });
  }
  if (url === '/api/agent/pine/sweep/load' && method === 'POST') {
    return response(200, { ok: true, name: body.name, variantId: body.variantId, datasetId: body.dataset,
      plots: ['Fast', 'Slow'], trades: 2, bars: 6, reloaded: true,
      metrics: { net_profit_percent: 10, net_profit: 100 } });
  }
  return response(404, { ok: false, error: { code: 'NOT_FOUND', message: 'unknown' } });
}

const confirmCalls = [];
const confirmAnswers = [];
const ctrl = createPineStudioController({
  fetchImpl, elements, datasetId: 'ds_5m',
  confirmImpl: (msg) => { confirmCalls.push(msg); return confirmAnswers.length ? confirmAnswers.shift() : true; },
});

const facts = {};
await ctrl.open();
facts.open = elements.dialog.open;
facts.filesHtml = elements.files.innerHTML;
facts.datasetHtml = elements.datasetSelect.innerHTML;
facts.datasetValue = elements.datasetSelect.value;

await ctrl.handleFileClick({ target: { closest: (sel) => sel === '[data-pine-file]'
  ? { getAttribute: () => 'sma_cross' } : null } });
facts.loadedName = elements.nameInput.value;
facts.loadedSource = elements.editor.value;
facts.dirtyAfterLoad = ctrl.isDirty();
facts.loadStatus = elements.status.textContent;

elements.editor.value += '// edit\n';
facts.dirtyAfterEdit = ctrl.isDirty();
confirmAnswers.push(false);
const cancelledSwitch = await ctrl.selectFile('rsi21');
facts.cancelledSwitch = cancelledSwitch.ok;
facts.currentAfterCancel = ctrl.state.currentName;
facts.statusAfterCancel = elements.status.textContent;
confirmAnswers.push(true);
await ctrl.selectFile('rsi21');
facts.loadedSecond = elements.nameInput.value;
facts.dirtyAfterSwitch = ctrl.isDirty();

elements.editor.value += '// dirty\n';
confirmAnswers.push(false);
facts.closeCancelled = ctrl.close();
facts.dialogOpenAfterCancel = elements.dialog.open;
confirmAnswers.push(true);
facts.closeOk = ctrl.close();
facts.dialogOpenAfterClose = elements.dialog.open;
await ctrl.open();

ctrl.newScript();
elements.nameInput.value = 'sma_cross';
elements.editor.value = '// neue inhalte\n';
const savesBefore = calls.filter((c) => c.url === '/api/pine/file' && c.method === 'POST').length;
confirmAnswers.push(false);
const overwriteCancelled = await ctrl.save();
facts.overwriteCancelled = overwriteCancelled.ok;
facts.savesAfterCancel = calls.filter((c) => c.url === '/api/pine/file' && c.method === 'POST').length - savesBefore;
facts.statusAfterOverwriteCancel = elements.status.textContent;
confirmAnswers.push(true);
const overwriteOk = await ctrl.save();
facts.overwriteOk = overwriteOk.ok;
facts.savedContent = sources.sma_cross;
facts.overwriteConfirm = confirmCalls.find((m) => m.includes('existiert bereits')) || '';

elements.nameInput.value = 'Bad Name';
const badSave = await ctrl.save();
facts.badSaveOk = badSave.ok;
facts.errorVisible = !elements.error.hidden;
facts.errorText = elements.error.textContent;

await ctrl.selectFile('sma_cross');
elements.editor.value = '//@version=5\nRAISE\n';
runError = true;
const failRun = await ctrl.run();
facts.failRunOk = failRun.ok;
facts.failErrorHidden = elements.error.hidden;
facts.failErrorText = elements.error.textContent;
facts.failStatus = elements.status.textContent;

runError = false;
elements.editor.value = '//@version=5\nstrategy("OK")\n';
const okRun = await ctrl.run();
facts.okRun = okRun.ok;
facts.runErrorHidden = elements.error.hidden;
facts.runResultHtml = elements.result.innerHTML;
facts.runStatus = elements.status.textContent;
facts.dirtyAfterRun = ctrl.isDirty();
facts.runCall = calls.filter((c) => c.url === '/api/agent/pine').slice(-1)[0];

elements.datasetSelect.value = 'ds_1h';
elements.sweepGrid.value = '{bad';
const sweepCallsBefore = calls.filter((c) => c.url === '/api/agent/pine/sweep').length;
const badSweep = await ctrl.runSweep();
facts.badSweepOk = badSweep.ok;
facts.badSweepError = elements.error.textContent;
facts.badSweepCalls = calls.filter((c) => c.url === '/api/agent/pine/sweep').length - sweepCallsBefore;

elements.sweepGrid.value = JSON.stringify({ fast: Array.from({ length: 31 }, (_, i) => i) });
const tooManySweep = await ctrl.runSweep();
facts.tooManySweepOk = tooManySweep.ok;
facts.tooManyError = elements.error.textContent;

elements.sweepGrid.value = '{"fast":[5,10,99]}';
const sweepRun = await ctrl.runSweep();
facts.sweepOk = sweepRun.ok;
facts.sweepResultHtml = elements.sweepResult.innerHTML;
facts.sweepStatus = elements.sweepStatus.textContent;
facts.sweepCall = calls.filter((c) => c.url === '/api/agent/pine/sweep').slice(-1)[0];

const loadRes = await ctrl.handleSweepClick({ target: { closest: (sel) => sel === '[data-pine-variant]'
  ? { getAttribute: () => '02_fast-10' } : null } });
facts.loadVariantOk = loadRes.ok;
facts.loadVariantCall = calls.filter((c) => c.url === '/api/agent/pine/sweep/load').slice(-1)[0];
facts.loadVariantResult = elements.result.innerHTML;
facts.loadVariantStatus = elements.status.textContent;

elements.editor.value += '// touch\n';
confirmAnswers.push(false);
facts.confirmCloseCancelled = ctrl.confirmClose();
confirmAnswers.push(true);
facts.confirmCloseOk = ctrl.confirmClose();

console.log(JSON.stringify(facts));
"""
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", code],
        cwd=ROOT, capture_output=True, text=True, timeout=30,
    )
    assert proc.returncode == 0, proc.stderr + proc.stdout
    out = json.loads(proc.stdout.strip().splitlines()[-1])

    assert out["open"] is True
    assert 'data-pine-file="sma_cross"' in out["filesHtml"]
    assert 'data-pine-file="rsi21"' in out["filesHtml"]
    assert "strategy" in out["filesHtml"] and "SMA" in out["filesHtml"]
    assert "ds_5m" in out["datasetHtml"] and "ds_1h" in out["datasetHtml"]
    assert out["datasetValue"] == "ds_5m"

    assert out["loadedName"] == "sma_cross"
    assert 'strategy("SMA")' in out["loadedSource"]
    assert out["dirtyAfterLoad"] is False and out["dirtyAfterEdit"] is True
    assert "Geladen" in out["loadStatus"]
    assert out["cancelledSwitch"] is False
    assert out["currentAfterCancel"] == "sma_cross"
    assert "abgebrochen" in out["statusAfterCancel"]
    assert out["loadedSecond"] == "rsi21" and out["dirtyAfterSwitch"] is False
    assert out["closeCancelled"] is False and out["dialogOpenAfterCancel"] is True
    assert out["closeOk"] is True and out["dialogOpenAfterClose"] is False

    assert out["overwriteCancelled"] is False and out["savesAfterCancel"] == 0
    assert "abgebrochen" in out["statusAfterOverwriteCancel"]
    assert out["overwriteOk"] is True
    assert out["savedContent"] == "// neue inhalte\n"
    assert "sma_cross.pine existiert bereits" in out["overwriteConfirm"]

    assert out["badSaveOk"] is False
    assert out["errorVisible"] is True and "Ungültiger Name" in out["errorText"]

    assert out["failRunOk"] is False
    assert out["failErrorHidden"] is False
    assert "PINE_ERROR" in out["failErrorText"] and "compile failed" in out["failErrorText"]
    assert "Fehler" in out["failStatus"]

    assert out["okRun"] is True and out["runErrorHidden"] is True
    result_html = out["runResultHtml"]
    assert "12.50" in result_html and "1250.00" in result_html
    assert "Trades" in result_html and "Fast, Slow" in result_html
    assert "Chart-Reload" in result_html
    assert "Fertig" in out["runStatus"]
    assert out["dirtyAfterRun"] is False
    assert out["runCall"]["body"]["dataset"] == "ds_5m"
    assert out["runCall"]["body"]["name"] == "sma_cross"

    assert out["badSweepOk"] is False and "kein gültiges JSON" in out["badSweepError"]
    assert out["badSweepCalls"] == 0
    assert out["tooManySweepOk"] is False and "30" in out["tooManyError"]
    assert out["sweepOk"] is True
    sweep_html = out["sweepResultHtml"]
    assert 'data-pine-variant="01_fast-5"' in sweep_html
    assert "Variante laden" in sweep_html
    assert "compile failed" in sweep_html and "PINE_ERROR" in sweep_html
    assert "Sweep fertig" in out["sweepStatus"]
    assert out["sweepCall"]["body"]["dataset"] == "ds_1h"
    assert out["sweepCall"]["body"]["grid"] == {"fast": [5, 10, 99]}
    assert out["loadVariantOk"] is True
    assert out["loadVariantCall"]["body"] == {
        "name": "sma_cross", "variantId": "02_fast-10", "dataset": "ds_1h",
    }
    assert "Variante" in out["loadVariantResult"] and "02_fast-10" in out["loadVariantStatus"]
    assert out["confirmCloseCancelled"] is False and out["confirmCloseOk"] is True

    html = (ROOT / "site" / "index.html").read_text(encoding="utf-8")
    for needle in (
        'id="pine-btn"', 'id="pine-dialog"', 'id="pine-files"', 'id="pine-editor"',
        'id="pine-save"', 'id="pine-save-test"', 'id="pine-run"', 'id="pine-dataset"',
        'id="pine-sweep-grid"', 'id="pine-sweep-btn"', 'id="pine-sweep-result"',
        "createPineStudioController", "./pine-studio.mjs",
    ):
        assert needle in html, needle
