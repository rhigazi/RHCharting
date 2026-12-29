// Alarm-Dialog (A26): Regeln verwalten, Regel prüfen, Live-Signale (Toast/Ton),
// Historie und Engine-Status. DOM-arm testbar; nutzt die Alarm-API aus A25.
// Vertrag/Endpunkte: GET/POST /api/alerts, PUT/DELETE /api/alerts/<id>,
// POST /api/alerts/<id>/arm, GET /api/alerts/events?after=<id>,
// GET /api/alerts/status, POST /api/alerts/check (Fallback /api/alerts/validate).

import {
  normalizeAlertRule,
  normalizeAlertRules,
  normalizeAlertEvent,
  normalizeAlertEvents,
  normalizeSymbol,
} from './alert-overlay.mjs';

export const ALERT_TIMEFRAMES = ['5m', '15m', '1h', '4h', '1d', '1w'];
export const CONDITION_TYPES = [
  { value: 'price', label: 'Kursgrenze' },
  { value: 'pct_change', label: 'Prozentänderung' },
  { value: 'rsi', label: 'RSI' },
  { value: 'sma_cross', label: 'SMA-Crossover' },
  { value: 'volume_breakout', label: 'Volumen-Ausbruch' },
];
export const CHANNEL_OPTIONS = [
  { key: 'ui', label: 'In-App (Toast)' },
  { key: 'chart', label: 'Chart-Marker' },
  { key: 'log', label: 'Ereignislog' },
  { key: 'telegram', label: 'Telegram (optional)' },
];

const LOGIC_LABEL = { all: 'UND', any: 'ODER' };
const STATUS_LABEL = { active: 'aktiv', paused: 'pausiert', triggered: 'ausgelöst', error: 'Fehler' };
const SYMBOL_RE = /^[A-Z][A-Z0-9.\-]{0,9}$/;
const CURSOR_KEY = 'lumen.alerts.lastEventId.v1';
const SEEN_KEY = 'lumen.alerts.seenEventIds.v1';
const MUTED_KEY = 'lumen.alerts.muted.v1';
const ACKED_KEY = 'lumen.alerts.acked.v1';

