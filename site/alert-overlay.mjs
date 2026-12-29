// Alarm-Overlay (A26): Schwellenlinien und Signal-Marker im bestehenden Chart.
// Ändert weder Dataset noch Zeichnungen/Indikatoren/Modell-Overlays; zeichnet nur
// zusätzliche Canvas-Overlays über die Alarm-API-Daten (Regeln + Ereignisse).

export const ALERT_LINE_COLORS = [
  '#38bdf8', '#f59e0b', '#a78bfa', '#34d399',
  '#fb7185', '#eab308', '#22d3ee', '#f472b6',
];

const BUY_COLOR = '#4ade80';
const SELL_COLOR = '#fb7185';

function finiteNumber(value) {
  if (typeof value === 'boolean' || value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function normalizeSymbol(value) {
  const text = String(value == null ? '' : value).trim().toUpperCase();
  if (!text) return '';
  // Datensatz-Labels wie "AAPL · 5m" oder "AAPL 5m" auf das Symbol kürzen.
  return text.split(/\s|·/)[0].replace(/[^A-Z0-9.\-]/g, '');
}

function parseTime(value) {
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

function errorText(value) {
  if (!value) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'object') return String(value.message || value.error || '').trim();
  return String(value);
}

function normalizeOp(value, fallback = 'above') {
  const text = String(value == null ? '' : value).trim().toLowerCase();
  if (['above', 'over', '>', '>=', 'up', 'long', 'bullish'].includes(text)) return 'above';
  if (['below', 'under', '<', '<=', 'down', 'short', 'bearish'].includes(text)) return 'below';
  return fallback;
}

function normalizeDirection(value) {
  const text = String(value == null ? '' : value).trim().toLowerCase();
  if (['up', 'above', 'over', 'high', 'rise', 'bullish', 'long', '>', '>='].includes(text)) return 'up';
  if (['down', 'below', 'under', 'low', 'fall', 'bearish', 'short', '<', '<='].includes(text)) return 'down';
  return '';
}

export function normalizeAlertCondition(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const type = String(raw.type || raw.kind || '').trim().toLowerCase();
  if (!type) return null;
  const out = { ...raw, type };
  if (type === 'price') {
    out.op = normalizeOp(raw.op ?? raw.operator ?? raw.direction ?? raw.direction_op, 'above');
    const value = finiteNumber(raw.value ?? raw.threshold ?? raw.price);
    if (value !== null) out.value = value;
  }
  return out;
}

export function normalizeAlertRule(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const idRaw = raw.id ?? raw.ruleId ?? raw.rule_id;
  const id = idRaw == null ? '' : String(idRaw).trim();
  if (!id) return null;
  const conditions = (Array.isArray(raw.conditions) ? raw.conditions : [])
    .map(normalizeAlertCondition)
    .filter(Boolean);
  const trigger = raw.trigger && typeof raw.trigger === 'object' ? raw.trigger : {};
  const statusRaw = String(raw.status || raw.state || '').trim().toLowerCase();
  const enabled = raw.enabled !== false && raw.active !== false
    && !['disabled', 'paused', 'inactive', 'off'].includes(statusRaw);
  const lastError = errorText(raw.lastError ?? raw.last_error ?? raw.error ?? raw.lastErrorReason);
  const triggered = raw.triggered === true || raw.armed === false || raw.rearmRequired === true
    || raw.rearm_required === true || ['triggered', 'ausgelöst', 'fired'].includes(statusRaw);
  const channels = normalizeChannels(raw.channels);
  const pollRaw = raw.pollSeconds ?? raw.poll_seconds ?? raw.pollIntervalSeconds ?? raw.intervalSeconds;
  const pollSeconds = finiteNumber(pollRaw);
  const maxStaleness = finiteNumber(trigger.maxStalenessSeconds ?? trigger.max_staleness_seconds
    ?? raw.maxStalenessSeconds);
  return {
    ...raw,
    id,
    name: String(raw.name || id).trim() || id,
    symbol: normalizeSymbol(raw.symbol),
    timeframe: String(raw.timeframe || raw.interval || '').trim(),
    enabled,
    conditions,
    logic: String(raw.logic ?? raw.match ?? raw.combine ?? raw.operator ?? 'all').toLowerCase() === 'any'
      ? 'any' : 'all',
    trigger: {
      cooldownSeconds: finiteNumber(trigger.cooldownSeconds ?? trigger.cooldown_seconds
        ?? raw.cooldownSeconds ?? raw.cooldown) ?? 0,
      rearm: String(trigger.rearm ?? raw.rearm ?? 'auto').toLowerCase() === 'manual' ? 'manual' : 'auto',
      ...(maxStaleness !== null ? { maxStalenessSeconds: maxStaleness } : {}),
    },
    channels,
    pollSeconds: pollSeconds === null ? null : pollSeconds,
    lastCheck: parseTime(raw.lastCheck ?? raw.lastCheckAt ?? raw.checkedAt ?? raw.lastChecked),
    lastError,
    triggered,
    status: lastError ? 'error'
      : !enabled ? 'paused'
        : triggered ? 'triggered' : 'active',
  };
}

function normalizeChannels(raw) {
  if (Array.isArray(raw)) {
    const set = new Set(raw.map((v) => String(v).toLowerCase()));
    return {
      ui: set.has('ui'), chart: set.has('chart'), log: set.has('log'), telegram: set.has('telegram'),
    };
  }
  if (raw && typeof raw === 'object') {
    return {
      ui: raw.ui !== false,
      chart: raw.chart !== false,
      log: raw.log !== false,
      telegram: raw.telegram === true,
    };
  }
  return { ui: true, chart: true, log: true, telegram: false };
}

export function normalizeAlertRules(raw) {
  let list = raw;
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    list = raw.alerts ?? raw.rules ?? raw.items ?? [];
  }
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const item of list) {
    const rule = normalizeAlertRule(item);
    if (!rule || seen.has(rule.id)) continue;
    seen.add(rule.id);
    out.push(rule);
  }
  return out;
}

