"""Tests für Chart-Fokus-Markierungen (A10)."""

from __future__ import annotations

import functools
import json
import pathlib
import socketserver
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request

import pytest

ROOT = pathlib.Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import agent_bridge  # noqa: E402
import agent_context  # noqa: E402
import focus_marks  # noqa: E402
import serve  # noqa: E402
import storage  # noqa: E402

DATASET_ID = "alpaca-stock_test_5m"
TOKEN = "focus-test-token"


def make_fixture(tmp_path):
    ds = tmp_path / "site" / "datasets"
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
            "generatedAt": "2026-01-01 00:00 UTC",
        },
        "bars": bars,
        "trades": [],
    }
    (ds / f"{DATASET_ID}.js").write_text(
        "// Fixture\nwindow.LUMEN_PINE = " + json.dumps(payload) + ";\n", encoding="utf-8"
    )
    state = tmp_path / "state"
    state.mkdir(parents=True)
    workspace = {
        "version": 1, "datasetId": DATASET_ID, "updatedAt": "2026-01-01T00:00:00Z",
        "drawings": {"version": 3, "drawings": []},
        "indicators": None, "appearance": None, "effects": None, "volumeProfiles": [],
        "focusMarks": [
            {"id": "fm-pin", "kind": "pin", "time": times[2], "price": 103.5, "note": "Ausbruch"},
            {"id": "fm-rect", "kind": "rect", "t1": times[4], "t2": times[5], "p1": 104, "p2": 108, "note": "Zone"},
        ],
    }
    (state / f"{DATASET_ID}.json").write_text(json.dumps(workspace), encoding="utf-8")
    (state / "_global_lines.json").write_text(json.dumps({"version": 1, "lines": []}), encoding="utf-8")
    (state / "_rsi_lines.json").write_text(json.dumps({
        "version": 1, "lines": [{"id": "rsi-high", "value": 70}, {"id": "rsi-low", "value": 30}],
    }), encoding="utf-8")
    return tmp_path, times, bars


def test_focus_validation_and_state_sanitize_backwards_compatible():
    clean = focus_marks.clean_focus_marks([
        {"kind": "pin", "time": "1000", "price": "12.5", "note": " x "},
        {"kind": "pin", "time": -1, "price": 2},
        {"kind": "rect", "t1": 2000, "t2": 1000, "p1": 30, "p2": 10},
        "nope",
        {"id": "dup", "kind": "pin", "time": 1000, "price": 1},
        {"id": "dup", "kind": "rect", "t1": 1000, "t2": 2000, "p1": 1, "p2": 2},
    ])
    assert [m["kind"] for m in clean] == ["pin", "rect", "pin", "rect"]
    assert clean[0]["time"] == 1000 and clean[0]["note"] == "x"
    assert clean[1]["t1"] == 1000 and clean[1]["t2"] == 2000
    assert clean[1]["p1"] == 10 and clean[1]["p2"] == 30
    assert clean[2]["id"] == "dup" and clean[3]["id"] != "dup"

    old = serve.sanitize_state({"drawings": {"drawings": []}}, "ds-old")
    assert old["focusMarks"] == []
    state = serve.sanitize_state({
        "focusMarks": [
            {"kind": "pin", "time": 1000, "price": 5, "note": "n" * 700},
            {"kind": "bad"},
        ]
    }, "ds-new")
    assert len(state["focusMarks"]) == 1
    assert state["focusMarks"][0]["kind"] == "pin"
    assert len(state["focusMarks"][0]["note"]) == focus_marks.MAX_NOTE_CHARS

    marks, added = focus_marks.add_focus_mark([], {"kind": "pin", "time": 5000, "price": 7})
    assert added["id"].startswith("fm-") and marks == [added]
    with pytest.raises(focus_marks.FocusMarkError):
        focus_marks.add_focus_mark(marks, {"kind": "pin", "time": 0, "price": 1})
    with pytest.raises(focus_marks.FocusMarkError):
        focus_marks.add_focus_mark(marks, {"kind": "rect", "t1": 1, "t2": 2, "p1": 1, "p2": "x"})
    with pytest.raises(focus_marks.FocusMarkError) as exc:
        focus_marks.remove_focus_mark(marks, "missing")
    assert exc.value.code == "NOT_FOUND"


