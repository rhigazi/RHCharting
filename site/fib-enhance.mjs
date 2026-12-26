// Fibonacci-Retracement-Klarheit – Lumen-Plugin
// Lumen zeichnet Fib-Retracement-Linien standardmäßig 1px dünn in der Theme-Farbe.
// Dieses Overlay legt über jedes Fibonacci-Retracement klare, kontrastreiche horizontale
// Linien (mit dunklem Halo), damit die Level auch zwischen Kerzen/Grid eindeutig ablesbar sind.
// Die Original-Zeichnung inklusive ihrer Level-Labels bleibt unverändert editierbar; Anker/Level
// werden live aus chart.drawings.export() gelesen. Es werden KEINE zusätzlichen Labels gezeichnet.

const DEFAULT_LEVELS = [0, 0.382, 0.5, 0.618, 1, 1.382, 1.5, 1.618, 2];
const PALETTE = {
  accent: '#9ec5ff',
  up: '#4ade80',
  down: '#fb7185',
  ink: '#f1f5f9',
  'study-3': '#fcd34d',
};

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  if (h.length === 3) return [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16)];
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function resolveColor(view, token) {
  const key = token || 'accent';
  let c = null;
  try { c = typeof view.color === 'function' ? view.color(key) : null; } catch { c = null; }
  if (typeof c === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c.trim())) {
    const rgb = hexToRgb(c.trim());
    const lum = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
    if (lum >= 120) return c.trim();
    const k = 0.45; // zu dunkle Theme-Farbe Richtung Weiß aufhellen
    const light = rgb.map(v => Math.round(v + (255 - v) * k));
    return `rgb(${light[0]}, ${light[1]}, ${light[2]})`;
  }
  return PALETTE[key] || PALETTE.accent;
}

