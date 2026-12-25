/* Readable contributor build; production uses direct.mjs. */
import {
  createCoreStudyCache
} from "./direct-dev-chunk-MQWSE4YL.mjs";
import {
  __name
} from "./direct-dev-chunk-XDJNM3OZ.mjs";

// src/indicator-builtins.mjs
var period = /* @__PURE__ */ __name((value = 20) => ({ key: "period", label: "周期", type: "number", default: value, min: 1, max: 1e4, step: 1 }), "period");
var source = { key: "source", label: "价格源", type: "source", default: "close" };
var output = /* @__PURE__ */ __name((key, label, color = "study-1", style = "line") => ({ key, label, style, color }), "output");
function definition(id, name, pane, inputs, outputs, options = {}) {
  const order = id === "BOLL" ? [0, 2, 1] : outputs.map((_, i) => i);
  function calculate(ctx, from) {
    let state = ctx.state;
    if (from === void 0) {
      state.bars = new Float64Array(Math.max(16, ctx.length + 16) * 5);
      state.cache = createCoreStudyCache({ time: ctx.time, volumeBasis: /* @__PURE__ */ __name(() => ctx.volumeBasis, "volumeBasis"), parameters: ctx.params });
    }
    if (state.bars.length < ctx.length * 5) {
      const next = new Float64Array((ctx.length + 256) * 5);
      next.set(state.bars);
      state.bars = next;
    }
    for (let i = from ?? 0; i < ctx.length; i++) state.bars.set([ctx.open(i), ctx.high(i), ctx.low(i), ctx.close(i), ctx.volume(i)], i * 5);
    if (from === void 0) state.cache.reset(state.bars, ctx.length);
    else state.cache.update(state.bars, ctx.length, from);
    const series = state.cache.get(id);
    return Object.fromEntries(outputs.map((o, k) => [o.key, series[order[k]]]));
  }
  __name(calculate, "calculate");
  return { id, name, shortName: id, pane, inputs, outputs, ...options, compute: /* @__PURE__ */ __name((ctx) => calculate(ctx), "compute"), update: /* @__PURE__ */ __name((ctx, i) => calculate(ctx, i), "update") };
}
__name(definition, "definition");
function builtinIndicators() {
  return [
    definition("SMA", "简单移动平均 SMA", "overlay", [period(), source], [output("value", "SMA", "study-2")]),
    definition("EMA", "指数移动平均 EMA", "overlay", [period(), source], [output("value", "EMA")]),
    definition("VWAP", "成交量加权均价 VWAP · UTC", "overlay", [], [output("value", "VWAP", "study-3")]),
    definition("BOLL", "布林带 Bollinger Bands", "overlay", [period(), { key: "deviation", label: "标准差倍数", type: "number", default: 2, min: 0.1, max: 20, step: 0.1 }, source], [output("upper", "上轨", "study-4", "band"), output("lower", "下轨", "study-4"), output("middle", "中轨", "study-4")]),
    definition("RSI", "相对强弱 RSI", "separate", [period(14), source], [output("value", "RSI", "study-2")], { precision: 2, range: { min: 0, max: 100 }, levels: [{ value: 30, label: "30" }, { value: 70, label: "70" }] }),
    definition("MACD", "MACD", "separate", [{ ...period(12), key: "fast", label: "快线" }, { ...period(26), key: "slow", label: "慢线" }, { ...period(9), key: "signal", label: "信号" }, source], [output("macd", "DIF"), output("signal", "DEA", "study-2"), output("histogram", "柱", "study-3", "histogram")], { precision: 2 }),
    definition("VOL", "成交量 Volume + MA", "separate", [period()], [output("volume", "Vol", "study-3", "histogram"), output("average", "Volume MA", "study-2")]),
    definition("STOCH", "随机指标 Stochastic", "separate", [period(14)], [output("k", "K"), output("d", "D", "study-2")], { range: { min: 0, max: 100 }, levels: [{ value: 20, label: "20" }, { value: 80, label: "80" }] }),
    definition("ATR", "平均真实波幅 ATR", "separate", [period(14)], [output("value", "ATR", "study-3")]),
    definition("OBV", "能量潮 OBV", "separate", [], [output("value", "OBV", "study-4")])
  ];
}
__name(builtinIndicators, "builtinIndicators");

