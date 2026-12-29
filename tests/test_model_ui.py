"""Tests für A24: Modell-Dialog (UI-Controller per Node + statische Einbindung)."""
from __future__ import annotations

import json
import pathlib
import subprocess

ROOT = pathlib.Path(__file__).resolve().parents[1]


def _run_node(prefix, code):
    full = prefix + code
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", full],
        cwd=ROOT, capture_output=True, text=True, timeout=20,
    )
    assert proc.returncode == 0, f"node failed:\n{proc.stderr}\n{proc.stdout}"
    lines = [line for line in proc.stdout.splitlines() if line.strip()]
    assert lines
    return json.loads(lines[-1])


def run_js(code):
    return _run_node(
        "import { createModelDialogController } from './site/model-dialog.mjs';\n"
        "import { createModelOverlayController, bundleIndicatorDef, drawSignalMarkers } "
        "from './site/model-overlay.mjs';\n",
        code,
    )


def test_model_dialog_controller_refresh_and_upload():
    out = run_js("""
function mk() {
  return {
    textContent: '', innerHTML: '', hidden: false, disabled: false, style: {}, dataset: {},
    classList: { toggle() {}, add() {}, remove() {} },
    addEventListener() {}, click() {},
  };
}
const els = {
  dialog: mk(), status: mk(), dropZone: mk(), pickBtn: mk(), fileInput: mk(),
  review: mk(), reviewBody: mk(), installBtn: mk(), cancelStageBtn: mk(),
  installLog: mk(), list: mk(),
};
const calls = [];
const model = {
  id: 'demo_model', name: 'Demo Model', version: '1.0.0', provider: 'test',
  task: 'turning_point', timeframes: ['5m'], status: 'bereit',
  evaluation: { threshold: 0.5, cooldown_bars: 5 },
};
async function fetchImpl(url, opts) {
  calls.push({ url, method: (opts && opts.method) || 'GET', bodyType: opts && opts.body ? typeof opts.body : '' });
  if (url === '/api/models') return { ok: true, status: 200, async json() { return { ok: true, models: [model] }; } };
  if (url === '/api/models/import') {
    return { ok: true, status: 200, async json() {
      return { ok: true, stagedId: 'abcdef1234567890',
        model: { id: 'demo_model', name: 'Demo Model', version: '1.0.0', provider: 'test',
                 task: 'turning_point', timeframes: ['5m'], warmup_bars: 80,
                 artifacts: [{ path: 'a.pt', bytes: 100 }] },
        dependencies: { requirements: ['numpy==1.0'], systemPackages: [] },
        warnings: ['Testwarnung'] };
    } };
  }
  return { ok: false, status: 404, async json() { return { error: 'unknown' }; } };
}
const ctrl = createModelDialogController({
  fetchImpl, confirmImpl: () => true, getDatasetId: () => 'ds1',
  onOpenDataset: () => {}, elements: els,
});
ctrl.open();
await new Promise((r) => setTimeout(r, 0));
const listHtml = els.list.innerHTML;
await ctrl.uploadFile({ name: 'model.zip', type: 'application/zip' });
const staged = ctrl.getStaged();
const reviewHtml = els.reviewBody.innerHTML;
const importCall = calls.find((c) => c.url === '/api/models/import');
console.log(JSON.stringify({
  listHasRun: listHtml.includes('Im Chart anwenden'),
  listHasEval: listHtml.includes('Bewerten'),
  listHasRemove: listHtml.includes('Entfernen'),
  stagedId: staged && staged.stagedId,
  reviewHasName: reviewHtml.includes('Demo Model'),
  reviewHasDeps: reviewHtml.includes('numpy==1.0'),
  reviewHasWarning: reviewHtml.includes('Testwarnung'),
  importMethod: importCall && importCall.method,
  statusText: els.status.textContent,
}));
""")
    assert out["listHasRun"] and out["listHasEval"] and out["listHasRemove"]
    assert out["stagedId"] == "abcdef1234567890"
    assert out["reviewHasName"] and out["reviewHasDeps"] and out["reviewHasWarning"]
    assert out["importMethod"] == "POST"
    assert "geprüft" in out["statusText"]


