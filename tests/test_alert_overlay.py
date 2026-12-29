"""Tests für A26: Alarm-Overlay (Schwellenlinien, Signal-Marker, Cleanup) per Node-Harness."""
from __future__ import annotations

import json
import pathlib
import subprocess

ROOT = pathlib.Path(__file__).resolve().parents[1]


def _run_node(code):
    prefix = (
        "import {\n"
        "  normalizeAlertRule, normalizeAlertEvent, normalizeAlertEvents,\n"
        "  collectAlertThresholds, collectAlertMarkers, buildAlertOverlayModel,\n"
        "  drawAlertThresholds, drawAlertMarkers, installAlertOverlay,\n"
        "} from './site/alert-overlay.mjs';\n"
        "function mkCtx(ops) { return {\n"
        "  save() {}, restore() {}, beginPath() {}, rect() {}, clip() {},\n"
        "  setLineDash() {}, closePath() {}, fill() {}, stroke() {},\n"
        "  moveTo(x, y) { ops.push(['move', x, y]); },\n"
        "  lineTo(x, y) { ops.push(['line', x, y]); },\n"
        "  roundRect() {}, fillText(t, x, y) { ops.push(['text', t, x, y]); },\n"
        "  measureText(t) { return { width: String(t).length * 5 }; },\n"
        "}; }\n"
    )
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", prefix + code],
        cwd=ROOT, capture_output=True, text=True, timeout=20,
    )
    assert proc.returncode == 0, f"node failed:\n{proc.stderr}\n{proc.stdout}"
    lines = [line for line in proc.stdout.splitlines() if line.strip()]
    assert lines
    return json.loads(lines[-1])


def _mk_ctx(ops):
    return {
        "save() {}", "restore() {}", "beginPath() {}", "rect() {}", "clip() {}",
        "setLineDash() {}", "closePath() {}", "fill() {}", "stroke() {}",
        "moveTo(x, y) { ops.push(['move', x, y]); }",
        "lineTo(x, y) { ops.push(['line', x, y]); }",
        "roundRect() {}", "fillText(t, x, y) { ops.push(['text', t, x, y]); }",
        "measureText(t) { return { width: String(t).length * 5 }; }",
    }


def test_thresholds_and_markers_filter_by_symbol_and_rules():
    out = _run_node("""
const rules = [
  { id: 'rule-aapl-1', name: 'AAPL über 200', enabled: true, symbol: 'AAPL', timeframe: '5m',
    logic: 'all', conditions: [{ id: 'c1', type: 'price', op: '>', value: 200 }],
    trigger: { cooldownSeconds: 300, rearm: 'auto' }, channels: ['ui', 'chart', 'log'] },
  { id: 'rule-aapl-2', name: 'AAPL unter 180', enabled: true, symbol: 'aapl', timeframe: '5m',
    logic: 'all', conditions: [{ id: 'c1', type: 'price', op: 'below', value: 180 }],
    trigger: { cooldownSeconds: 0, rearm: 'manual' }, channels: ['chart'] },
  { id: 'rule-aapl-off', name: 'AAPL pausiert', enabled: false, symbol: 'AAPL',
    conditions: [{ id: 'c1', type: 'price', op: 'above', value: 150 }] },
  { id: 'rule-tsla', name: 'TSLA über 300', enabled: true, symbol: 'TSLA',
    conditions: [{ id: 'c1', type: 'price', op: '>', value: 300 }] },
  { id: 'rule-ind', name: 'AAPL RSI', enabled: true, symbol: 'AAPL',
    conditions: [{ id: 'c1', type: 'rsi', period: 14, op: '>', value: 70 }] },
];
const aapl = collectAlertThresholds(rules, 'AAPL');
const tsla = collectAlertThresholds(rules, 'TSLA');
const model = buildAlertOverlayModel(rules, [
  { id: 1, at: '2026-12-29T15:00:00Z', ruleId: 'rule-aapl-1', ruleName: 'AAPL über 200',
    symbol: 'AAPL', price: 201.5, direction: 'above', channels: { ui: 'ok' } },
  { id: 2, ts: 1798556400.0, ruleId: 'rule-aapl-2', ruleName: 'AAPL unter 180',
    symbol: 'AAPL', price: 179.5, direction: 'below', channels: { ui: 'ok' } },
  { id: 3, at: '2026-12-29T16:00:00Z', ruleId: 'rule-aapl-off', ruleName: 'AAPL pausiert',
    symbol: 'AAPL', price: 160 },
  { id: 4, at: '2026-12-29T17:00:00Z', ruleId: 'rule-tsla', ruleName: 'TSLA über 300',
    symbol: 'TSLA', price: 301 },
], 'AAPL');
const ev1 = normalizeAlertEvent({ id: 1, at: '2026-12-29T15:00:00Z', ruleId: 'r1',
  symbol: 'AAPL', price: 201.5, direction: 'above' });
const evTs = normalizeAlertEvent({ id: 2, ts: 1798556400.0, ruleId: 'r1',
  symbol: 'AAPL', price: 179.5, direction: 'below' });
console.log(JSON.stringify({
  aapl: aapl.map((t) => ({ name: t.ruleName, price: t.price, op: t.op, label: t.label, color: t.color })),
  tslaCount: tsla.length,
  thresholdColorsDiffer: aapl.length === 2 && aapl[0].color !== aapl[1].color,
  markers: model.markers.map((m) => ({ id: m.id, ruleId: m.ruleId, direction: m.direction, time: m.time })),
  isoTime: ev1.time,
  tsTime: evTs.time,
  normalizedRule: normalizeAlertRule(rules[0]).channels,
}));
""")
    assert len(out["aapl"]) == 2
    assert [t["price"] for t in out["aapl"]] == [200, 180]
    assert [t["op"] for t in out["aapl"]] == ["above", "below"]
    assert out["thresholdColorsDiffer"] is True
    assert out["tslaCount"] == 1
    assert [m["id"] for m in out["markers"]] == ["1", "2"]
    assert out["markers"][0]["direction"] == "up"
    assert out["markers"][1]["direction"] == "down"
    assert out["isoTime"] == 1798556400000
    assert out["tsTime"] == 1798556400000
    assert out["normalizedRule"] == {"ui": True, "chart": True, "log": True, "telegram": False}


