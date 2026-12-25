/* Readable contributor build; production uses direct.mjs. */
import {
  DESIGN
} from "./direct-dev-chunk-LORN3LEJ.mjs";
import {
  createDecimalPriceFormatter,
  createPluginHost,
  deferredBacktest,
  drawPluginOverlay,
  flashNumberChange,
  indicatorPaneLayout,
  packCandles,
  priceFormatter,
  stateCommand,
  validateOverlay
} from "./direct-dev-chunk-3N5Q2DRD.mjs";
import {
  validateMetrics
} from "./direct-dev-chunk-RRVBFKYP.mjs";
import {
  identiconData,
  paintIdenticon
} from "./direct-dev-chunk-MOJ4UILO.mjs";
import {
  createAlertBook
} from "./direct-dev-chunk-C3I6ZXJP.mjs";
import {
  createDrawingBook
} from "./direct-dev-chunk-V4WRJPQ4.mjs";
import "./direct-dev-chunk-4JUGLQQW.mjs";
import {
  formatVolume
} from "./direct-dev-chunk-CHDUIURP.mjs";
import {
  createDatafeedController,
  createWalletFlow,
  intervalMilliseconds,
  listDatafeeds,
  registerDatafeed,
  unregisterDatafeed
} from "./direct-dev-chunk-H6LO2WWE.mjs";
import {
  checkedCandle,
  checkedTrades
} from "./direct-dev-chunk-ALBW6P3L.mjs";
import {
  drawCandles,
  priceAxisTicks,
  timeAxisTicks
} from "./direct-dev-chunk-JEIJVFEO.mjs";
import "./direct-dev-chunk-XUJYFIWQ.mjs";
import {
  createCandleLODCache
} from "./direct-dev-chunk-3656T56W.mjs";
import {
  createIndicatorCollection,
  listIndicators,
  loadBuiltinIndicators,
  registerIndicator,
  unregisterIndicator
} from "./direct-dev-chunk-3WPHGCQA.mjs";
import "./direct-dev-chunk-MQWSE4YL.mjs";
import {
  __name
} from "./direct-dev-chunk-XDJNM3OZ.mjs";

