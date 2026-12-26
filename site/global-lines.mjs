// VerticalLineAllChart – globale vertikale Zeitmarkierungen, sichtbar in allen Datensätzen.
// Die Linien werden zentral unter /api/global-lines (state/_global_lines.json) gespeichert und
// bei jedem Chart-/Datensatz-Wechsel anhand ihres Zeitstempels (UTC ms) neu projiziert.
// Platzieren über das Zeichenmenü (Gruppe „Lines“ → VerticalLineAllChart), danach in den Chart klicken.
// Ziehen verschiebt die Linie, Entf/Backspace löscht sie, Pfeil links/rechts schiebt sie bar-weise.

const API = '/api/global-lines';
const CACHE_KEY = 'lumen.pine.global_lines.v1';
const LINE_COLOR = '#c084fc';
const LABEL_TEXT = '#f5d0fe';
const LABEL_BG = 'rgba(8, 12, 20, 0.93)';

function normalizeLines(raw) {
  const out = [];
  const list = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.lines) ? raw.lines : []);
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const time = Number(item.time);
    if (!Number.isFinite(time) || time <= 0) continue;
    const id = typeof item.id === 'string' && item.id ? item.id.slice(0, 64) : ('gl-' + Math.random().toString(36).slice(2, 10));
    out.push({ id, time: Math.round(time) });
  }
  return out;
}