// src/indicator-registry.mjs
var fail = /* @__PURE__ */ __name((id, field, message) => {
  throw new TypeError(`Indicator ${id || "<unknown>"}: ${field} ${message}`);
}, "fail");
var sources = ["open", "high", "low", "close", "volume"];
var nonempty = /* @__PURE__ */ __name((value) => typeof value === "string" && value.trim().length > 0, "nonempty");
var colors = /* @__PURE__ */ __name((value) => nonempty(value) && (/^[a-z][\w-]*$/i.test(value) || /^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i.test(value) || /^(?:rgb|hsl)a?\([\d\s.,%+-]+\)$/i.test(value)), "colors");
function validateValue(id, input, value) {
  const field = "inputs." + input.key;
  if (input.type === "number") {
    if (!Number.isFinite(value)) fail(id, field, "must be a finite number");
    if (input.min !== void 0 && value < input.min || input.max !== void 0 && value > input.max) fail(id, field, "is outside min/max");
    if (input.step !== void 0) {
      const steps = (value - (input.min ?? 0)) / input.step;
      if (Math.abs(steps - Math.round(steps)) > 1e-7) fail(id, field, "must match step");
    }
  } else if (input.type === "source" && !sources.includes(value)) fail(id, field, "must be open/high/low/close/volume");
  else if (input.type === "color" && !colors(value)) fail(id, field, "must be a color or token name");
  else if (input.type === "boolean" && typeof value !== "boolean") fail(id, field, "must be boolean");
  if (input.type === "string" && (typeof value !== "string" || value.length > 256)) fail(id, field, "must be text up to256 characters");
  return value;
}
__name(validateValue, "validateValue");
function checkedDefinition(def) {
  const id = def?.id;
  if (!nonempty(id) || !/^[a-z][\w.-]*$/i.test(id)) fail(id, "id", "must start with a letter and contain letters, digits, _, . or -");
  if (!nonempty(def.name)) fail(id, "name", "is required");
  if (def.shortName !== void 0 && !nonempty(def.shortName)) fail(id, "shortName", "must be text");
  if (def.aliases !== void 0 && (!Array.isArray(def.aliases) || def.aliases.some((v) => !nonempty(v)))) fail(id, "aliases", "must be text[]");
  if (def.category !== void 0 && !nonempty(def.category)) fail(id, "category", "must be text");
  if (!["overlay", "separate"].includes(def.pane)) fail(id, "pane", "must be overlay or separate");
  if (typeof def.compute !== "function") fail(id, "compute", "must be a function");
  if (def.update !== void 0 && typeof def.update !== "function") fail(id, "update", "must be a function");
  if (!Array.isArray(def.inputs)) fail(id, "inputs", "must be an array");
  const seen = /* @__PURE__ */ new Set();
  for (const input of def.inputs) {
    if (!input || !nonempty(input.key) || seen.has(input.key) || ["__proto__", "constructor", "prototype"].includes(input.key)) fail(id, "inputs.key", "must be unique and safe");
    seen.add(input.key);
    if (!nonempty(input.label) || !["number", "source", "color", "boolean", "string"].includes(input.type)) fail(id, "inputs." + input.key, "requires label and a supported type");
    for (const key of ["min", "max", "step"]) if (input[key] !== void 0 && (!Number.isFinite(input[key]) || key === "step" && input[key] <= 0)) fail(id, "inputs." + input.key + "." + key, "must be finite (step > 0)");
    if (input.min !== void 0 && input.max !== void 0 && input.min > input.max) fail(id, "inputs." + input.key, "min must be <= max");
    validateValue(id, input, input.default);
  }
  if (!Array.isArray(def.outputs) || !def.outputs.length) fail(id, "outputs", "must be a nonempty array");
  seen.clear();
  for (const [i, o] of def.outputs.entries()) {
    if (!o || !nonempty(o.key) || seen.has(o.key) || ["__proto__", "constructor", "prototype"].includes(o.key)) fail(id, "outputs.key", "must be unique and safe");
    seen.add(o.key);
    if (!nonempty(o.label) || !["line", "histogram", "area", "band"].includes(o.style) || !colors(o.color)) fail(id, "outputs." + o.key, "requires label, style and color");
    if (o.style === "band" && i === def.outputs.length - 1) fail(id, "outputs." + o.key, "band needs a following output for its lower edge");
  }
  if (def.precision !== void 0 && (!Number.isInteger(def.precision) || def.precision < 0 || def.precision > 12)) fail(id, "precision", "must be an integer from 0 to 12");
  if (def.range !== void 0 && def.range !== "auto" && (!Number.isFinite(def.range?.min) || !Number.isFinite(def.range?.max) || def.range.min >= def.range.max)) fail(id, "range", "requires finite min < max");
  if (def.levels !== void 0 && (!Array.isArray(def.levels) || def.levels.some((l) => !Number.isFinite(l?.value) || !nonempty(l.label)))) fail(id, "levels", "requires finite values and labels");
  return Object.freeze({ ...def, aliases: def.aliases && Object.freeze([...def.aliases]), inputs: Object.freeze(def.inputs.map((i) => Object.freeze({ ...i }))), outputs: Object.freeze(def.outputs.map((o) => Object.freeze({ ...o }))), range: typeof def.range === "object" ? Object.freeze({ ...def.range }) : def.range, levels: def.levels && Object.freeze(def.levels.map((l) => Object.freeze({ ...l }))) });
}
__name(checkedDefinition, "checkedDefinition");
var registryKey = /* @__PURE__ */ Symbol.for("lumen.indicator-registry.v1");
var registry = globalThis[registryKey] ??= { defs: /* @__PURE__ */ new Map(), listeners: /* @__PURE__ */ new Set() };
function registerIndicator(def) {
  const checked = checkedDefinition(def);
  if (registry.defs.has(checked.id)) fail(checked.id, "id", "is already registered");
  registry.defs.set(checked.id, checked);
  notify();
  return checked.id;
}
__name(registerIndicator, "registerIndicator");
function unregisterIndicator(id) {
  const removed = registry.defs.delete(id);
  if (removed) notify();
  return removed;
}
__name(unregisterIndicator, "unregisterIndicator");
function listIndicators() {
  return [...registry.defs.values()];
}
__name(listIndicators, "listIndicators");
function loadBuiltinIndicators() {
  if (registry.extendedLoaded) return Promise.resolve(listIndicators());
  return registry.extendedPending ??= import("./direct-dev-indicator-extended-MUFF2Y33.mjs").then(async (module) => {
    for (const def of await module.allBuiltinIndicators()) if (!registry.defs.has(def.id)) {
      const checked = checkedDefinition(def);
      registry.defs.set(def.id, checked);
      markBuiltinIndicator(def.id);
    }
    registry.extendedLoaded = true;
    notify();
    return listIndicators();
  }).finally(() => {
    registry.extendedPending = null;
  });
}
__name(loadBuiltinIndicators, "loadBuiltinIndicators");
var hasIndicator = /* @__PURE__ */ __name((id) => registry.defs.has(id), "hasIndicator");
function indicatorDefinition(id) {
  const def = registry.defs.get(id);
  if (!def) fail(id, "id", "is not registered");
  return def;
}
__name(indicatorDefinition, "indicatorDefinition");
function markBuiltinIndicator(id) {
  const def = registry.defs.get(id);
  if (def) {
    registry.builtinDefinitions ??= /* @__PURE__ */ new Map();
    registry.builtinDefinitions.set(id, def);
  }
}
__name(markBuiltinIndicator, "markBuiltinIndicator");
function isBuiltinIndicator(id) {
  return registry.builtinDefinitions?.get(id) === registry.defs.get(id);
}
__name(isBuiltinIndicator, "isBuiltinIndicator");
function subscribeIndicators(fn) {
  registry.listeners.add(fn);
  return () => registry.listeners.delete(fn);
}
__name(subscribeIndicators, "subscribeIndicators");
function notify() {
  for (const fn of registry.listeners) fn();
}
__name(notify, "notify");
function indicatorParams(def, input = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) fail(def.id, "params", "must be an object");
  for (const key of Object.keys(input)) if (!def.inputs.some((i) => i.key === key)) fail(def.id, "params." + key, "is not declared");
  return Object.fromEntries(def.inputs.map((i) => [i.key, validateValue(def.id, i, Object.hasOwn(input, i.key) ? input[i.key] : i.default)]));
}
__name(indicatorParams, "indicatorParams");
if (!registry.builtinsInstalled) {
  registry.builtinDefinitions = /* @__PURE__ */ new Map();
  for (const def of builtinIndicators()) if (!registry.defs.has(def.id)) {
    const checked = checkedDefinition(def);
    registry.defs.set(def.id, checked);
    registry.builtinDefinitions.set(def.id, checked);
  }
  registry.builtinsInstalled = true;
}
function createIndicatorRunner(id, params = {}) {
  const def = indicatorDefinition(id), values = Object.freeze(indicatorParams(def, params));
  let outputs, state = {}, dirty = 0, previousLength = 0, input, needsFull = true;
  function context(index, length = input.length) {
    const { bars, time, volumeBasis = "base" } = input;
    const ctx = { length, index, intervalMs: input.intervalMs, params: values, state, outputs: outputs || {}, volumeBasis, time };
    for (const [name, offset] of sources.map((s, i) => [s, i])) ctx[name] = (i) => bars[i * 5 + offset];
    return ctx;
  }
  __name(context, "context");
  function checked(result, ctx, incremental) {
    if (result === void 0 && incremental) result = ctx.outputs;
    if (!result || typeof result !== "object") fail(id, incremental ? "update" : "compute", "must return an output record");
    const next = {};
    for (const o of def.outputs) {
      let line = result[o.key];
      if (incremental && typeof line === "number") {
        line = Array.from(outputs[o.key]);
        line[ctx.index] = result[o.key];
      }
      if (!line || typeof line.length !== "number" || line.length !== ctx.length) fail(id, "outputs." + o.key, "must have length " + ctx.length);
      for (let i = incremental ? ctx.index : 0; i < ctx.length; i++) if (typeof line[i] !== "number" || !Number.isFinite(line[i]) && !Number.isNaN(line[i])) fail(id, "outputs." + o.key + "[" + i + "]", "must be finite or NaN");
      next[o.key] = line;
    }
    return next;
  }
  __name(checked, "checked");
  return {
    definition: def,
    params: values,
    setData(next, from = 0) {
      input = next;
      dirty = Math.min(dirty, from);
      if (from === 0) needsFull = true;
    },
    get() {
      if (!input) return void 0;
      if (!needsFull && dirty >= input.length && previousLength === input.length && outputs) return outputs;
      try {
        const incremental = !!(!needsFull && outputs && def.update && dirty >= previousLength - 1 && input.length >= previousLength);
        if (!incremental) {
          state = {};
          outputs = checked(def.compute(context(input.length - 1)), context(input.length - 1), false);
        } else for (let i = dirty; i < input.length; i++) {
          const ctx = context(i, i + 1);
          outputs = checked(def.update(ctx, i), ctx, true);
        }
        previousLength = input.length;
        dirty = input.length;
        needsFull = false;
        return outputs;
      } catch (error) {
        if (error?.message?.startsWith("Indicator " + id + ":")) throw error;
        fail(id, "compute/update", error?.message || String(error));
      }
    }
  };
}
__name(createIndicatorRunner, "createIndicatorRunner");
function safeStorage() {
  try {
    return globalThis.localStorage;
  } catch {
    return void 0;
  }
}
__name(safeStorage, "safeStorage");
function createIndicatorCollection({ scope = "chart", storage = safeStorage(), onChange = /* @__PURE__ */ __name(() => {
}, "onChange") } = {}) {
  let key = "lumen.indicators.v1:" + scope;
  let rows = [], sequence = 0, input;
  const runners = /* @__PURE__ */ new Map(), unresolved = /* @__PURE__ */ new Set();
  let pendingLoad, loadError, disposed = false;
  function restore() {
    rows = [];
    unresolved.clear();
    try {
      const saved = JSON.parse(storage?.getItem(key) || "null");
      if (saved?.version === 1 && Array.isArray(saved.rows)) {
        const keys = /* @__PURE__ */ new Set();
        rows = saved.rows.filter((r) => typeof r?.key === "string" && !keys.has(r.key) && keys.add(r.key) && typeof r.id === "string" && r.params && typeof r.params === "object" && !Array.isArray(r.params));
      }
    } catch {
    }
    if (!registry.extendedLoaded) {
      for (const r of rows) if (!registry.defs.has(r.id)) unresolved.add(r.id);
    }
  }
  __name(restore, "restore");
  restore();
  const persist = /* @__PURE__ */ __name(() => {
    try {
      storage?.setItem(key, JSON.stringify({ version: 1, rows: rows.filter((r) => !r.transient) }));
    } catch {
    }
  }, "persist");
  function changed() {
    persist();
    onChange();
  }
  __name(changed, "changed");
  function ensureRows() {
    if (pendingLoad || registry.extendedLoaded || !rows.some((r) => !registry.defs.has(r.id))) return;
    loadError = void 0;
    pendingLoad = loadBuiltinIndicators().then(() => {
      if (!disposed) onChange();
    }, (error) => {
      loadError = error;
      if (!disposed) onChange();
    }).finally(() => {
      pendingLoad = null;
    });
  }
  __name(ensureRows, "ensureRows");
  function paramsFor(id, params) {
    if (!registry.defs.has(id) && !registry.extendedLoaded) {
      if (!nonempty(id) || !/^[a-z][\w.-]*$/i.test(id)) fail(id, "id", "must be a valid identifier");
      unresolved.add(id);
      if (!params || typeof params !== "object" || Array.isArray(params)) fail(id, "params", "must be an object");
      return { ...params };
    }
    return indicatorParams(indicatorDefinition(id), params);
  }
  __name(paramsFor, "paramsFor");
  function activeRows() {
    const active = [];
    for (const r of rows) try {
      active.push({ ...r, params: indicatorParams(indicatorDefinition(r.id), r.params) });
    } catch {
    }
    return active;
  }
  __name(activeRows, "activeRows");
  const unsubscribe = subscribeIndicators(() => {
    runners.clear();
    onChange();
  });
  const api = {
    get scope() {
      return key;
    },
    open(scope2) {
      const next = "lumen.indicators.v1:" + scope2;
      if (next === key) return;
      key = next;
      runners.clear();
      restore();
      ensureRows();
      onChange();
    },
    add(id, params = {}, options = {}) {
      const normalized = paramsFor(id, params);
      let itemKey;
      do {
        itemKey = "indicator-" + ++sequence;
      } while (rows.some((r) => r.key === itemKey));
      rows.push({ key: itemKey, id, params: normalized, ...options.persist === false ? { transient: true } : {} });
      ensureRows();
      changed();
      return itemKey;
    },
    remove(itemKey) {
      const index = rows.findIndex((r) => r.key === itemKey);
      if (index < 0) return false;
      rows.splice(index, 1);
      runners.delete(itemKey);
      changed();
      return true;
    },
    list: activeRows,
    async ready() {
      if (registry.extendedLoaded) loadError = void 0;
      ensureRows();
      await pendingLoad;
      if (loadError) throw loadError;
      for (const r of rows) if (unresolved.has(r.id)) indicatorParams(indicatorDefinition(r.id), r.params);
      unresolved.clear();
      return api.list();
    },
    update(itemKey, params) {
      const row = rows.find((r) => r.key === itemKey);
      if (!row) fail(itemKey, "key", "is not an active instance");
      if (!params || typeof params !== "object" || Array.isArray(params)) fail(row.id, "params", "must be an object");
      row.params = paramsFor(row.id, { ...row.params, ...params });
      ensureRows();
      runners.delete(itemKey);
      changed();
    },
    setData(next, from = 0) {
      input = next;
      for (const runner of runners.values()) runner.setData(next, from);
    },
    definition(itemKey) {
      const row = rows.find((r) => r.key === itemKey);
      return row && indicatorDefinition(row.id);
    },
    invalidate(itemKey) {
      runners.delete(itemKey);
      onChange();
    },
    get(itemKey) {
      let runner = runners.get(itemKey);
      if (!runner) {
        const row = activeRows().find((r) => r.key === itemKey);
        if (!row) return;
        runner = createIndicatorRunner(row.id, row.params);
        if (input) runner.setData(input);
        runners.set(itemKey, runner);
      }
      return runner.get();
    },
    destroy() {
      disposed = true;
      unsubscribe();
      runners.clear();
    }
  };
  ensureRows();
  return api;
}
__name(createIndicatorCollection, "createIndicatorCollection");

export {
  registerIndicator,
  unregisterIndicator,
  listIndicators,
  loadBuiltinIndicators,
  hasIndicator,
  indicatorDefinition,
  markBuiltinIndicator,
  isBuiltinIndicator,
  subscribeIndicators,
  indicatorParams,
  createIndicatorRunner,
  createIndicatorCollection
};
