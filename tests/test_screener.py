"""Tests für KI-Screener und Watchlist (A8)."""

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
import screener  # noqa: E402
import serve  # noqa: E402

TOKEN = "screen-test-token"


def make_payload(closes, volumes=None):
    volumes = volumes or [1000] * len(closes)
    bars = [
        {"time": 1766700000000 + i * 300000, "open": c, "high": c, "low": c, "close": c, "volume": v}
        for i, (c, v) in enumerate(zip(closes, volumes))
    ]
    return {"meta": {"symbol": "TEST · 5m", "short": "TEST", "timeframe": "5m", "provider": "alpaca-stock"}, "bars": bars}


def all_match(payload, criteria):
    clean = screener.validate_criteria(criteria)
    matched, metrics, details = screener.evaluate_dataset(payload, clean)
    return matched, metrics, details


def test_each_criterion_on_fixture_bars():
    up = make_payload([100 + i for i in range(30)])
    matched, metrics, _ = all_match(up, {"type": "rsi", "period": 14, "op": "above", "value": 70})
    assert matched is True and metrics["rsi"] == 100.0
    matched, metrics, _ = all_match(up, {"type": "rsi", "period": 14, "op": "below", "value": 30})
    assert matched is False and metrics["rsi"] == 100.0
    # Grenzwert: strict above 100 trifft nicht
    matched, _, _ = all_match(up, {"type": "rsi", "period": 14, "op": "above", "value": 100})
    assert matched is False
    # zu wenig Bars für RSI
    short = make_payload([1, 2, 3])
    matched, metrics, details = all_match(short, {"type": "rsi", "period": 14, "op": "above", "value": 50})
    assert matched is False and details[0]["reason"] == "zu wenig Bars"

    # SMA-Crossover: Cross bei Index 10
    closes = [10] * 6 + [1] * 4 + [20, 20]
    cross_payload = make_payload(closes)
    matched, metrics, details = all_match(
        cross_payload, {"type": "sma_cross", "fast": 2, "slow": 4, "direction": "bullish", "lookback": 2}
    )
    assert matched is True and metrics["smaFast"] == 20.0
    assert details[0]["crossBar"] == 10
    matched, _, _ = all_match(
        cross_payload, {"type": "sma_cross", "fast": 2, "slow": 4, "direction": "bullish", "lookback": 1}
    )
    assert matched is False
    matched, _, _ = all_match(
        cross_payload, {"type": "sma_cross", "fast": 2, "slow": 4, "direction": "bearish", "lookback": 2}
    )
    assert matched is False
    # Abwärts-Cross
    down_cross = make_payload([10] * 6 + [30] * 4 + [1, 1])
    matched, _, _ = all_match(
        down_cross, {"type": "sma_cross", "fast": 2, "slow": 4, "direction": "bearish", "lookback": 2}
    )
    assert matched is True
    # zu wenig Bars für slow=4
    matched, _, details = all_match(make_payload([1, 2, 3]), {"type": "sma_cross", "fast": 2, "slow": 4})
    assert matched is False and details[0]["reason"] == "zu wenig Bars"

    # Prozentuale Veränderung
    pct_payload = make_payload([100, 105, 110, 99])
    matched, metrics, _ = all_match(pct_payload, {"type": "pct_change", "bars": 3, "op": ">=", "value": -1})
    assert matched is True and metrics["pctChange"] == pytest.approx(-1.0)
    matched, _, _ = all_match(pct_payload, {"type": "pct_change", "bars": 1, "op": ">", "value": -10})
    assert matched is False  # 99 vs 110 = -10 %
    matched, _, _ = all_match(pct_payload, {"type": "pct_change", "bars": 1, "op": ">=", "value": -10})
    assert matched is True
    matched, _, details = all_match(make_payload([1, 2]), {"type": "pct_change", "bars": 5, "op": ">", "value": 0})
    assert matched is False and details[0]["reason"] == "zu wenig Bars"

    # Volumen-Ausbruch
    vol_payload = make_payload([100] * 6, [100, 100, 100, 100, 100, 1000])
    matched, metrics, _ = all_match(
        vol_payload, {"type": "volume_breakout", "bars": 3, "multiplier": 3}
    )
    assert matched is True and metrics["volumeRatio"] == 10.0
    matched, _, _ = all_match(
        vol_payload, {"type": "volume_breakout", "bars": 3, "multiplier": 10}
    )
    assert matched is True
    matched, _, _ = all_match(
        vol_payload, {"type": "volume_breakout", "bars": 3, "multiplier": 10.1}
    )
    assert matched is False
    matched, _, details = all_match(
        make_payload([100, 100], [100, 100]), {"type": "volume_breakout", "bars": 3, "multiplier": 1}
    )
    assert matched is False and details[0]["reason"] == "zu wenig Bars"
    # NaN/ungültige Volumina sauber
    bad = make_payload([100] * 5)
    bad["bars"][2]["volume"] = None
    matched, _, _ = all_match(bad, {"type": "volume_breakout", "bars": 3, "multiplier": 1})
    assert matched is False


