/* Readable contributor build; production uses direct.mjs. */
import {
  __name
} from "./direct-dev-chunk-XDJNM3OZ.mjs";

// lib/market-metrics.mjs
var MARKET_METRIC_KEYS = Object.freeze([
  "OI",
  "FUNDING",
  "TAKER_BUY",
  "TAKER_SELL",
  "LIQ_LONG",
  "LIQ_SHORT",
  "LIQUIDITY",
  "LONG_SHORT"
]);
var isRecord = /* @__PURE__ */ __name((value) => Object.prototype.toString.call(value) === "[object Object]", "isRecord");
function validateMetrics(input) {
  if (!isRecord(input)) throw new TypeError("Market metrics must be an object");
  const metrics = {};
  for (const [key, series] of Object.entries(input)) {
    if (!MARKET_METRIC_KEYS.includes(key)) throw new RangeError(`Unknown market metric: ${key}`);
    if (!isRecord(series)) throw new TypeError(`${key} must be a metric series`);
    const unit = typeof series.unit === "string" ? series.unit.trim() : "";
    if (!unit || key === "FUNDING" && unit !== "%") {
      throw new RangeError(`${key} requires ${key === "FUNDING" ? "the % unit" : "a unit"}`);
    }
    if (!Array.isArray(series.points)) throw new TypeError(`${key} points must be an array`);
    const times = /* @__PURE__ */ new Set();
    const points = [];
    for (const [index, point] of series.points.entries()) {
      if (!isRecord(point)) throw new TypeError(`${key} point ${index} must be an object`);
      const { time, value } = point;
      if (!Number.isSafeInteger(time) || Math.abs(time) > 864e13) {
        throw new RangeError(`${key} point ${index} requires a Unix millisecond timestamp`);
      }
      if (!Number.isFinite(value) || key !== "FUNDING" && value < 0) {
        throw new RangeError(`${key} point ${index} requires a finite ${key === "FUNDING" ? "percentage" : "non-negative value"}`);
      }
      if (times.has(time)) throw new RangeError(`${key} has duplicate timestamp ${time}`);
      times.add(time);
      points.push({ time, value });
    }
    metrics[key] = { unit, points };
  }
  return metrics;
}
__name(validateMetrics, "validateMetrics");

export {
  validateMetrics
};
