/* Readable contributor build; production uses direct.mjs. */
import {
  indicatorMath
} from "./direct-dev-chunk-RU6O62AV.mjs";
import {
  __name
} from "./direct-dev-chunk-XDJNM3OZ.mjs";

// src/indicator-categories/descriptions.mjs
var descriptions = {
  RMA: "SMA 预热后使用 Wilder 1/n 平滑；SMMA 为同一算法",
  MCGINLEY: "以价格比的四次方调整跟随速度，SMA 起始值",
  ZLEMA: "先补偿半周期滞后，再作 EMA 平滑",
  TWAP: "UTC 日内按实际经过时间加权，前值保持，不补 K 线",
  MEDIAN: "价格窗口排序取中位数，不是 HL2 价格源",
  ALLIGATOR: "HL2 的三条 Wilder 均线，显示向前位移 8/5/3 根",
  CHOPZONE: "归一化 EMA 角度映射为 −4…4 震荡区域",
  CORREL: "收盘对滞后收盘的 Pearson 相关；可改与时间序号相关",
  LRSLOPE: "每根观测价格的最小二乘回归斜率",
  BBTREND: "两套布林带上下轨距离差，按短周期中轨归一化",
  ER: "净位移 / 绝对路径长度，平盘为 0",
  VHF: "窗口高低价差 / 绝对收盘路径长度",
  ENVELOPES: "SMA 中线的上下百分比包络",
  STDERR: "回归端点均值估计标准误差带，非残差标准差通道",
  CKSTOP: "ATR 初级止损再作高低极值筛选",
  VSTOP: "ATR 跟踪止损，价格越界时翻转趋势",
  CHANDELIER: "滚动最高/最低价格减加 ATR 倍数",
  CRSI: "价格 RSI、连续涨跌 RSI、百分比变动排名的均值",
  COPPOCK: "两条 ROC 相加，再作加权均线平滑",
  KST: "四组 ROC/SMA 以 1/2/3/4 加权；SMA 信号",
  STC: "MACD 经两次随机归一化和递归平滑",
  COG: "Ehlers 价格窗口的负加权重心与前值",
  SMI: "收盘距高低区间中点的双 EMA 归一化动量",
  RCI: "价格平均秩与时间秩的 Spearman 相关，正确处理并列",
  ACCEL: "Awesome Oscillator 减去其 SMA",
  PMO: "单根百分比 ROC 的两次 2/n 平滑与 EMA 信号",
  RSIDIV: "只在右侧确认后报告价格/RSI 常规背离，不回填信号",
  ADRBARS: "当前品种绿柱数 / 红柱数；不代表全市场宽度",
  ADR: "仅已完成观测 UTC 日的平均高低波幅",
  MASS: "高低振幅 EMA / 双 EMA 的窗口和",
  RVOLAT: "方向标准差的 EMA 比率，与 Relative Vigor 不同",
  STDDEV: "完整价格窗口的总体标准差",
  ULCER: "相对滚动高点的百分比回撤 RMS",
  CHAIKINV: "高低振幅 EMA 的百分比变化",
  KLINGER: "趋势/累计振幅决定 Volume Force，再作快慢 EMA 差",
  NETVOL: "按收盘涨跌签名的成交量估算，不是逐笔买卖量",
  PVO: "成交量快慢 EMA 的百分比差、信号及柱形",
  PVT: "累计百分比价格变化 × 基础币成交量",
  ROLLVWAP: "真实时间窗口 (t−窗口,t] 内 HLC3 成交量均价",
  VWRSI: "以成交量加权涨跌幅，再作 Wilder 强弱平滑",
  VINDEX: "量缩/量增条件的 NVI/PVI，同一项计数",
  RVOLTIME: "与前 n 个观测日的同一 UTC 时点成交量比较",
  FRACTALS: "严格左右极值；确认后向左标示，不使用未知未来",
  AUTOFIB: "最近已确认高低枢轴之间的公开斐波比率",
  DONCHWIDTH: "唐奇安高低区间宽度 / 区间中点的百分比"
};

