/* Readable contributor build; production uses direct.mjs. */
import {
  validateCandleValues
} from "./direct-dev-chunk-ALBW6P3L.mjs";
import {
  __name
} from "./direct-dev-chunk-XDJNM3OZ.mjs";

// src/price-format.mjs
var formats = [];
function grouped(integer) {
  return integer.length < 4 ? integer : integer.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}
__name(grouped, "grouped");
function priceFormatter(precision) {
  if (formats[precision] && Number.isInteger(precision)) return formats[precision];
  let intl;
  const native = /* @__PURE__ */ __name(() => intl ??= new Intl.NumberFormat("en-US", { minimumFractionDigits: precision, maximumFractionDigits: precision }), "native");
  if (!Number.isInteger(precision) || precision < 0 || precision > 8) return native();
  return formats[precision] = { resolvedOptions: /* @__PURE__ */ __name(() => native().resolvedOptions(), "resolvedOptions"), format(value) {
    if (typeof value !== "number") return native().format(value);
    const abs = Math.abs(value);
    if (!(abs < 1e21)) return native().format(value);
    const sign = value < 0 || Object.is(value, -0) ? "-" : "";
    if (precision === 2 && abs < 1e9) {
      const cents = Math.round(abs * 100);
      if (cents / 100 === abs) return sign + grouped(String(Math.floor(cents / 100))) + "." + String(cents % 100).padStart(2, "0");
    }
    const decimal = String(abs), e = decimal.indexOf("e");
    const mantissa = e < 0 ? decimal : decimal.slice(0, e), dot = mantissa.indexOf(".");
    const integer = dot < 0 ? mantissa : mantissa.slice(0, dot), fraction = dot < 0 ? "" : mantissa.slice(dot + 1);
    if (e < 0 && fraction.length <= precision) return sign + grouped(integer) + (precision ? "." + fraction.padEnd(precision, "0") : "");
    const digits = integer + fraction;
    const end = (dot < 0 ? mantissa.length : dot) + (e < 0 ? 0 : Number(decimal.slice(e + 1))) + precision;
    let units = digits.slice(0, Math.max(0, end)).padEnd(end, "0");
    if (digits[end] >= "5") units = String(units.length < 16 ? Number(units) + 1 : BigInt(units) + 1n);
    units = units.padStart(precision + 1, "0");
    const point2 = units.length - precision;
    return sign + grouped(units.slice(0, point2)) + (precision ? "." + units.slice(point2) : "");
  } };
}
__name(priceFormatter, "priceFormatter");
var createDecimalPriceFormatter = /* @__PURE__ */ __name(() => priceFormatter(2).format, "createDecimalPriceFormatter");

// src/indicator-layout.mjs
function indicatorPaneLayout(height, names, { compact = false, embedded = false, mobile = false, isPublic = /* @__PURE__ */ __name(() => false, "isPublic") } = {}) {
  const count = names.length;
  const modern = !compact && !names.some((name) => name === "OI" || name === "FUNDING") && names.some(isPublic);
  const pair = compact && embedded && count === 2;
  const minPrice = Math.min(height - 26, Math.max(modern ? 280 : 0, Math.ceil(height * (pair ? 0.5 : modern && count > 2 ? 0.44 : 0.56))));
  const available = Math.max(0, height - 26 - minPrice);
  const minimum = pair ? Math.max(46, Math.min(90, Math.floor(available / 2))) : compact ? 90 : 83;
  const base = count > 2 ? Math.max(compact ? 46 : 43, Math.min(54, Math.floor(available / Math.min(count, 6)))) : count ? Math.max(minimum, Math.floor((height - 26) * (count === 1 ? 0.19 : 0.34) / count)) : 0;
  const sizes = names.map((name) => name === "WALLET_FLOW" ? compact ? 104 : 116 : name === "FUNDING" ? 64 : embedded && name === "OI" ? mobile ? 64 : 90 : modern && isPublic(name) ? Math.max(96, base) : base);
  const total = sizes.reduce((a, b) => a + b, 0);
  return { sizes, total, extra: Math.max(0, 26 + minPrice + total - height) };
}
__name(indicatorPaneLayout, "indicatorPaneLayout");

