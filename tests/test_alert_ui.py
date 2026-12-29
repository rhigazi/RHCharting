"""Tests für A26: Alarm-Dialog, Live-Signale, Historie und Einbindung (Node-Harness)."""
from __future__ import annotations

import json
import pathlib
import subprocess

ROOT = pathlib.Path(__file__).resolve().parents[1]


def _run_node(code):
    prefix = (
        "import {\n"
        "  createAlertDialogController, createAlertTonePlayer, defaultRule,\n"
        "  defaultCondition, conditionSummary, ruleConditionSummary, renderRuleList,\n"
        "  renderHistory, renderToastHtml, normalizeCheckResult, normalizeEngineStatus,\n"
        "  toApiRule, extractErrorInfo, extractErrorInfo as _errors,\n"
        "} from './site/alert-dialog.mjs';\n"
    )
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", prefix + code],
        cwd=ROOT, capture_output=True, text=True, timeout=25,
    )
    assert proc.returncode == 0, f"node failed:\n{proc.stderr}\n{proc.stdout}"
    lines = [line for line in proc.stdout.splitlines() if line.strip()]
    assert lines
    return json.loads(lines[-1])


MK_ELEMENTS = r"""
function mk() {
  return {
    textContent: '', innerHTML: '', value: '', checked: false, hidden: false, disabled: false,
    dataset: {}, style: {},
    classList: { toggle() {}, add() {}, remove() {}, contains() { return false; } },
    addEventListener() {}, setAttribute() {}, removeAttribute() {},
    querySelector() { return null; }, querySelectorAll() { return []; },
    appendChild(n) { this.children = this.children || []; this.children.push(n); },
    children: [],
  };
}
function els() {
  return {
    dialog: mk(), status: mk(), engineStatus: mk(), engineDetail: mk(),
    editor: mk(), list: mk(), history: mk(), toasts: mk(), muteBtn: mk(), closeBtn: mk(),
  };
}
function response(status, body) {
  return { ok: status >= 200 && status < 300, status, async json() { return body; } };
}
function memStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    dump() { return Object.fromEntries(map); },
  };
}
function fakeAudio() {
  const state = { starts: 0 };
  class FakeAudioContext {
    constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; }
    createOscillator() {
      return {
        type: '', frequency: { setValueAtTime() {}, linearRampToValueAtTime() {} },
        connect() {}, start() { state.starts += 1; }, stop() {},
      };
    }
    createGain() {
      return {
        gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {},
      };
    }
    resume() { this.state = 'running'; return Promise.resolve(); }
    close() {}
  }
  return { FakeAudioContext, state };
}
"""


