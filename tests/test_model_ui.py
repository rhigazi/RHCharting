"""Tests für A24: Modell-Dialog (UI-Controller per Node + statische Einbindung)."""
from __future__ import annotations

import json
import pathlib
import subprocess

ROOT = pathlib.Path(__file__).resolve().parents[1]


def run_js(code):
    full = (
        "import { createModelDialogController } from './site/model-dialog.mjs';\n"
        + code
    )
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", full],
        cwd=ROOT, capture_output=True, text=True, timeout=20,
    )
    assert proc.returncode == 0, f"node failed:\n{proc.stderr}\n{proc.stdout}"
    lines = [line for line in proc.stdout.splitlines() if line.strip()]
    assert lines
    return json.loads(lines[-1])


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
        "🧠 Modelle",
    ]:
        assert marker in html
    js = (ROOT / "site" / "model-dialog.mjs").read_text(encoding="utf-8")
    assert "/api/models/import" in js and "application/zip" in js
    assert "data-param=\"threshold\"" in js