function parseEventTime(raw) {
  // Bevorzugt ms/ISO-Felder; das Vertragsfeld `ts` ist ein Unix-Zeitstempel in Sekunden.
  const direct = raw.time ?? raw.timestamp ?? raw.at ?? raw.triggeredAt ?? raw.triggered_at
    ?? raw.createdAt ?? raw.created_at ?? raw.trigger_time;
  if (direct !== null && direct !== undefined && direct !== '') return parseTime(direct);
  const ts = finiteNumber(raw.ts);
  if (ts === null) return null;
  return Math.round(ts < 1e12 ? ts * 1000 : ts);
}

export function normalizeAlertEvent(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rawId = raw.id ?? raw.eventId ?? raw.event_id;
  const id = rawId == null ? '' : String(rawId).trim();
  if (!id) return null;
  const rule = raw.rule && typeof raw.rule === 'object' ? raw.rule : {};
  const conditionRaw = raw.condition ?? raw.triggerCondition ?? raw.trigger_condition ?? {};
  const condition = conditionRaw && typeof conditionRaw === 'object' ? conditionRaw : {};
  const directionRaw = raw.direction ?? raw.dir ?? raw.op ?? condition.op
    ?? condition.direction ?? raw.side;
  let direction = normalizeDirection(directionRaw);
  if (!direction) {
    const threshold = finiteNumber(raw.threshold ?? condition.value ?? condition.threshold);
    const price = finiteNumber(raw.price);
    if (threshold !== null && price !== null) direction = price >= threshold ? 'up' : 'down';
  }
  const price = finiteNumber(raw.price ?? raw.currentPrice ?? raw.current_price ?? raw.value);
  const channelsRaw = raw.channels ?? raw.channelStatus ?? raw.channel_status ?? {};
  const channelStatus = {};
  if (Array.isArray(channelsRaw)) {
    for (const item of channelsRaw) {
      if (item && typeof item === 'object') {
        const key = String(item.channel || item.name || '').toLowerCase();
        if (key) channelStatus[key] = item.ok === false ? 'error' : (item.status || 'ok');
      } else {
        const key = String(item || '').toLowerCase();
        if (key) channelStatus[key] = 'ok';
      }
    }
  } else if (channelsRaw && typeof channelsRaw === 'object') {
    for (const [key, value] of Object.entries(channelsRaw)) {
      channelStatus[String(key).toLowerCase()] = value && typeof value === 'object'
        ? (value.ok === false ? 'error' : (value.status || 'ok'))
        : value;
    }
  }
  const conditionText = typeof conditionRaw === 'string'
    ? conditionRaw
    : String(raw.conditionSummary ?? raw.condition_summary ?? condition.summary
      ?? condition.type ?? '');
  return {
    ...raw,
    id,
    ruleId: String(raw.ruleId ?? raw.rule_id ?? raw.alertId ?? raw.alert_id ?? rule.id ?? '').trim(),
    ruleName: String(raw.ruleName ?? raw.rule_name ?? raw.name ?? rule.name ?? '').trim(),
    symbol: normalizeSymbol(raw.symbol ?? rule.symbol),
    price,
    time: parseEventTime(raw),
    direction,
    condition: conditionText,
    channels: channelStatus,
    acknowledged: raw.acknowledged === true || raw.acked === true,
  };
}

