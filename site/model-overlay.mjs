// Modell-Overlay (A24): wendet Modellausgaben direkt auf den bestehenden Chart an.
// Kein neues Dataset, keine Änderung an site/datasets/manifest.json. Der bestehende Chart
// erhält Modell-Indikatoren (Wahrscheinlichkeiten/Werte + Signale) und sichtbare
// Signal-Marker im Preis-Pane; die Anwendung wird im Workspace-State gespeichert.

export const MAX_MODEL_OVERLAYS = 16;
const MODEL_ID_RE = /^[a-z][a-z0-9_-]{2,63}$/;

function finiteNumber(value) {
  if (typeof value === 'boolean' || value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function normalizeModelOverlayParams(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  const threshold = finiteNumber(raw.threshold);
  if (threshold !== null && threshold >= 0 && threshold <= 1) out.threshold = threshold;
  const cooldown = finiteNumber(raw.cooldown_bars);
  if (cooldown !== null && Number.isInteger(cooldown) && cooldown >= 0 && cooldown <= 1000) {
    out.cooldown_bars = cooldown;
  }
  return out;
}

export function normalizeModelOverlays(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const item of raw.slice(0, MAX_MODEL_OVERLAYS)) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const modelId = String(item.modelId || '').trim();
    if (!MODEL_ID_RE.test(modelId) || seen.has(modelId)) continue;
    seen.add(modelId);
    out.push({ modelId, params: normalizeModelOverlayParams(item.params) });
  }
  return out;
}

// Baut aus einem Bundle-/Modell-Indikator (JSON, inkl. values) eine Lumen-Registrierung.
export function bundleIndicatorDef(ind) {
  const sourceOutputs = Array.isArray(ind.outputs) ? ind.outputs : [];
  const valueMap = new Map(sourceOutputs.map((o) => [
    o.key, Array.isArray(o.values) ? o.values : [],
  ]));
  const outputs = sourceOutputs.map((o) => ({
    key: o.key,
    label: o.label || o.key,
    style: o.style || 'line',
    color: o.color || '#60a5fa',
  }));
  const def = {
    id: ind.id,
    name: ind.name || ind.id,
    shortName: ind.shortName || ind.name || ind.id,
    category: ind.category || 'Modell',
    description: ind.description || 'Aus RHCharting Model Package importierte Datenreihe.',
    pane: ind.pane === 'separate' ? 'separate' : 'overlay',
    inputs: [],
    outputs,
    precision: Number.isInteger(ind.precision) ? ind.precision : 2,
    compute(ctx) {
      const n = ctx.length;
      const res = {};
      for (const o of outputs) {
        const vals = valueMap.get(o.key) || [];
        const arr = new Array(n);
        for (let i = 0; i < n; i++) {
          const v = vals[i];
          arr[i] = (v == null || !Number.isFinite(Number(v))) ? NaN : Number(v);
        }
        res[o.key] = arr;
      }
      return res;
    },
  };
  if (Array.isArray(ind.levels) && ind.levels.length) def.levels = ind.levels;
  if (ind.range && Number.isFinite(Number(ind.range.min)) && Number.isFinite(Number(ind.range.max))) {
    def.range = { min: Number(ind.range.min), max: Number(ind.range.max) };
  }
  return def;
}

export async function applyModelOverlay({
  modelId, params = {}, datasetId = '',
  fetchImpl = (url, opts) => fetch(url, opts),
} = {}) {
  if (!MODEL_ID_RE.test(String(modelId || ''))) throw new Error('Ungültige Modell-ID');
  const res = await fetchImpl(`/api/models/${encodeURIComponent(modelId)}/apply`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ datasetId, params: normalizeModelOverlayParams(params) }),
  });
  let data = {};
  try { data = await res.json(); } catch (_) { data = {}; }
  if (!res || !res.ok || data.ok === false) {
    throw new Error(data.error || `HTTP ${res ? res.status : '?'}`);
  }
  if (!Array.isArray(data.indicators)) data.indicators = [];
  if (!Array.isArray(data.signals)) data.signals = [];
  return data;
}

// Lädt gespeicherte Modell-Anwendungen vor dem Chart-Mount (Indikatoren rechtzeitig
// registrieren, damit Lumen gespeicherte Indikator-Zeilen wiederherstellen kann).
export async function fetchAppliedOverlays({
  overlays = [], datasetId = '',
  fetchImpl = (url, opts) => fetch(url, opts),
  warn = (msg, err) => { try { console.warn(msg, err); } catch (_) { /* ignore */ } },
} = {}) {
  const list = normalizeModelOverlays(overlays);
  const results = [];
  for (const ov of list) {
    try {
      results.push(await applyModelOverlay({
        modelId: ov.modelId, params: ov.params, datasetId, fetchImpl,
      }));
    } catch (err) {
      warn('[model-overlay] Wiederherstellung fehlgeschlagen', { modelId: ov.modelId, error: err });
    }
  }
  return results;
}

