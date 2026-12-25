/* Readable contributor build; production uses direct.mjs. */
import {
  lineSamples
} from "./direct-dev-chunk-3656T56W.mjs";
import {
  baseVolume,
  indicatorMath,
  rsiValue,
  trueRange,
  typical
} from "./direct-dev-chunk-RU6O62AV.mjs";
import {
  __name
} from "./direct-dev-chunk-XDJNM3OZ.mjs";

// src/pivot-display.mjs
function clipOutsideLegend(ctx, v) {
  ctx.beginPath();
  ctx.rect(0, v.top, v.width, v.bottom - v.top);
  ctx.clip();
  for (const r of v.avoid || []) if (r.kind === "legend" && r.right > 0 && r.left < v.width && r.bottom > v.top && r.top < v.bottom) {
    ctx.beginPath();
    ctx.rect(0, v.top, v.width, v.bottom - v.top);
    ctx.rect(Math.max(0, r.left) - 2, Math.max(v.top, r.top) - 2, Math.min(v.width, r.right) - Math.max(0, r.left) + 4, Math.min(v.bottom, r.bottom) - Math.max(v.top, r.top) + 4);
    ctx.clip("evenodd");
  }
}
__name(clipOutsideLegend, "clipOutsideLegend");
function paintPivots(ctx, out, v) {
  ctx.save();
  clipOutsideLegend(ctx, v);
  ctx.lineWidth = 1;
  const periods = out.pivot.periods;
  for (const [key, values] of Object.entries(out)) {
    let i = v.start;
    while (i < v.end) {
      const start = i, value = values[i], period3 = periods?.[i];
      while (++i < v.end && (periods ? periods[i] === period3 : values[i] === value)) ;
      if (!Number.isFinite(value)) continue;
      const yy = v.y(value);
      if (yy < v.top || yy > v.bottom) continue;
      ctx.strokeStyle = ctx.fillStyle = v.color(key[0] === "s" ? "up" : key[0] === "r" ? "down" : "study-1");
      const left = Math.max(0, v.x(start) - v.step / 2), right = Math.min(v.width, v.x(i - 1) + v.step / 2);
      ctx.beginPath();
      ctx.moveTo(left, yy);
      ctx.lineTo(right, yy);
      ctx.stroke();
      if (right - left > 28) {
        ctx.textAlign = "right";
        ctx.fillText(key === "pivot" ? "P" : key.toUpperCase(), right - 4, Math.max(v.top + 11, Math.min(v.bottom - 2, yy - 3)), 24);
      }
    }
  }
  ctx.restore();
}
__name(paintPivots, "paintPivots");

