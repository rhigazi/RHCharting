/* Readable contributor build; production uses direct.mjs. */
import {
  installWidgetStyles
} from "./direct-dev-chunk-F5B7P5XL.mjs";
import {
  iconSVG
} from "./direct-dev-chunk-6WTGYK7C.mjs";
import {
  expandedPoints,
  expandedTools,
  fibLevels,
  registerDrawingHit,
  validShape
} from "./direct-dev-chunk-V4WRJPQ4.mjs";
import {
  channelPoints,
  constrainPoint,
  drawingBounds,
  isPosition,
  positionSize,
  rayEndpoint,
  registerDrawingBounds
} from "./direct-dev-chunk-4JUGLQQW.mjs";
import {
  formatVolume
} from "./direct-dev-chunk-CHDUIURP.mjs";
import {
  __name
} from "./direct-dev-chunk-XDJNM3OZ.mjs";

// src/drawing-selection.mjs
function mountDrawingSelection({ root, book, getSelected, formatPrice, deleteSelection, createAlert, redraw }) {
  const $ = /* @__PURE__ */ __name((id) => root.getElementById(id), "$");
  if (true) {
    if (!$("position-settings").firstElementChild) $("position-settings").innerHTML = '<header>仓位测算<button id=position-close type=button aria-label="关闭仓位测算">×</button></header><label>账户 USDC<input id=position-account type=number min=0.01 step=100 value=10000></label><label>风险 %<input id=position-risk type=number min=0.01 max=100 step=0.1 value=1></label><output id=position-size></output><span id=position-error role=status></span>';
    if (!$("drawing-selection").firstElementChild) $("drawing-selection").innerHTML = '<span id=drawing-kind></span><button id=drawing-alert type=button aria-label="水平线设提醒" hidden>设提醒</button><label>颜色<select id=drawing-color aria-label="绘图颜色"><option value=accent>蓝</option><option value=up>涨色</option><option value=down>跌色</option><option value=ink>主文字色</option><option value=study-3>指标色</option></select></label><label>线型<select id=drawing-style aria-label="绘图线型"><option value=solid>实线</option><option value=dashed>虚线</option></select></label><button id=drawing-settings type=button aria-label="仓位测算设置" hidden>测算</button><button type=button id=delete-drawing aria-label="删除所选标注">删除</button>';
  }
  $("drawing-alert").onclick = () => {
    const row = book.rows[getSelected()];
    if (row?.[0] === "水平线") createAlert(row[1][1]);
  };
  function writePositionSize(row) {
    const p = row?.[3], math = row && isPosition(row[0]) ? positionSize(row[0] === "多头仓位" ? "long" : "short", row[1][1], p.tp, p.sl, p.account, p.risk) : null;
    $("position-size").textContent = math ? formatVolume(math.quantity) + " ETH · " + math.notional.toLocaleString("en-US", { maximumFractionDigits: 2 }) + " USDC · R:R " + math.rr.toFixed(2) + "\nTP " + formatPrice(p.tp) + " · " + (math.reward / row[1][1] * 100).toFixed(2) + "% · " + math.reward.toFixed(2) + " 点\nSL " + formatPrice(p.sl) + " · " + (math.loss / row[1][1] * 100).toFixed(2) + "% · " + math.loss.toFixed(2) + " 点" : "—";
  }
  __name(writePositionSize, "writePositionSize");
  for (const id of ["drawing-color", "drawing-style"]) $(id).onchange = () => {
    const row = book.rows[getSelected()];
    if (!row) return;
    const next = structuredClone(row);
    next[4] = { ...next[4], color: $("drawing-color").value, style: $("drawing-style").value };
    book.edit(getSelected(), next);
    $("drawing-color").style.borderLeft = "8px solid var(--" + next[4].color + ")";
    redraw();
  };
  $("drawing-settings").onclick = () => $("position-settings").hidden = !$("position-settings").hidden;
  $("position-close").onclick = () => $("position-settings").hidden = true;
  for (const id of ["position-account", "position-risk"]) $(id).oninput = () => {
    const row = book.rows[getSelected()];
    if (!row || !isPosition(row[0])) return;
    const next = structuredClone(row);
    next[3].account = Number($("position-account").value);
    next[3].risk = Number($("position-risk").value);
    const valid = book.edit(getSelected(), next);
    $("position-error").textContent = valid ? "" : "请输入正数账户金额及 0–100% 之间的风险比例";
    if (valid) {
      writePositionSize(next);
      redraw();
    }
  };
  $("delete-drawing").onclick = deleteSelection;
  return /* @__PURE__ */ __name(function present(row) {
    $("drawing-kind").textContent = row?.[0] || "";
    $("position-error").textContent = "";
    $("drawing-settings").hidden = !row || !isPosition(row[0]);
    $("drawing-alert").hidden = row?.[0] !== "水平线";
    $("drawing-color").value = row?.[4]?.color || "accent";
    $("drawing-style").value = row?.[4]?.style || "solid";
    $("drawing-color").style.borderLeft = "8px solid var(--" + $("drawing-color").value + ")";
    if (row && isPosition(row[0])) {
      $("position-account").value = row[3].account;
      $("position-risk").value = row[3].risk;
      writePositionSize(row);
    }
  }, "present");
}
__name(mountDrawingSelection, "mountDrawingSelection");

// src/drawing45.mjs
function volumeProfile45(bars, { bins = 24, coverage = 0.7 } = {}) {
  if (!Number.isInteger(bins) || bins < 2 || bins > 200 || coverage <= 0 || coverage > 1) throw RangeError("Invalid profile parameters");
  if (!bars.length) return null;
  let low = Infinity, high = -Infinity, total = 0;
  for (const b of bars) {
    low = Math.min(low, b[4]);
    high = Math.max(high, b[3]);
    total += b[5];
  }
  if (!Number.isFinite(low + high + total) || total <= 0) return null;
  const span = high - low || Math.max(Math.abs(low) * 1e-3, 0.01), step = span / bins, values = new Float64Array(bins);
  for (const b of bars) {
    const from = Math.max(0, Math.min(bins - 1, Math.floor((b[4] - low) / step))), to = Math.max(0, Math.min(bins - 1, Math.floor((b[3] - low) / step)));
    if (b[3] === b[4]) {
      values[from] += b[5];
      continue;
    }
    for (let i = from; i <= to; i++) values[i] += b[5] * Math.max(0, Math.min(b[3], low + (i + 1) * step) - Math.max(b[4], low + i * step)) / (b[3] - b[4]);
  }
  let poc = 0;
  for (let i = 1; i < bins; i++) if (values[i] > values[poc]) poc = i;
  let left = poc, right = poc, volume = values[poc];
  while (volume < total * coverage && (left > 0 || right < bins - 1)) {
    if (right < bins - 1 && (left === 0 || values[right + 1] >= values[left - 1])) volume += values[++right];
    else volume += values[--left];
  }
  return { low, high: low + span, step, values, total, poc, pocPrice: high === low ? low : low + (poc + 0.5) * step, valueAreaLow: low + left * step, valueAreaHigh: low + (right + 1) * step, left, right };
}
__name(volumeProfile45, "volumeProfile45");
function maximumDrawdown45(bars) {
  let peak = null, worst = null;
  for (let i = 0; i < bars.length; i++) {
    const close = bars[i][1];
    if (!peak || close > peak.price) peak = { price: close, index: i };
    if (peak.price > 0) {
      const fraction = (peak.price - close) / peak.price;
      if (!worst || fraction > worst.fraction) worst = { fraction, delta: close - peak.price, peak: peak.index, trough: i };
    }
  }
  return worst;
}
__name(maximumDrawdown45, "maximumDrawdown45");
function quantile45(sorted, q) {
  if (!sorted.length) return NaN;
  const i = (sorted.length - 1) * q, left = Math.floor(i), f = i - left;
  return sorted[left] + (sorted[Math.min(left + 1, sorted.length - 1)] - sorted[left]) * f;
}
__name(quantile45, "quantile45");
function rangeMetrics45(bars) {
  if (!bars.length) return { bars: 0, volume: 0, delta: null, percent: null, milliseconds: 0 };
  const a = bars[0], b = bars.at(-1);
  return { bars: bars.length, volume: bars.reduce((s, b2) => s + b2[5], 0), delta: b[1] - a[2], percent: a[2] ? (b[1] / a[2] - 1) * 100 : null, milliseconds: b[0] - a[0] };
}
__name(rangeMetrics45, "rangeMetrics45");
var cache = /* @__PURE__ */ new WeakMap();
function sample(row, v) {
  const anchored = row[0] === "锚定成交量分布", from = Math.min(row[1][0], anchored ? row[1][0] : row[2][0]), to = anchored ? Infinity : Math.max(row[1][0], row[2][0]);
  let memo = cache.get(row);
  if (!memo || memo.kind !== row[0] || memo.version !== v.sourceVersion || memo.from !== from || memo.to !== to || memo.until !== v.until) {
    const bars = v.barsInRange?.(from, Math.min(to, v.until == null ? Infinity : v.until - 1)) || [];
    memo = { kind: row[0], version: v.sourceVersion, from, to, until: v.until, bars, profile: row[0].includes("成交量分布") ? volumeProfile45(bars) : null, drawdown: row[0] === "区间最大回撤" ? maximumDrawdown45(bars) : null, quantiles: row[0] === "区间分位带" ? (() => {
      const sorted = bars.map((b) => b[1]).sort((a, b) => a - b);
      return [0.1, 0.25, 0.5, 0.75, 0.9].map((q) => quantile45(sorted, q));
    })() : [] };
    cache.set(row, memo);
  }
  return memo;
}
__name(sample, "sample");
function geometry45(row, v, p, data) {
  const kind = row[0], [A, B = A] = p, segments = [], texts = [], polygons = [], polygonOpacities = [], line = /* @__PURE__ */ __name((a, b) => segments.push([a, b]), "line"), path = /* @__PURE__ */ __name((points) => {
    for (let i = 1; i < points.length; i++) line(points[i - 1], points[i]);
  }, "path"), text = /* @__PURE__ */ __name((label, point) => texts.push([label, point]), "text"), fmt = v.formatPrice || String;
  if (kind === "双向箭头") {
    line(A, B);
    for (const [start, end] of [[A, B], [B, A]]) {
      const angle = Math.atan2(end.y - start.y, end.x - start.x);
      for (const shift of [-0.5, 0.5]) line(end, { x: end.x - 10 * Math.cos(angle + shift), y: end.y - 10 * Math.sin(angle + shift) });
    }
  } else if (kind === "时间周期弧") {
    const span = Math.abs(B.x - A.x), origin = Math.min(A.x, B.x), base = B.y, r = Math.min(span / 2, Math.max(0, base - v.top)), count = span >= 4 ? Math.min(100, Math.ceil((v.width - origin) / span)) : 0;
    for (let k = Math.max(0, Math.floor(-origin / (span || 1))); k < Math.max(0, Math.floor(-origin / (span || 1))) + count; k++) {
      const points = [];
      for (let i = 0; i <= 32; i++) {
        const phase = Math.PI * i / 32;
        points.push({ x: origin + k * span + span / 2 - Math.cos(phase) * span / 2, y: base - Math.sin(phase) * r });
      }
      path(points);
    }
    line(A, B);
    text("时间周期弧 · " + Math.abs(data[1][0] - data[0][0]) / 6e4 + "m", A);
  } else if (kind === "艾略特三组合浪") {
    path(p);
    p.forEach((q, i) => text(["0", "W", "X", "Y", "X", "Z"][i], { x: q.x + 4, y: q.y - 7 }));
  } else if (kind === "矩形整理") {
    path(p);
    const high = (data[0][1] + data[2][1]) / 2, low = (data[1][1] + data[3][1]) / 2, left = Math.min(...p.map((q) => q.x)), right = Math.max(...p.map((q) => q.x)), top = v.y(high), bottom = v.y(low), tol = Math.abs(high - low) * 0.05, match = high > low && Math.abs(data[0][1] - data[2][1]) <= tol && Math.abs(data[1][1] - data[3][1]) <= tol;
    line({ x: left, y: top }, { x: right, y: top });
    line({ x: left, y: bottom }, { x: right, y: bottom });
    polygons.push([{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }]);
    text(match ? "矩形整理 · 水平匹配" : "矩形整理 · 水平不匹配", { x: left, y: Math.min(top, bottom) - 6 });
  } else if (["固定范围成交量分布", "锚定成交量分布"].includes(kind)) {
    const memo = sample(row, v), s = memo.profile;
    if (!s) {
      line(A, B);
      text("OHLC量能估算 · 无成交量", A);
    } else {
      const left = Math.max(0, Math.min(A.x, B.x)), edge = kind === "锚定成交量分布" ? Math.min(v.width - 4, v.x(memo.bars.at(-1)[0]) + (v.step || 4) / 2) : Math.max(A.x, B.x), width = Math.max(1, Math.min(v.width * 0.25, Math.max(1, edge - left))), max = Math.max(...s.values);
      for (let i = 0; i < s.values.length; i++) {
        const y1 = v.y(s.low + i * s.step), y2 = v.y(s.low + (i + 1) * s.step), x = edge - width * s.values[i] / max;
        if (s.values[i]) {
          polygons.push([{ x, y: y1 }, { x: edge, y: y1 }, { x: edge, y: y2 }, { x, y: y2 }]);
          polygonOpacities.push(i >= s.left && i <= s.right ? 0.3 : 0.18);
        }
      }
      for (const price of [s.pocPrice, s.valueAreaLow, s.valueAreaHigh]) line({ x: left, y: v.y(price) }, { x: edge, y: v.y(price) });
      text("OHLC估算 POC " + fmt(s.pocPrice) + " · VA70%", { x: left, y: v.y(s.high) - 5 });
      line(A, { x: A.x, y: v.y(s.low) });
    }
  } else if (kind === "区间最大回撤") {
    const memo = sample(row, v), d = memo.drawdown;
    if (!d) {
      line(A, B);
      text("最大回撤 · 无正价格样本", A);
    } else {
      const peak = memo.bars[d.peak], trough = memo.bars[d.trough], a = { x: v.x(peak[0]), y: v.y(peak[1]) }, b = { x: v.x(trough[0]), y: v.y(trough[1]) };
      line(A, B);
      line(a, { x: b.x, y: a.y });
      line({ x: b.x, y: a.y }, b);
      line(a, b);
      text("收盘最大回撤 " + (-d.fraction * 100).toFixed(2) + "% · " + fmt(d.delta), { x: a.x, y: a.y - 7 });
    }
  } else if (kind === "区间分位带") {
    const memo = sample(row, v), left = Math.min(A.x, B.x), right = Math.max(A.x, B.x);
    if (!memo.bars.length) {
      line(A, B);
      text("分位带 · 无样本", A);
    } else {
      memo.quantiles.forEach((value, i) => {
        const y = v.y(value);
        line({ x: left, y }, { x: right, y });
        text(["Q10", "Q25", "Q50", "Q75", "Q90"][i] + " " + fmt(value), { x: right + 4, y: y - 3 });
      });
      const upper = v.y(memo.quantiles[3]), lower = v.y(memo.quantiles[1]);
      polygons.push([{ x: left, y: upper }, { x: right, y: upper }, { x: right, y: lower }, { x: left, y: lower }]);
    }
  } else return null;
  return { segments, texts, polygons, polygonOpacities };
}
__name(geometry45, "geometry45");
function areaHit45(kind, g, point) {
  if (!["固定范围成交量分布", "锚定成交量分布", "矩形整理", "区间分位带"].includes(kind)) return false;
  return g.polygons.some((poly) => {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if (a.y > point.y !== b.y > point.y && point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
    }
    return inside;
  });
}
__name(areaHit45, "areaHit45");

