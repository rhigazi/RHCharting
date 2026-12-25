// Fibonacci-Retracement-Klarheit – Lumen-Plugin
// Lumen zeichnet Fib-Retracement-Linien standardmäßig 1px dünn in der Theme-Farbe und die
// Level-Labels sehr dezent. Dieses Overlay legt über jedes Fibonacci-Retracement klare,
// kontrastreiche horizontale Linien (mit dunklem Halo) und rechtsbündige, kollisionsfreie
// Level-Labels. Die Original-Zeichnung bleibt unverändert editierbar; Anker/Level werden
// live aus chart.drawings.export() gelesen.

const DEFAULT_LEVELS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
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

function fmtLevel(f) {
  return Number(f).toFixed(3).replace(/0+$/, '').replace(/\.$/, '');
}

function fmtPrice(v) {
  if (!Number.isFinite(v)) return '–';
  const abs = Math.abs(v);
  const digits = abs >= 1000 ? 2 : abs >= 1 ? 2 : 4;
  return v.toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits });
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
            const labels = [];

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

              if (yy >= view.top && yy <= view.bottom) {
                labels.push({ text: `${fmtLevel(f)} · ${fmtPrice(price)}`, yy });
              }
              painted = true;
            }

            // Labels rechtsbündig, mit Kollisionsvermeidung (vertikal gestapelt statt überlappend)
            ctx.save();
            ctx.font = '600 11px ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
            ctx.textBaseline = 'alphabetic';
            ctx.textAlign = 'left';
            labels.sort((p, q) => p.yy - q.yy);
            let lastBottom = -Infinity;
            for (const item of labels) {
              const tw = ctx.measureText(item.text).width;
              const bw = Math.min(tw + 10, Math.max(24, x2 - x1 - 4));
              const lx = Math.max(x1 + 4, x2 - bw - 1);
              let ly = Math.max(view.top + 14, Math.min(view.bottom - 4, item.yy - 4));
              const boxTop = () => ly - 12;
              if (boxTop() < lastBottom + 2) ly = lastBottom + 2 + 12;
              if (ly > view.bottom - 3) continue; // kein Platz mehr
              // dünne Verbindungslinie, falls das Label verschoben wurde
              if (Math.abs((ly - 4) - item.yy) > 1.5) {
                ctx.strokeStyle = color;
                ctx.globalAlpha = 0.6;
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(x2, item.yy);
                ctx.lineTo(x2 - 3, ly - 4);
                ctx.stroke();
                ctx.globalAlpha = 1;
              }
              ctx.fillStyle = 'rgba(8, 12, 20, 0.93)';
              ctx.beginPath();
              if (ctx.roundRect) ctx.roundRect(lx, boxTop(), bw, 16, 3);
              else ctx.rect(lx, boxTop(), bw, 16);
              ctx.fill();
              ctx.strokeStyle = color;
              ctx.globalAlpha = 0.6;
              ctx.lineWidth = 1;
              ctx.stroke();
              ctx.globalAlpha = 1;
              ctx.fillStyle = color;
              ctx.fillText(item.text, lx + 5, ly, Math.max(1, bw - 8));
              lastBottom = boxTop() + 16;
            }
            ctx.restore();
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
