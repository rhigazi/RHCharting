// fifty percent – Lumen-Zeichentool im Menü „Fib & Gann“.
// Zwei Klicks wählen einen Zeitbereich. Das Tool ermittelt darin automatisch
// Minimum und Maximum der Kurse und zeichnet:
//   – Oberkante (Maximum) und Unterkante (Minimum) der Messung als dünne Linien
//   – auf Höhe des 50%-Levels ((Min + Max) / 2) eine rote gestrichelte Linie
// Klick auf Ober-/Unterkante: wählt die fifty-percent-Zeichnung aus (löschbar).
// Klick auf die rote 50%-Linie: erzeugt eine native gestrichelte Trendlinie
// inklusive Preis-Level-Text daneben. Wird danach die fifty-percent-Zeichnung
// gelöscht, bleiben Linie und Preis-Level erhalten.

function fmtPrice(v) {
  if (!Number.isFinite(v)) return '–';
  const abs = Math.abs(v);
  const digits = abs >= 1 ? 2 : 4;
  return v.toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function rangeStatsFor(row, bars) {
  const a = row && row[1], b = row && row[2];
  if (!a || !b) return null;
  const t1 = Math.min(Number(a[0]), Number(b[0]));
  const t2 = Math.max(Number(a[0]), Number(b[0]));
  let lo = Infinity, hi = -Infinity;
  if (Array.isArray(bars)) {
    for (const bar of bars) {
      if (!bar || !(bar.time >= t1 && bar.time <= t2)) continue;
      const l = Number(bar.low), h = Number(bar.high);
      if (Number.isFinite(l) && l < lo) lo = l;
      if (Number.isFinite(h) && h > hi) hi = h;
    }
  }
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) {
    const p1 = Number(a[1]), p2 = Number(b[1]);
    if (!Number.isFinite(p1) || !Number.isFinite(p2)) return null;
    lo = Math.min(p1, p2);
    hi = Math.max(p1, p2);
  }
  return { lo, hi, mid: (lo + hi) / 2, t1, t2 };
}

function sameHorizontalLine(r, t1, t2, price) {
  if (!Array.isArray(r) || r[0] !== '趋势线' || r[4]?.style !== 'dashed') return false;
  const p1 = r[1], p2 = r[2];
  if (!p1 || !p2) return false;
  const tol = Math.max(1e-8, Math.abs(price) * 1e-6);
  const timesMatch = (Math.abs(Number(p1[0]) - t1) <= 1 && Math.abs(Number(p2[0]) - t2) <= 1)
    || (Math.abs(Number(p1[0]) - t2) <= 1 && Math.abs(Number(p2[0]) - t1) <= 1);
  return timesMatch && Math.abs(Number(p1[1]) - price) <= tol && Math.abs(Number(p2[1]) - price) <= tol;
}

function sameTextLabel(r, t, price, label) {
  if (!Array.isArray(r) || r[0] !== '文字' || r[3] !== label) return false;
  const a = r[1];
  if (!a) return false;
  const tol = Math.max(1e-8, Math.abs(price) * 1e-6);
  return Math.abs(Number(a[0]) - t) <= 1000 && Math.abs(Number(a[1]) - price) <= tol;
}