// src/drawing34.mjs
var avwapCache = /* @__PURE__ */ new WeakMap();
function geometry34(row, v, p, data) {
  const [kind] = row, [A, B = A, C = B] = p, segments = [], texts = [], polygons = [], line = /* @__PURE__ */ __name((a, b) => segments.push([a, b]), "line"), path = /* @__PURE__ */ __name((q) => {
    for (let i = 1; i < q.length; i++) line(q[i - 1], q[i]);
  }, "path");
  if (kind === "斐波螺旋") {
    const r = Math.hypot(B.x - A.x, B.y - A.y), phase = Math.atan2(B.y - A.y, B.x - A.x), q = [];
    for (let i = 0; i <= 192; i++) {
      const t = i / 192, angle = phase + (t - 1) * Math.PI * 4, radius = r / ((1 + Math.sqrt(5)) / 2) ** (8 * (1 - t));
      q.push({ x: A.x + radius * Math.cos(angle), y: A.y + radius * Math.sin(angle) });
    }
    path(q);
    line(A, B);
  } else if (kind === "固定比例江恩方") {
    const dt = data[1][0] - data[0][0], dp = Math.abs(dt / (v.intervalMs || 6e4)) * (row[4]?.ratio ?? 1), price = data[0][1] + Math.sign(data[1][1] - data[0][1] || 1) * dp, D = { x: B.x, y: v.y(price) };
    for (let i = 0; i <= 8; i++) {
      const f = i / 8;
      line({ x: A.x + (D.x - A.x) * f, y: A.y }, { x: A.x + (D.x - A.x) * f, y: D.y });
      line({ x: A.x, y: A.y + (D.y - A.y) * f }, { x: D.x, y: A.y + (D.y - A.y) * f });
    }
    line(A, D);
    texts.push(["价格/柱 " + (row[4]?.ratio ?? 1), D]);
  } else if (kind === "锚定VWAP") {
    let state = avwapCache.get(row);
    if (!state || state.version !== v.sourceVersion || state.anchor !== data[0][0]) {
      const bars = v.barsInRange?.(data[0][0], Infinity) || [], series = [];
      let total = 0, volume = 0;
      for (const b of bars) {
        const typical = (b[3] + b[4] + b[1]) / 3, weight = v.volumeBasis === "quote" ? b[1] > 0 ? b[5] / b[1] : 0 : b[5];
        if (!Number.isFinite(typical) || !Number.isFinite(weight) || weight < 0) continue;
        total += typical * weight;
        volume += weight;
        if (volume > 0) series.push([b[0], total / volume]);
      }
      state = { version: v.sourceVersion, anchor: data[0][0], series };
      avwapCache.set(row, state);
    }
    const s = state.series;
    let lo = 0, hi = s.length;
    while (lo < hi) {
      const m = lo + hi >> 1;
      if (s[m][0] < (v.from ?? -Infinity)) lo = m + 1;
      else hi = m;
    }
    const q = [];
    for (let i = Math.max(0, lo - 1); i < s.length && s[i][0] <= (v.to ?? Infinity); i++) q.push({ x: v.x(s[i][0]), y: v.y(s[i][1]) });
    path(q);
    if (!q.length) texts.push(["VWAP · 无成交量", A]);
  } else if (kind === "K线复制") {
    const sample2 = row[4]?.pattern;
    if (!sample2?.length) {
      line(A, B);
      texts.push(["选择不超过200根真实K线后放置", C]);
    } else {
      const span = sample2.at(-1)[0] || 1, base = sample2[0][1], delta = sample2.at(-1)[4] - base, ts = (data[1][0] - data[0][0]) / span, ps = delta ? (data[1][1] - data[0][1]) / delta : 1;
      for (const b of sample2) {
        const xx = v.x(data[2][0] + b[0] * ts), y = /* @__PURE__ */ __name((price) => v.y(data[2][1] + (price - base) * ps), "y"), w = Math.max(1, Math.min(5, Math.abs(v.x(data[2][0] + (b[0] + (v.intervalMs || 6e4)) * ts) - xx) * 0.3));
        line({ x: xx, y: y(b[2]) }, { x: xx, y: y(b[3]) });
        const open = y(b[1]), close = y(b[4]);
        path([{ x: xx - w, y: open }, { x: xx + w, y: open }, { x: xx + w, y: close }, { x: xx - w, y: close }, { x: xx - w, y: open }]);
      }
      texts.push(["GHOST · 本地复制", C]);
      line(A, B);
    }
  } else if (kind === "艾略特三角浪" || kind === "艾略特组合浪") {
    path(p);
    const labels = kind === "艾略特三角浪" ? ["0", "A", "B", "C", "D", "E"] : ["0", "W", "X", "Y"];
    p.forEach((q, i) => texts.push([labels[i], { x: q.x + 3, y: q.y - 7 }]));
    if (kind === "艾略特三角浪") {
      line(p[0], p[4]);
      line(p[1], p[5]);
      const d = data.slice(1).map((q, i) => q[1] - data[i][1]), alternates = d.every((x, i) => !i || x * d[i - 1] < 0);
      texts.push([alternates ? "波段交替" : "非交替波段", p.at(-1)]);
    }
  } else if (kind === "注释框") {
    const q = [A, { x: B.x, y: A.y }, B, { x: A.x, y: B.y }];
    path([...q, A]);
    polygons.push(q);
    texts.push([row[4]?.text || "双击编辑注释", { x: Math.min(A.x, B.x) + 7, y: Math.min(A.y, B.y) + 17 }]);
  } else if (kind === "不相交通道") {
    line(A, B);
    line(p[2], p[3]);
    line({ x: (A.x + p[2].x) / 2, y: (A.y + p[2].y) / 2 }, { x: (B.x + p[3].x) / 2, y: (B.y + p[3].y) / 2 });
    polygons.push([A, B, p[3], p[2]]);
  } else if (kind === "平顶底通道") {
    line(A, B);
    const left = Math.min(A.x, B.x, C.x), right = Math.max(A.x, B.x, C.x);
    line({ x: left, y: C.y }, { x: right, y: C.y });
    polygons.push([A, B, { x: B.x, y: C.y }, { x: A.x, y: C.y }]);
  } else if (kind === "回归置信通道") {
    const bars = v.barsInRange?.(data[0][0], data[1][0]) || [], n = bars.length;
    if (n < 3) {
      line(A, B);
      texts.push(["至少3根样本", A]);
    } else {
      const mid = (n - 1) / 2, sxx = n * (n * n - 1) / 12, mean = bars.reduce((s, b) => s + b[1], 0) / n, slope = bars.reduce((s, b, i) => s + (i - mid) * b[1], 0) / sxx, intercept = mean - slope * mid, se = Math.sqrt(bars.reduce((s, b, i) => s + (b[1] - intercept - slope * i) ** 2, 0) / (n - 2)), upper = [], lower = [];
      for (let i = 0; i < n; i++) {
        const price = intercept + slope * i, margin = 1.96 * se * Math.sqrt(1 / n + (i - mid) ** 2 / sxx);
        upper.push({ x: v.x(bars[i][0]), y: v.y(price + margin) });
        lower.push({ x: v.x(bars[i][0]), y: v.y(price - margin) });
      }
      path(upper);
      path(lower);
      line({ x: upper[0].x, y: v.y(intercept) }, { x: upper.at(-1).x, y: v.y(intercept + slope * (n - 1)) });
      polygons.push([...upper, ...lower.reverse()]);
      texts.push(["均值置信带 · 正态近似95%", upper.at(-1)]);
    }
  } else if (kind === "价格范围") {
    const x = B.x;
    line({ x, y: A.y }, { x, y: B.y });
    line({ x: x - 8, y: A.y }, { x: x + 8, y: A.y });
    line({ x: x - 8, y: B.y }, { x: x + 8, y: B.y });
    texts.push([(data[1][1] - data[0][1]).toFixed(2) + " · " + (data[0][1] ? (data[1][1] / data[0][1] - 1) * 100 : 0).toFixed(2) + "%", { x: x + 8, y: (A.y + B.y) / 2 }]);
  } else return null;
  return { segments, texts, polygons };
}
__name(geometry34, "geometry34");
function capturePattern(row, view) {
  const bars = view.barsInRange?.(row[1][0], row[2][0]) || [];
  if (!bars.length || bars.length > 200 || bars.some((b) => b.length < 6)) return null;
  const pattern = bars.map((b) => [b[0] - bars[0][0], b[2], b[3], b[4], b[1], b[5]]);
  return [...row.slice(0, 1), [bars[0][0], bars[0][2]], [bars.at(-1)[0], bars.at(-1)[1]], row[3], { color: "accent", style: "dashed", pattern }];
}
__name(capturePattern, "capturePattern");