export function normalizeAlertEvents(raw) {
  let list = raw;
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    list = raw.events ?? raw.items ?? [];
  }
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const item of list) {
    const event = normalizeAlertEvent(item);
    if (!event || seen.has(event.id)) continue;
    seen.add(event.id);
    out.push(event);
  }
  return out;
}

export function collectAlertThresholds(rules, symbol) {
  const wanted = normalizeSymbol(symbol);
  const list = Array.isArray(rules) ? rules : normalizeAlertRules(rules);
  const out = [];
  if (!wanted) return out;
  let colorIndex = 0;
  for (const item of list) {
    const rule = normalizeAlertRule(item) || item;
    if (!rule || !rule.id || !rule.enabled) continue;
    if (normalizeSymbol(rule.symbol) !== wanted) continue;
    const conditions = Array.isArray(rule.conditions) ? rule.conditions : [];
    for (const cond of conditions) {
      if (!cond || cond.type !== 'price') continue;
      const price = finiteNumber(cond.value ?? cond.threshold ?? cond.price);
      if (price === null) continue;
      const op = normalizeOp(cond.op ?? cond.operator ?? cond.direction, 'above');
      const color = ALERT_LINE_COLORS[colorIndex % ALERT_LINE_COLORS.length];
      colorIndex += 1;
      const opLabel = op === 'above' ? 'über' : 'unter';
      out.push({
        key: `${rule.id}:${cond.id || out.length}`,
        ruleId: rule.id,
        ruleName: rule.name || rule.id,
        symbol: rule.symbol,
        price,
        op,
        color,
        label: `${rule.name || rule.id} · ${opLabel} ${formatPrice(price)}`,
      });
    }
  }
  return out;
}

function formatPrice(value) {
  const n = finiteNumber(value);
  if (n === null) return '–';
  if (Math.abs(n) >= 1000) return n.toLocaleString('de-DE', { maximumFractionDigits: 2 });
  return n.toFixed(Math.abs(n) < 1 ? 4 : 2).replace(/\.?0+$/, '');
}

export function collectAlertMarkers(rules, events, symbol, options = {}) {
  const wanted = normalizeSymbol(symbol);
  const normalizedRules = Array.isArray(rules) ? rules.map((r) => normalizeAlertRule(r)).filter(Boolean) : [];
  const ruleMap = new Map(normalizedRules.map((r) => [r.id, r]));
  const rulesLoaded = options.rulesLoaded === true || normalizedRules.length > 0;
  const hidden = options.hiddenRuleIds instanceof Set ? options.hiddenRuleIds : new Set();
  const out = [];
  if (!wanted) return out;
  for (const raw of Array.isArray(events) ? events : normalizeAlertEvents(events)) {
    const event = normalizeAlertEvent(raw);
    if (!event || !event.symbol || event.symbol !== wanted) continue;
    if (event.ruleId && hidden.has(event.ruleId)) continue;
    const rule = event.ruleId ? ruleMap.get(event.ruleId) : null;
    if (rulesLoaded) {
      // Nach dem Laden der Regeln gilt die Regel als Quelle: gelöschte oder
      // deaktivierte Regeln entfernen auch ihre Marker.
      if (!rule || !rule.enabled) continue;
    }
    if (event.time === null || event.price === null) continue;
    out.push({
      key: event.id,
      id: event.id,
      ruleId: event.ruleId,
      ruleName: event.ruleName || (rule && rule.name) || event.ruleId || 'Alarm',
      symbol: event.symbol,
      time: event.time,
      price: event.price,
      direction: event.direction || 'up',
      color: event.direction === 'down' ? SELL_COLOR : BUY_COLOR,
      event,
    });
  }
  return out;
}