function normalizeSignals(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const item of raw.slice(0, 20000)) {
    if (!item || typeof item !== 'object') continue;
    const time = finiteNumber(item.time);
    const price = finiteNumber(item.price);
    if (time === null || price === null) continue;
    const kind = item.kind === 'high' ? 'high' : 'low';
    const marker = { time: Math.round(time), price, kind, signal: kind === 'high' ? -1 : 1 };
    const conf = finiteNumber(item.confidence);
    if (conf !== null) marker.confidence = conf;
    out.push(marker);
  }
  return out;
}

// Zeichnet Signal-Marker (Dreieck + Kurzlabel) im Preis-Pane.
export function drawSignalMarkers(ctx, view, markers) {
  if (!ctx || !view || typeof view.project !== 'function' || !Array.isArray(markers)) return 0;
  const top = Number.isFinite(view.top) ? view.top : 0;
  const bottom = Number.isFinite(view.bottom) ? view.bottom : (ctx.canvas ? ctx.canvas.height : 10000);
  let drawn = 0;
  ctx.save();
  if (typeof ctx.beginPath === 'function' && typeof ctx.rect === 'function' && typeof ctx.clip === 'function') {
    ctx.beginPath();
    ctx.rect(0, top, view.width, bottom - top);
    ctx.clip();
  }
  for (const m of markers) {
    if (!m || !Number.isFinite(m.time) || !Number.isFinite(m.price)) continue;
    const p = view.project([m.time, m.price]);
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    if (p.x < -16 || p.x > view.width + 16) continue;
    const high = m.kind === 'high';
    const color = high ? '#fb7185' : '#4ade80';
    const x = p.x;
    const tipY = p.y + (high ? -7 : 7);
    const baseY = p.y + (high ? -18 : 18);
    ctx.beginPath();
    ctx.moveTo(x, tipY);
    ctx.lineTo(x - 6, baseY);
    ctx.lineTo(x + 6, baseY);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = 'rgba(8,12,20,0.85)';
    ctx.lineWidth = 1;
    ctx.stroke();

    const label = high ? 'Hoch' : 'Tief';
    ctx.font = '600 9px ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
    const tw = typeof ctx.measureText === 'function' ? Number(ctx.measureText(label).width) || label.length * 5 : label.length * 5;
    const bw = tw + 8;
    const bh = 13;
    const bx = Math.max(2, Math.min(view.width - bw - 2, x - bw / 2));
    const by = high ? baseY - bh - 3 : baseY + 3;
    ctx.fillStyle = high ? 'rgba(127,29,29,0.88)' : 'rgba(20,83,45,0.88)';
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
    ctx.fillText(label, bx + bw / 2, by + bh / 2 + 0.5);
    drawn += 1;
  }
  ctx.restore();
  return drawn;
}