// src/backtest-loader.mjs
function deferredBacktest(load) {
  let pending, api, sequence = 0, cleared = 0, closed = false;
  const aborted = /* @__PURE__ */ __name(() => Object.assign(Error("Backtest cancelled"), { name: "AbortError" }), "aborted");
  const get = /* @__PURE__ */ __name(() => pending ??= Promise.resolve().then(load).then((value) => {
    if (closed) {
      value.destroy();
      throw aborted();
    }
    return api = value;
  }).catch((error) => {
    pending = void 0;
    throw closed ? aborted() : error;
  }), "get");
  const call = /* @__PURE__ */ __name((name, args, work = false) => {
    const token = work ? ++sequence : sequence, epoch = cleared;
    if (closed) return Promise.reject(aborted());
    return get().then((value) => {
      if (closed || work && token !== sequence || name === "show" && epoch !== cleared) throw aborted();
      return value[name](...args);
    });
  }, "call");
  const backtest = Object.assign((options) => call("run", [options], true), Object.fromEntries(["show", "register", "strategies", "present"].map((name) => [name, (...args) => call(name, args)])), { sweep: /* @__PURE__ */ __name((options) => call("sweep", [options], true), "sweep"), cancel() {
    sequence++;
    api?.cancel();
  }, clear() {
    sequence++;
    cleared++;
    api?.clear();
  } });
  return { backtest, destroy() {
    closed = true;
    sequence++;
    api?.destroy();
  } };
}
__name(deferredBacktest, "deferredBacktest");

// src/first-chart-state.mjs
function stateCommand(command, read, closed = false) {
  if (command?.cmd !== "getState") return;
  if (!command || ![Object.prototype, null].includes(Object.getPrototypeOf(command)) || Object.keys(command).some((k) => k !== "cmd")) return { ok: false, error: { code: "VALIDATION", message: "getState accepts only cmd", path: "$" } };
  if (closed) return { ok: false, error: { code: "DESTROYED", message: "Chart is destroyed", path: "" } };
  const data = read();
  return { ok: true, data: JSON.parse(JSON.stringify({ ...data, alerts: (data.alerts || []).map((row) => {
    const copy = structuredClone(row);
    if (copy.options?.webhook) delete copy.options.webhook;
    return copy;
  }) })) };
}
__name(stateCommand, "stateCommand");

// src/candle-buffer.mjs
function packCandles(rows) {
  const count = rows.length;
  const times = new Float64Array(count + 16), values = new Float64Array(times.length * 5);
  for (let i = 0; i < count; i++) {
    const { time, open, high, low, close, volume } = rows[i];
    validateCandleValues(time, open, high, low, close, volume);
    if (i && time <= times[i - 1]) throw RangeError("Expected ordered unique timestamps");
    const j = i * 5;
    times[i] = time;
    values[j] = open;
    values[j + 1] = high;
    values[j + 2] = low;
    values[j + 3] = close;
    values[j + 4] = volume;
  }
  return { count, times, values };
}
__name(packCandles, "packCandles");

