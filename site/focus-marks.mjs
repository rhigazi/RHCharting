// Chart-Fokus-Markierungen (A10): nummerierte Pins/Rechtecke, Overlay + Persistenz-Helfer.
// Reine Controller-Logik ist DOM-frei testbar; installFocusMarks bindet Canvas/UI an.

export const MAX_FOCUS_MARKS = 100;
export const MAX_NOTE_CHARS = 500;
const MAX_ID_CHARS = 64;

function finiteNumber(value) {
  if (typeof value === 'boolean' || value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function validTime(value) {
  const n = finiteNumber(value);
  if (n === null || n <= 0) return null;
  return Math.round(n);
}

function cleanNote(value) {
  if (value === null || value === undefined) return '';
  if (typeof value !== 'string') return null;
  return value.trim().slice(0, MAX_NOTE_CHARS);
}

export function normalizeFocusMark(raw, fallbackId = '') {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const kindRaw = typeof raw.kind === 'string' ? raw.kind.trim().toLowerCase() : '';
  let kind = kindRaw;
  if (!kind) {
    if (['t1', 't2', 'p1', 'p2'].some((k) => k in raw)) kind = 'rect';
    else if ('time' in raw || 'price' in raw) kind = 'pin';
  }
  const note = cleanNote(raw.note);
  if (note === null) return null;
  const id = String(raw.id == null ? '' : raw.id).trim().slice(0, MAX_ID_CHARS) || fallbackId;
  if (!id) return null;
  if (kind === 'pin') {
    const time = validTime(raw.time);
    const price = finiteNumber(raw.price);
    if (time === null || price === null) return null;
    return { id, kind: 'pin', time, price: Number(price.toFixed(6)), note };
  }
  if (kind === 'rect') {
    const t1 = validTime(raw.t1), t2 = validTime(raw.t2);
    const p1 = finiteNumber(raw.p1), p2 = finiteNumber(raw.p2);
    if ([t1, t2, p1, p2].some((v) => v === null)) return null;
    return {
      id, kind: 'rect',
      t1: Math.min(t1, t2), t2: Math.max(t1, t2),
      p1: Number(Math.min(p1, p2).toFixed(6)), p2: Number(Math.max(p1, p2).toFixed(6)),
      note,
    };
  }
  return null;
}

export function normalizeFocusMarks(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const item of raw.slice(0, MAX_FOCUS_MARKS)) {
    let mark = normalizeFocusMark(item, `fm-${out.length + 1}`);
    if (!mark) continue;
    if (seen.has(mark.id)) {
      const base = mark.id.slice(0, MAX_ID_CHARS - 4);
      let n = out.length + 1;
      let ident = `${base}-${n}`;
      while (seen.has(ident)) { n += 1; ident = `${base}-${n}`; }
      mark = { ...mark, id: ident };
    }
    seen.add(mark.id);
    out.push(mark);
  }
  return out;
}

export function createFocusController({ marks = [], onChange = () => {}, idFactory } = {}) {
  let current = normalizeFocusMarks(marks);
  const makeId = () => {
    if (typeof idFactory === 'function') return String(idFactory()).slice(0, MAX_ID_CHARS);
    const existing = new Set(current.map((m) => m.id));
    let id;
    do {
      id = 'fm-' + Math.random().toString(36).slice(2, 12);
    } while (existing.has(id));
    return id;
  };
  const getMarks = () => current.map((m) => ({ ...m }));
  const emit = () => {
    try { onChange(getMarks()); } catch { /* ignore */ }
  };
  const addMark = (raw) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new TypeError('Markierung muss ein Objekt sein');
    if (current.length >= MAX_FOCUS_MARKS) throw new TypeError(`Maximal ${MAX_FOCUS_MARKS} Fokus-Markierungen`);
    const hasId = typeof raw.id === 'string' && raw.id.trim();
    const id = hasId ? raw.id.trim().slice(0, MAX_ID_CHARS) : makeId();
    const mark = normalizeFocusMark({ ...raw, id }, id);
    if (!mark) throw new TypeError('Ungültige Fokus-Markierung');
    if (current.some((m) => m.id === mark.id)) throw new TypeError('Markierungs-ID existiert bereits');
    current.push(mark);
    emit();
    return { ...mark };
  };
  const addPin = (time, price, note = '') => addMark({ kind: 'pin', time, price, note });
  const addRect = (t1, t2, p1, p2, note = '') => addMark({ kind: 'rect', t1, t2, p1, p2, note });
  const removeMark = (id) => {
    const before = current.length;
    current = current.filter((m) => m.id !== String(id));
    if (current.length === before) return false;
    emit();
    return true;
  };
  const setNote = (id, note) => {
    const clean = cleanNote(note);
    if (clean === null) return false;
    const mark = current.find((m) => m.id === String(id));
    if (!mark) return false;
    mark.note = clean;
    emit();
    return true;
  };
  const clear = () => {
    current = [];
    emit();
    return [];
  };
  const setMarks = (next, { silent = false } = {}) => {
    current = normalizeFocusMarks(next);
    if (!silent) emit();
    return getMarks();
  };
  return {
    getMarks, addMark, addPin, addRect, removeMark, setNote, clear, setMarks,
  };
}

