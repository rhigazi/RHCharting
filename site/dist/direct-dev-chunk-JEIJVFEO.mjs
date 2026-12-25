/* Readable contributor build; production uses direct.mjs. */
import {
  perfMeasure
} from "./direct-dev-chunk-XUJYFIWQ.mjs";
import {
  candleColumns
} from "./direct-dev-chunk-3656T56W.mjs";
import {
  __name
} from "./direct-dev-chunk-XDJNM3OZ.mjs";

// src/pixel-grid.mjs
var pixelWidth = /* @__PURE__ */ __name((dpr = 1, width = 1) => Math.max(1, Math.round(width * dpr)) / dpr, "pixelWidth");
function snapPixel(value, dpr = 1, width = 1) {
  const n = Math.max(1, Math.round(width * dpr)), half = n % 2 / 2;
  return (Math.round(value * dpr - half) + half) / dpr;
}
__name(snapPixel, "snapPixel");
function boundaryWeight(time, interval = 6e4) {
  return time % 864e5 === 0 || interval < 864e5 && time % 36e5 === 0 ? 600 : 400;
}
__name(boundaryWeight, "boundaryWeight");

// src/axis-chips.mjs
function resolveAxisChips(items, { left, right, top, bottom, gap = 2 }) {
  if (items.length === 1) {
    const item = items[0], height = item.height || 18, y = Math.max(top, Math.min(bottom - height, item.y - height / 2));
    if (Number.isFinite(y)) return y + height <= bottom ? [{ ...item, index: 0, left, right, top: y, bottom: y + height }] : [];
  }
  const placed = [];
  const ordered = items.map((item, index) => ({ ...item, index }));
  ordered.sort((a, b) => (b.priority || 0) - (a.priority || 0));
  for (const item of ordered) {
    const height = item.height || 18, ideal = Math.max(top, Math.min(bottom - height, item.y - height / 2));
    let nearest, distance = Infinity;
    for (let k = 0; k < 3 + 2 * placed.length; k++) {
      const neighbour = k >= 3 ? placed[k - 3 >> 1] : null;
      const y = k === 0 ? ideal : k === 1 ? top : k === 2 ? bottom - height : k % 2 ? neighbour.bottom + gap : neighbour.top - gap - height;
      if (!(y >= top && y + height <= bottom)) continue;
      const delta = Math.abs(y - ideal);
      if (nearest !== void 0 && !(delta < distance)) continue;
      let free = true;
      for (const p of placed) if (y + height + gap > p.top && y < p.bottom + gap) {
        free = false;
        break;
      }
      if (free) {
        nearest = y;
        distance = delta;
        if (delta === 0) break;
      }
    }
    if (nearest !== void 0) placed.push({ ...item, left, right, top: nearest, bottom: nearest + height });
  }
  return placed;
}
__name(resolveAxisChips, "resolveAxisChips");
function barCountdown(open, interval, now = Date.now()) {
  if (!Number.isFinite(open) || !Number.isFinite(interval) || interval <= 0 || interval >= 864e5) return null;
  const seconds = Math.max(0, Math.ceil((open + interval - now) / 1e3));
  if (now < open || seconds === 0) return null;
  return String(Math.floor(seconds / 60)).padStart(2, "0") + ":" + String(seconds % 60).padStart(2, "0");
}
__name(barCountdown, "barCountdown");
function paintAxisChips(ctx, chips, { formatPrice, ink, font }) {
  if (!chips.length) return;
  ctx.save();
  if (ctx.font !== font) ctx.font = font;
  ctx.textAlign = "right";
  for (const chip of chips) {
    ctx.fillStyle = chip.color;
    ctx.beginPath();
    ctx.roundRect(chip.left, chip.top, chip.right - chip.left, chip.bottom - chip.top, 3);
    ctx.fill();
    ctx.fillStyle = chip.textColor || ink;
    ctx.fillText(chip.text ?? formatPrice(chip.value), chip.right - 4, chip.top + 13, chip.right - chip.left - 8);
    if (chip.countdown) ctx.fillText(chip.countdown, chip.right - 4, chip.top + 26, chip.right - chip.left - 8);
  }
  ctx.restore();
}
__name(paintAxisChips, "paintAxisChips");
var majorPriceTick = /* @__PURE__ */ __name((value, step) => step > 0 && Math.abs(value / (step * 5) - Math.round(value / (step * 5))) < 1e-7, "majorPriceTick");
function timeLabelX(x, width, textWidth) {
  const half = Math.min(Math.max(0, width - 6), textWidth) / 2 + 3;
  return Math.max(half, Math.min(width - half, x));
}
__name(timeLabelX, "timeLabelX");
function createAxisLayoutCache(layout = resolveAxisChips) {
  const fields = ["kind", "id", "priority", "y", "value", "text", "color", "textColor", "height", "countdown", "series"], edges = ["left", "right", "top", "bottom", "gap"];
  let previous, bounds, result;
  const cached = /* @__PURE__ */ __name((items, area) => {
    let same = !!previous && previous.length === items.length;
    if (same) {
      for (const k of edges) if (bounds[k] !== area[k]) {
        same = false;
        break;
      }
    }
    if (same) {
      for (let i = 0; i < items.length && same; i++) for (const k of fields) if (!Object.is(items[i][k], previous[i][k])) {
        same = false;
        break;
      }
    }
    if (!same) {
      previous = items.map((item) => ({ ...item }));
      bounds = { ...area };
      result = layout(items, area);
    }
    return result;
  }, "cached");
  return cached;
}
__name(createAxisLayoutCache, "createAxisLayoutCache");