def test_draw_lines_markers_and_edge_hint():
    out = _run_node(f"""
const thresholds = [
  {{ ruleId: 'r1', ruleName: 'AAPL über 200', price: 200, op: 'above', color: '#38bdf8', label: 'AAPL über 200 · 200' }},
  {{ ruleId: 'r2', ruleName: 'AAPL unter 180', price: 180, op: 'below', color: '#f59e0b', label: 'AAPL unter 180 · 180' }},
];
const ops = [];
const ctx = mkCtx(ops);
const view = {{ top: 0, bottom: 300, width: 400, timeStart: 1000, timeEnd: 5000,
  project: ([t, p]) => ({{ x: t === 1000 ? 50 : (t === 9000 ? -50 : 200), y: p > 190 ? 80 : 190 }}) }};
const linesDrawn = drawAlertThresholds(ctx, view, thresholds);
const markers = [
  {{ id: 'm1', ruleName: 'AAPL über 200', time: 1300, price: 201, direction: 'up', color: '#4ade80' }},
  {{ id: 'm2', ruleName: 'Alt-Signal', time: 9000, price: 205, direction: 'down', color: '#fb7185' }},
];
const markersDrawn = drawAlertMarkers(ctx, view, markers);
const texts = ops.filter((x) => x[0] === 'text').map((x) => x[1]);
console.log(JSON.stringify({{ linesDrawn, markersDrawn, texts }}));
""")
    assert out["linesDrawn"] == 2
    assert out["markersDrawn"] == 2
    assert any("AAPL über 200" in t for t in out["texts"])
    assert any("AAPL unter 180" in t for t in out["texts"])
    assert any("Alt-Signal" in t and "◀" in t for t in out["texts"])


