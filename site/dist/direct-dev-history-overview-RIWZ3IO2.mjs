/* Readable contributor build; production uses direct.mjs. */
import {
  __name
} from "./direct-dev-chunk-XDJNM3OZ.mjs";

// src/history-overview.mjs
function createHistoryPainter(canvas) {
  let cache = null;
  return /* @__PURE__ */ __name(function paint(bars, count) {
    const w = Math.round(canvas.clientWidth * devicePixelRatio), h = Math.round(canvas.clientHeight * devicePixelRatio);
    if (!w || !h) return;
    const color = getComputedStyle(canvas).color, lastClose = count ? bars[(count - 1) * 5 + 3] : NaN;
    const sameStore = cache?.bars === bars;
    if (sameStore && cache.count === count && Object.is(cache.lastClose, lastClose) && cache.w === w && cache.h === h && cache.color === color) return;
    let min = Infinity, max = -Infinity, from = 0;
    if (sameStore && count >= cache.count) {
      min = cache.min;
      max = cache.max;
      from = Math.max(0, cache.count - 1);
    }
    for (let i = from; i < count - 1; i++) {
      const close = bars[i * 5 + 3];
      min = Math.min(min, close);
      max = Math.max(max, close);
    }
    cache = { bars, count, lastClose, w, h, color, min, max };
    canvas.width = w;
    canvas.height = h;
    if (!count) return;
    min = Math.min(min, lastClose);
    max = Math.max(max, lastClose);
    const pen = canvas.getContext("2d"), columns = Math.min(count, Math.max(1, canvas.clientWidth));
    const y = /* @__PURE__ */ __name((v) => h * 0.84 - (v - min) / (max - min || 1) * h * 0.68, "y");
    pen.strokeStyle = color;
    pen.fillStyle = color;
    pen.lineWidth = devicePixelRatio;
    pen.beginPath();
    for (let col = 0; col < columns; col++) {
      const i = Math.floor(col * count / columns), x = i * w / Math.max(count - 1, 1), v = bars[i * 5 + 3];
      if (col) pen.lineTo(x, y(v));
      else pen.moveTo(x, y(v));
    }
    pen.lineTo(w, y(bars[(count - 1) * 5 + 3]));
    pen.stroke();
    pen.lineTo(w, h);
    pen.lineTo(0, h);
    pen.closePath();
    pen.globalAlpha = 0.13;
    pen.fill();
  }, "paint");
}
__name(createHistoryPainter, "createHistoryPainter");
export {
  createHistoryPainter
};