def test_combined_criteria_empty_result_and_validation():
    payload = make_payload([100 + i for i in range(30)], [100] * 29 + [1000])
    combined = {"all": [
        {"type": "rsi", "period": 14, "op": "above", "value": 70},
        {"type": "pct_change", "bars": 5, "op": ">", "value": 3},
        {"type": "volume_breakout", "bars": 5, "multiplier": 2},
    ]}
    matched, metrics, details = all_match(payload, combined)
    assert matched is True and len(details) == 3 and metrics["score"] > 0
    failing = {"all": combined["all"] + [{"type": "rsi", "period": 14, "op": "below", "value": 10}]}
    matched, _, _ = all_match(payload, failing)
    assert matched is False

    for bad in (None, [], {}, {"all": []}, {"type": "nope"},
                {"type": "rsi", "op": "~", "value": 50},
                {"type": "rsi", "period": 1, "value": 50},
                {"type": "rsi", "value": 101},
                {"type": "sma_cross", "fast": 20, "slow": 10},
                {"type": "sma_cross", "direction": "up"},
                {"type": "pct_change", "bars": 0, "value": 1},
                {"type": "volume_breakout", "multiplier": 0},
                [{"type": "rsi", "value": 50}] * 21):
        with pytest.raises(screener.ScreenerError) as exc:
            screener.validate_criteria(bad)
        assert exc.value.code == "VALIDATION"


def write_dataset(base, ident, payload):
    ds = base / "site" / "datasets"
    ds.mkdir(parents=True, exist_ok=True)
    if isinstance(payload, str):
        (ds / f"{ident}.js").write_text(payload, encoding="utf-8")
    else:
        (ds / f"{ident}.js").write_text(
            "// Automatisch erzeugt\nwindow.LUMEN_PINE = " + json.dumps(payload) + ";\n", encoding="utf-8"
        )