function fmtPrice(v) {
  if (!Number.isFinite(v)) return '–';
  const abs = Math.abs(v);
  const digits = abs >= 1000 ? 2 : abs >= 1 ? 2 : 4;
  return v.toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

// Maximal erreichter Retracement-Grad im Zeitbereich zwischen den beiden Ankern (High/Low der Bars).
// 0 = Anker A, 1 = Anker B; Werte > 1 bedeuten ein Überschießen über B hinaus.
function computeMaxRetracement(a, b, bars, scale = 1) {
  if (!Array.isArray(bars) || !bars.length) return null;
  const t1 = Math.min(a[0], b[0]), t2 = Math.max(a[0], b[0]);
  const diff = (b[1] - a[1]) / (Number.isFinite(scale) && scale > 0 ? scale : 1);
  if (!Number.isFinite(diff) || Math.abs(diff) < 1e-12) return null;
  let maxRatio = -Infinity, extremeTime = null;
  for (const bar of bars) {
    if (!bar || !(bar.time >= t1 && bar.time <= t2)) continue;
    let ratio;
    if (diff < 0) ratio = (a[1] - Number(bar.low)) / (-diff);
    else ratio = (Number(bar.high) - a[1]) / diff;
    if (Number.isFinite(ratio) && ratio > maxRatio) {
      maxRatio = ratio;
      extremeTime = Number(bar.time);
    }
  }
  if (!Number.isFinite(maxRatio)) return null;
  return { ratio: maxRatio, price: a[1] + maxRatio * diff, time: extremeTime };
}

function fmtMaxPercent(ratio) {
  return (Number(ratio) * 100).toFixed(1).replace(/\.0$/, '');
}

export function installFibEnhance({ chart, bars, container }) {
  let disposed = false;
  let enabled = true;
  const labelHits = [];
  let lastCanvas = null;
  const retrCache = new Map();
  const maxRetracementFor = (a, b, scale = 1) => {
    const key = `${a[0]}|${a[1]}|${b[0]}|${b[1]}|${scale}`;
    if (retrCache.has(key)) return retrCache.get(key);
    const val = computeMaxRetracement(a, b, bars, scale);
    if (retrCache.size > 120) retrCache.clear();
    retrCache.set(key, val);
    return val;
  };
  const install = chart.plugins.use({
    id: 'fib-retracement-clarity',
    setup(api) {
      api.addOverlay({
        draw(ctx, view) {
          if (disposed || !enabled) { labelHits.length = 0; return []; }
          labelHits.length = 0;
          lastCanvas = ctx.canvas;
          let rows = [];
          try {
            const exp = chart.drawings.export();
            rows = exp && Array.isArray(exp.drawings) ? exp.drawings : [];
          } catch { return []; }
          const rects = [];
          for (const row of rows) {
            if (!Array.isArray(row) || (row[0] !== '斐波那契' && row[0] !== 'FiboRH')) continue;
            const style = row[4] && typeof row[4] === 'object' ? row[4] : {};
            if (style.hidden) continue;
            const a = row[1], b = row[2];
            if (!a || !b || !Number.isFinite(a[0]) || !Number.isFinite(a[1]) || !Number.isFinite(b[0]) || !Number.isFinite(b[1])) continue;
            // FiboRH: Anker B sitzt auf dem 38,2%-Level (0 % = A, 38,2 % = B, 100 % = A + (B-A)/0.382)
            const scale = row[0] === 'FiboRH' ? 0.382 : 1;
            const levels = Array.isArray(style.levels) && style.levels.length ? style.levels : DEFAULT_LEVELS;
            const ax = view.project([a[0], a[1]]).x;
            const bx = view.project([b[0], b[1]]).x;
            const x1 = Math.min(ax, bx), x2 = Math.max(ax, bx);
            if (!(x2 > x1)) continue;
            const color = resolveColor(view, style.color);
            const lw = Math.max(Number(style.width) || 1, 1.75);
            const dashed = style.style === 'dashed';
            let painted = false;

            ctx.save();
            ctx.beginPath();
            ctx.rect(0, view.top, view.width, view.bottom - view.top);
            ctx.clip();
            ctx.lineCap = 'butt';
            const levelLabelBands = [];

            for (const rawF of levels) {
              const f = Number(rawF);
              if (!Number.isFinite(f)) continue;
              const price = a[1] + (f / scale) * (b[1] - a[1]);
              const yy = view.project([a[0], price]).y;
              if (yy >= view.top && yy <= view.bottom) {
                // Bereich, in dem Lumen das originale Level-Label links zeichnet (Baseline ~ yy-3)
                const lyL = Math.max(view.top + 12, Math.min(view.bottom - 3, yy - 3));
                levelLabelBands.push([lyL - 13, lyL + 3]);
              }

              // dunkler Halo für Kontrast gegen Kerzen/Grid
              ctx.save();
              ctx.strokeStyle = 'rgba(5, 8, 14, 0.62)';
              ctx.lineWidth = lw + 2.4;
              ctx.setLineDash([]);
              ctx.beginPath(); ctx.moveTo(x1, yy); ctx.lineTo(x2, yy); ctx.stroke();
              // helle, klare Level-Linie
              ctx.strokeStyle = color;
              ctx.lineWidth = lw;
              ctx.setLineDash(dashed ? [6, 3] : []);
              ctx.beginPath(); ctx.moveTo(x1, yy); ctx.lineTo(x2, yy); ctx.stroke();
              ctx.restore();
              painted = true;
            }

            // Maximal erreichter Retracement-Grad im Zeitbereich zwischen den Ankern:
            // gestrichelte Linie + Label mit Prozentwert und Preis.
            const mr = maxRetracementFor(a, b, scale);
            if (mr && Number.isFinite(mr.ratio) && mr.ratio > 0.0005) {
              const yMax = view.project([a[0], mr.price]).y;
              if (yMax >= view.top - 1 && yMax <= view.bottom + 1) {
                ctx.save();
                // dunkler Halo
                ctx.setLineDash([]);
                ctx.strokeStyle = 'rgba(5, 8, 14, 0.65)';
                ctx.lineWidth = 3.4;
                ctx.beginPath(); ctx.moveTo(x1, yMax); ctx.lineTo(x2, yMax); ctx.stroke();
                // gestrichelte Max-Retracement-Linie
                ctx.setLineDash([6, 4]);
                ctx.strokeStyle = '#fbbf24';
                ctx.lineWidth = 1.6;
                ctx.beginPath(); ctx.moveTo(x1, yMax); ctx.lineTo(x2, yMax); ctx.stroke();
                ctx.setLineDash([]);

                const label = `Max ${(mr.ratio * 100).toFixed(1)} % · ${fmtPrice(mr.price)}`;
                ctx.font = '600 11px ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
                ctx.textBaseline = 'alphabetic';
                ctx.textAlign = 'left';
                const tw = ctx.measureText(label).width;
                const bw = Math.min(tw + 10, Math.max(50, view.width - x1 - 8));
                // links bei den anderen Beschriftungen; Kollisionen mit Level-Labels vertikal ausweichen
                const lx = Math.max(4, x1 + 4);
                const desired = Math.max(view.top + 14, Math.min(view.bottom - 4, yMax - 4));
                const overlapsLevel = (ly) => levelLabelBands.some(([bs, be]) => (ly - 12) < be && (ly + 4) > bs);
                let ly = desired;
                for (const off of [0, 18, -18, 36, -36, 54, -54, 72, -72]) {
                  const cand = desired + off;
                  if (cand < view.top + 14 || cand > view.bottom - 4) continue;
                  if (!overlapsLevel(cand)) { ly = cand; break; }
                }
                // Verbindungslinie, falls das Label vertikal ausweichen musste
                if (Math.abs(ly - desired) > 1.5) {
                  ctx.strokeStyle = '#fbbf24';
                  ctx.globalAlpha = 0.7;
                  ctx.lineWidth = 1;
                  ctx.beginPath();
                  ctx.moveTo(x1 + 1, ly - 4);
                  ctx.lineTo(x1 + 1, yMax);
                  ctx.stroke();
                  ctx.globalAlpha = 1;
                }
                ctx.fillStyle = 'rgba(8, 12, 20, 0.93)';
                ctx.beginPath();
                if (ctx.roundRect) ctx.roundRect(lx, ly - 12, bw, 16, 3);
                else ctx.rect(lx, ly - 12, bw, 16);
                ctx.fill();
                ctx.strokeStyle = '#fbbf24';
                ctx.globalAlpha = 0.75;
                ctx.lineWidth = 1;
                ctx.stroke();
                ctx.globalAlpha = 1;
                ctx.fillStyle = '#fde68a';
                ctx.fillText(label, lx + 5, ly, Math.max(1, bw - 8));
                if (Number.isFinite(mr.time)) {
                  labelHits.push({
                    left: lx - 2, top: ly - 14, right: lx + bw + 2, bottom: ly + 6,
                    time: mr.time, price: mr.price, text: fmtMaxPercent(mr.ratio),
                  });
                }
                ctx.restore();
              }
            }
            ctx.restore();

            if (painted) {
              rects.push({
                left: Math.max(0, x1), top: Math.max(0, view.top),
                right: Math.min(view.width, x2), bottom: Math.min(ctx.canvas.clientHeight || view.bottom, view.bottom),
                kind: 'fib-enhance',
              });
            }
          }
          return rects;
        },
      });
      return () => {};
    },
  });

  // Klick/Doppelklick auf das gelbe „Max …“-Label: Prozentzahl als Lumen-Textzeichnung
  // am Extrempunkt (Bar-Zeit des Maximums, Preis des Maximums) anlegen.
  function addMaxText(hit) {
    let exp = null;
    try { exp = chart.drawings.export(); } catch { return; }
    const rows = exp && Array.isArray(exp.drawings) ? exp.drawings.slice() : [];
    const t = Math.round(Number(hit.time));
    const p = Number(hit.price);
    const text = String(hit.text);
    if (!Number.isFinite(t) || !Number.isFinite(p) || !text) return;
    const tolP = Math.max(1e-9, Math.abs(p) * 1e-6);
    const exists = rows.some((r) => Array.isArray(r) && r[0] === '文字' && typeof r[3] === 'string' && r[3] === text
      && r[1] && Math.abs(Number(r[1][0]) - t) < 1000 && Math.abs(Number(r[1][1]) - p) <= tolP);
    if (exists) return; // Doppelklick / erneuter Klick legt kein Duplikat an
    rows.push(['文字', [t, p], [t, p], text]);
    try { chart.drawings.import({ version: 3, drawings: rows }); } catch (e) { console.warn('[fib-enhance] text import', e); }
  }
  function hitLabelAt(e) {
    const canvas = lastCanvas;
    if (!canvas || !labelHits.length) return null;
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    for (let i = labelHits.length - 1; i >= 0; i--) {
      const h = labelHits[i];
      if (x >= h.left && x <= h.right && y >= h.top && y <= h.bottom) return h;
    }
    return null;
  }
  const onPointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    const hit = hitLabelAt(e);
    if (!hit) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    addMaxText(hit);
  };
  const onDblClick = (e) => {
    // Doppelklick auf das Max-Label soll nur den Text setzen (kein Chart-Doppelklick-Reset/Zoom)
    const hit = hitLabelAt(e);
    if (!hit) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
  };
  if (container) {
    container.addEventListener('pointerdown', onPointerDown, true);
    container.addEventListener('dblclick', onDblClick, true);
  }

  // einmaliges Neuzeichnen anstoßen, damit bestehende Fib-Zeichnungen sofort profitieren
  try { chart.applyOptions({ appearance: {} }).catch(() => {}); } catch { /* ignore */ }

  function getState() {
    let rows = [];
    try {
      const exp = chart.drawings.export();
      rows = exp && Array.isArray(exp.drawings) ? exp.drawings : [];
    } catch { rows = []; }
    const items = [];
    rows.forEach((row, index) => {
      if (Array.isArray(row) && (row[0] === '斐波那契' || row[0] === 'FiboRH')) {
        items.push({ index, type: row[0], hidden: !!(row[4] && row[4].hidden) });
      }
    });
    return { enabled, count: items.length, items };
  }

  return {
    getState,
    setEnabled(value) {
      enabled = !!value;
      labelHits.length = 0;
      try { chart.applyOptions({ appearance: {} }).catch(() => {}); } catch { /* ignore */ }
      return getState();
    },
    dispose() {
      disposed = true;
      if (container) {
        container.removeEventListener('pointerdown', onPointerDown, true);
        container.removeEventListener('dblclick', onDblClick, true);
      }
      try { install.dispose(); } catch { /* ignore */ }
    },
    requestRedraw() {
      try { chart.applyOptions({ appearance: {} }).catch(() => {}); } catch { /* ignore */ }
    },
  };
}