// src/nice-ticks.mjs
function ticks(start, stop, count = 10) {
  if (![start, stop, count].every(Number.isFinite) || count <= 0) return [];
  if (start === stop) return [start];
  const reverse = stop < start;
  if (reverse) [start, stop] = [stop, start];
  const raw = (stop - start) / count, power = Math.floor(Math.log10(raw)), error = raw / 10 ** power;
  const factor = error >= Math.sqrt(50) ? 10 : error >= Math.sqrt(10) ? 5 : error >= Math.sqrt(2) ? 2 : 1;
  const step = factor * 10 ** power, scale = power < 0 ? 10 ** -power / factor : 0;
  let first = scale ? Math.ceil(start * scale) : Math.ceil(start / step), last = scale ? Math.floor(stop * scale) : Math.floor(stop / step);
  if (last < first && count >= 0.5 && count < 2) return ticks(reverse ? stop : start, reverse ? start : stop, count * 2);
  const n = Math.max(0, last - first + 1);
  if (n > 1e4) return [];
  const values = Array.from({ length: n }, (_, i) => {
    const v = scale ? (first + i) / scale : (first + i) * step;
    return Object.is(v, -0) ? 0 : v;
  });
  return reverse ? values.reverse() : values;
}
__name(ticks, "ticks");

