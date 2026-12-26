// Range Volume Profile – Lumen-Plugin
// Zeichnet zwischen zwei Zeit-Ankern ein horizontales Volumenprofil (nach Preis-Buckets).
// Volumen jeder Kerze wird gleichmäßig über ihre High-Low-Spanne verteilt (Bar-Level-Schätzung,
// analog zu Lumens eingebautem VPVR). POC und Value Area (70 %) werden hervorgehoben.

const DEFAULT_BINS = 24;
const VA_PCT = 0.70;
const COLORS = {
  outsideFill: 'rgba(110, 140, 190, 0.15)',
  outsideStroke: 'rgba(150, 178, 220, 0.32)',
  insideFill: 'rgba(125, 165, 225, 0.28)',
  insideStroke: 'rgba(168, 200, 240, 0.55)',
  pocFill: 'rgba(125, 211, 252, 0.46)',
  pocStroke: 'rgba(186, 230, 253, 0.92)',
  anchor: 'rgba(226, 232, 240, 0.45)',
  anchorActive: 'rgba(125, 211, 252, 0.9)',
  vaLine: 'rgba(147, 197, 253, 0.55)',
  text: 'rgba(226, 232, 240, 0.82)',
};

function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

function normalizeProfile(p) {
  if (!p || typeof p !== 'object') return null;
  const t1 = Number(p.t1), t2 = Number(p.t2);
  if (!Number.isFinite(t1) || !Number.isFinite(t2) || t1 <= 0 || t2 <= 0) return null;
  const bins = Number.isInteger(p.bins) && p.bins >= 4 && p.bins <= 100 ? p.bins : DEFAULT_BINS;
  return {
    id: typeof p.id === 'string' && p.id ? p.id.slice(0, 64) : 'vp-' + Math.random().toString(36).slice(2, 10),
    t1: Math.min(t1, t2), t2: Math.max(t1, t2), bins,
  };
}

function computeProfile(profile, bars) {
  const t1 = Math.min(profile.t1, profile.t2), t2 = Math.max(profile.t1, profile.t2);
  const bins = profile.bins || DEFAULT_BINS;
  const selected = [];
  let lo = Infinity, hi = -Infinity, totalVol = 0;
  for (const b of bars) {
    if (b.time < t1 || b.time > t2) continue;
    if (!(Number.isFinite(b.high) && Number.isFinite(b.low) && b.high >= b.low)) continue;
    selected.push(b);
    if (b.low < lo) lo = b.low;
    if (b.high > hi) hi = b.high;
    totalVol += Math.max(0, Number(b.volume) || 0);
  }
  if (!selected.length || !Number.isFinite(lo) || !Number.isFinite(hi)) return null;
  if (!(hi > lo)) hi = lo + 1e-9;
  const step = (hi - lo) / bins;
  const vols = new Array(bins).fill(0);
  for (const b of selected) {
    const vol = Math.max(0, Number(b.volume) || 0);
    if (!vol) continue;
    const bLow = Math.max(lo, b.low), bHigh = Math.min(hi, b.high);
    if (bHigh <= bLow) {
      const idx = clamp(Math.floor(((b.low + b.high) / 2 - lo) / step), 0, bins - 1);
      vols[idx] += vol;
      continue;
    }
    const i0 = clamp(Math.floor((bLow - lo) / step), 0, bins - 1);
    const i1 = clamp(Math.floor((bHigh - lo) / step), 0, bins - 1);
    const span = b.high - b.low;
    for (let i = i0; i <= i1; i++) {
      const binLo = lo + i * step, binHi = binLo + step;
      const overlap = Math.min(bHigh, binHi) - Math.max(bLow, binLo);
      if (overlap > 0) vols[i] += vol * overlap / span;
    }
  }
  let maxVol = 0, poc = 0;
  for (let i = 0; i < bins; i++) {
    if (vols[i] > maxVol) { maxVol = vols[i]; poc = i; }
  }
  const profileTotal = vols.reduce((a, b) => a + b, 0);
  let vaLow = poc, vaHigh = poc, vaVol = vols[poc];
  while (profileTotal > 0 && vaVol / profileTotal < VA_PCT && (vaLow > 0 || vaHigh < bins - 1)) {
    const below = vaLow > 0 ? vols[vaLow - 1] : -1;
    const above = vaHigh < bins - 1 ? vols[vaHigh + 1] : -1;
    if (above >= below) { vaHigh++; vaVol += vols[vaHigh]; }
    else { vaLow--; vaVol += vols[vaLow]; }
  }
  return {
    lo, hi, step, vols, bins, maxVol, poc, vaLow, vaHigh,
    pocPrice: lo + (poc + 0.5) * step,
    vah: lo + (vaHigh + 1) * step,
    val: lo + vaLow * step,
    total: profileTotal, barCount: selected.length,
  };
}