// src/plugins.mjs
var supported = /* @__PURE__ */ new Set(["crosshair", "bar", "trade", "range"]);
function createPluginHost({ addOverlay, addToolbarButton, on, onError = /* @__PURE__ */ __name(() => {
}, "onError") }) {
  const active2 = /* @__PURE__ */ new Map();
  let destroyed = false;
  const use = /* @__PURE__ */ __name((plugin) => {
    if (destroyed) throw Error("Plugin host is destroyed");
    if (!plugin || typeof plugin.id !== "string" || !plugin.id.trim() || typeof plugin.setup !== "function") throw TypeError("Plugin requires id and setup(api)");
    if (active2.has(plugin.id)) throw TypeError("Plugin " + plugin.id + " is already installed");
    let live = true;
    const cleanups = /* @__PURE__ */ new Set();
    function own(release) {
      if (typeof release !== "function") throw TypeError("Plugin resource must return a cleanup");
      if (!live) {
        release();
        throw Error("Plugin " + plugin.id + " is disposed");
      }
      let held = true;
      const dispose2 = /* @__PURE__ */ __name(() => {
        if (!held) return;
        held = false;
        cleanups.delete(dispose2);
        release();
      }, "dispose");
      cleanups.add(dispose2);
      return dispose2;
    }
    __name(own, "own");
    function dispose() {
      if (!live) return;
      live = false;
      active2.delete(plugin.id);
      for (const release of [...cleanups].reverse()) try {
        release();
      } catch (error) {
        onError(error, plugin.id);
      }
      cleanups.clear();
    }
    __name(dispose, "dispose");
    const handle = { id: plugin.id, dispose };
    active2.set(plugin.id, handle);
    const api = { addOverlay: /* @__PURE__ */ __name((spec) => own(addOverlay(spec, plugin.id)), "addOverlay"), addMarkers: /* @__PURE__ */ __name((markers) => own(addOverlay({ markers }, plugin.id)), "addMarkers"), on(event, cb) {
      if (!supported.has(event) || typeof cb !== "function") throw TypeError("Plugin " + plugin.id + " invalid event " + event);
      return own(on(event, cb));
    }, addToolbarButton: /* @__PURE__ */ __name((spec) => own(addToolbarButton(spec, plugin.id)), "addToolbarButton"), dispose };
    try {
      const cleanup = plugin.setup(api);
      if (cleanup && typeof cleanup.then === "function") {
        Promise.resolve(cleanup).catch(() => {
        });
        throw TypeError("Plugin " + plugin.id + " setup must be synchronous");
      }
      if (typeof cleanup === "function") own(cleanup);
      else if (cleanup && typeof cleanup.dispose === "function") own(() => cleanup.dispose());
    } catch (error) {
      dispose();
      throw error;
    }
    return handle;
  }, "use");
  return { use, remove(id) {
    const plugin = active2.get(id);
    if (!plugin) return false;
    plugin.dispose();
    return true;
  }, list: /* @__PURE__ */ __name(() => [...active2.keys()], "list"), destroy() {
    destroyed = true;
    for (const item of [...active2.values()]) item.dispose();
  } };
}
__name(createPluginHost, "createPluginHost");