def test_alert_dialog_renders_list_history_and_engine_status():
    out = _run_node(MK_ELEMENTS + """
const rules = [
  { id: 'rule-1', name: 'AAPL über 200', enabled: true, symbol: 'AAPL', timeframe: '5m',
    pollSeconds: 30, logic: 'all',
    conditions: [{ id: 'c1', type: 'price', op: '>', value: 200 }],
    trigger: { cooldownSeconds: 300, rearm: 'auto' },
    channels: ['ui', 'chart', 'log'] },
  { id: 'rule-2', name: 'MSFT RSI', enabled: false, symbol: 'MSFT', timeframe: '1h',
    pollSeconds: 60, logic: 'any',
    conditions: [{ id: 'c1', type: 'rsi', period: 14, op: '>', value: 70 }],
    trigger: { cooldownSeconds: 0, rearm: 'manual' }, channels: ['chart'] },
  { id: 'rule-3', name: 'Volumen', enabled: true, symbol: 'NVDA', timeframe: '15m',
    conditions: [{ id: 'c1', type: 'volume_breakout', bars: 20, multiplier: 2 }],
    trigger: { cooldownSeconds: 60, rearm: 'auto' }, channels: ['ui'] },
];
const status = {
  ok: true,
  worker: { running: true, enabled: true, lastTickAt: '2026-12-29T15:00:00Z', loopError: null },
  rules: [
    { id: 'rule-1', status: 'triggered', lastCheckedAt: '2026-12-29T15:00:00Z', armed: false },
    { id: 'rule-2', status: 'disabled', lastCheckedAt: '2026-12-29T14:00:00Z' },
    { id: 'rule-3', status: 'error', lastCheckedAt: '2026-12-29T13:00:00Z',
      lastError: 'Alpaca API-Keys fehlen', lastErrorCode: 'MISSING_KEYS' },
  ],
};
const events = { ok: true, lastId: 2, events: [
  { id: 1, at: '2026-12-29T15:00:00Z', ruleId: 'rule-1', ruleName: 'AAPL über 200',
    symbol: 'AAPL', price: 201.25, direction: 'above', condition: 'price > 200',
    channels: { ui: 'ok', chart: 'ok', log: 'ok', telegram: 'skipped' } },
  { id: 2, at: '2026-12-29T16:00:00Z', ruleId: 'rule-2', ruleName: 'MSFT RSI',
    symbol: 'MSFT', price: 410.5, direction: 'below', channels: { ui: 'ok' } },
] };
async function fetchImpl(url) {
  if (url === '/api/alerts') return response(200, { ok: true, rules });
  if (url === '/api/alerts/status') return response(200, status);
  if (url === '/api/alerts/events') return response(200, events);
  return response(404, { ok: false, error: { code: 'NOT_FOUND', message: 'unbekannt' } });
}
const e = els();
const ctrl = createAlertDialogController({
  fetchImpl, elements: e, initialSymbols: ['AAPL', 'MSFT', 'NVDA', 'TSLA'],
  getActiveSymbol: () => 'AAPL', storage: memStorage(),
});
await ctrl.refresh();
await ctrl.refreshStatus();
await ctrl.loadHistory();
const listHtml = e.list.innerHTML;
const historyHtml = e.history.innerHTML;
const engineHtml = e.engineDetail.innerHTML;
const enginePill = e.engineStatus.textContent;
const editorHtml = e.editor.innerHTML;
console.log(JSON.stringify({
  listHtml, historyHtml, engineHtml, enginePill, editorHtml,
  status: ctrl.getStatus(),
  rules: ctrl.getRules().length,
  events: ctrl.getEvents().length,
}));
""")
    list_html = out["listHtml"]
    for text in [
        "AAPL über 200", "AAPL", "5m", "Kurs über 200",
        "aktiv", "pausiert", "Fehler", "ausgelöst",
        "Letzte Prüfung:", "Alpaca API-Keys fehlen",
        "Bearbeiten", "Deaktivieren", "Aktivieren", "Re-Armen", "Löschen",
        "UND", "ODER", "Volumen 20 Bars",
    ]:
        assert text in list_html, f"fehlt in Liste: {text}\n{list_html}"
    assert "2026-12-29 15:00:00 UTC" in list_html
    assert "AAPL über 200" in out["historyHtml"]
    assert "201.25" in out["historyHtml"]
    assert "ui: ok" in out["historyHtml"] and "telegram: skipped" in out["historyHtml"]
    assert "Quittieren" in out["historyHtml"]
    assert "Engine: <strong>läuft</strong>" in out["engineHtml"]
    assert "2026-12-29 15:00:00 UTC" in out["engineHtml"]
    assert "Alpaca-Schlüssel fehlen" in out["engineHtml"]
    assert "Alpaca-Keys fehlen" in out["enginePill"]
    assert 'name="symbol"' in out["editorHtml"]
    assert 'list="alert-symbols"' in out["editorHtml"]
    assert "TSLA" in out["editorHtml"]
    assert 'data-channel="ui"' in out["editorHtml"]
    assert 'data-channel="telegram"' in out["editorHtml"]
    assert 'data-act="check-rule"' in out["editorHtml"]
    assert out["rules"] == 3 and out["events"] == 2