def test_overlay_controller_cleanup_and_drawings_untouched():
    out = _run_node(f"""
const rules = [
  {{ id: 'r1', name: 'AAPL über 200', enabled: true, symbol: 'AAPL',
    conditions: [{{ id: 'c1', type: 'price', op: '>', value: 200 }}] }},
  {{ id: 'r2', name: 'AAPL unter 180', enabled: true, symbol: 'AAPL',
    conditions: [{{ id: 'c1', type: 'price', op: '<', value: 180 }}] }},
];
const events = [
  {{ id: 1, at: '2026-12-29T15:00:00Z', ruleId: 'r1', ruleName: 'AAPL über 200', symbol: 'AAPL', price: 201, direction: 'above' }},
  {{ id: 2, at: '2026-12-29T16:00:00Z', ruleId: 'r2', ruleName: 'AAPL unter 180', symbol: 'AAPL', price: 179, direction: 'below' }},
];
const forbidden = [];
const pluginCfg = [];
let drawFn = null;
const chart = {{
  plugins: {{ use: (cfg) => {{ pluginCfg.push(cfg); return {{ dispose() {{}} }}; }} }},
  applyOptions: () => ({{ catch() {{}} }}),
  setData() {{ forbidden.push('setData'); }},
  drawings: {{ add() {{ forbidden.push('drawings.add'); }}, import() {{ forbidden.push('drawings.import'); }} }},
  indicators: {{ add() {{ forbidden.push('indicators.add'); }} }},
}};
const overlay = installAlertOverlay({{
  chart, container: {{}}, getSymbol: () => 'AAPL', initialRules: rules, initialEvents: events,
}});
pluginCfg[0].setup({{ addOverlay: (o) => {{ drawFn = o.draw; }} }});
const ops = [];
const ctx = mkCtx(ops);
const view = {{ top: 0, bottom: 300, width: 400, timeStart: 1000,
  project: ([t, p]) => ({{ x: 100, y: p > 190 ? 60 : 200 }}) }};
const before = overlay.getThresholds().length + ':' + overlay.getMarkers().length;
drawFn(ctx, view);
const disabled = overlay.setRules(rules.map((r) => ({{ ...r, enabled: false }})));
const afterDisabled = overlay.getThresholds().length + ':' + overlay.getMarkers().length;
overlay.setRules(rules);
const restored = overlay.getThresholds().length + ':' + overlay.getMarkers().length;
overlay.removeRule('r1');
const afterRemove = overlay.getThresholds().length + ':' + overlay.getMarkers().length;
const drawReturn = drawFn(ctx, view);
overlay.dispose();
console.log(JSON.stringify({{
  before, afterDisabled, restored, afterRemove,
  drawReturnIsArray: Array.isArray(drawReturn),
  forbidden,
  pluginId: pluginCfg[0].id,
  disabledFlags: disabled.map((r) => r.enabled),
  markerTexts: ops.filter((x) => x[0] === 'text').map((x) => x[1]).filter((t) => t.includes('Signal') || t.includes('über') || t.includes('unter')),
}}));
""")
    assert out["before"] == "2:2"
    assert out["afterDisabled"] == "0:0"
    assert out["restored"] == "2:2"
    assert out["afterRemove"] == "1:1"
    assert out["drawReturnIsArray"] is True
    assert out["forbidden"] == []
    assert out["pluginId"] == "alert-overlay"
    assert out["disabledFlags"] == [False, False]


def test_overlay_normalizes_contract_rule_status_and_unknown_events():
    out = _run_node("""
const events = normalizeAlertEvents({ ok: true, events: [
  { id: 7, at: '2026-12-29T15:00:00Z', ts: 1798556400.0, ruleId: 'rule-1', ruleName: 'AAPL über 200',
    symbol: 'AAPL', price: 201.25, direction: 'above',
    channels: { ui: 'ok', chart: 'ok', log: 'ok', telegram: 'skipped' } },
  { id: 7, at: '2026-12-29T15:00:00Z', ruleId: 'rule-1', symbol: 'AAPL', price: 201.25 },
  { id: 8, ruleId: 'x', symbol: 'msft', price: 10 },
] });
const rule = normalizeAlertRule({ id: 'rule-1', name: 'R', enabled: true, symbol: 'AAPL',
  status: 'triggered', armed: false, channels: ['ui', 'chart'] });
console.log(JSON.stringify({ count: events.length, channels: events[0].channels,
  time: events[0].time, symbol: events[0].symbol, rule: {
    triggered: rule.triggered, status: rule.status, channels: rule.channels } }));
""")
    assert out["count"] == 2
    assert out["channels"] == {"ui": "ok", "chart": "ok", "log": "ok", "telegram": "skipped"}
    assert out["time"] == 1798556400000
    assert out["symbol"] == "AAPL"
    assert out["rule"]["triggered"] is True
    assert out["rule"]["status"] == "triggered"
    assert out["rule"]["channels"] == {"ui": True, "chart": True, "log": False, "telegram": False}