export function installFiftyPercent({ chart, bars, container }) {
  let disposed = false;
  let lastView = null;
  let lastCanvas = null;
  let downCandidate = null;

  const requestRedraw = () => {
    if (disposed) return;
    try {
      const p = chart.applyOptions({ appearance: {} });
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch { /* ignore */ }
  };

  function toolSelect() {
    const host = container && container.firstElementChild;
    const sr = host && host.shadowRoot;
    return sr ? sr.querySelector('#tool') : null;
  }
  function currentTool() {
    const sel = toolSelect();
    return sel ? sel.value : '';
  }
  function exportRows() {
    try {
      const exp = chart.drawings.export();
      return exp && Array.isArray(exp.drawings) ? exp.drawings : [];
    } catch { return []; }
  }

  // Textzeichnung soll links neben dem linken Linienende liegen (Lumen-Text ist linksbündig).
  function labelAnchorTime(tLeft, price, label) {
    let width = label.length * 6.5;
    try {
      const c = lastCanvas && lastCanvas.getContext && lastCanvas.getContext('2d');
      if (c) {
        c.save(); c.font = '11px ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
        const w = c.measureText(label).width;
        if (Number.isFinite(w) && w > 0) width = w;
        c.restore();
      }
    } catch { /* ignore */ }
    if (lastView && typeof lastView.project === 'function' && typeof lastView.unproject === 'function') {
      const xLeft = lastView.project([tLeft, price]).x;
      const targetX = Math.max(2, xLeft - width - 8);
      const p = lastView.unproject({ x: targetX, y: lastView.project([tLeft, price]).y });
      const tt = Number(Array.isArray(p) ? p[0] : (p && p.time));
      if (Number.isFinite(tt)) return Math.round(tt);
    }
    return Math.round(tLeft);
  }

  function findHitAt(clientX, clientY) {
    if (!lastView || !lastCanvas) return null;
    const r = lastCanvas.getBoundingClientRect();
    const x = clientX - r.left;
    const y = clientY - r.top;
    if (y < lastView.top || y > lastView.bottom) return null;
    const rows = exportRows();
    for (let i = rows.length - 1; i >= 0; i--) {
      const row = rows[i];
      if (!Array.isArray(row) || row[0] !== 'fifty percent' || row[4]?.hidden) continue;
      const stat = rangeStatsFor(row, bars);
      if (!stat) continue;
      const x1 = lastView.project([stat.t1, stat.mid]).x;
      const x2 = lastView.project([stat.t2, stat.mid]).x;
      const left = Math.min(x1, x2), right = Math.max(x1, x2);
      if (!(right >= left)) continue;
      if (x < left - 4 || x > right + 4) continue;
      const yMid = lastView.project([stat.t1, stat.mid]).y;
      const yHi = lastView.project([stat.t1, stat.hi]).y;
      const yLo = lastView.project([stat.t1, stat.lo]).y;
      if (![yMid, yHi, yLo].every(Number.isFinite)) continue;
      const dMid = Math.abs(y - yMid), dHi = Math.abs(y - yHi), dLo = Math.abs(y - yLo);
      const nearest = Math.min(dMid, dHi, dLo);
      if (nearest > 8) continue;
      const kind = nearest === dMid ? 'center' : 'edge';
      return { row, stat, index: i, kind };
    }
    return null;
  }

  function materialize(hit) {
    if (!hit || !hit.stat) return;
    const { t1, t2, mid } = hit.stat;
    const ta = Math.round(Number(t1)), tb = Math.round(Number(t2));
    const price = Number(mid);
    if (!Number.isFinite(ta) || !Number.isFinite(tb) || !Number.isFinite(price)) return;
    const rows = exportRows().slice();
    const label = `50 % · ${fmtPrice(price)}`;
    const textTime = labelAnchorTime(ta, price, label);
    const hasLine = rows.some((r) => sameHorizontalLine(r, ta, tb, price));
    const hasText = rows.some((r) => sameTextLabel(r, textTime, price, label));
    if (hasLine && hasText) {
      requestRedraw();
      return;
    }
    if (!hasLine) rows.push(['趋势线', [ta, price], [tb, price], { color: 'down', style: 'dashed', width: 2 }]);
    if (!hasText) rows.push(['文字', [textTime, price], [textTime, price], label, { color: 'down', style: 'solid', width: 1 }]);
    try {
      chart.drawings.import({ version: 3, drawings: rows });
    } catch (e) {
      console.warn('[fifty-percent] line import', e);
    }
    requestRedraw();
  }

  // Klick auf eine fünfzig-prozent-Zeichnung:
  //  – Werkzeug noch aktiv: auf Pan umschalten, damit Lumen die Zeichnung
  //    beim selben Klick auswählt (Ober-/Unterkante → auswählen/löschen).
  //  – Klick auf die 50%-Linie: nach dem pointerup native gestrichelte Linie
  //    samt Preis-Level-Text erzeugen.
  function onPointerDown(e) {
    if (disposed || (e.button !== undefined && e.button !== 0)) return;
    downCandidate = null;
    const tool = currentTool();
    const hit = findHitAt(e.clientX, e.clientY);
    if (!hit) return;

    let activeTool = tool;
    if (tool === 'fifty percent') {
      const sel = toolSelect();
      if (sel) {
        sel.value = '平移';
        try { sel.dispatchEvent(new Event('change', { bubbles: true })); } catch { /* ignore */ }
      }
      activeTool = '平移';
    }
    if (activeTool !== '平移') return;
    if (hit.kind !== 'center') return; // Kanten nur auswählen, nichts materialisieren

    downCandidate = {
      pointerId: e.pointerId,
      x: e.clientX, y: e.clientY,
      thing: hit,
    };
  }

  function onPointerUp(e) {
    const c = downCandidate;
    if (!c) return;
    if (c.pointerId !== undefined && e.pointerId !== c.pointerId) return;
    downCandidate = null;
    if (Math.hypot(e.clientX - c.x, e.clientY - c.y) > 5) return;
    // nach Lumen-Verarbeitung ausführen, damit Auswahl/Drag-State stabil bleibt
    setTimeout(() => {
      if (disposed) return;
      const fresh = findHitAt(c.x, c.y) || c.thing;
      if (fresh && fresh.kind === 'center') materialize(fresh);
    }, 0);
  }

  function onPointerCancel() { downCandidate = null; }

  let disposeOverlay = () => {};
  try {
    disposeOverlay = chart.plugins.use({
      id: 'fifty-percent',
      setup(api) {
        api.addOverlay({
          draw(ctx, view) {
            if (!disposed) {
              lastView = view;
              lastCanvas = ctx.canvas;
            }
            return [];
          },
        });
        return () => {};
      },
    });
  } catch (e) {
    console.warn('[fifty-percent] plugin', e);
  }

  if (container) {
    container.addEventListener('pointerdown', onPointerDown, true);
    container.addEventListener('pointerup', onPointerUp, true);
    container.addEventListener('pointercancel', onPointerCancel, true);
  }

  function getRanges() {
    const out = [];
    exportRows().forEach((row, index) => {
      if (!Array.isArray(row) || row[0] !== 'fifty percent' || row[4]?.hidden) return;
      const stat = rangeStatsFor(row, bars);
      if (!stat) return;
      out.push({ index, t1: stat.t1, t2: stat.t2, lo: stat.lo, hi: stat.hi, mid: stat.mid });
    });
    return out;
  }

  function priceAtTime(time) {
    if (Array.isArray(bars) && bars.length) {
      let best = null;
      for (const bar of bars) {
        if (!bar || !Number.isFinite(Number(bar.time))) continue;
        if (!best || Math.abs(Number(bar.time) - time) < Math.abs(Number(best.time) - time)) best = bar;
      }
      if (best) {
        const c = Number(best.close);
        if (Number.isFinite(c)) return c;
        const m = (Number(best.high) + Number(best.low)) / 2;
        if (Number.isFinite(m)) return m;
      }
    }
    return 0;
  }

  function addRange(t1, t2) {
    const ta = Math.round(Number(t1)), tb = Math.round(Number(t2));
    if (!Number.isFinite(ta) || !Number.isFinite(tb) || ta <= 0 || tb <= 0) {
      throw new TypeError('t1/t2 müssen positive Zeitstempel sein');
    }
    const a = Math.min(ta, tb), b = Math.max(ta, tb);
    const rows = exportRows().slice();
    rows.push(['fifty percent', [a, priceAtTime(a)], [b, priceAtTime(b)], null, {}]);
    chart.drawings.import({ version: 3, drawings: rows });
    requestRedraw();
    return getRanges();
  }

  function materializeAt(index) {
    const ranges = getRanges();
    const chosen = index === undefined ? ranges[0] : ranges.find((r) => r.index === index);
    if (!chosen) throw new TypeError('Keine fifty-percent-Zeichnung gefunden');
    materialize({ stat: chosen });
    return { index: chosen.index, t1: chosen.t1, t2: chosen.t2, mid: chosen.mid };
  }

  function clear() {
    const rows = exportRows().filter((row) => !(Array.isArray(row) && row[0] === 'fifty percent'));
    chart.drawings.import({ version: 3, drawings: rows });
    requestRedraw();
    return getRanges();
  }

  return {
    getRanges,
    addRange,
    materializeAt,
    clear,
    dispose() {
      disposed = true;
      if (container) {
        container.removeEventListener('pointerdown', onPointerDown, true);
        container.removeEventListener('pointerup', onPointerUp, true);
        container.removeEventListener('pointercancel', onPointerCancel, true);
      }
      try { disposeOverlay && disposeOverlay.dispose && disposeOverlay.dispose(); } catch { /* ignore */ }
    },
    requestRedraw,
  };
}