export function createModelOverlayController({
  chart,
  registerIndicator = () => {},
  unregisterIndicator = () => {},
  fetchImpl = (url, opts) => fetch(url, opts),
  getDatasetId = () => '',
  getOverlays = () => [],
  setOverlays = () => {},
  onChange = () => {},
} = {}) {
  const active = new Map();
  let disposed = false;
  let redrawTimer = 0;
  let disposeOverlay = null;

  function requestRedraw() {
    if (disposed || redrawTimer) return;
    const run = () => {
      redrawTimer = 0;
      if (disposed) return;
      try {
        const p = chart && typeof chart.applyOptions === 'function'
          ? chart.applyOptions({ appearance: {} }) : null;
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch (_) { /* ignore */ }
    };
    if (typeof requestAnimationFrame === 'function') redrawTimer = requestAnimationFrame(run);
    else redrawTimer = setTimeout(run, 0);
  }

  function collectMarkers() {
    const out = [];
    for (const entry of active.values()) {
      for (const marker of entry.signals) out.push(marker);
    }
    return out;
  }

  function draw(ctx, view) {
    if (disposed) return [];
    drawSignalMarkers(ctx, view, collectMarkers());
    return [];
  }

  try {
    if (chart && chart.plugins && typeof chart.plugins.use === 'function') {
      disposeOverlay = chart.plugins.use({
        id: 'model-signals',
        setup(api) {
          if (api && typeof api.addOverlay === 'function') api.addOverlay({ draw });
          return () => {};
        },
      });
    }
  } catch (err) {
    try { console.warn('[model-overlay] plugin', err); } catch (_) { /* ignore */ }
  }

  function indicatorList() {
    try {
      return chart && chart.indicators && typeof chart.indicators.list === 'function'
        ? (chart.indicators.list() || []) : [];
    } catch (_) { return []; }
  }

  function hasIndicator(id) {
    return indicatorList().some((row) => row && row.id === id);
  }

  function removeIndicators(ids) {
    for (const id of ids || []) {
      try {
        if (hasIndicator(id)) chart.indicators.remove(id);
      } catch (_) { /* ignore */ }
      try { unregisterIndicator(id); } catch (_) { /* ignore */ }
    }
  }

  function deactivate(modelId, { removeIndicators: drop = true } = {}) {
    const entry = active.get(modelId);
    if (!entry) return false;
    if (drop) removeIndicators(entry.indicatorIds);
    active.delete(modelId);
    requestRedraw();
    return true;
  }

  function registerAndAdd(ind, { replace }) {
    const id = String(ind.id || '');
    if (!id) return null;
    const exists = hasIndicator(id);
    if (replace && exists) {
      try { chart.indicators.remove(id); } catch (_) { /* ignore */ }
    } else if (exists) {
      return id;
    }
    try { unregisterIndicator(id); } catch (_) { /* ignore */ }
    registerIndicator(bundleIndicatorDef(ind));
    try { chart.indicators.add(id, {}); } catch (_) { /* ignore */ }
    return id;
  }

  function writeOverlays(modelId, params) {
    const existing = normalizeModelOverlays(getOverlays());
    const without = existing.filter((item) => item.modelId !== modelId);
    const next = normalizeModelOverlays([
      ...without, { modelId, params: normalizeModelOverlayParams(params) },
    ]);
    setOverlays(next);
  }

  function activateResult(res, { persist = true, replace = true } = {}) {
    if (!res || typeof res !== 'object') throw new Error('Ungültige Modell-Antwort');
    const modelId = String(res.modelId || '');
    if (!MODEL_ID_RE.test(modelId)) throw new Error('Ungültige Modell-ID');
    if (active.has(modelId)) deactivate(modelId, { removeIndicators: true });
    const indicatorIds = [];
    const indicators = Array.isArray(res.indicators) ? res.indicators : [];
    for (const ind of indicators) {
      if (!ind || typeof ind !== 'object') continue;
      const id = registerAndAdd(ind, { replace });
      if (id) indicatorIds.push(id);
    }
    const signals = normalizeSignals(res.signals);
    active.set(modelId, {
      modelId,
      modelVersion: res.modelVersion || '',
      params: normalizeModelOverlayParams(res.params),
      summary: res.summary && typeof res.summary === 'object' ? res.summary : {},
      indicatorIds,
      signals,
    });
    if (persist) writeOverlays(modelId, res.params);
    requestRedraw();
    try { onChange(getAppliedIds()); } catch (_) { /* ignore */ }
    return {
      modelId,
      modelVersion: res.modelVersion || '',
      indicatorIds,
      signalCount: signals.length,
      summary: active.get(modelId).summary,
    };
  }

  async function applyModel(modelId, params = {}) {
    const datasetId = String(getDatasetId() || '');
    if (!datasetId) throw new Error('Kein Dataset ausgewählt');
    const res = await applyModelOverlay({
      modelId, params, datasetId, fetchImpl,
    });
    return activateResult(res, { persist: true, replace: true });
  }

  function removeModel(modelId) {
    deactivate(modelId, { removeIndicators: true });
    const next = normalizeModelOverlays(getOverlays()).filter((item) => item.modelId !== modelId);
    setOverlays(next);
    try { onChange(getAppliedIds()); } catch (_) { /* ignore */ }
    return { modelId, removed: true };
  }

  function getAppliedIds() {
    return [...active.keys()];
  }

  function isApplied(modelId) {
    return active.has(modelId);
  }

  function getActive() {
    return [...active.values()].map((entry) => ({
      modelId: entry.modelId,
      modelVersion: entry.modelVersion,
      params: { ...entry.params },
      summary: { ...entry.summary },
      indicatorIds: [...entry.indicatorIds],
      signalCount: entry.signals.length,
    }));
  }

  function dispose() {
    disposed = true;
    if (redrawTimer && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(redrawTimer);
    try { disposeOverlay && disposeOverlay.dispose && disposeOverlay.dispose(); } catch (_) { /* ignore */ }
    active.clear();
  }

  return {
    activateResult, applyModel, removeModel, deactivate,
    getAppliedIds, isApplied, getActive, requestRedraw, dispose,
  };
}