export function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function finiteNumber(value) {
  if (typeof value === 'boolean' || value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function parseTimestamp(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? Math.round(value) : null;
  const text = String(value).trim();
  if (/^\d+(\.\d+)?$/.test(text)) {
    const n = Number(text);
    return Number.isFinite(n) ? Math.round(n) : null;
  }
  const ms = Date.parse(text);
  return Number.isFinite(ms) ? ms : null;
}

export function formatTimestamp(value) {
  const ms = parseTimestamp(value);
  if (ms === null) return '–';
  try {
    return new Date(ms).toISOString().slice(0, 19).replace('T', ' ') + ' UTC';
  } catch (_) {
    return '–';
  }
}

export function formatPrice(value) {
  const n = finiteNumber(value);
  if (n === null) return '–';
  if (Math.abs(n) >= 1000) return n.toLocaleString('de-DE', { maximumFractionDigits: 2 });
  return n.toFixed(Math.abs(n) < 1 ? 4 : 2).replace(/\.?0+$/, '');
}

function opLabel(op) {
  const text = String(op == null ? '' : op).trim().toLowerCase();
  if (['above', '>', 'over', 'up'].includes(text)) return 'über';
  if (['below', '<', 'under', 'down'].includes(text)) return 'unter';
  if (text === '>=') return '≥';
  if (text === '<=') return '≤';
  return text || 'über';
}

export function conditionSummary(cond) {
  if (!cond || typeof cond !== 'object') return '–';
  const type = String(cond.type || '').trim().toLowerCase();
  if (type === 'price') {
    return `Kurs ${opLabel(cond.op)} ${formatPrice(cond.value ?? cond.threshold ?? cond.price)}`;
  }
  if (type === 'pct_change') {
    const bars = finiteNumber(cond.bars) ?? 1;
    return `Änderung ${bars} ${bars === 1 ? 'Bar' : 'Bars'} ${opLabel(cond.op)} ${formatPrice(cond.value)} %`;
  }
  if (type === 'rsi') {
    return `RSI ${finiteNumber(cond.period) ?? 14} ${opLabel(cond.op)} ${formatPrice(cond.value)}`;
  }
  if (type === 'sma_cross') {
    const dir = String(cond.direction || 'bullish').toLowerCase();
    const dirLabel = dir === 'bearish' ? 'bärisch' : dir === 'any' ? 'beliebig' : 'bullisch';
    return `SMA ${finiteNumber(cond.fast) ?? 20}/${finiteNumber(cond.slow) ?? 50} Kreuz ${dirLabel}`;
  }
  if (type === 'volume_breakout') {
    return `Volumen ${finiteNumber(cond.bars) ?? 20} Bars > ${formatPrice(cond.multiplier)}× Durchschnitt`;
  }
  return String(cond.type || 'Bedingung');
}

export function ruleConditionSummary(rule) {
  if (!rule || !Array.isArray(rule.conditions) || !rule.conditions.length) return '–';
  const joiner = String(rule.logic || 'all').toLowerCase() === 'any' ? ' ODER ' : ' UND ';
  return rule.conditions.map(conditionSummary).join(joiner);
}

export function defaultCondition(type = 'price', base = {}) {
  const id = base.id != null ? { id: base.id } : {};
  if (type === 'pct_change') return { ...id, type, bars: 5, op: '>=', value: 2 };
  if (type === 'rsi') return { ...id, type, period: 14, op: 'above', value: 70 };
  if (type === 'sma_cross') return { ...id, type, fast: 20, slow: 50, direction: 'bullish' };
  if (type === 'volume_breakout') return { ...id, type, bars: 20, multiplier: 2 };
  return { ...id, type: 'price', op: 'above', value: 100 };
}

export function defaultRule(activeSymbol = '') {
  const symbol = normalizeSymbol(activeSymbol) || 'AAPL';
  return {
    name: 'Neue Regel',
    enabled: true,
    symbol,
    feed: 'iex',
    timeframe: '5m',
    pollSeconds: 60,
    logic: 'all',
    conditions: [defaultCondition('price')],
    trigger: { cooldownSeconds: 300, rearm: 'auto' },
    channels: { ui: true, chart: true, log: true, telegram: false },
  };
}

function cloneRule(rule) {
  try { return JSON.parse(JSON.stringify(rule || {})); } catch (_) { return { ...(rule || {}) }; }
}

function normalizeFieldKey(raw) {
  let text = String(raw == null ? '' : raw).trim();
  text = text.replace(/^\$\.?/, '').replace(/^\./, '');
  // Server-Pfade nutzen conditions[0].value; alternative Punktnotation vereinheitlichen.
  text = text.replace(/^conditions\.(\d+)(?=\.|$)/, 'conditions[$1]');
  text = text.replace(/\.+/g, '.').replace(/^\.|\.$/g, '');
  return text;
}

export function extractErrorInfo(data, status) {
  const fields = {};
  let message = '';
  const addField = (key, value) => {
    const cleanKey = normalizeFieldKey(key);
    const text = String(value == null ? '' : value).trim();
    if (cleanKey && text) fields[cleanKey] = text;
  };
  if (data && typeof data === 'object') {
    const err = data.error;
    if (err && typeof err === 'object') {
      if (err.message) message = String(err.message);
      else if (err.error) message = String(err.error);
      if (err.field) addField(err.field, message);
      if (err.path) addField(err.path, message);
    } else if (typeof err === 'string' && err.trim()) {
      message = err.trim();
    }
    if (!message && typeof data.message === 'string') message = data.message.trim();
    if (!message && typeof data.detail === 'string') message = data.detail.trim();
    if (Array.isArray(data.errors)) {
      for (const item of data.errors) {
        if (!item) continue;
        if (typeof item === 'string') {
          if (!message) message = item;
          continue;
        }
        const text = String(item.message || item.error || item.msg || '').trim();
        const key = item.field || item.path || item.name;
        if (key) addField(key, text || message);
        else if (text && !message) message = text;
      }
    } else if (data.errors && typeof data.errors === 'object') {
      for (const [key, value] of Object.entries(data.errors)) {
        if (value && typeof value === 'object') addField(key, value.message || value.error || '');
        else addField(key, value);
      }
    }
    if (data.fields && typeof data.fields === 'object') {
      for (const [key, value] of Object.entries(data.fields)) addField(key, value);
    }
    if (data.field && message) addField(data.field, message);
    if (data.path && message) addField(data.path, message);
  } else if (typeof data === 'string' && data.trim()) {
    message = data.trim();
  }
  if (!message) message = status ? `HTTP ${status}` : 'Unbekannter Fehler';
  return { message, fields };
}

function errorFor(fields, ...keys) {
  if (!fields) return '';
  for (const key of keys) {
    if (!key) continue;
    if (fields[key]) return fields[key];
    const normalized = normalizeFieldKey(key);
    if (fields[normalized]) return fields[normalized];
  }
  return '';
}

function errSpan(fields, keys) {
  const text = errorFor(fields, ...keys);
  return text
    ? `<span class="alert-field-error" data-error-for="${escapeHtml(keys[0] || '')}">${escapeHtml(text)}</span>`
    : '';
}

function renderConditionFields(type, cond, index, fields) {
  const c = cond && typeof cond === 'object' ? cond : {};
  const val = (key, fallback = '') => {
    const v = c[key];
    return v === undefined || v === null ? fallback : v;
  };
  const numInput = (field, key, attrs = '') => {
    const label = {
      value: 'Wert', bars: 'Bars', period: 'Periode', fast: 'Fast', slow: 'Slow', multiplier: 'Multiplikator',
    }[field] || field;
    return `<label class="alert-cond-field">${escapeHtml(label)}
      <input type="number" step="any" data-cond-field="${escapeHtml(field)}" value="${escapeHtml(val(key, ''))}" ${attrs}>
      ${errSpan(fields, [`conditions[${index}].${field}`, `conditions.${index}.${field}`, `conditions.${index}.${key}`, `conditions[${index}].${key}`])}
    </label>`;
  };
  const opSelect = (fallback, options) => `<label class="alert-cond-field">Vergleich
    <select data-cond-field="op">${options.map(([v, label]) =>
      `<option value="${escapeHtml(v)}" ${String(val('op', fallback)) === v ? 'selected' : ''}>${escapeHtml(label)}</option>`
    ).join('')}</select>
    ${errSpan(fields, [`conditions[${index}].op`, `conditions.${index}.op`])}
  </label>`;
  const priceOps = [['above', 'über'], ['below', 'unter']];
  const pctOps = [['>=', '≥'], ['>', '>'], ['<=', '≤'], ['<', '<']];
  if (type === 'pct_change') {
    return `${numInput('bars', 'bars', 'min="1" step="1"')}${opSelect('>=', pctOps)}${numInput('value', 'value')}`;
  }
  if (type === 'rsi') {
    return `${numInput('period', 'period', 'min="2" step="1"')}${opSelect('above', [['above', 'über'], ['below', 'unter']])}${numInput('value', 'value', 'min="0" max="100"')}`;
  }
  if (type === 'sma_cross') {
    const dir = String(val('direction', 'bullish'));
    return `${numInput('fast', 'fast', 'min="1" step="1"')}${numInput('slow', 'slow', 'min="2" step="1"')}
      <label class="alert-cond-field">Richtung
        <select data-cond-field="direction">
          <option value="bullish" ${dir === 'bullish' ? 'selected' : ''}>bullisch</option>
          <option value="bearish" ${dir === 'bearish' ? 'selected' : ''}>bärisch</option>
          <option value="any" ${dir === 'any' ? 'selected' : ''}>beliebig</option>
        </select>
        ${errSpan(fields, [`conditions[${index}].direction`, `conditions.${index}.direction`])}
      </label>`;
  }
  if (type === 'volume_breakout') {
    return `${numInput('bars', 'bars', 'min="1" step="1"')}${numInput('multiplier', 'multiplier', 'min="0.1" step="any"')}`;
  }
  return `${opSelect('above', priceOps)}${numInput('value', 'value')}`;
}

function renderConditionRow(cond, index, fields, readOnly) {
  const type = String((cond && cond.type) || 'price').toLowerCase();
  const typeOptions = CONDITION_TYPES.map((item) =>
    `<option value="${escapeHtml(item.value)}" ${item.value === type ? 'selected' : ''}>${escapeHtml(item.label)}</option>`
  ).join('');
  return `<div class="alert-cond-row" data-cond-index="${index}">
    <label class="alert-cond-type">Bedingung
      <select data-cond="type">${typeOptions}</select>
    </label>
    <div class="alert-cond-fields">${renderConditionFields(type, cond, index, fields)}</div>
    <button type="button" class="btn alert-cond-remove" data-act="remove-condition"
      data-cond-index="${index}" title="Bedingung entfernen" ${readOnly ? 'disabled' : ''}>✕</button>
  </div>
  ${errSpan(fields, [`conditions[${index}]`, `conditions.${index}`])}`;
}

function errorListHtml(fields) {
  const entries = Object.entries(fields || {});
  if (!entries.length) return '';
  return `<ul class="alert-error-list">${entries.map(([key, value]) =>
    `<li data-error-for="${escapeHtml(key)}">${escapeHtml(value)}</li>`
  ).join('')}</ul>`;
}

export function renderCheckResult(result) {
  if (!result) return '';
  if (result.error) {
    return `<div class="alert-check-result err" data-role="check-result"><strong>Regel nicht prüfbar:</strong> ${escapeHtml(result.error)}</div>`;
  }
  const conditions = Array.isArray(result.conditions) ? result.conditions : [];
  let triggerLabel = result.wouldTrigger === true
    ? 'Regel würde aktuell auslösen.'
    : result.wouldTrigger === false
      ? 'Regel würde aktuell nicht auslösen.'
      : 'Auswertung ohne klares Auslöse-Ergebnis.';
  if (result.matched === true && result.wouldTrigger === false) {
    triggerLabel += ' (Bedingung erfüllt, aber Re-Arm/Cooldown verhindert derzeit ein neues Signal.)';
  }
  const rows = conditions.length
    ? `<ul class="alert-check-conditions">${conditions.map((item) => {
      const summary = item.summary || item.label || conditionSummary(item);
      const current = item.currentValue ?? item.current ?? item.value ?? item.actual;
      const met = item.met ?? item.matched ?? item.ok;
      const metText = met === true ? 'erfüllt' : met === false ? 'nicht erfüllt' : 'unbekannt';
      const reason = item.reason ? ` · ${item.reason}` : '';
      const curText = current === undefined || current === null ? '' : ` · aktuell: ${formatPrice(current)}`;
      return `<li class="${met === true ? 'ok' : met === false ? 'miss' : ''}">${escapeHtml(summary)}${escapeHtml(curText)} · <strong>${escapeHtml(metText)}</strong>${escapeHtml(reason)}</li>`;
    }).join('')}</ul>`
    : '';
  return `<div class="alert-check-result ${result.wouldTrigger === true ? 'would-trigger' : ''}" data-role="check-result">
    <div><strong>${escapeHtml(triggerLabel)}</strong>${result.message ? ' ' + escapeHtml(result.message) : ''}</div>
    ${rows}
  </div>`;
}

export function normalizeCheckResult(data) {
  const b = data && typeof data === 'object' ? data : {};
  if (b.ok === false) {
    return { error: extractErrorInfo(b, 200).message };
  }
  const evaluation = b.evaluation && typeof b.evaluation === 'object' ? b.evaluation
    : (b.result && typeof b.result === 'object' ? b.result : b);
  const errorObj = evaluation.error || b.error;
  const errorMessage = errorText(errorObj) || (typeof evaluation.message === 'string' ? evaluation.message : '');
  const status = String(evaluation.status || b.status || '').toLowerCase();
  const evaluated = evaluation.evaluated ?? b.evaluated;
  const rawConditions = evaluation.conditions || b.conditions || evaluation.details
    || b.details || evaluation.results || [];
  const conditions = (Array.isArray(rawConditions) ? rawConditions : []).map((item) => {
    if (!item || typeof item !== 'object') return { summary: String(item || ''), met: null };
    const current = item.currentValue ?? item.current ?? item.actual ?? item.value;
    const met = item.met ?? item.matched ?? item.ok ?? item.passed;
    return {
      type: item.type,
      summary: item.summary || item.label || conditionSummary(item),
      currentValue: current,
      met: typeof met === 'boolean' ? met : null,
      reason: item.reason ? String(item.reason) : '',
    };
  });
  if (errorMessage && (evaluated === false || ['missing_keys', 'stale', 'error'].includes(status))) {
    return { error: errorMessage, status, code: errorObj && errorObj.code ? errorObj.code : '' };
  }
  const bool = (v) => (typeof v === 'boolean' ? v : null);
  let wouldTrigger = bool(evaluation.wouldTrigger ?? evaluation.would_trigger
    ?? evaluation.triggered ?? b.wouldTrigger ?? b.triggered);
  const matched = bool(evaluation.matched ?? b.matched);
  if (wouldTrigger === null && matched !== null && conditions.length
    && conditions.every((c) => typeof c.met === 'boolean')) {
    wouldTrigger = matched;
  }
  const price = finiteNumber(evaluation.price ?? b.price);
  const message = price === null ? '' : `Aktueller Kurs: ${formatPrice(price)}.`;
  return { wouldTrigger, matched, conditions, message, status, evaluated };
}

function errorText(value) {
  if (!value) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'object') return String(value.message || value.error || '').trim();
  return String(value);
}

export function normalizeEngineStatus(raw) {
  const b = raw && typeof raw === 'object' ? raw : {};
  const statusObj = b.status && typeof b.status === 'object' ? b.status : {};
  const engine = b.engine && typeof b.engine === 'object' ? b.engine : {};
  const worker = b.worker && typeof b.worker === 'object' ? b.worker : {};
  const merged = { ...statusObj, ...engine, ...worker, ...b };
  const runningRaw = worker.running ?? merged.running ?? merged.workerRunning
    ?? merged.engineRunning ?? merged.active;
  const running = runningRaw === true
    || String(merged.state || statusObj.status || '').toLowerCase() === 'running';
  const error = errorText(worker.loopError) || errorText(merged.loopError)
    || errorText(merged.error) || errorText(merged.lastError) || errorText(merged.last_error);
  const errorCode = String((merged.error && typeof merged.error === 'object' && merged.error.code)
    || merged.errorCode || '').toUpperCase();
  const configuredValues = [
    merged.keysConfigured, merged.alpacaConfigured, merged.hasAlpacaKeys,
    merged.keys_configured, merged.alpaca_configured, statusObj.keysConfigured,
  ];
  const rulesRaw = b.rules ?? merged.rules ?? merged.ruleStatus ?? merged.ruleStates
    ?? merged.ruleStatuses ?? statusObj.rules ?? [];
  const ruleInfo = {};
  let ruleMissingKeys = false;
  let earliestNext = null;
  if (Array.isArray(rulesRaw)) {
    for (const item of rulesRaw) {
      if (!item || typeof item !== 'object') continue;
      const id = String(item.id ?? item.ruleId ?? '').trim();
      if (!id) continue;
      const info = normalizeRuleStatusInfo(item);
      ruleInfo[id] = info;
      if (info.status === 'missing_keys' || info.lastErrorCode === 'MISSING_KEYS'
        || /alpaca.*(key|schlüssel|api[-_ ]?key)|(?:missing|fehlende).*keys?/i.test(info.lastError)) {
        ruleMissingKeys = true;
      }
      if (info.nextCheck !== null && (earliestNext === null || info.nextCheck < earliestNext)) {
        earliestNext = info.nextCheck;
      }
    }
  } else if (rulesRaw && typeof rulesRaw === 'object') {
    for (const [id, item] of Object.entries(rulesRaw)) {
      if (item && typeof item === 'object') {
        const info = normalizeRuleStatusInfo(item);
        ruleInfo[String(id)] = info;
        if (info.status === 'missing_keys' || info.lastErrorCode === 'MISSING_KEYS') {
          ruleMissingKeys = true;
        }
        if (info.nextCheck !== null && (earliestNext === null || info.nextCheck < earliestNext)) {
          earliestNext = info.nextCheck;
        }
      }
    }
  }
  const missingKeys = merged.missingKeys === true || ruleMissingKeys
    || configuredValues.some((v) => v === false)
    || errorCode.includes('KEY')
    || /alpaca.*(key|schlüssel|api[-_ ]?key)|(?:missing|fehlende).*keys?/i.test(error);
  return {
    running,
    workerEnabled: worker.enabled !== false && merged.workerEnabled !== false,
    lastCheck: parseTimestamp(worker.lastTickAt ?? merged.lastCheck ?? merged.lastCheckAt
      ?? merged.lastPoll ?? merged.lastRun ?? merged.checkedAt),
    nextCheck: parseTimestamp(merged.nextCheck ?? merged.nextCheckAt ?? merged.nextPoll
      ?? merged.nextRun) ?? earliestNext,
    error,
    missingKeys,
    ruleInfo,
  };
}

function normalizeRuleStatusInfo(item) {
  const status = String(item.status || item.state || '').toLowerCase();
  return {
    status,
    lastCheck: parseTimestamp(item.lastCheck ?? item.lastCheckAt ?? item.lastCheckedAt
      ?? item.checkedAt ?? item.lastChecked),
    nextCheck: parseTimestamp(item.nextCheck ?? item.nextCheckAt ?? item.nextPoll),
    lastError: errorText(item.lastError ?? item.lastErrorReason ?? item.last_error
      ?? item.error ?? item.reason),
    lastErrorCode: String(item.lastErrorCode || item.last_error_code || '').toUpperCase(),
    triggered: item.triggered === true || item.armed === false || item.rearmRequired === true
      || item.rearm_required === true || ['triggered', 'fired'].includes(status),
    matched: item.matched === true,
  };
}

export function renderEngineStatusHtml(status) {
  const s = status || normalizeEngineStatus({});
  const parts = [];
  if (s.missingKeys) {
    parts.push('<div class="alert-engine-warn">Alpaca-Schlüssel fehlen – die Engine kann erst prüfen, wenn die API-Keys in der Konfiguration hinterlegt sind.</div>');
  } else if (s.workerEnabled === false) {
    parts.push('<div class="alert-engine-warn">Alarm-Engine ist deaktiviert (RHCHARTING_ALERTS_WORKER=0).</div>');
  }
  parts.push(`<div>Engine: <strong>${s.running ? 'läuft' : 'läuft nicht'}</strong>`
    + ` · Letzte Prüfung: ${escapeHtml(formatTimestamp(s.lastCheck))}`
    + ` · Nächste Prüfung: ${escapeHtml(formatTimestamp(s.nextCheck))}</div>`);
  if (s.error) parts.push(`<div class="alert-engine-error">Fehler: ${escapeHtml(s.error)}</div>`);
  return parts.join('');
}

export function renderEngineStatusPill(status) {
  const s = status || {};
  if (s.missingKeys) return 'Alpaca-Keys fehlen';
  if (s.error) return 'Engine-Fehler';
  return s.running ? 'Engine läuft' : 'Engine läuft nicht';
}

function ruleDisplayStatus(rule, info) {
  const lastError = rule.lastError || (info && info.lastError) || '';
  const status = String((info && info.status) || '').toLowerCase();
  const triggered = rule.triggered || (info && info.triggered);
  if (lastError || ['error', 'missing_keys', 'stale', 'no_data'].includes(status)) {
    return { key: 'error', label: STATUS_LABEL.error };
  }
  if (!rule.enabled || status === 'disabled') return { key: 'paused', label: STATUS_LABEL.paused };
  if (triggered) return { key: 'triggered', label: STATUS_LABEL.triggered };
  return { key: 'active', label: STATUS_LABEL.active };
}

export function renderRuleList(rules, { readOnly = false, ruleInfo = {} } = {}) {
  const list = Array.isArray(rules) ? rules : [];
  if (!list.length) {
    return '<p class="alert-empty muted">Noch keine Alarm-Regeln angelegt.</p>';
  }
  return list.map((rule) => {
    const r = normalizeAlertRule(rule) || rule || {};
    const id = String(r.id || '');
    const info = ruleInfo && ruleInfo[id] ? ruleInfo[id] : null;
    const status = ruleDisplayStatus(r, info);
    const lastCheck = r.lastCheck || (info && info.lastCheck);
    const lastError = r.lastError || (info && info.lastError) || '';
    const cooldown = finiteNumber(r.trigger?.cooldownSeconds) ?? finiteNumber(r.cooldownSeconds) ?? 0;
    const rearm = String(r.trigger?.rearm || r.rearm || 'auto').toLowerCase();
    const channels = r.channels || {};
    const channelText = Object.entries(channels)
      .filter(([, value]) => value === true || value === 'ok' || (value && typeof value === 'object' && value.ok !== false))
      .map(([key]) => key).join(', ') || '–';
    const disabledAttr = readOnly ? ' disabled title="Read-only-Modus: Schreibaktionen sind deaktiviert"' : '';
    return `<article class="alert-card" data-rule-id="${escapeHtml(id)}">
      <div class="alert-card-head">
        <strong>${escapeHtml(r.name || id)}</strong>
        <span class="alert-status-pill status-${escapeHtml(status.key)}" data-role="rule-status">${escapeHtml(status.label)}</span>
        <span class="muted">${escapeHtml(r.symbol || '–')} · ${escapeHtml(r.timeframe || '–')} · alle ${escapeHtml(r.pollSeconds ?? '–')} s</span>
      </div>
      <div class="alert-card-cond" data-role="rule-summary"><span class="alert-logic">${escapeHtml(LOGIC_LABEL[r.logic] || 'UND')}</span> ${escapeHtml(ruleConditionSummary(r))}</div>
      <div class="alert-card-meta muted">
        Letzte Prüfung: ${escapeHtml(formatTimestamp(lastCheck))}
        · Cooldown: ${escapeHtml(cooldown)} s · Re-Arm: ${escapeHtml(rearm === 'manual' ? 'manuell' : 'automatisch')}
        · Kanäle: ${escapeHtml(channelText)}
      </div>
      ${lastError ? `<div class="alert-card-error" data-role="rule-error">Letzter Fehler: ${escapeHtml(lastError)}</div>` : ''}
      <div class="alert-card-actions">
        <button type="button" class="btn" data-act="edit-rule" data-rule-id="${escapeHtml(id)}">Bearbeiten</button>
        <button type="button" class="btn" data-act="toggle-rule" data-rule-id="${escapeHtml(id)}"${disabledAttr}>${r.enabled ? 'Deaktivieren' : 'Aktivieren'}</button>
        <button type="button" class="btn" data-act="arm-rule" data-rule-id="${escapeHtml(id)}"${disabledAttr}>Re-Armen</button>
        <button type="button" class="btn" data-act="delete-rule" data-rule-id="${escapeHtml(id)}"${disabledAttr}>Löschen</button>
      </div>
    </article>`;
  }).join('');
}

export function renderHistory(events, { ackedIds = new Set(), rules = [] } = {}) {
  const list = Array.isArray(events) ? events : [];
  if (!list.length) return '<p class="alert-empty muted">Noch keine Signale in der Historie.</p>';
  const ruleIds = new Set((Array.isArray(rules) ? rules : []).map((r) => String(r && r.id)));
  const sorted = [...list].sort((a, b) => {
    const ta = a.time === null || a.time === undefined ? -Infinity : a.time;
    const tb = b.time === null || b.time === undefined ? -Infinity : b.time;
    if (ta !== tb) return tb - ta;
    return String(b.id).localeCompare(String(a.id), undefined, { numeric: true });
  });
  return sorted.map((raw) => {
    const ev = raw && raw.id != null ? normalizeAlertEvent(raw) : raw;
    if (!ev) return '';
    const key = String(ev.id);
    const acked = ev.acknowledged || ackedIds.has(key);
    const direction = ev.direction === 'down' ? '↓ unter' : '↑ über';
    const statusText = Object.entries(ev.channels || {})
      .map(([key, value]) => `${key}: ${value === true ? 'ok' : (value === false ? 'aus' : value)}`)
      .join(' · ') || '–';
    const ruleAvailable = ev.ruleId && ruleIds.has(String(ev.ruleId));
    return `<article class="alert-history-item${acked ? ' acked' : ''}" data-event-id="${escapeHtml(key)}" data-rule-id="${escapeHtml(ev.ruleId)}">
      <div class="alert-history-head">
        <span class="alert-history-time">${escapeHtml(formatTimestamp(ev.time))}</span>
        <strong>${escapeHtml(ev.symbol || '–')}</strong>
        <span>${escapeHtml(ev.ruleName || ev.ruleId || 'Alarm')}</span>
        <span class="alert-history-price">${escapeHtml(formatPrice(ev.price))}</span>
        <span class="alert-direction dir-${ev.direction === 'down' ? 'down' : 'up'}">${direction}</span>
        ${acked ? '<span class="pill" data-role="acked">quittiert</span>' : ''}
      </div>
      <div class="alert-history-meta muted">Kanäle: ${escapeHtml(statusText)}${ev.condition ? ' · Bedingung: ' + escapeHtml(ev.condition) : ''}</div>
      <div class="alert-history-actions">
        ${!acked ? `<button type="button" class="btn" data-act="ack-event" data-event-id="${escapeHtml(key)}">Quittieren</button>` : ''}
        ${ruleAvailable ? `<button type="button" class="btn" data-act="arm-rule" data-rule-id="${escapeHtml(ev.ruleId)}">Neu schärfen</button>` : ''}
      </div>
    </article>`;
  }).join('');
}

export function renderToastHtml(event) {
  const ev = event && typeof event === 'object' ? event : {};
  const dir = ev.direction === 'down' ? 'down' : 'up';
  return `<div class="alert-toast-title">🔔 ${escapeHtml(ev.symbol || 'Alarm')} · ${escapeHtml(ev.ruleName || ev.ruleId || 'Regel')}</div>
    <div class="alert-toast-body">Preis: ${escapeHtml(formatPrice(ev.price))} · ${escapeHtml(formatTimestamp(ev.time))}
      · <span class="alert-direction dir-${dir}">${dir === 'down' ? '↓ unter' : '↑ über'}</span></div>`;
}

export function createAlertTonePlayer({
  AudioContextCtor = (typeof globalThis !== 'undefined'
    ? (globalThis.AudioContext || globalThis.webkitAudioContext) : null),
  muted = false,
  onBlocked = null,
} = {}) {
  let ctx = null;
  let unlockBound = false;
  let isMuted = !!muted;

  function ensureContext() {
    if (ctx) return ctx;
    if (typeof AudioContextCtor !== 'function') return null;
    try { ctx = new AudioContextCtor(); } catch (_) { ctx = null; }
    return ctx;
  }

  function bindUnlock() {
    if (unlockBound || typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
    unlockBound = true;
    const unlock = () => {
      try {
        const ac = ensureContext();
        if (ac && ac.state === 'suspended' && typeof ac.resume === 'function') {
          const p = ac.resume();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        }
      } catch (_) { /* ignore */ }
    };
    try {
      window.addEventListener('pointerdown', unlock, { once: true });
      window.addEventListener('keydown', unlock, { once: true });
    } catch (_) { /* ignore */ }
  }

  function startTone(ac, direction) {
    try {
      const now = typeof ac.currentTime === 'number' ? ac.currentTime : 0;
      const osc = ac.createOscillator();
      const gain = typeof ac.createGain === 'function' ? ac.createGain() : null;
      if (osc) {
        if (osc.type !== undefined) osc.type = 'sine';
        const freq = direction === 'down' ? 520 : 760;
        const target = direction === 'down' ? 420 : 980;
        if (osc.frequency) {
          if (typeof osc.frequency.setValueAtTime === 'function') osc.frequency.setValueAtTime(freq, now);
          else osc.frequency.value = freq;
          if (typeof osc.frequency.linearRampToValueAtTime === 'function') {
            osc.frequency.linearRampToValueAtTime(target, now + 0.16);
          }
        }
      }
      if (gain && gain.gain) {
        if (typeof gain.gain.setValueAtTime === 'function') gain.gain.setValueAtTime(0.0001, now);
        if (typeof gain.gain.exponentialRampToValueAtTime === 'function') {
          gain.gain.exponentialRampToValueAtTime(0.12, now + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
        }
      }
      if (osc && typeof osc.connect === 'function') {
        if (gain && typeof gain.connect === 'function' && ac.destination) {
          osc.connect(gain);
          gain.connect(ac.destination);
        } else {
          osc.connect(ac.destination);
        }
      }
      if (osc && typeof osc.start === 'function') osc.start(now);
      if (osc && typeof osc.stop === 'function') osc.stop(now + 0.2);
      return true;
    } catch (_) {
      return false;
    }
  }

  function play(direction = 'up') {
    if (isMuted) return false;
    const ac = ensureContext();
    if (!ac) return false;
    try {
      if (ac.state === 'suspended') {
        if (typeof ac.resume === 'function') {
          const res = ac.resume();
          if (res && typeof res.then === 'function') {
            res.then(() => {
              if (ac.state === 'running') startTone(ac, direction);
            }).catch(() => {
              bindUnlock();
              if (typeof onBlocked === 'function') {
                try { onBlocked(); } catch (_) { /* ignore */ }
              }
            });
            if (ac.state === 'running') return startTone(ac, direction);
            return true;
          }
        }
        bindUnlock();
        if (typeof onBlocked === 'function') {
          try { onBlocked(); } catch (_) { /* ignore */ }
        }
        return false;
      }
      return startTone(ac, direction);
    } catch (_) {
      bindUnlock();
      return false;
    }
  }

  return {
    play,
    setMuted(value) { isMuted = !!value; },
    isMuted: () => isMuted,
    dispose() {
      try { if (ctx && typeof ctx.close === 'function') ctx.close(); } catch (_) { /* ignore */ }
      ctx = null;
    },
  };
}

function toApiCondition(cond) {
  if (!cond || typeof cond !== 'object') return null;
  const type = String(cond.type || '').trim().toLowerCase();
  if (!type) return null;
  const out = { type };
  if (cond.id) out.id = String(cond.id);
  if (type === 'price') {
    out.op = String(cond.op || 'above').toLowerCase();
    const value = finiteNumber(cond.value ?? cond.threshold ?? cond.price);
    if (value !== null) out.value = value;
    else if (cond.value !== undefined) out.value = cond.value;
  } else if (type === 'pct_change') {
    out.bars = finiteNumber(cond.bars) ?? cond.bars;
    out.op = String(cond.op || '>=').toLowerCase();
    out.value = finiteNumber(cond.value) ?? cond.value;
  } else if (type === 'rsi') {
    out.period = finiteNumber(cond.period) ?? cond.period;
    out.op = String(cond.op || 'above').toLowerCase();
    out.value = finiteNumber(cond.value) ?? cond.value;
  } else if (type === 'sma_cross') {
    out.fast = finiteNumber(cond.fast) ?? cond.fast;
    out.slow = finiteNumber(cond.slow) ?? cond.slow;
    out.direction = String(cond.direction || 'bullish').toLowerCase();
  } else if (type === 'volume_breakout') {
    out.bars = finiteNumber(cond.bars) ?? cond.bars;
    out.multiplier = finiteNumber(cond.multiplier) ?? cond.multiplier;
  } else {
    for (const [key, value] of Object.entries(cond)) {
      if (key !== 'type' && value !== undefined) out[key] = value;
    }
  }
  return out;
}

export function toApiRule(rule) {
  const r = rule && typeof rule === 'object' ? rule : {};
  const trigger = r.trigger && typeof r.trigger === 'object' ? r.trigger : {};
  const channels = r.channels && typeof r.channels === 'object' ? r.channels : {};
  const poll = finiteNumber(r.pollSeconds ?? r.poll_seconds);
  const cooldown = finiteNumber(trigger.cooldownSeconds ?? trigger.cooldown_seconds
    ?? r.cooldownSeconds ?? r.cooldown);
  const channelList = Array.isArray(r.channels)
    ? r.channels.map((c) => String(c).toLowerCase())
    : ['ui', 'chart', 'log', 'telegram'].filter((key) => channels[key] === true
      || (key !== 'telegram' && channels[key] !== false));
  const out = {
    name: String(r.name == null ? '' : r.name).trim(),
    enabled: r.enabled !== false,
    symbol: normalizeSymbol(r.symbol),
    feed: String(r.feed || 'iex').trim().toLowerCase() || 'iex',
    timeframe: String(r.timeframe || '5m').trim(),
    pollSeconds: poll === null ? r.pollSeconds : poll,
    logic: String(r.logic ?? r.match ?? r.combine ?? 'all').toLowerCase() === 'any' ? 'any' : 'all',
    conditions: (Array.isArray(r.conditions) ? r.conditions : []).map(toApiCondition).filter(Boolean),
    trigger: {
      cooldownSeconds: cooldown === null ? 0 : cooldown,
      rearm: String(trigger.rearm ?? r.rearm ?? 'auto').toLowerCase() === 'manual' ? 'manual' : 'auto',
    },
    channels: CHANNEL_OPTIONS.map((opt) => opt.key).filter((key) => channelList.includes(key)),
  };
  if (trigger.maxStalenessSeconds != null) out.trigger.maxStalenessSeconds = finiteNumber(trigger.maxStalenessSeconds);
  if (r.id != null && String(r.id).trim()) out.id = String(r.id).trim();
  return out;
}

function readJson(res) {
  if (res && typeof res.json === 'function') {
    return Promise.resolve(res.json()).catch(() => ({}));
  }
  return Promise.resolve({});
}

function eventIdOrder(a, b) {
  const na = finiteNumber(a);
  const nb = finiteNumber(b);
  if (na !== null && nb !== null) return na - nb;
  return String(a).localeCompare(String(b), undefined, { numeric: true });
}

function idGreater(a, b) {
  if (b === null || b === undefined || b === '') return true;
  if (a === null || a === undefined || a === '') return false;
  return eventIdOrder(a, b) > 0;
}

export function createAlertDialogController({
  fetchImpl = (url, opts) => fetch(url, opts),
  confirmImpl = (message) => (typeof window !== 'undefined' && window.confirm
    ? window.confirm(message) : true),
  isReadOnly = false,
  readOnly = false,
  getActiveSymbol = () => '',
  getSymbols = null,
  elements = {},
  initialSymbols = [],
  pollIntervalMs = 3000,
  toastAutoDismissMs = 7000,
  toastDurationMs = null,
  AudioContextCtor = (typeof globalThis !== 'undefined'
    ? (globalThis.AudioContext || globalThis.webkitAudioContext) : null),
  tonePlayer = null,
  checkUrl = '/api/alerts/check',
  storage = (typeof localStorage !== 'undefined' ? localStorage : null),
  now = () => Date.now(),
  onRulesChange = () => {},
  onEventsChange = () => {},
  onEvent = () => {},
  onRuleRemoved = () => {},
} = {}) {
  const el = elements || {};
  const checkReadOnly = () => (typeof isReadOnly === 'function' ? !!isReadOnly() : !!readOnly || !!isReadOnly);
  const autoDismiss = toastDurationMs != null ? toastDurationMs : toastAutoDismissMs;

  let rules = [];
  let events = [];
  let engine = normalizeEngineStatus({});
  let engineLoaded = false;
  let editingId = null;
  let draft = null;
  let fieldErrors = {};
  let formError = '';
  let checkResult = null;
  let symbols = Array.isArray(initialSymbols) ? [...initialSymbols] : [];
  let apiAvailable = true;
  let pollTimer = null;
  let pollInFlight = false;
  let disposed = false;
  let cursor = null;
  let seenIds = new Set();
  let ackedIds = new Set();
  let muted = false;
  const toasts = [];

  function storageGet(key) {
    try { return storage && typeof storage.getItem === 'function' ? storage.getItem(key) : null; } catch (_) { return null; }
  }
  function storageSet(key, value) {
    try { if (storage && typeof storage.setItem === 'function') storage.setItem(key, value); } catch (_) { /* ignore */ }
  }
  function parseStoredList(key) {
    const raw = storageGet(key);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) { return []; }
  }

  const storedCursor = storageGet(CURSOR_KEY);
  cursor = storedCursor !== null && storedCursor !== '' ? storedCursor : null;
  seenIds = new Set(parseStoredList(SEEN_KEY).map(String));
  ackedIds = new Set(parseStoredList(ACKED_KEY).map(String));
  muted = storageGet(MUTED_KEY) === '1';

  const tone = tonePlayer || createAlertTonePlayer({ AudioContextCtor, muted });
  if (tone && typeof tone.setMuted === 'function') tone.setMuted(muted);

  function setStatus(text, isError = false) {
    if (!el.status) return;
    el.status.textContent = text || '';
    if (el.status.classList && typeof el.status.classList.toggle === 'function') {
      el.status.classList.toggle('err', !!isError);
      el.status.classList.toggle('ok', !isError && !!text);
    }
  }

  function currentDraft() {
    return draft ? cloneRule(draft) : defaultRule(getActiveSymbol());
  }

  function activeSymbol() {
    const raw = typeof getActiveSymbol === 'function' ? getActiveSymbol() : getActiveSymbol;
    return normalizeSymbol(raw) || '';
  }

  async function api(url, opts = {}) {
    const res = await fetchImpl(url, opts);
    const data = await readJson(res);
    if (!res.ok || (data && data.ok === false)) {
      const info = extractErrorInfo(data, res.status);
      const err = new Error(info.message);
      err.status = res.status;
      err.data = data;
      err.fields = info.fields;
      throw err;
    }
    return data;
  }

  function emitRules() {
    try { onRulesChange(rules.map((r) => ({ ...r }))); } catch (_) { /* ignore */ }
  }

  function emitEvents() {
    try { onEventsChange(events.map((e) => ({ ...e }))); } catch (_) { /* ignore */ }
  }

  function renderList() {
    if (!el.list) return;
    el.list.innerHTML = renderRuleList(rules, {
      readOnly: checkReadOnly(),
      ruleInfo: engine.ruleInfo || {},
    });
  }

  function renderHistoryPanel() {
    if (!el.history) return;
    el.history.innerHTML = renderHistory(events, { ackedIds, rules });
  }

  function renderEngine() {
    if (el.engineStatus) {
      el.engineStatus.textContent = renderEngineStatusPill(engine);
      if (el.engineStatus.classList && typeof el.engineStatus.classList.toggle === 'function') {
        el.engineStatus.classList.toggle('ok', !!(engine.running && !engine.error && !engine.missingKeys));
        el.engineStatus.classList.toggle('err', !!(engine.error || engine.missingKeys));
      }
    }
    if (el.engineDetail) {
      el.engineDetail.innerHTML = renderEngineStatusHtml(engine);
    }
  }

  function renderEditor() {
    if (!el.editor) return;
    const rule = currentDraft();
    const conditions = Array.isArray(rule.conditions) && rule.conditions.length
      ? rule.conditions : [defaultCondition('price')];
    const readOnly = checkReadOnly();
    const tfOptions = ALERT_TIMEFRAMES.map((tf) =>
      `<option value="${tf}" ${String(rule.timeframe || '5m') === tf ? 'selected' : ''}>${tf}</option>`).join('');
    const symbolOptions = [...new Set([activeSymbol(), ...symbols].filter(Boolean))];
    const logic = String(rule.logic || 'all') === 'any' ? 'any' : 'all';
    const trigger = rule.trigger || {};
    const channels = rule.channels || {};
    const channelBoxes = CHANNEL_OPTIONS.map((item) => {
      const checked = Array.isArray(channels) ? channels.includes(item.key) : !!channels[item.key];
      return `<label class="alert-channel"><input type="checkbox" data-channel="${item.key}" ${checked ? 'checked' : ''}> ${escapeHtml(item.label)}</label>`;
    }).join('');
    const condHtml = conditions.map((cond, index) =>
      renderConditionRow(cond, index, fieldErrors, readOnly)).join('');
    const saveDisabled = readOnly ? ' disabled title="Read-only-Modus"' : '';
    const errorHtml = formError
      ? `<div class="alert-error" data-role="form-error">${escapeHtml(formError)}${errorListHtml(fieldErrors)}</div>`
      : '';
    el.editor.innerHTML = `
      ${readOnly ? '<div class="alert-readonly-hint" data-role="readonly-hint">Read-only-Modus: Schreibaktionen sind deaktiviert.</div>' : ''}
      <form class="alert-rule-form" id="alert-rule-form" data-editing-id="${escapeHtml(editingId || '')}">
        <div class="alert-editor-grid">
          <label>Name
            <input type="text" name="name" value="${escapeHtml(rule.name || '')}" maxlength="120" autocomplete="off">
            ${errSpan(fieldErrors, ['name'])}
          </label>
          <label>Symbol
            <input type="text" name="symbol" value="${escapeHtml(rule.symbol || '')}" list="alert-symbols" maxlength="16" autocomplete="off" spellcheck="false" placeholder="z. B. AAPL">
            <datalist id="alert-symbols">${symbolOptions.map((s) => `<option value="${escapeHtml(s)}"></option>`).join('')}</datalist>
            ${errSpan(fieldErrors, ['symbol'])}
          </label>
          <label>Timeframe
            <select name="timeframe">${tfOptions}</select>
            ${errSpan(fieldErrors, ['timeframe'])}
          </label>
          <label>Prüfintervall (Sekunden)
            <input type="number" name="pollSeconds" min="1" max="86400" step="1" value="${escapeHtml(rule.pollSeconds ?? 60)}">
            ${errSpan(fieldErrors, ['pollSeconds'])}
          </label>
          <label>Verknüpfung
            <select name="logic">
              <option value="all" ${logic === 'all' ? 'selected' : ''}>UND (alle Bedingungen)</option>
              <option value="any" ${logic === 'any' ? 'selected' : ''}>ODER (mindestens eine)</option>
            </select>
            ${errSpan(fieldErrors, ['logic'])}
          </label>
          <label>Cooldown (Sekunden)
            <input type="number" name="cooldownSeconds" min="0" max="86400" step="1" value="${escapeHtml(trigger.cooldownSeconds ?? rule.cooldownSeconds ?? 0)}">
            ${errSpan(fieldErrors, ['trigger.cooldownSeconds', 'cooldownSeconds'])}
          </label>
          <label>Re-Arm
            <select name="rearm">
              <option value="auto" ${String(trigger.rearm || rule.rearm || 'auto') !== 'manual' ? 'selected' : ''}>automatisch</option>
              <option value="manual" ${String(trigger.rearm || rule.rearm || '') === 'manual' ? 'selected' : ''}>manuell</option>
            </select>
            ${errSpan(fieldErrors, ['trigger.rearm', 'rearm'])}
          </label>
          <label class="alert-enabled"><input type="checkbox" name="enabled" ${rule.enabled !== false ? 'checked' : ''}> Aktiv</label>
        </div>
        <fieldset class="alert-conditions-fieldset">
          <legend>Bedingungen</legend>
          <div class="alert-conditions" data-role="conditions">${condHtml}</div>
          <button type="button" class="btn" data-act="add-condition"${saveDisabled}>+ Bedingung</button>
        </fieldset>
        <fieldset class="alert-channels-fieldset">
          <legend>Kanäle</legend>
          <div class="alert-channels">${channelBoxes}</div>
          ${errSpan(fieldErrors, ['channels'])}
        </fieldset>
        ${errorHtml}
        <div class="alert-editor-actions">
          <button type="button" class="btn" data-act="save-rule"${saveDisabled}>${editingId ? 'Änderungen speichern' : 'Regel speichern'}</button>
          <button type="button" class="btn" data-act="check-rule">Regel prüfen</button>
          <button type="button" class="btn" data-act="reset-rule">Neu</button>
          ${editingId ? '<button type="button" class="btn" data-act="cancel-edit">Bearbeiten beenden</button>' : ''}
        </div>
        <div data-role="check-result">${renderCheckResult(checkResult)}</div>
      </form>`;
  }

  function applyStoredList(key, set) {
    storageSet(key, JSON.stringify([...set].slice(-500)));
  }

  function persistSeen() {
    applyStoredList(SEEN_KEY, seenIds);
  }
  function persistAcked() {
    applyStoredList(ACKED_KEY, ackedIds);
  }
  function persistCursor() {
    if (cursor !== null && cursor !== undefined && cursor !== '') storageSet(CURSOR_KEY, String(cursor));
  }

  function showToast(event) {
    const toast = { event: { ...event }, element: null, timer: null, dismissed: false };
    if (el.toasts) {
      let node = null;
      if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
        node = document.createElement('div');
        node.className = `alert-toast alert-toast-${event.direction === 'down' ? 'down' : 'up'}`;
        node.innerHTML = renderToastHtml(event);
        if (typeof node.addEventListener === 'function') {
          node.addEventListener('click', () => dismissToast(toast));
        }
      } else {
        node = {
          className: `alert-toast alert-toast-${event.direction === 'down' ? 'down' : 'up'}`,
          innerHTML: renderToastHtml(event),
          addEventListener() {},
          remove() {},
        };
      }
      if (typeof el.toasts.appendChild === 'function') el.toasts.appendChild(node);
      else if (Array.isArray(el.toasts.children)) el.toasts.children.push(node);
      toast.element = node;
    }
    toasts.push(toast);
    if (autoDismiss > 0 && typeof setTimeout === 'function') {
      toast.timer = setTimeout(() => dismissToast(toast), autoDismiss);
      if (toast.timer && typeof toast.timer.unref === 'function') toast.timer.unref();
    }
    return toast;
  }

  function dismissToast(toast) {
    if (!toast || toast.dismissed) return;
    toast.dismissed = true;
    if (toast.timer) {
      clearTimeout(toast.timer);
      toast.timer = null;
    }
    try { if (toast.element && typeof toast.element.remove === 'function') toast.element.remove(); } catch (_) { /* ignore */ }
    const idx = toasts.indexOf(toast);
    if (idx >= 0) toasts.splice(idx, 1);
  }

  function handleIncomingEvent(event, { toast = true } = {}) {
    const key = String(event.id);
    if (seenIds.has(key)) return false;
    seenIds.add(key);
    const idx = events.findIndex((item) => item.id === event.id);
    if (idx >= 0) events[idx] = event;
    else events = [...events, event];
    if (toast) {
      showToast(event);
      try { tone.play(event.direction === 'down' ? 'down' : 'up'); } catch (_) { /* ignore */ }
      try { onEvent(event); } catch (_) { /* ignore */ }
      if (el.muteBtn) updateMuteButton();
    }
    return true;
  }

  function nextCursorFrom(data, list) {
    const explicit = data && (data.lastId ?? data.lastEventId ?? data.nextAfter ?? data.cursor);
    if (explicit !== undefined && explicit !== null && explicit !== '') return explicit;
    let best = cursor;
    for (const event of list) {
      if (best === null || best === undefined || best === '' || idGreater(event.id, best)) best = event.id;
    }
    return best;
  }

  async function pollEvents({ after, toast = true, prime = false } = {}) {
    if (pollInFlight && after === undefined) return [];
    pollInFlight = true;
    try {
      const useAfter = after !== undefined
        ? after
        : (cursor === null || cursor === undefined || cursor === '' ? 0 : cursor);
      const qs = `?after=${encodeURIComponent(String(useAfter))}`;
      const res = await fetchImpl(`/api/alerts/events${qs}`, { cache: 'no-store' });
      const data = await readJson(res);
      if (!res.ok || (data && data.ok === false)) {
        const err = new Error(extractErrorInfo(data, res.status).message);
        err.status = res.status;
        throw err;
      }
      apiAvailable = true;
      const list = normalizeAlertEvents(data);
      const processed = [];
      for (const event of list) {
        if (prime || !toast) {
          const key = String(event.id);
          if (!seenIds.has(key)) seenIds.add(key);
          const idx = events.findIndex((item) => item.id === event.id);
          if (idx >= 0) events[idx] = event; else events = [...events, event];
        } else if (handleIncomingEvent(event, { toast: true })) {
          processed.push(event);
        }
      }
      const next = nextCursorFrom(data, list);
      if (next !== null && next !== undefined && next !== '' && (cursor === null || cursor === undefined || idGreater(next, cursor))) {
        cursor = next;
      }
      persistSeen();
      persistCursor();
      renderHistoryPanel();
      if (processed.length) emitEvents();
      return processed;
    } catch (err) {
      if (err && err.status === 404) {
        apiAvailable = false;
        stopPolling();
        setStatus('Alarm-API nicht verfügbar – Backend aus A25 muss laufen.', true);
      }
      throw err;
    } finally {
      pollInFlight = false;
    }
  }

  async function loadHistory() {
    try {
      const data = await api('/api/alerts/events', { cache: 'no-store' });
      const list = normalizeAlertEvents(data);
      for (const event of list) {
        const idx = events.findIndex((item) => item.id === event.id);
        if (idx >= 0) events[idx] = event; else events = [...events, event];
        if (!seenIds.has(String(event.id))) {
          // Historie allein löst keinen Toast aus; gesehene IDs merken.
          seenIds.add(String(event.id));
        }
      }
      persistSeen();
      renderHistoryPanel();
      emitEvents();
      return events;
    } catch (err) {
      if (err && err.status === 404) {
        apiAvailable = false;
        setStatus('Alarm-API nicht verfügbar – Backend aus A25 muss laufen.', true);
      }
      throw err;
    }
  }

  async function primeEventsForStart() {
    try {
      const data = await api('/api/alerts/events', { cache: 'no-store' });
      const list = normalizeAlertEvents(data);
      for (const event of list) {
        const idx = events.findIndex((item) => item.id === event.id);
        if (idx >= 0) events[idx] = event; else events = [...events, event];
        if (cursor === null || cursor === undefined || cursor === '') {
          // Erster Start: bestehende Historie gilt als Basis, kein Toast-Feuerwerk.
          seenIds.add(String(event.id));
        } else if (!idGreater(event.id, cursor)) {
          seenIds.add(String(event.id));
        }
      }
      if (cursor === null || cursor === undefined || cursor === '') {
        cursor = nextCursorFrom(data, list);
      }
      persistSeen();
      persistCursor();
      renderHistoryPanel();
      emitEvents();
      return events;
    } catch (err) {
      if (err && err.status === 404) {
        apiAvailable = false;
        setStatus('Alarm-API nicht verfügbar – Backend aus A25 muss laufen.', true);
      }
      throw err;
    }
  }

  async function refresh() {
    try {
      const data = await api('/api/alerts');
      rules = normalizeAlertRules(data);
      apiAvailable = true;
      emitRules();
      renderList();
      if (!draft) {
        draft = defaultRule(activeSymbol());
        renderEditor();
      }
      return rules;
    } catch (err) {
      if (err && err.status === 404) {
        apiAvailable = false;
        setStatus('Alarm-API nicht verfügbar – Backend aus A25 muss laufen.', true);
      } else {
        setStatus('Regeln konnten nicht geladen werden: ' + err.message, true);
      }
      throw err;
    }
  }

  async function refreshStatus() {
    try {
      const data = await api('/api/alerts/status', { cache: 'no-store' });
      engine = normalizeEngineStatus(data);
      engineLoaded = true;
      apiAvailable = true;
      renderEngine();
      renderList();
      return engine;
    } catch (err) {
      if (err && err.status === 404) {
        apiAvailable = false;
        setStatus('Alarm-API nicht verfügbar – Backend aus A25 muss laufen.', true);
      } else {
        engine = normalizeEngineStatus({ error: err.message });
        engineLoaded = true;
        renderEngine();
      }
      throw err;
    }
  }

  async function loadSymbols() {
    if (typeof getSymbols === 'function') {
      try {
        const list = await getSymbols();
        if (Array.isArray(list) && list.length) {
          symbols = list.map((s) => normalizeSymbol(s)).filter(Boolean);
          return symbols;
        }
      } catch (_) { /* fallback */ }
    }
    try {
      const res = await fetchImpl('/api/data/config', { cache: 'no-store' });
      const data = await readJson(res);
      if (res.ok && data) {
        const cfg = data.config && typeof data.config === 'object' ? data.config : data;
        if (Array.isArray(cfg.symbols)) {
          symbols = cfg.symbols.map((s) => normalizeSymbol(s)).filter(Boolean);
        }
      }
    } catch (_) { /* config optional */ }
    return symbols;
  }

  function updateMuteButton() {
    if (!el.muteBtn) return;
    el.muteBtn.textContent = muted ? '🔇 Ton aus' : '🔊 Ton an';
    el.muteBtn.setAttribute?.('aria-pressed', muted ? 'true' : 'false');
    el.muteBtn.classList?.toggle?.('muted', muted);
  }

  function setMuted(value) {
    muted = !!value;
    if (tone && typeof tone.setMuted === 'function') tone.setMuted(muted);
    storageSet(MUTED_KEY, muted ? '1' : '0');
    updateMuteButton();
    return muted;
  }
  function toggleMute() {
    return setMuted(!muted);
  }

  function newRule(symbol = '') {
    editingId = null;
    draft = defaultRule(symbol || activeSymbol());
    fieldErrors = {};
    formError = '';
    checkResult = null;
    renderEditor();
    return cloneRule(draft);
  }

  function editRule(id) {
    const rule = rules.find((r) => String(r.id) === String(id));
    if (!rule) {
      setStatus('Regel nicht gefunden.', true);
      return null;
    }
    editingId = String(rule.id);
    draft = cloneRule(rule);
    fieldErrors = {};
    formError = '';
    checkResult = null;
    renderEditor();
    return cloneRule(rule);
  }

  function readDraftFromForm() {
    const base = currentDraft();
    const editor = el.editor;
    if (!editor || typeof editor.querySelector !== 'function') return base;
    const getInput = (name) => editor.querySelector(`[name="${name}"]`);
    const nameEl = getInput('name');
    const symbolEl = getInput('symbol');
    const tfEl = getInput('timeframe');
    const pollEl = getInput('pollSeconds');
    const logicEl = getInput('logic');
    const cooldownEl = getInput('cooldownSeconds');
    const rearmEl = getInput('rearm');
    const enabledEl = getInput('enabled');
    if (nameEl) base.name = String(nameEl.value || '');
    if (symbolEl) base.symbol = String(symbolEl.value || '');
    if (tfEl && tfEl.value) base.timeframe = String(tfEl.value);
    if (pollEl && pollEl.value !== '') base.pollSeconds = Number(pollEl.value);
    if (logicEl && logicEl.value) base.logic = String(logicEl.value) === 'any' ? 'any' : 'all';
    if (cooldownEl && cooldownEl.value !== '') {
      base.trigger = { ...(base.trigger || {}), cooldownSeconds: Number(cooldownEl.value) };
    }
    if (rearmEl && rearmEl.value) {
      base.trigger = { ...(base.trigger || {}), rearm: rearmEl.value === 'manual' ? 'manual' : 'auto' };
    }
    if (enabledEl) base.enabled = !!enabledEl.checked;
    const rows = typeof editor.querySelectorAll === 'function'
      ? editor.querySelectorAll('.alert-cond-row') : [];
    if (rows && rows.length) {
      const nextConditions = [];
      for (let i = 0; i < rows.length; i += 1) {
        const row = rows[i];
        const typeEl = row.querySelector ? row.querySelector('[data-cond="type"]') : null;
        const type = String((typeEl && typeEl.value) || (base.conditions && base.conditions[i] && base.conditions[i].type) || 'price').toLowerCase();
        const prev = (base.conditions && base.conditions[i]) || {};
        const cond = defaultCondition(type, prev);
        const inputs = row.querySelectorAll ? row.querySelectorAll('[data-cond-field]') : [];
        for (let j = 0; j < inputs.length; j += 1) {
          const input = inputs[j];
          const field = input.dataset ? input.dataset.condField : input.getAttribute?.('data-cond-field');
          if (!field) continue;
          const value = input.value;
          if (['value', 'threshold', 'price', 'bars', 'period', 'fast', 'slow', 'multiplier'].includes(field)) {
            if (value === '' || value === null || value === undefined) delete cond[field];
            else cond[field] = Number(value);
          } else if (field === 'op') {
            cond.op = String(value || cond.op || 'above');
          } else if (field === 'direction') {
            cond.direction = String(value || 'bullish');
          } else {
            cond[field] = value;
          }
        }
        nextConditions.push(cond);
      }
      base.conditions = nextConditions;
    }
    const channels = { ui: false, chart: false, log: false, telegram: false };
    if (typeof editor.querySelectorAll === 'function') {
      const boxes = editor.querySelectorAll('[data-channel]');
      for (let i = 0; i < boxes.length; i += 1) {
        const box = boxes[i];
        const key = box.dataset ? box.dataset.channel : box.getAttribute?.('data-channel');
        if (key) channels[key] = !!box.checked;
      }
    }
    base.channels = channels;
    return base;
  }

  function replaceRule(saved, payload) {
    const clean = normalizeAlertRule(saved) || normalizeAlertRule(payload);
    if (!clean) return null;
    const id = clean.id || editingId || String(payload.id || '');
    if (!id) return null;
    const full = { ...payload, ...clean, id };
    const idx = rules.findIndex((r) => String(r.id) === String(id));
    if (idx >= 0) rules[idx] = full;
    else rules = [...rules, full];
    return full;
  }

  async function saveRule(input) {
    if (checkReadOnly()) {
      const message = 'Read-only-Modus: Regel kann nicht gespeichert werden.';
      formError = message;
      setStatus(message, true);
      renderEditor();
      return { ok: false, error: message };
    }
    const base = input && typeof input === 'object' ? cloneRule(input) : readDraftFromForm();
    if (editingId && !base.id) base.id = editingId;
    const payload = toApiRule(base);
    const targetId = editingId || base.id || null;
    setStatus(targetId ? 'Speichere Änderungen …' : 'Lege Regel an …');
    try {
      const url = targetId ? `/api/alerts/${encodeURIComponent(String(targetId))}` : '/api/alerts';
      const data = await api(url, {
        method: targetId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const returned = data && (data.alert || data.rule || data.item || data.data);
      const savedRaw = returned && typeof returned === 'object' ? returned : (data && data.id ? data : payload);
      const saved = replaceRule(savedRaw, payload);
      if (!saved) {
        await refresh().catch(() => {});
      }
      fieldErrors = {};
      formError = '';
      checkResult = null;
      if (saved) {
        editingId = String(saved.id);
        draft = cloneRule(saved);
      } else if (targetId) {
        editingId = String(targetId);
      }
      emitRules();
      renderList();
      renderEditor();
      setStatus(saved ? `Regel „${saved.name || saved.id}“ gespeichert.` : 'Regel gespeichert.');
      if (!targetId) refreshStatus().catch(() => {});
      return { ok: true, rule: saved, data };
    } catch (err) {
      const info = { message: err.message, fields: err.fields || {} };
      fieldErrors = info.fields || {};
      formError = info.message;
      setStatus('Speichern fehlgeschlagen: ' + info.message, true);
      renderEditor();
      return { ok: false, error: info.message, fields: fieldErrors };
    }
  }

  async function toggleRule(idOrRule) {
    if (checkReadOnly()) {
      const message = 'Read-only-Modus: Regel kann nicht umgeschaltet werden.';
      setStatus(message, true);
      return { ok: false, error: message };
    }
    const rule = typeof idOrRule === 'object' ? idOrRule
      : rules.find((r) => String(r.id) === String(idOrRule));
    if (!rule) return { ok: false, error: 'Regel nicht gefunden.' };
    const payload = toApiRule({ ...rule, enabled: !rule.enabled });
    try {
      const data = await api(`/api/alerts/${encodeURIComponent(String(rule.id))}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const returned = data && (data.alert || data.rule || data.item || data.data);
      const savedRaw = returned && typeof returned === 'object' ? returned : payload;
      const saved = replaceRule(savedRaw, payload);
      if (saved && String(saved.id) === String(editingId || '')) draft = cloneRule(saved);
      emitRules();
      renderList();
      if (editingId && String(editingId) === String(rule.id)) renderEditor();
      setStatus(`Regel „${rule.name || rule.id}“ ${payload.enabled ? 'aktiviert' : 'deaktiviert'}.`);
      return { ok: true, rule: saved };
    } catch (err) {
      setStatus('Umschalten fehlgeschlagen: ' + err.message, true);
      return { ok: false, error: err.message };
    }
  }

  async function armRule(ruleId) {
    if (checkReadOnly()) {
      const message = 'Read-only-Modus: Regel kann nicht neu geschärft werden.';
      setStatus(message, true);
      return { ok: false, error: message };
    }
    const id = String(ruleId || '');
    if (!id) return { ok: false, error: 'Regel-ID fehlt.' };
    try {
      const data = await api(`/api/alerts/${encodeURIComponent(id)}/arm`, { method: 'POST' });
      const rule = rules.find((r) => String(r.id) === id);
      if (rule) {
        const updated = { ...rule, triggered: false, armed: true, rearmRequired: false, status: rule.enabled ? 'active' : 'paused' };
        const returned = data && (data.alert || data.rule || data.item);
        const merged = returned && typeof returned === 'object'
          ? (normalizeAlertRule({ ...updated, ...returned }) || updated) : updated;
        const idx = rules.findIndex((r) => String(r.id) === id);
        if (idx >= 0) rules[idx] = merged;
        if (String(editingId || '') === id) draft = cloneRule(merged);
      }
      emitRules();
      renderList();
      if (editingId) renderEditor();
      setStatus(`Regel „${rule ? (rule.name || rule.id) : id}“ neu geschärft.`);
      return { ok: true, data };
    } catch (err) {
      setStatus('Re-Arm fehlgeschlagen: ' + err.message, true);
      return { ok: false, error: err.message };
    }
  }

  async function deleteRule(id) {
    if (checkReadOnly()) {
      const message = 'Read-only-Modus: Regel kann nicht gelöscht werden.';
      setStatus(message, true);
      return { ok: false, error: message };
    }
    const key = String(id || '');
    const rule = rules.find((r) => String(r.id) === key);
    if (!rule) return { ok: false, error: 'Regel nicht gefunden.' };
    if (typeof confirmImpl === 'function'
      && !confirmImpl(`Alarm-Regel „${rule.name || key}“ wirklich löschen?`)) {
      return { ok: false, cancelled: true };
    }
    try {
      await api(`/api/alerts/${encodeURIComponent(key)}`, { method: 'DELETE' });
      rules = rules.filter((r) => String(r.id) !== key);
      events = events.filter((e) => String(e.ruleId) !== key);
      if (String(editingId || '') === key) {
        editingId = null;
        draft = defaultRule(activeSymbol());
        checkResult = null;
        fieldErrors = {};
        formError = '';
      }
      try { onRuleRemoved(key); } catch (_) { /* ignore */ }
      emitRules();
      emitEvents();
      renderList();
      renderHistoryPanel();
      renderEditor();
      setStatus(`Regel „${rule.name || key}“ gelöscht.`);
      return { ok: true };
    } catch (err) {
      setStatus('Löschen fehlgeschlagen: ' + err.message, true);
      return { ok: false, error: err.message };
    }
  }

  async function checkRule(input) {
    const base = typeof input === 'string'
      ? cloneRule(rules.find((r) => String(r.id) === String(input)) || {})
      : (input && typeof input === 'object' ? cloneRule(input) : readDraftFromForm());
    const payload = toApiRule(base);
    const candidates = [checkUrl, '/api/alerts/validate', '/api/alerts/test']
      .filter((v, i, arr) => v && arr.indexOf(v) === i);
    setStatus('Prüfe Regel …');
    let lastErr = null;
    for (const url of candidates) {
      try {
        const res = await fetchImpl(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rule: payload }),
        });
        const data = await readJson(res);
        if ((res.status === 404 || res.status === 405) && url !== candidates[candidates.length - 1]) {
          lastErr = new Error(extractErrorInfo(data, res.status).message);
          lastErr.status = res.status;
          continue;
        }
        if (!res.ok || (data && data.ok === false)) {
          const info = extractErrorInfo(data, res.status);
          const err = new Error(info.message);
          err.status = res.status;
          err.data = data;
          err.fields = info.fields;
          throw err;
        }
        checkResult = normalizeCheckResult(data);
        fieldErrors = {};
        formError = '';
        renderEditor();
        if (checkResult.error) setStatus('Regelprüfung: ' + checkResult.error, true);
        else if (checkResult.wouldTrigger === true) setStatus('Regel geprüft: würde aktuell auslösen.');
        else if (checkResult.wouldTrigger === false) setStatus('Regel geprüft: würde aktuell nicht auslösen.');
        else setStatus('Regel geprüft.');
        return { ok: !checkResult.error, result: checkResult, data };
      } catch (err) {
        if (err && (err.status === 404 || err.status === 405 || (!err.status && url !== candidates[candidates.length - 1]))) {
          lastErr = err;
          continue;
        }
        const info = extractErrorInfo(err.data || { error: err.message }, err.status);
        checkResult = { error: info.message, conditions: [] };
        fieldErrors = err.fields || {};
        if (Object.keys(fieldErrors).length) formError = info.message;
        renderEditor();
        setStatus('Regelprüfung fehlgeschlagen: ' + info.message, true);
        return { ok: false, error: info.message, fields: fieldErrors };
      }
    }
    const message = lastErr ? lastErr.message : 'Prüf-Endpunkt nicht verfügbar.';
    checkResult = { error: message, conditions: [] };
    renderEditor();
    setStatus('Regelprüfung nicht verfügbar: ' + message, true);
    return { ok: false, error: message };
  }

  function ackEvent(id) {
    const key = String(id || '');
    if (!key) return false;
    ackedIds.add(key);
    const idx = events.findIndex((e) => String(e.id) === key);
    if (idx >= 0) events[idx] = { ...events[idx], acknowledged: true };
    persistAcked();
    renderHistoryPanel();
    return true;
  }

  async function refreshAll() {
    const results = await Promise.allSettled([
      loadSymbols(), refresh(), refreshStatus(), loadHistory(),
    ]);
    if (apiAvailable && !pollTimer) startPolling();
    else renderAll();
    return results;
  }

  function renderAll() {
    renderList();
    renderHistoryPanel();
    renderEngine();
    renderEditor();
    updateMuteButton();
  }

  function handleListClick(ev) {
    const btn = ev && ev.target && typeof ev.target.closest === 'function'
      ? ev.target.closest('button[data-act]') : null;
    if (!btn) return;
    const act = btn.dataset ? btn.dataset.act : btn.getAttribute?.('data-act');
    const id = btn.dataset ? btn.dataset.ruleId : btn.getAttribute?.('data-rule-id');
    if (act === 'edit-rule') editRule(id);
    else if (act === 'toggle-rule') toggleRule(id);
    else if (act === 'arm-rule') armRule(id);
    else if (act === 'delete-rule') deleteRule(id);
  }

  function handleHistoryClick(ev) {
    const btn = ev && ev.target && typeof ev.target.closest === 'function'
      ? ev.target.closest('button[data-act]') : null;
    if (!btn) return;
    const act = btn.dataset ? btn.dataset.act : btn.getAttribute?.('data-act');
    if (act === 'ack-event') {
      ackEvent(btn.dataset ? btn.dataset.eventId : btn.getAttribute?.('data-event-id'));
    } else if (act === 'arm-rule') {
      armRule(btn.dataset ? btn.dataset.ruleId : btn.getAttribute?.('data-rule-id'));
    }
  }

  function handleEditorClick(ev) {
    const btn = ev && ev.target && typeof ev.target.closest === 'function'
      ? ev.target.closest('button[data-act]') : null;
    if (!btn) return;
    const act = btn.dataset ? btn.dataset.act : btn.getAttribute?.('data-act');
    if (act === 'add-condition') {
      const next = readDraftFromForm();
      next.conditions = [...(next.conditions || []), defaultCondition('price')];
      draft = next;
      fieldErrors = {};
      renderEditor();
    } else if (act === 'remove-condition') {
      const next = readDraftFromForm();
      const index = Number((btn.dataset && btn.dataset.condIndex) ?? btn.getAttribute?.('data-cond-index'));
      if (Array.isArray(next.conditions) && next.conditions.length > 1 && index >= 0) {
        next.conditions.splice(index, 1);
        draft = next;
        fieldErrors = {};
        renderEditor();
      }
    } else if (act === 'save-rule') {
      const next = readDraftFromForm();
      draft = next;
      saveRule(next);
    } else if (act === 'check-rule') {
      const next = readDraftFromForm();
      draft = next;
      checkRule(next);
    } else if (act === 'reset-rule') {
      newRule();
    } else if (act === 'cancel-edit') {
      newRule();
    }
  }

  function handleEditorChange(ev) {
    const target = ev && ev.target;
    if (!target) return;
    const isType = target.matches
      ? target.matches('[data-cond="type"]')
      : target.getAttribute && target.getAttribute('data-cond') === 'type';
    if (!isType) return;
    const next = readDraftFromForm();
    const row = target.closest ? target.closest('.alert-cond-row') : null;
    const index = row && row.dataset ? Number(row.dataset.condIndex) : -1;
    if (index >= 0 && Array.isArray(next.conditions) && next.conditions[index]) {
      const prev = next.conditions[index];
      next.conditions[index] = defaultCondition(String(target.value || 'price'), prev);
      draft = next;
      fieldErrors = {};
      renderEditor();
    }
  }

  function bind() {
    if (el.closeBtn && typeof el.closeBtn.addEventListener === 'function') {
      el.closeBtn.addEventListener('click', () => close());
    }
    if (el.muteBtn && typeof el.muteBtn.addEventListener === 'function') {
      el.muteBtn.addEventListener('click', () => toggleMute());
    }
    if (el.list && typeof el.list.addEventListener === 'function') {
      el.list.addEventListener('click', handleListClick);
    }
    if (el.history && typeof el.history.addEventListener === 'function') {
      el.history.addEventListener('click', handleHistoryClick);
    }
    if (el.editor && typeof el.editor.addEventListener === 'function') {
      el.editor.addEventListener('click', handleEditorClick);
      el.editor.addEventListener('change', handleEditorChange);
    }
    if (el.dialog && typeof el.dialog.addEventListener === 'function') {
      el.dialog.addEventListener('cancel', (ev) => {
        if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
        close();
      });
    }
  }

  function startPolling() {
    if (disposed || pollTimer || !apiAvailable) return;
    const tick = async () => {
      pollTimer = null;
      if (disposed) return;
      try {
        await pollEvents();
      } catch (_) {
        if (!apiAvailable) return;
      }
      if (disposed || pollTimer) return;
      if (apiAvailable) {
        pollTimer = setTimeout(tick, Math.max(500, Number(pollIntervalMs) || 3000));
        if (pollTimer && typeof pollTimer.unref === 'function') pollTimer.unref();
      }
    };
    pollTimer = setTimeout(tick, Math.max(200, Number(pollIntervalMs) || 3000));
    if (pollTimer && typeof pollTimer.unref === 'function') pollTimer.unref();
  }

  function stopPolling() {
    if (pollTimer) {
      clearTimeout(pollTimer);
      pollTimer = null;
    }
  }

  async function start() {
    if (disposed) return;
    draft = draft || defaultRule(activeSymbol());
    renderAll();
    const results = await Promise.allSettled([
      loadSymbols(),
      refresh(),
      refreshStatus(),
      primeEventsForStart(),
    ]);
    if (apiAvailable && !pollTimer) startPolling();
    return results;
  }

  function open() {
    if (el.dialog) {
      if (typeof el.dialog.showModal === 'function') {
        if (!el.dialog.open) el.dialog.showModal();
      } else if (typeof el.dialog.setAttribute === 'function') {
        el.dialog.setAttribute('open', '');
      }
    }
    if (!draft) draft = defaultRule(activeSymbol());
    renderAll();
    return refreshAll();
  }

  function close() {
    if (el.dialog) {
      if (typeof el.dialog.close === 'function') el.dialog.close();
      else if (typeof el.dialog.removeAttribute === 'function') el.dialog.removeAttribute('open');
    }
  }

  function destroy() {
    disposed = true;
    stopPolling();
    for (const toast of [...toasts]) dismissToast(toast);
    if (tone && typeof tone.dispose === 'function') {
      try { tone.dispose(); } catch (_) { /* ignore */ }
    }
  }

  bind();
  updateMuteButton();
  return {
    open,
    close,
    start,
    destroy,
    refresh,
    refreshStatus,
    refreshAll,
    loadHistory,
    pollEvents,
    startPolling,
    stopPolling,
    newRule,
    editRule,
    readDraftFromForm,
    saveRule,
    toggleRule,
    armRule,
    deleteRule,
    checkRule,
    ackEvent,
    setMuted,
    toggleMute,
    getMuted: () => muted,
    getToasts: () => toasts.map((t) => ({ ...t.event })),
    dismissAllToasts: () => { for (const toast of [...toasts]) dismissToast(toast); },
    getRules: () => rules.map((r) => ({ ...r })),
    getEvents: () => events.map((e) => ({ ...e })),
    getStatus: () => ({ ...engine, ruleInfo: { ...(engine.ruleInfo || {}) } }),
    getDraft: () => currentDraft(),
    getCheckResult: () => checkResult,
    getFieldErrors: () => ({ ...fieldErrors }),
    isApiAvailable: () => apiAvailable,
    setSymbols: (list) => { symbols = Array.isArray(list) ? list.map((s) => normalizeSymbol(s)).filter(Boolean) : []; },
    getSymbols: () => [...symbols],
    render: renderAll,
  };
}
