// Zwei globale, verschiebbare horizontale Linien im RSI-Pane (PINE RSI21).
// Werte werden zentral unter /api/rsi-lines (state/_rsi_lines.json) gespeichert und
// in jedem Chart/Datensatz im RSI-Pane angezeigt. Standard: 56.38 (obere) und 40.33 (untere).
// Ziehen verschiebt die Linie; der aktuelle Wert steht rechts am Rand (rote Labels).

const API = '/api/rsi-lines';
const CACHE_KEY = 'lumen.pine.rsi_lines.v1';
const LINE_COLOR = '#ef4444';
const DEFAULTS = [{ id: 'rsi-high', value: 56.38 }, { id: 'rsi-low', value: 40.33 }];

function normalizeLines(input) {
  const raw = Array.isArray(input) ? input : (input && Array.isArray(input.lines) ? input.lines : null);
  const out = [];
  if (Array.isArray(raw)) {
    for (let i = 0; i < 2; i++) {
      const item = raw[i];
      if (!item || typeof item !== 'object') continue;
      const v = Number(item.value);
      if (!Number.isFinite(v)) continue;
      out.push({ id: (typeof item.id === 'string' && item.id) || DEFAULTS[i].id, value: Math.round(Math.max(0, Math.min(100, v)) * 100) / 100 });
    }
  }
  while (out.length < 2) out.push({ ...DEFAULTS[out.length] });
  return out;
}