// src/plugin-overlays.mjs
var point = /* @__PURE__ */ __name((p) => Array.isArray(p) && p.length === 2 && Number.isSafeInteger(p[0]) && Number.isFinite(p[1]), "point");
function rectChecked(rect) {
  if (!rect || ![rect.left, rect.top, rect.right, rect.bottom].every(Number.isFinite) || rect.right < rect.left || rect.bottom < rect.top) throw TypeError("Plugin protected rect requires finite ordered bounds");
  return rect;
}
__name(rectChecked, "rectChecked");
function validateOverlay(spec) {
  if (!spec || typeof spec !== "object" || !["draw", "lines", "zones", "markers"].some((k) => spec[k] !== void 0)) throw TypeError("Overlay requires draw, lines, zones or markers");
  if (spec.draw !== void 0 && typeof spec.draw !== "function") throw TypeError("Overlay draw must be a function");
  if (spec.protectedRects !== void 0 && typeof spec.protectedRects !== "function" && !Array.isArray(spec.protectedRects)) throw TypeError("Overlay protectedRects must be an array or function");
  for (const kind of ["lines", "zones", "markers"]) if (spec[kind] !== void 0) {
    if (!Array.isArray(spec[kind])) throw TypeError("Overlay " + kind + " must be an array");
    for (const item of spec[kind]) {
      if (kind === "markers" ? !point([item?.time, item?.price]) : !point(item?.from) || !point(item?.to)) throw TypeError("Overlay " + kind + " requires (time, price) anchors");
      if (item.label !== void 0 && typeof item.label !== "string") throw TypeError("Overlay label must be text");
      if (item.color !== void 0 && typeof item.color !== "string") throw TypeError("Overlay color must be text");
      if (item.opacity !== void 0 && (!Number.isFinite(item.opacity) || item.opacity < 0 || item.opacity > 1)) throw TypeError("Overlay opacity must be between 0 and 1");
      if (item.size !== void 0 && (!Number.isFinite(item.size) || item.size < 1) || item.width !== void 0 && (!Number.isFinite(item.width) || item.width <= 0)) throw TypeError("Overlay size/width must be positive");
    }
  }
  return spec;
}
__name(validateOverlay, "validateOverlay");
function drawPluginOverlay(ctx, spec, view) {
  const rects = [], ink = /* @__PURE__ */ __name((value) => view.color(value || "accent") || value || "#7CC4FF", "ink");
  const add = /* @__PURE__ */ __name((box) => {
    rectChecked(box);
    const clipped = { ...box, left: Math.max(0, box.left), right: Math.min(view.width, box.right), top: Math.max(view.top, box.top), bottom: Math.min(view.bottom, box.bottom) };
    if (clipped.left < clipped.right && clipped.top < clipped.bottom) rects.push(clipped);
  }, "add");
  ctx.save();
  try {
    ctx.beginPath();
    ctx.rect(0, view.top, view.width, view.bottom - view.top);
    ctx.clip();
    for (const zone of spec.zones || []) {
      const a = view.project(zone.from), b = view.project(zone.to), box = { left: Math.min(a.x, b.x), right: Math.max(a.x, b.x), top: Math.min(a.y, b.y), bottom: Math.max(a.y, b.y), kind: "plugin-zone" };
      ctx.fillStyle = ink(zone.color);
      ctx.globalAlpha = zone.opacity ?? 0.12;
      ctx.fillRect(box.left, box.top, box.right - box.left, box.bottom - box.top);
      ctx.globalAlpha = 1;
      add(box);
    }
    for (const line of spec.lines || []) {
      const a = view.project(line.from), b = view.project(line.to), pad = (line.width ?? 1.5) / 2 + 2;
      ctx.strokeStyle = ink(line.color);
      ctx.lineWidth = line.width ?? 1.5;
      ctx.setLineDash(line.dashed ? [4, 4] : []);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      add({ left: Math.min(a.x, b.x) - pad, right: Math.max(a.x, b.x) + pad, top: Math.min(a.y, b.y) - pad, bottom: Math.max(a.y, b.y) + pad, kind: "plugin-line" });
    }
    ctx.setLineDash([]);
    ctx.font = "11px " + (view.color("sans") || "sans-serif");
    for (const marker of spec.markers || []) {
      const p = view.project([marker.time, marker.price]), r = (marker.size ?? 8) / 2, label = marker.label || "";
      ctx.fillStyle = ink(marker.color);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
      if (label) {
        ctx.textAlign = "left";
        ctx.fillText(label, p.x + r + 4, p.y + 4);
      }
      add({ left: p.x - r - 2, right: p.x + r + 6 + (label ? ctx.measureText(label).width : 0), top: p.y - Math.max(r, 9) - 2, bottom: p.y + Math.max(r, 5) + 2, kind: "plugin-marker" });
    }
    if (spec.draw) {
      const result = spec.draw(ctx, view), declared = typeof spec.protectedRects === "function" ? spec.protectedRects(view) : spec.protectedRects;
      for (const box of result ?? declared ?? [{ left: 0, right: view.width, top: view.top, bottom: view.bottom }]) add({ ...box, kind: box.kind || "plugin-custom" });
    }
    return rects;
  } finally {
    ctx.restore();
  }
}
__name(drawPluginOverlay, "drawPluginOverlay");
function createOverlayLayer({ registry, schedule, onError = /* @__PURE__ */ __name(() => {
}, "onError") }) {
  let sequence = 0, rects = [], releases = [];
  const layers = /* @__PURE__ */ new Map();
  function sync(next) {
    rects = next;
    if (releases.length !== rects.length) {
      releases.forEach((fn) => fn());
      releases = rects.map((_, i) => registry.register("plugin:" + i, () => rects[i]));
    }
  }
  __name(sync, "sync");
  return {
    add(input, owner = "custom") {
      const spec = validateOverlay(input), id = ++sequence;
      layers.set(id, { spec, owner });
      schedule();
      let live = true;
      return () => {
        if (live) {
          live = false;
          layers.delete(id);
          sync([]);
          schedule();
        }
      };
    },
    draw(ctx, view) {
      const next = [];
      for (const { spec, owner } of layers.values()) try {
        next.push(...drawPluginOverlay(ctx, spec, view));
      } catch (error) {
        next.push({ left: 0, right: view.width, top: view.top, bottom: view.bottom, kind: "plugin-error" });
        onError(error, owner);
      }
      sync(next);
      return next;
    },
    get count() {
      return layers.size;
    },
    destroy() {
      layers.clear();
      sync([]);
    }
  };
}
__name(createOverlayLayer, "createOverlayLayer");

