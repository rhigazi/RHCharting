/* Readable contributor build; production uses direct.mjs. */
import {
  __name
} from "./direct-dev-chunk-XDJNM3OZ.mjs";

// src/perf-hooks.mjs
function createPerfRecorder(clock = () => performance.now()) {
  const samples = /* @__PURE__ */ new Map(), charts = /* @__PURE__ */ new Map();
  return {
    measure(name, fn) {
      const start = clock();
      try {
        return fn();
      } finally {
        let rows = samples.get(name);
        if (!rows) samples.set(name, rows = []);
        rows.push(clock() - start);
      }
    },
    reset() {
      samples.clear();
    },
    attach(canvas, controls) {
      charts.set(canvas, controls);
      return () => charts.delete(canvas);
    },
    get charts() {
      return [...charts.values()];
    },
    snapshot() {
      return Object.fromEntries([...samples].map(([name, rows]) => {
        const sorted = rows.slice().sort((a, b) => a - b), at = /* @__PURE__ */ __name((p) => sorted[Math.floor((sorted.length - 1) * p)], "at");
        return [name, { count: rows.length, medianMs: at(0.5), p95Ms: at(0.95), maxMs: sorted.at(-1), totalMs: rows.reduce((a, b) => a + b, 0) }];
      }));
    }
  };
}
__name(createPerfRecorder, "createPerfRecorder");
function perfMeasure(name, fn) {
  return globalThis.__lumenPerf ? globalThis.__lumenPerf.measure(name, fn) : fn();
}
__name(perfMeasure, "perfMeasure");
function enablePerf() {
  if (typeof window !== "undefined" && new URLSearchParams(location.search).get("perf") === "1") return window.__lumenPerf ??= createPerfRecorder();
  return null;
}
__name(enablePerf, "enablePerf");

export {
  perfMeasure,
  enablePerf
};
