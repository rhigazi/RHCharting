/* Readable contributor build; production uses direct.mjs. */
import {
  __name
} from "./direct-dev-chunk-XDJNM3OZ.mjs";

// src/numeric-font.mjs
var cache = /* @__PURE__ */ new Map();
var SANS_NUMERIC = "Arial, Helvetica, sans-serif";
function numericMetrics(ctx, sans, size = 11) {
  const key = size + "|" + sans;
  if (cache.has(key)) return cache.get(key);
  const before = ctx.font, preferred = size + "px " + sans;
  ctx.font = preferred;
  const widths = Array.from("0123456789", (c) => ctx.measureText?.(c).width ?? 0), equal = Math.max(...widths) - Math.min(...widths) < 0.05 && widths[0] > 0;
  const font = equal ? preferred : size + "px " + SANS_NUMERIC;
  ctx.font = font;
  const result = { font, digitWidth: ctx.measureText?.("0").width ?? size * 0.6, tabular: true };
  ctx.font = before;
  cache.set(key, result);
  return result;
}
__name(numericMetrics, "numericMetrics");
var numericFont = /* @__PURE__ */ __name((ctx, sans, size = 11) => numericMetrics(ctx, sans, size).font, "numericFont");

// src/protected-rects.mjs
function rectsOverlap(a, b, padding = 0) {
  return a.left < b.right + padding && a.right > b.left - padding && a.top < b.bottom + padding && a.bottom > b.top - padding;
}
__name(rectsOverlap, "rectsOverlap");
function createProtectedRectRegistry(onChange = () => {
}) {
  const entries = /* @__PURE__ */ new Map();
  function read() {
    return [...entries].flatMap(([key, value]) => {
      const rect = typeof value === "function" ? value() : value;
      if (!rect) return [];
      const { left, top, right, bottom } = rect;
      if (![left, top, right, bottom].every(Number.isFinite) || left > right || top > bottom) throw TypeError("Protected rectangles require finite ordered CSS-pixel bounds");
      return [{ ...rect, left, top, right, bottom, kind: rect.kind || "registered:" + String(key) }];
    });
  }
  __name(read, "read");
  return { register(key, rect) {
    const had = entries.has(key), old = entries.get(key);
    entries.set(key, rect);
    try {
      read();
    } catch (error) {
      if (had) entries.set(key, old);
      else entries.delete(key);
      throw error;
    }
    onChange();
    return () => {
      if (entries.get(key) === rect) {
        entries.delete(key);
        onChange();
      }
    };
  }, rects: read, clear() {
    entries.clear();
  } };
}
__name(createProtectedRectRegistry, "createProtectedRectRegistry");

export {
  numericFont,
  rectsOverlap,
  createProtectedRectRegistry
};