export function installVolumeProfile({ chart, container, bars, profiles = [], onChange, button }) {
  const state = {
    profiles: (Array.isArray(profiles) ? profiles : []).map(normalizeProfile).filter(Boolean),
    mode: 'idle', // idle | pick1 | pick2
    pendingT1: null,
    selectedId: null,
    drag: null,
    hoverT: null,
    lastView: null,
    lastCanvas: null,
  };
  const cache = new Map();
  const barTimes = bars.map(b => b.time);
  let raf = 0;
  let disposed = false;

  function profileClones() {
    return state.profiles.map(p => ({ id: p.id, t1: p.t1, t2: p.t2, bins: p.bins }));
  }
  function emitChange() {
    if (typeof onChange === 'function') {
      try { onChange(profileClones()); } catch (e) { console.warn('[volume-profile] onChange', e); }
    }
  }
  function getComputed(p) {
    const key = `${p.t1}|${p.t2}|${p.bins}`;
    let c = cache.get(key);
    if (c === undefined) {
      c = computeProfile(p, bars);
      if (cache.size > 80) cache.clear();
      cache.set(key, c);
    }
    return c;
  }
  function nearestBarIndex(time) {
    if (!barTimes.length) return -1;
    if (time <= barTimes[0]) return 0;
    if (time >= barTimes[barTimes.length - 1]) return barTimes.length - 1;
    let lo = 0, hi = barTimes.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (barTimes[mid] <= time) lo = mid; else hi = mid;
    }
    return (time - barTimes[lo] <= barTimes[hi] - time) ? lo : hi;
  }
  function snapTime(time) {
    const idx = nearestBarIndex(time);
    return idx >= 0 ? barTimes[idx] : time;
  }
  function projectX(view, time) {
    const mid = (view.low + view.high) / 2;
    return view.project([time, mid]).x;
  }
  function requestRedraw() {
    if (disposed || raf) return;
    raf = requestAnimationFrame(async () => {
      raf = 0;
      if (disposed) return;
      try { await chart.applyOptions({ appearance: {} }); } catch (e) { /* Anzeige-Refresh */ }
    });
  }
  function updateButton() {
    if (!button) return;
    button.classList.toggle('active', state.mode !== 'idle');
    button.setAttribute('aria-pressed', state.mode !== 'idle' ? 'true' : 'false');
    if (state.mode === 'pick1') button.textContent = '📊 Volume Profile: Anker 1 klicken …';
    else if (state.mode === 'pick2') button.textContent = '📊 Volume Profile: Anker 2 klicken …';
    else button.textContent = '📊 Volume Profile';
    button.title = state.selectedId
      ? 'Profil ausgewählt – Entf löscht es; Anker links/rechts ziehen zum Anpassen'
      : 'Range Volume Profile zwischen zwei Zeit-Ankern zeichnen';
  }
  function cancelPick() {
    state.mode = 'idle';
    state.pendingT1 = null;
    state.hoverT = null;
    updateButton();
    requestRedraw();
  }

  // ---------------------------------------------------------------- Zeichnen
  function drawProfile(ctx, view, p, c, selected) {
    const xa = projectX(view, p.t1), xb = projectX(view, p.t2);
    const x1 = Math.min(xa, xb), x2 = Math.max(xa, xb);
    const span = x2 - x1;
    if (!(span > 0)) return false;
    const maxW = Math.max(24, Math.min(span * 0.58, view.width - x1 + 8));
    const yMid = (view.top + view.bottom) / 2;

    // Ankerlinien
    ctx.save();
    ctx.lineWidth = selected ? 1.4 : 1;
    ctx.strokeStyle = selected ? COLORS.anchorActive : COLORS.anchor;
    ctx.setLineDash([4, 4]);
    for (const x of [x1, x2]) {
      ctx.beginPath(); ctx.moveTo(x + 0.5, view.top); ctx.lineTo(x + 0.5, view.bottom); ctx.stroke();
    }
    ctx.restore();

    if (!c || !(c.maxVol > 0)) return true;
    const yOf = (price) => view.project([p.t1, price]).y;

    ctx.save();
    ctx.lineWidth = 1;
    // Value-Area-Linien (dezent)
    ctx.strokeStyle = COLORS.vaLine;
    ctx.setLineDash([3, 4]);
    for (const price of [c.vah, c.val]) {
      const y = Math.round(yOf(price)) + 0.5;
      ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x1 + maxW, y); ctx.stroke();
    }
    ctx.setLineDash([]);

    // Balken von niedrigem zu hohem Preis
    for (let i = 0; i < c.bins; i++) {
      const vol = c.vols[i];
      if (!(vol > 0)) continue;
      const w = Math.max(1, (vol / c.maxVol) * maxW);
      const priceLo = c.lo + i * c.step, priceHi = priceLo + c.step;
      const ya = clamp(yOf(priceHi), view.top, view.bottom);
      const yb = clamp(yOf(priceLo), view.top, view.bottom);
      const top = Math.min(ya, yb), h = Math.max(1, Math.abs(yb - ya) - 1);
      const inVA = i >= c.vaLow && i <= c.vaHigh;
      const isPoc = i === c.poc;
      ctx.fillStyle = isPoc ? COLORS.pocFill : (inVA ? COLORS.insideFill : COLORS.outsideFill);
      ctx.strokeStyle = isPoc ? COLORS.pocStroke : (inVA ? COLORS.insideStroke : COLORS.outsideStroke);
      ctx.fillRect(x1 + 1, top, w, h);
      ctx.strokeRect(x1 + 1.5, top + 0.5, Math.max(0.5, w - 1), Math.max(0.5, h - 1));
    }

    // POC-Linie + Label
    const yPoc = Math.round(yOf(c.pocPrice)) + 0.5;
    ctx.strokeStyle = COLORS.pocStroke;
    ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(x1, yPoc); ctx.lineTo(x1 + maxW + 8, yPoc); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = COLORS.text;
    ctx.font = '10px ui-sans-serif, system-ui, sans-serif';
    ctx.textBaseline = 'bottom';
    const pocLabel = `POC ${fmtPrice(c.pocPrice)} · ${c.barCount} Bars`;
    const tw = ctx.measureText(pocLabel).width;
    const tx = Math.min(x1 + maxW + 12, view.width - tw - 4);
    ctx.fillText(pocLabel, tx, clamp(yPoc - 3, view.top + 11, view.bottom - 2));

    // Grab-Handles an den Ankern
    if (selected) {
      ctx.fillStyle = COLORS.anchorActive;
      for (const x of [x1, x2]) {
        ctx.fillRect(x - 3, yMid - 3, 6, 6);
      }
    }
    ctx.restore();
    return true;
  }

  function fmtPrice(v) {
    if (!Number.isFinite(v)) return '–';
    const abs = Math.abs(v);
    const digits = abs >= 1000 ? 2 : abs >= 1 ? 2 : 4;
    return v.toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  }

  function drawAll(ctx, view) {
    let painted = false;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, view.top, view.width, view.bottom - view.top);
    ctx.clip();
    for (const p of state.profiles) {
      const c = getComputed(p);
      if (drawProfile(ctx, view, p, c, p.id === state.selectedId)) painted = true;
    }
    if (state.mode === 'pick2' && state.pendingT1 != null) {
      const x = projectX(view, state.pendingT1);
      ctx.save();
      ctx.strokeStyle = COLORS.anchorActive;
      ctx.lineWidth = 1.3;
      ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.moveTo(x + 0.5, view.top); ctx.lineTo(x + 0.5, view.bottom); ctx.stroke();
      ctx.restore();
      painted = true;
    }
    if ((state.mode === 'pick1' || state.mode === 'pick2') && state.lastView && state.lastCanvas) {
      // optional: dezente Vorschau-Linie folgt der Maus (über state.hoverX)
      if (state.hoverX != null) {
        ctx.save();
        ctx.strokeStyle = 'rgba(226,232,240,.22)';
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 4]);
        ctx.beginPath(); ctx.moveTo(state.hoverX + 0.5, view.top); ctx.lineTo(state.hoverX + 0.5, view.bottom); ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
    return painted;
  }

  // ---------------------------------------------------------------- Interaktion
  function eventPos(e) {
    const c = state.lastCanvas, v = state.lastView;
    if (!c || !v) return null;
    const r = c.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    if (y < v.top || y > v.bottom) return null;
    if (x < 0 || x > v.width) return null;
    return { x, y, v, c };
  }
  function profileX(view, p) {
    return [clamp(projectX(view, p.t1), 0, view.width), clamp(projectX(view, p.t2), 0, view.width)];
  }
  function hitTest(pos) {
    const v = pos.v;
    for (let i = state.profiles.length - 1; i >= 0; i--) {
      const p = state.profiles[i];
      const [xa, xb] = profileX(v, p);
      if (Math.abs(pos.x - xa) <= 8) return { id: p.id, edge: 't1' };
      if (Math.abs(pos.x - xb) <= 8) return { id: p.id, edge: 't2' };
    }
    for (let i = state.profiles.length - 1; i >= 0; i--) {
      const p = state.profiles[i];
      const c = getComputed(p);
      if (!c || !(c.maxVol > 0)) continue;
      const [xa, xb] = profileX(v, p);
      const x1 = Math.min(xa, xb), x2 = Math.max(xa, xb);
      const maxW = Math.max(24, Math.min((x2 - x1) * 0.58, v.width - x1 + 8));
      const yHi = v.project([p.t1, c.hi]).y, yLo = v.project([p.t1, c.lo]).y;
      const top = Math.min(yHi, yLo), bottom = Math.max(yHi, yLo);
      if (pos.x >= x1 - 4 && pos.x <= x1 + maxW + 4 && pos.y >= top && pos.y <= bottom) {
        return { id: p.id, body: true };
      }
    }
    return {};
  }

  function onPointerDown(e) {
    if (e.button !== undefined && e.button !== 0) return;
    const pos = eventPos(e);
    if (!pos) return;
    if (state.mode === 'pick1' || state.mode === 'pick2') {
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      const raw = pos.v.unproject({ x: pos.x, y: pos.y })[0];
      const t = snapTime(raw);
      if (state.mode === 'pick1') {
        state.pendingT1 = t;
        state.mode = 'pick2';
        updateButton();
        requestRedraw();
        return;
      }
      if (t === state.pendingT1) return; // zweiter Klick auf denselben Bar: warten
      addProfile(state.pendingT1, t);
      return;
    }
    const hit = hitTest(pos);
    if (hit.edge) {
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      state.selectedId = hit.id;
      state.drag = { id: hit.id, edge: hit.edge };
      updateButton(); requestRedraw();
    } else if (hit.body) {
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      state.selectedId = hit.id;
      updateButton(); requestRedraw();
    } else if (state.selectedId) {
      state.selectedId = null;
      updateButton(); requestRedraw();
    }
  }

  function onPointerMove(e) {
    if (state.drag) {
      const pos = eventPos(e);
      if (!pos) return;
      const p = state.profiles.find(x => x.id === state.drag.id);
      if (!p) return;
      const t = snapTime(pos.v.unproject({ x: pos.x, y: pos.y })[0]);
      const edge = state.drag.edge;
      if (edge === 't1') p.t1 = t; else p.t2 = t;
      if (p.t1 > p.t2) {
        const tmp = p.t1; p.t1 = p.t2; p.t2 = tmp;
        state.drag.edge = edge === 't1' ? 't2' : 't1';
      }
      if (p.t1 !== p.t2) {
        invalidateProfile(p);
        requestRedraw();
      }
      return;
    }
    if (state.mode === 'pick1' || state.mode === 'pick2') {
      const pos = eventPos(e);
      state.hoverX = pos ? pos.x : null;
      requestRedraw();
    } else if (state.hoverX != null) {
      state.hoverX = null;
    }
  }

  function onPointerUp(e) {
    if (!state.drag) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    const p = state.profiles.find(x => x.id === state.drag.id);
    state.drag = null;
    if (p) {
      if (p.t1 === p.t2) {
        state.profiles = state.profiles.filter(x => x.id !== p.id);
        if (state.selectedId === p.id) state.selectedId = null;
      } else {
        invalidateProfile(p);
        emitChange();
      }
      updateButton(); requestRedraw();
    }
  }

  function onKeyDown(e) {
    const tag = (e.target && e.target.tagName ? e.target.tagName : '').toLowerCase();
    const editing = tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target && e.target.isContentEditable);
    if (e.key === 'Escape' && state.mode !== 'idle') {
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      cancelPick();
      return;
    }
    if (editing) return;
    if ((e.key === 'Delete' || e.key === 'Backspace') && state.selectedId && !state.drag) {
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      state.profiles = state.profiles.filter(p => p.id !== state.selectedId);
      state.selectedId = null;
      updateButton(); emitChange(); requestRedraw();
    }
  }

  function invalidateProfile(p) {
    cache.clear();
  }

  function addProfile(a, b) {
    const t1 = Math.min(a, b), t2 = Math.max(a, b);
    if (!(t2 > t1)) return;
    const p = {
      id: 'vp-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      t1, t2, bins: DEFAULT_BINS,
    };
    state.profiles.push(p);
    state.selectedId = p.id;
    state.mode = 'idle';
    state.pendingT1 = null;
    state.hoverX = null;
    updateButton();
    emitChange();
    requestRedraw();
  }

  if (button) {
    button.addEventListener('click', () => {
      if (state.mode !== 'idle') cancelPick();
      else {
        state.mode = 'pick1';
        state.pendingT1 = null;
        state.selectedId = null;
        state.hoverX = null;
        updateButton();
        requestRedraw();
      }
    });
  }
  container.addEventListener('pointerdown', onPointerDown, true);
  container.addEventListener('pointermove', onPointerMove, true);
  container.addEventListener('pointerup', onPointerUp, true);
  container.addEventListener('pointercancel', onPointerUp, true);
  window.addEventListener('keydown', onKeyDown, true);

  let disposeOverlay = () => {};
  try {
    disposeOverlay = chart.plugins.use({
      id: 'range-volume-profile',
      setup(api) {
        api.addOverlay({
          draw(ctx, view) {
            if (disposed) return [];
            state.lastView = view;
            state.lastCanvas = ctx.canvas;
            const painted = drawAll(ctx, view);
            if (!painted) return [];
            const top = Math.max(0, Number.isFinite(view.top) ? view.top : 0);
            const bottom = Math.min(ctx.canvas.clientHeight || view.bottom, Number.isFinite(view.bottom) ? view.bottom : ctx.canvas.clientHeight);
            return [{ left: 0, top, right: view.width, bottom, kind: 'volume-profile' }];
          },
        });
        return () => {};
      },
    });
  } catch (e) {
    console.warn('[volume-profile] plugin', e);
  }

  updateButton();
  requestRedraw();

  function setProfiles(next) {
    state.profiles = (Array.isArray(next) ? next : []).map(normalizeProfile).filter(Boolean);
    state.selectedId = null;
    state.mode = 'idle';
    state.pendingT1 = null;
    state.drag = null;
    cache.clear();
    updateButton();
    emitChange();
    requestRedraw();
    return profileClones();
  }

  return {
    getProfiles: profileClones,
    setProfiles,
    addProfile(profile) {
      const normalized = normalizeProfile(profile);
      if (!normalized) throw new TypeError('Ungültiges Volume-Profile (t1/t2 erforderlich)');
      return setProfiles([...profileClones(), normalized]);
    },
    removeProfile(id) {
      return setProfiles(profileClones().filter((p) => p.id !== id));
    },
    requestRedraw,
    dispose() {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      container.removeEventListener('pointerdown', onPointerDown, true);
      container.removeEventListener('pointermove', onPointerMove, true);
      container.removeEventListener('pointerup', onPointerUp, true);
      container.removeEventListener('pointercancel', onPointerUp, true);
      window.removeEventListener('keydown', onKeyDown, true);
      try { disposeOverlay && disposeOverlay.dispose && disposeOverlay.dispose(); } catch (e) { /* ignore */ }
    },
  };
}
