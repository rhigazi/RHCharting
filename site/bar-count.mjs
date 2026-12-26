// Balken zählen – Rechteck per Drag aufziehen; zeigt automatisch die Anzahl der Balken.
// Das finale Rechteck wird als native Zeichnung gespeichert (Persistenz/Delete/Edit über Lumen).

const TOOL = 'Balken zählen';
const FONT = '600 12px ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';

export function installBarCount({ chart, container, bars = [] }) {
  let disposed = false;
  let lastView = null;
  let lastCanvas = null;
  let drag = null;
  let raf = 0;

  function toolSelect() {
    const host = container && container.firstElementChild;
    const sr = host && host.shadowRoot;
    return sr ? sr.querySelector('#tool') : null;
  }
  function currentTool() {
    const sel = toolSelect();
    return sel ? sel.value : '';
  }
  function requestRedraw() {
    if (disposed || raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      if (disposed) return;
      try {
        const p = chart.applyOptions({ appearance: {} });
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch { /* ignore */ }
    });
  }
  function resolveColor() {
    try {
      if (lastView && typeof lastView.color === 'function') {
        const c = lastView.color('accent');
        if (typeof c === 'string' && c) return c;
      }
    } catch { /* ignore */ }
    return '#60a5fa';
  }
  function eventPos(e) {
    if (!lastView || !lastCanvas) return null;
    const r = lastCanvas.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    if (x < 0 || x > lastView.width || y < lastView.top || y > lastView.bottom) return null;
    return {
      x: Math.max(0, Math.min(lastView.width, x)),
      y: Math.max(lastView.top, Math.min(lastView.bottom, y)),
    };
  }
  function unprojectAt(e) {
    const pos = eventPos(e);
    if (!pos || !lastView || typeof lastView.unproject !== 'function') return null;
    const p = lastView.unproject({ x: pos.x, y: pos.y });
    if (!p || !Number.isFinite(Number(p[0])) || !Number.isFinite(Number(p[1]))) return null;
    return [Number(p[0]), Number(p[1])];
  }
  function barCountFromPixels(a, b) {
    const step = Number(lastView && lastView.step);
    if (Number.isFinite(step) && step > 0) return Math.max(0, Math.round(Math.abs(b.x - a.x) / step));
    if (lastView && typeof lastView.indexAtTime === 'function' && drag && drag.start && drag.cur) {
      const i1 = lastView.indexAtTime(drag.start[0]);
      const i2 = lastView.indexAtTime(drag.cur[0]);
      if (Number.isFinite(i1) && Number.isFinite(i2)) return Math.max(0, Math.round(Math.abs(i2 - i1)));
    }
    return 0;
  }

  function onPointerDown(e) {
    if (disposed || (e.button !== undefined && e.button !== 0)) return;
    if (currentTool() !== TOOL) return;
    const pos = eventPos(e);
    const anchor = pos ? unprojectAt(e) : null;
    if (!pos || !anchor) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    drag = {
      pointerId: e.pointerId,
      start: anchor,
      cur: anchor,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPos: pos,
      curPos: pos,
    };
    requestRedraw();
  }
  function onPointerMove(e) {
    if (!drag || (drag.pointerId !== undefined && e.pointerId !== drag.pointerId)) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    const pos = eventPos(e);
    const anchor = pos ? unprojectAt(e) : null;
    if (!pos || !anchor) return;
    drag.cur = anchor;
    drag.curPos = pos;
    requestRedraw();
  }
  function finishDrag(e, commit) {
    if (!drag || (e && drag.pointerId !== undefined && e.pointerId !== drag.pointerId)) return;
    if (e) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); }
    const d = drag;
    drag = null;
    if (!commit) { requestRedraw(); return; }
    const pos = e ? eventPos(e) : d.curPos;
    const anchor = (e && pos) ? unprojectAt(e) : d.cur;
    if (pos && anchor) { d.cur = anchor; d.curPos = pos; }
    const moved = Math.hypot(d.curPos.x - d.startPos.x, d.curPos.y - d.startPos.y);
    if (moved < 4) { requestRedraw(); return; }
    const t1 = Math.round(Number(d.start[0])), p1 = Number(d.start[1]);
    const t2 = Math.round(Number(d.cur[0])), p2 = Number(d.cur[1]);
    if (![t1, p1, t2, p2].every(Number.isFinite)) { requestRedraw(); return; }
    let rows = [];
    try {
      const exp = chart.drawings.export();
      rows = exp && Array.isArray(exp.drawings) ? exp.drawings.slice() : [];
    } catch { rows = []; }
    rows.push([TOOL, [t1, p1], [t2, p2]]);
    try {
      chart.drawings.import({ version: 3, drawings: rows });
    } catch (err) {
      console.warn('[bar-count] import', err);
    }
    const sel = toolSelect();
    if (sel && sel.value === TOOL) {
      sel.value = '平移';
      try { sel.dispatchEvent(new Event('change', { bubbles: true })); } catch { /* ignore */ }
    }
    requestRedraw();
  }
  const onPointerUp = (e) => finishDrag(e, true);
  const onPointerCancel = (e) => finishDrag(e, false);

  let disposeOverlay = () => {};
  try {
    disposeOverlay = chart.plugins.use({
      id: 'bar-count',
      setup(api) {
        api.addOverlay({
          draw(ctx, view) {
            if (disposed) return [];
            lastView = view;
            lastCanvas = ctx.canvas;
            if (raf) { /* redraw scheduled */ }
            if (!drag) return [];
            const a = view.project(drag.start);
            const b = view.project(drag.cur);
            if (!a || !b || !Number.isFinite(a.x) || !Number.isFinite(b.x)) return [];
            const color = resolveColor();
            const x1 = Math.min(a.x, b.x), x2 = Math.max(a.x, b.x);
            const y1 = Math.min(a.y, b.y), y2 = Math.max(a.y, b.y);
            const bc = barCountFromPixels(a, b);
            const label = `${bc} Balken`;
            ctx.save();
            ctx.beginPath();
            ctx.rect(0, view.top, view.width, view.bottom - view.top);
            ctx.clip();
            ctx.globalAlpha = 0.08;
            ctx.fillStyle = color;
            ctx.fillRect(x1, y1, x2 - x1, y2 - y1);
            ctx.globalAlpha = 1;
            ctx.strokeStyle = color;
            ctx.lineWidth = 1.4;
            ctx.setLineDash([]);
            ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
            ctx.font = FONT;
            const tw = ctx.measureText(label).width;
            const bw = Math.min(tw + 14, Math.max(44, view.width - 8));
            const tx = Math.max(4, Math.min(view.width - bw - 4, x1 + 6));
            const ty = Math.max(view.top + 4, Math.min(view.bottom - 24, y1 + 6));
            ctx.fillStyle = 'rgba(8,12,20,.9)';
            ctx.beginPath();
            if (ctx.roundRect) ctx.roundRect(tx, ty, bw, 20, 3);
            else ctx.rect(tx, ty, bw, 20);
            ctx.fill();
            ctx.strokeStyle = color;
            ctx.globalAlpha = 0.6;
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.globalAlpha = 1;
            ctx.fillStyle = '#f1f5f9';
            ctx.fillText(label, tx + 7, ty + 14, Math.max(1, bw - 12));
            ctx.restore();
            return [];
          },
        });
        return () => {};
      },
    });
  } catch (e) {
    console.warn('[bar-count] plugin', e);
  }

  if (container) container.addEventListener('pointerdown', onPointerDown, true);
  window.addEventListener('pointermove', onPointerMove, true);
  window.addEventListener('pointerup', onPointerUp, true);
  window.addEventListener('pointercancel', onPointerCancel, true);

  function rowsOfType() {
    let rows = [];
    try {
      const exp = chart.drawings.export();
      rows = exp && Array.isArray(exp.drawings) ? exp.drawings : [];
    } catch { rows = []; }
    return rows;
  }

  function getItems() {
    const out = [];
    rowsOfType().forEach((row, index) => {
      if (!Array.isArray(row) || row[0] !== TOOL) return;
      const t1 = Number(row[1]?.[0]), p1 = Number(row[1]?.[1]);
      const t2 = Number(row[2]?.[0]), p2 = Number(row[2]?.[1]);
      if (![t1, p1, t2, p2].every(Number.isFinite)) return;
      const lo = Math.min(t1, t2), hi = Math.max(t1, t2);
      const count = (Array.isArray(bars) ? bars : []).filter((b) => b && b.time >= lo && b.time <= hi).length;
      out.push({ index, t1, t2, p1, p2, count });
    });
    return out;
  }

  function priceAt(time) {
    if (!Array.isArray(bars) || !bars.length) return 0;
    let best = null;
    for (const bar of bars) {
      if (!bar || !Number.isFinite(Number(bar.time))) continue;
      if (!best || Math.abs(Number(bar.time) - time) < Math.abs(Number(best.time) - time)) best = bar;
    }
    if (!best) return 0;
    const c = Number(best.close);
    if (Number.isFinite(c)) return c;
    const m = (Number(best.high) + Number(best.low)) / 2;
    return Number.isFinite(m) ? m : 0;
  }

  function addRange({ t1, t2, p1, p2 }) {
    const ta = Math.round(Number(t1)), tb = Math.round(Number(t2));
    if (!Number.isFinite(ta) || !Number.isFinite(tb) || ta <= 0 || tb <= 0) {
      throw new TypeError('t1/t2 müssen positive Zeitstempel sein');
    }
    const a = Math.min(ta, tb), b = Math.max(ta, tb);
    const pa = Number.isFinite(Number(p1)) ? Number(p1) : priceAt(a);
    const pb = Number.isFinite(Number(p2)) ? Number(p2) : priceAt(b);
    const rows = rowsOfType().slice();
    rows.push([TOOL, [a, pa], [b, pb]]);
    chart.drawings.import({ version: 3, drawings: rows });
    requestRedraw();
    return getItems();
  }

  function removeAt(index) {
    const rows = rowsOfType().slice();
    if (!Number.isInteger(index) || index < 0 || index >= rows.length || !Array.isArray(rows[index]) || rows[index][0] !== TOOL) {
      throw new TypeError('Ungültiger Balken-Rechteck-Index');
    }
    rows.splice(index, 1);
    chart.drawings.import({ version: 3, drawings: rows });
    requestRedraw();
    return getItems();
  }

  function clear() {
    const rows = rowsOfType().filter((row) => !(Array.isArray(row) && row[0] === TOOL));
    chart.drawings.import({ version: 3, drawings: rows });
    requestRedraw();
    return getItems();
  }

  return {
    getItems,
    addRange,
    removeAt,
    clear,
    dispose() {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      if (container) container.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('pointermove', onPointerMove, true);
      window.removeEventListener('pointerup', onPointerUp, true);
      window.removeEventListener('pointercancel', onPointerCancel, true);
      try { disposeOverlay && disposeOverlay.dispose && disposeOverlay.dispose(); } catch { /* ignore */ }
    },
    requestRedraw,
  };
}
