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

export function installFibEnhance({ chart }) {
  let disposed = false;
  const install = chart.plugins.use({
    id: 'fib-retracement-clarity',
    setup(api) {
      api.addOverlay({
        draw(ctx, view) {
          if (disposed) return [];
          let rows = [];
          try {
            const exp = chart.drawings.export();
            rows = exp && Array.isArray(exp.drawings) ? exp.drawings : [];
          } catch { return []; }
          const rects = [];
          for (const row of rows) {
            if (!Array.isArray(row) || row[0] !== '斐波那契') continue;
            const style = row[4] && typeof row[4] === 'object' ? row[4] : {};
            if (style.hidden) continue;
            const a = row[1], b = row[2];
            if (!a || !b || !Number.isFinite(a[0]) || !Number.isFinite(a[1]) || !Number.isFinite(b[0]) || !Number.isFinite(b[1])) continue;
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

            for (const rawF of levels) {
              const f = Number(rawF);
              if (!Number.isFinite(f)) continue;
              const price = a[1] + f * (b[1] - a[1]);
              const yy = view.project([a[0], price]).y;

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

  // einmaliges Neuzeichnen anstoßen, damit bestehende Fib-Zeichnungen sofort profitieren
  try { chart.applyOptions({ appearance: {} }).catch(() => {}); } catch { /* ignore */ }

  return {
    dispose() {
      disposed = true;
      try { install.dispose(); } catch { /* ignore */ }
    },
    requestRedraw() {
      try { chart.applyOptions({ appearance: {} }).catch(() => {}); } catch { /* ignore */ }
    },
  };
}