def test_rule_create_edit_toggle_arm_delete_and_confirm():
    out = _run_node(MK_ELEMENTS + """
let rules = [{
  id: 'rule-1', name: 'AAPL über 200', enabled: true, symbol: 'AAPL', timeframe: '5m',
  pollSeconds: 30, logic: 'all', conditions: [{ id: 'c1', type: 'price', op: '>', value: 200 }],
  trigger: { cooldownSeconds: 300, rearm: 'auto' }, channels: ['ui', 'chart', 'log'],
}];
const calls = [];
let confirmAnswer = true;
async function fetchImpl(url, opts = {}) {
  const method = opts.method || 'GET';
  const body = opts.body ? JSON.parse(opts.body) : null;
  calls.push({ url, method, body });
  if (url === '/api/alerts' && method === 'GET') return response(200, { ok: true, rules });
  if (url === '/api/alerts' && method === 'POST') {
    const rule = { ...body, id: 'rule-2' };
    rules.push(rule);
    return response(200, { ok: true, rule });
  }
  if (url === '/api/alerts/rule-1' && method === 'PUT') {
    const merged = { ...rules.find((r) => r.id === 'rule-1'), ...body };
    rules = rules.map((r) => (r.id === 'rule-1' ? merged : r));
    return response(200, { ok: true, rule: merged });
  }
  if (url === '/api/alerts/rule-1/arm' && method === 'POST') {
    return response(200, { ok: true, rule: { ...rules.find((r) => r.id === 'rule-1'), armed: true },
      state: { armed: true, wasTrue: false } });
  }
  if (url === '/api/alerts/rule-1' && method === 'DELETE') {
    rules = rules.filter((r) => r.id !== 'rule-1');
    return response(200, { ok: true, deleted: 'rule-1' });
  }
  return response(404, { ok: false, error: { code: 'NOT_FOUND', message: 'unbekannt' } });
}
const e = els();
let overlayRules = [];
let overlayRemoved = [];
const ctrl = createAlertDialogController({
  fetchImpl, elements: e, storage: memStorage(),
  confirmImpl: () => confirmAnswer, getActiveSymbol: () => 'AAPL',
  onRulesChange: (list) => { overlayRules = list; },
  onRuleRemoved: (id) => { overlayRemoved.push(id); },
});
await ctrl.refresh();
const draft = defaultRule('AAPL');
draft.name = 'TSLA unter 180';
draft.symbol = 'TSLA';
draft.timeframe = '1h';
draft.priority = 'ignored';
draft.conditions = [{ type: 'price', op: 'below', value: 180 }, defaultCondition('sma_cross')];
draft.trigger = { cooldownSeconds: 120, rearm: 'manual' };
draft.channels = { ui: true, chart: false, log: true, telegram: true };
const created = await ctrl.saveRule(draft);
const listAfterCreate = e.list.innerHTML;
const edit = ctrl.editRule('rule-1');
edit.name = 'AAPL über 210';
const savedEdit = await ctrl.saveRule(edit);
const toggled = await ctrl.toggleRule('rule-1');
const listAfterToggle = e.list.innerHTML;
const armed = await ctrl.armRule('rule-1');
confirmAnswer = false;
const cancelledDelete = await ctrl.deleteRule('rule-1');
const listAfterCancel = e.list.innerHTML;
confirmAnswer = true;
const deleted = await ctrl.deleteRule('rule-1');
const listAfterDelete = e.list.innerHTML;
console.log(JSON.stringify({
  calls, created, savedEdit, toggled, armed, cancelledDelete, deleted,
  listAfterCreate, listAfterToggle, listAfterCancel, listAfterDelete,
  finalRules: ctrl.getRules(),
  overlayRules, overlayRemoved,
}));
""")
    calls = out["calls"]
    post = next(c for c in calls if c["url"] == "/api/alerts" and c["method"] == "POST")
    assert post["body"]["name"] == "TSLA unter 180"
    assert post["body"]["symbol"] == "TSLA"
    assert post["body"]["timeframe"] == "1h"
    assert post["body"]["logic"] == "all"
    assert post["body"]["conditions"][0] == {"type": "price", "op": "below", "value": 180}
    assert post["body"]["conditions"][1]["type"] == "sma_cross"
    assert post["body"]["trigger"] == {"cooldownSeconds": 120, "rearm": "manual"}
    assert post["body"]["channels"] == ["ui", "log", "telegram"]
    assert "id" not in post["body"]
    assert "priority" not in post["body"]
    assert "TSLA unter 180" in out["listAfterCreate"]
    put = [c for c in calls if c["url"] == "/api/alerts/rule-1" and c["method"] == "PUT"]
    assert len(put) == 2
    assert put[0]["body"]["name"] == "AAPL über 210"
    assert put[1]["body"]["enabled"] is False
    assert "pausiert" in out["listAfterToggle"] and "Aktivieren" in out["listAfterToggle"]
    arm_call = next(c for c in calls if c["url"] == "/api/alerts/rule-1/arm")
    assert arm_call["method"] == "POST"
    assert out["cancelledDelete"]["cancelled"] is True
    assert out["cancelledDelete"]["ok"] is False
    delete_calls = [c for c in calls if c["url"] == "/api/alerts/rule-1" and c["method"] == "DELETE"]
    assert len(delete_calls) == 1
    assert out["deleted"]["ok"] is True
    assert "AAPL über 210" in out["listAfterCancel"]
    assert "AAPL über 210" not in out["listAfterDelete"]
    assert all(r["id"] != "rule-1" for r in out["finalRules"])
    assert out["overlayRemoved"] == ["rule-1"]
    assert all(r["id"] != "rule-1" for r in out["overlayRules"])