// src/indicator-longtail.mjs
var num = /* @__PURE__ */ __name((key, label, value, min = 1, max = 1e4, step3 = 1) => ({ key, label, type: "number", default: value, min, max, step: step3 }), "num");
var period = /* @__PURE__ */ __name((v = 20) => num("period", "周期", v), "period");
var line = /* @__PURE__ */ __name((key, label, color = "study-1", style = "line") => ({ key, label, color, style }), "line");
function volumeProfile(samples, start, end, rows = 24, area = 0.7) {
  let low = Infinity, high = -Infinity;
  for (let i = start; i < end; i++) {
    low = Math.min(low, samples[i][0]);
    high = Math.max(high, samples[i][1]);
  }
  if (!Number.isFinite(low)) return null;
  const step3 = (high - low) / rows || Math.max(Math.abs(low) * 1e-8, 1e-8), bins = Array(rows).fill(0);
  for (let i = start; i < end; i++) {
    const [l, h, v] = samples[i];
    if (h === l) {
      bins[Math.min(rows - 1, Math.max(0, Math.floor((l - low) / step3)))] += v;
      continue;
    }
    for (let j = 0; j < rows; j++) bins[j] += v * Math.max(0, Math.min(h, low + (j + 1) * step3) - Math.max(l, low + j * step3)) / (h - l);
  }
  const total = bins.reduce((a, b) => a + b, 0), poc = bins.indexOf(Math.max(...bins));
  let left = poc, right = poc, sum = bins[poc];
  while (sum < total * area && (left > 0 || right < rows - 1)) {
    if (left > 0 && (right === rows - 1 || bins[left - 1] >= bins[right + 1])) sum += bins[--left];
    else sum += bins[++right];
  }
  return { low, high, step: step3, bins, total, poc: low + (poc + 0.5) * step3, val: low + left * step3, vah: low + (right + 1) * step3, left, right };
}
__name(volumeProfile, "volumeProfile");
function paintProfile(ctx, o, v) {
  const values = o.value;
  let cache = values.profile;
  if (!cache || cache.start !== v.start || cache.end !== v.end) {
    cache = values.profile = { start: v.start, end: v.end, result: volumeProfile(values.samples, v.start, v.end, v.params.rows, v.params.valueArea / 100) };
  }
  const p = cache.result;
  if (!p) return;
  const max = Math.max(...p.bins) || 1, w = Math.min(120, v.width * 0.18);
  ctx.save();
  clipOutsideLegend(ctx, v);
  for (let j = 0; j < p.bins.length; j++) {
    const active = j >= p.left && j <= p.right;
    ctx.globalAlpha = active ? 0.35 : 0.25;
    ctx.fillStyle = v.color(active ? "accent" : "axis");
    const y1 = v.y(p.low + j * p.step), y2 = v.y(p.low + (j + 1) * p.step);
    ctx.fillRect(v.params.dockLeft ? 0 : v.width - w * p.bins[j] / max, Math.min(y1, y2), w * p.bins[j] / max, Math.max(1, Math.abs(y2 - y1) - 1));
  }
  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = v.color("accent");
  ctx.setLineDash([3, 3]);
  for (const price of [p.poc, p.val, p.vah]) {
    ctx.beginPath();
    ctx.moveTo(v.params.dockLeft ? 0 : v.width - w, v.y(price));
    ctx.lineTo(v.params.dockLeft ? w : v.width, v.y(price));
    ctx.stroke();
  }
  ctx.restore();
  return [{ left: v.params.dockLeft ? 0 : v.width - w, right: v.params.dockLeft ? w : v.width, top: v.top, bottom: v.bottom, kind: "volume-profile" }];
}
__name(paintProfile, "paintProfile");
function pivotValues(h, l, c, method = 0) {
  const p = (h + l + c) / 3, d = h - l;
  if (method === 1) return [p, p + 0.382 * d, p - 0.382 * d, p + 0.618 * d, p - 0.618 * d, p + d, p - d, NaN, NaN, NaN, NaN];
  if (method === 2) {
    const r5 = l ? h / l * c : NaN;
    return [p, c + d * 1.1 / 12, c - d * 1.1 / 12, c + d * 1.1 / 6, c - d * 1.1 / 6, c + d * 1.1 / 4, c - d * 1.1 / 4, c + d * 1.1 / 2, c - d * 1.1 / 2, r5, 2 * c - r5];
  }
  return [p, 2 * p - l, 2 * p - h, p + d, p - d, h + 2 * (p - l), l - 2 * (h - p), 3 * p + h - 3 * l, 3 * p - 3 * h + l, 4 * p + h - 4 * l, 4 * p - 4 * h + l];
}
__name(pivotValues, "pivotValues");
function zigzag(closes, deviation = 5) {
  const out = Array(closes.length).fill(NaN);
  if (!closes.length) return out;
  out[0] = closes[0];
  let extreme = closes[0], index = 0, direction = 0;
  for (let i = 1; i < closes.length; i++) {
    const price = closes[i];
    if (direction === 0) {
      if (price >= extreme * (1 + deviation / 100)) direction = 1;
      else if (price <= extreme * (1 - deviation / 100)) direction = -1;
      else continue;
      extreme = price;
      index = i;
    } else if (direction > 0 ? price > extreme : price < extreme) {
      extreme = price;
      index = i;
    } else if (direction > 0 ? price <= extreme * (1 - deviation / 100) : price >= extreme * (1 + deviation / 100)) {
      out[index] = extreme;
      direction = -direction;
      extreme = price;
      index = i;
    }
  }
  out[index] = extreme;
  out[closes.length - 1] = closes.at(-1);
  return out;
}
__name(zigzag, "zigzag");
function paintZigzag(ctx, out, v) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, v.top, v.width, v.bottom - v.top);
  ctx.clip();
  ctx.strokeStyle = v.color("study-1");
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  let active = false;
  for (let i = v.start; i < v.end; i++) if (Number.isFinite(out.value[i])) {
    if (active) ctx.lineTo(v.x(i), v.y(out.value[i]));
    else ctx.moveTo(v.x(i), v.y(out.value[i]));
    active = true;
  }
  ctx.stroke();
  ctx.restore();
}
__name(paintZigzag, "paintZigzag");
function paintRegression(ctx, out, v) {
  const i = v.end - 1, slope = out.value.slopes[i];
  if (!Number.isFinite(slope)) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, v.top, v.width, v.bottom - v.top);
  ctx.clip();
  const first = Math.max(v.start, i - v.params.period + 1), left = v.x(first), right = v.x(i), a = out.upper[i], b = out.lower[i], shift = slope * (i - first);
  ctx.fillStyle = v.color("study-2");
  ctx.globalAlpha = 0.08;
  ctx.beginPath();
  ctx.moveTo(left, v.y(a - shift));
  ctx.lineTo(right, v.y(a));
  ctx.lineTo(right, v.y(b));
  ctx.lineTo(left, v.y(b - shift));
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
  for (const [key, tone] of [["value", "study-1"], ["upper", "study-2"], ["lower", "study-2"]]) {
    ctx.strokeStyle = v.color(tone);
    ctx.beginPath();
    ctx.moveTo(left, v.y(out[key][i] - shift));
    ctx.lineTo(right, v.y(out[key][i]));
    ctx.stroke();
  }
  ctx.restore();
}
__name(paintRegression, "paintRegression");
function step(id, c, i, m) {
  const p = c.params, n = p.period, read = /* @__PURE__ */ __name((j) => c.close(j), "read"), series = /* @__PURE__ */ __name((k) => m.series(k), "series"), put = /* @__PURE__ */ __name((k, v) => series(k)[i] = v, "put"), prev = /* @__PURE__ */ __name((k) => series(k)[i - 1], "prev"), mean = /* @__PURE__ */ __name((f, n2) => m.mean(f, i, n2), "mean"), hi = /* @__PURE__ */ __name((f, n2) => m.extrema(f, i, n2, true), "hi"), lo = /* @__PURE__ */ __name((f, n2) => m.extrema(f, i, n2, false), "lo");
  switch (id) {
    case "VPVR":
      return [c.close(i)];
    case "AVWAP": {
      if (c.time(i) < p.anchor) return [NaN];
      const start = !i || c.time(i - 1) < p.anchor, v = baseVolume(c, i), a = put("v", (start ? 0 : prev("v")) + v), b = put("q", (start ? 0 : prev("q")) + v * typical(c, i));
      return [a ? b / a : NaN];
    }
    case "ALMA": {
      if (i < n - 1) return [NaN];
      let sum = 0, weight = 0;
      for (let j = 0; j < n; j++) {
        const w = Math.exp(-((j - p.offset * (n - 1)) ** 2) / (2 * (n / p.sigma) ** 2));
        sum += w * read(i - n + 1 + j);
        weight += w;
      }
      return [sum / weight];
    }
    case "KAMA": {
      if (i < n) return [NaN];
      let vol = 0;
      for (let j = i - n + 1; j <= i; j++) vol += Math.abs(read(j) - read(j - 1));
      const er = vol ? Math.abs(read(i) - read(i - n)) / vol : 0, sc = (er * (2 / (p.fast + 1) - 2 / (p.slow + 1)) + 2 / (p.slow + 1)) ** 2;
      return [put("k", Number.isFinite(prev("k")) ? prev("k") + sc * (read(i) - prev("k")) : read(i))];
    }
    case "VORTEX": {
      put("tr", i ? trueRange(c, i) : NaN);
      put("plus", i ? Math.abs(c.high(i) - c.low(i - 1)) : NaN);
      put("minus", i ? Math.abs(c.low(i) - c.high(i - 1)) : NaN);
      const tr = mean((j) => series("tr")[j], n);
      return [tr ? mean((j) => series("plus")[j], n) / tr : NaN, tr ? mean((j) => series("minus")[j], n) / tr : NaN];
    }
    case "ELDER": {
      const ema = m.ema("ema", read(i), i, n);
      return [c.high(i) - ema, c.low(i) - ema];
    }
    case "FISHER": {
      const mid = /* @__PURE__ */ __name((j) => (c.high(j) + c.low(j)) / 2, "mid"), h = hi(mid, n), l = lo(mid, n);
      if (!Number.isFinite(h + l)) return [NaN, NaN];
      const v = put("v", Math.max(-0.999, Math.min(0.999, 0.66 * ((h === l ? 0.5 : (mid(i) - l) / (h - l)) - 0.5) + 0.67 * (prev("v") || 0))));
      return [put("f", 0.5 * Math.log((1 + v) / (1 - v)) + 0.5 * (prev("f") || 0)), prev("f") ?? NaN];
    }
    case "LINREG": {
      if (i < n - 1) return [NaN, NaN, NaN];
      let sy = 0, sxy = 0;
      for (let j = 0; j < n; j++) {
        sy += read(i - n + 1 + j);
        sxy += j * read(i - n + 1 + j);
      }
      const sx = n * (n - 1) / 2, sxx = n * (n - 1) * (2 * n - 1) / 6, slope = (n * sxy - sx * sy) / (n * sxx - sx * sx), a = (sy - slope * sx) / n;
      let ss = 0;
      for (let j = 0; j < n; j++) ss += (read(i - n + 1 + j) - a - slope * j) ** 2;
      const center = a + slope * (n - 1), dev = Math.sqrt(ss / n) * p.deviation;
      put("slope", slope);
      return [center, center + dev, center - dev];
    }
    case "ZIGZAG": {
      if (!i) {
        put("z", { extreme: read(i), bull: true });
        return [read(i)];
      }
      let { extreme, bull } = prev("z");
      const price = read(i), reverse = bull ? price <= extreme * (1 - p.deviation / 100) : price >= extreme * (1 + p.deviation / 100);
      if (reverse) {
        bull = !bull;
        extreme = price;
      } else extreme = bull ? Math.max(extreme, price) : Math.min(extreme, price);
      put("z", { extreme, bull });
      return [extreme];
    }
    case "DPO":
      return [i >= n - 1 ? read(i - Math.floor(n / 2) - 1) - mean(read, n) : NaN];
    case "PPO": {
      const fast = m.ema("fast", read(i), i, p.fast), slow = m.ema("slow", read(i), i, p.slow), value = slow ? 100 * (fast / slow - 1) : NaN;
      return [value, m.ema("signal", value, i, p.signal)];
    }
    case "TSI": {
      const d = i ? read(i) - read(i - 1) : NaN, a = m.ema("a", m.ema("a1", d, i, p.slow), i, p.fast), b = m.ema("b", m.ema("b1", Math.abs(d), i, p.slow), i, p.fast);
      return [b ? 100 * a / b : NaN];
    }
    case "CMO": {
      const d = i ? read(i) - read(i - 1) : NaN;
      put("up", Math.max(0, d));
      put("down", Math.max(0, -d));
      const up = mean((j) => series("up")[j], n), down = mean((j) => series("down")[j], n);
      return [up + down ? 100 * (up - down) / (up + down) : Number.isFinite(up) ? 0 : NaN];
    }
    case "BOP":
      return [c.high(i) === c.low(i) ? 0 : (read(i) - c.open(i)) / (c.high(i) - c.low(i))];
    case "EMV": {
      const v = baseVolume(c, i);
      put("raw", i && v ? (c.high(i) + c.low(i) - c.high(i - 1) - c.low(i - 1)) / 2 * (c.high(i) - c.low(i)) * 1e8 / v : NaN);
      return [mean((j) => series("raw")[j], n)];
    }
    case "FORCE":
      return [m.ema("efi", i ? (read(i) - read(i - 1)) * baseVolume(c, i) : NaN, i, n)];
    case "CHAIKIN": {
      const h = c.high(i), l = c.low(i), ad = put("ad", (prev("ad") || 0) + (h === l ? 0 : (2 * read(i) - h - l) / (h - l)) * baseVolume(c, i));
      return [m.ema("fast", ad, i, p.fast) - m.ema("slow", ad, i, p.slow)];
    }
    case "CHOP": {
      const h = hi((j) => c.high(j), n), l = lo((j) => c.low(j), n), sum = mean((j) => trueRange(c, j), n) * n;
      return [h > l ? 100 * Math.log10(sum / (h - l)) / Math.log10(n) : NaN];
    }
    case "RVI": {
      const weighted = /* @__PURE__ */ __name((f) => i < 3 ? NaN : (f(i) + 2 * f(i - 1) + 2 * f(i - 2) + f(i - 3)) / 6, "weighted");
      put("num", weighted((j) => read(j) - c.open(j)));
      put("den", weighted((j) => c.high(j) - c.low(j)));
      const den = mean((j) => series("den")[j], n), r = put("r", den ? mean((j) => series("num")[j], n) / den : NaN);
      return [r, weighted((j) => series("r")[j])];
    }
  }
  throw Error("Unknown " + id);
}
__name(step, "step");
function def(id, name, category, pane, inputs, outputs = [line("value", "值")], extra = {}) {
  function calc(c, from = 0) {
    if (!from || !c.state.math) {
      c.state.math = indicatorMath();
      c.state.result = Object.fromEntries(outputs.map((o) => [o.key, []]));
      from = 0;
    }
    const m = c.state.math, out = c.state.result;
    for (const o of outputs) out[o.key].length = c.length;
    for (let i = from; i < c.length; i++) {
      const row = step(id, c, i, m);
      outputs.forEach((o, j) => out[o.key][i] = row[j]);
    }
    if (id === "VPVR") {
      out.value.samples ??= [];
      out.value.samples.length = c.length;
      for (let i = from; i < c.length; i++) out.value.samples[i] = [c.low(i), c.high(i), baseVolume(c, i)];
      out.value.profile = null;
    }
    if (id === "LINREG") out.value.slopes = m.series("slope");
    return out;
  }
  __name(calc, "calc");
  return { id, name, shortName: id, category, pane, inputs, outputs, precision: 2, description: name + " · 公式与数据精度见指标文档", compute: /* @__PURE__ */ __name((c) => calc(c), "compute"), update: /* @__PURE__ */ __name((c, i) => calc(c, i), "update"), ...extra };
}
__name(def, "def");
function longtailIndicators() {
  return [
    def("VPVR", "可见区间成交量分布 VPVR", "成交量与资金", "overlay", [num("rows", "价格分箱", 24, 4, 200), num("valueArea", "价值区域 %", 70, 1, 100), { key: "dockLeft", label: "停靠左侧", type: "boolean", default: false }], void 0, { paint: paintProfile, background: true, noAxisChip: true }),
    def("AVWAP", "锚定 VWAP · 点击选起点", "成交量与资金", "overlay", [num("anchor", "锚点 UTC 毫秒", 0, 0, 864e13)], void 0, { clickAnchor: true }),
    def("ZIGZAG", "ZigZag · 收盘反转", "趋势与通道", "overlay", [num("deviation", "反转 %", 5, 0.1, 100, 0.1)], void 0, { compute: /* @__PURE__ */ __name((c) => ({ value: zigzag(Array.from({ length: c.length }, (_, i) => c.close(i)), c.params.deviation) }), "compute"), update: /* @__PURE__ */ __name((c) => ({ value: zigzag(Array.from({ length: c.length }, (_, i) => c.close(i)), c.params.deviation) }), "update"), paint: paintZigzag }),
    def("VORTEX", "涡旋 Vortex", "强度与波动", "separate", [period(14)], [line("plus", "VI+", "up"), line("minus", "VI−", "down")]),
    def("ELDER", "艾尔德力量 Elder-Ray", "强度与波动", "separate", [period(13)], [line("bull", "Bull", "up", "histogram"), line("bear", "Bear", "down", "histogram")]),
    def("FISHER", "费雪变换 Fisher", "动量与振荡", "separate", [period(9)], [line("value", "Fisher"), line("signal", "Signal", "study-2")]),
    def("ALMA", "Arnaud Legoux MA", "移动平均", "overlay", [period(9), num("offset", "偏移", 0.85, 0, 1, 0.01), num("sigma", "Sigma", 6, 0.1, 20, 0.1)]),
    def("KAMA", "Kaufman 自适应均线", "移动平均", "overlay", [period(10), num("fast", "快周期", 2), num("slow", "慢周期", 30)]),
    def("LINREG", "线性回归通道", "趋势与通道", "overlay", [num("period", "周期", 20, 2), num("deviation", "残差标准差", 2, 0.1, 10, 0.1)], [line("value", "回归"), line("upper", "上轨", "study-2", "band"), line("lower", "下轨", "study-2")], { paint: paintRegression }),
    def("DPO", "去趋势价格 DPO", "动量与振荡", "separate", [period(20)]),
    def("PPO", "百分比价格振荡 PPO", "动量与振荡", "separate", [num("fast", "快周期", 12), num("slow", "慢周期", 26), num("signal", "信号周期", 9)], [line("value", "PPO"), line("signal", "Signal", "study-2")]),
    def("TSI", "真实强弱 TSI", "动量与振荡", "separate", [num("fast", "短周期", 13), num("slow", "长周期", 25)]),
    def("CMO", "Chande 动量振荡 CMO", "动量与振荡", "separate", [period(14)], void 0, { range: { min: -100, max: 100 } }),
    def("BOP", "多空力量平衡 BOP", "强度与波动", "separate", [], void 0, { range: { min: -1, max: 1 } }),
    def("EMV", "简易波动 EMV", "成交量与资金", "separate", [period(14)]),
    def("FORCE", "力量指数 EFI", "成交量与资金", "separate", [period(13)]),
    def("CHAIKIN", "Chaikin 振荡", "成交量与资金", "separate", [num("fast", "快周期", 3), num("slow", "慢周期", 10)]),
    def("CHOP", "震荡指数 Choppiness", "强度与波动", "separate", [num("period", "周期", 14, 2)], void 0, { range: { min: 0, max: 100 } }),
    def("RVI", "相对活力 RVI", "动量与振荡", "separate", [period(10)], [line("value", "RVI"), line("signal", "Signal", "study-2")])
  ];
}
__name(longtailIndicators, "longtailIndicators");