export function installRsiLines({ chart, container }) {
  const state = {
    lines: normalizeLines(null),
    selectedId: null,
    drag: null,
    lastCanvas: null,
    viewWidth: null,
    overlay: null,
    octx: null,
    cssW: 0,
    cssH: 0,
    dpr: 1,
    prevCursor: null,
    hovering: false,
  };
  let raf = 0;
  let disposed = false;
  let saveTimer = null;

  function requestRedraw() {
    if (disposed || raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      if (!disposed) drawOverlay();
    });
  }

  async function loadLines() {
    try {
      const r = await fetch(API, { cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const data = await r.json();
      state.lines = normalizeLines(data);
      try { localStorage.setItem(CACHE_KEY, JSON.stringify(state.lines)); } catch { /* ignore */ }
    } catch (e) {
      console.warn('[rsi-lines] load', e);
      try {
        const cached = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
        state.lines = normalizeLines(cached);
      } catch {
        state.lines = normalizeLines(null);
      }
    }
    requestRedraw();
  }
  async function persistNow() {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(state.lines)); } catch { /* ignore */ }
    const r = await fetch(API, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lines: state.lines.map((l) => ({ id: l.id, value: l.value })) }),
    });
    const out = await r.json().catch(() => ({}));
    if (!r.ok || !out.ok) throw new Error(out.error || ('HTTP ' + r.status));
  }
  async function saveNow() {
    try { await persistNow(); } catch (e) { console.warn('[rsi-lines] save', e); }
  }
  function scheduleSave() {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(state.lines)); } catch { /* ignore */ }
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { saveTimer = null; saveNow(); }, 180);
    requestRedraw();
  }

  // ---------------------------------------------------------------- Geometrie / Overlay
  function ensureOverlay(mainCanvas) {
    if (!state.overlay) {
      const c = document.createElement('canvas');
      c.className = 'rsi-lines-overlay';
      c.setAttribute('aria-hidden', 'true');
      c.style.position = 'absolute';
      c.style.pointerEvents = 'none';
      c.style.zIndex = '6';
      state.overlay = c;
      state.octx = c.getContext('2d');
    }
    const parent = mainCanvas.parentElement;
    if (!parent) return;
    if (state.overlay.parentElement !== parent) parent.appendChild(state.overlay);
    try {
      if (getComputedStyle(parent).position === 'static') parent.style.position = 'relative';
    } catch { /* ignore */ }
    const pr = parent.getBoundingClientRect();
    const cr = mainCanvas.getBoundingClientRect();
    const w = mainCanvas.clientWidth, h = mainCanvas.clientHeight;
    const dpr = window.devicePixelRatio || 1;
    const ov = state.overlay;
    ov.style.left = (cr.left - pr.left) + 'px';
    ov.style.top = (cr.top - pr.top) + 'px';
    ov.style.width = w + 'px';
    ov.style.height = h + 'px';
    const bw = Math.max(1, Math.round(w * dpr)), bh = Math.max(1, Math.round(h * dpr));
    if (ov.width !== bw || ov.height !== bh) { ov.width = bw; ov.height = bh; }
    state.cssW = w; state.cssH = h; state.dpr = dpr;
  }

  // RSI-Pane-Geometrie aus den Lumen-Legend-Zeilen (--legend-pane-y = paneTop + 1)
  function getGeometry() {
    const main = state.lastCanvas;
    if (!main) return null;
    let root = null;
    try { root = main.getRootNode(); } catch { root = null; }
    if (!root || !root.querySelectorAll) return null;
    const rows = [...root.querySelectorAll('.legend-row[data-legend-pane]')].map((row) => {
      const raw = row.style.getPropertyValue('--legend-pane-y');
      const top = parseFloat(raw) - 1;
      return { row, top, text: row.textContent || '' };
    }).filter((x) => Number.isFinite(x.top)).sort((a, b) => a.top - b.top);
    if (!rows.length) return null;
    let idx = rows.findIndex((x) => /RSI/i.test(x.text));
    if (idx < 0) idx = 0;
    const top = rows[idx].top;
    const bottom = idx + 1 < rows.length ? rows[idx + 1].top : state.cssH - 50;
    const height = bottom - top;
    if (!(height > 10) || !(state.cssH > 0)) return null;
    const span = Math.max(9, height - 32);
    const baseY = bottom - 8;
    return {
      top, bottom, height, span, baseY,
      valueToY: (v) => baseY - Math.max(0, Math.min(100, v)) / 100 * span,
      yToValue: (y) => Math.max(0, Math.min(100, (baseY - y) / span * 100)),
    };
  }

  function drawOverlay() {
    const main = state.lastCanvas;
    if (!main) return;
    ensureOverlay(main);
    const ctx = state.octx;
    if (!ctx) return;
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    ctx.clearRect(0, 0, state.cssW, state.cssH);
    const geo = getGeometry();
    if (!geo) return;
    const plotRight = Number.isFinite(state.viewWidth) ? Math.min(state.viewWidth, state.cssW) : Math.max(0, state.cssW - 72);
    for (const line of state.lines) {
      const y = geo.valueToY(line.value);
      if (!Number.isFinite(y)) continue;
      const selected = line.id === state.selectedId;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, geo.top, state.cssW, geo.bottom - geo.top);
      ctx.clip();
      // dunkler Halo + rote Linie über die Plotbreite
      ctx.strokeStyle = 'rgba(5, 8, 14, 0.55)';
      ctx.lineWidth = selected ? 4.0 : 3.2;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(plotRight, y); ctx.stroke();
      ctx.strokeStyle = LINE_COLOR;
      ctx.lineWidth = selected ? 2.1 : 1.25;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(plotRight, y); ctx.stroke();
      ctx.restore();

      // Wert-Label rechts am Rand
      const label = Number(line.value).toFixed(2);
      const boxW = Math.max(38, Math.round(state.cssW - plotRight - 2));
      const bx = plotRight + 1;
      const bh = 17;
      const by = Math.max(geo.top, Math.min(geo.bottom - bh, y - bh / 2));
      ctx.save();
      ctx.fillStyle = LINE_COLOR;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(bx, by, boxW, bh, 2);
      else ctx.rect(bx, by, boxW, bh);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 11px ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, bx + boxW - 6, by + bh / 2 + 0.5, boxW - 10);
      ctx.restore();
    }
  }

  // ---------------------------------------------------------------- Interaktion
  function eventPos(e) {
    const main = state.lastCanvas;
    if (!main) return null;
    const r = main.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    if (x < 0 || x > state.cssW || y < 0 || y > state.cssH) return null;
    return { x, y };
  }
  function lineNear(pos) {
    const geo = getGeometry();
    if (!geo || !pos) return { geo: null, line: null, dist: Infinity };
    if (pos.y < geo.top - 2 || pos.y > geo.bottom + 2) return { geo, line: null, dist: Infinity };
    let best = null, bestDist = 9;
    for (const line of state.lines) {
      const ly = geo.valueToY(line.value);
      const d = Math.abs(pos.y - ly);
      if (d < bestDist) { best = line; bestDist = d; }
    }
    return { geo, line: best, dist: bestDist };
  }
  function onPointerDown(e) {
    if (e.button !== undefined && e.button !== 0) return;
    const pos = eventPos(e);
    if (!pos) return;
    const { line } = lineNear(pos);
    if (line) {
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      state.selectedId = line.id;
      state.drag = { id: line.id };
      requestRedraw();
    } else if (state.selectedId) {
      state.selectedId = null;
      requestRedraw();
    }
  }
  function onPointerMove(e) {
    const pos = eventPos(e);
    if (state.drag) {
      if (!pos) return;
      const geo = getGeometry();
      const line = state.lines.find((l) => l.id === state.drag.id);
      if (!geo || !line) return;
      const val = Math.round(geo.yToValue(pos.y) * 100) / 100;
      if (val !== line.value) {
        line.value = val;
        scheduleSave();
      }
      if (e.cancelable) e.preventDefault();
      return;
    }
    // Hover-Cursor nur im RSI-Pane nahe einer Linie
    const { line } = lineNear(pos);
    const main = state.lastCanvas;
    if (!main) return;
    if (line) {
      if (!state.hovering) {
        state.hovering = true;
        state.prevCursor = main.style.cursor;
        main.style.cursor = 'ns-resize';
      }
    } else if (state.hovering) {
      state.hovering = false;
      main.style.cursor = state.prevCursor || '';
      state.prevCursor = null;
    }
  }
  function onPointerUp(e) {
    if (!state.drag) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    state.drag = null;
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    saveNow();
    requestRedraw();
  }
  function onResize() { requestRedraw(); }

  container.addEventListener('pointerdown', onPointerDown, true);
  container.addEventListener('pointermove', onPointerMove, true);
  container.addEventListener('pointerup', onPointerUp, true);
  container.addEventListener('pointercancel', onPointerUp, true);
  window.addEventListener('resize', onResize);

  let disposeOverlay = () => {};
  try {
    disposeOverlay = chart.plugins.use({
      id: 'rsi-lines',
      setup(api) {
        api.addOverlay({
          draw(ctx, view) {
            if (disposed) return [];
            state.lastCanvas = ctx.canvas;
            state.viewWidth = view.width;
            requestRedraw();
            return [];
          },
        });
        return () => {};
      },
    });
  } catch (e) {
    console.warn('[rsi-lines] plugin', e);
  }

  // initialen Redraw anstoßen und Linien laden
  try { chart.applyOptions({ appearance: {} }).catch(() => {}); } catch { /* ignore */ }
  loadLines();

  function getLines() { return state.lines.map((l) => ({ id: l.id, value: l.value })); }
  async function applyLines(next) {
    state.lines = normalizeLines(next);
    state.selectedId = null;
    state.drag = null;
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    await persistNow();
    requestRedraw();
    return getLines();
  }

  return {
    getLines,
    refresh: loadLines,
    setLines(next) { return applyLines(next); },
    setLevels({ high, low }) {
      const current = getLines();
      const hi = Number(high), lo = Number(low);
      if (!Number.isFinite(hi) || !Number.isFinite(lo)) throw new TypeError('high/low müssen Zahlen sein');
      const highLine = { id: current[0]?.id || DEFAULTS[0].id, value: hi };
      const lowLine = { id: current[1]?.id || DEFAULTS[1].id, value: lo };
      return applyLines([highLine, lowLine]);
    },
    reset() {
      return applyLines(DEFAULTS.map((d) => ({ ...d })));
    },
    requestRedraw,
    dispose() {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      if (saveTimer) clearTimeout(saveTimer);
      container.removeEventListener('pointerdown', onPointerDown, true);
      container.removeEventListener('pointermove', onPointerMove, true);
      container.removeEventListener('pointerup', onPointerUp, true);
      container.removeEventListener('pointercancel', onPointerUp, true);
      window.removeEventListener('resize', onResize);
      try { if (state.overlay && state.overlay.parentElement) state.overlay.parentElement.removeChild(state.overlay); } catch { /* ignore */ }
      try { disposeOverlay && disposeOverlay.dispose && disposeOverlay.dispose(); } catch { /* ignore */ }
    },
  };
}