function viewCenterTime(view) {
  const candidates = [view.timeStart, view.timeFrom, view.start, view.t0, view.centerTime,
    view.timeMin, view.minTime];
  for (const value of candidates) {
    const n = finiteNumber(value);
    if (n !== null) return n;
  }
  if (Array.isArray(view.timeRange) && view.timeRange.length === 2) {
    const a = finiteNumber(view.timeRange[0]);
    const b = finiteNumber(view.timeRange[1]);
    if (a !== null && b !== null) return (a + b) / 2;
  }
  return 0;
}

function clipPriceArea(ctx, view) {
  const top = Number.isFinite(view.top) ? view.top : 0;
  const bottom = Number.isFinite(view.bottom)
    ? view.bottom : (ctx.canvas ? ctx.canvas.height : 10000);
  if (typeof ctx.beginPath === 'function' && typeof ctx.rect === 'function' && typeof ctx.clip === 'function') {
    ctx.beginPath();
    ctx.rect(0, top, view.width, bottom - top);
    ctx.clip();
  }
  return { top, bottom };
}

export function drawAlertThresholds(ctx, view, thresholds) {
  if (!ctx || !view || typeof view.project !== 'function' || !Array.isArray(thresholds)) return 0;
  const list = thresholds.filter((t) => t && Number.isFinite(t.price));
  if (!list.length) return 0;
  const center = viewCenterTime(view);
  const { top, bottom } = clipPriceArea(ctx, view);
  const labelRows = [];
  let drawn = 0;
  ctx.save();
  for (const line of list) {
    const p = view.project([center, line.price]);
    if (!p || !Number.isFinite(p.y)) continue;
    if (p.y < top - 1 || p.y > bottom + 1) continue;
    const color = line.color || ALERT_LINE_COLORS[0];
    ctx.save();
    if (typeof ctx.setLineDash === 'function') ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(5, 8, 14, 0.72)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(0, p.y);
    ctx.lineTo(view.width, p.y);
    ctx.stroke();

    if (typeof ctx.setLineDash === 'function') ctx.setLineDash([6, 4]);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, p.y);
    ctx.lineTo(view.width, p.y);
    ctx.stroke();
    if (typeof ctx.setLineDash === 'function') ctx.setLineDash([]);

    const label = line.label || `${line.ruleName || ''} · ${formatPrice(line.price)}`;
    ctx.font = '600 9.5px ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
    const tw = typeof ctx.measureText === 'function'
      ? Number(ctx.measureText(label).width) || label.length * 5.4 : label.length * 5.4;
    const bw = Math.min(view.width - 8, tw + 12);
    const bh = 15;
    const bx = Math.max(4, view.width - bw - 4);
    let by = Math.max(top + 2, Math.min(bottom - bh - 2, p.y - bh / 2));
    for (const used of labelRows) {
      if (by < used + bh + 2 && by + bh + 2 > used) by = used + bh + 2;
    }
    by = Math.min(Math.max(top + 2, by), Math.max(top + 2, bottom - bh - 2));
    labelRows.push(by);
    ctx.fillStyle = 'rgba(8, 12, 20, 0.92)';
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') ctx.roundRect(bx, by, bw, bh, 3);
    else ctx.rect(bx, by, bw, bh);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const clipped = label.length > 42 ? label.slice(0, 40) + '…' : label;
    ctx.fillText(clipped, bx + 5, by + bh / 2 + 0.5);
    ctx.restore();
    drawn += 1;
  }
  ctx.restore();
  return drawn;
}

