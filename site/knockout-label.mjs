// Drag-Unterstützung für das „knock-out Hebel“-Label.
// Die Label-Position wird als Pixel-Offset (labelDx/labelDy) in der Zeichnung
// gespeichert; Standardposition ist unterhalb der Knock-out-Schwelle.

function rowKey(r) {
  if (!Array.isArray(r) || r[0] !== 'knock-out Hebel' || !r[1] || !r[2]) return '';
  return String(r[1][0]) + '|' + String(r[1][1]) + '|' + String(r[2][0]) + '|' + String(r[2][1]);
}

export function installKnockoutLabel({ chart, container }) {
  let disposed = false;
  let drag = null;
  let raf = 0;
  let pending = null;

  function plotCanvas() {
    const host = container && container.firstElementChild;
    const sr = host && host.shadowRoot;
    return sr ? sr.querySelector('#plot') : null;
  }
  function exportRows() {
    try {
      const exp = chart.drawings.export();
      return exp && Array.isArray(exp.drawings) ? exp.drawings : [];
    } catch { return []; }
  }
  function requestRedraw() {
    if (disposed) return;
    try {
      const p = chart.applyOptions({ appearance: {} });
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch { /* ignore */ }
  }
  function findHit(clientX, clientY) {
    const c = plotCanvas();
    if (!c || !c.__koLabelHits) return null;
    const rows = exportRows();
    const valid = new Set(rows.map(rowKey).filter(Boolean));
    const rect = c.getBoundingClientRect();
    const px = clientX - rect.left, py = clientY - rect.top;
    for (const h of c.__koLabelHits.values()) {
      if (!h || !valid.has(h.key)) continue;
      if (px >= h.left && px <= h.right && py >= h.top && py <= h.bottom) return h;
    }
    return null;
  }

  function applyUpdate(clientX, clientY) {
    if (!drag) return;
    const rows = exportRows();
    const idx = rows.findIndex((r) => rowKey(r) === drag.key);
    if (idx < 0) return;
    const row = rows[idx];
    const dx = Math.round(drag.origDx + (clientX - drag.startX));
    const dy = Math.round(drag.origDy + (clientY - drag.startY));
    if (dx === drag.lastDx && dy === drag.lastDy) return;
    drag.lastDx = dx; drag.lastDy = dy;
    const next = structuredClone(row);
    next[4] = {
      color: 'accent',
      style: 'solid',
      width: 1,
      ...(next[4] || {}),
      labelDx: dx,
      labelDy: dy,
    };
    const out = rows.map((r, i) => (i === idx ? next : r));
    try {
      chart.drawings.import({ version: 3, drawings: out });
    } catch (e) {
      console.warn('[knockout-label] import', e);
    }
    requestRedraw();
  }
  function scheduleUpdate(clientX, clientY) {
    pending = { x: clientX, y: clientY };
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      if (!drag || !pending) return;
      const { x, y } = pending;
      pending = null;
      applyUpdate(x, y);
    });
  }

  const onPointerDown = (e) => {
    if (disposed || (e.button !== undefined && e.button !== 0)) return;
    const hit = findHit(e.clientX, e.clientY);
    if (!hit) return;
    const row = exportRows().find((r) => rowKey(r) === hit.key);
    if (!row) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    drag = {
      pointerId: e.pointerId,
      key: hit.key,
      startX: e.clientX, startY: e.clientY,
      origDx: Number(row[4]?.labelDx) || 0,
      origDy: Number(row[4]?.labelDy) || 0,
      lastDx: Number(row[4]?.labelDx) || 0,
      lastDy: Number(row[4]?.labelDy) || 0,
    };
  };
  const onPointerMove = (e) => {
    if (!drag || (drag.pointerId !== undefined && e.pointerId !== drag.pointerId)) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    scheduleUpdate(e.clientX, e.clientY);
  };
  const endDrag = (e) => {
    if (!drag || (drag.pointerId !== undefined && e.pointerId !== drag.pointerId)) return;
    if (e && e.type === 'pointerup') {
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    }
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    pending = null;
    const x = e ? e.clientX : drag.startX, y = e ? e.clientY : drag.startY;
    applyUpdate(x, y);
    drag = null;
  };

  if (container) container.addEventListener('pointerdown', onPointerDown, true);
  window.addEventListener('pointermove', onPointerMove, true);
  window.addEventListener('pointerup', endDrag, true);
  window.addEventListener('pointercancel', endDrag, true);

  function getItems() {
    const out = [];
    exportRows().forEach((row, index) => {
      if (!Array.isArray(row) || row[0] !== 'knock-out Hebel') return;
      out.push({
        index,
        key: rowKey(row),
        labelDx: Number(row[4]?.labelDx) || 0,
        labelDy: Number(row[4]?.labelDy) || 0,
      });
    });
    return out;
  }

  function resetOffsets() {
    const rows = exportRows().map((row) => {
      if (!Array.isArray(row) || row[0] !== 'knock-out Hebel' || !row[4] || typeof row[4] !== 'object') return row;
      const style = { ...row[4] };
      delete style.labelDx;
      delete style.labelDy;
      return [row[0], row[1], row[2], row[3], style];
    });
    chart.drawings.import({ version: 3, drawings: rows });
    requestRedraw();
    return getItems();
  }

  return {
    getItems,
    resetOffsets,
    dispose() {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      if (container) container.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('pointermove', onPointerMove, true);
      window.removeEventListener('pointerup', endDrag, true);
      window.removeEventListener('pointercancel', endDrag, true);
    },
    requestRedraw,
  };
}