def test_context_contains_focus_marks_and_mark_bars(tmp_path):
    base, times, _ = make_fixture(tmp_path)
    lean = agent_context.build_context(base, DATASET_ID, chart_state={"range": {"from": 1, "to": 2}})
    assert lean["focusMarks"][0]["barCount"] == 1
    assert lean["focusMarks"][0]["bars"] == []
    ctx = agent_context.build_context(
        base, DATASET_ID, chart_state={"range": {"from": 1, "to": 2}}, include=["bars"],
    )
    marks = ctx["focusMarks"]
    assert len(marks) == 2
    pin, rect = marks
    assert pin["number"] == 1 and pin["id"] == "fm-pin" and pin["datasetId"] == DATASET_ID
    assert pin["kind"] == "pin" and pin["time"] == times[2] and pin["price"] == 103.5
    assert pin["note"] == "Ausbruch"
    assert [b["time"] for b in pin["bars"]] == [times[2]]
    assert pin["bars"][0]["close"] == 103
    assert rect["number"] == 2 and rect["kind"] == "rect"
    assert rect["t1"] == times[4] and rect["t2"] == times[5]
    assert rect["p1"] == 104 and rect["p2"] == 108
    assert [b["time"] for b in rect["bars"]] == [times[4], times[5]]
    assert rect["barCount"] == 2
    md = agent_context.render_markdown(ctx)
    assert "## Fokus-Markierungen (2)" in md
    assert "#1 pin (fm-pin" in md and "Notiz: Ausbruch" in md
    assert "#2 rect (fm-rect" in md and "Zeit " in md
    # deterministisch + keine Secrets
    again = agent_context.build_context(
        base, DATASET_ID, chart_state={"range": {"from": 1, "to": 2}}, include=["bars"],
    )
    assert json.dumps(ctx, sort_keys=True) == json.dumps(again, sort_keys=True)
    assert "agent_token" not in json.dumps(ctx).lower()

    empty_state = base / "state" / f"{DATASET_ID}.json"
    data = json.loads(empty_state.read_text(encoding="utf-8"))
    data.pop("focusMarks", None)
    empty_state.write_text(json.dumps(data), encoding="utf-8")
    empty = agent_context.build_context(base, DATASET_ID)
    assert empty["focusMarks"] == []
    assert "## Fokus-Markierungen" not in agent_context.render_markdown(empty)


def test_focus_frontend_controller_and_rh_commands_node():
    code = r"""
import { normalizeFocusMarks, createFocusController } from './site/focus-marks.mjs';
import { createRhCommandExecutor } from './site/rh-commands.mjs';
const changes = [];
const ctrl = createFocusController({
  marks: normalizeFocusMarks([{ kind: 'pin', time: 1000, price: 10, note: 'alt' }]),
  onChange: (list) => changes.push(list.length),
  idFactory: (() => { let n = 0; return () => 'fm-test-' + (++n); })(),
});
const pin = ctrl.addPin(2000, 20.5, 'neu');
const rect = ctrl.addRect(4000, 3000, 30, 25, 'zone');
const invalid = (() => { try { ctrl.addMark({ kind: 'pin', time: -1, price: 1 }); return false; } catch { return true; } })();
const noteOk = ctrl.setNote(pin.id, 'geändert');
const removed = ctrl.removeMark('fm-1');
const afterRemove = ctrl.getMarks();
const cleared = ctrl.clear();
ctrl.setMarks([{ kind: 'rect', t1: 9000, t2: 8000, p1: 5, p2: 1 }], { silent: true });
const silentMarks = ctrl.getMarks();
const pluginMarks = [];
const plugins = {
  focusMarks: {
    getMarks: async () => pluginMarks.slice(),
    addMark: async (m) => { const added = { id: 'fm-rh-1', ...m }; pluginMarks.push(added); return added; },
    removeMark: async (id) => { const i = pluginMarks.findIndex((m) => m.id === id); if (i >= 0) pluginMarks.splice(i, 1); return true; },
    clear: async () => { pluginMarks.length = 0; return []; },
  },
};
const exec = createRhCommandExecutor({ plugins });
const rhAdd = await exec({ cmd: 'rh.focus.add', kind: 'pin', time: 5000, price: 12, note: 'rh' });
const rhList = await exec({ cmd: 'rh.focus.list' });
const rhBad = await exec({ cmd: 'rh.focus.add', kind: 'pin', time: -1, price: 2 });
const rhRemove = await exec({ cmd: 'rh.focus.remove', id: 'fm-rh-1' });
console.log(JSON.stringify({ pin, rect, invalid, noteOk, removed, afterRemove, cleared, silentMarks, changes, rhAdd, rhList, rhBad, rhRemove }));
"""
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", code],
        cwd=ROOT, capture_output=True, text=True, timeout=20,
    )
    assert proc.returncode == 0, proc.stderr + proc.stdout
    out = json.loads(proc.stdout.strip().splitlines()[-1])
    assert out["pin"]["kind"] == "pin" and out["pin"]["note"] == "neu"
    assert out["rect"]["t1"] == 3000 and out["rect"]["t2"] == 4000
    assert out["rect"]["p1"] == 25 and out["rect"]["p2"] == 30
    assert out["invalid"] is True
    assert out["noteOk"] is True and out["removed"] is True
    assert [m["id"] for m in out["afterRemove"]] == ["fm-test-1", "fm-test-2"]
    assert out["cleared"] == []
    assert out["silentMarks"][0]["t1"] == 8000 and out["silentMarks"][0]["p1"] == 1
    assert out["changes"] == [2, 3, 3, 2, 0]
    assert out["rhAdd"]["ok"] is True and out["rhAdd"]["data"]["mark"]["time"] == 5000
    assert out["rhList"]["data"]["marks"][0]["note"] == "rh"
    assert out["rhBad"]["error"]["code"] == "VALIDATION"
    assert out["rhRemove"]["data"]["marks"] == []