def test_validation_errors_are_field_specific_german():
    out = _run_node(MK_ELEMENTS + """
const calls = [];
let mode = 'path';
async function fetchImpl(url, opts = {}) {
  calls.push({ url, method: opts.method, body: opts.body ? JSON.parse(opts.body) : null });
  if (url === '/api/alerts' && opts.method === 'POST') {
    if (mode === 'path') {
      return response(400, { ok: false, error: {
        code: 'VALIDATION', message: 'name fehlt oder ist leer', path: '$.name' } });
    }
    return response(400, { ok: false, error: {
      code: 'VALIDATION', message: 'Validierung fehlgeschlagen', path: '$' },
      errors: [
        { field: 'symbol', message: 'Symbol muss ein US-Ticker sein' },
        { path: '$.conditions[0].value', message: 'value muss größer als 0 sein' },
      ],
    });
  }
  return response(200, { ok: true, rules: [] });
}
const e = els();
const ctrl = createAlertDialogController({ fetchImpl, elements: e, storage: memStorage() });
await ctrl.refresh();
const bad = defaultRule('AAPL');
bad.name = '';
const res1 = await ctrl.saveRule(bad);
const errors1 = ctrl.getFieldErrors();
const html1 = e.editor.innerHTML;
mode = 'list';
const bad2 = defaultRule('AAPL');
bad2.symbol = '';
bad2.conditions = [{ type: 'price', op: 'above', value: -1 }];
const res2 = await ctrl.saveRule(bad2);
const errors2 = ctrl.getFieldErrors();
const html2 = e.editor.innerHTML;
console.log(JSON.stringify({ res1, errors1, html1, res2, errors2, html2 }));
""")
    assert out["res1"]["ok"] is False
    assert out["errors1"] == {"name": "name fehlt oder ist leer"}
    assert 'data-error-for="name"' in out["html1"]
    assert "name fehlt oder ist leer" in out["html1"]
    assert out["errors2"]["symbol"] == "Symbol muss ein US-Ticker sein"
    assert out["errors2"]["conditions[0].value"] == "value muss größer als 0 sein"
    assert 'data-error-for="symbol"' in out["html2"]
    assert 'data-error-for="conditions[0].value"' in out["html2"] or "value muss größer als 0 sein" in out["html2"]


def test_read_only_disables_and_rejects_writes():
    out = _run_node(MK_ELEMENTS + """
const rules = [{
  id: 'rule-1', name: 'AAPL über 200', enabled: true, symbol: 'AAPL', timeframe: '5m',
  pollSeconds: 30, logic: 'all', conditions: [{ id: 'c1', type: 'price', op: '>', value: 200 }],
  trigger: { cooldownSeconds: 0, rearm: 'auto' }, channels: ['ui', 'chart', 'log'],
}];
const calls = [];
async function fetchImpl(url, opts = {}) {
  calls.push({ url, method: opts.method || 'GET' });
  if (url === '/api/alerts' && (!opts.method || opts.method === 'GET')) return response(200, { ok: true, rules });
  return response(403, { ok: false, error: { code: 'READ_ONLY', message: 'Read-only' } });
}
const e = els();
const ctrl = createAlertDialogController({
  fetchImpl, elements: e, isReadOnly: () => true,
  storage: memStorage(), confirmImpl: () => true,
});
await ctrl.refresh();
const listHtml = e.list.innerHTML;
const editorHtml = e.editor.innerHTML;
const save = await ctrl.saveRule(defaultRule('AAPL'));
const toggle = await ctrl.toggleRule('rule-1');
const arm = await ctrl.armRule('rule-1');
const del = await ctrl.deleteRule('rule-1');
const writeCalls = calls.filter((c) => ['POST', 'PUT', 'DELETE'].includes(c.method));
console.log(JSON.stringify({ listHtml, editorHtml, save, toggle, arm, del, writeCalls,
  statusText: e.status.textContent }));
""")
    assert "Read-only-Modus" in out["editorHtml"]
    assert "disabled" in out["editorHtml"]
    assert "Read-only-Modus: Schreibaktionen sind deaktiviert" in out["listHtml"]
    assert out["save"]["ok"] is False and out["toggle"]["ok"] is False
    assert out["arm"]["ok"] is False and out["del"]["ok"] is False
    assert out["writeCalls"] == []
    assert "Read-only" in out["statusText"]