// src/drawing-families.mjs
function cypherRatios(points) {
  const [x, a, b, c, d] = points.map((p) => p[1]), xa = a - x, xc = c - x, ab = Math.abs((a - b) / xa), extension = Math.abs(xc / xa), cd = Math.abs((c - d) / xc), ordered = xa !== 0 && xc !== 0 && (b - x) * xa > 0 && (a - b) * xa > 0 && (c - a) * xa > 0 && (d - x) * xc > 0 && (c - d) * xc > 0;
  return { ab, extension, cd, valid: ordered && ab >= 0.382 && ab <= 0.618 && extension >= 1.13 && extension <= 1.414 && Math.abs(cd - 0.786) <= 0.02 };
}
__name(cypherRatios, "cypherRatios");
function geometry33(row, v, p, data) {
  const kind = row[0], [A, B = A, C = B] = p, segments = [], texts = [], polygons = [], line = /* @__PURE__ */ __name((a, b) => segments.push([a, b]), "line"), path = /* @__PURE__ */ __name((points) => {
    for (let i = 1; i < points.length; i++) line(points[i - 1], points[i]);
  }, "path"), mix = /* @__PURE__ */ __name((a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }), "mix"), ray = /* @__PURE__ */ __name((a, b) => {
    const e = rayEndpoint(a.x, a.y, b.x, b.y, v);
    line(a, { x: e[0], y: e[1] });
  }, "ray"), levels = row[4]?.levels || [0.382, 0.5, 0.618, 1], arc = /* @__PURE__ */ __name((center, r, start = 0, sweep = Math.PI * 2) => {
    const q = [], n = Math.max(12, Math.ceil(72 * Math.abs(sweep) / (Math.PI * 2)));
    for (let i = 0; i <= n; i++) {
      const angle = start + sweep * i / n;
      q.push({ x: center.x + r * Math.cos(angle), y: center.y + r * Math.sin(angle) });
    }
    path(q);
  }, "arc");
  if (["希夫叉", "改良希夫叉", "内叉", "叉形扇"].includes(kind)) {
    const mid = mix(B, C, 0.5), origin = kind === "希夫叉" ? { x: A.x, y: (A.y + B.y) / 2 } : kind === "改良希夫叉" || kind === "内叉" ? mix(A, B, 0.5) : A;
    if (kind === "叉形扇") {
      for (const f of [0, 0.25, 0.5, 0.75, 1]) ray(A, mix(B, C, f));
      line(B, C);
    } else {
      const target = kind === "内叉" ? C : mid, tines = kind === "内叉" ? [mix(A, C, 0.5), mix(B, C, 0.5)] : [B, C], dx = target.x - origin.x, dy = target.y - origin.y;
      ray(origin, target);
      for (const q of tines) ray(q, { x: q.x + dx, y: q.y + dy });
      line(...tines);
    }
  } else if (kind === "斐波速度扇") {
    for (const f of levels) {
      ray(A, { x: B.x, y: A.y + (B.y - A.y) * f });
      ray(A, { x: A.x + (B.x - A.x) * f, y: B.y });
    }
    line(A, B);
  } else if (kind === "斐波速度弧" || kind === "斐波圆") {
    const r = Math.hypot(B.x - A.x, B.y - A.y), angle = Math.atan2(B.y - A.y, B.x - A.x);
    for (const f of levels) arc(A, r * Math.abs(f), kind === "斐波圆" ? 0 : angle - Math.PI / 2, kind === "斐波圆" ? Math.PI * 2 : Math.PI);
    line(A, B);
  } else if (kind === "趋势斐波时间") {
    const dt = data[1][0] - data[0][0];
    for (const f of [0, 1, 1.618, 2.618, 4.236]) {
      const xx = v.x(data[2][0] + dt * f);
      line({ x: xx, y: v.top }, { x: xx, y: v.bottom });
      texts.push([String(f), { x: xx + 3, y: v.top + 14 }]);
    }
    line(A, B);
  } else if (kind === "斐波通道") {
    const dx = B.x - A.x, dy = B.y - A.y, projection = ((C.x - A.x) * dx + (C.y - A.y) * dy) / (dx * dx + dy * dy || 1), normal = { x: C.x - A.x - projection * dx, y: C.y - A.y - projection * dy };
    for (const f of [0, ...levels, 1.618, 2.618]) {
      const a = { x: A.x + normal.x * f, y: A.y + normal.y * f }, b = { x: B.x + normal.x * f, y: B.y + normal.y * f };
      ray(a, b);
    }
    line(A, C);
  } else if (kind === "斐波楔形") {
    const r = Math.hypot(B.x - A.x, B.y - A.y), start = Math.atan2(B.y - A.y, B.x - A.x);
    let sweep = Math.atan2(C.y - A.y, C.x - A.x) - start;
    while (sweep > Math.PI) sweep -= Math.PI * 2;
    while (sweep < -Math.PI) sweep += Math.PI * 2;
    line(A, B);
    line(A, C);
    for (const f of levels) arc(A, r * Math.abs(f), start, sweep);
  } else if (kind === "江恩正方") {
    const side = Math.max(Math.abs(B.x - A.x), Math.abs(B.y - A.y)), dx = Math.sign(B.x - A.x) || 1, dy = Math.sign(B.y - A.y) || 1;
    for (let i = 0; i <= 8; i++) {
      const f = i / 8;
      line({ x: A.x + dx * side * f, y: A.y }, { x: A.x + dx * side * f, y: A.y + dy * side });
      line({ x: A.x, y: A.y + dy * side * f }, { x: A.x + dx * side, y: A.y + dy * side * f });
    }
    line(A, { x: A.x + dx * side, y: A.y + dy * side });
    line({ x: A.x, y: A.y + dy * side }, { x: A.x + dx * side, y: A.y });
  } else if (kind === "圆形") arc(A, Math.hypot(B.x - A.x, B.y - A.y));
  else if (kind === "旋转矩形") {
    const dx = B.x - A.x, dy = B.y - A.y, d = dx * dx + dy * dy || 1, s = ((C.x - A.x) * -dy + (C.y - A.y) * dx) / d, n = { x: -dy * s, y: dx * s }, q = [A, B, { x: B.x + n.x, y: B.y + n.y }, { x: A.x + n.x, y: A.y + n.y }];
    path([...q, A]);
    polygons.push(q);
  } else if (kind === "圆弧") {
    const d = 2 * (A.x * (B.y - C.y) + B.x * (C.y - A.y) + C.x * (A.y - B.y));
    if (Math.abs(d) < 1e-6) {
      path([A, B, C]);
    } else {
      const aa = A.x * A.x + A.y * A.y, bb = B.x * B.x + B.y * B.y, cc = C.x * C.x + C.y * C.y, center = { x: (aa * (B.y - C.y) + bb * (C.y - A.y) + cc * (A.y - B.y)) / d, y: (aa * (C.x - B.x) + bb * (A.x - C.x) + cc * (B.x - A.x)) / d }, angle = /* @__PURE__ */ __name((q) => Math.atan2(q.y - center.y, q.x - center.x), "angle"), norm = /* @__PURE__ */ __name((a) => (a + Math.PI * 4) % (Math.PI * 2), "norm"), start = angle(A), middle = norm(angle(B) - start), end = norm(angle(C) - start), sweep = middle <= end ? end : end - Math.PI * 2;
      arc(center, Math.hypot(A.x - center.x, A.y - center.y), start, sweep);
    }
  } else if (kind === "荧光笔") path(p);
  else if (kind === "Cypher形态") {
    path(p);
    polygons.push([p[0], p[1], p[2]], [p[2], p[3], p[4]]);
    const r = cypherRatios(data), fmt = /* @__PURE__ */ __name((n) => Number.isFinite(n) ? n.toFixed(3) : "—", "fmt");
    texts.push(["AB/XA " + fmt(r.ab), mix(p[1], p[2], 0.5)], ["XC/XA " + fmt(r.extension), mix(p[0], p[3], 0.5)], ["CD/XC " + fmt(r.cd) + " · " + (r.valid ? "比例匹配" : "比例不符"), p[4]]);
  } else if (kind === "预测轨迹") {
    path([A, B, C]);
    const r = Math.max(5, Math.abs(B.y - A.y) * 0.15), q = [B, { x: C.x, y: C.y - r }, { x: C.x, y: C.y + r }];
    polygons.push(q);
    line(q[0], q[1]);
    line(q[0], q[2]);
    texts.push(["预测 · " + ((data[2][1] / data[1][1] - 1) * 100).toFixed(2) + "%", C]);
  } else if (kind === "价格投射") {
    const d = { x: C.x + B.x - A.x, y: C.y + B.y - A.y };
    line(A, B);
    line(B, C);
    line(C, d);
    const angle = Math.atan2(d.y - C.y, d.x - C.x);
    for (const delta of [-0.5, 0.5]) line(d, { x: d.x - 9 * Math.cos(angle + delta), y: d.y - 9 * Math.sin(angle + delta) });
    texts.push(["投射 " + (v.formatPrice || String)(data[2][1] + data[1][1] - data[0][1]), d]);
  } else return null;
  return { segments, texts, polygons };
}
__name(geometry33, "geometry33");

