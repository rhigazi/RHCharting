// Pine-Studio UI-Controller (A22) – DOM-unabhängig testbar.
// Liste/Lesen/Speichern über /api/pine/*, Testen über /api/agent/pine,
// Parameter-Sweep über /api/agent/pine/sweep[/load].

export const PINE_NAME_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/;
export const MAX_SWEEP_RUNS = 30;
export const NEW_SCRIPT_TEMPLATE = '//@version=5\nstrategy("Mein Skript", overlay=true)\nplot(close, "Close")\n';

export function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function normalizePineName(raw) {
  let text = String(raw == null ? '' : raw).trim();
  if (text.endsWith('.pine')) text = text.slice(0, -5);
  return text;
}

export function validatePineName(raw) {
  const slug = normalizePineName(raw);
  if (!slug) {
    return { ok: false, name: '', error: 'Dateiname fehlt (Slug: a-z, 0-9, _ und -)' };
  }
  if (!PINE_NAME_RE.test(slug)) {
    return {
      ok: false,
      name: slug,
      error: 'Ungültiger Name: Slug aus a-z, 0-9, _ und - verwenden (max. 64 Zeichen)',
    };
  }
  return { ok: true, name: slug, error: '' };
}

export function errorText(error, status) {
  if (error && typeof error === 'object') {
    if (error.message) return `${error.code ? error.code + ': ' : ''}${error.message}`;
    if (error.error && error.error.message) {
      const inner = error.error;
      return `${inner.code ? inner.code + ': ' : ''}${inner.message}`;
    }
  }
  if (typeof error === 'string' && error) return error;
  return status ? `HTTP ${status}` : 'Unbekannter Fehler';
}

function shortTime(iso) {
  const text = String(iso || '');
  if (!text) return '';
  return text.replace('T', ' ').replace(/Z$/, '');
}

function fmtNum(value, digits = 2) {
  if (value == null || value === '' || !Number.isFinite(Number(value))) return '–';
  const number = Number(value);
  return number.toFixed(digits);
}

export function renderPineFiles(files, activeName = '') {
  const list = Array.isArray(files) ? files : [];
  if (!list.length) {
    return '<div class="pine-empty muted">Noch keine Pine-Skripte unter pine/.</div>';
  }
  return list.map((file) => {
    const name = String((file && (file.name || file.fileName)) || '').replace(/\.pine$/, '');
    const fileName = (file && file.fileName) || (name ? name + '.pine' : '');
    const parts = [];
    if (file && file.kind) parts.push(file.kind);
    if (file && file.title) parts.push(file.title);
    if (file && file.modified) parts.push(shortTime(file.modified));
    const meta = parts.map((p) => escapeHtml(p)).join(' · ');
    const active = name && name === activeName ? ' active' : '';
    return `<button type="button" class="pine-file${active}" data-pine-file="${escapeHtml(name)}" title="${escapeHtml(fileName)}">`
      + `<span class="pine-file-name">${escapeHtml(fileName)}</span>`
      + `<span class="pine-file-meta">${meta}</span></button>`;
  }).join('');
}

export function renderPineRunResult(result) {
  const body = result && typeof result === 'object' ? result : {};
  const perf = body.metrics && typeof body.metrics === 'object'
    ? body.metrics
    : (body.performance && typeof body.performance === 'object' ? body.performance : {});
  const trades = body.trades == null ? '–' : String(body.trades);
  const plots = Array.isArray(body.plots) ? body.plots : [];
  const cards = [
    ['Netto %', fmtNum(perf.net_profit_percent)],
    ['Netto', fmtNum(perf.net_profit)],
    ['Trades', trades],
    ['Winrate %', fmtNum(perf.win_rate)],
    ['Profit-Faktor', fmtNum(perf.profit_factor)],
    ['Max DD %', fmtNum(perf.max_drawdown_percent)],
  ];
  const metricsHtml = cards.map(([label, value]) =>
    `<div class="pine-metric"><span class="k">${escapeHtml(label)}</span><span class="v">${escapeHtml(value)}</span></div>`
  ).join('');
  const details = [];
  if (body.name) details.push(`Skript: ${escapeHtml(body.name)}`);
  if (body.datasetId) details.push(`Dataset: ${escapeHtml(body.datasetId)}`);
  if (body.bars != null) details.push(`Bars: ${escapeHtml(body.bars)}`);
  details.push(`Plots: ${plots.length ? escapeHtml(plots.join(', ')) : 'keine'}`);
  if (body.reloaded) details.push('Chart-Reload ausgelöst');
  if (body.variantId) details.push(`Variante: ${escapeHtml(body.variantId)}`);
  return `<div class="pine-summary">${metricsHtml}</div>`
    + `<div class="pine-result-detail">${details.join(' · ')}</div>`;
}