def test_check_rule_shows_conditions_result_and_missing_keys():
    out = _run_node(MK_ELEMENTS + """
let checkResponse = response(200, { ok: true, ruleId: 'rule-1', ruleName: 'AAPL über 200',
  evaluated: true, status: 'ok', matched: true, wouldTrigger: true, price: 201.25,
  details: [{ id: 'c1', type: 'price', matched: true, op: '>', threshold: 200, value: 201.25 }] });
const calls = [];
async function fetchImpl(url, opts = {}) {
  const body = opts.body ? JSON.parse(opts.body) : null;
  calls.push({ url, method: opts.method, body });
  if (url === '/api/alerts/check') return checkResponse;
  return response(404, { ok: false, error: { code: 'NOT_FOUND', message: 'unbekannt' } });
}
const e = els();
const ctrl = createAlertDialogController({ fetchImpl, elements: e, storage: memStorage() });
const rule = defaultRule('AAPL');
rule.name = 'AAPL über 200';
const res = await ctrl.checkRule(rule);
const html1 = e.editor.innerHTML;
const result1 = ctrl.getCheckResult();
checkResponse = response(200, { ok: true, evaluated: false, status: 'missing_keys',
  matched: false, wouldTrigger: false, error: { code: 'MISSING_KEYS',
    message: 'Alpaca API-Keys fehlen: ALPACA_API_KEY_ID / ALPACA_API_SECRET_KEY nicht gesetzt' },
  details: [] });
const res2 = await ctrl.checkRule(rule);
const html2 = e.editor.innerHTML;
const result2 = ctrl.getCheckResult();
// Fallback auf /api/alerts/validate, wenn /check 404 liefert
let fallbackCalled = false;
async function fallbackFetch(url, opts = {}) {
  calls.push({ url, method: opts.method, body: opts.body ? JSON.parse(opts.body) : null });
  if (url === '/api/alerts/check') return response(404, { ok: false, error: { message: 'nope' } });
  if (url === '/api/alerts/validate') {
    fallbackCalled = true;
    return response(200, { ok: true, evaluated: true, matched: false, wouldTrigger: false,
      price: 150, details: [{ id: 'c1', type: 'price', matched: false, op: '>', threshold: 200, value: 150 }] });
  }
  return response(404, { ok: false });
}
const e2 = els();
const ctrl2 = createAlertDialogController({ fetchImpl: fallbackFetch, elements: e2, storage: memStorage() });
const res3 = await ctrl2.checkRule(rule);
console.log(JSON.stringify({ res, html1, result1, res2, html2, result2,
  res3, fallbackCalled, firstCall: calls[0], calls }));
""")
    assert out["res"]["ok"] is True
    assert out["firstCall"]["url"] == "/api/alerts/check"
    assert out["firstCall"]["method"] == "POST"
    assert out["firstCall"]["body"]["rule"]["name"] == "AAPL über 200"
    assert out["result1"]["wouldTrigger"] is True
    assert out["result1"]["conditions"][0]["met"] is True
    assert out["result1"]["conditions"][0]["currentValue"] == 201.25
    assert "würde aktuell auslösen" in out["html1"]
    assert "erfüllt" in out["html1"]
    assert "201.25" in out["html1"]
    assert out["res2"]["ok"] is False
    assert "Alpaca API-Keys fehlen" in out["result2"]["error"]
    assert "Regel nicht prüfbar" in out["html2"]
    assert out["res3"]["ok"] is True
    assert out["fallbackCalled"] is True
    assert out["res3"]["result"]["wouldTrigger"] is False