// src/first-chart-paint.mjs
var format = createDecimalPriceFormatter();
var lod = /* @__PURE__ */ new WeakMap();
function firstChartPaneSpace(height, width, names = ["EMA_PANE", "RSI", "MACD", "STOCH", "ATR", "OBV"], mobile = width <= 800, isPublic = () => false) {
  return indicatorPaneLayout(height, names, { compact: width < 600, embedded: true, mobile, isPublic });
}
__name(firstChartPaneSpace, "firstChartPaneSpace");
function paintFirstChart(canvas, state, { dimensions, overlays = [], volume = true, panesHeight = 0, palette = DESIGN, formatPrice = format } = {}) {
  const win = canvas.ownerDocument.defaultView, w = dimensions?.width ?? canvas.clientWidth, h = dimensions?.height ?? canvas.clientHeight, d = win.devicePixelRatio || 1;
  if (w <= 0 || h <= 0) return null;
  const ctx = canvas.getContext("2d");
  if (canvas.width !== Math.round(w * d)) canvas.width = Math.round(w * d);
  if (canvas.height !== Math.round(h * d)) canvas.height = Math.round(h * d);
  ctx.setTransform(d, 0, 0, d, 0, 0);
  ctx.fillStyle = palette.panel;
  ctx.fillRect(0, 0, w, h);
  const n = state.count;
  if (!n) return { count: 0, width: w, height: h };
  const end = Math.min(n, state.end ?? n), span = Math.min(end, state.span ?? Math.min(n, 90)), start = end - span, width = w - 72, slots = span + 3, step = span < 10 ? Math.min(24, width / slots) : width / slots, left = width - slots * step, top = 8, paneStart = h - 50 - panesHeight, raw = volume ? Math.max(16, (paneStart - top) * (w <= 800 ? 0.08 : 0.11)) : 0, volumeHeight = w <= 800 ? Math.min(raw, Math.max(0, paneStart - top - 7 - 280)) : raw, bottom = paneStart - volumeHeight - 7;
  let low = Infinity, high = -Infinity, maxVolume = 0;
  for (let i = start; i < end; i++) {
    const j = i * 5;
    low = Math.min(low, state.values[j + 2]);
    high = Math.max(high, state.values[j + 1]);
    maxVolume = Math.max(maxVolume, state.values[j + 4]);
  }
  if (low === high) {
    const pad = Math.abs(low) * 1e-3 || 1;
    low -= pad;
    high += pad;
  }
  const mid = (low + high) / 2, r = (high - low) * 0.58;
  low = mid - r;
  high = mid + r;
  const x = /* @__PURE__ */ __name((i) => left + (i - start + 0.5) * step, "x"), y = /* @__PURE__ */ __name((p) => top + (high - p) / (high - low) * (bottom - top), "y"), timeIndex = /* @__PURE__ */ __name((time) => {
    let a = 0, b = n;
    while (a < b) {
      const m = a + b >> 1;
      if (state.times[m] < time) a = m + 1;
      else b = m;
    }
    const right = Math.max(1, Math.min(n - 1, a));
    return n === 1 ? 0 : right - 1 + (time - state.times[right - 1]) / (state.times[right] - state.times[right - 1]);
  }, "timeIndex");
  ctx.font = "11px " + palette.sans;
  ctx.strokeStyle = palette.grid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  const ticks = priceAxisTicks(low, high, bottom - top);
  for (const p of ticks) {
    const yy = Math.round(y(p) * d) / d;
    ctx.moveTo(0, yy);
    ctx.lineTo(width, yy);
  }
  ctx.stroke();
  let cache = lod.get(canvas);
  if (!cache) {
    cache = createCandleLODCache();
    lod.set(canvas, cache);
  }
  const columns = step < 1 ? cache(state.values, start, end, x, state.revision || 0) : void 0;
  drawCandles(ctx, state.values, start, end, x, y, step, palette.up, palette.down, false, columns);
  if (volume) {
    ctx.save();
    ctx.globalAlpha = 0.5;
    for (let i = start; i < end; i++) {
      const j = i * 5, v = maxVolume ? state.values[j + 4] / maxVolume * (volumeHeight - 7) : 0;
      ctx.fillStyle = state.values[j + 3] >= state.values[j] ? palette.up : palette.down;
      ctx.fillRect(x(i) - Math.min(14, step * 0.6) / 2, bottom + 7 + volumeHeight - v, Math.min(14, Math.max(1, step * 0.6)), v);
    }
    ctx.restore();
  }
  const project = /* @__PURE__ */ __name(([t, p]) => ({ x: x(timeIndex(t)), y: y(p) }), "project"), unproject = /* @__PURE__ */ __name(({ x: px, y: py2 }) => [state.times[Math.max(0, Math.min(n - 1, Math.floor(start + (px - left) / step)))], high - (py2 - top) / (bottom - top) * (high - low)], "unproject"), view = { start, end, count: n, width, top, bottom, low, high, step, from: state.times[start], to: state.times[end - 1] + state.intervalMs, intervalMs: state.intervalMs, color: /* @__PURE__ */ __name((key) => DESIGN[key] || key, "color"), project, unproject };
  for (const spec of overlays) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, top, width, bottom - top);
    ctx.clip();
    try {
      spec.draw?.(ctx, view);
    } finally {
      ctx.restore();
    }
  }
  const close = state.values[(end - 1) * 5 + 3], py = y(close), ink = close >= state.values[(end - 1) * 5] ? palette.up : palette.down;
  ctx.setLineDash([5, 4]);
  ctx.strokeStyle = ink;
  ctx.beginPath();
  ctx.moveTo(0, py);
  ctx.lineTo(width, py);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.textAlign = "right";
  ctx.fillStyle = palette.muted;
  for (const p of ticks) if (Math.abs(y(p) - py) > 20) ctx.fillText(formatPrice(p), w - 8, y(p) + 4);
  ctx.fillStyle = ink;
  ctx.fillRect(width, py - 9, 70, 18);
  ctx.fillStyle = "#0b0e11";
  ctx.fillText(formatPrice(close), w - 8, py + 4);
  ctx.strokeStyle = palette.line;
  ctx.beginPath();
  ctx.moveTo(width + 0.5, top);
  ctx.lineTo(width + 0.5, h);
  ctx.moveTo(0, bottom + 0.5);
  ctx.lineTo(w, bottom + 0.5);
  ctx.stroke();
  ctx.fillStyle = palette.muted;
  ctx.textAlign = "center";
  for (const mark of timeAxisTicks(state.times[start], state.times[end - 1], width, timeIndex, x, state.intervalMs)) ctx.fillText(mark.label, mark.px, h - 7);
  return { count: n, span, start, end, width: w, height: h, plotWidth: width, plotLeft: left, top, bottom, slotWidth: step, firstTime: state.times[start], lastTime: state.times[end - 1], defaultBars: Math.min(n, 90), priceBounds: { low, high }, priceText: formatPrice(close), get visibleTimes() {
    return Array.from(state.times.subarray(start, end));
  }, protectedRects: [], drawings: [], tags: [], ticks: [], tool: "平移" };
}
__name(paintFirstChart, "paintFirstChart");