// src/number-flash.mjs
var active = /* @__PURE__ */ new WeakMap();
var preferences = /* @__PURE__ */ new WeakMap();
function reducedMotion(view) {
  let preference = preferences.get(view);
  if (!preference) {
    const media = view.matchMedia("(prefers-reduced-motion: reduce)");
    preference = { reduced: media.matches };
    media.addEventListener?.("change", (event) => {
      preference.reduced = event.matches;
    });
    preferences.set(view, preference);
  }
  return preference.reduced;
}
__name(reducedMotion, "reducedMotion");
function numeric(value) {
  const text = String(value).replaceAll(",", "").trim();
  const match = text.match(/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i);
  if (!match) return NaN;
  const unit = text.slice(match[0].length).trim()[0];
  return Number(match[0]) * ({ K: 1e3, M: 1e6, B: 1e9 }[unit] || 1);
}
__name(numeric, "numeric");
function flashNumberChange(node, previous, next, colors) {
  if (previous === next || typeof node.animate !== "function" || node.getRootNode?.().host?.dataset.lumenAnimations === "off") return;
  const tint = active.get(node), a = tint && tint.text === previous ? tint.value : numeric(previous), b = numeric(next), view = node.ownerDocument?.defaultView;
  if (!Number.isFinite(a) || !Number.isFinite(b) || a === b || !view || reducedMotion(view)) return;
  const token = b > a ? "up" : "down";
  const ink = colors?.[token] ?? view.getComputedStyle(node).getPropertyValue("--" + token).trim();
  const frames = /* @__PURE__ */ __name(() => [{ backgroundColor: `color-mix(in srgb, ${ink} 18%, transparent)` }, { backgroundColor: "transparent" }], "frames");
  if (tint?.animation.play && (tint.ink === ink || tint.animation.effect?.setKeyframes)) {
    if (tint.ink !== ink) tint.animation.effect.setKeyframes(frames());
    tint.ink = ink;
    tint.text = next;
    tint.value = b;
    tint.animation.currentTime = 0;
    if (tint.animation.playState !== "running") tint.animation.play();
    return;
  }
  tint?.animation.cancel();
  const animation = node.animate(frames(), { duration: 120, easing: "linear" });
  active.set(node, { ink, animation, text: next, value: b });
}
__name(flashNumberChange, "flashNumberChange");

export {
  priceFormatter,
  createDecimalPriceFormatter,
  indicatorPaneLayout,
  deferredBacktest,
  stateCommand,
  packCandles,
  createPluginHost,
  validateOverlay,
  drawPluginOverlay,
  createOverlayLayer,
  reducedMotion,
  flashNumberChange
};