def test_event_polling_deduplicates_toasts_sound_mute_history_and_cursor():
    out = _run_node(MK_ELEMENTS + """
const rules = [{
  id: 'rule-1', name: 'AAPL über 200', enabled: true, symbol: 'AAPL', timeframe: '5m',
  pollSeconds: 30, logic: 'all', conditions: [{ id: 'c1', type: 'price', op: '>', value: 200 }],
  trigger: { cooldownSeconds: 0, rearm: 'auto' }, channels: ['ui', 'chart', 'log'],
}];
const event1 = { id: 1, at: '2026-12-29T15:00:00Z', ts: 1798556400.0, ruleId: 'rule-1',
  ruleName: 'AAPL über 200', symbol: 'AAPL', price: 201.25, direction: 'above',
  condition: 'price > 200', channels: { ui: 'ok', chart: 'ok', log: 'ok', telegram: 'skipped' } };
const event2 = { id: 2, at: '2026-12-29T15:05:00Z', ruleId: 'rule-1',
  ruleName: 'AAPL über 200', symbol: 'AAPL', price: 202.5, direction: 'above',
  condition: 'price > 200', channels: { ui: 'ok', chart: 'ok', log: 'ok' } };
const event3 = { id: 3, at: '2026-12-29T15:10:00Z', ruleId: 'rule-1',
  ruleName: 'AAPL über 200', symbol: 'AAPL', price: 203.75, direction: 'above',
  condition: 'price > 200', channels: { ui: 'ok', chart: 'ok' } };
const pages = [
  { ok: true, events: [event1, event2], lastId: 2, nextAfter: 2, hasMore: false },
  { ok: true, events: [event2, event3], lastId: 3, nextAfter: 3, hasMore: false },
];
let pageIndex = 0;
const calls = [];
async function fetchImpl(url, opts = {}) {
  calls.push({ url, method: opts.method || 'GET' });
  if (url === '/api/alerts') return response(200, { ok: true, rules });
  if (url.startsWith('/api/alerts/events?after=') || url === '/api/alerts/events') {
    return response(200, pages[Math.min(pageIndex++, pages.length - 1)]);
  }
  return response(404, { ok: false });
}
const storage = memStorage();
const audio = fakeAudio();
const e = els();
const ctrl = createAlertDialogController({
  fetchImpl, elements: e, storage,
  AudioContextCtor: audio.FakeAudioContext,
  toastAutoDismissMs: 0,
});
await ctrl.refresh();
const processed1 = await ctrl.pollEvents();
const after1 = { cursor: storage.getItem('lumen.alerts.lastEventId.v1'),
  toasts: ctrl.getToasts().length, sound: audio.state.starts, history: e.history.innerHTML };
const processed2 = await ctrl.pollEvents();
const after2 = { cursor: storage.getItem('lumen.alerts.lastEventId.v1'),
  toasts: ctrl.getToasts().length, sound: audio.state.starts,
  processedIds: processed2.map((x) => x.id), history: e.history.innerHTML };
const acked = ctrl.ackEvent('1');
const historyAcked = e.history.innerHTML;
ctrl.setMuted(true);
const mutedPersisted = storage.getItem('lumen.alerts.muted.v1');
pages.push({ ok: true, events: [event3, { ...event3, id: 4, price: 204 }], lastId: 4 });
const processed3 = await ctrl.pollEvents();
const afterMute = { processed: processed3.map((x) => x.id), sound: audio.state.starts };
ctrl.setMuted(false);
// Neuer Controller mit gleichem Storage: bereits gesehene letzte ID löst keinen Doppel-Toast aus.
pages.push({ ok: true, events: [event3], lastId: 3 });
const e2 = els();
const ctrl2 = createAlertDialogController({
  fetchImpl: async (url, opts = {}) => {
    calls.push({ url, method: opts.method || 'GET' });
    if (url === '/api/alerts') return response(200, { ok: true, rules });
    return response(200, { ok: true, events: [event3], lastId: 3 });
  },
  elements: e2, storage, AudioContextCtor: audio.FakeAudioContext, toastAutoDismissMs: 0,
});
await ctrl2.refresh();
const duplicate = await ctrl2.pollEvents();
const stub = renderToastHtml(event1);
console.log(JSON.stringify({
  processed1: processed1.map((x) => x.id), after1, processed2_ids: after2.processedIds,
  after2, acked, historyAcked, mutedPersisted, afterMute, duplicate,
  toasts2: ctrl2.getToasts().length, calls,
  stubHas: stub.includes('AAPL') && stub.includes('201.25') && stub.includes('↑'),
  eventTimes: ctrl.getEvents().map((x) => x.time),
}));
""")
    assert out["processed1"] == ["1", "2"]
    assert out["after1"]["cursor"] == "2"
    assert out["after1"]["toasts"] == 2
    assert out["after1"]["sound"] == 2
    assert "201.25" in out["after1"]["history"]
    assert out["processed2_ids"] == ["3"]
    assert out["after2"]["cursor"] == "3"
    assert out["after2"]["toasts"] == 3
    assert out["after2"]["sound"] == 3
    assert out["acked"] is True
    assert "quittiert" in out["historyAcked"]
    assert out["mutedPersisted"] == "1"
    assert out["afterMute"]["processed"] == ["4"]
    assert out["afterMute"]["sound"] == 3  # stumm: kein weiterer Ton
    assert out["duplicate"] == []
    assert out["toasts2"] == 0
    assert out["stubHas"] is True
    assert out["eventTimes"][0] == 1798556400000
    assert any("?after=0" in c["url"] for c in out["calls"])
    assert any("?after=2" in c["url"] for c in out["calls"])