function fmtTime(ms) {
  const d = new Date(Number(ms));
  if (!Number.isFinite(d.getTime())) return '–';
  return d.toISOString().slice(0, 16).replace('T', ' ') + 'Z';
}

function markSummary(mark, index) {
  if (mark.kind === 'pin') {
    return `#${index + 1} Pin · ${fmtTime(mark.time)} · ${Number(mark.price).toFixed(2)}`;
  }
  return `#${index + 1} Rechteck · ${fmtTime(mark.t1)} – ${fmtTime(mark.t2)} · `
    + `${Number(mark.p1).toFixed(2)} – ${Number(mark.p2).toFixed(2)}`;
}

export function installFocusMarks({
  chart, container, bars = [], marks = [], button = null,
  listEl = null, hintEl = null, onChange = null,
} = {}) {
  let disposed = false;
  let mode = false;
  let selectedId = null;
  let drag = null;
  let lastView = null;
  let lastCanvas = null;
  let raf = 0;
  let disposeOverlay = null;

  const controller = createFocusController({
    marks,
    onChange(list) {
      if (typeof onChange === 'function') onChange(list);
      renderList();
      requestRedraw();
    },
  });

  function requestRedraw() {
    if (disposed || raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      if (disposed) return;
      try {
        const p = chart && typeof chart.applyOptions === 'function'
          ? chart.applyOptions({ appearance: {} }) : null;
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch { /* ignore */ }
    });
  }

  function setHint(text) {
    if (hintEl) hintEl.textContent = text;
  }

  function setMode(next) {
    mode = !!next;
    if (!mode) { drag = null; selectedId = null; }
    if (button) {
      if (button.classList) button.classList.toggle('active', mode);
      button.setAttribute('aria-pressed', mode ? 'true' : 'false');
    }
    setHint(mode
      ? 'Markieren: Klick setzt Pin, Ziehen zieht Rechteck, Esc beendet den Modus.'
      : 'Markieren-Modus aus. Bestehende Markierungen im Panel auswählen/löschen.');
    requestRedraw();
  }

  function eventPos(e) {
    if (!lastView || !lastCanvas) return null;
    const r = typeof lastCanvas.getBoundingClientRect === 'function'
      ? lastCanvas.getBoundingClientRect() : { left: 0, top: 0 };
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    if (x < 0 || x > lastView.width || y < lastView.top || y > lastView.bottom) return null;
    return {
      x: Math.max(0, Math.min(lastView.width, x)),
      y: Math.max(lastView.top, Math.min(lastView.bottom, y)),
    };
  }

  function unprojectAt(pos) {
    if (!lastView || typeof lastView.unproject !== 'function') return null;
    const p = lastView.unproject({ x: pos.x, y: pos.y });
    if (!p || !Number.isFinite(Number(p[0])) || !Number.isFinite(Number(p[1]))) return null;
    return [Number(p[0]), Number(p[1])];
  }

  function onPointerDown(e) {
    if (disposed || (e.button !== undefined && e.button !== 0)) return;
    const pos = eventPos(e);
    if (!pos) return;
    if (mode) {
      const anchor = unprojectAt(pos);
      if (!anchor) return;
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      drag = {
        pointerId: e.pointerId, start: anchor, cur: anchor,
        startPos: pos, curPos: pos,
      };
      requestRedraw();
      return;
    }
    // Außerhalb des Modus: Klick auf eine Markierung wählt sie aus (Entf löscht).
    if (lastView && typeof lastView.project === 'function') {
      const hit = findMarkAt(pos);
      if (hit) {
        e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
        selectedId = hit.id;
        requestRedraw();
      } else if (selectedId) {
        selectedId = null;
        requestRedraw();
      }
    }
  }

  function findMarkAt(pos) {
    const list = controller.getMarks();
    for (let i = list.length - 1; i >= 0; i--) {
      const mark = list[i];
      if (mark.kind === 'pin') {
        const p = lastView.project([mark.time, mark.price]);
        if (p && Math.hypot(pos.x - p.x, pos.y - p.y) <= 14) return mark;
      } else {
        const a = lastView.project([mark.t1, mark.p1]);
        const b = lastView.project([mark.t2, mark.p2]);
        if (!a || !b) continue;
        const left = Math.min(a.x, b.x) - 4, right = Math.max(a.x, b.x) + 4;
        const top = Math.min(a.y, b.y) - 4, bottom = Math.max(a.y, b.y) + 4;
        if (pos.x >= left && pos.x <= right && pos.y >= top && pos.y <= bottom) return mark;
      }
    }
    return null;
  }

  function onPointerMove(e) {
    if (!drag || (drag.pointerId !== undefined && e.pointerId !== drag.pointerId)) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    const pos = eventPos(e);
    const anchor = pos ? unprojectAt(pos) : null;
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
    try {
      let created;
      if (moved < 4) {
        created = controller.addPin(Math.round(d.start[0]), d.start[1]);
      } else {
        created = controller.addRect(
          Math.round(d.start[0]), Math.round(d.cur[0]), d.start[1], d.cur[1],
        );
      }
      if (created) selectedId = created.id;
    } catch (err) {
      setHint('Markierung nicht gesetzt: ' + (err && err.message ? err.message : String(err)));
    }
    requestRedraw();
  }
  const onPointerUp = (e) => finishDrag(e, true);
  const onPointerCancel = (e) => finishDrag(e, false);

  function onKeyDown(e) {
    if (disposed) return;
    const tag = (e.target && e.target.tagName ? e.target.tagName : '').toLowerCase();
    const editing = tag === 'input' || tag === 'textarea' || tag === 'select'
      || (e.target && e.target.isContentEditable);
    if (e.key === 'Escape') {
      if (mode || drag || selectedId) {
        e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
        if (mode) setMode(false);
        else { drag = null; selectedId = null; requestRedraw(); }
      }
      return;
    }
    if (editing || !selectedId || drag) return;
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      controller.removeMark(selectedId);
      selectedId = null;
      requestRedraw();
    }
  }

  function drawMark(ctx, view, mark, index) {
    const color = '#f59e0b';
    const selected = mark.id === selectedId;
    const label = `#${index + 1}`;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, view.top, view.width, view.bottom - view.top);
    ctx.clip();
    if (mark.kind === 'pin') {
      const p = view.project([mark.time, mark.price]);
      if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, selected ? 9 : 7, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(245, 158, 11, 0.22)';
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.lineWidth = selected ? 2.4 : 1.7;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        drawBadge(ctx, view, label, p.x + 9, p.y - 18, selected ? color : 'rgba(8,12,20,.92)');
      }
    } else {
      const a = view.project([mark.t1, mark.p1]);
      const b = view.project([mark.t2, mark.p2]);
      if (a && b && Number.isFinite(a.x) && Number.isFinite(b.x)) {
        const x1 = Math.min(a.x, b.x), x2 = Math.max(a.x, b.x);
        const y1 = Math.min(a.y, b.y), y2 = Math.max(a.y, b.y);
        ctx.globalAlpha = 0.12;
        ctx.fillStyle = color;
        ctx.fillRect(x1, y1, x2 - x1, y2 - y1);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = color;
        ctx.lineWidth = selected ? 2.4 : 1.5;
        ctx.setLineDash([]);
        ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
        drawBadge(ctx, view, label, x1 + 6, Math.max(view.top + 4, y1 + 6), 'rgba(8,12,20,.92)');
      }
    }
    ctx.restore();
  }

  function drawBadge(ctx, view, label, x, y, bg) {
    ctx.font = '700 11px ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
    const tw = ctx.measureText(label).width;
    const bw = tw + 12, bh = 18;
    const bx = Math.max(2, Math.min(view.width - bw - 2, x));
    const by = Math.max(view.top + 2, Math.min(view.bottom - bh - 2, y));
    ctx.fillStyle = bg;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(bx, by, bw, bh, 4);
    else ctx.rect(bx, by, bw, bh);
    ctx.fill();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#fde68a';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(label, bx + 6, by + bh / 2 + 0.5);
  }

  function renderList() {
    if (!listEl) return;
    const doc = listEl.ownerDocument || (typeof document !== 'undefined' ? document : null);
    if (!doc || typeof doc.createElement !== 'function') return;
    const marksNow = controller.getMarks();
    const rows = marksNow.map((mark, index) => {
      const row = doc.createElement('div');
      row.className = 'focus-item';
      row.dataset.focusId = mark.id;
      const label = doc.createElement('span');
      label.className = 'focus-label';
      label.textContent = markSummary(mark, index);
      const note = doc.createElement('input');
      note.type = 'text';
      note.className = 'focus-note';
      note.placeholder = 'Notiz (optional)';
      note.maxLength = MAX_NOTE_CHARS;
      note.value = mark.note || '';
      note.addEventListener('change', () => controller.setNote(mark.id, note.value));
      const del = doc.createElement('button');
      del.type = 'button';
      del.className = 'btn focus-del';
      del.textContent = 'Löschen';
      del.title = `Markierung #${index + 1} löschen`;
      del.addEventListener('click', () => {
        if (selectedId === mark.id) selectedId = null;
        controller.removeMark(mark.id);
      });
      row.append(label, note, del);
      return row;
    });
    if (typeof listEl.replaceChildren === 'function') listEl.replaceChildren(...rows);
    else {
      listEl.textContent = '';
      for (const row of rows) listEl.append(row);
    }
  }

  function draw(ctx, view) {
    if (disposed) return [];
    lastView = view;
    lastCanvas = ctx.canvas;
    const marksNow = controller.getMarks();
    marksNow.forEach((mark, index) => drawMark(ctx, view, mark, index));
    if (drag) {
      const a = view.project(drag.start);
      const b = view.project(drag.cur);
      if (a && b && Number.isFinite(a.x) && Number.isFinite(b.x)) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, view.top, view.width, view.bottom - view.top);
        ctx.clip();
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 1.4;
        if (Math.hypot(drag.curPos.x - drag.startPos.x, drag.curPos.y - drag.startPos.y) < 4) {
          ctx.beginPath();
          ctx.arc(a.x, a.y, 7, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.strokeRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
        }
        ctx.restore();
      }
    }
    return [];
  }

  const onButtonClick = () => setMode(!mode);
  if (button) {
    button.addEventListener('click', onButtonClick);
  }
  if (container && typeof container.addEventListener === 'function') {
    container.addEventListener('pointerdown', onPointerDown, true);
    container.addEventListener('pointermove', onPointerMove, true);
    container.addEventListener('pointerup', onPointerUp, true);
    container.addEventListener('pointercancel', onPointerCancel, true);
  }
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('keydown', onKeyDown, true);
  }
  try {
    if (chart && chart.plugins && typeof chart.plugins.use === 'function') {
      disposeOverlay = chart.plugins.use({
        id: 'focus-marks',
        setup(api) {
          api.addOverlay({ draw });
          return () => {};
        },
      });
    }
  } catch (err) {
    console.warn('[focus-marks] plugin', err);
  }

  renderList();
  setHint('Markieren-Modus aus. Bestehende Markierungen im Panel auswählen/löschen.');

  return {
    getMarks: () => controller.getMarks(),
    setMarks: (next, opts) => controller.setMarks(next, opts),
    addMark: (raw) => controller.addMark(raw),
    addPin: (time, price, note) => controller.addPin(time, price, note),
    addRect: (t1, t2, p1, p2, note) => controller.addRect(t1, t2, p1, p2, note),
    removeMark: (id) => {
      const ok = controller.removeMark(id);
      if (ok && selectedId === id) selectedId = null;
      requestRedraw();
      return ok;
    },
    setNote: (id, note) => controller.setNote(id, note),
    clear: () => { const out = controller.clear(); requestRedraw(); return out; },
    setMode,
    get mode() { return mode; },
    requestRedraw,
    dispose() {
      disposed = true;
      if (raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf);
      if (button && typeof button.removeEventListener === 'function') button.removeEventListener('click', onButtonClick);
      if (container && typeof container.removeEventListener === 'function') {
        container.removeEventListener('pointerdown', onPointerDown, true);
        container.removeEventListener('pointermove', onPointerMove, true);
        container.removeEventListener('pointerup', onPointerUp, true);
        container.removeEventListener('pointercancel', onPointerCancel, true);
      }
      if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        window.removeEventListener('keydown', onKeyDown, true);
      }
      try { disposeOverlay && disposeOverlay.dispose && disposeOverlay.dispose(); } catch { /* ignore */ }
    },
  };
}