// src/ichimoku-display.mjs
function createIchimokuDisplay(displacement = 26) {
  const cache = /* @__PURE__ */ new WeakMap();
  return (outputs) => {
    let result = cache.get(outputs);
    if (result) return result;
    const length = outputs.conversion.length;
    result = {};
    for (const [key, values] of Object.entries(outputs)) {
      const offset = key === "spanA" || key === "spanB" ? displacement : key === "lagging" ? -displacement : 0, line3 = Array(length + displacement).fill(NaN);
      for (let i = 0; i < length; i++) if (i + offset >= 0) line3[i + offset] = values[i];
      result[key] = line3;
    }
    cache.set(outputs, result);
    return result;
  };
}
__name(createIchimokuDisplay, "createIchimokuDisplay");
var ichimokuFuture = /* @__PURE__ */ __name((outputs) => Number.isFinite(outputs.spanA.at(-1)) || Number.isFinite(outputs.spanB.at(-1)) ? 26 : 0, "ichimokuFuture");
function drawIchimokuCloud(ctx, a, b, { start, end, x, y, color }) {
  let upper = [], lower = [], direction;
  const flush = /* @__PURE__ */ __name(() => {
    if (upper.length > 1) {
      ctx.fillStyle = color(direction ? "up" : "down");
      ctx.beginPath();
      ctx.moveTo(...upper[0]);
      for (let i = 1; i < upper.length; i++) ctx.lineTo(...upper[i]);
      for (let i = lower.length - 1; i >= 0; i--) ctx.lineTo(...lower[i]);
      ctx.closePath();
      ctx.fill();
    }
    upper = [];
    lower = [];
  }, "flush");
  ctx.globalAlpha = 0.1;
  for (let i = start; i < end - 1; i++) {
    if (![a[i], b[i], a[i + 1], b[i + 1]].every(Number.isFinite)) {
      flush();
      continue;
    }
    const d0 = a[i] - b[i], d1 = a[i + 1] - b[i + 1], side = d0 === 0 ? d1 >= 0 : d0 >= 0;
    if (upper.length && direction !== side) flush();
    direction = side;
    if (!upper.length) {
      upper.push([x(i), y(a[i])]);
      lower.push([x(i), y(b[i])]);
    }
    if (d0 * d1 < 0) {
      const t = d0 / (d0 - d1), point = [x(i) + (x(i + 1) - x(i)) * t, y(a[i] + (a[i + 1] - a[i]) * t)];
      upper.push(point);
      lower.push(point);
      flush();
      direction = !side;
      upper.push(point);
      lower.push(point);
    }
    upper.push([x(i + 1), y(a[i + 1])]);
    lower.push([x(i + 1), y(b[i + 1])]);
  }
  flush();
  ctx.globalAlpha = 1;
}
__name(drawIchimokuCloud, "drawIchimokuCloud");

