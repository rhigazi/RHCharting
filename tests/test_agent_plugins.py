"""Tests für RH-Plugin-Befehle (rh.*, A2) über den Node-Dispatcher."""

from __future__ import annotations

import json
import pathlib
import subprocess

ROOT = pathlib.Path(__file__).resolve().parents[1]


def run_rh(code):
    """Führt JS-Testcode aus; erwartet JSON in der letzten stdout-Zeile."""
    full = (
        "import { createRhCommandExecutor, RH_COMMANDS } from './site/rh-commands.mjs';\n"
        + code
    )
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", full],
        cwd=ROOT, capture_output=True, text=True, timeout=20,
    )
    assert proc.returncode == 0, f"node failed:\n{proc.stderr}\n{proc.stdout}"
    lines = [line for line in proc.stdout.splitlines() if line.strip()]
    assert lines, "keine Ausgabe"
    return json.loads(lines[-1])


def test_plugins_list_and_readonly():
    out = run_rh("""
const plugins = {
  volumeProfile: { getProfiles: async () => [{ id: 'vp-1', t1: 1, t2: 2, bins: 24 }] },
};
let readOnly = true;
const exec = createRhCommandExecutor({ plugins, isReadOnly: () => readOnly });
const list = await exec({ cmd: 'rh.plugins.list' });
const read = await exec({ cmd: 'rh.volumeProfile.get' });
const blocked = await exec({ cmd: 'rh.volumeProfile.set', profiles: [] });
readOnly = false;
const allowed = await exec({ cmd: 'rh.volumeProfile.set', profiles: [{ t1: 10, t2: 20 }] });
console.log(JSON.stringify({ list, read, blocked, allowed, count: RH_COMMANDS.length }));
""")
    assert out["list"]["ok"] is True
    assert "rh.volumeProfile.set" in out["list"]["data"]["commands"]
    assert out["list"]["data"]["plugins"] == ["volumeProfile"]
    assert out["read"]["data"]["profiles"][0]["id"] == "vp-1"
    assert out["blocked"]["ok"] is False and out["blocked"]["error"]["code"] == "READ_ONLY"
    # ohne setProfiles-Methode im Mock -> OPERATION_FAILED (Plugin unvollständig), kein Crash
    assert out["allowed"]["ok"] is False


def test_volume_profile_commands_and_validation():
    out = run_rh("""
let profiles = [];
const plugins = {
  volumeProfile: {
    getProfiles: async () => profiles,
    setProfiles: async (next) => { profiles = next.map((p, i) => ({ id: p.id || 'vp-' + i, ...p })); return profiles; },
    addProfile: async (p) => { profiles.push({ id: p.id || 'vp-new', ...p }); return profiles; },
    removeProfile: async (id) => { profiles = profiles.filter((p) => p.id !== id); return profiles; },
  },
};
const exec = createRhCommandExecutor({ plugins });
const set = await exec({ cmd: 'rh.volumeProfile.set', profiles: [{ t1: 100, t2: 200, bins: 16 }] });
const add = await exec({ cmd: 'rh.volumeProfile.add', profile: { t1: 300, t2: 400 } });
const remove = await exec({ cmd: 'rh.volumeProfile.remove', id: 'vp-0' });
const bad = await exec({ cmd: 'rh.volumeProfile.set', profiles: [{ t1: -1, t2: 2 }] });
const missing = await exec({ cmd: 'rh.volumeProfile.add' });
const clear = await exec({ cmd: 'rh.volumeProfile.clear' });
console.log(JSON.stringify({ set, add, remove, bad, missing, clear }));
""")
    assert out["set"]["ok"] is True and out["set"]["data"]["profiles"][0]["bins"] == 16
    assert out["add"]["ok"] is True and len(out["add"]["data"]["profiles"]) == 2
    assert out["remove"]["ok"] is True and len(out["remove"]["data"]["profiles"]) == 1
    assert out["bad"]["error"]["code"] == "VALIDATION"
    assert out["missing"]["error"]["code"] == "VALIDATION"
    assert out["clear"]["data"]["profiles"] == []


def test_global_lines_and_rsi_lines():
    out = run_rh("""
let lines = [];
let rsi = [{ id: 'rsi-high', value: 56.38 }, { id: 'rsi-low', value: 40.33 }];
const plugins = {
  globalLines: {
    getLines: async () => lines,
    setLines: async (next) => { lines = next; return lines; },
    addLine: async (line) => { lines = [...lines, { id: line.id || 'gl-' + lines.length, time: line.time }]; return lines; },
    removeLine: async (id) => { lines = lines.filter((l) => l.id !== id); return lines; },
    clear: async () => { lines = []; return lines; },
  },
  rsiLines: {
    getLines: async () => rsi,
    setLines: async (next) => { rsi = next; return rsi; },
    setLevels: async ({ high, low }) => { rsi = [{ id: 'rsi-high', value: high }, { id: 'rsi-low', value: low }]; return rsi; },
    reset: async () => { rsi = [{ id: 'rsi-high', value: 56.38 }, { id: 'rsi-low', value: 40.33 }]; return rsi; },
  },
};
const exec = createRhCommandExecutor({ plugins });
const glSet = await exec({ cmd: 'rh.globalLines.set', lines: [{ time: 1000 }] });
const glAdd = await exec({ cmd: 'rh.globalLines.add', time: 2000, id: 'gl-x' });
const glRemove = await exec({ cmd: 'rh.globalLines.remove', id: 'gl-x' });
const glBad = await exec({ cmd: 'rh.globalLines.add', time: -5 });
const glClear = await exec({ cmd: 'rh.globalLines.clear' });
const rsiLevels = await exec({ cmd: 'rh.rsiLines.setLevels', high: 70, low: 30 });
const rsiBad = await exec({ cmd: 'rh.rsiLines.setLevels', high: 101, low: 30 });
const rsiReset = await exec({ cmd: 'rh.rsiLines.reset' });
console.log(JSON.stringify({ glSet, glAdd, glRemove, glBad, glClear, rsiLevels, rsiBad, rsiReset }));
""")
    assert out["glSet"]["ok"] is True and len(out["glSet"]["data"]["lines"]) == 1
    assert out["glAdd"]["ok"] is True and len(out["glAdd"]["data"]["lines"]) == 2
    assert out["glRemove"]["ok"] is True and len(out["glRemove"]["data"]["lines"]) == 1
    assert out["glBad"]["error"]["code"] == "VALIDATION"
    assert out["glClear"]["data"]["lines"] == []
    assert [l["value"] for l in out["rsiLevels"]["data"]["lines"]] == [70, 30]
    assert out["rsiBad"]["error"]["code"] == "VALIDATION"
    assert [l["value"] for l in out["rsiReset"]["data"]["lines"]] == [56.38, 40.33]


