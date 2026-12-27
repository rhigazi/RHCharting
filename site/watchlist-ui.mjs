// KI-Screener & Watchlist UI-Helfer (A8) – DOM-unabhängig testbar.

export function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function val(els, key, fallback = '') {
  const el = els[key];
  return el && el.value != null && el.value !== '' ? el.value : fallback;
}

function checked(els, key) {
  return !!(els[key] && els[key].checked);
}

function num(els, key, fallback) {
  const raw = val(els, key, '');
  if (raw === '') return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : raw;
}

export function buildCriteriaFromForm(els) {
  const criteria = [];
  if (checked(els, 'rsiOn')) {
    criteria.push({
      type: 'rsi',
      period: num(els, 'rsiPeriod', 14),
      op: String(val(els, 'rsiOp', 'above')),
      value: num(els, 'rsiValue', 70),
    });
  }
  if (checked(els, 'smaOn')) {
    criteria.push({
      type: 'sma_cross',
      fast: num(els, 'smaFast', 38),
      slow: num(els, 'smaSlow', 80),
      direction: String(val(els, 'smaDirection', 'bullish')),
      lookback: num(els, 'smaLookback', 5),
    });
  }
  if (checked(els, 'pctOn')) {
    criteria.push({
      type: 'pct_change',
      bars: num(els, 'pctBars', 5),
      op: String(val(els, 'pctOp', '>=')),
      value: num(els, 'pctValue', 2),
    });
  }
  if (checked(els, 'volOn')) {
    criteria.push({
      type: 'volume_breakout',
      bars: num(els, 'volBars', 20),
      multiplier: num(els, 'volMult', 2),
    });
  }
  return criteria;
}

export function parseSymbols(text) {
  const parts = String(text || '').split(',').map((s) => s.trim()).filter(Boolean);
  return parts.length ? parts : null;
}

export function renderWatchlistRows(matches) {
  const rows = Array.isArray(matches) ? matches : [];
  if (!rows.length) {
    return '<tr class="empty"><td colspan="6">Keine Treffer für die gewählten Kriterien.</td></tr>';
  }
  return rows.map((hit, index) => {
    const m = hit.metrics || {};
    const keys = ['rsi', 'smaFast', 'smaSlow', 'pctChange', 'volumeRatio'].filter((k) => m[k] != null);
    const detail = keys.map((k) => `${escapeHtml(k)}=${escapeHtml(m[k])}`).join(', ') || '–';
    return `<tr data-dataset="${escapeHtml(hit.id)}" tabindex="0" class="wl-row" title="Datensatz öffnen">`
      + `<td>${index + 1}</td><td>${escapeHtml(hit.symbol || hit.id)}</td>`
      + `<td>${escapeHtml(hit.timeframe || '')}</td><td>${escapeHtml(hit.close ?? '–')}</td>`
      + `<td>${escapeHtml(hit.score ?? '–')}</td><td>${detail}</td></tr>`;
  }).join('');
}

export function renderWatchlistResultTable(result) {
  const body = result && typeof result === 'object' ? result : {};
  const count = Number.isFinite(Number(body.count)) ? Number(body.count) : 0;
  const scanned = Number.isFinite(Number(body.scanned)) ? Number(body.scanned) : 0;
  const warn = Array.isArray(body.warnings) && body.warnings.length ? ` · ${body.warnings.length} Hinweis(e)` : '';
  return `${count} Treffer aus ${scanned} Datasets${warn}`;
}

export function createWatchlistController({ fetchImpl, elements, navigate, apiBase = '/api/agent/screen' }) {
  const setStatus = (text) => {
    const el = elements && elements.status;
    if (!el) return;
    el.textContent = text;
    if (el.classList) {
      el.classList.remove('err', 'ok');
      if (/^Fehler|Netzwerkfehler/.test(text)) el.classList.add('err');
      else if (/Treffer/.test(text)) el.classList.add('ok');
    }
  };
  const open = (id) => {
    if (!id) return;
    const target = '?set=' + encodeURIComponent(id);
    if (typeof navigate === 'function') navigate(target);
  };
  const scan = async () => {
    const criteria = buildCriteriaFromForm(elements || {});
    if (!criteria.length) {
      setStatus('Mindestens ein Kriterium wählen.');
      return { ok: false, error: { code: 'NO_CRITERIA', message: 'Kein Kriterium gewählt' } };
    }
    const payload = { criteria: { all: criteria } };
    const symbols = parseSymbols(val(elements || {}, 'symbols', ''));
    if (symbols) payload.symbols = symbols;
    setStatus('Scanne Datasets …');
    try {
      const resp = await fetchImpl(apiBase, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        credentials: 'same-origin',
      });
      const body = await resp.json().catch(() => ({}));
      if (!resp.ok || body.ok !== true) {
        const message = (body && body.error && body.error.message) || ('HTTP ' + resp.status);
        setStatus('Fehler: ' + message);
        return body && typeof body === 'object' ? body : { ok: false };
      }
      if (elements.tbody) elements.tbody.innerHTML = renderWatchlistRows(body.matches || []);
      setStatus(renderWatchlistResultTable(body));
      return body;
    } catch (err) {
      setStatus('Netzwerkfehler: ' + (err && err.message ? err.message : String(err)));
      return { ok: false, error: { code: 'NETWORK', message: String(err) } };
    }
  };
  return { scan, open };
}

export function bindWatchlistClicks(tbody, navigate) {
  if (!tbody || typeof tbody.addEventListener !== 'function') return () => {};
  const activate = (target) => {
    const tr = target && typeof target.closest === 'function' ? target.closest('tr[data-dataset]') : null;
    if (!tr) return;
    const id = tr.getAttribute ? tr.getAttribute('data-dataset') : tr.dataset.dataset;
    if (id && typeof navigate === 'function') navigate('?set=' + encodeURIComponent(id));
  };
  const onClick = (ev) => activate(ev && ev.target);
  const onKey = (ev) => {
    if (ev && (ev.key === 'Enter' || ev.key === ' ')) {
      if (ev.preventDefault) ev.preventDefault();
      activate(ev.target);
    }
  };
  tbody.addEventListener('click', onClick);
  tbody.addEventListener('keydown', onKey);
  return () => {
    if (tbody.removeEventListener) {
      tbody.removeEventListener('click', onClick);
      tbody.removeEventListener('keydown', onKey);
    }
  };
}