// src/drawing-expanded.mjs
var ratio = /* @__PURE__ */ __name((a, b) => b ? Math.abs(a / b).toFixed(3) : "—", "ratio");
function expandedGeometry(row, v) {
  const data = expandedPoints(row);
  if (!data) return null;
  const kind = row[0], p = data.map(([t, price]) => ({ x: v.x(t), y: v.y(price) })), [A, B = A] = p, segments = [], texts = [], polygons = [], line = /* @__PURE__ */ __name((a, b) => segments.push([a, b]), "line"), text = /* @__PURE__ */ __name((s, q) => texts.push([s, q]), "text"), path = /* @__PURE__ */ __name((points) => {
    for (let i = 1; i < points.length; i++) line(points[i - 1], points[i]);
  }, "path"), lerp = /* @__PURE__ */ __name((a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }), "lerp");
  if (kind === "江恩扇") {
    for (const r of [1 / 8, 1 / 4, 1 / 3, 1 / 2, 1, 2, 3, 4, 8]) {
      const q = { x: B.x, y: A.y + (B.y - A.y) * r }, e = rayEndpoint(A.x, A.y, q.x, q.y, v);
      line(A, { x: e[0], y: e[1] });
      const label = lerp(A, q, 0.65);
      text(r >= 1 ? r + ":1" : "1:" + Math.round(1 / r), label);
    }
  } else if (kind === "江恩箱") {
    for (const f of [0, 0.25, 0.5, 0.75, 1]) {
      line({ x: A.x, y: A.y + (B.y - A.y) * f }, { x: B.x, y: A.y + (B.y - A.y) * f });
      line({ x: A.x + (B.x - A.x) * f, y: A.y }, { x: A.x + (B.x - A.x) * f, y: B.y });
    }
    line(A, B);
    line({ x: A.x, y: B.y }, { x: B.x, y: A.y });
  } else if (["艾略特推动浪", "艾略特调整浪", "XABCD谐波", "ABCD形态", "三驱动", "头肩形态", "三角整理"].includes(kind)) {
    path(p);
    const labels = { "艾略特推动浪": ["0", "1", "2", "3", "4", "5"], "艾略特调整浪": ["0", "A", "B", "C"], "XABCD谐波": ["X", "A", "B", "C", "D"], "ABCD形态": ["A", "B", "C", "D"], "三驱动": ["0", "1", "A", "2", "B", "3", "C"], "头肩形态": ["起点", "左肩", "颈1", "头", "颈2", "右肩", "终点"], "三角整理": ["A", "B", "C", "D", "E", "F"] }[kind];
    p.forEach((q, i) => text(labels[i], { x: q.x + 4, y: q.y - 8 }));
    if (["XABCD谐波", "ABCD形态", "三驱动"].includes(kind)) for (let i = 2; i < p.length; i++) {
      line(p[i - 2], p[i]);
      text(ratio(data[i][1] - data[i - 1][1], data[i - 1][1] - data[i - 2][1]), lerp(p[i - 1], p[i], 0.5));
    }
    if (["XABCD谐波"].includes(kind)) {
      polygons.push([p[0], p[1], p[2]], [p[2], p[3], p[4]]);
      text("D/XA " + ratio(data[4][1] - data[0][1], data[1][1] - data[0][1]), lerp(p[0], p[4], 0.5));
    }
    if (kind === "头肩形态") line(p[2], p[4]);
    if (kind === "三角整理") {
      line(p[0], p[4]);
      line(p[1], p[5]);
    }
  } else if (kind === "周期线") {
    const dx = Math.abs(B.x - A.x);
    if (dx >= 2) for (let i = 0; i < Math.min(200, Math.ceil(v.width / dx) + 1); i++) {
      const xx = A.x + i * dx;
      if (xx > v.width) break;
      line({ x: xx, y: v.top }, { x: xx, y: v.bottom });
      if (i % 2 === 0) text(String(i), { x: xx + 3, y: v.top + 14 });
    }
  } else if (kind === "正弦线") {
    const dx = B.x - A.x, mid = (A.y + B.y) / 2, amp = (A.y - B.y) / 2;
    if (Math.abs(dx) > 0.01) {
      const steps = Math.min(300, Math.max(32, Math.ceil(Math.abs(dx) / 3))), q = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        q.push({ x: A.x + dx * t, y: mid + amp * Math.cos(t * Math.PI * 2) });
      }
      path(q);
    }
  } else if (kind === "回归趋势") {
    const bars = v.barsInRange?.(data[0][0], data[1][0]) || [], n = bars.length;
    if (n < 3) {
      line(A, B);
      text("回归趋势 · 需至少3根K线", A);
    } else {
      let sy = 0, sxy = 0;
      for (let i = 0; i < n; i++) {
        sy += bars[i][1];
        sxy += i * bars[i][1];
      }
      const mid = (n - 1) / 2, sxx = n * (n * n - 1) / 12, slope = (sxy - mid * sy) / sxx, intercept = sy / n - slope * mid;
      let variance = 0;
      for (let i = 0; i < n; i++) variance += (bars[i][1] - intercept - slope * i) ** 2;
      const sd = Math.sqrt(variance / n), t0 = bars[0][0], t1 = bars.at(-1)[0], coords = /* @__PURE__ */ __name((f) => [{ x: v.x(t0), y: v.y(intercept + f * sd) }, { x: v.x(t1), y: v.y(intercept + slope * (n - 1) + f * sd) }], "coords");
      for (const f of [-1, 0, 1]) line(...coords(f));
      polygons.push([...coords(-1), ...coords(1).reverse()]);
      text("OLS ±1σ", coords(1)[1]);
    }
  } else if (["路径", "折线"].includes(kind)) {
    path(p);
    if (kind === "路径" && p.length > 1) {
      const a = p.at(-2), b = p.at(-1), angle = Math.atan2(b.y - a.y, b.x - a.x);
      for (const d of [-0.5, 0.5]) line(b, { x: b.x - 9 * Math.cos(angle + d), y: b.y - 9 * Math.sin(angle + d) });
    }
  } else if (kind === "曲线" || kind === "双曲线") {
    const q = [], n = 64;
    for (let i = 0; i <= n; i++) {
      const t = i / n, u = 1 - t;
      q.push(kind === "曲线" ? { x: u * u * A.x + 2 * u * t * p[1].x + t * t * p[2].x, y: u * u * A.y + 2 * u * t * p[1].y + t * t * p[2].y } : { x: u ** 3 * A.x + 3 * u * u * t * p[1].x + 3 * u * t * t * p[2].x + t ** 3 * p[3].x, y: u ** 3 * A.y + 3 * u * u * t * p[1].y + 3 * u * t * t * p[2].y + t ** 3 * p[3].y });
    }
    path(q);
  } else if (kind === "价格便签" || kind === "旗标") {
    const label = (row[3] || v.localLabel?.(kind) || kind) + (kind === "价格便签" ? " @ " + (v.formatPrice || String)(data[0][1]) : "");
    text(label, { x: A.x + 5, y: A.y - 12 });
    line(A, { x: A.x, y: A.y - 25 });
    if (kind === "旗标") polygons.push([{ x: A.x, y: A.y - 25 }, { x: A.x + 20, y: A.y - 18 }, { x: A.x, y: A.y - 12 }]);
  } else if (kind.startsWith("向")) {
    const delta = { "向上箭头": [0, -1], "向下箭头": [0, 1], "向左箭头": [-1, 0], "向右箭头": [1, 0] }[kind];
    if (!delta) return null;
    const b = { x: A.x + delta[0] * 11, y: A.y + delta[1] * 11 }, a = { x: A.x - delta[0] * 10, y: A.y - delta[1] * 10 }, angle = Math.atan2(delta[1], delta[0]);
    line(a, b);
    for (const d of [-0.6, 0.6]) line(b, { x: b.x - 9 * Math.cos(angle + d), y: b.y - 9 * Math.sin(angle + d) });
  } else if (kind === "勾号") path([{ x: A.x - 9, y: A.y }, { x: A.x - 2, y: A.y + 7 }, { x: A.x + 10, y: A.y - 8 }]);
  else if (kind === "叉号") {
    line({ x: A.x - 8, y: A.y - 8 }, { x: A.x + 8, y: A.y + 8 });
    line({ x: A.x - 8, y: A.y + 8 }, { x: A.x + 8, y: A.y - 8 });
  } else if (kind === "星标") {
    const q = [];
    for (let i = 0; i < 10; i++) {
      const angle = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 5 : 11;
      q.push({ x: A.x + r * Math.cos(angle), y: A.y + r * Math.sin(angle) });
    }
    path([...q, q[0]]);
    polygons.push(q);
  } else return geometry33(row, v, p, data) || geometry34(row, v, p, data) || geometry45(row, v, p, data);
  return { segments, texts, polygons };
}
__name(expandedGeometry, "expandedGeometry");
function shiftExpanded(row, handle, point, translate) {
  const points = expandedPoints(row);
  if (!points) return null;
  const next = structuredClone(row), changed = handle ? points.map((p, i) => i === handle - 1 ? point : p) : points.map(translate);
  next[1] = changed[0];
  next[2] = changed[1] || changed[0];
  if (expandedTools[row[0]] !== 1) next[3] = changed.slice(2);
  return next;
}
__name(shiftExpanded, "shiftExpanded");

// src/drawing-expanded-input.mjs
function mountExpandedInput({ canvas, picker, book, getView, select, redraw, editText, hint }) {
  const win = canvas.ownerDocument.defaultView;
  let points = [], hover = null, preview = null, down = null;
  const describe = /* @__PURE__ */ __name(() => {
    if (hint && picker.value in expandedTools) {
      const n = expandedTools[picker.value];
      hint.textContent = picker.value + " · " + points.length + (n ? "/" + n + " 点 · Esc 取消" : " 点 · Enter / 双击完成 · Esc 取消");
    }
  }, "describe");
  const reset = /* @__PURE__ */ __name(() => {
    points = [];
    hover = null;
    preview = null;
    down = null;
    describe();
    redraw();
  }, "reset");
  const make = /* @__PURE__ */ __name((kind, p) => [kind, p[0], p[1] || p[0], expandedTools[kind] === 1 ? kind : p.slice(2)], "make");
  function finish() {
    if (points.length < 2) return;
    let row = make(picker.value, points);
    if (picker.value === "K线复制") {
      row = capturePattern(row, getView());
      if (!row) {
        reset();
        hint.textContent = "请选择1至200根已加载K线";
        return;
      }
    }
    book.edit(book.rows.length, row);
    select(book.rows.length - 1);
    reset();
  }
  __name(finish, "finish");
  function consume(e) {
    e.preventDefault();
    e.stopImmediatePropagation();
  }
  __name(consume, "consume");
  function project(e) {
    const v = getView(), r = canvas.getBoundingClientRect();
    if (!v) return null;
    let x = e.clientX - r.left, y = e.clientY - r.top;
    if (e.shiftKey && points.length) {
      const a = points.at(-1), q = constrainPoint({ x: v.x(a[0]), y: v.y(a[1]) }, { x, y });
      x = q.x;
      y = q.y;
    }
    if (x < 0 || x >= v.width || y < v.top || y > v.bottom) return null;
    return v.pointAt(x, y, e.ctrlKey || e.metaKey, e.shiftKey);
  }
  __name(project, "project");
  function onDown(e) {
    if (!(picker.value in expandedTools) || e.button !== 0) return;
    consume(e);
    down = { id: e.pointerId, x: e.clientX, y: e.clientY };
    if (picker.value === "荧光笔") {
      const p = project(e);
      points = p ? [p] : [];
    }
    canvas.setPointerCapture(e.pointerId);
    canvas.focus({ preventScroll: true });
  }
  __name(onDown, "onDown");
  function onMove(e) {
    if (!(picker.value in expandedTools)) return;
    consume(e);
    hover = project(e);
    const kind = picker.value;
    if (kind === "荧光笔" && down && hover && points.length < 512) {
      const v = getView(), p = points.at(-1);
      if (!p || Math.hypot(v.x(p[0]) - v.x(hover[0]), v.y(p[1]) - v.y(hover[1])) >= 2) points.push(hover);
    }
    if (points.length && hover) {
      let p = [...points, hover];
      const n = expandedTools[kind];
      while (n && p.length < n) p.push(hover);
      preview = make(kind, p);
    }
    redraw();
  }
  __name(onMove, "onMove");
  function onUp(e) {
    if (!down || e.pointerId !== down.id) return;
    consume(e);
    const point = project(e), kind = picker.value;
    if (e.type !== "pointerup") {
      reset();
      return;
    }
    down = null;
    if (kind === "荧光笔") {
      const last = points.at(-1);
      if (point && points.length < 512 && (!last || point[0] !== last[0] || point[1] !== last[1])) points.push(point);
      if (points.length >= 2) finish();
      else reset();
      return;
    }
    if (!point) return;
    if (expandedTools[kind] === 1) {
      if (kind === "锚定VWAP") {
        const v = getView(), sample2 = v.barsInRange?.(point[0] - (v.intervalMs || 6e4), point[0] + (v.intervalMs || 6e4)) || [], bar = sample2.sort((a, b) => Math.abs(a[0] - point[0]) - Math.abs(b[0] - point[0]))[0];
        if (bar && bar.length >= 6) {
          point[0] = bar[0];
          point[1] = (bar[3] + bar[4] + bar[1]) / 3;
        }
      }
      if (kind === "价格便签" || kind === "旗标") {
        editText(point, -1, kind);
        return;
      }
      book.edit(book.rows.length, make(kind, [point]));
      select(book.rows.length - 1);
      redraw();
      return;
    }
    const prev = points.at(-1);
    if (!prev || prev[0] !== point[0] || prev[1] !== point[1]) points.push(point);
    describe();
    if (points.length === expandedTools[kind] || points.length === 512) finish();
    else onMove(e);
  }
  __name(onUp, "onUp");
  function onDouble(e) {
    if (!(picker.value in expandedTools)) return;
    consume(e);
    if (!expandedTools[picker.value]) finish();
  }
  __name(onDouble, "onDouble");
  function onKey(e) {
    if (!(picker.value in expandedTools)) return;
    if (e.key === "Escape") {
      consume(e);
      reset();
      picker.value = "平移";
      picker.dispatchEvent(new win.Event("change"));
    } else if (e.key === "Enter" && !expandedTools[picker.value]) {
      consume(e);
      finish();
    } else if (e.key === "Backspace" && points.length) {
      consume(e);
      points.pop();
      preview = null;
      redraw();
    }
  }
  __name(onKey, "onKey");
  picker.addEventListener("change", reset);
  const listeners = [["pointerdown", onDown], ["pointermove", onMove], ["pointerup", onUp], ["pointercancel", onUp], ["dblclick", onDouble], ["keydown", onKey]];
  for (const [name, fn] of listeners) canvas.addEventListener(name, fn, true);
  return { get preview() {
    return preview;
  }, destroy() {
    for (const [name, fn] of listeners) canvas.removeEventListener(name, fn, true);
    picker.removeEventListener("change", reset);
  } };
}
__name(mountExpandedInput, "mountExpandedInput");