export function drawAlertMarkers(ctx, view, markers) {
  if (!ctx || !view || typeof view.project !== 'function' || !Array.isArray(markers)) return 0;
  const list = markers.filter((m) => m && Number.isFinite(m.time) && Number.isFinite(m.price));
  if (!list.length) return 0;
  const { top, bottom } = clipPriceArea(ctx, view);
  let drawn = 0;
  const edgeRows = { left: 0, right: 0 };
  ctx.save();
  for (const marker of list) {
    const p = view.project([marker.time, marker.price]);
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    const up = marker.direction !== 'down';
    const color = marker.color || (up ? BUY_COLOR : SELL_COLOR);
    if (p.x < -6 || p.x > view.width + 6) {
      // Signal außerhalb des geladenen Zeitfensters: sichtbarer Randhinweis.
      const side = p.x < 0 ? 'left' : 'right';
      const row = edgeRows[side];
      edgeRows[side] += 1;
      const text = `${marker.ruleName || marker.ruleId || 'Alarm'} ${formatPrice(marker.price)} ${up ? '↑' : '↓'}`;
      ctx.font = '600 9px ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
      const tw = typeof ctx.measureText === 'function'
        ? Number(ctx.measureText(text).width) || text.length * 5.2 : text.length * 5.2;
      const bw = Math.min(view.width - 10, tw + 14);
      const bh = 15;
      const bx = side === 'left' ? 4 : Math.max(4, view.width - bw - 4);
      const by = Math.min(bottom - bh - 4, top + 4 + row * (bh + 3));
      ctx.save();
      ctx.fillStyle = 'rgba(8, 12, 20, 0.92)';
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') ctx.roundRect(bx, by, bw, bh, 3);
      else ctx.rect(bx, by, bw, bh);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText((side === 'left' ? '◀ ' : '') + text + (side === 'right' ? ' ▶' : ''), bx + 5, by + bh / 2 + 0.5);
      ctx.restore();
      drawn += 1;
      continue;
    }
    if (p.y < top - 12 || p.y > bottom + 12) continue;
    ctx.save();
    const tip = p.y + (up ? -8 : 8);
    const base = p.y + (up ? -19 : 19);
    ctx.beginPath();
    ctx.moveTo(p.x, tip);
    ctx.lineTo(p.x - 6, base);
    ctx.lineTo(p.x + 6, base);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = 'rgba(8, 12, 20, 0.85)';
    ctx.lineWidth = 1;
    ctx.stroke();

    const label = `${marker.ruleName || 'Alarm'} · ${formatPrice(marker.price)}`;
    ctx.font = '600 9px ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
    const tw = typeof ctx.measureText === 'function'
      ? Number(ctx.measureText(label).width) || label.length * 5.2 : label.length * 5.2;
    const bw = Math.min(view.width - 8, tw + 8);
    const bh = 13;
    const bx = Math.max(2, Math.min(view.width - bw - 2, p.x - bw / 2));
    const by = up ? base - bh - 3 : base + 3;
    ctx.fillStyle = up ? 'rgba(20, 83, 45, 0.9)' : 'rgba(127, 29, 29, 0.9)';
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') ctx.roundRect(bx, by, bw, bh, 3);
    else ctx.rect(bx, by, bw, bh);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const clipped = label.length > 36 ? label.slice(0, 34) + '…' : label;
    ctx.fillText(clipped, bx + bw / 2, by + bh / 2 + 0.5);
    ctx.restore();
    drawn += 1;
  }
  ctx.restore();
  return drawn;
}

export function buildAlertOverlayModel(rules, events, symbol, options = {}) {
  const normalizedRules = normalizeAlertRules(rules);
  const normalizedEvents = normalizeAlertEvents(events);
  return {
    thresholds: collectAlertThresholds(normalizedRules, symbol),
    markers: collectAlertMarkers(normalizedRules, normalizedEvents, symbol, {
      rulesLoaded: options.rulesLoaded === true || normalizedRules.length > 0,
      hiddenRuleIds: options.hiddenRuleIds,
    }),
  };
}