// src/indicator-step-line.mjs
function paintStepLine(ctx, values, { start, end, x, y, step: step3 }) {
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  let previous;
  const point = /* @__PURE__ */ __name((i) => {
    if (i === null || !Number.isFinite(values[i])) {
      previous = void 0;
      return;
    }
    if (previous === void 0) ctx.moveTo(x(i), y(values[i]));
    else {
      ctx.lineTo(x(i), y(values[previous]));
      ctx.lineTo(x(i), y(values[i]));
    }
    previous = i;
  }, "point");
  if (step3 < 1) for (const i of lineSamples(values, start, end, x)) point(i);
  else for (let i = start; i < end; i++) point(i);
  ctx.stroke();
}
__name(paintStepLine, "paintStepLine");

// src/indicator-extended.mjs
function step2(id, c, i, m) {
  const p = c.params, n = p.period, read = /* @__PURE__ */ __name((j) => c[p.source || "close"](j), "read"), put = /* @__PURE__ */ __name((key, v) => m.series(key)[i] = v, "put"), at = /* @__PURE__ */ __name((key, j = i - 1) => m.series(key)[j], "at");
  const extrema = /* @__PURE__ */ __name((read2, n2, high) => m.extrema(read2, i, n2, high), "extrema"), hh = /* @__PURE__ */ __name((n2) => extrema((j) => c.high(j), n2, true), "hh"), ll = /* @__PURE__ */ __name((n2) => extrema((j) => c.low(j), n2, false), "ll"), mid = /* @__PURE__ */ __name((n2) => (hh(n2) + ll(n2)) / 2, "mid");
  switch (id) {
    case "WMA":
      return [m.wma(read, i, n)];
    case "HMA": {
      put("diff", 2 * m.wma(read, i, Math.max(1, Math.floor(n / 2))) - m.wma(read, i, n));
      return [m.wma((j) => at("diff", j), i, Math.max(1, Math.floor(Math.sqrt(n))))];
    }
    case "DEMA":
    case "TEMA": {
      const a = m.ema("a", read(i), i, n), b = m.ema("b", a, i, n);
      return [id === "DEMA" ? 2 * a - b : 3 * a - 3 * b + m.ema("c", b, i, n)];
    }
    case "VWMA": {
      const v = m.mean((j) => baseVolume(c, j), i, n), q = m.mean((j) => read(j) * baseVolume(c, j), i, n);
      return [v > 0 ? q / v : NaN];
    }
    case "KELT": {
      const center = m.ema("center", c.close(i), i, n), atr = m.wilder("atr", trueRange(c, i), i, p.atrPeriod), w = atr * p.multiplier;
      return [center + w, center - w, center];
    }
    case "DONCH": {
      const high = hh(n), low = ll(n);
      return [high, low, (high + low) / 2];
    }
    case "ICHIMOKU": {
      const conversion = mid(p.conversion), base = mid(p.base);
      return [conversion, base, (conversion + base) / 2, mid(p.span), c.close(i)];
    }
    case "SUPER": {
      const atr = m.wilder("atr", trueRange(c, i), i, n);
      if (!Number.isFinite(atr)) return [NaN, NaN];
      const center = (c.high(i) + c.low(i)) / 2, bu = center + p.multiplier * atr, bl = center - p.multiplier * atr, previous = at("trend");
      const upper = put("upper", !previous || bu < previous.upper || c.close(i - 1) > previous.upper ? bu : previous.upper), lower = put("lower", !previous || bl > previous.lower || c.close(i - 1) < previous.lower ? bl : previous.lower);
      const bull = previous ? previous.bull ? c.close(i) >= lower : c.close(i) > upper : false;
      put("trend", { upper, lower, bull });
      return bull ? [lower, NaN] : [NaN, upper];
    }
    case "SAR": {
      if (!i) return [NaN];
      const prev = at("sar");
      let state;
      if (!prev) {
        const bull = c.close(i) >= c.close(i - 1);
        state = { bull, sar: bull ? c.low(i - 1) : c.high(i - 1), ep: bull ? Math.max(c.high(i - 1), c.high(i)) : Math.min(c.low(i - 1), c.low(i)), af: Math.min(p.acceleration, p.maximum) };
      } else {
        let { bull, sar, ep, af } = prev;
        sar += af * (ep - sar);
        sar = bull ? Math.min(sar, c.low(i - 1), c.low(Math.max(0, i - 2))) : Math.max(sar, c.high(i - 1), c.high(Math.max(0, i - 2)));
        if (bull ? c.low(i) < sar : c.high(i) > sar) {
          bull = !bull;
          sar = ep;
          ep = bull ? c.high(i) : c.low(i);
          af = Math.min(p.acceleration, p.maximum);
        } else if (bull ? c.high(i) > ep : c.low(i) < ep) {
          ep = bull ? c.high(i) : c.low(i);
          af = Math.min(p.maximum, af + p.acceleration);
        }
        state = { bull, sar, ep, af };
      }
      put("sar", state);
      return [state.sar];
    }
    case "PIVOT": {
      const day = p.weekly ? Math.floor((c.time(i) + 3 * 864e5) / (7 * 864e5)) : Math.floor(c.time(i) / 864e5), prev = at("day");
      if (!Number.isFinite(day)) return Array(11).fill(NaN);
      const same = prev?.day === day, prior = same ? prev.prior : prev;
      put("day", { day, high: same ? Math.max(prev.high, c.high(i)) : c.high(i), low: same ? Math.min(prev.low, c.low(i)) : c.low(i), close: c.close(i), prior: same ? prev.prior : prev && { high: prev.high, low: prev.low, close: prev.close } });
      if (!prior) return Array(11).fill(NaN);
      const { high: h, low: l, close } = prior;
      return pivotValues(h, l, close, p.method);
    }
    case "STOCHRSI": {
      const r = put("rsi", rsiValue(c, i, m, p.rsiPeriod)), max = extrema((j) => at("rsi", j), n, true), min = extrema((j) => at("rsi", j), n, false);
      put("raw", max === min ? 50 : 100 * (r - min) / (max - min));
      const k = put("k", m.mean((j) => at("raw", j), i, p.k));
      return [k, m.mean((j) => at("k", j), i, p.d)];
    }
    case "CCI": {
      const price = /* @__PURE__ */ __name((j) => typical(c, j), "price"), mean = m.mean(price, i, n), deviation = m.mean((j) => Math.abs(price(j) - mean), i, n);
      return [deviation === 0 ? 0 : (price(i) - mean) / (0.015 * deviation)];
    }
    case "WR": {
      const high = hh(n), low = ll(n);
      return [high === low ? -50 : -100 * (high - c.close(i)) / (high - low)];
    }
    case "ROC":
      return [i >= n && read(i - n) !== 0 ? 100 * (read(i) / read(i - n) - 1) : NaN];
    case "MOM":
      return [i >= n ? read(i) - read(i - n) : NaN];
    case "AO": {
      const med = /* @__PURE__ */ __name((j) => (c.high(j) + c.low(j)) / 2, "med");
      return [m.mean(med, i, p.fast) - m.mean(med, i, p.slow)];
    }
    case "TRIX": {
      const v = m.ema("c", m.ema("b", m.ema("a", read(i), i, n), i, n), i, n), previous = at("triple");
      put("triple", v);
      return [Number.isFinite(previous) && previous !== 0 ? 100 * (v / previous - 1) : NaN];
    }
    case "UO": {
      put("bp", i ? c.close(i) - Math.min(c.low(i), c.close(i - 1)) : NaN);
      put("tr", i ? trueRange(c, i) : NaN);
      const ratio = /* @__PURE__ */ __name((n2) => {
        const tr = m.mean((j) => at("tr", j), i, n2), bp = m.mean((j) => at("bp", j), i, n2);
        return tr > 0 ? bp / tr : NaN;
      }, "ratio");
      return [100 * (4 * ratio(p.fast) + 2 * ratio(p.middle) + ratio(p.slow)) / 7];
    }
    case "ADX": {
      const up = i ? c.high(i) - c.high(i - 1) : NaN, down = i ? c.low(i - 1) - c.low(i) : NaN, atr = m.wilder("tr", i ? trueRange(c, i) : NaN, i, n), plus = m.wilder("up", i ? up > 0 && up > down ? up : 0 : NaN, i, n), minus = m.wilder("down", i ? down > 0 && down > up ? down : 0 : NaN, i, n);
      const diPlus = atr === 0 ? 0 : 100 * plus / atr, diMinus = atr === 0 ? 0 : 100 * minus / atr, total = diPlus + diMinus, dx = total === 0 ? 0 : 100 * Math.abs(diPlus - diMinus) / total;
      return [m.wilder("adx", dx, i, n), diPlus, diMinus];
    }
    case "AROON": {
      if (i < n) return [NaN, NaN];
      let high = i - n, low = i - n;
      for (let j = i - n + 1; j <= i; j++) {
        if (c.high(j) >= c.high(high)) high = j;
        if (c.low(j) <= c.low(low)) low = j;
      }
      return [100 * (n - i + high) / n, 100 * (n - i + low) / n];
    }
    case "HV": {
      put("ret", i && read(i) > 0 && read(i - 1) > 0 ? Math.log(read(i) / read(i - 1)) : NaN);
      const mean = m.mean((j) => at("ret", j), i, n), variance = m.mean((j) => (at("ret", j) - mean) ** 2, i, n);
      return [100 * Math.sqrt(variance * n / (n - 1) * p.annualization)];
    }
    case "BBMETRICS": {
      const mean = m.mean(read, i, n), variance = m.mean((j) => (read(j) - mean) ** 2, i, n), w = p.deviation * Math.sqrt(variance);
      return [w === 0 ? 0.5 : (read(i) - mean + w) / (2 * w), mean !== 0 ? 200 * w / Math.abs(mean) : NaN];
    }
    case "MFI": {
      const flow = i ? Math.sign(typical(c, i) - typical(c, i - 1)) * typical(c, i) * baseVolume(c, i) : NaN;
      put("positive", Math.max(0, flow));
      put("negative", Math.max(0, -flow));
      const up = m.mean((j) => at("positive", j), i, n), down = m.mean((j) => at("negative", j), i, n);
      return [up + down === 0 ? 50 : 100 * up / (up + down)];
    }
    case "CMF":
    case "ADL": {
      const spread = c.high(i) - c.low(i), flow = (spread === 0 ? 0 : (2 * c.close(i) - c.high(i) - c.low(i)) / spread) * baseVolume(c, i);
      if (id === "ADL") return [put("adl", (at("adl") ?? 0) + flow)];
      put("flow", flow);
      const vol = m.mean((j) => baseVolume(c, j), i, n);
      return [vol > 0 ? m.mean((j) => at("flow", j), i, n) / vol : NaN];
    }
  }
  throw Error("Unknown built-in " + id);
}
__name(step2, "step");
var number = /* @__PURE__ */ __name((key, label, value, min = 1, max = 1e4, step3 = 1) => ({ key, label, type: "number", default: value, min, max, step: step3 }), "number");
var period2 = /* @__PURE__ */ __name((n = 20, min = 1) => number("period", "周期", n, min), "period");
var source = { key: "source", label: "价格源", type: "source", default: "close" };
var line2 = /* @__PURE__ */ __name((key, label, color = "study-1", style = "line") => ({ key, label, color, style }), "line");
var single = [line2("value", "值")];
var band = [line2("upper", "上轨", "study-4", "band"), line2("lower", "下轨", "study-4"), line2("middle", "中轨", "study-2")];
var descriptions = { WMA: "线性权重 1…n，近期权重更高", HMA: "嵌套加权均线；周期取整规则见文档", DEMA: "2 × EMA − EMA(EMA)", TEMA: "3 × EMA − 3 × EMA² + EMA³", VWMA: "滚动窗口基础币成交量加权", KELT: "EMA 中线 ± Wilder ATR 通道", DONCH: "窗口最高与最低价的通道", ICHIMOKU: "9 / 26 / 52；云层向前 26 根、迟行线向后 26 根", SUPER: "Wilder ATR 轨道与趋势翻转", SAR: "0.02 加速步长、0.2 上限，含前两根极值约束", PIVOT: "上一有数据 UTC 日的高低收盘价", STOCHRSI: "Wilder RSI 的窗口位置与 K/D 平滑", CCI: "典型价相对平均绝对偏差", WR: "收盘价在近期高低区间的位置", ROC: "相对 n 根前价格的百分比变化", MOM: "当前价格减去 n 根前价格", AO: "HL2 的 SMA5 − SMA34", TRIX: "三重 EMA 的单根百分比变化", UO: "7 / 14 / 28 买压与波幅加权", ADX: "Wilder +DI / −DI 与方向强度", AROON: "距窗口高低点的观测根数", HV: "对数收益样本标准差 × √年化观测数", BBMETRICS: "布林带内位置与相对均价带宽，合计一项", MFI: "典型价方向的正负货币流量比", CMF: "窗口成交量加权的收盘位置", ADL: "累计成交量加权收盘位置" };
function def2(id, name, category, pane, inputs, outputs = single, options = {}) {
  function calculate(ctx, from = 0) {
    if (!from || !ctx.state.math) {
      ctx.state.math = indicatorMath();
      ctx.state.result = Object.fromEntries(outputs.map((o) => [o.key, []]));
      from = 0;
    }
    const result = ctx.state.result;
    for (const o of outputs) result[o.key].length = ctx.length;
    for (let i = from; i < ctx.length; i++) {
      const values = step2(id, ctx, i, ctx.state.math);
      outputs.forEach((o, k) => {
        result[o.key][i] = values[k];
      });
    }
    if (id === "PIVOT") Object.defineProperty(result.pivot, "periods", { configurable: true, value: Array.from({ length: ctx.length }, (_, i) => ctx.params.weekly ? Math.floor((ctx.time(i) + 3 * 864e5) / (7 * 864e5)) : Math.floor(ctx.time(i) / 864e5)) });
    return result;
  }
  __name(calculate, "calculate");
  return { id, name, shortName: id, category, description: descriptions[id], pane, inputs, outputs, precision: 2, ...options, compute: /* @__PURE__ */ __name((ctx) => calculate(ctx), "compute"), update: /* @__PURE__ */ __name((ctx, i) => calculate(ctx, i), "update") };
}
__name(def2, "def");
var bounded = { range: { min: 0, max: 100 }, levels: [{ value: 20, label: "20" }, { value: 50, label: "50" }, { value: 80, label: "80" }] };
function extendedIndicators() {
  return [
    ...longtailIndicators(),
    def2("WMA", "加权移动平均 WMA", "移动平均", "overlay", [period2(), source]),
    def2("HMA", "Hull 移动平均 HMA", "移动平均", "overlay", [period2(20, 2), source]),
    def2("DEMA", "双重指数均线 DEMA", "移动平均", "overlay", [period2(), source]),
    def2("TEMA", "三重指数均线 TEMA", "移动平均", "overlay", [period2(), source]),
    def2("VWMA", "成交量加权均线 VWMA", "移动平均", "overlay", [period2(), source]),
    def2("KELT", "肯特纳通道 Keltner", "趋势与通道", "overlay", [period2(), number("atrPeriod", "ATR 周期", 20), number("multiplier", "ATR 倍数", 2, 0.1, 20, 0.1)], band),
    def2("DONCH", "唐奇安通道 Donchian", "趋势与通道", "overlay", [period2()], band),
    def2("ICHIMOKU", "一目均衡表 Ichimoku", "趋势与通道", "overlay", [number("conversion", "转换线", 9), number("base", "基准线", 26), number("span", "云跨度", 52)], [line2("conversion", "转换", "study-1"), line2("base", "基准", "study-2"), line2("spanA", "先行 A +26", "study-3", "band"), line2("spanB", "先行 B +26", "study-3"), line2("lagging", "迟行值 −26", "study-4")], { shortName: "Ichimoku", future: ichimokuFuture, display: createIchimokuDisplay(26), paintBand: drawIchimokuCloud }),
    def2("SUPER", "超级趋势 Supertrend", "趋势与通道", "overlay", [period2(10), number("multiplier", "ATR 倍数", 3, 0.1, 20, 0.1)], [line2("up", "上升趋势", "up"), line2("down", "下降趋势", "down")], { paintLine: paintStepLine }),
    def2("SAR", "抛物线转向 Parabolic SAR", "趋势与通道", "overlay", [number("acceleration", "加速步长", 0.02, 1e-3, 1, 1e-3), number("maximum", "加速上限", 0.2, 1e-3, 1, 1e-3)]),
    def2("PIVOT", "标准枢轴 Pivot · UTC 日/周", "趋势与通道", "overlay", [number("method", "公式 0传统/1斐波/2卡玛利拉", 0, 0, 2), { key: "weekly", label: "UTC 周线", type: "boolean", default: false }], [line2("pivot", "P"), line2("r1", "R1", "down"), line2("s1", "S1", "up"), line2("r2", "R2", "down"), line2("s2", "S2", "up"), line2("r3", "R3", "down"), line2("s3", "S3", "up"), line2("r4", "R4", "down"), line2("s4", "S4", "up"), line2("r5", "R5", "down"), line2("s5", "S5", "up")], { paint: paintPivots, noAxisChip: true, legendOnly: true, legendName: /* @__PURE__ */ __name((p) => "Pivots " + ["Traditional", "Fibonacci", "Camarilla"][p.method] + " " + (p.weekly ? "W" : "D"), "legendName") }),
    def2("STOCHRSI", "随机相对强弱 StochRSI", "动量与振荡", "separate", [number("rsiPeriod", "RSI 周期", 14), period2(14), number("k", "K 平滑", 3), number("d", "D 平滑", 3)], [line2("k", "K"), line2("d", "D", "study-2")], bounded),
    def2("CCI", "顺势指标 CCI", "动量与振荡", "separate", [period2()]),
    def2("WR", "威廉指标 Williams %R", "动量与振荡", "separate", [period2(14)], single, { range: { min: -100, max: 0 }, levels: [{ value: -80, label: "−80" }, { value: -20, label: "−20" }] }),
    def2("ROC", "变动率 ROC", "动量与振荡", "separate", [period2(12), source]),
    def2("MOM", "动量 Momentum", "动量与振荡", "separate", [period2(10), source]),
    def2("AO", "动量震荡 Awesome Oscillator", "动量与振荡", "separate", [number("fast", "快周期", 5), number("slow", "慢周期", 34)], [line2("value", "AO", "study-2", "histogram")]),
    def2("TRIX", "三重平滑变动率 TRIX", "动量与振荡", "separate", [period2(15), source], single, { precision: 4 }),
    def2("UO", "终极振荡 Ultimate Oscillator", "动量与振荡", "separate", [number("fast", "短周期", 7), number("middle", "中周期", 14), number("slow", "长周期", 28)], single, bounded),
    def2("ADX", "趋向指标 ADX / DMI", "强度与波动", "separate", [period2(14)], [line2("adx", "ADX"), line2("plus", "+DI", "up"), line2("minus", "−DI", "down")], { range: { min: 0, max: 100 }, levels: [{ value: 25, label: "25" }, { value: 50, label: "50" }, { value: 75, label: "75" }] }),
    def2("AROON", "阿隆 Aroon", "强度与波动", "separate", [period2(25)], [line2("up", "Aroon Up", "up"), line2("down", "Aroon Down", "down")], { range: { min: 0, max: 100 } }),
    def2("HV", "历史波动率 Historical Volatility", "强度与波动", "separate", [period2(20, 2), number("annualization", "年化观测数", 252), source]),
    def2("BBMETRICS", "布林 %B / Bandwidth", "强度与波动", "separate", [period2(), number("deviation", "标准差倍数", 2, 0.1, 20, 0.1), source], [line2("percentB", "%B"), line2("bandwidth", "带宽 %", "study-2")], { precision: 3 }),
    def2("MFI", "资金流量指标 MFI", "成交量与资金", "separate", [period2(14)], single, bounded),
    def2("CMF", "蔡金资金流 Chaikin Money Flow", "成交量与资金", "separate", [period2()], single, { precision: 4, range: { min: -1, max: 1 } }),
    def2("ADL", "累积派发 Accumulation / Distribution", "成交量与资金", "separate", [])
  ];
}
__name(extendedIndicators, "extendedIndicators");
async function allBuiltinIndicators() {
  const { categoryIndicators } = await import("./direct-dev-indicator-categories-VI35XRDW.mjs");
  return [...extendedIndicators(), ...await categoryIndicators()];
}
__name(allBuiltinIndicators, "allBuiltinIndicators");
export {
  allBuiltinIndicators,
  extendedIndicators
};