// src/drawing-longtail.mjs
var NEW_TOOLS = ["水平射线", "交叉线", "信息线", "趋势角", "安德鲁斯叉", "斐波扩展", "斐波时间", "椭圆", "三角形", "画笔", "气泡标注", "价格标签", "日期范围", "日期价格范围"];
var THREE_POINT = /* @__PURE__ */ new Set(["平行通道", "安德鲁斯叉", "斐波扩展", "三角形"]);
function simplifyPath(points, tolerance = 1) {
  if (points.length < 3) return points.slice();
  const first = points[0], last = points.at(-1), dx = last[0] - first[0], dy = last[1] - first[1];
  let far = 0, index = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const t = Math.max(0, Math.min(1, ((points[i][0] - first[0]) * dx + (points[i][1] - first[1]) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(points[i][0] - first[0] - t * dx, points[i][1] - first[1] - t * dy);
    if (d > far) {
      far = d;
      index = i;
    }
  }
  return far > tolerance ? [...simplifyPath(points.slice(0, index + 1), tolerance).slice(0, -1), ...simplifyPath(points.slice(index), tolerance)] : [first, last];
}
__name(simplifyPath, "simplifyPath");
function extraGeometry(row, v) {
  const g = geometry(row, v);
  if (!g || !v.localLabel) return g;
  const custom = row[0] === "注释框" ? row[4]?.text : ["气泡标注", "价格便签", "旗标"].includes(row[0]) && row[3];
  if (!custom) for (const entry of g.texts) entry[0] = v.localLabel(entry[0]);
  return g;
}
__name(extraGeometry, "extraGeometry");
function geometry(row, v) {
  const expanded = expandedGeometry(row, v);
  if (expanded) return expanded;
  const [kind, a, b, c, style] = row, A = { x: v.x(a[0]), y: v.y(a[1]) }, B = { x: v.x(b[0]), y: v.y(b[1]) }, C = Array.isArray(c) && typeof c[0] === "number" ? { x: v.x(c[0]), y: v.y(c[1]) } : null, segments = [], texts = [], polygons = [];
  let ellipse;
  const line = /* @__PURE__ */ __name((p, q) => segments.push([p, q]), "line"), text = /* @__PURE__ */ __name((s, p) => texts.push([s, p]), "text"), ray = /* @__PURE__ */ __name((p, q) => {
    const end = rayEndpoint(p.x, p.y, q.x, q.y, v);
    line(p, { x: end[0], y: end[1] });
  }, "ray"), fmt = v.formatPrice || String;
  if (kind === "水平射线") line(A, { x: v.width, y: A.y });
  else if (kind === "交叉线") {
    line({ x: 0, y: A.y }, { x: v.width, y: A.y });
    line({ x: A.x, y: v.top }, { x: A.x, y: v.bottom });
  } else if (kind === "安德鲁斯叉" && C) {
    const M = { x: (B.x + C.x) / 2, y: (B.y + C.y) / 2 }, delta = { x: M.x - A.x, y: M.y - A.y };
    ray(A, M);
    ray(B, { x: B.x + delta.x, y: B.y + delta.y });
    ray(C, { x: C.x + delta.x, y: C.y + delta.y });
    line(B, C);
  } else if (kind === "斐波扩展" && C) {
    for (const f of style?.levels || [0, 0.618, 1, 1.618, 2.618]) {
      const price = c[1] + f * (b[1] - a[1]), yy = v.y(price);
      line({ x: C.x, y: yy }, { x: v.width, y: yy });
      text(f + " · " + fmt(price), { x: C.x + 4, y: yy - 3 });
    }
    line(A, B);
    line(B, C);
  } else if (kind === "斐波时间") {
    for (const n of [0, 1, 2, 3, 5, 8, 13, 21]) {
      const xx = v.x(a[0] + (b[0] - a[0]) * n);
      if (xx >= 0 && xx <= v.width) {
        line({ x: xx, y: v.top }, { x: xx, y: v.bottom });
        text(String(n), { x: xx + 3, y: v.top + 14 });
      }
    }
  } else if (kind === "椭圆") ellipse = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2, rx: Math.abs(B.x - A.x) / 2, ry: Math.abs(B.y - A.y) / 2 };
  else if (kind === "三角形" && C) {
    line(A, B);
    line(B, C);
    line(C, A);
    polygons.push([A, B, C]);
  } else if (kind === "画笔") {
    const path = (c || [a, b]).map((p) => ({ x: v.x(p[0]), y: v.y(p[1]) }));
    for (let i = 1; i < path.length; i++) line(path[i - 1], path[i]);
  } else if (["气泡标注", "价格标签"].includes(kind)) {
    line(A, B);
    text(kind === "价格标签" ? fmt(a[1]) : String(c || "标注"), B);
  } else if (["信息线", "趋势角", "日期范围", "日期价格范围"].includes(kind)) {
    const delta = b[1] - a[1], bars = Math.round(Math.abs(b[0] - a[0]) / (v.intervalMs || 6e4)), angle = Math.atan2(A.y - B.y, B.x - A.x) * 180 / Math.PI;
    if (kind !== "日期范围") line(A, B);
    const x1 = Math.min(A.x, B.x), x2 = Math.max(A.x, B.x), y1 = Math.min(A.y, B.y), y2 = Math.max(A.y, B.y);
    if (kind.includes("范围")) {
      line({ x: x1, y: y2 }, { x: x2, y: y2 });
      line({ x: x1, y: y1 }, { x: x1, y: y2 });
      line({ x: x2, y: y1 }, { x: x2, y: y2 });
      polygons.push([{ x: x1, y: y1 }, { x: x2, y: y1 }, { x: x2, y: y2 }, { x: x1, y: y2 }]);
    }
    const sample2 = v.barsInRange?.(a[0], b[0]), metrics = sample2 ? rangeMetrics45(sample2) : null, barCount = v.indexAtTime ? Math.round(Math.abs(v.indexAtTime(b[0]) - v.indexAtTime(a[0]))) : metrics ? Math.max(0, metrics.bars - 1) : bars;
    text(kind === "趋势角" ? angle.toFixed(1) + "°" : (kind === "日期范围" ? "" : fmt(delta) + " · " + (a[1] ? 100 * delta / a[1] : 0).toFixed(2) + "% · ") + barCount + " bars · " + (Math.abs(b[0] - a[0]) / 6e4).toFixed(1) + "m" + (kind === "信息线" ? " · " + angle.toFixed(1) + "°" : "") + (metrics && kind.includes("范围") ? " · Vol " + (v.formatVolume || String)(metrics.volume) : ""), { x: x1 + 4, y: y1 - 5 });
  } else return null;
  return { segments, texts, polygons, ellipse };
}
__name(geometry, "geometry");
function renderLongtail(ctx, row, v, ink) {
  const g = extraGeometry(row, v);
  if (!g) return false;
  ctx.strokeStyle = ctx.fillStyle = ink;
  ctx.beginPath();
  for (const [a, b] of g.segments) {
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
  }
  if (g.ellipse) ctx.ellipse(g.ellipse.x, g.ellipse.y, g.ellipse.rx, g.ellipse.ry, 0, 0, Math.PI * 2);
  if (row[0] === "荧光笔") {
    ctx.save();
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = row[4]?.width ? row[4].width * 6 : 14;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke();
    ctx.restore();
  } else ctx.stroke();
  for (const [index, path] of g.polygons.entries()) {
    ctx.save();
    ctx.globalAlpha = g.polygonOpacities?.[index] ?? 0.07;
    ctx.beginPath();
    path.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  for (const [text, p] of g.texts) {
    const left = Math.max(4, Math.min(v.width - 24, p.x)), top = Math.max(v.top + 14, Math.min(v.bottom - 4, p.y));
    ctx.fillText(text, left, top, Math.max(1, v.width - left - 4));
  }
  return true;
}
__name(renderLongtail, "renderLongtail");
function longtailHit(row, cursor, v, tolerance) {
  const g = extraGeometry(row, v);
  if (!g) return null;
  const dist = /* @__PURE__ */ __name((a, b) => {
    const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((cursor.x - a.x) * dx + (cursor.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(cursor.x - a.x - t * dx, cursor.y - a.y - t * dy);
  }, "dist");
  if (g.ellipse) {
    const e = g.ellipse;
    if (e.rx && e.ry && Math.abs(Math.hypot((cursor.x - e.x) / e.rx, (cursor.y - e.y) / e.ry) - 1) * Math.min(e.rx, e.ry) <= tolerance) return true;
  }
  return areaHit45(row[0], g, cursor) || g.segments.some(([a, b]) => dist(a, b) <= (row[0] === "荧光笔" ? Math.max(tolerance, row[4]?.width ? row[4].width * 3 : 7) : tolerance)) || g.texts.some(([text, p]) => cursor.x >= p.x - 4 && cursor.x <= p.x + Math.min(v.width - p.x, String(text).length * 7) && Math.abs(cursor.y - p.y) < 15);
}
__name(longtailHit, "longtailHit");
function longtailBounds(row, v) {
  const g = extraGeometry(row, v);
  if (!g) return null;
  const points = g.segments.flat();
  for (const [text, p] of g.texts) {
    const left = Math.max(4, Math.min(v.width - 24, p.x)), top = Math.max(v.top + 14, Math.min(v.bottom - 4, p.y));
    points.push({ x: left, y: top - 14 }, { x: Math.min(v.width, left + (v.textWidth?.(text) || String(text).length * 8)), y: top + 4 });
  }
  if (g.ellipse) {
    const e = g.ellipse;
    points.push({ x: e.x - e.rx, y: e.y - e.ry }, { x: e.x + e.rx, y: e.y + e.ry });
  }
  if (!points.length) return [];
  const pad = row[0] === "荧光笔" ? row[4]?.width ? row[4].width * 3 + 2 : 8 : 4;
  return [{ left: Math.max(0, Math.min(...points.map((p) => p.x)) - pad), right: Math.min(v.width, Math.max(...points.map((p) => p.x)) + pad), top: Math.max(v.top, Math.min(...points.map((p) => p.y)) - pad), bottom: Math.min(v.bottom, Math.max(...points.map((p) => p.y)) + pad), kind: "drawing" }];
}
__name(longtailBounds, "longtailBounds");

// src/drawing-workspace.mjs
var TOOL_KEYS = ["Alt+Shift+H", "Alt+Shift+C", "Alt+Shift+I", "Alt+Shift+G", "Alt+Shift+P", "Alt+Shift+E", "Alt+Shift+Z", "Alt+Shift+O", "Alt+Shift+T", "Alt+Shift+B", "Alt+Shift+N", "Alt+Shift+Q", "Alt+Shift+D", "Alt+Shift+M"];
function parseFibLevels(text) {
  const values = text.split(",").map((s) => s.trim()).filter(Boolean).map(Number);
  if (!values.length || values.length > 20 || !values.every(Number.isFinite)) throw TypeError("请输入 1–20 个逗号分隔的有限数值");
  return [...new Set(values)].sort((a, b) => a - b);
}
__name(parseFibLevels, "parseFibLevels");
function mountDrawingWorkspace({ root, body, canvas, picker, book, getView, getSelected, select, redraw, fade = /* @__PURE__ */ __name(() => {
}, "fade") }) {
  const doc = canvas.ownerDocument, win = doc.defaultView;
  let modal, style, preview = null, drag = null, returnFocus;
  const el = /* @__PURE__ */ __name((tag, text) => Object.assign(doc.createElement(tag), { textContent: text ?? "" }), "el");
  function close() {
    modal?.close();
    modal?.remove();
    style?.remove();
    modal = style = null;
    returnFocus?.focus?.({ preventScroll: true });
  }
  __name(close, "close");
  function open(title) {
    close();
    returnFocus = root.activeElement || doc.activeElement;
    style = el("style");
    style.textContent = ".drawing-dialog{padding:16px;background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:8px;width:min(540px,calc(100vw - 32px));max-height:80dvh;overflow:auto;font:13px var(--sans);font-variant-numeric:tabular-nums}.drawing-dialog::backdrop{background:#0007}.drawing-dialog header{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}.drawing-dialog button,.drawing-dialog input,.drawing-dialog select{font:inherit;color:var(--ink);background:var(--raised);border:1px solid var(--line);border-radius:4px;min-height:28px}.drawing-dialog button{cursor:pointer}.drawing-dialog label{display:flex;gap:12px;align-items:center;justify-content:space-between;margin:8px 0}.drawing-dialog input,.drawing-dialog select{max-width:65%;padding:4px}.drawing-dialog .object-row{display:flex;gap:4px;align-items:center;border-bottom:1px solid var(--line);min-height:36px}.drawing-dialog .object-row>span{flex:1}.drawing-dialog button:disabled{opacity:.35;cursor:default}.drawing-dialog button:focus-visible{outline:2px solid var(--accent)}.drawing-dialog .object-row svg{width:16px;height:16px}.drawing-dialog p{color:var(--axis);line-height:1.6}";
    modal = el("dialog");
    modal.className = "drawing-dialog";
    modal.setAttribute("aria-label", title);
    const header = el("header"), heading = el("strong", title), exit = el("button", "关闭 ×");
    exit.type = "button";
    exit.onclick = close;
    header.append(heading, exit);
    modal.append(header);
    body.append(style, modal);
    modal.oncancel = (e) => {
      e.preventDefault();
      close();
    };
    modal.onkeydown = (e) => {
      e.stopPropagation();
      if (e.key === "Tab") {
        const nodes = [...modal.querySelectorAll("button,input,select")].filter((n) => !n.disabled), active = root.activeElement || doc.activeElement;
        if (e.shiftKey && active === nodes[0]) {
          e.preventDefault();
          nodes.at(-1).focus();
        } else if (!e.shiftKey && active === nodes.at(-1)) {
          e.preventDefault();
          nodes[0].focus();
        }
      }
    };
    modal.showModal();
    exit.focus();
    return modal;
  }
  __name(open, "open");
  function settings(index = getSelected()) {
    const row = book.rows[index];
    if (!row) return;
    const dialog = open("绘图设置 · " + row[0]), next = structuredClone(row), fields = {};
    const field = /* @__PURE__ */ __name((key2, title, type, values, value) => {
      const label = el("label", title), control = el(type === "select" ? "select" : "input");
      if (type === "select") for (const v of values) {
        const o = el("option", v);
        o.value = v;
        control.append(o);
      }
      else control.type = type;
      control.value = String(value);
      control.setAttribute("aria-label", title);
      label.append(control);
      dialog.append(label);
      fields[key2] = control;
    }, "field");
    field("color", "颜色", "select", ["accent", "up", "down", "ink", "study-3"], row[4]?.color || "accent");
    field("width", "线宽", "select", [1, 2, 3, 4], row[4]?.width || 1);
    field("style", "线型", "select", ["solid", "dashed"], row[4]?.style || "solid");
    if (["文字", "气泡标注", "价格便签", "旗标"].includes(row[0])) {
      field("text", "文字", "text", null, row[3]);
      fields.text.maxLength = 160;
    }
    if (row[0] === "注释框") field("note", "注释文字", "text", null, row[4]?.text || "注释");
    if (row[0] === "固定比例江恩方") field("ratio", "每柱价格比", "number", null, row[4]?.ratio || 1);
    if (["斐波那契", "斐波扩展"].includes(row[0])) field("levels", "斐波水平", "text", null, (row[4]?.levels || (row[0] === "斐波扩展" ? [0, 0.618, 1, 1.618, 2.618] : [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1])).join(","));
    const error = el("p"), ok = el("button", "确定"), cancel = el("button", "取消");
    error.setAttribute("role", "alert");
    ok.onclick = () => {
      try {
        next[4] = { ...next[4], color: fields.color.value, style: fields.style.value, width: Number(fields.width.value) };
        if (fields.text) {
          next[3] = fields.text.value.trim();
          if (!next[3]) throw TypeError("文字不能为空");
        }
        if (fields.note) next[4].text = fields.note.value.slice(0, 160);
        if (fields.ratio) next[4].ratio = Number(fields.ratio.value);
        if (fields.levels) next[4].levels = parseFibLevels(fields.levels.value);
        if (!validShape(next)) throw TypeError("绘图参数无效");
        book.edit(index, next);
        select(index);
        redraw();
        close();
      } catch (e) {
        error.textContent = e.message;
      }
    };
    cancel.onclick = close;
    dialog.append(error, cancel, ok);
  }
  __name(settings, "settings");
  function tree() {
    const dialog = open("对象树"), list = el("section");
    dialog.append(list);
    function render() {
      list.replaceChildren();
      if (!book.rows.length) list.append(el("p", "尚无绘图。选择左侧工具在图上添加。"));
      book.rows.forEach((row, index) => {
        const item = el("div");
        item.className = "object-row";
        item.dataset.objectIndex = index;
        item.append(el("span", row[0]));
        const button = /* @__PURE__ */ __name((title, icon, fn, disabled = false) => {
          const b = el("button");
          b.type = "button";
          b.title = title;
          b.setAttribute("aria-label", title);
          b.innerHTML = iconSVG(icon);
          b.disabled = disabled;
          b.onclick = () => {
            fn();
            redraw();
            render();
          };
          item.append(b);
          return b;
        }, "button");
        const patch = /* @__PURE__ */ __name((p) => {
          const copy = structuredClone(row);
          copy[4] = { color: "accent", style: "solid", ...copy[4], ...p };
          book.edit(index, copy);
          select(-1);
        }, "patch");
        button(row[4]?.hidden ? "显示" : "隐藏", "eye", () => patch({ hidden: !row[4]?.hidden })).setAttribute("aria-pressed", String(!row[4]?.hidden));
        button(row[4]?.locked ? "解锁" : "锁定", "lock", () => patch({ locked: !row[4]?.locked }));
        button("上移", "chevronUp", () => {
          book.reorder(index, index - 1);
          select(-1);
        }, index === 0);
        button("下移", "chevronDown", () => {
          book.reorder(index, index + 1);
          select(-1);
        }, index === book.rows.length - 1);
        button("设置", "settings", () => settings(index));
        button("删除", "trash", () => {
          book.edit(index, null);
          select(-1);
        });
        list.append(item);
      });
    }
    __name(render, "render");
    render();
  }
  __name(tree, "tree");
  function help() {
    const d = open("键盘快捷键");
    d.classList.add("shortcut-dialog");
    const search = el("input");
    search.type = "search";
    search.placeholder = "搜索快捷键";
    search.setAttribute("aria-label", "搜索快捷键");
    const grid = el("div");
    grid.className = "shortcut-grid";
    const groups = { "General · 常规": [["?", "快捷键帮助"], ["Esc", "取消 / 关闭"]], "Navigation · 导航": [["← / →", "平移"], ["+ / −", "缩放"], ["Alt+R", "重置视图"], ["Shift+→", "回放下一根"]], "Drawing tools · 绘图工具": [["Alt+T", "趋势线"], ["Alt+H", "水平线"], ["Alt+F", "斐波回撤"], ["Alt+B", "矩形"], ["Alt+L / Alt+S", "多头 / 空头"], ...NEW_TOOLS.map((name, i) => [TOOL_KEYS[i], name])], "Drawings editing · 绘图编辑": [["Shift+拖动", "临时测量（下一次点击清除）"], ["Ctrl/Cmd", "临时磁吸"], ["Shift", "约束角度"], ["双击绘图", "绘图设置"], ["Delete", "删除选中"], ["Ctrl/Cmd+Z", "撤销"], ["Ctrl/Cmd+Shift+Z", "重做"]], "Wallet / Agent · 钱包与代理": [["W", "钱包头像"], ["Alt+A", "价格提醒"], ["chart.exec(command)", "显式 API；无全局代理热键"]] };
    const render = /* @__PURE__ */ __name(() => {
      grid.replaceChildren();
      const q = search.value.trim().toLowerCase();
      for (const [name, rows] of Object.entries(groups)) {
        const found = rows.filter((r) => (name + " " + r.join(" ")).toLowerCase().includes(q));
        if (!found.length) continue;
        const section = el("section");
        section.append(el("h3", name));
        for (const [key2, label] of found) {
          const row = el("div");
          row.className = "shortcut-row";
          row.append(el("kbd", key2), el("span", label));
          section.append(row);
        }
        grid.append(section);
      }
      if (!grid.children.length) grid.append(el("p", "没有匹配的快捷键"));
    }, "render");
    search.oninput = render;
    const css = el("style");
    css.textContent = ".shortcut-dialog{width:min(800px,calc(100vw - 32px))}.shortcut-dialog>input{width:100%;max-width:none}.shortcut-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px 24px}.shortcut-grid h3{font-size:12px;color:var(--axis)}.shortcut-row{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:32px}.shortcut-row kbd{padding:3px 5px;background:var(--raised);border:1px solid var(--line);border-radius:4px;font:11px var(--sans);white-space:nowrap}.object-row button:disabled{opacity:.35;cursor:default}@media(max-width:600px){.shortcut-grid{grid-template-columns:1fr}}";
    d.append(css, search, grid);
    render();
    search.focus();
  }
  __name(help, "help");
  function position(e) {
    const r = canvas.getBoundingClientRect(), v = getView();
    return v && { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  __name(position, "position");
  function down(e) {
    if (e.button !== 0) return;
    if (preview && !drag) {
      preview = null;
      redraw();
    }
    if (!(picker.value === "画笔" || e.shiftKey && picker.value === "平移")) return;
    const p = position(e), v = getView();
    if (!p || p.x < 0 || p.x >= v.width || p.y < v.top || p.y > v.bottom) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    canvas.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, brush: picker.value === "画笔", points: [p], start: v.pointAt(p.x, p.y) };
    preview = null;
    fade(true);
  }
  __name(down, "down");
  function move(e) {
    if (!drag || drag.id !== e.pointerId) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const p = position(e), v = getView();
    if (!p) return;
    p.x = Math.max(0, Math.min(v.width - 0.01, p.x));
    p.y = Math.max(v.top, Math.min(v.bottom, p.y));
    const b = v.pointAt(p.x, p.y);
    if (!b) return;
    drag.points.push(p);
    preview = drag.brush ? ["画笔", drag.start, b, drag.points.map((q) => v.pointAt(q.x, q.y))] : ["测量", drag.start, b];
    redraw();
  }
  __name(move, "move");
  function up(e) {
    if (!drag || drag.id !== e.pointerId) return;
    e.stopImmediatePropagation();
    if (e.type === "pointerup" && drag.brush && drag.points.length > 1) {
      const v = getView(), points = simplifyPath(drag.points.map((p) => [p.x, p.y]), 1.5).map(([x, y]) => v.pointAt(x, y)).filter(Boolean);
      if (points.length > 1) {
        book.edit(book.rows.length, ["画笔", points[0], points.at(-1), points]);
        select(book.rows.length - 1);
      }
      preview = null;
    } else if (e.type !== "pointerup") preview = null;
    drag = null;
    fade(false);
    redraw();
  }
  __name(up, "up");
  function key(e) {
    if (!e.altKey || !e.shiftKey || e.composedPath().some((n) => n.matches?.("input,textarea,select,dialog"))) return;
    if (e.key.toLowerCase() === "r") {
      e.preventDefault();
      picker.value = "射线";
      picker.dispatchEvent(new win.Event("change"));
      return;
    }
    const at = TOOL_KEYS.findIndex((k) => k.toLowerCase() === "alt+shift+" + e.key.toLowerCase());
    if (at >= 0) {
      e.preventDefault();
      picker.value = NEW_TOOLS[at];
      picker.dispatchEvent(new win.Event("change"));
    }
  }
  __name(key, "key");
  canvas.addEventListener("pointerdown", down, true);
  canvas.addEventListener("pointermove", move, true);
  canvas.addEventListener("pointerup", up, true);
  canvas.addEventListener("pointercancel", up, true);
  return { settings, tree, help, shortcut: key, get preview() {
    return preview;
  }, destroy() {
    close();
    fade(false);
    canvas.removeEventListener("pointerdown", down, true);
    canvas.removeEventListener("pointermove", move, true);
    canvas.removeEventListener("pointerup", up, true);
    canvas.removeEventListener("pointercancel", up, true);
  } };
}
__name(mountDrawingWorkspace, "mountDrawingWorkspace");

// src/drawing-ui-layout.mjs
var overlap = /* @__PURE__ */ __name((a, b, gap = 2) => a.left < b.right + gap && a.right > b.left - gap && a.top < b.bottom + gap && a.bottom > b.top - gap, "overlap");
var clamp = /* @__PURE__ */ __name((v, a, b) => Math.max(a, Math.min(b, v)), "clamp");
function placeDrawingToolbar({ selection, bounds, width, height = 28, protectedRects = [] }) {
  width = Math.min(width, bounds.right - bounds.left - 8);
  if (width <= 0 || height > bounds.bottom - bounds.top) return null;
  const xs = [(selection.left + selection.right - width) / 2, bounds.left + 4, bounds.right - width - 4], ys = [selection.top - height - 6, selection.bottom + 6, bounds.top + 4, bounds.bottom - height - 4, ...protectedRects.flatMap((r) => [r.top - height - 3, r.bottom + 3])];
  const minX = Math.ceil(bounds.left + 4), maxX = Math.floor(bounds.right - width - 4);
  const minY = Math.ceil(bounds.top), maxY = Math.floor(bounds.bottom - height);
  if (minX > maxX || minY > maxY) return null;
  for (const requestedY of ys) for (const requestedX of xs) {
    const left = clamp(Math.round(requestedX), minX, maxX), top = clamp(Math.round(requestedY), minY, maxY), box = { left, right: left + width, top, bottom: top + height };
    if (!protectedRects.some((r) => overlap(box, r))) return box;
  }
  return null;
}
__name(placeDrawingToolbar, "placeDrawingToolbar");
function placeDrawingFlyout({ button, parent, width, height, bounds, legends = [] }) {
  if (width > bounds.right - bounds.left || height > bounds.bottom - bounds.top) return null;
  const left = clamp(button.right - parent.left + 4, bounds.left, bounds.right - width), preferred = clamp(button.top - parent.top, bounds.top, bounds.bottom - height), ys = [preferred, ...legends.map((r) => r.bottom + 4), bounds.bottom - height];
  for (const y of ys) {
    const top = clamp(y, bounds.top, bounds.bottom - height), box2 = { left, right: left + width, top, bottom: top + height };
    if (!legends.some((r) => overlap(box2, r))) return box2;
  }
  const alternative = clamp(Math.max(...legends.map((r) => r.right + 4), left), bounds.left, bounds.right - width), box = { left: alternative, right: alternative + width, top: preferred, bottom: preferred + height };
  return legends.some((r) => overlap(box, r)) ? null : box;
}
__name(placeDrawingFlyout, "placeDrawingFlyout");
function watchDrawingFlyout({ root, menu, parent, button, canvas, getView, onBlocked }) {
  const win = canvas.ownerDocument.defaultView, watched = /* @__PURE__ */ new Set();
  let raf = 0, closed = false, previous;
  const schedule = /* @__PURE__ */ __name(() => {
    if (!closed && !raf) raf = win.requestAnimationFrame(() => {
      raf = 0;
      if (!update()) onBlocked();
    });
  }, "schedule");
  const resize = new win.ResizeObserver(schedule), mutation = new win.MutationObserver(schedule);
  resize.observe(parent);
  for (const node of root.querySelectorAll(".chart-legend,.pane-study-labels")) mutation.observe(node, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["hidden", "style", "class"] });
  function update() {
    if (closed) return false;
    const origin = parent.getBoundingClientRect(), size = menu.getBoundingClientRect(), legends = [];
    for (const node of root.querySelectorAll(".chart-legend,.legend-row")) {
      if (!watched.has(node)) {
        watched.add(node);
        resize.observe(node);
      }
      const r = node.getBoundingClientRect();
      if (!r.width || !r.height || win.getComputedStyle(node).visibility === "hidden") continue;
      legends.push({ left: r.left - origin.left, right: r.right - origin.left, top: r.top - origin.top, bottom: r.bottom - origin.top });
    }
    const box = placeDrawingFlyout({ button: button.getBoundingClientRect(), parent: origin, width: size.width, height: size.height, bounds: { left: 0, right: getView()?.width || canvas.clientWidth, top: 0, bottom: canvas.clientHeight }, legends });
    if (!box) return false;
    for (const key of ["left", "top"]) if (!previous || previous[key] !== box[key]) menu.style[key] = box[key] + "px";
    previous = box;
    return true;
  }
  __name(update, "update");
  return { update, destroy() {
    closed = true;
    win.cancelAnimationFrame(raf);
    resize.disconnect();
    mutation.disconnect();
    watched.clear();
  } };
}
__name(watchDrawingFlyout, "watchDrawingFlyout");

// src/drawing-extras.mjs
registerDrawingBounds(longtailBounds);
registerDrawingHit(longtailHit);
var TOOL_GROUPS = { lines: ["趋势线", "水平线", "垂直线", "射线", "延长线", "水平射线", "交叉线", "信息线", "趋势角", "路径", "折线", "曲线", "双曲线", "不相交通道", "平顶底通道"], fib: ["斐波那契", "平行通道", "安德鲁斯叉", "斐波扩展", "斐波时间", "江恩扇", "江恩箱", "希夫叉", "改良希夫叉", "内叉", "叉形扇", "斐波速度扇", "斐波速度弧", "斐波圆", "趋势斐波时间", "斐波通道", "斐波楔形", "江恩正方", "斐波螺旋", "固定比例江恩方", "锚定VWAP"], patterns: ["艾略特推动浪", "艾略特调整浪", "XABCD谐波", "ABCD形态", "三驱动", "头肩形态", "三角整理", "Cypher形态", "艾略特三角浪", "艾略特组合浪", "周期线", "正弦线", "时间周期弧", "艾略特三组合浪", "矩形整理"], shapes: ["矩形", "椭圆", "三角形", "画笔", "荧光笔", "圆形", "旋转矩形", "圆弧"], annotation: ["文字", "气泡标注", "价格标签", "价格便签", "旗标", "注释框"], icons: ["箭头", "箭头标记", "向上箭头", "向下箭头", "向左箭头", "向右箭头", "勾号", "叉号", "星标", "双向箭头"], measure: ["测量", "多头仓位", "空头仓位", "日期范围", "日期价格范围", "回归趋势", "预测轨迹", "价格投射", "K线复制", "回归置信通道", "价格范围", "固定范围成交量分布", "锚定成交量分布", "区间最大回撤", "区间分位带"] };
function measurement(a, b, interval = 6e4) {
  return { delta: b[1] - a[1], percent: a[1] ? (b[1] / a[1] - 1) * 100 : null, bars: Math.round(Math.abs(b[0] - a[0]) / interval), milliseconds: Math.abs(b[0] - a[0]) };
}
__name(measurement, "measurement");
function renderExtra(ctx, row, view, ink) {
  const [kind, a, b, label] = row, { x, y, formatPrice, width, top, bottom } = view, ax = x(a[0]), ay = y(a[1]), bx = x(b[0]), by = y(b[1]), line = /* @__PURE__ */ __name((a2, b2, c, d) => {
    ctx.beginPath();
    ctx.moveTo(a2, b2);
    ctx.lineTo(c, d);
    ctx.stroke();
  }, "line");
  if (kind === "斐波那契") {
    (row[4]?.levels || fibLevels).forEach((f, i) => {
      const price = a[1] + f * (b[1] - a[1]), yy = y(price), next = (row[4]?.levels || fibLevels)[i + 1];
      if (next !== void 0) {
        ctx.save();
        ctx.globalAlpha = 0.05 + i % 2 * 0.025;
        ctx.fillStyle = ink;
        ctx.fillRect(Math.min(ax, bx), Math.min(yy, y(a[1] + next * (b[1] - a[1]))), Math.abs(bx - ax), Math.abs(y(a[1] + next * (b[1] - a[1])) - yy));
        ctx.restore();
      }
      line(ax, yy, bx, yy);
      ctx.fillStyle = ink;
      ctx.fillText(f.toFixed(3).replace(/0+$/, "").replace(/\.$/, "") + " · " + formatPrice(price), Math.max(3, Math.min(ax, bx) + 4), Math.max(top + 12, Math.min(bottom - 3, yy - 3)), Math.max(1, width - Math.max(3, Math.min(ax, bx) + 4) - 4));
    });
  } else if (kind === "平行通道") {
    const points = channelPoints(row, view);
    ctx.beginPath();
    points.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.closePath();
    ctx.save();
    ctx.globalAlpha = 0.08;
    ctx.fillStyle = ink;
    ctx.fill();
    ctx.restore();
    line(points[0].x, points[0].y, points[1].x, points[1].y);
    line(points[3].x, points[3].y, points[2].x, points[2].y);
    ctx.save();
    ctx.setLineDash([4, 4]);
    line(ax, (points[0].y + points[3].y) / 2, bx, (points[1].y + points[2].y) / 2);
    ctx.restore();
  } else if (kind === "延长线") {
    const p = rayEndpoint(ax, ay, bx, by, view), q = rayEndpoint(bx, by, ax, ay, view);
    line(...p, ...q);
  } else if (kind === "箭头标记") {
    line(ax, ay + 10, ax, ay - 10);
    line(ax, ay - 10, ax - 6, ay - 3);
    line(ax, ay - 10, ax + 6, ay - 3);
  } else if (kind === "文字") {
    ctx.fillStyle = ink;
    ctx.fillText(label, ax + 2, ay - 3);
  } else if (kind === "箭头") {
    line(ax, ay, bx, by);
    const angle = Math.atan2(by - ay, bx - ax);
    for (const offset of [-0.48, 0.48]) line(bx, by, bx - 10 * Math.cos(angle + offset), by - 10 * Math.sin(angle + offset));
  } else if (kind === "测量") {
    const m = measurement(a, b, view.intervalMs);
    if (view.indexAtTime) m.bars = Math.abs(Math.round(view.indexAtTime(b[0]) - view.indexAtTime(a[0])));
    const left = Math.min(ax, bx), right = Math.max(ax, bx), t = Math.min(ay, by), height = Math.abs(by - ay);
    ctx.save();
    ctx.globalAlpha = 0.08;
    ctx.fillStyle = ink;
    ctx.fillRect(left, t, right - left, height);
    ctx.restore();
    ctx.strokeRect(left, t, right - left, height);
    line(ax, ay, bx, by);
    const text = (m.delta >= 0 ? "+" : "") + formatPrice(m.delta) + " · " + (m.percent === null ? "—" : m.percent.toFixed(2) + "%") + " · " + m.bars + " bars · " + (m.milliseconds / 6e4).toFixed(1) + "m";
    ctx.fillStyle = ink;
    ctx.fillText(text, Math.max(3, left + 3), Math.max(top + 12, Math.min(bottom - 3, t - 5)), Math.max(1, width - Math.max(3, left + 3) - 4));
  } else return renderLongtail(ctx, row, view, ink);
  return true;
}
__name(renderExtra, "renderExtra");
function mountDrawingTools({ root, body, canvas, picker, book, scope, getView, getSelected, select, redraw, getMagnet, setMagnet, fade, getProtected = /* @__PURE__ */ __name(() => canvas.lumenView?.protectedRects || [], "getProtected") }) {
  if (true) installWidgetStyles(root);
  const doc = canvas.ownerDocument, win = doc.defaultView, $ = /* @__PURE__ */ __name((id) => root.getElementById(id), "$"), parent = $("plot-stack"), storageKey = "lumen.drawing-tools.v1." + scope;
  let saved = {};
  try {
    saved = JSON.parse(win.localStorage.getItem(storageKey)) || {};
  } catch {
  }
  let flyout, flyoutLayout, editor;
  const shortcuts = { "趋势线": "Alt+T", "水平线": "Alt+H", "垂直线": "6", "射线": "Alt+Shift+R", "斐波那契": "Alt+F", "矩形": "Alt+B", "文字": "9", "箭头": "7", "测量": "8", "多头仓位": "Alt+L", "空头仓位": "Alt+S" }, icons = { "趋势线": "trendline", "水平线": "horizontal", "垂直线": "line", "射线": "ray", "延长线": "extended", "斐波那契": "fib", "平行通道": "channel", "矩形": "rectangle", "文字": "text", "箭头": "arrow", "箭头标记": "arrow", "测量": "measure", "多头仓位": "position", "空头仓位": "position", "希夫叉": "pitchfork", "改良希夫叉": "pitchfork", "内叉": "pitchfork", "叉形扇": "pitchfork", "斐波速度扇": "fib", "斐波速度弧": "fib", "斐波圆": "fib", "趋势斐波时间": "fib", "斐波通道": "channel", "斐波楔形": "fib", "江恩正方": "rectangle", "圆形": "ellipse", "旋转矩形": "rectangle", "圆弧": "ellipse", "荧光笔": "brush", "Cypher形态": "channel", "预测轨迹": "measure", "价格投射": "measure", "斐波螺旋": "fib", "K线复制": "candles", "固定比例江恩方": "rectangle", "锚定VWAP": "trendline", "艾略特三角浪": "triangle", "艾略特组合浪": "trendline", "注释框": "text", "不相交通道": "channel", "平顶底通道": "channel", "回归置信通道": "channel", "价格范围": "measure", "固定范围成交量分布": "candles", "锚定成交量分布": "candles", "区间最大回撤": "measure", "区间分位带": "channel", "时间周期弧": "ellipse", "艾略特三组合浪": "trendline", "矩形整理": "rectangle", "双向箭头": "arrow" };
  const groupNames = { lines: "线条", fib: "斐波与江恩", patterns: "形态与周期", shapes: "形状", annotation: "文字与标注", icons: "图标与箭头", measure: "预测与测量" };
  for (const group of ["patterns", "annotation", "icons"]) {
    const b = doc.createElement("button");
    b.type = "button";
    b.dataset.drawingGroup = group;
    b.setAttribute("aria-label", groupNames[group]);
    b.setAttribute("aria-expanded", "false");
    b.innerHTML = iconSVG(group === "icons" ? "arrow" : group === "patterns" ? "channel" : "text");
    $("tool-groups").append(b);
  }
  const buttons = [...$("tool-groups").querySelectorAll("[data-drawing-group]")];
  const persist = /* @__PURE__ */ __name(() => {
    try {
      win.localStorage.setItem(storageKey, JSON.stringify(saved));
    } catch {
    }
  }, "persist");
  function close() {
    flyoutLayout?.destroy();
    flyoutLayout = null;
    flyout?.remove();
    flyout = null;
    for (const b of buttons) b.setAttribute("aria-expanded", "false");
    redraw();
  }
  __name(close, "close");
  function record() {
    const kind = picker.value, group = Object.keys(TOOL_GROUPS).find((g) => TOOL_GROUPS[g].includes(kind));
    if (group) {
      saved[group] = kind;
      persist();
    }
    for (const b of buttons) {
      const current = TOOL_GROUPS[b.dataset.drawingGroup].includes(saved[b.dataset.drawingGroup]) ? saved[b.dataset.drawingGroup] : TOOL_GROUPS[b.dataset.drawingGroup][0];
      b.dataset.lastTool = current;
      b.title = groupNames[b.dataset.drawingGroup] + " · " + current;
    }
  }
  __name(record, "record");
  function open(group) {
    close();
    if (!TOOL_GROUPS[group]) return;
    const menu = doc.createElement("div");
    flyout = menu;
    menu.className = "drawing-flyout";
    menu.style.maxHeight = Math.max(60, Math.floor(canvas.clientHeight * 0.6)) + "px";
    menu.style.overflowY = "auto";
    menu.style.boxSizing = "border-box";
    menu.setAttribute("role", "menu");
    menu.setAttribute("aria-label", groupNames[group]);
    for (const kind of TOOL_GROUPS[group]) {
      const b = doc.createElement("button");
      b.type = "button";
      b.dataset.drawingTool = kind;
      b.setAttribute("role", "menuitemradio");
      b.setAttribute("aria-checked", String(kind === picker.value));
      b.innerHTML = iconSVG(icons[kind] || { 椭圆: "ellipse", 三角形: "triangle", 安德鲁斯叉: "pitchfork", 画笔: "brush", 气泡标注: "text", 价格标签: "horizontal", 日期范围: "measure", 日期价格范围: "measure", 交叉线: "cross", 水平射线: "ray", 斐波扩展: "fib", 斐波时间: "fib", 信息线: "measure", 趋势角: "trendline" }[kind] || "line");
      const label = doc.createElement("span"), hint = doc.createElement("kbd");
      label.textContent = kind;
      hint.textContent = shortcuts[kind] || TOOL_KEYS[NEW_TOOLS.indexOf(kind)] || "";
      b.append(label, hint);
      b.setAttribute("aria-label", kind);
      b.title = kind + (shortcuts[kind] ? " (" + shortcuts[kind] + ")" : "");
      b.onclick = () => {
        picker.value = kind;
        picker.dispatchEvent(new win.Event("change"));
        record();
        close();
        canvas.focus({ preventScroll: true });
      };
      menu.append(b);
    }
    menu.onkeydown = (e) => {
      const items = [...menu.children], at = items.indexOf(root.activeElement);
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        close();
        buttons.find((b) => b.dataset.drawingGroup === group)?.focus();
      } else if (["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) {
        e.preventDefault();
        items[e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : (at + (e.key === "ArrowUp" ? -1 : 1) + items.length) % items.length].focus();
      }
    };
    const mobile = $("mobile-sheet").open;
    (mobile ? $("tool-groups") : parent).append(menu);
    if (mobile) {
      menu.style.position = "relative";
      menu.style.left = "0";
      menu.style.gridColumn = "1 / -1";
    }
    if (mobile) menu.style.top = "0";
    else {
      const button = buttons.find((b) => b.dataset.drawingGroup === group), blocked = /* @__PURE__ */ __name(() => {
        close();
        button.title = "请先收起图例以留出工具空间";
        button.focus({ preventScroll: true });
      }, "blocked");
      flyoutLayout = watchDrawingFlyout({ root, menu, parent, button, canvas, getView, onBlocked: blocked });
      if (!flyoutLayout.update()) {
        blocked();
        return;
      }
    }
    for (const b of buttons) b.setAttribute("aria-expanded", String(b.dataset.drawingGroup === group));
    (menu.querySelector("[aria-checked=true]") || [...menu.children].find((b) => b.dataset.drawingTool === saved[group]) || menu.firstChild).focus();
    redraw();
  }
  __name(open, "open");
  function outside(e) {
    if (flyout && !e.composedPath().includes(flyout) && !buttons.some((b) => e.composedPath().includes(b))) close();
  }
  __name(outside, "outside");
  doc.addEventListener("pointerdown", outside, true);
  const workspace = mountDrawingWorkspace({ root, body, canvas, picker, book, getView, getSelected, select, redraw, fade });
  const tools = $("drawing-selection"), widthLabel = doc.createElement("label"), width = doc.createElement("select"), lock = doc.createElement("button"), edit = doc.createElement("button");
  widthLabel.title = "线宽";
  width.setAttribute("aria-label", "绘图线宽");
  for (const n of [1, 2, 3, 4]) {
    const o = doc.createElement("option");
    o.value = String(n);
    o.textContent = n + "px";
    width.append(o);
  }
  widthLabel.append(width);
  lock.type = edit.type = "button";
  lock.id = "drawing-lock";
  lock.setAttribute("aria-label", "锁定绘图");
  edit.innerHTML = iconSVG("text");
  edit.title = "编辑文字";
  edit.setAttribute("aria-label", "编辑标注文字");
  tools.insertBefore(widthLabel, $("delete-drawing"));
  tools.insertBefore(lock, $("delete-drawing"));
  tools.insertBefore(edit, $("delete-drawing"));
  tools.classList.add("compact-drawing-toolbar");
  const swatch = doc.createElement("i");
  swatch.className = "drawing-color-swatch";
  const colorSelect = $("drawing-color"), styleSelect = $("drawing-style");
  colorSelect.parentElement.title = "颜色";
  colorSelect.parentElement.append(swatch);
  styleSelect.parentElement.title = "线型";
  const lineIcon = doc.createElement("span");
  lineIcon.innerHTML = iconSVG("line");
  styleSelect.parentElement.append(lineIcon);
  const widthIcon = doc.createElement("span");
  widthIcon.innerHTML = iconSVG("width");
  widthLabel.append(widthIcon);
  widthLabel.className = "drawing-width-control";
  for (const [id, icon, title] of [["delete-drawing", "trash", "删除 (Delete)"], ["drawing-settings", "settings", "仓位测算设置"], ["drawing-alert", "alert", "在水平线设提醒"]]) {
    $(id).innerHTML = iconSVG(icon);
    $(id).title = title;
  }
  const paintSwatch = /* @__PURE__ */ __name(() => {
    const value = "var(--" + colorSelect.value + ")";
    if (swatch.style.backgroundColor !== value) swatch.style.backgroundColor = value;
  }, "paintSwatch");
  colorSelect.addEventListener("change", paintSwatch);
  function changeStyle(patch) {
    const index = getSelected(), row = book.rows[index];
    if (!row) return;
    const next = structuredClone(row);
    next[4] = { color: "accent", style: "solid", ...next[4], ...patch };
    book.edit(index, next);
    select(index);
    redraw();
  }
  __name(changeStyle, "changeStyle");
  width.onchange = () => changeStyle({ width: Number(width.value) });
  lock.onclick = () => changeStyle({ locked: !book.rows[getSelected()]?.[4]?.locked });
  function editText(point, index = -1, kind = "文字") {
    editor?.remove();
    const v = getView();
    if (!v) return;
    const input = doc.createElement("input");
    editor = input;
    input.className = "drawing-text-editor";
    input.setAttribute("aria-label", "标注文字");
    input.maxLength = 160;
    input.value = index >= 0 ? kind === "注释框" ? book.rows[index][4]?.text || "" : book.rows[index][3] : "";
    input.style.left = Math.max(4, Math.min(v.width - 170, v.x(point[0]))) + "px";
    input.style.top = Math.max(v.top, Math.min(v.bottom - 32, v.y(point[1]) - 20)) + "px";
    let closed = false;
    const finish = /* @__PURE__ */ __name((commit) => {
      if (closed) return;
      closed = true;
      const value = input.value.trim();
      input.remove();
      editor = null;
      if (commit && value) {
        const row = index >= 0 ? structuredClone(book.rows[index]) : [kind, point, point, value];
        if (kind === "注释框") row[4] = { color: "accent", style: "solid", ...row[4], text: value };
        else row[3] = value;
        book.edit(index >= 0 ? index : book.rows.length, row);
        select(index >= 0 ? index : book.rows.length - 1);
      }
      canvas.focus({ preventScroll: true });
      redraw();
    }, "finish");
    input.onkeydown = (e) => {
      e.stopPropagation();
      if (e.key === "Enter" || e.key === "Escape") {
        e.preventDefault();
        finish(e.key === "Enter");
      }
    };
    input.onblur = () => finish(true);
    parent.append(input);
    input.focus();
    input.select();
    redraw();
  }
  __name(editText, "editText");
  edit.onclick = () => {
    const i = getSelected(), row = book.rows[i];
    if (["文字", "气泡标注", "价格便签", "旗标", "注释框"].includes(row?.[0])) editText(row[1], i, row[0]);
  };
  function selected(row) {
    if (!row) return;
    const value = String(row[4]?.width || 1);
    widthLabel.title = "线宽 · " + value + "px";
    if (width.value !== value) width.value = value;
    const locked = !!row[4]?.locked;
    if (lock.getAttribute("aria-pressed") !== String(locked)) {
      lock.setAttribute("aria-pressed", String(locked));
      lock.innerHTML = iconSVG(locked ? "unlock" : "lock");
      lock.title = locked ? "解锁" : "锁定";
      lock.setAttribute("aria-label", locked ? "解锁绘图" : "锁定绘图");
    }
    edit.hidden = !["文字", "气泡标注", "价格便签", "旗标", "注释框"].includes(row[0]);
    paintSwatch();
  }
  __name(selected, "selected");
  function position(row, v) {
    if (!row || !v) return false;
    const boxes = drawingBounds(row, v).filter((r) => r.right > r.left && r.bottom > r.top);
    if (!boxes.length) {
      const changed2 = !tools.hidden;
      tools.hidden = true;
      return changed2;
    }
    const selection = { left: Math.min(...boxes.map((r) => r.left)), right: Math.max(...boxes.map((r) => r.right)), top: Math.min(...boxes.map((r) => r.top)), bottom: Math.max(...boxes.map((r) => r.bottom)) }, extra = row[0] === "文字" || row[0] === "水平线" || isPosition(row[0]) ? 28 : 0, width2 = 144 + extra, avoid = getProtected().filter((r) => ["legend", "recent-candle"].includes(r.kind));
    if (Number.isFinite(v.lastPriceY)) avoid.push({ left: 0, right: v.width, top: v.lastPriceY - 6, bottom: v.lastPriceY + 6 });
    const box = placeDrawingToolbar({ selection, bounds: { left: 0, right: v.width, top: v.top, bottom: v.bottom }, width: width2, protectedRects: avoid });
    let changed = tools.hidden !== !box;
    tools.hidden = !box;
    if (box) {
      for (const [k, value] of Object.entries({ left: box.left + "px", top: box.top + "px", width: box.right - box.left + "px", height: "28px", bottom: "auto", right: "auto" })) if (tools.style[k] !== value) {
        tools.style[k] = value;
        changed = true;
      }
    }
    return changed;
  }
  __name(position, "position");
  const expandedInput = mountExpandedInput({ canvas, picker, book, getView, select, redraw, editText, hint: $("drawhint") });
  const magnet = $("drawing-magnet");
  magnet.onclick = () => {
    saved.magnet = !getMagnet();
    setMagnet(saved.magnet);
    magnet.setAttribute("aria-pressed", String(saved.magnet));
    persist();
  };
  setMagnet(saved.magnet === true);
  magnet.setAttribute("aria-pressed", String(getMagnet()));
  for (const name of [...NEW_TOOLS, ...Object.keys(expandedTools)]) if (![...picker.querySelectorAll("option")].some((o) => o.value === name)) {
    const o = doc.createElement("option");
    o.textContent = o.value = name;
    picker.append(o);
  }
  picker.addEventListener("change", record);
  record();
  return { open, editText, selected, position, record, ...workspace, shiftExpanded, get preview() {
    return expandedInput.preview || workspace.preview;
  }, threePoint: /* @__PURE__ */ __name((kind) => THREE_POINT.has(kind), "threePoint"), destroy() {
    expandedInput.destroy();
    workspace.destroy();
    close();
    if (editor) editor.onblur = null;
    editor?.remove();
    doc.removeEventListener("pointerdown", outside, true);
    picker.removeEventListener("change", record);
    colorSelect.removeEventListener("change", paintSwatch);
    widthLabel.remove();
    lock.remove();
    edit.remove();
  } };
}
__name(mountDrawingTools, "mountDrawingTools");

export {
  mountDrawingSelection,
  TOOL_GROUPS,
  measurement,
  renderExtra,
  mountDrawingTools
};