// src/first-chart-api.mjs
function createFirstModels({ options, container, storage, schedule, full, ensure, formatPrice }) {
  const path = container.ownerDocument.defaultView.location?.pathname || globalThis.location?.pathname || "", models = { scriptsQueue: [] };
  let label = options.label || "OHLCV", flow, book, indicators, alerts, lastPrice = null;
  const indicator = /* @__PURE__ */ __name(() => indicators ??= models.indicators = createIndicatorCollection({ storage, scope: path + ":" + (options.drawingScope || options.markerScope || label), onChange() {
    models.indicatorsChanged?.();
    schedule();
  } }), "indicator"), drawing = /* @__PURE__ */ __name(() => {
    if (!book) {
      book = models.drawings = createDrawingBook(storage);
      book.open(["symbol", options.drawingScope || label, label], true);
    }
    return book;
  }, "drawing"), alert = /* @__PURE__ */ __name(() => {
    if (!alerts) {
      alerts = models.alertBook = createAlertBook(options.drawingScope || options.markerScope || "chart", { storage });
      alerts.baseline(lastPrice);
    }
    return alerts;
  }, "alert");
  function namespace(key, names) {
    return Object.fromEntries(names.split(" ").map((name) => [name, (...args) => {
      const chart = full();
      return chart ? chart[key][name](...args) : ensure().then((chart2) => chart2[key][name](...args));
    }]));
  }
  __name(namespace, "namespace");
  const drawings = { export: /* @__PURE__ */ __name(() => full()?.drawings.export() || { version: 3, drawings: structuredClone(drawing().rows) }, "export"), import(value) {
    if (full()) return full().drawings.import(value);
    if (![2, 3].includes(value?.version) || !Array.isArray(value.drawings)) throw TypeError("Expected drawings schema version 2 or 3");
    drawing().replace(value.drawings);
    schedule();
  }, subscribe: /* @__PURE__ */ __name((fn) => full()?.drawings.subscribe(fn) || drawing().subscribe(fn), "subscribe") };
  const indicatorAPI = { add: /* @__PURE__ */ __name((...a) => full()?.indicators.add(...a) ?? indicator().add(...a), "add"), remove: /* @__PURE__ */ __name((key) => full()?.indicators.remove(key) ?? indicator().remove(key), "remove"), update: /* @__PURE__ */ __name((...a) => {
    if (full()) return full().indicators.update(...a);
    return indicator().update(...a);
  }, "update"), list: /* @__PURE__ */ __name(() => full()?.indicators.list() || indicator().list(), "list"), ready: /* @__PURE__ */ __name(() => ensure().then((c) => c.indicators.ready()), "ready") };
  const libraryAPI = { list: /* @__PURE__ */ __name(() => full()?.scripts.libraries.list() || [], "list") }, scriptAlerts = { list: /* @__PURE__ */ __name(() => full()?.scripts.alerts.list() || [], "list"), set: /* @__PURE__ */ __name((...a) => ensure().then((c) => c.scripts.alerts.set(...a)), "set") };
  for (const name of ["save", "remove"]) libraryAPI[name] = (...a) => ensure().then((c) => c.scripts.libraries[name](...a));
  let sequence = 0;
  const scriptAPI = { add(source, inputs) {
    if (full()) return full().scripts.add(source, inputs);
    const key = "script-paint-" + Date.now() + "-" + ++sequence;
    models.scriptsQueue.push({ source, inputs, key });
    return key;
  }, list: /* @__PURE__ */ __name(() => full()?.scripts.list() || models.scriptsQueue.map((r) => ({ ...r, ready: false, name: "正在载入脚本" })), "list"), libraries: libraryAPI, alerts: scriptAlerts };
  for (const key of ["update", "remove", "compile", "analyze", "ready", "open", "export", "import", "backtest"]) scriptAPI[key] = (...a) => ensure().then((c) => c.scripts[key](...a));
  const format2 = formatPrice || createDecimalPriceFormatter();
  const alertAPI = Object.assign(() => full() ? full().alerts() : alert().list(), { list: /* @__PURE__ */ __name(() => full()?.alerts.list() || alert().list(), "list"), create: /* @__PURE__ */ __name((price, condition) => full() ? full().alerts.create(price, condition) : alert().add(Number.isFinite(price) ? Number(format2(price).replaceAll(",", "")) : NaN, condition), "create"), remove: /* @__PURE__ */ __name((id) => {
    if (full()) return full().alerts.remove(id);
    const exists = alert().list().some((r) => r.id === id);
    alert().remove(id);
    return exists;
  }, "remove"), rearm: /* @__PURE__ */ __name((id) => full()?.alerts.rearm(id) ?? alert().rearm(id), "rearm"), setCondition: /* @__PURE__ */ __name((...a) => full()?.alerts.setCondition(...a) ?? alert().setCondition(...a), "setCondition") });
  for (const key of ["open", "createAdvanced", "configure", "export", "import", "setDefaults", "alarm"]) alertAPI[key] = (...a) => ensure().then((c) => c.alerts[key](...a));
  const flowModel = /* @__PURE__ */ __name(() => flow ??= createWalletFlow({ storage, scope: path + ":" + (options.drawingScope || options.markerScope || "chart"), options: options.walletFlow || {}, onChange: schedule }), "flowModel"), flowAPI = {};
  for (const key of ["addTrades", "replaceTrades", "clear", "list", "filtered", "setFilter", "configure", "setWatched"]) flowAPI[key] = (...a) => (full()?.walletFlow || flowModel())[key](...a);
  for (const key of ["count", "filter", "options"]) Object.defineProperty(flowAPI, key, { get: /* @__PURE__ */ __name(() => (full()?.walletFlow || flowModel())[key], "get") });
  return { currentBaseline: /* @__PURE__ */ __name(() => alerts ? alerts.current : lastPrice, "currentBaseline"), panes(base) {
    const names = [...base], publicKeys = /* @__PURE__ */ new Set();
    if (flow?.options.enabled && flow.count) names.push("WALLET_FLOW");
    for (const row of indicators?.list() || []) if (indicators.definition(row.key)?.pane === "separate") {
      names.push(row.key);
      publicKeys.add(row.key);
    }
    return { names, isPublic: /* @__PURE__ */ __name((key) => publicKeys.has(key), "isPublic") };
  }, models, drawings, indicators: indicatorAPI, scripts: scriptAPI, alerts: alertAPI, walletFlow: flowAPI, namespace, quote: /* @__PURE__ */ __name((p) => {
    lastPrice = p;
  }, "quote"), baseline: /* @__PURE__ */ __name((p) => {
    lastPrice = p;
    alerts?.baseline(p);
  }, "baseline"), changeLabel(value) {
    label = value;
    indicators?.open(path + ":" + (options.drawingScope || options.markerScope || label));
    book?.open(["symbol", options.drawingScope || label, label], true);
  }, adopt(chart) {
    models.scriptsQueue.length = 0;
    if (flow) {
      chart.walletFlow.replaceTrades(flow.list());
      chart.walletFlow.configure(flow.options);
      chart.walletFlow.setFilter(flow.filter);
      flow = null;
    }
  }, destroy() {
    if (!full()) indicators?.destroy();
    models.scriptsQueue.length = 0;
  } };
}
__name(createFirstModels, "createFirstModels");