export function renderSweepResult(result, { name = '' } = {}) {
  const body = result && typeof result === 'object' ? result : {};
  const rows = Array.isArray(body.rows) ? body.rows : [];
  const errors = Array.isArray(body.errors) ? body.errors : [];
  const sweepName = body.name || name;
  const head = `<div class="pine-sweep-head">Sweep: <b>${escapeHtml(sweepName || '–')}</b> · `
    + `${escapeHtml(body.runs != null ? body.runs : rows.length + errors.length)} Läufe · `
    + `${escapeHtml(body.succeeded != null ? body.succeeded : rows.length)} erfolgreich · `
    + `${escapeHtml(body.failed != null ? body.failed : errors.length)} fehlgeschlagen</div>`;
  const lines = rows.map((row, index) => {
    const m = (row && row.metrics) || {};
    const variant = escapeHtml(row.variantId || '');
    const label = escapeHtml(row.label || '');
    return `<tr data-variant="${variant}">`
      + `<td>${index + 1}</td><td>${variant}</td><td>${label}</td>`
      + `<td>${escapeHtml(fmtNum(m.netProfitPercent))}</td>`
      + `<td>${escapeHtml(fmtNum(m.netProfit))}</td>`
      + `<td>${escapeHtml(fmtNum(m.maxDrawdownPercent))}</td>`
      + `<td>${escapeHtml(fmtNum(m.totalTrades, 0))}</td>`
      + `<td>${escapeHtml(fmtNum(m.winRate))}</td>`
      + `<td>${escapeHtml(fmtNum(m.profitFactor))}</td>`
      + `<td><button type="button" class="btn pine-load-variant" data-pine-variant="${variant}">Variante laden</button></td>`
      + `</tr>`;
  }).join('');
  const table = rows.length
    ? `<div class="tablewrap"><table class="pine-sweep-table"><thead><tr>`
      + `<th>#</th><th>Variante</th><th>Parameter</th><th>Netto %</th><th>Netto</th>`
      + `<th>Max DD %</th><th>Trades</th><th>Winrate %</th><th>PF</th><th>Aktion</th>`
      + `</tr></thead><tbody>${lines}</tbody></table></div>`
    : '<div class="pine-empty muted">Keine erfolgreichen Varianten.</div>';
  let errorHtml = '';
  if (errors.length) {
    const items = errors.map((err) => {
      const inner = (err && err.error) || {};
      return `<li>${escapeHtml(err && err.variantId)} (${escapeHtml(err && err.label)}): `
        + `${escapeHtml(inner.code || 'FEHLER')} – ${escapeHtml(inner.message || '')}</li>`;
    }).join('');
    errorHtml = `<div class="pine-sweep-errors"><b>Fehler einzelner Varianten:</b><ul>${items}</ul></div>`;
  }
  return head + table + errorHtml;
}

function setText(el, text) {
  if (el) el.textContent = String(text == null ? '' : text);
}

function setHtml(el, html) {
  if (el) el.innerHTML = String(html == null ? '' : html);
}

function valueOf(el, fallback = '') {
  return el && el.value != null ? String(el.value) : fallback;
}

function setValue(el, value) {
  if (el) el.value = value;
}

function setDialogOpen(els, open) {
  const dlg = els.dialog;
  if (!dlg) return;
  if (open) {
    if (typeof dlg.showModal === 'function') {
      try { if (!dlg.open) dlg.showModal(); } catch { /* ignore */ }
    } else if (typeof dlg.setAttribute === 'function') {
      dlg.setAttribute('open', '');
    }
  } else if (typeof dlg.close === 'function') {
    try { dlg.close(); } catch { /* ignore */ }
  } else if (typeof dlg.removeAttribute === 'function') {
    dlg.removeAttribute('open');
  }
}

function parseErrorBody(body, status) {
  const err = body && typeof body === 'object' && body.error && typeof body.error === 'object'
    ? body.error
    : { code: status ? 'HTTP_' + status : 'OPERATION_FAILED', message: 'HTTP ' + status };
  return err;
}