def test_model_dialog_marks_applied_model_in_chart():
    out = run_js("""
function mk() {
  return {
    textContent: '', innerHTML: '', hidden: false, disabled: false, style: {}, dataset: {},
    classList: { toggle() {}, add() {}, remove() {} },
    addEventListener() {}, click() {},
  };
}
const els = {
  dialog: mk(), status: mk(), dropZone: mk(), pickBtn: mk(), fileInput: mk(),
  review: mk(), reviewBody: mk(), installBtn: mk(), cancelStageBtn: mk(),
  installLog: mk(), list: mk(),
};
const model = {
  id: 'demo_model', name: 'Demo Model', version: '1.0.0', provider: 'test',
  task: 'turning_point', timeframes: ['5m'], status: 'bereit',
  evaluation: { threshold: 0.5, cooldown_bars: 5 },
};
async function fetchImpl(url) {
  if (url === '/api/models') {
    return { ok: true, status: 200, async json() { return { ok: true, models: [model] }; } };
  }
  return { ok: false, status: 404, async json() { return { error: 'unknown' }; } };
}
const ctrl = createModelDialogController({
  fetchImpl, confirmImpl: () => true, getDatasetId: () => 'ds1',
  getAppliedModelIds: () => ['demo_model'], elements: els,
});
ctrl.open();
await new Promise((r) => setTimeout(r, 0));
console.log(JSON.stringify({ html: els.list.innerHTML }));
""")
    assert "Im Chart aktualisieren" in out["html"]
    assert "Aus Chart entfernen" in out["html"]
    assert "Im Chart anwenden" not in out["html"]


