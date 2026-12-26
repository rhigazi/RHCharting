"""Tests für Agent-Undo-Controller (A5, Node)."""

from __future__ import annotations

import json
import pathlib
import subprocess

ROOT = pathlib.Path(__file__).resolve().parents[1]


def run_js(code):
    full = "import { createUndoController } from './site/agent-actions.mjs';\n" + code
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", full],
        cwd=ROOT, capture_output=True, text=True, timeout=20,
    )
    assert proc.returncode == 0, f"node failed:\n{proc.stderr}\n{proc.stdout}"
    lines = [line for line in proc.stdout.splitlines() if line.strip()]
    return json.loads(lines[-1])


def test_undo_restores_drawings_and_indicators():
    out = run_js("""
let drawings = { version: 3, drawings: [] };
let indicators = [{ key: 'ind-1', id: 'PINE_SMA', params: {} }];
const chart = {
  async exec(cmd) {
    if (cmd.cmd === 'getState') return { ok: true, data: { indicators: structuredClone(indicators) } };
    return { ok: true, data: null };
  },
  drawings: {
    export: () => structuredClone(drawings),
    import: (next) => { drawings = structuredClone(next); },
  },
  indicators: {
    list: () => structuredClone(indicators),
    add: (id, params) => { indicators.push({ key: 'ind-' + (indicators.length + 1), id, params: params || {} }); },
    remove: (key) => { indicators = indicators.filter((i) => i.key !== key); },
    update: (key, params) => { const i = indicators.find((x) => x.key === key); if (i) i.params = params; },
    ready: async () => {},
  },
};
const undo = createUndoController({ chart, maxEntries: 3 });
const shouldDraw = undo.shouldCapture({ cmd: 'drawLine' });
const shouldState = undo.shouldCapture({ cmd: 'getState' });
const snap = await undo.capture();
drawings = { version: 3, drawings: [['水平线', [1, 2], [1, 2], null, {}]] };
indicators = [{ key: 'ind-1', id: 'PINE_SMA', params: {} }, { key: 'ind-2', id: 'PINE_RSI21', params: {} }];
const rec = undo.record({ cmd: 'drawLine' }, 'cmd-1', snap);
const histBefore = undo.history();
const undoResult = await undo.undo();
const emptyUndo = await undo.undo();
console.log(JSON.stringify({ shouldDraw, shouldState, rec, histBefore, undoes: undoResult, emptyUndo, drawings, indicators }));
""")
    assert out["shouldDraw"] is True
    assert out["shouldState"] is False
    assert out["rec"]["cmd"] == "drawLine"
    assert out["histBefore"][0]["id"] == "cmd-1"
    assert "snapshot" not in out["histBefore"][0]
    assert out["undoes"]["ok"] is True
    assert out["undoes"]["data"]["undone"]["cmd"] == "drawLine"
    assert out["undoes"]["data"]["remaining"] == 0
    assert out["emptyUndo"]["error"]["code"] == "NOTHING_TO_UNDO"
    assert out["drawings"]["drawings"] == []
    assert len(out["indicators"]) == 1
    assert out["indicators"][0]["id"] == "PINE_SMA"


def test_undo_stack_limit():
    out = run_js("""
let drawings = { version: 3, drawings: [] };
const chart = {
  async exec() { return { ok: true, data: { indicators: [] } }; },
  drawings: { export: () => structuredClone(drawings), import: (next) => { drawings = structuredClone(next); } },
  indicators: { list: () => [], add: () => {}, remove: () => {}, update: () => {}, ready: async () => {} },
};
const undo = createUndoController({ chart, maxEntries: 2 });
for (let i = 0; i < 4; i++) {
  const snap = await undo.capture();
  undo.record({ cmd: 'drawLine' }, 'cmd-' + i, snap);
}
console.log(JSON.stringify({ entries: undo.history().map((e) => e.id) }));
""")
    assert out["entries"] == ["cmd-2", "cmd-3"]