// src/chart-series.mjs
var candleScratch = /* @__PURE__ */ new WeakMap();
function denseBodyCovered(wickTop, wickBottom, bodyTop, bodyHeight) {
  return bodyTop >= Math.ceil(Math.min(wickTop, wickBottom)) && bodyTop + bodyHeight <= Math.floor(Math.max(wickTop, wickBottom));
}
__name(denseBodyCovered, "denseBodyCovered");
function scratch(ctx, n) {
  let b = candleScratch.get(ctx);
  if (!b || b.data.length < 5 * n) {
    const capacity = 2 ** Math.ceil(Math.log2(Math.max(128, n)));
    b = { data: new Float64Array(capacity * 5), allocations: (b?.allocations || 0) + 1, used: n, skipped: 0 };
    candleScratch.set(ctx, b);
  }
  b.used = n;
  b.skipped = 0;
  return b;
}
__name(scratch, "scratch");
function drawCandles(ctx, bars, start, end, x, y, step, up, down, hollow, columns) {
  return perfMeasure("candles", () => renderCandles(ctx, bars, start, end, x, y, step, up, down, hollow, columns));
}
__name(drawCandles, "drawCandles");
function renderCandles(ctx, bars, start, end, x, y, step, up, down, hollow, columns) {
  const d = ctx.getTransform?.().a || 1, dense = step < 1 ? columns || candleColumns(bars, start, end, x) : null, n = dense ? dense.length : end - start;
  if (dense && d !== 1) {
    ctx.lineWidth = pixelWidth(d);
    for (const c of dense) {
      const px = snapPixel(c.pixel, d);
      ctx.strokeStyle = ctx.fillStyle = c.close >= c.open ? up : down;
      ctx.beginPath();
      ctx.moveTo(px, snapPixel(y(c.high), d));
      ctx.lineTo(px, snapPixel(y(c.low), d));
      ctx.stroke();
      ctx.fillRect(c.pixel, Math.min(y(c.open), y(c.close)), 1, Math.max(1, Math.abs(y(c.open) - y(c.close))));
    }
    return;
  }
  if (!dense && (step < 2 || d < 1 || ctx.shadowBlur > 0 || ctx.shadowOffsetX || ctx.shadowOffsetY || ctx.filter && ctx.filter !== "none")) {
    const width2 = Math.min(10, Math.max(1, step * 0.7));
    ctx.lineWidth = pixelWidth(d);
    for (let i = start; i < end; i++) {
      const j = i * 5, px = snapPixel(x(i), d), open = y(bars[j]), close = y(bars[j + 3]);
      ctx.fillStyle = ctx.strokeStyle = bars[j + 3] >= bars[j] ? up : down;
      ctx.beginPath();
      ctx.moveTo(px, snapPixel(y(bars[j + 1]), d));
      ctx.lineTo(px, snapPixel(y(bars[j + 2]), d));
      ctx.stroke();
      const height = Math.abs(close - open);
      if (height < 0.5) {
        ctx.beginPath();
        ctx.moveTo(px - width2 / 2, open);
        ctx.lineTo(px + width2 / 2, open);
        ctx.stroke();
      } else ctx.fillRect(px - width2 / 2, Math.min(open, close), width2, Math.max(1, height));
    }
    return;
  }
  const opaque = (ctx.globalAlpha ?? 1) === 1 && (!ctx.globalCompositeOperation || ctx.globalCompositeOperation === "source-over") && !(ctx.shadowBlur > 0) && !ctx.shadowOffsetX && !ctx.shadowOffsetY && (!ctx.filter || ctx.filter === "none");
  const b = scratch(ctx, n), p = b.data, half = Math.max(1, Math.round(d)) % 2 / 2;
  const snap = /* @__PURE__ */ __name((value) => (Math.round(value * d - half) + half) / d, "snap");
  let front = 0, back = n * 5;
  for (let k = 0; k < n; k++) {
    const c = dense?.[k], i = start + k, j = i * 5, open = c ? c.open : bars[j], close = c ? c.close : bars[j + 3];
    const z = close >= open ? front : back -= 5;
    if (close >= open) front += 5;
    p[z] = c ? c.pixel + 0.5 : snap(x(i));
    p[z + 1] = y(open);
    p[z + 2] = y(close);
    p[z + 3] = snap(y(c ? c.high : bars[j + 1]));
    p[z + 4] = snap(y(c ? c.low : bars[j + 2]));
  }
  const width = dense ? 1 : Math.min(10, Math.max(1, step * 0.7));
  ctx.lineWidth = pixelWidth(d);
  for (let side = 0; side < 2; side++) {
    const ink = side ? down : up, first = side ? (n - 1) * 5 : 0, limit = side ? back - 5 : front, stride = side ? -5 : 5;
    if (first === limit) {
      ctx.fillStyle = ink;
      continue;
    }
    const skipCovered = dense && opaque && /^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i.test(ink);
    ctx.strokeStyle = ink;
    ctx.beginPath();
    for (let z = first; z !== limit; z += stride) {
      ctx.moveTo(p[z], p[z + 3]);
      ctx.lineTo(p[z], p[z + 4]);
    }
    ctx.stroke();
    ctx.fillStyle = ink;
    let dojis = false;
    for (let z = first; z !== limit; z += stride) {
      const open = p[z + 1], close = p[z + 2], height = Math.abs(close - open);
      if (!dense && height < 0.5) {
        if (!dojis) {
          ctx.beginPath();
          dojis = true;
        }
        ctx.moveTo(p[z] - width / 2, open);
        ctx.lineTo(p[z] + width / 2, open);
      } else {
        const bodyTop = Math.min(open, close), bodyHeight = Math.max(1, height);
        if (skipCovered && denseBodyCovered(p[z + 3], p[z + 4], bodyTop, bodyHeight)) {
          b.skipped++;
          continue;
        }
        ctx.fillRect(p[z] - (dense ? 0.5 : width / 2), bodyTop, width, bodyHeight);
      }
    }
    if (dojis) ctx.stroke();
  }
}
__name(renderCandles, "renderCandles");
function createCandleRenderer() {
  return (ctx, bars, { start, end, x, y, step, denseColumns }, up, down) => drawCandles(ctx, bars, start, end, x, y, step, up, down, void 0, denseColumns);
}
__name(createCandleRenderer, "createCandleRenderer");
function priceAxisTicks(low, high, height) {
  return ticks(low, high, Math.max(2, Math.floor(height / 36)));
}
__name(priceAxisTicks, "priceAxisTicks");
function timeAxisTicks(first, last, width, timeIndex, x, intervalMs = 6e4) {
  const dated = intervalMs >= 864e5 || last - first >= 864e5;
  const label = /* @__PURE__ */ __name((time) => {
    const iso = new Date(time).toISOString();
    return dated ? iso.slice(5, 10) + (intervalMs < 864e5 ? " " + iso.slice(11, 16) : "") : iso.slice(11, 16);
  }, "label");
  const count = dated ? Math.min(6, Math.max(2, Math.floor(width / (intervalMs < 864e5 ? 105 : 72)))) : Math.min(8, Math.max(6, Math.floor(width / 90)));
  if (!Number.isFinite(first) || !Number.isFinite(last)) return [];
  if (first === last) return [{ label: label(first), px: x(timeIndex(first)) }];
  const left = 18, right = width - 18;
  const firstX = x(timeIndex(first)), lastX = x(timeIndex(last));
  const marks = [];
  for (let n = 0; n < count; n++) {
    const px = left + (right - left) * n / (count - 1);
    const time = Math.min(last + 3 * intervalMs, first + (px - firstX) / (lastX - firstX) * (last - first));
    marks.push({ label: label(time), px, time });
  }
  const unit = dated ? 864e5 : 36e5;
  if (marks.length > 2) for (let t = Math.ceil(first / unit) * unit; t <= last; t += unit * Math.max(1, Math.ceil((last - first) / unit / (marks.length - 2)))) {
    const px = x(timeIndex(t));
    if (px < left + 40 || px > right - 40) continue;
    let best = 1;
    for (let i = 2; i < marks.length - 1; i++) if (Math.abs(marks[i].px - px) < Math.abs(marks[best].px - px)) best = i;
    if (Math.abs(marks[best].px - px) < 80 && px - marks[best - 1].px > 40 && marks[best + 1].px - px > 40) marks[best] = { time: t, px, label: label(t) };
  }
  return marks;
}
__name(timeAxisTicks, "timeAxisTicks");
function stepSamples(series, start, end) {
  const points = [];
  for (let i = start - 1; i >= 0; i--) if (Number.isFinite(series[i])) {
    points.push({ index: i, value: series[i] });
    break;
  }
  for (let i = start; i < end; i++) if (Number.isFinite(series[i])) points.push({ index: i, value: series[i] });
  return points;
}
__name(stepSamples, "stepSamples");
function drawStepArea(ctx, series, { start, end, x, y, bottom, top, right, ink, negativeInk, zero = 0, opacity = 1, area = true, dot = true, lineWidth = 1.25 }) {
  const points = stepSamples(series, start, end);
  if (!points.length) return;
  const edge = right ?? x(end - 1), firstX = points[0].index < start ? 0 : x(points[0].index);
  const vertices = [[firstX, points[0].value]];
  for (let n = 1; n < points.length; n++) {
    const point = points[n];
    vertices.push([x(point.index), points[n - 1].value], [x(point.index), point.value]);
  }
  vertices.push([edge, points.at(-1).value]);
  ctx.save();
  ctx.lineWidth = lineWidth;
  ctx.globalAlpha = opacity;
  if (negativeInk) {
    for (let n = 1; n < vertices.length; n++) {
      const [ax, av] = vertices[n - 1], [bx, bv] = vertices[n];
      const segments = av < zero !== bv < zero ? [[ax, av, bx, zero], [bx, zero, bx, bv]] : [[ax, av, bx, bv]];
      for (const [a, v, b, w] of segments) {
        ctx.strokeStyle = (v + w) / 2 >= zero ? ink : negativeInk;
        ctx.beginPath();
        ctx.moveTo(a, y(v));
        ctx.lineTo(b, y(w));
        ctx.stroke();
      }
    }
  } else {
    ctx.strokeStyle = ink;
    ctx.beginPath();
    vertices.forEach(([px, value], i) => i ? ctx.lineTo(px, y(value)) : ctx.moveTo(px, y(value)));
    ctx.stroke();
  }
  if (area) {
    ctx.beginPath();
    ctx.moveTo(firstX, bottom);
    vertices.forEach(([px, value]) => ctx.lineTo(px, y(value)));
    ctx.lineTo(edge, bottom);
    ctx.closePath();
    const fill = ctx.createLinearGradient(0, top, 0, bottom);
    fill.addColorStop(0, ink + "14");
    fill.addColorStop(1, ink + "00");
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (dot) {
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.arc(Math.max(firstX, edge - 3), y(points.at(-1).value), 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
__name(drawStepArea, "drawStepArea");
function axisLabelVisible(box, tags, tolerance = 2) {
  return clearOfTags(box.left, box.right, box.top, box.bottom, tags, tolerance);
}
__name(axisLabelVisible, "axisLabelVisible");
function clearOfTags(left, right, top, bottom, tags, tolerance) {
  for (const tag of tags) if (left < tag.right + tolerance && right > tag.left - tolerance && top < tag.bottom + tolerance && bottom > tag.top - tolerance) return false;
  return true;
}
__name(clearOfTags, "clearOfTags");
function fundingScale(values) {
  const extent = Math.max(2e-3, ...values.map((value) => Math.abs(value) * 1.2));
  return { min: -extent, max: extent, ticks: [-extent, 0, extent] };
}
__name(fundingScale, "fundingScale");
function fundingReadout(rate, intervalHours = 1) {
  const hours = Number.isFinite(intervalHours) && intervalHours > 0 ? intervalHours : 1;
  return { hourly: rate.toFixed(5) + "%/" + (hours === 1 ? "h" : hours + "h"), annualized: (rate * 24 * 365 / hours).toFixed(2) + "%", positive: rate >= 0 };
}
__name(fundingReadout, "fundingReadout");
function drawFundingStep(ctx, series, { start, end, x, y, right, up, down, zeroInk = "rgba(94,106,118,.5)" }) {
  const points = stepSamples(series, start, end);
  ctx.save();
  ctx.strokeStyle = zeroInk;
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(0, snapPixel(y(0), ctx.getTransform?.().a || 1));
  ctx.lineTo(right, snapPixel(y(0), ctx.getTransform?.().a || 1));
  ctx.stroke();
  ctx.restore();
  if (!points.length) return "step";
  ctx.save();
  ctx.globalAlpha = 0.12;
  for (let n = 0; n < points.length; n++) {
    const point = points[n], left = point.index < start ? 0 : x(point.index), next = points[n + 1], edge = next ? x(next.index) : right;
    ctx.fillStyle = point.value >= 0 ? up : down;
    ctx.fillRect(left, Math.min(y(point.value), y(0)), Math.max(0, edge - left), Math.abs(y(point.value) - y(0)));
  }
  ctx.restore();
  ctx.save();
  ctx.setLineDash([]);
  drawStepArea(ctx, series, { start, end, x, y, right, ink: up, negativeInk: down, area: false, dot: false, lineWidth: 1.5 });
  ctx.restore();
  return "step";
}
__name(drawFundingStep, "drawFundingStep");
function zoomWindow({ count, end, span, target, fraction, margin = 0 }) {
  if (!count) return { span: 0, end: 0 };
  const next = Math.max(Math.min(10, count), Math.min(count, Math.round(target)));
  const anchor = Math.floor(end - span + fraction * (span + margin) + 1e-8);
  const column = Math.floor(fraction * (next + margin) + 1e-8);
  return { span: next, end: Math.max(next, Math.min(count, anchor - column + next)) };
}
__name(zoomWindow, "zoomWindow");
function fundingTick(value) {
  return value === 0 ? "0" : Number(value.toPrecision(3)).toString() + "%";
}
__name(fundingTick, "fundingTick");
function rangeWindow(times, minutes, interval = 6e4) {
  const count = times.length;
  if (!count) return null;
  const endTime = times[count - 1] + interval, cutoff = endTime - minutes * 6e4;
  if (cutoff < times[0]) return null;
  let left = 0, right = count;
  while (left < right) {
    const mid = Math.floor((left + right) / 2);
    if (times[mid] < cutoff) left = mid + 1;
    else right = mid;
  }
  const span = count - left;
  return span >= Math.min(10, count) && span <= count ? { span, end: count } : null;
}
__name(rangeWindow, "rangeWindow");
function panWindow({ count, end, span, deltaX, slotWidth }) {
  return Math.max(span, Math.min(count, Math.round(end - deltaX / slotWidth)));
}
__name(panWindow, "panWindow");
function drawAxisTicks(ctx, { priceTickLabels, paneTickLabels, marks, occupied, font, muted, w, width, h, interval, measureText }) {
  const visibleTicks = [], timeBox = occupied.find((tag) => tag.kind === "time");
  const paint = /* @__PURE__ */ __name((text, anchor, baseline, maxWidth, time, m) => {
    const scale = Math.min(1, maxWidth / (m.width || 1));
    const fallbackLeft = time ? m.width / 2 : m.width;
    const left = Number.isFinite(m.actualBoundingBoxLeft) ? m.actualBoundingBoxLeft : fallbackLeft;
    const right = Number.isFinite(m.actualBoundingBoxRight) ? m.actualBoundingBoxRight : m.width - fallbackLeft;
    const x1 = anchor - left * scale, x2 = anchor + right * scale;
    const top = baseline - (m.actualBoundingBoxAscent || 9), bottom = baseline + (m.actualBoundingBoxDescent || 3);
    if (time && timeBox && x2 > timeBox.left - 2 && x1 < timeBox.right + 2) return;
    if (clearOfTags(x1, x2, top, bottom, occupied, 2) && clearOfTags(x1, x2, top, bottom, visibleTicks, 2)) {
      visibleTicks.push({ left: x1, right: x2, top, bottom });
      ctx.fillText(text, anchor, baseline, maxWidth);
    }
  }, "paint");
  ctx.fillStyle = muted;
  ctx.textAlign = "right";
  for (const bold of [false, true]) {
    const face = (bold ? "600 " : "") + font;
    let selected = false;
    for (const labels of [priceTickLabels, paneTickLabels]) for (const tick of labels) if (!!tick.bold === bold) {
      if (!selected) {
        if (ctx.font !== face) ctx.font = face;
        selected = true;
      }
      paint(tick.text, w - 6, tick.baseline, w - width - 8, false, measureText(tick.text, face, "right"));
    }
  }
  ctx.textAlign = "center";
  for (const bold of [true, false]) {
    const face = (bold ? "600 " : "") + font;
    let selected = false;
    for (const mark of marks) if ((mark.time !== void 0 && boundaryWeight(Math.floor(mark.time / 6e4) * 6e4, interval) === 600) === bold) {
      if (!selected) {
        if (ctx.font !== face) ctx.font = face;
        selected = true;
      }
      const metrics = measureText(mark.label, face, "center");
      paint(mark.label, timeLabelX(mark.px, width, metrics.width), h - 7, width - 6, true, metrics);
    }
  }
  if (ctx.font !== font) ctx.font = font;
  ctx.textAlign = "start";
  return visibleTicks;
}
__name(drawAxisTicks, "drawAxisTicks");
function drawPriceSeries(ctx, bars, v) {
  const { start, end, x, y, step, up, down } = v;
  if (v.paint) {
    v.effects?.highlight(ctx, v);
    v.paint.candles(ctx, bars, v, up, down);
  } else if (v.line) {
    ctx.beginPath();
    ctx.strokeStyle = up;
    ctx.lineWidth = 1.7;
    for (let i = start; i < end; i++) i === start ? ctx.moveTo(x(i), y(bars[i * 5 + 3])) : ctx.lineTo(x(i), y(bars[i * 5 + 3]));
    ctx.stroke();
    ctx.lineWidth = 1;
  } else {
    v.effects?.highlight(ctx, v);
    if (v.renderer) v.renderer(ctx, bars, v, up, down, v.hollow);
    else drawCandles(ctx, bars, start, end, x, y, step, up, down, v.hollow, v.denseColumns);
  }
}
__name(drawPriceSeries, "drawPriceSeries");
function collectCandleProtection(bars, start, end, span, x, y, step, d, cap, recent, candles, offset = 0) {
  const bodyWidth = Math.min(cap, Math.max(1, step * 0.7));
  for (let j = Math.max(start, span <= 500 ? start : end - 3); j < end; j++) {
    const i = (j - offset) * 5, cx = snapPixel(x(j), d), a = y(bars[i]), b = y(bars[i + 3]);
    if (candles) {
      const hi = y(bars[i + 1]), lo = y(bars[i + 2]);
      candles.push({ left: cx - bodyWidth / 2 - 1, right: cx + bodyWidth / 2 + 1, top: Math.min(a, b) - 1, bottom: Math.max(a, b) + 1, kind: "candle-body" }, { left: cx - 0.5, right: cx + 0.5, top: Math.min(hi, lo), bottom: Math.max(hi, lo), kind: "candle-wick" });
    }
    if (recent && j >= end - 3) recent.push({ left: cx - bodyWidth / 2 - 1, right: cx + bodyWidth / 2 + 1, top: Math.min(a, b) - 1, bottom: Math.min(a, b) + Math.max(1, Math.abs(a - b)) + 1, kind: "recent-candle" });
  }
}
__name(collectCandleProtection, "collectCandleProtection");

export {
  pixelWidth,
  snapPixel,
  resolveAxisChips,
  barCountdown,
  paintAxisChips,
  majorPriceTick,
  createAxisLayoutCache,
  drawCandles,
  createCandleRenderer,
  priceAxisTicks,
  timeAxisTicks,
  stepSamples,
  drawStepArea,
  axisLabelVisible,
  fundingScale,
  fundingReadout,
  drawFundingStep,
  zoomWindow,
  fundingTick,
  rangeWindow,
  panWindow,
  drawAxisTicks,
  drawPriceSeries,
  collectCandleProtection
};