function fmtLineTime(ms, intervalMs) {
  const d = new Date(Number(ms));
  if (!Number.isFinite(d.getTime())) return '–';
  const p = (n) => String(n).padStart(2, '0');
  const date = `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`;
  return Number(intervalMs) >= 86400000 ? date : `${date} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

export function installGlobalLines({ chart, container, bars, intervalMs }) {
  const state = {
    lines: [],
    selectedId: null,
    drag: null,
    mode: 'idle', // idle | pick
    lastView: null,
    lastCanvas: null,
    prevStatus: null,
  };
  let raf = 0;
  let disposed = false;
  let saveTimer = null;
  const barTimes = (Array.isArray(bars) ? bars : []).map((b) => b.time);

  function requestRedraw() {
    if (disposed || raf) return;
    raf = requestAnimationFrame(async () => {
      raf = 0;
      if (disposed) return;
      try { await chart.applyOptions({ appearance: {} }); } catch { /* refresh */ }
    });
  }
  function nearestBarTime(t) {
    if (!barTimes.length) return Math.round(t);
    if (t <= barTimes[0]) return barTimes[0];
    if (t >= barTimes[barTimes.length - 1]) return barTimes[barTimes.length - 1];
    let lo = 0, hi = barTimes.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (barTimes[mid] <= t) lo = mid; else hi = mid;
    }
    return (t - barTimes[lo] <= barTimes[hi] - t) ? barTimes[lo] : barTimes[hi];
  }
  function showHint(text) {
    const el = document.getElementById('status');
    if (!el) return;
    if (state.prevStatus == null) state.prevStatus = el.textContent;
    el.textContent = text;
  }
  function restoreHint() {
    const el = document.getElementById('status');
    if (el && state.prevStatus != null) el.textContent = state.prevStatus;
    state.prevStatus = null;
  }
  function armPlacement() {
    state.mode = 'pick';
    state.selectedId = null;
    state.drag = null;
    showHint('VerticalLineAllChart: in den Chart klicken, um die Zeitmarkierung zu setzen (Esc bricht ab)');
    requestRedraw();
  }
  function cancelPlacement() {
    if (state.mode !== 'pick') return;
    state.mode = 'idle';
    restoreHint();
    requestRedraw();
  }

  async function loadLines() {
    try {
      const r = await fetch(API, { cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const data = await r.json();
      state.lines = normalizeLines(data);
      try { localStorage.setItem(CACHE_KEY, JSON.stringify(state.lines)); } catch { /* ignore */ }
    } catch (e) {
      console.warn('[global-lines] load', e);
      try { state.lines = normalizeLines(JSON.parse(localStorage.getItem(CACHE_KEY) || '[]')); } catch { state.lines = []; }
    }
    requestRedraw();
  }
  async function persistNow() {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(state.lines)); } catch { /* ignore */ }
    const r = await fetch(API, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lines: state.lines.map((l) => ({ id: l.id, time: l.time })) }),
    });
    const out = await r.json().catch(() => ({}));
    if (!r.ok || !out.ok) throw new Error(out.error || ('HTTP ' + r.status));
  }
  async function saveNow() {
    try { await persistNow(); } catch (e) { console.warn('[global-lines] save', e); }
  }
  function scheduleSave() {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(state.lines)); } catch { /* ignore */ }
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { saveTimer = null; saveNow(); }, 180);
    requestRedraw();
  }

  // ---------------------------------------------------------------- Zeichnen
  function drawAll(ctx, view) {
    const mid = (view.low + view.high) / 2;
    const visible = [];
    for (const line of state.lines) {
      const x = view.project([line.time, mid]).x;
      if (Number.isFinite(x) && x >= -2 && x <= view.width + 2) visible.push({ line, x });
    }
    if (!visible.length) return [];
    visible.sort((a, b) => a.x - b.x);
    const rowRight = [-Infinity, -Infinity, -Infinity];
    const rects = [];
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, view.top, view.width, view.bottom - view.top);
    ctx.clip();
    for (const { line, x } of visible) {
      const selected = line.id === state.selectedId;
      ctx.save();
      // dunkler Halo + klare Linie über die gesamte Preisspanne
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(5, 8, 14, 0.62)';
      ctx.lineWidth = selected ? 4.0 : 3.2;
      ctx.beginPath(); ctx.moveTo(x, view.top); ctx.lineTo(x, view.bottom); ctx.stroke();
      ctx.strokeStyle = LINE_COLOR;
      ctx.lineWidth = selected ? 2.2 : 1.5;
      ctx.beginPath(); ctx.moveTo(x, view.top); ctx.lineTo(x, view.bottom); ctx.stroke();

      // Zeit-Label oben (UTC), kollisionsfrei in Reihen
      const label = fmtLineTime(line.time, intervalMs);
      ctx.font = '600 10px ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
      const tw = ctx.measureText(label).width;
      const bw = tw + 10;
      let lx = x + 4;
      if (lx + bw > view.width - 2) lx = x - bw - 4;
      lx = Math.max(2, Math.min(view.width - bw - 2, lx));
      let row = 0;
      while (row < rowRight.length && lx <= rowRight[row] + 3) row++;
      if (row >= rowRight.length) row = rowRight.length - 1;
      rowRight[row] = lx + bw;
      const ly = view.top + 15 + row * 17;
      ctx.fillStyle = LABEL_BG;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(lx, ly - 12, bw, 16, 3);
      else ctx.rect(lx, ly - 12, bw, 16);
      ctx.fill();
      ctx.strokeStyle = LINE_COLOR;
      ctx.globalAlpha = selected ? 0.95 : 0.6;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = LABEL_TEXT;
      ctx.fillText(label, lx + 5, ly);

      // Anfasser oben (nur wenn ausgewählt)
      if (selected) {
        ctx.fillStyle = LINE_COLOR;
        ctx.fillRect(x - 3.5, view.top + 2, 7, 7);
      }
      ctx.restore();
      rects.push({
        left: Math.max(0, x - 4), top: Math.max(0, view.top),
        right: Math.min(view.width, Math.max(x + 6, lx + bw + 2)),
        bottom: Math.min(ctx.canvas.clientHeight || view.bottom, view.bottom),
        kind: 'global-line',
      });
    }
    ctx.restore();
    return rects;
  }

  // ---------------------------------------------------------------- Interaktion
  function eventPos(e) {
    const c = state.lastCanvas, v = state.lastView;
    if (!c || !v) return null;
    const r = c.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    if (x < 0 || x > v.width || y < v.top || y > v.bottom) return null;
    return { x, y, v };
  }
  function hitLine(pos) {
    if (!state.lines.length) return null;
    const mid = (pos.v.low + pos.v.high) / 2;
    let best = null, bestDist = 8;
    for (const line of state.lines) {
      const x = pos.v.project([line.time, mid]).x;
      if (!Number.isFinite(x)) continue;
      const d = Math.abs(pos.x - x);
      if (d <= bestDist) { best = line; bestDist = d; }
    }
    return best;
  }
  function onPointerDown(e) {
    if (e.button !== undefined && e.button !== 0) return;
    const pos = eventPos(e);
    if (!pos) return;
    if (state.mode === 'pick') {
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      const t = nearestBarTime(pos.v.unproject({ x: pos.x, y: pos.y })[0]);
      const line = { id: 'gl-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), time: Math.round(t) };
      state.lines.push(line);
      state.selectedId = line.id;
      state.mode = 'idle';
      restoreHint();
      scheduleSave();
      return;
    }
    const hit = hitLine(pos);
    if (hit) {
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      state.selectedId = hit.id;
      state.drag = { id: hit.id };
      requestRedraw();
    } else if (state.selectedId) {
      state.selectedId = null;
      requestRedraw();
    }
  }
  function onPointerMove(e) {
    if (!state.drag) return;
    const pos = eventPos(e);
    if (!pos) return;
    const line = state.lines.find((l) => l.id === state.drag.id);
    if (!line) return;
    const t = Math.round(nearestBarTime(pos.v.unproject({ x: pos.x, y: pos.y })[0]));
    if (t !== line.time) {
      line.time = t;
      scheduleSave();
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
  function onKeyDown(e) {
    const tag = (e.target && e.target.tagName ? e.target.tagName : '').toLowerCase();
    const editing = tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target && e.target.isContentEditable);
    if (e.key === 'Escape') {
      if (state.mode === 'pick') {
        e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
        cancelPlacement();
      } else if (state.selectedId) {
        state.selectedId = null;
        requestRedraw();
      }
      return;
    }
    if (editing) return;
    if (!state.selectedId || state.drag) return;
    const line = state.lines.find((l) => l.id === state.selectedId);
    if (!line) return;
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      state.lines = state.lines.filter((l) => l.id !== state.selectedId);
      state.selectedId = null;
      scheduleSave();
      return;
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      if (!barTimes.length) return;
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      let idx = 0;
      for (let i = 0; i < barTimes.length; i++) { if (barTimes[i] <= line.time) idx = i; else break; }
      idx = Math.max(0, Math.min(barTimes.length - 1, idx + (e.key === 'ArrowRight' ? 1 : -1)));
      line.time = barTimes[idx];
      scheduleSave();
    }
  }

  // Menüeintrag in der Lumen-Toolbar (Gruppe Lines) abfangen
  const host = container.firstElementChild;
  const shadowRoot = host && host.shadowRoot;
  const onRootClick = (ev) => {
    const target = ev.target;
    const btn = target && target.closest ? target.closest('[data-drawing-tool="VerticalLineAllChart"]') : null;
    if (btn) setTimeout(armPlacement, 0);
  };
  if (shadowRoot) shadowRoot.addEventListener('click', onRootClick, true);

  container.addEventListener('pointerdown', onPointerDown, true);
  container.addEventListener('pointermove', onPointerMove, true);
  container.addEventListener('pointerup', onPointerUp, true);
  container.addEventListener('pointercancel', onPointerUp, true);
  window.addEventListener('keydown', onKeyDown, true);

  let disposeOverlay = () => {};
  try {
    disposeOverlay = chart.plugins.use({
      id: 'global-lines',
      setup(api) {
        api.addOverlay({
          draw(ctx, view) {
            if (disposed) return [];
            state.lastView = view;
            state.lastCanvas = ctx.canvas;
            return drawAll(ctx, view);
          },
        });
        return () => {};
      },
    });
  } catch (e) {
    console.warn('[global-lines] plugin', e);
  }

  loadLines();

  function getLines() { return state.lines.map((l) => ({ id: l.id, time: l.time })); }
  async function applyLines(next) {
    state.lines = normalizeLines(next);
    state.selectedId = null;
    state.mode = 'idle';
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
    addLine(line) {
      const time = Number(line && line.time);
      if (!Number.isFinite(time) || time <= 0) throw new TypeError('time muss eine positive Zahl sein');
      const next = [...getLines(), line && line.id ? { id: line.id, time } : { time }];
      return applyLines(next);
    },
    removeLine(id) {
      return applyLines(getLines().filter((l) => l.id !== id));
    },
    clear() {
      return applyLines([]);
    },
    requestRedraw,
    dispose() {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      if (saveTimer) clearTimeout(saveTimer);
      if (shadowRoot) shadowRoot.removeEventListener('click', onRootClick, true);
      container.removeEventListener('pointerdown', onPointerDown, true);
      container.removeEventListener('pointermove', onPointerMove, true);
      container.removeEventListener('pointerup', onPointerUp, true);
      container.removeEventListener('pointercancel', onPointerUp, true);
      window.removeEventListener('keydown', onKeyDown, true);
      try { disposeOverlay && disposeOverlay.dispose && disposeOverlay.dispose(); } catch { /* ignore */ }
    },
  };
}