def test_model_overlay_controller_and_signal_markers():
    out = run_js("""
let overlays = [{ modelId: 'demo_model', params: { threshold: 0.4, cooldown_bars: 3 } }];
const rows = [];
const registered = [];
const pluginCfg = [];
const chart = {
  indicators: {
    list: () => rows.map((id) => ({ id })),
    add: (id) => rows.push(id),
    remove: (id) => { const i = rows.indexOf(id); if (i >= 0) rows.splice(i, 1); },
  },
  plugins: { use: (cfg) => { pluginCfg.push(cfg); return { dispose() {} }; } },
  applyOptions: () => {},
};
const calls = [];
const ctrl = createModelOverlayController({
  chart,
  registerIndicator: (def) => registered.push(def.id),
  unregisterIndicator: () => {},
  fetchImpl: async (url, opts) => {
    calls.push({ url, method: opts.method, body: JSON.parse(opts.body) });
    return { ok: true, status: 200, async json() { return {
      ok: true, modelId: 'demo_model', modelVersion: '1.0.0',
      params: { threshold: 0.4, cooldown_bars: 3 },
      summary: { bars: 3, validRate: 100, signals: 2 },
      indicators: [
        { id: 'MODEL_DEMO_MODEL_VAL', pane: 'separate', outputs: [
          { key: 'score', label: 'Score', style: 'line', values: [0.2, 0.3, 0.4] },
        ] },
        { id: 'MODEL_DEMO_MODEL_SIG', pane: 'separate', range: { min: -1, max: 1 }, outputs: [
          { key: 'signal', label: 'Signal', style: 'histogram', values: [0, -1, 1] },
        ] },
      ],
      signals: [
        { time: 1000, price: 103, kind: 'high', signal: -1, confidence: 0.8 },
        { time: 2000, price: 99, kind: 'low', signal: 1, confidence: 0.7 },
      ],
    }; } };
  },
  getDatasetId: () => 'ds1',
  getOverlays: () => overlays,
  setOverlays: (list) => { overlays = list; },
});
const res = await ctrl.applyModel('demo_model', { threshold: 0.4, cooldown_bars: 3 });
const rowsAfterApply = rows.slice();
const overlaysAfterApply = overlays;
const appliedIds = ctrl.getAppliedIds();
const def = bundleIndicatorDef({ id: 'X', outputs: [{ key: 'v', label: 'V', values: [1, null] }] });
const computed = def.compute({ length: 2 });
let drawFn = null;
pluginCfg[0].setup({ addOverlay: ({ draw }) => { drawFn = draw; } });
const ops = [];
const ctx = {
  save() {}, restore() {}, beginPath() {}, rect() {}, clip() {},
  moveTo(x, y) { ops.push(['move', x, y]); },
  lineTo(x, y) { ops.push(['line', x, y]); },
  closePath() {}, fill() {}, stroke() {},
  measureText() { return { width: 20 }; },
  roundRect() {}, fillText(t) { ops.push(['text', t]); },
};
const view = { top: 0, bottom: 300, width: 400,
  project: ([t, p]) => ({ x: t === 1000 ? 100 : 200, y: p > 100 ? 50 : 150 }) };
const drawn = drawSignalMarkers(ctx, view, [
  { time: 1000, price: 103, kind: 'high' },
  { time: 2000, price: 99, kind: 'low' },
]);
const signalsBeforeRemove = ctrl.getActive()[0].signalCount;
const drawReturn = drawFn(ctx, { ...view, project: () => null });
await ctrl.removeModel('demo_model');
console.log(JSON.stringify({
  callUrl: calls[0].url, callMethod: calls[0].method, callBody: calls[0].body,
  rowsAfterApply, registered, appliedIds, res, overlays: overlaysAfterApply,
  computeOk: computed.v[0] === 1 && Number.isNaN(computed.v[1]),
  drawn, hasHoch: ops.some((x) => x[0] === 'text' && x[1] === 'Hoch'),
  hasTief: ops.some((x) => x[0] === 'text' && x[1] === 'Tief'),
  drawReturnOk: Array.isArray(drawReturn),
  signalsBeforeRemove,
  rowsAfterRemove: rows.slice(), appliedAfterRemove: ctrl.getAppliedIds(),
  overlaysAfterRemove: overlays,
}));
""")
    assert out["callUrl"] == "/api/models/demo_model/apply"
    assert out["callMethod"] == "POST"
    assert out["callBody"] == {
        "datasetId": "ds1", "params": {"threshold": 0.4, "cooldown_bars": 3},
    }
    assert out["rowsAfterApply"] == ["MODEL_DEMO_MODEL_VAL", "MODEL_DEMO_MODEL_SIG"]
    assert out["registered"] == ["MODEL_DEMO_MODEL_VAL", "MODEL_DEMO_MODEL_SIG"]
    assert out["appliedIds"] == ["demo_model"]
    assert out["res"]["signalCount"] == 2
    assert out["overlays"] == [{"modelId": "demo_model",
                                "params": {"threshold": 0.4, "cooldown_bars": 3}}]
    assert out["computeOk"] is True
    assert out["drawn"] == 2 and out["hasHoch"] and out["hasTief"]
    assert out["drawReturnOk"] is True
    assert out["signalsBeforeRemove"] == 2
    assert out["rowsAfterRemove"] == []
    assert out["appliedAfterRemove"] == []
    assert out["overlaysAfterRemove"] == []


def test_index_contains_model_dialog_elements():
    html = (ROOT / "site" / "index.html").read_text(encoding="utf-8")
    for marker in [
        'id="models-btn"',
        'id="model-dialog"',
        'id="model-file"',
        'id="model-drop"',
        'id="model-install"',
        'id="model-list"',
        "createModelDialogController",
        "./model-dialog.mjs",
        "./model-overlay.mjs",
        "createModelOverlayController",
        "fetchAppliedOverlays",
        "rhModelOverlays",
        "modelOverlays",
        "🧠 Modelle",
    ]:
        assert marker in html
    js = (ROOT / "site" / "model-dialog.mjs").read_text(encoding="utf-8")
    assert "/api/models/import" in js and "application/zip" in js
    assert "data-param=\"threshold\"" in js
    assert "/apply" in js and "/run" not in js
    assert "Aus Chart entfernen" in js
    assert "Ergebnis öffnen" not in js