// src/indicator-categories/common.mjs
var num = /* @__PURE__ */ __name((key, label, value, min = 1, max = 1e4, step = 1) => ({ key, label, type: "number", default: value, min, max, step }), "num");
var period = /* @__PURE__ */ __name((value = 20, min = 1) => num("period", "周期", value, min), "period");
var source = { key: "source", label: "价格源", type: "source", default: "close" };
var line = /* @__PURE__ */ __name((key = "value", label = "值", color = "study-1", style = "line") => ({ key, label, color, style }), "line");
var band = [line("upper", "上轨", "study-4", "band"), line("lower", "下轨", "study-4"), line("middle", "中线", "study-2")];
function variance(m, read, i, n) {
  const mean = m.mean(read, i, n);
  return m.mean((j) => (read(j) - mean) ** 2, i, n);
}
__name(variance, "variance");
function correlation(m, a, b, i, n) {
  const aa = m.mean(a, i, n), bb = m.mean(b, i, n), cov = m.mean((j) => (a(j) - aa) * (b(j) - bb), i, n), va = variance(m, a, i, n), vb = variance(m, b, i, n);
  return va > 0 && vb > 0 ? Math.max(-1, Math.min(1, cov / Math.sqrt(va * vb))) : NaN;
}
__name(correlation, "correlation");
function regression(read, i, n) {
  if (i < n - 1) return null;
  let sum = 0, weighted = 0;
  for (let j = 0; j < n; j++) {
    const v = read(i - n + 1 + j);
    if (!Number.isFinite(v)) return null;
    sum += v;
    weighted += j * v;
  }
  const sx = n * (n - 1) / 2, sxx = n * (n - 1) * (2 * n - 1) / 6, slope = (n * weighted - sx * sum) / (n * sxx - sx * sx), intercept = (sum - slope * sx) / n;
  let sse = 0;
  for (let j = 0; j < n; j++) sse += (read(i - n + 1 + j) - intercept - slope * j) ** 2;
  return { slope, intercept, end: intercept + slope * (n - 1), sse, sxx: n * (n * n - 1) / 12 };
}
__name(regression, "regression");
function rsi(m, key, read, i, n) {
  const d = i ? read(i) - read(i - 1) : NaN, g = m.wilder(key + "g", Math.max(0, d), i, n), l = m.wilder(key + "l", Math.max(0, -d), i, n);
  return !Number.isFinite(g + l) ? NaN : g + l === 0 ? 50 : l === 0 ? 100 : 100 * g / (g + l);
}
__name(rsi, "rsi");
function frame(c, i, m) {
  return { p: c.params, n: c.params.period, read: /* @__PURE__ */ __name((j) => c[c.params.source || "close"](j), "read"), put: /* @__PURE__ */ __name((k, v) => m.series(k)[i] = v, "put"), at: /* @__PURE__ */ __name((k, j = i - 1) => m.series(k)[j], "at"), series: /* @__PURE__ */ __name((k) => m.series(k), "series") };
}
__name(frame, "frame");
function define(id, name, category, pane, inputs, outputs, step, options = {}) {
  function calc(c, from = 0) {
    if (!from || !c.state.math) {
      c.state.math = indicatorMath();
      c.state.result = Object.fromEntries(outputs.map((o) => [o.key, []]));
      from = 0;
    }
    const out = c.state.result;
    options.before?.(c, from);
    for (const o of outputs) out[o.key].length = c.length;
    for (let i = from; i < c.length; i++) {
      const valid = ["open", "high", "low", "close", "volume"].every((k) => Number.isFinite(c[k](i))), row = valid ? step(c, i, c.state.math) : [];
      outputs.forEach((o, j) => {
        out[o.key][i] = Number.isFinite(row[j]) ? row[j] : NaN;
      });
    }
    options.decorate?.(c, out);
    return out;
  }
  __name(calc, "calc");
  return { id, name, shortName: id, category, pane, inputs, outputs, description: descriptions[id], precision: 2, ...options, compute: /* @__PURE__ */ __name((c) => calc(c), "compute"), update: /* @__PURE__ */ __name((c, i) => calc(c, i), "update") };
}
__name(define, "define");
var bounded = { range: { min: 0, max: 100 }, levels: [{ value: 20, label: "20" }, { value: 50, label: "50" }, { value: 80, label: "80" }] };

export {
  num,
  period,
  source,
  line,
  band,
  variance,
  correlation,
  regression,
  rsi,
  frame,
  define,
  bounded
};