export function installAlertOverlay({
  chart,
  container,
  getSymbol = () => '',
  initialRules = [],
  initialEvents = [],
  onRedraw = null,
} = {}) {
  let rules = normalizeAlertRules(initialRules);
  let events = normalizeAlertEvents(initialEvents);
  let rulesLoaded = Array.isArray(initialRules) && initialRules.length > 0;
  let symbol = normalizeSymbol(typeof getSymbol === 'function' ? getSymbol() : getSymbol);
  const hiddenRuleIds = new Set();
  let disposed = false;
  let raf = 0;
  let disposeOverlay = null;

  function requestRedraw() {
    if (disposed || raf) return;
    const run = () => {
      raf = 0;
      if (disposed) return;
      if (typeof onRedraw === 'function') {
        try { onRedraw(); } catch (_) { /* ignore */ }
      }
      try {
        const p = chart && typeof chart.applyOptions === 'function'
          ? chart.applyOptions({ appearance: {} }) : null;
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch (_) { /* ignore */ }
    };
    if (typeof requestAnimationFrame === 'function') raf = requestAnimationFrame(run);
    else raf = setTimeout(run, 0);
  }

  function currentThresholds() {
    return collectAlertThresholds(rules, symbol);
  }

  function currentMarkers() {
    return collectAlertMarkers(rules, events, symbol, { rulesLoaded, hiddenRuleIds });
  }

  function draw(ctx, view) {
    if (disposed) return [];
    drawAlertThresholds(ctx, view, currentThresholds());
    drawAlertMarkers(ctx, view, currentMarkers());
    return [];
  }

  try {
    if (chart && chart.plugins && typeof chart.plugins.use === 'function') {
      disposeOverlay = chart.plugins.use({
        id: 'alert-overlay',
        setup(api) {
          if (api && typeof api.addOverlay === 'function') api.addOverlay({ draw });
          return () => {};
        },
      });
    }
  } catch (err) {
    try { console.warn('[alert-overlay] plugin', err); } catch (_) { /* ignore */ }
  }

  function setRules(list) {
    rules = normalizeAlertRules(list);
    rulesLoaded = true;
    for (const rule of rules) {
      if (rule.enabled) hiddenRuleIds.delete(rule.id);
    }
    requestRedraw();
    return rules.map((r) => ({ ...r }));
  }

  function setEvents(list) {
    events = normalizeAlertEvents(list);
    requestRedraw();
    return events.map((e) => ({ ...e }));
  }

  function upsertEvent(event) {
    const clean = normalizeAlertEvent(event);
    if (!clean) return null;
    const idx = events.findIndex((item) => item.id === clean.id);
    if (idx >= 0) events[idx] = clean;
    else events = [...events, clean];
    requestRedraw();
    return clean;
  }

  function removeRule(id) {
    const key = String(id == null ? '' : id);
    if (key) hiddenRuleIds.add(key);
    rules = rules.filter((r) => r.id !== key);
    events = events.filter((e) => e.ruleId !== key);
    requestRedraw();
    return true;
  }

  function clearRuleEvents(id) {
    const key = String(id == null ? '' : id);
    events = events.filter((e) => e.ruleId !== key);
    requestRedraw();
  }

  function setSymbol(next) {
    symbol = normalizeSymbol(next);
    requestRedraw();
    return symbol;
  }

  return {
    setRules,
    getRules: () => rules.map((r) => ({ ...r })),
    setEvents,
    getEvents: () => events.map((e) => ({ ...e })),
    upsertEvent,
    addEvent: upsertEvent,
    removeRule,
    clearRuleEvents,
    setSymbol,
    getSymbol: () => symbol,
    getThresholds: currentThresholds,
    getMarkers: currentMarkers,
    requestRedraw,
    draw,
    dispose() {
      disposed = true;
      if (raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf);
      if (disposeOverlay && typeof disposeOverlay.dispose === 'function') {
        try { disposeOverlay.dispose(); } catch (_) { /* ignore */ }
      }
    },
  };
}