def test_focus_frontend_install_overlay_pointer_events_set_pin_and_rect():
    code = r"""
globalThis.requestAnimationFrame = (fn) => { fn(); return 1; };
globalThis.cancelAnimationFrame = () => {};
globalThis.window = { addEventListener() {}, removeEventListener() {} };
import { installFocusMarks } from './site/focus-marks.mjs';
const listeners = {};
const container = {
  addEventListener(type, fn) { listeners[type] = fn; },
  removeEventListener() {},
};
const buttonListeners = {};
const button = {
  classList: { toggle() {} },
  setAttribute() {},
  addEventListener(type, fn) { buttonListeners[type] = fn; },
  removeEventListener() {},
};
let overlay = null;
const chart = {
  applyOptions() { return Promise.resolve(); },
  plugins: { use(spec) { overlay = spec.setup({ addOverlay(o) { overlayDraw = o.draw; } }); return { dispose() {} }; } },
};
let overlayDraw = null;
const changes = [];
let nextId = 0;
const plugin = installFocusMarks({
  chart, container, bars: [], marks: [],
  button, listEl: null, hintEl: { textContent: '' },
  onChange(list) { changes.push(list.length); },
});
const canvas = { getBoundingClientRect: () => ({ left: 0, top: 0 }), clientHeight: 200 };
const ctx = {
  canvas,
  save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, arc() {}, fill() {}, stroke() {},
  moveTo() {}, lineTo() {}, fillRect() {}, strokeRect() {}, setLineDash() {}, fillText() {},
  roundRect() {}, measureText: () => ({ width: 18 }),
};
const view = {
  width: 400, top: 0, bottom: 200, low: 0, high: 100, step: 10,
  project([t, p]) { return { x: (Number(t) - 1000) / 1000 * 400, y: 200 - Number(p) * 2 }; },
  unproject({ x, y }) { return [1000 + Number(x) / 400 * 1000, (200 - Number(y)) / 2]; },
};
const ev = (extra) => ({ button: 0, preventDefault(){}, stopPropagation(){}, stopImmediatePropagation(){}, ...extra });
overlayDraw(ctx, view);
buttonListeners.click();
const activeAfterClick = plugin.mode;
listeners.pointerdown(ev({ clientX: 100, clientY: 100, pointerId: 1 }));
listeners.pointerup(ev({ clientX: 100, clientY: 100, pointerId: 1 }));
const afterPin = plugin.getMarks();
const modeAfterPin = plugin.mode;
// Nach dem Loslassen ist der normale Mausmodus aktiv: Klick setzt keinen neuen Punkt.
listeners.pointerdown(ev({ clientX: 300, clientY: 30, pointerId: 9 }));
listeners.pointerup(ev({ clientX: 300, clientY: 30, pointerId: 9 }));
const marksAfterNormalClick = plugin.getMarks();
// Erneut Markieren-Modus aktivieren und Rechteck ziehen
buttonListeners.click();
listeners.pointerdown(ev({ clientX: 40, clientY: 40, pointerId: 2 }));
listeners.pointermove(ev({ clientX: 200, clientY: 160, pointerId: 2 }));
listeners.pointerup(ev({ clientX: 200, clientY: 160, pointerId: 2 }));
const afterRect = plugin.getMarks();
const modeAfterRect = plugin.mode;
// Anfasser (se) in normalem Mausmodus ziehen -> Rechteck vergrößern, kein neuer Punkt
listeners.pointerdown(ev({ clientX: 200, clientY: 160, pointerId: 3 }));
listeners.pointermove(ev({ clientX: 260, clientY: 180, pointerId: 3 }));
listeners.pointerup(ev({ clientX: 260, clientY: 180, pointerId: 3 }));
const afterResize = plugin.getMarks();
// Rechteck im Mausmodus verschieben (Klick in die Fläche + Ziehen)
listeners.pointerdown(ev({ clientX: 150, clientY: 110, pointerId: 4 }));
listeners.pointermove(ev({ clientX: 170, clientY: 120, pointerId: 4 }));
listeners.pointerup(ev({ clientX: 170, clientY: 120, pointerId: 4 }));
const afterMove = plugin.getMarks();
const removed = plugin.removeMark(afterRect[0].id);
const noteOk = plugin.setNote(afterRect[1].id, 'Notiz');
const finalMarks = plugin.getMarks();
const drawn = overlayDraw(ctx, view);
console.log(JSON.stringify({ activeAfterClick, afterPin, modeAfterPin, marksAfterNormalClick, afterRect,
  modeAfterRect, afterResize, afterMove, removed, noteOk, finalMarks, drawn, changes }));
"""
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", code],
        cwd=ROOT, capture_output=True, text=True, timeout=20,
    )
    assert proc.returncode == 0, proc.stderr + proc.stdout
    out = json.loads(proc.stdout.strip().splitlines()[-1])
    assert out["activeAfterClick"] is True
    assert len(out["afterPin"]) == 1 and out["afterPin"][0]["kind"] == "pin"
    assert out["afterPin"][0]["time"] == 1250 and out["afterPin"][0]["price"] == 50
    assert out["modeAfterPin"] is False
    assert len(out["marksAfterNormalClick"]) == 1
    assert len(out["afterRect"]) == 2 and out["afterRect"][1]["kind"] == "rect"
    assert out["modeAfterRect"] is False
    rect = out["afterRect"][1]
    assert rect["t1"] == 1100 and rect["t2"] == 1500 and rect["p1"] == 20 and rect["p2"] == 80
    resized = out["afterResize"]
    assert len(resized) == 2 and resized[1]["id"] == rect["id"]
    assert resized[1]["t1"] == 1100 and resized[1]["t2"] == 1650
    assert resized[1]["p1"] == 10 and resized[1]["p2"] == 80
    moved = out["afterMove"]
    assert len(moved) == 2 and moved[1]["id"] == rect["id"]
    assert moved[1]["t1"] == resized[1]["t1"] + 50 and moved[1]["t2"] == resized[1]["t2"] + 50
    assert moved[1]["p1"] == resized[1]["p1"] - 5 and moved[1]["p2"] == resized[1]["p2"] - 5
    assert out["removed"] is True and len(out["finalMarks"]) == 1
    assert out["finalMarks"][0]["note"] == "Notiz"
    assert out["drawn"] == []
    assert out["changes"] == [1, 2, 2, 2, 1, 1]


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
def _env(monkeypatch):
    monkeypatch.setenv("RH_AGENT_TOKEN", TOKEN)
    monkeypatch.delenv("RH_AGENT_READONLY", raising=False)


