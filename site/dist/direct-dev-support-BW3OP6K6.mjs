/* Readable contributor build; production uses direct.mjs. */
import {
  define,
  frame,
  line,
  num,
  period
} from "./direct-dev-chunk-FL6LTDHI.mjs";
import "./direct-dev-chunk-RU6O62AV.mjs";
import {
  __name
} from "./direct-dev-chunk-XDJNM3OZ.mjs";

// src/indicator-categories/support.mjs
function confirmed(c, i, left, right, high) {
  const j = i - right;
  if (j < left) return null;
  const read = /* @__PURE__ */ __name((k) => high ? c.high(k) : c.low(k), "read"), v = read(j);
  for (let k = j - left; k <= i; k++) if (k !== j && (!Number.isFinite(read(k)) || (high ? read(k) >= v : read(k) <= v))) return null;
  return { time: c.time(j), value: v };
}
__name(confirmed, "confirmed");
function fractalsPaint(ctx, o, v) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, v.top, v.width, v.bottom - v.top);
  ctx.clip();
  for (const [key, tone, sign] of [["high", "down", -1], ["low", "up", 1]]) {
    ctx.fillStyle = v.color(tone);
    for (let i = v.start; i < v.end; i++) if (Number.isFinite(o[key][i])) {
      const x = v.x(i - v.params.right), y = v.y(o[key][i]) + sign * 7;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 3, y + sign * 5);
      ctx.lineTo(x + 3, y + sign * 5);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}
__name(fractalsPaint, "fractalsPaint");
function indicators() {
  return [
    define("FRACTALS", "Williams Fractals 威廉分形 · 已确认", "支撑与阻力", "overlay", [num("left", "左侧观测", 2), num("right", "右侧确认", 2)], [line("high", "High", "down"), line("low", "Low", "up")], (c, i) => [confirmed(c, i, c.params.left, c.params.right, true)?.value ?? NaN, confirmed(c, i, c.params.left, c.params.right, false)?.value ?? NaN], { paint: fractalsPaint, noAxisChip: true }),
    define("AUTOFIB", "Confirmed Pivot Fib 枢轴斐波回撤", "支撑与阻力", "overlay", [num("left", "左侧观测", 2), num("right", "右侧确认", 2)], [line("high", "1", "study-1"), line("r786", ".786", "study-2"), line("r618", ".618", "study-3"), line("r5", ".5", "study-4"), line("r382", ".382", "study-3"), line("r236", ".236", "study-2"), line("low", "0", "study-1")], (c, i, m) => {
      const { p, at, put } = frame(c, i, m), high = put("high", confirmed(c, i, p.left, p.right, true) || at("high")), low = put("low", confirmed(c, i, p.left, p.right, false) || at("low"));
      if (!high || !low) return Array(7).fill(NaN);
      return [1, 0.786, 0.618, 0.5, 0.382, 0.236, 0].map((r) => low.value + r * (high.value - low.value));
    }),
    define("DONCHWIDTH", "Donchian Width 唐奇安宽度", "支撑与阻力", "separate", [period()], [line()], (c, i, m) => {
      const n = c.params.period, h = m.extrema((j) => c.high(j), i, n, true), l = m.extrema((j) => c.low(j), i, n, false), mid = (h + l) / 2;
      return [mid ? 100 * (h - l) / Math.abs(mid) : NaN];
    })
  ];
}
__name(indicators, "indicators");
export {
  indicators
};