def test_screen_skips_missing_and_corrupt_files_with_warnings(tmp_path):
    base = tmp_path
    write_dataset(base, "good_5m", make_payload([100 + i for i in range(30)]))
    write_dataset(base, "corrupt_5m", "window.LUMEN_PINE = {not json")
    write_dataset(base, "flat_5m", make_payload([100] * 30))
    manifest = [
        {"id": "good_5m", "symbol": "GOOD", "timeframe": "5m", "provider": "alpaca-stock"},
        {"id": "missing_5m", "symbol": "MISS", "timeframe": "5m"},
        {"id": "corrupt_5m", "symbol": "BAD", "timeframe": "5m"},
        {"id": "flat_5m", "symbol": "FLAT", "timeframe": "5m"},
    ]
    (base / "site" / "datasets" / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")
    result = screener.screen_datasets(base, {"type": "rsi", "period": 14, "op": "above", "value": 70})
    assert result["ok"] is True
    assert result["scanned"] == 2 and result["skipped"] == 2
    assert result["count"] == 1
    assert result["matches"][0]["id"] == "good_5m"
    assert result["matches"][0]["symbol"] == "GOOD"
    assert "volumeRatio" not in result["matches"][0]["metrics"]
    warnings = " ".join(w["message"] for w in result["warnings"])
    assert "fehlt" in warnings and "nicht lesbar" in warnings
    assert "# Screener: 2 Datasets geprüft, 1 Treffer" in result["markdown"]
    assert "| 1 | good_5m | GOOD | 5m |" in result["markdown"]

    # Filter + leere Trefferliste + Sortierung
    result = screener.screen_datasets(
        base, {"type": "rsi", "period": 14, "op": "below", "value": 30}, symbols=["FLAT"]
    )
    assert result["count"] == 0 and result["matches"] == []
    assert "Keine Treffer" in result["markdown"]
    result = screener.screen_datasets(base, {"type": "rsi", "period": 14, "op": "above", "value": 70},
                                      timeframes=["5m"], sort_by="rsi", limit=1)
    assert result["count"] == 1 and result["truncated"] is False
    with pytest.raises(screener.ScreenerError):
        screener.screen_datasets(base, {"type": "rsi", "value": 50}, sort_by="nope")
    with pytest.raises(screener.ScreenerError):
        screener.screen_datasets(base, {"type": "rsi", "value": 50}, symbols="AAPL")
    with pytest.raises(screener.ScreenerError):
        screener.screen_datasets(tmp_path / "empty", {"type": "rsi", "value": 50})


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
        with urllib.request.urlopen(req, timeout=20) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        return exc.code, json.loads(exc.read().decode("utf-8"))


@pytest.fixture(autouse=True)
def _token_env(monkeypatch):
    monkeypatch.setenv("RH_AGENT_TOKEN", TOKEN)
    monkeypatch.delenv("RH_AGENT_READONLY", raising=False)


def test_screen_endpoint_and_cli(tmp_path):
    bridge = agent_bridge.AgentBridge(ROOT, screenshot_dir=str(tmp_path), log_path=str(tmp_path / "log.jsonl"))
    with RunningServer(bridge) as srv:
        payload = {"criteria": {"type": "pct_change", "bars": 5, "op": ">=", "value": -100},
                   "symbols": ["AAPL"], "timeframes": ["5m"]}
        status, body = http_json(srv.port, "POST", "/api/agent/screen", payload)
        assert status == 401
        status, body = http_json(srv.port, "POST", "/api/agent/screen", payload, {"X-Agent-Token": TOKEN})
        assert status == 200 and body["ok"] is True
        assert body["scanned"] == 1 and body["count"] == 1
        hit = body["matches"][0]
        assert hit["id"] == "alpaca-stock_aapl_5m"
        assert hit["metrics"]["pctChange"] is not None
        assert row_like(hit, "close")

        status, body = http_json(srv.port, "POST", "/api/agent/screen",
                                 {"criteria": {"type": "nope"}}, {"X-Agent-Token": TOKEN})
        assert status == 400 and body["error"]["code"] == "VALIDATION"

        proc = subprocess.run(
            [sys.executable, str(ROOT / "tools" / "chartctl.py"), "--url", f"http://127.0.0.1:{srv.port}",
             "--token", TOKEN, "screen",
             "--criteria", '{"type":"pct_change","bars":5,"op":">=","value":-100}',
             "--symbols", "AAPL", "--timeframes", "5m", "--format", "md"],
            capture_output=True, text=True, timeout=30,
        )
        assert proc.returncode == 0, proc.stderr + proc.stdout
        assert proc.stdout.startswith("# Screener: 1 Datasets geprüft, 1 Treffer")
        proc = subprocess.run(
            [sys.executable, str(ROOT / "tools" / "chartctl.py"), "--url", f"http://127.0.0.1:{srv.port}",
             "--token", TOKEN, "screen", "--criteria", '{"type":"nope"}'],
            capture_output=True, text=True, timeout=20,
        )
        assert proc.returncode == 1 and '"VALIDATION"' in proc.stdout

    # Read-only-Modus blockt Screener nicht (nur lesende Operation)
    read_only_bridge = agent_bridge.AgentBridge(ROOT, read_only=True, screenshot_dir=str(tmp_path))
    with RunningServer(read_only_bridge) as srv:
        status, body = http_json(srv.port, "POST", "/api/agent/screen",
                                 {"criteria": {"type": "pct_change", "bars": 1, "op": ">=", "value": -100},
                                  "symbols": ["AAPL"], "timeframes": ["5m"]},
                                 {"X-Agent-Token": TOKEN})
        assert status == 200 and body["ok"] is True


def row_like(hit, key):
    return isinstance(hit.get("metrics"), dict) and key in hit["metrics"]


def test_watchlist_ui_module_renders_and_navigates():
    code = r"""
import { buildCriteriaFromForm, createWatchlistController, bindWatchlistClicks } from './site/watchlist-ui.mjs';
const elements = {
  rsiOn: { checked: true }, rsiOp: { value: 'below' }, rsiPeriod: { value: '14' }, rsiValue: { value: '30' },
  smaOn: { checked: false }, pctOn: { checked: true }, pctBars: { value: '5' },
  pctOp: { value: '>=' }, pctValue: { value: '2' }, volOn: { checked: false },
  symbols: { value: 'AAPL, MSFT' }, status: { textContent: '', classList: { add(){}, remove(){} } },
  tbody: { innerHTML: '' },
};
const criteria = buildCriteriaFromForm(elements);
const calls = [];
const fetchImpl = async (url, opts) => {
  calls.push({ url, body: JSON.parse(opts.body) });
  return { ok: true, status: 200, json: async () => ({
    ok: true, count: 1, scanned: 3, warnings: [{ id: 'x', message: 'kaputt' }],
    matches: [{ id: 'alpaca-stock_aapl_5m', symbol: 'AAPL', timeframe: '5m', close: 200.5, score: 1.5,
                metrics: { rsi: 25.5, pctChange: 3.2 } }],
  }) };
};
let target = null;
const ctrl = createWatchlistController({ fetchImpl, elements, navigate: (q) => { target = q; } });
const result = await ctrl.scan();
ctrl.open('alpaca-stock_aapl_5m');
let clickHandler = null, keyHandler = null;
const tbody = {
  addEventListener(type, fn) { if (type === 'click') clickHandler = fn; else keyHandler = fn; },
  removeEventListener() {},
};
let bound = null;
bindWatchlistClicks(tbody, (q) => { bound = q; });
clickHandler({ target: { closest: (sel) => sel === 'tr[data-dataset]' ? { getAttribute: () => 'alpaca-stock_msft_1h' } : null } });
keyHandler({ key: 'Enter', preventDefault(){}, target: { closest: () => ({ getAttribute: () => 'alpaca-stock_aapl_5m' }) } });
console.log(JSON.stringify({ criteria, calls, target, bound, status: elements.status.textContent,
  html: elements.tbody.innerHTML, resultOk: result.ok }));
"""
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", code],
        cwd=ROOT, capture_output=True, text=True, timeout=20,
    )
    assert proc.returncode == 0, proc.stderr + proc.stdout
    out = json.loads(proc.stdout.strip().splitlines()[-1])
    assert out["criteria"][0]["type"] == "rsi" and out["criteria"][0]["op"] == "below"
    assert out["criteria"][1]["type"] == "pct_change"
    assert out["calls"][0]["url"] == "/api/agent/screen"
    assert out["calls"][0]["body"]["criteria"]["all"][1]["type"] == "pct_change"
    assert out["calls"][0]["body"]["symbols"] == ["AAPL", "MSFT"]
    assert out["resultOk"] is True
    assert "1 Treffer aus 3 Datasets" in out["status"]
    assert "1 Hinweis(e)" in out["status"]
    assert 'data-dataset="alpaca-stock_aapl_5m"' in out["html"]
    assert "rsi=25.5" in out["html"] and "pctChange=3.2" in out["html"]
    assert out["target"] == "?set=alpaca-stock_aapl_5m"
    assert out["bound"] == "?set=alpaca-stock_aapl_5m"
    html = (ROOT / "site" / "index.html").read_text(encoding="utf-8")
    assert 'id="watchlist-panel"' in html and 'id="wl-tbody"' in html and "createWatchlistController" in html