def test_toast_auto_dismiss_and_tone_player_handles_blocked_audio():
    out = _run_node(MK_ELEMENTS + """
const e = {
  dialog: null, status: null, engineStatus: null, engineDetail: null, editor: null,
  list: null, history: null, muteBtn: null, closeBtn: null,
  toasts: { children: [], appendChild(n) { this.children.push(n); } },
};
const event = { id: 9, at: '2026-12-29T15:00:00Z', ruleId: 'r', ruleName: 'R', symbol: 'AAPL',
  price: 10, direction: 'down', channels: { ui: 'ok' } };
let starts = 0;
class BlockedAudio {
  constructor() { this.state = 'suspended'; this.currentTime = 0; this.destination = {}; }
  createOscillator() { return { frequency: {}, connect() {}, start() { starts += 1; }, stop() {} }; }
  createGain() { return { gain: {}, connect() {} }; }
  resume() { return Promise.reject(new Error('NotAllowedError')); }
}
let blocked = 0;
const tone = createAlertTonePlayer({ AudioContextCtor: BlockedAudio, onBlocked: () => { blocked += 1; } });
const toneResult = tone.play('down');
const ctrl = createAlertDialogController({
  fetchImpl: async () => ({ ok: true, status: 200, async json() { return { ok: true, events: [event], lastId: 9 }; } }),
  elements: e, storage: memStorage(), AudioContextCtor: BlockedAudio, toastAutoDismissMs: 25,
});
const processed = await ctrl.pollEvents();
const during = ctrl.getToasts().length;
await new Promise((r) => setTimeout(r, 60));
const after = ctrl.getToasts().length;
console.log(JSON.stringify({ starts, blocked, toneResult, processed: processed.length, during, after }));
""")
    assert out["starts"] == 0
    assert out["blocked"] >= 1
    assert out["toneResult"] in (True, False)
    assert out["processed"] == 1
    assert out["during"] == 1
    assert out["after"] == 0


def test_index_contains_alarm_dialog_and_overlay_integration():
    html = (ROOT / "site" / "index.html").read_text(encoding="utf-8")
    for marker in [
        'id="alerts-btn"', "🔔 Alarme", 'id="alert-dialog"',
        'id="alert-engine-status"', 'id="alert-engine-detail"', 'id="alert-status"',
        'id="alert-editor"', 'id="alert-list"', 'id="alert-history"',
        'id="alert-mute"', 'id="alert-close"', 'id="alert-toasts"',
        "createAlertDialogController", "./alert-dialog.mjs",
        "./alert-overlay.mjs", "installAlertOverlay", "rhAlertOverlay",
        "rhAlertDialog", "onRulesChange", "onEventsChange",
    ]:
        assert marker in html, f"fehlt in index.html: {marker}"
    js = (ROOT / "site" / "alert-dialog.mjs").read_text(encoding="utf-8")
    assert "/api/alerts" in js
    assert "/events?after=" in js or "?after=" in js
    assert "/api/alerts/status" in js
    assert "/api/alerts/check" in js
    assert "AudioContext" in js
    assert "setMuted" in js