def test_focus_api_cli_live_notify_persistence_and_readonly(tmp_path, monkeypatch):
    base, times, _ = make_fixture(tmp_path)
    old_storage = serve.STORAGE
    monkeypatch.setattr(serve, "BASE", str(base))
    monkeypatch.setattr(serve, "STORAGE", storage.StorageManager(base))
    serve.STORAGE.write_json(f"{DATASET_ID}.json", {"version": 1, "focusMarks": []})
    bridge = agent_bridge.AgentBridge(str(base), screenshot_dir=str(tmp_path), log_path=str(tmp_path / "log.jsonl"))
    client = bridge.register_client(dataset=DATASET_ID)
    headers = {"X-Agent-Token": TOKEN}
    try:
        with RunningServer(bridge) as srv:
            status, body = http_json(srv.port, "GET", f"/api/agent/focus?dataset={DATASET_ID}")
            assert status == 401 and body["error"]["code"] == "UNAUTHORIZED"
            status, body = http_json(srv.port, "GET", f"/api/agent/focus?dataset={DATASET_ID}", headers=headers)
            assert status == 200 and body["marks"] == []

            status, body = http_json(srv.port, "POST", "/api/agent/focus", {
                "dataset": DATASET_ID, "action": "add",
                "mark": {"kind": "pin", "time": times[1], "price": 101.25, "note": "Support"},
            }, headers)
            assert status == 200 and body["ok"] is True and body["count"] == 1
            mark = body["mark"]
            assert mark["id"].startswith("fm-") and mark["note"] == "Support"
            event = client.queue.get(timeout=2)
            assert event["type"] == "focus" and event["datasetId"] == DATASET_ID
            assert len(event["marks"]) == 1

            status, body = http_json(srv.port, "POST", "/api/agent/focus", {
                "dataset": DATASET_ID, "action": "add",
                "mark": {"kind": "rect", "t1": times[4], "t2": times[2], "p1": 108, "p2": 102},
            }, headers)
            assert status == 200 and body["marks"][1]["t1"] == times[2] and body["marks"][1]["p2"] == 108
            status, body = http_json(srv.port, "POST", "/api/agent/focus", {
                "dataset": DATASET_ID, "action": "add",
                "mark": {"kind": "pin", "time": -5, "price": 1},
            }, headers)
            assert status == 400 and body["error"]["code"] == "VALIDATION"
            status, body = http_json(srv.port, "POST", "/api/agent/focus", {
                "dataset": DATASET_ID, "action": "remove", "id": mark["id"],
            }, headers)
            assert status == 409 and body["error"]["code"] == "CONFIRMATION_REQUIRED"
            status, body = http_json(srv.port, "GET", f"/api/state/{DATASET_ID}")
            assert status == 200 and len(body["focusMarks"]) == 2
            # POST /api/state persistiert fokusMarks und ist rückwärtskompatibel
            status, body = http_json(srv.port, "POST", f"/api/state/{DATASET_ID}", {
                "drawings": {"version": 3, "drawings": []},
                "focusMarks": body["focusMarks"],
            })
            assert status == 200 and body["focusMarks"] == 2

            proc = subprocess.run(
                [sys.executable, str(ROOT / "tools" / "chartctl.py"), "--url", f"http://127.0.0.1:{srv.port}",
                 "--token", TOKEN, "--dataset", DATASET_ID, "focus", "list"],
                capture_output=True, text=True, timeout=20,
            )
            assert proc.returncode == 0, proc.stderr + proc.stdout
            assert len(json.loads(proc.stdout)["marks"]) == 2
            proc = subprocess.run(
                [sys.executable, str(ROOT / "tools" / "chartctl.py"), "--url", f"http://127.0.0.1:{srv.port}",
                 "--token", TOKEN, "--dataset", DATASET_ID, "focus", "add",
                 "--time-ms", str(times[3]), "--price", "105.5", "--note", "CLI"],
                capture_output=True, text=True, timeout=20,
            )
            assert proc.returncode == 0, proc.stderr + proc.stdout
            assert len(json.loads(proc.stdout)["marks"]) == 3
            proc = subprocess.run(
                [sys.executable, str(ROOT / "tools" / "chartctl.py"), "--url", f"http://127.0.0.1:{srv.port}",
                 "--token", TOKEN, "--dataset", DATASET_ID, "focus", "clear"],
                capture_output=True, text=True, timeout=20,
            )
            assert proc.returncode == 1
            proc = subprocess.run(
                [sys.executable, str(ROOT / "tools" / "chartctl.py"), "--url", f"http://127.0.0.1:{srv.port}",
                 "--token", TOKEN, "--dataset", DATASET_ID, "--confirm", "focus", "clear"],
                capture_output=True, text=True, timeout=20,
            )
            assert proc.returncode == 0 and json.loads(proc.stdout)["marks"] == []
            status, body = http_json(srv.port, "GET", f"/api/agent/focus?dataset=../evil", headers=headers)
            assert status == 400 and body["error"]["code"] == "VALIDATION"

        ro_bridge = agent_bridge.AgentBridge(str(base), read_only=True, screenshot_dir=str(tmp_path),
                                            log_path=str(tmp_path / "log-ro.jsonl"))
        with RunningServer(ro_bridge) as srv:
            status, body = http_json(srv.port, "GET", f"/api/agent/focus?dataset={DATASET_ID}", headers=headers)
            assert status == 200
            status, body = http_json(srv.port, "POST", "/api/agent/focus", {
                "dataset": DATASET_ID, "action": "add",
                "mark": {"kind": "pin", "time": times[1], "price": 1},
            }, headers)
            assert status == 403 and body["error"]["code"] == "READ_ONLY"
    finally:
        serve.STORAGE = old_storage


def test_frontend_html_contains_focus_ui():
    html = (ROOT / "site" / "index.html").read_text(encoding="utf-8")
    assert 'id="focus-tool"' in html and 'id="focus-list"' in html and 'id="focus-hint"' in html
    assert "installFocusMarks" in html and "normalizeFocusMarks" in html
    assert "msg.type === 'focus'" in html and "focusMarksPlugin.setMarks" in html
    plugin = (ROOT / "site" / "focus-marks.mjs").read_text(encoding="utf-8")
    assert "export function installFocusMarks" in plugin and "export function createFocusController" in plugin