// src/first-chart-runtime.mjs
function createFirstChartMount(loadWorkspace) {
  const renderTasks = /* @__PURE__ */ new WeakMap(), pendingSizes = /* @__PURE__ */ new WeakMap();
  function schedulePaint(win, measure, paint) {
    let batch = pendingSizes.get(win);
    if (!batch) {
      batch = /* @__PURE__ */ new Map();
      pendingSizes.set(win, batch);
      batch.frame = win.requestAnimationFrame(() => {
        pendingSizes.delete(win);
        for (const [callback, read] of batch) batch.set(callback, read());
        for (const [callback, size] of batch) callback(size);
      });
    }
    batch.set(paint, measure);
    return () => {
      if (batch.delete(paint) && !batch.size && pendingSizes.get(win) === batch) {
        win.cancelAnimationFrame(batch.frame);
        pendingSizes.delete(win);
      }
    };
  }
  __name(schedulePaint, "schedulePaint");
  function afterRender(win, callback) {
    const batch = renderTasks.get(win);
    if (batch) {
      batch.push(callback);
      return;
    }
    const callbacks = [callback];
    renderTasks.set(win, callbacks);
    win.scheduler.postTask(() => {
      renderTasks.delete(win);
      for (const run of callbacks) run();
    }, { priority: "user-visible" });
  }
  __name(afterRender, "afterRender");
  let sharedWorkspace;
  const workspaceModule = /* @__PURE__ */ __name((doc) => sharedWorkspace ??= loadWorkspace(doc).catch((error) => {
    sharedWorkspace = void 0;
    throw error;
  }), "workspaceModule");
  return /* @__PURE__ */ __name(function mountChart2(container, options = {}) {
    let { label = "OHLCV", height = 640, intervalMs = 6e4, volumeBasis = "base", interval, datafeed, history, theme } = options;
    for (const key of ["effects", "animations"]) if (options[key] !== void 0 && typeof options[key] !== "boolean") throw TypeError("effects/animations must be boolean");
    if (options.initialPanes !== void 0 && !Array.isArray(options.initialPanes)) throw RangeError("Unknown initial indicator pane");
    if (interval !== void 0) intervalMs = intervalMilliseconds(interval);
    if (theme !== void 0 && !["dark", "light", "default"].includes(theme)) throw TypeError("Theme must be dark, light or default");
    for (const key of ["onTimeframe", "onSymbolChange"]) if (options[key] !== void 0 && typeof options[key] !== "function") throw TypeError(key + " must be a function");
    options = { ...options, markerScope: options.markerScope === void 0 ? container.id || label : options.markerScope };
    const doc = container.ownerDocument, win = doc.defaultView, create = /* @__PURE__ */ __name((tag) => doc.createElement(tag), "create"), element = create("div"), root = element.attachShadow({ mode: "open" });
    element.style.height = typeof height === "number" ? height + "px" : height;
    element.style.position = "relative";
    element.style.overflow = "hidden";
    element.dataset.lumenPhase = "foundation";
    element.dataset.lumenAnimations = options.animations === false ? "off" : "on";
    const style = create("style");
    style.textContent = `:host{display:block;position:relative;contain:layout style;min-width:0;background:${DESIGN.panel};color:${DESIGN.ink};font:13px ${DESIGN.sans};font-variant-numeric:tabular-nums}*{box-sizing:border-box}header{position:absolute;inset:0 0 auto;height:32px;display:flex;align-items:center;gap:8px;padding:0 8px;border-bottom:1px solid ${DESIGN.line};overflow:hidden;white-space:nowrap}header button{background:transparent;border:0;color:inherit;font:inherit;min-height:28px}.placeholder{width:72px;height:12px;background:${DESIGN.line};border-radius:3px}.first-thumb{display:none}.first-rail{position:absolute;inset:32px auto 0 0;width:36px;border-right:1px solid ${DESIGN.line};pointer-events:none}canvas{position:absolute;left:0;top:32px;width:100%;height:calc(100% - 32px);display:block}.first-legend{position:absolute;top:42px;left:44px;font-size:12px;pointer-events:none}.first-loading{opacity:.6}@media(max-width:800px){.first-rail{display:none}.first-legend{left:8px}}@media(pointer:coarse) and (max-width:768px){.first-thumb{display:block;position:absolute;inset:auto 0 0;height:calc(52px + env(safe-area-inset-bottom,0px));border-top:1px solid ${DESIGN.line};pointer-events:none}canvas{height:calc(100% - 84px)}}`;
    const header = create("header");
    const title = create("button");
    title.type = "button";
    title.textContent = label;
    title.setAttribute("aria-haspopup", "dialog");
    title.onclick = () => chart.searchSymbols();
    const tf = create("span");
    tf.textContent = interval || "1m";
    const placeholder = create("span");
    placeholder.className = "placeholder";
    header.append(title, tf, placeholder);
    const rail = create("div");
    rail.className = "first-rail";
    const legend = create("div");
    legend.className = "first-legend";
    legend.textContent = label;
    const canvas = create("canvas");
    canvas.id = "first-chart-canvas";
    canvas.setAttribute("aria-label", "OHLC");
    canvas.tabIndex = 0;
    const thumbReserve = create("div");
    thumbReserve.className = "first-thumb";
    placeholder.ariaHidden = rail.ariaHidden = thumbReserve.ariaHidden = "true";
    root.append(style, header, canvas, rail, legend, thumbReserve);
    container.append(element);
    let queuedTickBaseline, explicitAlertBaseline = false, commandsPending = 0, commandChain = Promise.resolve(), layoutController, full, closed = false, loading = false, frame = 0, barrierA = 0, paintComplete = false, hydrating, historyReady = Promise.resolve(), owner, sourceNote = "", scale = null, volume = true, trades = [], metrics = {}, manualFade = false;
    let paintedHostWidth, paintedHostHeight;
    let values = new Float64Array(80), times = new Float64Array(16), count = 0, end = 0, span = 0, explicitRange = false, revision = 0;
    const overlays = /* @__PURE__ */ new Set(), toolbar = /* @__PURE__ */ new Set(), protectedRects = /* @__PURE__ */ new Map(), pendingCalls = [];
    let resolvePaint;
    const painted = new Promise((resolve) => resolvePaint = resolve);
    let storage;
    try {
      storage = win.localStorage;
    } catch {
    }
    const emit = /* @__PURE__ */ __name((type, detail) => owner?.emit ? owner.emit(type, detail) : element.dispatchEvent(new win.CustomEvent(type, { detail })), "emit");
    const error = /* @__PURE__ */ __name((err, source = "workspace") => {
      if (!closed) emit("error", { source, message: err.message });
    }, "error");
    function schedule() {
      if (!closed && !full && !frame) frame = schedulePaint(win, measure, draw);
    }
    __name(schedule, "schedule");
    const decimal = createDecimalPriceFormatter();
    let numberFormat, formatScale;
    function formatPrice(value) {
      if (scale === null) return decimal(value);
      if (formatScale !== scale) {
        formatScale = scale;
        const precision = Math.log10(scale);
        numberFormat = priceFormatter(precision);
      }
      return numberFormat.format(value);
    }
    __name(formatPrice, "formatPrice");
    const models = createFirstModels({ options: { label, drawingScope: options.drawingScope, markerScope: options.markerScope, walletFlow: options.walletFlow }, container, storage, schedule, full: /* @__PURE__ */ __name(() => full, "full"), ensure, formatPrice });
    function dataView() {
      return { count, times, values, end, span, intervalMs, revision };
    }
    __name(dataView, "dataView");
    function measure() {
      const hostWidth = element.clientWidth, hostHeight = element.clientHeight, mobile = win.matchMedia("(max-width:800px)").matches, gutter = mobile ? 0 : 36, thumb = win.matchMedia("(pointer:coarse) and (max-width:768px)").matches ? Math.max(52, thumbReserve.getBoundingClientRect().height) : 0;
      return { hostWidth, hostHeight, mobile, gutter, thumb };
    }
    __name(measure, "measure");
    function draw({ hostWidth, hostHeight, mobile, gutter, thumb }) {
      frame = 0;
      if (closed || full) return;
      const vp = Math.max(0, hostHeight - 32 - thumb), panes = models.panes(options.initialPanes || ["EMA_PANE", "RSI", "MACD", "STOCH", "ATR", "OBV"]), paneLayout = firstChartPaneSpace(vp, hostWidth - gutter, panes.names, mobile, panes.isPublic);
      paintedHostWidth = hostWidth;
      paintedHostHeight = hostHeight;
      canvas.style.left = gutter + "px";
      canvas.style.width = Math.max(0, hostWidth - gutter) + "px";
      canvas.style.height = vp + paneLayout.extra + "px";
      const view = paintFirstChart(canvas, dataView(), { dimensions: { width: Math.max(0, hostWidth - gutter), height: vp + paneLayout.extra }, volume, formatPrice, panesHeight: paneLayout.total, overlays: [...overlays].map((r) => ({ draw(ctx, v) {
        try {
          return drawPluginOverlay(ctx, r.spec, v);
        } catch (e) {
          error(e, "plugin");
        }
      } })) });
      if (view) {
        canvas.lumenFoundationView = view;
        canvas.dataset.count = String(count);
      }
      if (!paintComplete && (view || canvas.clientWidth <= 0 || canvas.clientHeight <= 0)) {
        paintComplete = true;
        let waitedForResize = false;
        const afterDraw = /* @__PURE__ */ __name(() => {
          barrierA = 0;
          if (closed) return;
          if (frame && !waitedForResize && (!view?.count || element.clientWidth !== paintedHostWidth || element.clientHeight !== paintedHostHeight)) {
            waitedForResize = true;
            barrierA = win.requestAnimationFrame(afterDraw);
            return;
          }
          resolvePaint();
          if (!hydrating) ensure().catch(error);
        }, "afterDraw");
        if (win.scheduler?.postTask) afterRender(win, afterDraw);
        else barrierA = win.requestAnimationFrame(afterDraw);
      }
    }
    __name(draw, "draw");
    function ensure() {
      if (full) return hydrating || Promise.resolve(full);
      if (closed) return Promise.reject(Error("Chart is destroyed"));
      return hydrating ??= painted.then(async () => {
        if (closed) throw Error("Chart is destroyed");
        const module = await workspaceModule(doc);
        if (closed) throw Error("Chart is destroyed");
        observer.disconnect();
        const initialSize = frame ? { width: element.clientWidth, height: element.clientHeight } : { width: paintedHostWidth, height: paintedHostHeight };
        if (frame) frame();
        frame = 0;
        const bootstrap = { element, initialSize, hasQueuedTicks: queuedTickBaseline !== void 0, alertBaseline: queuedTickBaseline === void 0 ? models.currentBaseline() : queuedTickBaseline, cover: canvas, models: models.models, controller, trades, metrics, snapshot: /* @__PURE__ */ __name(() => ({ count, times, values, label, intervalMs, volumeBasis }), "snapshot"), range: explicitRange ? { bars: span, end } : void 0, historyReady: /* @__PURE__ */ __name(() => historyReady, "historyReady"), bind: /* @__PURE__ */ __name((target2) => {
          owner = target2;
        }, "bind") };
        try {
          full = module.mountChart(container, { ...options, label, intervalMs, volumeBasis, interval: controller.interval || interval, datafeed, history, __bootstrap: bootstrap });
        } catch (e) {
          owner = void 0;
          canvas.id = "first-chart-canvas";
          observer.observe(element);
          schedule();
          throw e;
        }
        full.layout = layoutController;
        models.adopt(full);
        for (const row of overlays) row.release = installOverlay(row);
        for (const row of toolbar) row.release = installButton(row);
        for (const row of protectedRects.values()) row.release = full.registerProtectedRect(row.key, row.rect);
        full.setPaneVisible("VOL", volume);
        if (loading) full.setLoading(true);
        if (sourceNote) full.setHistoryNote(sourceNote);
        if (manualFade) full.fadeMarkers(true);
        if (scale !== null) owner.setPriceScale(scale);
        for (const [method, args] of pendingCalls) full[method](...args);
        pendingCalls.length = 0;
        await full.ready.catch(() => {
        });
        if (closed) throw Error("Chart is destroyed");
        owner?.flushFirstDraw?.();
        if (root.getElementById("plot") !== canvas) canvas.remove();
        element.style.removeProperty("overflow");
        element.dataset.lumenPhase = "ready";
        values = new Float64Array();
        times = new Float64Array();
        trades = [];
        metrics = {};
        options = {};
        datafeed = history = void 0;
        return full;
      }).catch((e) => {
        hydrating = void 0;
        if (!closed) element.dataset.lumenPhase = "error";
        throw e;
      });
    }
    __name(ensure, "ensure");
    function grow(size) {
      if (size <= times.length) return;
      const capacity = Math.max(size, Math.ceil(times.length * 1.5)), nextTimes = new Float64Array(capacity), nextValues = new Float64Array(capacity * 5);
      nextTimes.set(times);
      nextValues.set(values);
      times = nextTimes;
      values = nextValues;
    }
    __name(grow, "grow");
    function write(bar, i) {
      times[i] = bar.time;
      const j = i * 5;
      values[j] = bar.open;
      values[j + 1] = bar.high;
      values[j + 2] = bar.low;
      values[j + 3] = bar.close;
      values[j + 4] = bar.volume;
    }
    __name(write, "write");
    function setData(rows, title2 = label, opts = {}) {
      if (closed) return;
      if (full) return full.setData(rows, title2, opts);
      const packed = packCandles(rows), n = packed.count, nextTimes = packed.times, nextValues = packed.values;
      const changed = label !== title2 || intervalMs !== (opts.intervalMs ?? intervalMs) || volumeBasis !== (opts.volumeBasis ?? volumeBasis);
      if (label !== title2 && count) models.walletFlow.clear();
      label = title2;
      intervalMs = opts.intervalMs ?? intervalMs;
      volumeBasis = opts.volumeBasis ?? volumeBasis;
      times = nextTimes;
      values = nextValues;
      count = n;
      revision++;
      models.changeLabel(label);
      titleNode();
      if (changed || !opts.preserveView || !explicitRange) {
        span = Math.min(n, 90);
        end = n;
        explicitRange = false;
      } else {
        span = Math.min(span || 90, n);
        end = Math.min(end || n, n);
      }
      if (!explicitAlertBaseline) models.baseline(n ? values[(n - 1) * 5 + 3] : null);
      schedule();
      emit("bar", { bar: n ? checkedCandle(rows[n - 1]) : null, historical: true, count: n });
    }
    __name(setData, "setData");
    function titleNode() {
      title.textContent = legend.textContent = label;
      tf.textContent = controller?.interval || interval || "1m";
    }
    __name(titleNode, "titleNode");
    function update(row) {
      if (closed) return;
      if (full) return full.update(row);
      const bar = checkedCandle(row), last = count ? times[count - 1] : -Infinity;
      if (bar.time < last) throw RangeError("Use setData for history corrections");
      const follow = end === count, at = bar.time === last ? count - 1 : count;
      if (at === count) count++;
      grow(count);
      write(bar, at);
      if (!explicitAlertBaseline) models.quote(bar.close);
      if (follow) end = count;
      if (!explicitRange) span = Math.min(count, 90);
      revision++;
      schedule();
      emit("bar", { bar: { ...bar }, historical: false, count });
    }
    __name(update, "update");
    const target = { setData, update, resetWalletFlow: /* @__PURE__ */ __name(() => models.walletFlow.clear(), "resetWalletFlow"), addWalletTrades: /* @__PURE__ */ __name((rows) => models.walletFlow.addTrades(rows), "addWalletTrades"), setTrades: /* @__PURE__ */ __name((rows) => chart.setTrades(rows), "setTrades"), setLoading: /* @__PURE__ */ __name((v) => chart.setLoading(v), "setLoading"), setHistoryNote: /* @__PURE__ */ __name((v) => chart.setHistoryNote(v), "setHistoryNote"), setPriceScale: /* @__PURE__ */ __name((v) => {
      scale = v;
    }, "setPriceScale"), setAlertBaseline: /* @__PURE__ */ __name((v) => chart.setAlertBaseline(v), "setAlertBaseline") };
    const controller = createDatafeedController(new Proxy({}, { get: /* @__PURE__ */ __name((_, key) => (...args) => (owner || target)[key]?.(...args), "get") }), { emit });
    function connect(feed, opts = history) {
      if (closed) return Promise.reject(Error("Chart is destroyed"));
      if (full) return full.setDatafeed(feed, opts);
      datafeed = feed;
      history = opts;
      if (feed == null) {
        controller.clear();
        setData([], label);
        historyReady = Promise.resolve();
      } else historyReady = controller.load(feed, interval, opts);
      historyReady.catch(() => {
      });
      return historyReady.then(() => chart);
    }
    __name(connect, "connect");
    function installOverlay(row) {
      return full.plugins.use({ id: row.id, setup: /* @__PURE__ */ __name((api) => api.addOverlay(row.spec), "setup") }).dispose;
    }
    __name(installOverlay, "installOverlay");
    function installButton(row) {
      return full.plugins.use({ id: row.id, setup: /* @__PURE__ */ __name((api) => api.addToolbarButton(row.spec), "setup") }).dispose;
    }
    __name(installButton, "installButton");
    let resource = 0;
    const plugins = createPluginHost({ addOverlay(spec, plugin) {
      validateOverlay(spec);
      const row = { spec, id: "foundation-overlay-" + ++resource, plugin };
      overlays.add(row);
      if (full) row.release = installOverlay(row);
      schedule();
      return () => {
        row.release?.();
        overlays.delete(row);
        schedule();
      };
    }, addToolbarButton(spec, plugin) {
      if (typeof spec?.label !== "string" || !spec.label.trim() || typeof spec.onClick !== "function") throw TypeError("Toolbar button requires label and onClick");
      const row = { spec, id: "foundation-toolbar-" + ++resource, plugin };
      toolbar.add(row);
      if (full) row.release = installButton(row);
      return () => {
        row.release?.();
        toolbar.delete(row);
      };
    }, on(type, callback) {
      const fn = /* @__PURE__ */ __name((e) => callback(e.detail), "fn");
      element.addEventListener(type, fn);
      return () => element.removeEventListener(type, fn);
    }, onError: /* @__PURE__ */ __name((e, plugin) => emit("error", { source: "plugin", plugin, message: e.message }), "onError") });
    const invoke = /* @__PURE__ */ __name((method, args) => ensure().then((c) => c[method](...args)), "invoke"), namespace = models.namespace;
    const { backtest, destroy: releaseBacktest } = deferredBacktest(() => ensure().then((c) => ({ run: c.backtest, ...Object.fromEntries(["sweep", "show", "register", "strategies", "present", "cancel", "clear"].map((key) => [key, (...a) => c.backtest[key](...a)])), destroy() {
    } })));
    const readState = /* @__PURE__ */ __name(() => ({ symbol: label, interval: { "60m": "1h", "240m": "4h", "1440m": "1d" }[chart.interval] || chart.interval, lastPrice: count ? values[(count - 1) * 5 + 3] : null, range: { from: count ? times[end - span] : null, to: count ? times[end - 1] : null, bars: span, count }, indicators: models.indicators.list(), drawings: models.drawings.export(), alerts: models.alerts.list() }), "readState");
    const deferredNamespaces = { paper: namespace("paper", "open modify undo place cancel close closeAll reverse setProtection reset state export import csv"), watchlist: namespace("watchlist", "list preview export import open destroy"), replay: namespace("replay", "start step play pause stop"), effects: namespace("effects", "ready configure freeze replay") };
    const chart = {
      element,
      plugins,
      backtest,
      indicators: models.indicators,
      drawings: models.drawings,
      scripts: models.scripts,
      alerts: models.alerts,
      walletFlow: models.walletFlow,
      get paper() {
        return full?.paper ?? deferredNamespaces.paper;
      },
      get watchlist() {
        return full?.watchlist ?? deferredNamespaces.watchlist;
      },
      get replay() {
        return full?.replay ?? deferredNamespaces.replay;
      },
      get effects() {
        return full?.effects ?? deferredNamespaces.effects;
      },
      get ready() {
        return ensure().then((c) => c.ready).then(() => chart);
      },
      get info() {
        return controller.info;
      },
      get interval() {
        return controller.interval || interval || intervalMs / 6e4 + "m";
      },
      get gaps() {
        return controller.gaps;
      },
      exec(command) {
        if (full && !commandsPending) return full.exec(command);
        if (command?.cmd === "getState" && !commandsPending) return Promise.resolve(stateCommand(command, readState, closed));
        commandsPending++;
        const task = commandChain.then(() => full ? full.exec(command) : command?.cmd === "getState" ? stateCommand(command, readState, closed) : invoke("exec", [command]));
        commandChain = task.catch(() => {
        });
        return task.finally(() => commandsPending--);
      },
      setData,
      update,
      setDatafeed: connect,
      setInterval(value) {
        if (full) return full.setInterval(value);
        intervalMs = intervalMilliseconds(value);
        interval = value;
        if (controller.info) {
          historyReady = controller.setInterval(value, history);
          historyReady.catch(() => {
          });
          return historyReady.then(() => chart);
        }
        setData([], label, { intervalMs });
        chart.setLoading(true);
        emit("intervalrequest", { interval: value, intervalMs });
        return Promise.resolve(chart);
      },
      setVisibleRange(key) {
        if (full) return full.setVisibleRange(key);
        let bars;
        if (key === "reset") bars = Math.min(count, 90);
        else if (key === "all") bars = count;
        else if (key && typeof key === "object") {
          bars = key.bars;
          if (!Number.isFinite(bars) || bars <= 0) throw TypeError("Visible range bars must be positive");
          if (key.end !== void 0 && !Number.isFinite(key.end)) throw TypeError("Visible range end must be finite");
        } else {
          pendingCalls.push(["setVisibleRange", [key]]);
          return;
        }
        span = Math.max(Math.min(10, count), Math.min(count, Math.round(bars)));
        end = Math.max(span, Math.min(count, Math.round(key?.end ?? count)));
        explicitRange = key !== "reset";
        schedule();
      },
      setPaneVisible(key, visible) {
        if (full) return full.setPaneVisible(key, visible);
        if (key === "VOL") volume = true;
        else {
          const names = options.initialPanes || ["EMA_PANE", "RSI", "MACD", "STOCH", "ATR", "OBV"];
          options = { ...options, initialPanes: visible ? [.../* @__PURE__ */ new Set([...names, key])] : names.filter((n) => n !== key) };
          pendingCalls.push(["setPaneVisible", [key, visible]]);
        }
        schedule();
      },
      setLoading(v) {
        if (full) return full.setLoading(v);
        loading = !!v;
        legend.classList.toggle("first-loading", loading);
        schedule();
      },
      setHistoryNote(text) {
        if (full) return full.setHistoryNote(text);
        sourceNote = String(text || "");
      },
      setAlertBaseline(price) {
        if (full) return full.setAlertBaseline(price);
        explicitAlertBaseline = true;
        models.baseline(price);
        if (queuedTickBaseline !== void 0) pendingCalls.push(["setAlertBaseline", [price]]);
      },
      pushAlertTick(event) {
        if (full) return full.pushAlertTick(event);
        if (queuedTickBaseline === void 0) queuedTickBaseline = models.currentBaseline();
        pendingCalls.push(["pushAlertTick", [event]]);
        return [];
      },
      setTrades(rows) {
        if (full) return full.setTrades(rows);
        trades = checkedTrades(rows);
        for (const trade of trades) emit("trade", { trade, historical: true });
      },
      setMetrics(value) {
        if (full) return full.setMetrics(value);
        metrics = validateMetrics(value);
      },
      registerProtectedRect(key, rect) {
        if (full) return full.registerProtectedRect(key, rect);
        const row = { key, rect };
        protectedRects.set(key, row);
        return () => {
          row.release?.();
          protectedRects.delete(key);
        };
      },
      protectedRects: /* @__PURE__ */ __name(() => full?.protectedRects() || [], "protectedRects"),
      fadeMarkers(value) {
        if (full) return full.fadeMarkers(value);
        manualFade = !!value;
      },
      inspectTime(time) {
        if (full) return full.inspectTime(time);
        if (!count || time < times[0] || time > times[count - 1] + intervalMs) return false;
        pendingCalls.push(["inspectTime", [time]]);
        return true;
      },
      screenshot: /* @__PURE__ */ __name((type, quality) => full ? full.screenshot(type, quality) : canvas.toDataURL(type || "image/png", quality), "screenshot"),
      setTheme(value) {
        if (!["dark", "light", "default"].includes(value)) throw TypeError("Theme must be dark, light or default");
        if (full) return full.setTheme(value);
        options = { ...options, theme: value };
      },
      applyOptions: /* @__PURE__ */ __name((opts) => invoke("applyOptions", [opts]).then(() => chart), "applyOptions"),
      configureCrypto: /* @__PURE__ */ __name((...a) => invoke("configureCrypto", a), "configureCrypto"),
      searchSymbols: /* @__PURE__ */ __name((...a) => invoke("searchSymbols", a), "searchSymbols"),
      addEventListener: /* @__PURE__ */ __name((...a) => element.addEventListener(...a), "addEventListener"),
      removeEventListener: /* @__PURE__ */ __name((...a) => element.removeEventListener(...a), "removeEventListener"),
      destroy() {
        if (closed) return;
        closed = true;
        observer.disconnect();
        if (frame) frame();
        win.cancelAnimationFrame(barrierA);
        resolvePaint();
        releaseBacktest();
        plugins.destroy();
        models.destroy();
        if (full) full.destroy();
        else {
          controller.destroy();
          element.remove();
          root.replaceChildren();
        }
        pendingCalls.length = 0;
      }
    };
    Object.defineProperty(chart, "layout", { get: /* @__PURE__ */ __name(() => full?.layout || layoutController, "get"), set(value) {
      layoutController = value;
      if (full) full.layout = value;
    } });
    const observer = new win.ResizeObserver(() => {
      if (element.clientWidth !== paintedHostWidth || element.clientHeight !== paintedHostHeight) schedule();
    });
    observer.observe(element);
    root.addEventListener("pointerdown", () => {
      ensure().catch(error);
    }, { once: true });
    root.addEventListener("keydown", () => {
      ensure().catch(error);
    }, { once: true });
    if (datafeed != null) connect(datafeed).catch(() => {
    });
    schedule();
    return chart;
  }, "mountChart");
}
__name(createFirstChartMount, "createFirstChartMount");

// <stdin>
var mountChart = createFirstChartMount(() => Promise.all([
  import("./direct-dev-workspace-URHWHUHX.mjs"),
  import("./direct-dev-ui-i18n-3AJYLEC6.mjs"),
  import("./direct-assets.mjs"),
  ...importWorkspaceDependencies()
]).then(([workspace, language]) => ({ mountChart: /* @__PURE__ */ __name((host, options) => workspace.mountChart(host, options, language.bindLanguage), "mountChart") })));
export {
  flashNumberChange,
  formatVolume,
  identiconData,
  listDatafeeds,
  listIndicators,
  loadBuiltinIndicators,
  mountChart,
  paintIdenticon,
  registerDatafeed,
  registerIndicator,
  unregisterDatafeed,
  unregisterIndicator
};
function importWorkspaceDependencies(){return [import("./direct-dev-chunk-R3EELA3Z.mjs")]}