def test_editor_renders_type_specific_condition_fields():
    out = _run_node(MK_ELEMENTS + """
const rules = [{
  id: 'rule-1', name: 'Alle Bedingungen', enabled: true, symbol: 'AAPL', timeframe: '5m',
  pollSeconds: 30, logic: 'all', conditions: [
    { id: 'c1', type: 'price', op: 'above', value: 200 },
    { id: 'c2', type: 'pct_change', bars: 5, op: '>=', value: 2 },
    { id: 'c3', type: 'rsi', period: 14, op: 'below', value: 30 },
    { id: 'c4', type: 'sma_cross', fast: 20, slow: 50, direction: 'bearish' },
    { id: 'c5', type: 'volume_breakout', bars: 20, multiplier: 1.5 },
  ],
  trigger: { cooldownSeconds: 300, rearm: 'auto' }, channels: ['ui', 'chart'],
}];
async function fetchImpl(url) {
  if (url === '/api/alerts') return response(200, { ok: true, rules });
  return response(404, { ok: false });
}
const e = els();
const ctrl = createAlertDialogController({ fetchImpl, elements: e, storage: memStorage() });
await ctrl.refresh();
ctrl.editRule('rule-1');
const html = e.editor.innerHTML;
const countBars = (html.match(/data-cond-field="bars"/g) || []).length;
console.log(JSON.stringify({
  html,
  hasPeriod: html.includes('data-cond-field="period"'),
  hasFastSlow: html.includes('data-cond-field="fast"') && html.includes('data-cond-field="slow"'),
  hasDirection: html.includes('data-cond-field="direction"'),
  hasMultiplier: html.includes('data-cond-field="multiplier"'),
  countBars,
  hasOptions: html.includes('value="price"') && html.includes('value="pct_change"')
    && html.includes('value="rsi"') && html.includes('value="sma_cross"')
    && html.includes('value="volume_breakout"'),
  upcoming: html.includes('value="1w"') && html.includes('value="15m"'),
  rearm: html.includes('value="auto"') && html.includes('value="manual"'),
  channels: html.includes('data-channel="telegram"'),
}));
""")
    assert out["hasPeriod"] is True
    assert out["hasFastSlow"] is True
    assert out["hasDirection"] is True
    assert out["hasMultiplier"] is True
    assert out["countBars"] == 2
    assert out["hasOptions"] is True
    assert out["upcoming"] is True
    assert out["rearm"] is True
    assert out["channels"] is True


def test_helpers_summaries_and_to_api_rule():
    out = _run_node("""
const rule = defaultRule('aapl');
rule.conditions = [
  { type: 'price', op: 'above', value: 200 },
  { type: 'pct_change', bars: 5, op: '>=', value: 2 },
  { type: 'rsi', period: 14, op: 'below', value: 30 },
  { type: 'sma_cross', fast: 20, slow: 50, direction: 'bearish' },
  { type: 'volume_breakout', bars: 20, multiplier: 1.5 },
];
rule.logic = 'any';
const summary = ruleConditionSummary(rule);
const api = toApiRule(rule);
const err = extractErrorInfo({ ok: false, error: { code: 'VALIDATION', message: 'slow muss größer als fast sein', path: '$.conditions[1].slow' } }, 400);
const engine = normalizeEngineStatus({ ok: true,
  worker: { running: false, enabled: true, loopError: 'Boom' },
  rules: [{ id: 'r1', status: 'triggered', armed: false, lastCheckedAt: '2026-12-29T15:00:00Z',
    nextCheckAt: '2026-12-29T15:01:00Z' }] });
const list = renderRuleList([{ ...rule, id: 'r1', name: 'Test' }], { readOnly: false,
  ruleInfo: { r1: { status: 'triggered', triggered: true, lastCheck: 1798556400000, lastError: '' } } });
console.log(JSON.stringify({
  summary, api, err, engine: { ...engine, ruleInfo: Object.fromEntries(Object.entries(engine.ruleInfo)) },
  listContainsOutOf:
    list.includes('Test') && list.includes('ausgelöst') && list.includes('2026-12-29 15:00:00 UTC'),
  cond: conditionSummary({ type: 'price', op: 'below', value: 180 }),
  historyEmpty: renderHistory([]),
}));
""")
    assert "Kurs über 200" in out["summary"]
    assert "ODER" in out["summary"]
    assert "Änderung 5 Bars ≥ 2 %" in out["summary"]
    assert "RSI 14 unter 30" in out["summary"]
    assert "SMA 20/50 Kreuz bärisch" in out["summary"]
    assert "Volumen 20 Bars" in out["summary"]
    assert out["api"]["channels"] == ["ui", "chart", "log"]
    assert out["api"]["logic"] == "any"
    assert "id" not in out["api"]
    assert out["err"]["message"] == "slow muss größer als fast sein"
    assert out["err"]["fields"]["conditions[1].slow"] == "slow muss größer als fast sein"
    assert out["engine"]["running"] is False
    assert out["engine"]["error"] == "Boom"
    assert out["engine"]["ruleInfo"]["r1"]["triggered"] is True
    assert out["engine"]["ruleInfo"]["r1"]["lastCheck"] == 1798556400000
    assert out["engine"]["nextCheck"] == 1798556460000
    assert out["listContainsOutOf"] is True
    assert out["cond"] == "Kurs unter 180"
    assert "Noch keine Signale" in out["historyEmpty"]