def test_fib_fifty_knockout_bar_count_and_unknown():
    out = run_rh("""
let fibEnabled = true;
let ranges = [{ index: 0, t1: 10, t2: 20, lo: 1, hi: 3, mid: 2 }];
let items = [{ index: 0, key: 'k', labelDx: 4, labelDy: 5 }];
let bars = [{ index: 0, t1: 100, t2: 200, p1: 1, p2: 2, count: 5 }];
const plugins = {
  fibEnhance: {
    getState: async () => ({ enabled: fibEnabled, count: 0, items: [] }),
    setEnabled: async (v) => { fibEnabled = v; return { enabled: fibEnabled, count: 0, items: [] }; },
  },
  fiftyPercent: {
    getRanges: async () => ranges,
    addRange: async (t1, t2) => { ranges = [...ranges, { index: 1, t1, t2 }]; return ranges; },
    materializeAt: async (index) => ({ index: index ?? 0 }),
    clear: async () => { ranges = []; return ranges; },
  },
  knockoutLabel: {
    getItems: async () => items,
    resetOffsets: async () => { items = items.map((i) => ({ ...i, labelDx: 0, labelDy: 0 })); return items; },
  },
  barCount: {
    getItems: async () => bars,
    addRange: async ({ t1, t2, p1, p2 }) => { bars = [...bars, { index: 1, t1, t2, p1, p2, count: 2 }]; return bars; },
    removeAt: async (index) => { bars = bars.filter((b) => b.index !== index); return bars; },
    clear: async () => { bars = []; return bars; },
  },
};
const exec = createRhCommandExecutor({ plugins });
const fibGet = await exec({ cmd: 'rh.fib.get' });
const fibDisable = await exec({ cmd: 'rh.fib.setEnabled', enabled: false });
const fibBad = await exec({ cmd: 'rh.fib.setEnabled', enabled: 'nein' });
const fpGet = await exec({ cmd: 'rh.fiftyPercent.get' });
const fpAdd = await exec({ cmd: 'rh.fiftyPercent.add', t1: 20, t2: 10 });
const fpMat = await exec({ cmd: 'rh.fiftyPercent.materialize', index: 0 });
const fpClear = await exec({ cmd: 'rh.fiftyPercent.clear' });
const koGet = await exec({ cmd: 'rh.knockoutLabel.get' });
const koReset = await exec({ cmd: 'rh.knockoutLabel.reset' });
const bcGet = await exec({ cmd: 'rh.barCount.get' });
const bcAdd = await exec({ cmd: 'rh.barCount.add', t1: 300, t2: 400 });
const bcRemove = await exec({ cmd: 'rh.barCount.remove', index: 0 });
const bcBad = await exec({ cmd: 'rh.barCount.remove', index: -1 });
const bcClear = await exec({ cmd: 'rh.barCount.clear' });
const unknown = await exec({ cmd: 'rh.nope' });
console.log(JSON.stringify({ fibGet, fibDisable, fibBad, fpGet, fpAdd, fpMat, fpClear, koGet, koReset, bcGet, bcAdd, bcRemove, bcBad, bcClear, unknown }));
""")
    assert out["fibGet"]["data"]["enabled"] is True
    assert out["fibDisable"]["data"]["enabled"] is False
    assert out["fibBad"]["error"]["code"] == "VALIDATION"
    assert out["fpGet"]["data"]["ranges"][0]["mid"] == 2
    assert out["fpAdd"]["data"]["ranges"][1]["t1"] == 10
    assert out["fpMat"]["data"]["result"]["index"] == 0
    assert out["fpClear"]["data"]["ranges"] == []
    assert out["koGet"]["data"]["items"][0]["labelDx"] == 4
    assert out["koReset"]["data"]["items"][0]["labelDx"] == 0
    assert len(out["bcGet"]["data"]["items"]) == 1
    assert len(out["bcAdd"]["data"]["items"]) == 2
    assert len(out["bcRemove"]["data"]["items"]) == 1
    assert out["bcBad"]["error"]["code"] == "VALIDATION"
    assert out["bcClear"]["data"]["items"] == []
    assert out["unknown"]["error"]["code"] == "UNKNOWN_COMMAND"