export function createPineStudioController({
  fetchImpl,
  elements,
  datasetId = '',
  confirmImpl = (message) => (typeof window !== 'undefined' && typeof window.confirm === 'function' ? window.confirm(message) : true),
} = {}) {
  const els = elements || {};
  const state = {
    files: [],
    currentName: '',
    savedName: '',
    savedSource: '',
    busy: false,
    lastSweep: null,
  };

  const setStatus = (message, tone = '') => {
    setText(els.status, message);
    if (els.status && els.status.classList) {
      els.status.classList.remove('ok', 'warn', 'err');
      if (tone) els.status.classList.add(tone);
    }
  };

  const showError = (message) => {
    if (!els.error) return;
    els.error.textContent = message ? String(message) : '';
    els.error.hidden = !message;
    if (message && typeof els.error.removeAttribute === 'function') {
      els.error.removeAttribute('hidden');
    }
  };

  const setBusy = (busy) => {
    state.busy = !!busy;
    for (const key of ['saveBtn', 'saveTestBtn', 'runBtn', 'sweepBtn', 'newBtn', 'closeBtn']) {
      const el = els[key];
      if (el) el.disabled = state.busy;
    }
  };

  const renderFiles = () => {
    const html = renderPineFiles(state.files, state.currentName);
    setHtml(els.files, html);
    return html;
  };

  const isDirty = () => {
    const nameNow = normalizePineName(valueOf(els.nameInput, ''));
    const sourceNow = valueOf(els.editor, '');
    return nameNow !== state.savedName || sourceNow !== state.savedSource;
  };

  const markSaved = (name, source) => {
    state.currentName = name;
    state.savedName = name;
    state.savedSource = source;
    setValue(els.nameInput, name);
    renderFiles();
  };

  const checkOverwrite = (name) => {
    const exists = state.files.some((file) => file && file.name === name);
    if (!exists || name === state.savedName) return true;
    return !!confirmImpl(`Die Datei ${name}.pine existiert bereits. Bestehende Inhalte überschreiben?`);
  };

  const fetchJson = async (url, options = {}) => {
    const resp = await fetchImpl(url, options);
    let body = {};
    try { body = await resp.json(); } catch { body = {}; }
    if (!resp.ok || !body || body.ok !== true) {
      throw parseErrorBody(body, resp.status);
    }
    return body;
  };

  const loadDatasets = async () => {
    const select = els.datasetSelect;
    if (!select) return { ok: true, datasets: [] };
    let datasets = [];
    try {
      const resp = await fetchImpl('/api/agent/data?resource=datasets&limit=500', {
        cache: 'no-store', credentials: 'same-origin',
      });
      const body = await resp.json().catch(() => ({}));
      if (resp.ok && body && body.ok === true && Array.isArray(body.datasets)) {
        datasets = body.datasets;
      }
    } catch { /* Fallback: aktiver Datensatz */ }
    const list = datasets.slice();
    if (datasetId && !list.some((d) => d && d.id === datasetId)) {
      list.unshift({ id: datasetId, symbol: datasetId, timeframe: '' });
    }
    const previous = valueOf(select, '') || datasetId;
    const options = list
      .filter((d) => d && d.id)
      .map((d) => {
        const bits = [d.symbol, d.timeframe].filter(Boolean).map(String);
        const label = bits.length ? `${d.id} (${bits.join(' · ')})` : String(d.id);
        return `<option value="${escapeHtml(d.id)}">${escapeHtml(label)}</option>`;
      });
    setHtml(select, options.join(''));
    if (previous && list.some((d) => d && d.id === previous)) setValue(select, previous);
    return { ok: true, datasets: list };
  };

  const loadFiles = async () => {
    try {
      const body = await fetchJson('/api/pine/files', { cache: 'no-store', credentials: 'same-origin' });
      state.files = Array.isArray(body.files) ? body.files : [];
      renderFiles();
      return body;
    } catch (err) {
      const message = errorText(err);
      showError('Dateiliste konnte nicht geladen werden: ' + message);
      setStatus('Fehler: ' + message, 'err');
      return { ok: false, error: err };
    }
  };

  const loadFile = async (name) => {
    const check = validatePineName(name);
    if (!check.ok) {
      showError(check.error);
      setStatus('Fehler: ' + check.error, 'err');
      return { ok: false, error: { code: 'VALIDATION', message: check.error } };
    }
    try {
      const body = await fetchJson('/api/pine/file?name=' + encodeURIComponent(check.name), {
        cache: 'no-store', credentials: 'same-origin',
      });
      const loadedName = body.name || check.name;
      const source = typeof body.source === 'string' ? body.source : '';
      state.currentName = loadedName;
      state.savedName = loadedName;
      state.savedSource = source;
      setValue(els.nameInput, loadedName);
      setValue(els.editor, source);
      if (els.meta) {
        const bits = [body.fileName || loadedName + '.pine'];
        if (body.kind) bits.push(body.kind);
        if (body.title) bits.push(body.title);
        if (body.modified) bits.push(shortTime(body.modified));
        setText(els.meta, bits.join(' · '));
      }
      showError('');
      showResult('');
      renderFiles();
      setStatus('Geladen: ' + (body.fileName || loadedName + '.pine'), 'ok');
      return body;
    } catch (err) {
      const message = errorText(err);
      showError('Datei konnte nicht geladen werden: ' + message);
      setStatus('Fehler: ' + message, 'err');
      return { ok: false, error: err };
    }
  };

  const showResult = (html) => {
    setHtml(els.result, html);
  };

  const selectedDataset = () => valueOf(els.datasetSelect, '') || datasetId;

  const selectFile = async (name) => {
    if (state.busy) return { ok: false, busy: true };
    const check = validatePineName(name);
    if (!check.ok) return loadFile(name);
    if (check.name === state.currentName && !isDirty()) {
      return { ok: true, unchanged: true };
    }
    if (isDirty()) {
      const ok = confirmImpl(`Ungespeicherte Änderungen verwerfen und ${check.name}.pine laden?`);
      if (!ok) {
        setStatus('Laden abgebrochen', 'warn');
        return { ok: false, cancelled: true };
      }
    }
    return loadFile(check.name);
  };

  const newScript = () => {
    if (state.busy) return { ok: false, busy: true };
    if (isDirty()) {
      const ok = confirmImpl('Ungespeicherte Änderungen verwerfen und ein neues Skript anlegen?');
      if (!ok) {
        setStatus('Neues Skript abgebrochen', 'warn');
        return { ok: false, cancelled: true };
      }
    }
    state.currentName = '';
    state.savedName = '';
    state.savedSource = NEW_SCRIPT_TEMPLATE;
    setValue(els.nameInput, '');
    setValue(els.editor, NEW_SCRIPT_TEMPLATE);
    setText(els.meta, 'Neues Skript (noch nicht gespeichert)');
    showError('');
    showResult('');
    setHtml(els.sweepResult, '');
    state.lastSweep = null;
    renderFiles();
    setStatus('Neues Skript – Namen eingeben und speichern', '');
    return { ok: true };
  };

  const save = async () => {
    if (state.busy) return { ok: false, busy: true };
    const check = validatePineName(valueOf(els.nameInput, ''));
    if (!check.ok) {
      showError(check.error);
      setStatus('Fehler: ' + check.error, 'err');
      return { ok: false, error: { code: 'VALIDATION', message: check.error } };
    }
    const name = check.name;
    const source = valueOf(els.editor, '');
    if (!checkOverwrite(name)) {
      setStatus('Speichern abgebrochen', 'warn');
      return { ok: false, cancelled: true };
    }
    setBusy(true);
    showError('');
    setStatus('Speichere …');
    try {
      const body = await fetchJson('/api/pine/file', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, source }),
        credentials: 'same-origin',
      });
      markSaved(body.name || name, source);
      await loadFiles();
      const size = body.size != null ? ` (${body.size} B)` : '';
      setStatus('Gespeichert: ' + (body.fileName || name + '.pine') + size, 'ok');
      return body;
    } catch (err) {
      const message = errorText(err);
      showError('Speichern fehlgeschlagen: ' + message);
      setStatus('Fehler: ' + message, 'err');
      return { ok: false, error: err };
    } finally {
      setBusy(false);
    }
  };

  const run = async () => {
    if (state.busy) return { ok: false, busy: true };
    const check = validatePineName(valueOf(els.nameInput, ''));
    if (!check.ok) {
      showError(check.error);
      setStatus('Fehler: ' + check.error, 'err');
      return { ok: false, error: { code: 'VALIDATION', message: check.error } };
    }
    const name = check.name;
    const source = valueOf(els.editor, '');
    const dataset = selectedDataset();
    if (!dataset) {
      showError('Kein Ziel-Dataset gewählt.');
      setStatus('Fehler: Kein Ziel-Dataset gewählt', 'err');
      return { ok: false, error: { code: 'VALIDATION', message: 'Kein Ziel-Dataset gewählt' } };
    }
    if (!checkOverwrite(name)) {
      setStatus('Ausführen abgebrochen', 'warn');
      return { ok: false, cancelled: true };
    }
    setBusy(true);
    showError('');
    showResult('');
    setStatus('⏳ Läuft … (kann einige Sekunden bis Minuten dauern)');
    try {
      const body = await fetchJson('/api/agent/pine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, source, dataset }),
        credentials: 'same-origin',
      });
      markSaved(body.name || name, source);
      showResult(renderPineRunResult(body));
      const plotCount = Array.isArray(body.plots) ? body.plots.length : 0;
      setStatus(`Fertig: ${body.name || name} · ${body.trades != null ? body.trades : '–'} Trades · ${plotCount} Plots`, 'ok');
      await loadFiles();
      return body;
    } catch (err) {
      const message = errorText(err);
      showError('Testen/Ausführen fehlgeschlagen: ' + message);
      setStatus('Fehler: ' + message, 'err');
      return { ok: false, error: err };
    } finally {
      setBusy(false);
    }
  };

  const parseSweepGrid = () => {
    const raw = valueOf(els.sweepGrid, '').trim();
    if (!raw) {
      return { ok: false, error: 'Parameter-Grid fehlt (JSON-Objekt, z. B. {"fast":[10,20]})' };
    }
    let grid;
    try {
      grid = JSON.parse(raw);
    } catch (err) {
      return { ok: false, error: 'Parameter-Grid ist kein gültiges JSON: ' + (err && err.message ? err.message : String(err)) };
    }
    if (!grid || typeof grid !== 'object' || Array.isArray(grid)) {
      return { ok: false, error: 'Parameter-Grid muss ein JSON-Objekt sein' };
    }
    const keys = Object.keys(grid);
    if (!keys.length) return { ok: false, error: 'Parameter-Grid ist leer' };
    let total = 1;
    for (const key of keys) {
      const values = grid[key];
      if (!Array.isArray(values) || !values.length) {
        return { ok: false, error: `Parameter '${key}' braucht eine nicht leere Werteliste` };
      }
      total *= values.length;
    }
    if (total > MAX_SWEEP_RUNS) {
      return { ok: false, error: `Parameter-Grid erzeugt ${total} Varianten, erlaubt sind maximal ${MAX_SWEEP_RUNS} Läufe` };
    }
    return { ok: true, grid };
  };

  const runSweep = async () => {
    if (state.busy) return { ok: false, busy: true };
    const check = validatePineName(valueOf(els.nameInput, ''));
    if (!check.ok) {
      showError(check.error);
      setStatus('Fehler: ' + check.error, 'err');
      return { ok: false, error: { code: 'VALIDATION', message: check.error } };
    }
    const parsed = parseSweepGrid();
    if (!parsed.ok) {
      showError(parsed.error);
      setStatus('Fehler: ' + parsed.error, 'err');
      if (els.sweepStatus) setText(els.sweepStatus, 'Fehler: ' + parsed.error);
      return { ok: false, error: { code: 'VALIDATION', message: parsed.error } };
    }
    const name = check.name;
    const source = valueOf(els.editor, '');
    const dataset = selectedDataset();
    if (!dataset) {
      showError('Kein Ziel-Dataset gewählt.');
      setStatus('Fehler: Kein Ziel-Dataset gewählt', 'err');
      return { ok: false, error: { code: 'VALIDATION', message: 'Kein Ziel-Dataset gewählt' } };
    }
    if (!checkOverwrite(name)) {
      setStatus('Sweep abgebrochen', 'warn');
      return { ok: false, cancelled: true };
    }
    setBusy(true);
    showError('');
    setStatus('⏳ Sweep läuft …');
    if (els.sweepStatus) setText(els.sweepStatus, 'Sweep läuft …');
    try {
      const body = await fetchJson('/api/agent/pine/sweep', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, source, grid: parsed.grid, dataset, maxRuns: MAX_SWEEP_RUNS }),
        credentials: 'same-origin',
      });
      const sweepName = body.name || name;
      state.lastSweep = { name: sweepName, datasetId: dataset, result: body };
      markSaved(sweepName, source);
      setHtml(els.sweepResult, renderSweepResult(body, { name: sweepName }));
      const msg = `Sweep fertig: ${body.runs != null ? body.runs : 0} Läufe, `
        + `${body.succeeded != null ? body.succeeded : 0} erfolgreich, `
        + `${body.failed != null ? body.failed : 0} fehlgeschlagen`;
      setStatus(msg, 'ok');
      if (els.sweepStatus) setText(els.sweepStatus, msg);
      await loadFiles();
      return body;
    } catch (err) {
      const message = errorText(err);
      showError('Sweep fehlgeschlagen: ' + message);
      setStatus('Fehler: ' + message, 'err');
      if (els.sweepStatus) setText(els.sweepStatus, 'Fehler: ' + message);
      return { ok: false, error: err };
    } finally {
      setBusy(false);
    }
  };

  const loadVariant = async (variantId) => {
    if (state.busy) return { ok: false, busy: true };
    const id = String(variantId || '').trim();
    if (!id) {
      showError('Variant-ID fehlt.');
      return { ok: false, error: { code: 'VALIDATION', message: 'Variant-ID fehlt' } };
    }
    const current = validatePineName(valueOf(els.nameInput, ''));
    const name = state.lastSweep && state.lastSweep.name ? state.lastSweep.name : (current.ok ? current.name : '');
    const dataset = (state.lastSweep && state.lastSweep.datasetId) || selectedDataset();
    if (!name || !dataset) {
      showError('Kein Sweep-Skript oder Dataset bekannt.');
      setStatus('Fehler: Kein Sweep-Skript oder Dataset bekannt', 'err');
      return { ok: false, error: { code: 'VALIDATION', message: 'Kein Sweep-Skript oder Dataset bekannt' } };
    }
    setBusy(true);
    showError('');
    setStatus(`⏳ Lade Variante ${id} …`);
    try {
      const body = await fetchJson('/api/agent/pine/sweep/load', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, variantId: id, dataset }),
        credentials: 'same-origin',
      });
      showResult(renderPineRunResult({ ...body, name: body.name || name, variantId: body.variantId || id }));
      setStatus(`Variante geladen: ${id}`, 'ok');
      return body;
    } catch (err) {
      const message = errorText(err);
      showError('Variante laden fehlgeschlagen: ' + message);
      setStatus('Fehler: ' + message, 'err');
      return { ok: false, error: err };
    } finally {
      setBusy(false);
    }
  };

  const handleFileClick = (ev) => {
    const target = ev && ev.target;
    const closest = target && typeof target.closest === 'function'
      ? target.closest('[data-pine-file]') : null;
    if (!closest || typeof closest.getAttribute !== 'function') return Promise.resolve(null);
    const name = closest.getAttribute('data-pine-file');
    if (!name) return Promise.resolve(null);
    return selectFile(name);
  };

  const handleSweepClick = (ev) => {
    const target = ev && ev.target;
    const closest = target && typeof target.closest === 'function'
      ? target.closest('[data-pine-variant]') : null;
    if (!closest || typeof closest.getAttribute !== 'function') return Promise.resolve(null);
    const variantId = closest.getAttribute('data-pine-variant');
    if (!variantId) return Promise.resolve(null);
    return loadVariant(variantId);
  };

  const confirmClose = () => {
    if (!isDirty()) return true;
    return !!confirmImpl('Ungespeicherte Änderungen verwerfen und Pine-Studio schließen?');
  };

  const open = () => {
    setDialogOpen(els, true);
    showError('');
    if (!state.busy) setStatus('Bereit');
    const jobs = [loadDatasets(), loadFiles()];
    return Promise.all(jobs).then(() => ({ ok: true }));
  };

  const close = () => {
    if (state.busy) return false;
    if (!confirmClose()) {
      setStatus('Schließen abgebrochen', 'warn');
      return false;
    }
    setDialogOpen(els, false);
    return true;
  };

  return {
    state,
    open,
    close,
    confirmClose,
    loadFiles,
    loadDatasets,
    loadFile,
    selectFile,
    newScript,
    newFile: newScript,
    save,
    run,
    runSweep,
    saveAndTest: run,
    saveTest: run,
    loadVariant,
    handleFileClick,
    handleSweepClick,
    renderFiles,
    isDirty,
    getFiles: () => state.files.slice(),
    getLastSweep: () => state.lastSweep,
    setStatus,
  };
}
