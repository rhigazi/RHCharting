/* Readable contributor build; production uses direct.mjs. */
import {
  createProtectedRectRegistry,
  numericFont,
  rectsOverlap
} from "./direct-dev-chunk-R3EELA3Z.mjs";
import {
  createDecimalPriceFormatter,
  createOverlayLayer,
  createPluginHost,
  deferredBacktest,
  flashNumberChange,
  indicatorPaneLayout,
  packCandles,
  priceFormatter,
  reducedMotion,
  stateCommand
} from "./direct-dev-chunk-3N5Q2DRD.mjs";
import {
  validateMetrics
} from "./direct-dev-chunk-RRVBFKYP.mjs";
import {
  identiconData,
  paintIdenticon
} from "./direct-dev-chunk-MOJ4UILO.mjs";
import {
  ALERT_CONDITIONS,
  createAlertBook,
  createAlertProtection
} from "./direct-dev-chunk-C3I6ZXJP.mjs";
import {
  createDrawingBook,
  expandedPoints,
  findDrawing,
  longtailKinds
} from "./direct-dev-chunk-V4WRJPQ4.mjs";
import {
  constrainPoint,
  createCoordinateMap,
  drawingBefore,
  drawingBounds,
  initialPosition,
  isPosition,
  magnetPoint,
  positionSize,
  rayEndpoint
} from "./direct-dev-chunk-4JUGLQQW.mjs";
import {
  formatVolume
} from "./direct-dev-chunk-CHDUIURP.mjs";
import {
  createDatafeedController,
  createWalletFlow,
  intervalMilliseconds,
  listDatafeeds,
  registerDatafeed,
  resolveDatafeed,
  unregisterDatafeed
} from "./direct-dev-chunk-H6LO2WWE.mjs";
import {
  checkedCandle,
  checkedTrades
} from "./direct-dev-chunk-ALBW6P3L.mjs";
import {
  axisLabelVisible,
  barCountdown,
  collectCandleProtection,
  createAxisLayoutCache,
  createCandleRenderer,
  drawAxisTicks,
  drawFundingStep,
  drawPriceSeries,
  drawStepArea,
  fundingReadout,
  fundingScale,
  fundingTick,
  majorPriceTick,
  paintAxisChips,
  panWindow,
  pixelWidth,
  priceAxisTicks,
  rangeWindow,
  resolveAxisChips,
  snapPixel,
  stepSamples,
  timeAxisTicks,
  zoomWindow
} from "./direct-dev-chunk-JEIJVFEO.mjs";
import {
  enablePerf,
  perfMeasure
} from "./direct-dev-chunk-XUJYFIWQ.mjs";
import {
  createCandleLODCache,
  lineSamples
} from "./direct-dev-chunk-3656T56W.mjs";
import {
  createIndicatorCollection,
  createIndicatorRunner,
  hasIndicator,
  indicatorDefinition,
  isBuiltinIndicator,
  listIndicators,
  loadBuiltinIndicators,
  registerIndicator,
  subscribeIndicators,
  unregisterIndicator
} from "./direct-dev-chunk-3WPHGCQA.mjs";
import "./direct-dev-chunk-MQWSE4YL.mjs";
import {
  __name
} from "./direct-dev-chunk-XDJNM3OZ.mjs";

// src/pane-extent.mjs
var windows = /* @__PURE__ */ new WeakMap();
function paneExtent(values, start, end, revision) {
  let window = windows.get(values);
  if (!window) {
    window = {};
    windows.set(values, window);
  }
  const reuse = window.revision === revision && window.lowAt >= start && window.lowAt < end && window.highAt >= start && window.highAt < end;
  let min = reuse ? window.min : Infinity, max = reuse ? window.max : -Infinity;
  let lowAt = reuse ? window.lowAt : -1, highAt = reuse ? window.highAt : -1;
  for (let i = start; i < end; i++) {
    if (reuse && i >= window.start && i < window.end) {
      i = window.end - 1;
      continue;
    }
    const value = values[i];
    if (!Number.isFinite(value)) continue;
    if (value < min) {
      min = value;
      lowAt = i;
    }
    if (value > max) {
      max = value;
      highAt = i;
    }
  }
  window.start = start;
  window.end = end;
  window.revision = revision;
  window.min = min;
  window.max = max;
  window.lowAt = lowAt;
  window.highAt = highAt;
  return window;
}
__name(paneExtent, "paneExtent");
var priceWindows = /* @__PURE__ */ new WeakMap();
function candleExtent(prices, bars, start, end, revision) {
  let previous = priceWindows.get(prices);
  if (!previous) {
    previous = {};
    priceWindows.set(prices, previous);
  }
  const reuse = previous.bars === bars && previous.revision === revision && previous.lowAt >= start && previous.lowAt < end && previous.highAt >= start && previous.highAt < end && previous.volumeAt >= start && previous.volumeAt < end;
  let low = reuse ? previous.low : Infinity, high = reuse ? previous.high : -Infinity, volume = reuse ? previous.volume : -Infinity;
  let lowAt = reuse ? previous.lowAt : -1, highAt = reuse ? previous.highAt : -1, volumeAt = reuse ? previous.volumeAt : -1;
  for (let i = start; i < end; i++) {
    if (reuse && i >= previous.start && i < previous.end) {
      i = previous.end - 1;
      continue;
    }
    const offset = i * 5, l = prices[offset + 2], h = prices[offset + 1], v = bars[offset + 4];
    if (l < low) {
      low = l;
      lowAt = i;
    }
    if (h > high) {
      high = h;
      highAt = i;
    }
    if (v > volume) {
      volume = v;
      volumeAt = i;
    }
  }
  previous.start = start;
  previous.end = end;
  previous.revision = revision;
  previous.bars = bars;
  previous.low = low;
  previous.high = high;
  previous.volume = Math.max(0, volume);
  previous.lowAt = lowAt;
  previous.highAt = highAt;
  previous.volumeAt = volumeAt;
  return previous;
}
__name(candleExtent, "candleExtent");

// src/mobile-loader.mjs
function createMobileBridge(args) {
  const win = args.canvas.ownerDocument.defaultView, media = win.matchMedia?.("(pointer:coarse) and (max-width:768px)");
  let pending2, api, host, closed = false;
  const load = /* @__PURE__ */ __name(() => {
    if (!media?.matches || closed) return;
    pending2 ??= import("./direct-dev-mobile-workspace-5Z3B5LKI.mjs").then((m) => {
      if (closed || !media.matches) {
        pending2 = null;
        return;
      }
      api = m.mountMobileWorkspace(args);
      if (host) api.connect(host);
    }).catch((error) => {
      pending2 = null;
      if (args.body) args.body.dataset.mobileError = String(error.message);
    });
  }, "load");
  media?.addEventListener?.("change", load);
  load();
  return { get ready() {
    return pending2 || Promise.resolve();
  }, connect(value) {
    host = value;
    api?.connect(value);
  }, destroy() {
    closed = true;
    media?.removeEventListener?.("change", load);
    api?.destroy();
  } };
}
__name(createMobileBridge, "createMobileBridge");

// src/idle-task.mjs
function onWorkspaceIdle(win, run) {
  if (win.requestIdleCallback) {
    const id2 = win.requestIdleCallback(run, { timeout: 250 });
    return () => win.cancelIdleCallback(id2);
  }
  const id = setTimeout(run, 0);
  return () => clearTimeout(id);
}
__name(onWorkspaceIdle, "onWorkspaceIdle");

// src/script-launcher.mjs
function mountScriptLauncher({ root, element, collection, controls, queued }) {
  let cancelRestore, api, pending2, disposed = false, sequence = 0, lastError, restoredScope, chain = Promise.resolve();
  let storage;
  try {
    storage = element.ownerDocument.defaultView.localStorage;
  } catch {
  }
  const args = { root, element, collection, controls, storage, scope: /* @__PURE__ */ __name(() => collection.scope, "scope") }, load = /* @__PURE__ */ __name(() => pending2 ??= import("./direct-dev-scripts-api-2OQ2VRD6.mjs").then((m) => {
    if (disposed) throw Error("Chart destroyed");
    return api = m.createScripts(args);
  }), "load"), run = /* @__PURE__ */ __name((fn) => {
    const p = chain.then(load).then(fn);
    chain = p.catch(() => {
    });
    return p;
  }, "run");
  const methods = { connect(host) {
    args.host = host;
    api?.connect(host);
  }, backtest: /* @__PURE__ */ __name((key) => run((a) => a.backtest(key)), "backtest"), add(source, options) {
    const id = ++sequence, key = "script-" + Date.now() + "-" + id;
    lastError = null;
    run((a) => a.add(source, options, key)).catch((error) => {
      if (id === sequence) lastError = error;
      button.title = error.message;
      button.textContent = "Lumen Script · 错误";
    });
    return key;
  }, update: /* @__PURE__ */ __name((...x) => run((a) => a.update(...x)), "update"), remove: /* @__PURE__ */ __name((...x) => run((a) => a.remove(...x)), "remove"), list: /* @__PURE__ */ __name(() => api?.list() || [], "list"), compile: /* @__PURE__ */ __name((source) => run((a) => a.compile(source)), "compile"), analyze: /* @__PURE__ */ __name((source) => import("./direct-dev-script-compile-GGMI5K4P.mjs").then((m) => m.analyze(source, api, args)), "analyze"), ready: /* @__PURE__ */ __name(() => run((a) => {
    if (lastError) {
      const error = lastError;
      lastError = null;
      throw error;
    }
    return a.ready();
  }), "ready"), open: /* @__PURE__ */ __name((key) => run((a) => a.open(key)), "open"), export: /* @__PURE__ */ __name((...x) => run((a) => a.export(...x)), "export"), import: /* @__PURE__ */ __name((...x) => run((a) => a.import(...x)), "import"), destroy() {
    disposed = true;
    cancelRestore?.();
    api?.destroy();
    root.removeEventListener("lumen:script-editor", open);
  } };
  methods.libraries = { list: /* @__PURE__ */ __name(() => api?.libraries.list() || [], "list"), save: /* @__PURE__ */ __name((...x) => run((a) => a.libraries.save(...x)), "save"), remove: /* @__PURE__ */ __name((...x) => run((a) => a.libraries.remove(...x)), "remove") };
  methods.alerts = { list: /* @__PURE__ */ __name(() => api?.alerts.list() || [], "list"), set: /* @__PURE__ */ __name((...x) => run((a) => a.alerts.set(...x)), "set") };
  const button = root.getElementById("script-editor"), open = /* @__PURE__ */ __name((event) => {
    const sheet = root.getElementById("mobile-sheet");
    if (sheet.open) sheet.close();
    root.querySelector(".indicator-modal")?.close();
    methods.open(typeof event?.detail?.key === "string" ? event.detail.key : void 0).catch((error) => {
      button.title = error.message;
      button.textContent = "Lumen Script · 错误";
    });
  }, "open");
  button.onclick = open;
  root.addEventListener("lumen:script-editor", open);
  function restore() {
    if (restoredScope === collection.scope) return;
    restoredScope = collection.scope;
    try {
      if (api || storage?.getItem("lumen.scripts.v1:" + collection.scope)) run((a) => a.ready()).catch(() => {
      });
    } catch {
    }
  }
  __name(restore, "restore");
  methods.restore = () => {
    if (!cancelRestore) restore();
  };
  if (queued) cancelRestore = onWorkspaceIdle(element.ownerDocument.defaultView, () => {
    cancelRestore = void 0;
    if (!disposed) restore();
  });
  else restore();
  for (const row of queued || []) run((a) => a.add(row.source, row.inputs, row.key)).catch((error) => {
    lastError = error;
  });
  return methods;
}
__name(mountScriptLauncher, "mountScriptLauncher");

// src/appearance-loader.mjs
function createAppearanceBridge(args) {
  let api, pending2, closed = false;
  const key = "lumen.chart-appearance.v2:" + args.scope;
  const load = /* @__PURE__ */ __name(() => pending2 ??= import("./direct-dev-chart-appearance-RX6N3HH3.mjs").then((m) => {
    if (closed) return;
    return api = m.mountChartAppearance({ ...args, key });
  }), "load");
  let saved = false;
  try {
    saved = !!args.canvas.ownerDocument.defaultView.localStorage.getItem(key);
  } catch {
  }
  if (saved) load();
  return { get view() {
    return api?.view;
  }, get ready() {
    return pending2 || Promise.resolve();
  }, apply: /* @__PURE__ */ __name((options) => load().then((a) => a?.applyOptions(options)), "apply"), open: /* @__PURE__ */ __name(() => load().then((a) => a?.open()), "open"), destroy() {
    closed = true;
    api?.destroy();
  } };
}
__name(createAppearanceBridge, "createAppearanceBridge");

// src/effects-loader.mjs
function createEffectsBridge(args) {
  let api, pending2, closed = false, revision = 0, epoch = 0, lastFrame, lastTrades, firstTrades, baseline, load = args.load || (() => import("./direct-dev-effects-3ADY25BV.mjs")), settings = { effects: args.effects !== false, animations: args.animations !== false };
  const win = args.canvas.ownerDocument.defaultView, allowed = /* @__PURE__ */ __name(() => settings.animations && !reducedMotion(win), "allowed");
  try {
    if (settings.effects && win.localStorage.getItem("lumen.effects.v1:" + args.scope) === "off") settings.effects = false;
  } catch {
  }
  const menu = args.root.getElementById("theme"), onMenu = /* @__PURE__ */ __name(() => {
    if (menu.open) ensure();
  }, "onMenu");
  menu?.addEventListener("toggle", onMenu);
  const ensure = /* @__PURE__ */ __name(() => closed ? Promise.resolve() : pending2 ??= load().then((m) => {
    if (closed) return;
    api = m.mountEffects({ ...args, idleDecoration: false, settings, onChange(geometry = true) {
      if (geometry) revision++;
      args.redraw();
    } });
    if (firstTrades) api.ingest(firstTrades);
    if (lastTrades && lastTrades !== firstTrades) api.ingest(lastTrades);
    firstTrades = void 0;
    if (lastFrame) {
      if (Number.isFinite(baseline)) api.frame(lastFrame[0], lastFrame[1], baseline, lastFrame[3]);
      api.frame(...lastFrame);
    }
    revision++;
    args.redraw();
    return api;
  }).catch(() => {
    pending2 = void 0;
  }), "ensure");
  const bridge = { input(kind, x, type) {
    if (kind === "stop") {
      epoch++;
      api?.input(kind);
      return;
    }
    if (!allowed()) return;
    const stamp = win.performance.now(), token = epoch;
    if (api) api.input(kind, x, type, stamp);
    else ensure().then((a) => {
      if (token === epoch) a?.input(kind, x, type, stamp);
    });
  }, wheel(...x) {
    if (!args.motion || !allowed()) return false;
    if (api) return api.wheel(...x);
    const token = epoch;
    ensure().then((a) => {
      if (token !== epoch) return;
      if (a) a.wheel(...x);
      else {
        const s = args.motion.read(), fraction = x[1], anchor = Math.floor(s.end - s.span + fraction * (s.span + s.margin) + 1e-8);
        args.motion.zoom(s.span * x[0], fraction, anchor);
      }
    });
    return true;
  }, highlight: /* @__PURE__ */ __name((ctx, view) => api?.highlight(ctx, view), "highlight"), get revision() {
    return revision;
  }, marker: /* @__PURE__ */ __name((trades, mobile, threshold, overflow) => api?.marker(trades, mobile, threshold, overflow), "marker"), ingest(rows) {
    if (closed) return;
    if (api) {
      firstTrades = void 0;
      api.ingest(rows);
    } else firstTrades ??= rows;
    lastTrades = rows;
  }, frame(v, layer, price, colors) {
    if (closed) return;
    if (lastFrame) {
      lastFrame[0] = v;
      lastFrame[1] = layer;
      lastFrame[2] = price;
      lastFrame[3] = colors;
    } else lastFrame = [v, layer, price, colors];
    if (baseline === void 0 && Number.isFinite(price)) baseline = price;
    if (api) {
      api.frame(v, layer, price, colors);
      return;
    }
    if (settings.effects && v.span <= 500 && (Number.isFinite(price) && price !== baseline || layer?.placements?.some((p) => !p.hidden && p.mode === "avatar"))) ensure();
    else if (!pending2) firstTrades = lastTrades;
  }, ready: ensure, async configure(next) {
    if (closed) return;
    for (const k of ["effects", "animations"]) if (next[k] !== void 0) {
      if (typeof next[k] !== "boolean") throw TypeError(k + " must be boolean");
      settings[k] = next[k];
    }
    try {
      win.localStorage.setItem("lumen.effects.v1:" + args.scope, settings.effects ? "on" : "off");
    } catch {
    }
    if (api) api.configure(settings);
    revision++;
    args.redraw();
  }, async freeze(ms = null) {
    const a = await ensure();
    a?.freeze(ms);
  }, async replay() {
    const a = await ensure();
    a?.replay();
  }, reset() {
    epoch++;
    lastFrame = void 0;
    baseline = void 0;
    firstTrades = lastTrades;
    api?.reset();
  }, destroy() {
    closed = true;
    epoch++;
    menu?.removeEventListener("toggle", onMenu);
    api?.destroy();
    api = pending2 = lastFrame = firstTrades = lastTrades = void 0;
    for (const k of Object.keys(args)) delete args[k];
  } };
  return bridge;
}
__name(createEffectsBridge, "createEffectsBridge");

// src/render-cache.mjs
function createTextMeasurer(ctx, limit = 512) {
  const entries = /* @__PURE__ */ new Map();
  return (text, font = ctx.font, align = ctx.textAlign) => {
    const key = font + "|" + align + "|" + text;
    let m = entries.get(key);
    if (!m) {
      m = ctx.measureText(text);
      if (entries.size >= limit) entries.delete(entries.keys().next().value);
      entries.set(key, m);
    }
    return m;
  };
}
__name(createTextMeasurer, "createTextMeasurer");
var plotTokens = "up down axis grid panel line raised ink chip sans accent price-label-ink plot-top study-1 study-2 study-3 study-4 study-5 drawing-ink".split(" ");
function createPlotStyle(body, onChange) {
  const win = body.ownerDocument.defaultView;
  let snapshot;
  function invalidate() {
    snapshot = void 0;
  }
  __name(invalidate, "invalidate");
  function changed() {
    invalidate();
    onChange();
  }
  __name(changed, "changed");
  const observer = win.MutationObserver && new win.MutationObserver(changed);
  if (observer) {
    const observed = /* @__PURE__ */ new Set();
    for (let node = body; node && !observed.has(node); node = node.parentElement || node.getRootNode()?.host) {
      observed.add(node);
      observer.observe(node, { attributes: true, attributeFilter: ["class", "style", "data-theme", "data-scheme", "data-colors", "data-mobile"] });
    }
  }
  const media = ["(prefers-color-scheme: dark)", "(forced-colors: active)", "(prefers-contrast: more)", "(hover: none)", "(prefers-reduced-motion: reduce)"].map((query) => win.matchMedia(query));
  for (const query of media) query.addEventListener("change", changed);
  win.addEventListener("resize", changed);
  return { invalidate, flush() {
    if (observer?.takeRecords?.()?.length) changed();
  }, read() {
    if (!snapshot) {
      const style = win.getComputedStyle(body), colors = /* @__PURE__ */ Object.create(null);
      const color = /* @__PURE__ */ __name((name) => colors[name] ??= style.getPropertyValue("--" + name).trim(), "color");
      for (const token of plotTokens) color(token);
      const palette = [null, color("study-1"), color("study-2"), color("study-3")];
      snapshot = { colors, color, palette, fullPalette: [...palette, color("study-4"), color("study-5")] };
    }
    return snapshot;
  }, destroy() {
    observer?.disconnect();
    win.removeEventListener("resize", changed);
    for (const query of media) query.removeEventListener("change", changed);
  } };
}
__name(createPlotStyle, "createPlotStyle");
function observePlotLegend(root, onChange) {
  const legend = root.getElementById("chart-legend"), summary = root.getElementById("study-values");
  const measure = /* @__PURE__ */ __name(() => ({ top: legend.offsetTop, height: legend.offsetHeight, summary: summary.offsetHeight > 0 }), "measure");
  let box;
  const win = legend.ownerDocument.defaultView;
  const observer = new win.ResizeObserver(() => {
    const next = measure(), previous = box;
    box = next;
    if (!previous || previous.top !== next.top || previous.height !== next.height || previous.summary !== next.summary) onChange();
  });
  observer.observe(legend);
  observer.observe(summary);
  return { read: /* @__PURE__ */ __name(() => box ??= measure(), "read"), invalidate() {
    box = void 0;
  }, destroy() {
    observer.disconnect();
  } };
}
__name(observePlotLegend, "observePlotLegend");
function createUIRectCache({ root, canvas, selector, footer, onChange, viewport }) {
  const win = canvas.ownerDocument.defaultView, tracked = /* @__PURE__ */ new Set(), dimensions = {}, frameSizes = /* @__PURE__ */ new Map();
  let dirty = true, rects = [], measuredSize, initialized = false, pending2 = 0;
  function readSize(node, force = false) {
    if (!viewport) return;
    let size = frameSizes.get(node);
    if (force || !size || size.width === 0 || size.height === 0) {
      size = { width: node.clientWidth, height: node.clientHeight };
      frameSizes.set(node, size);
    }
    return size;
  }
  __name(readSize, "readSize");
  function measure() {
    const origin = canvas.getBoundingClientRect(), elements = [...root.querySelectorAll(selector)];
    const foot = footer?.();
    if (foot) elements.push(foot);
    if (viewport) {
      const next2 = new Set(elements);
      for (const node of tracked) if (!next2.has(node)) {
        resize.unobserve(node);
        tracked.delete(node);
      }
      for (const node of next2) if (!tracked.has(node)) {
        resize.observe(node);
        tracked.add(node);
      }
    }
    if (measuredSize !== null) measuredSize = origin;
    observer.takeRecords?.();
    const next = [];
    for (const node of elements) {
      const r = node.getBoundingClientRect();
      if (r.width && r.height) next.push({ left: r.left - origin.left, right: r.right - origin.left, top: r.top - origin.top, bottom: r.bottom - origin.top, kind: node.id === "drawing-selection" ? "drawing-toolbar" : "legend" });
    }
    const changed = !initialized || next.length !== rects.length || next.some((r, i) => {
      const p = rects[i];
      return r.left !== p.left || r.right !== p.right || r.top !== p.top || r.bottom !== p.bottom || r.kind !== p.kind;
    });
    if (changed || !viewport) rects = next;
    initialized = true;
    dirty = false;
    return changed;
  }
  __name(measure, "measure");
  function refresh(sizeChanged = false) {
    if (pending2) win.cancelAnimationFrame(pending2);
    pending2 = 0;
    if (perfMeasure("uiRects", measure) || sizeChanged === true) onChange();
  }
  __name(refresh, "refresh");
  function invalidate() {
    dirty = true;
    if (viewport && initialized && !pending2) pending2 = win.requestAnimationFrame(refresh);
  }
  __name(invalidate, "invalidate");
  function invalidateLayout(beforeDraw = false) {
    frameSizes.clear();
    if (beforeDraw) initialized = false;
    invalidate();
  }
  __name(invalidateLayout, "invalidateLayout");
  function windowResized() {
    invalidateLayout(true);
    if (viewport) onChange();
  }
  __name(windowResized, "windowResized");
  const observer = new win.MutationObserver((records) => {
    for (const r of records) {
      if (r.target === canvas || r.target.closest?.("#trade-layer,.lumen-effects")) continue;
      if (r.type === "attributes" && r.oldValue === r.target.getAttribute(r.attributeName)) continue;
      const el = r.target.nodeType === 3 ? r.target.parentElement : r.target;
      if (r.attributeName === "class" && (el?.id === "info" || el?.classList?.contains("series-annualized"))) continue;
      if (el?.closest?.(".chart-legend,.pane-study-labels,#history-note,#drawing-selection,#position-settings,#alert-axis-create,#alert-toast,.plot-context-menu,.drawing-flyout,.drawing-text-editor,.chart-tools") || r.type === "childList" && r.target === canvas.parentElement) {
        if (!dirty) {
          invalidate();
          if (!viewport) onChange();
        }
        break;
      }
    }
  });
  const config = { subtree: true, childList: true, attributes: true, attributeOldValue: true, attributeFilter: ["hidden", "style", "class"] };
  observer.observe(canvas.parentElement, config);
  for (const el of root.querySelectorAll(".chart-tools,#drawing-selection,#position-settings,#alert-toast")) observer.observe(el, config);
  const resize = new win.ResizeObserver((entries) => {
    if (viewport) {
      let sizeChanged = false;
      for (const { target, contentRect } of entries) {
        if (target === canvas || target === viewport || target === root.host) {
          const key = target === canvas ? "canvas" : target === viewport ? "viewport" : "host";
          const width = Math.round(contentRect.width), height = Math.round(contentRect.height);
          const previous = dimensions[key], drawn = frameSizes.get(target);
          if (previous?.width !== width || previous.height !== height) {
            dimensions[key] = { width, height };
            sizeChanged = true;
          } else if (drawn && (drawn.width !== width || drawn.height !== height)) {
            sizeChanged = true;
          }
        }
      }
      if (sizeChanged) frameSizes.clear();
      if (initialized) refresh(sizeChanged);
      else if (sizeChanged) onChange();
      return;
    }
    const first = measuredSize;
    measuredSize = null;
    if (first && entries[0].contentRect.width === first.width && entries[0].contentRect.height === first.height) return;
    dirty = true;
    onChange();
  });
  resize.observe(canvas);
  if (viewport) {
    resize.observe(viewport);
    if (root.host) resize.observe(root.host);
  }
  win.addEventListener("resize", windowResized);
  win.addEventListener("scroll", invalidate, true);
  return { invalidate: invalidateLayout, dimensions, readSize, read(force = false) {
    if (!initialized || !viewport && (force || dirty)) perfMeasure("uiRects", measure);
    return rects;
  }, destroy() {
    if (pending2) win.cancelAnimationFrame(pending2);
    observer.disconnect();
    resize.disconnect();
    tracked.clear();
    frameSizes.clear();
    win.removeEventListener("resize", windowResized);
    win.removeEventListener("scroll", invalidate, true);
  } };
}
__name(createUIRectCache, "createUIRectCache");

// src/deferred-ui.mjs
function mountDeferredUI({ root, menu, load, mount, args }) {
  let instance, pending2, disposed = false;
  async function ensure() {
    if (disposed || instance) return instance;
    if (pending2) return pending2;
    root.setAttribute("aria-busy", "true");
    root.textContent = "正在载入…";
    pending2 = (async () => {
      try {
        const module = await load();
        if (disposed) return;
        root.replaceChildren();
        instance = module[mount]({ ...args, root });
        return instance;
      } catch (error) {
        if (!disposed) {
          root.replaceChildren();
          const message = root.ownerDocument.createElement("span");
          message.setAttribute("role", "alert");
          message.textContent = "组件载入失败 · ";
          const retry = root.ownerDocument.createElement("button");
          retry.type = "button";
          retry.textContent = "重试";
          retry.onclick = () => {
            ensure();
          };
          root.append(message, retry);
        }
      } finally {
        pending2 = null;
        if (!disposed) root.setAttribute("aria-busy", "false");
      }
    })();
    return pending2;
  }
  __name(ensure, "ensure");
  const onToggle = /* @__PURE__ */ __name(() => {
    if (menu.open) ensure();
  }, "onToggle");
  menu.addEventListener("toggle", onToggle);
  if (menu.open) ensure();
  return { load: ensure, refresh() {
    instance?.refresh();
  }, destroy() {
    disposed = true;
    menu.removeEventListener("toggle", onToggle);
    instance?.destroy?.();
  } };
}
__name(mountDeferredUI, "mountDeferredUI");

// src/wallet-flow-view.mjs
function flowLabel(filter, translate = String) {
  if (filter.group === "custom" && filter.label) return filter.label;
  return translate(filter.group === "whale" ? "鲸鱼" : filter.group === "watched" ? "关注" : filter.group === "custom" ? "自定义标签" : "全部");
}
__name(flowLabel, "flowLabel");
function drawWalletFlow(...args) {
  return perfMeasure("walletFlow", () => renderWalletFlow(...args));
}
__name(drawWalletFlow, "drawWalletFlow");
function renderWalletFlow(ctx, data, { start, end, x, top, bottom, width, step, up, down, accent, grid }) {
  const dense = step < 1, columns = [];
  if (dense) {
    let column;
    for (let i = start; i < end; i++) {
      const pixel = Math.floor(x(i));
      if (column?.pixel === pixel) column.value += data.net[i];
      else {
        column = { pixel, value: data.net[i] };
        columns.push(column);
      }
    }
  }
  let max = 0;
  if (dense) {
    for (const c of columns) max = Math.max(max, Math.abs(c.value));
  } else for (let i = start; i < end; i++) max = Math.max(max, Math.abs(data.net[i]));
  max = max || 1;
  const center = top + 24 + (bottom - top - 31) / 2, half = Math.max(6, (bottom - top - 31) / 2), y = /* @__PURE__ */ __name((v) => center - v / max * half, "y");
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, top + 23, width, bottom - top - 23);
  ctx.clip();
  ctx.strokeStyle = grid;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(0, center);
  ctx.lineTo(width, center);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 0.65;
  if (dense) {
    for (const c of columns) {
      if (!c.value) continue;
      ctx.fillStyle = c.value >= 0 ? up : down;
      ctx.fillRect(c.pixel, Math.min(center, y(c.value)), 1, Math.max(1, Math.abs(y(c.value) - center)));
    }
  } else for (let i = start; i < end; i++) {
    const value = data.net[i];
    if (!value) continue;
    ctx.fillStyle = value >= 0 ? up : down;
    ctx.fillRect(x(i) - Math.min(10, step * 0.6) / 2, Math.min(center, y(value)), Math.max(1, Math.min(10, step * 0.6)), Math.max(1, Math.abs(y(value) - center)));
  }
  let min = Infinity, high = -Infinity;
  for (let i = start; i < end; i++) {
    min = Math.min(min, data.cumulative[i]);
    high = Math.max(high, data.cumulative[i]);
  }
  const pad = (high - min) * 0.1 || 1;
  min -= pad;
  high += pad;
  const cy = /* @__PURE__ */ __name((v) => bottom - 5 - (v - min) / (high - min) * Math.max(8, bottom - top - 32), "cy");
  ctx.globalAlpha = 1;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  if (dense) {
    let begun = false;
    for (const i of lineSamples(data.cumulative, start, end, x)) {
      if (i === null) {
        begun = false;
        continue;
      }
      if (begun) ctx.lineTo(x(i), cy(data.cumulative[i]));
      else ctx.moveTo(x(i), cy(data.cumulative[i]));
      begun = true;
    }
  } else for (let i = start; i < end; i++) i === start ? ctx.moveTo(x(i), cy(data.cumulative[i])) : ctx.lineTo(x(i), cy(data.cumulative[i]));
  ctx.stroke();
  ctx.restore();
  return { min: -max, max };
}
__name(renderWalletFlow, "renderWalletFlow");
var flowPaneVisible = /* @__PURE__ */ __name((model) => model.options.enabled && model.count > 0, "flowPaneVisible");
var summaries = /* @__PURE__ */ new WeakMap();
function flowReadout(data, start, end, index, unit, format, compact = false) {
  let sum = summaries.get(data);
  if (!sum || sum.start !== start || sum.end !== end) {
    sum = { start, end, net: 0, buys: 0, sells: 0, unknown: 0 };
    for (let i = start; i < end; i++) for (const key of ["net", "buys", "sells", "unknown"]) sum[key] += data[key][i];
    summaries.set(data, sum);
  }
  const value = index == null ? sum : Object.fromEntries(["net", "buys", "sells", "unknown"].map((k) => [k, data[k][index]]));
  return (index == null ? compact ? "可见" : "可见区间" : compact ? "本根" : "当前K线") + " 净 " + format(value.net) + " " + unit + " · 买" + value.buys + "/卖" + value.sells + (compact ? " · 总Σ" : " · 总计 Σ ") + format(data.cumulative.at(-1)) + (value.unknown ? " · " + value.unknown + "笔未估值" : "");
}
__name(flowReadout, "flowReadout");

// src/deferred-studies.mjs
function createStudyCache(options = {}) {
  let cache, input, count, pending2;
  const load = /* @__PURE__ */ __name(() => pending2 ??= import("./direct-dev-studies-DPNSZXTT.mjs").then((module) => {
    cache = module.createStudyCache(options);
    if (input) cache.reset(input, count);
    options.onReady?.();
  }).catch((error) => {
    pending2 = null;
    options.onError?.(error);
  }), "load");
  return { reset(bars, n) {
    input = bars;
    count = n;
    cache?.reset(bars, n);
  }, update(bars, n, index) {
    input = bars;
    count = n;
    cache?.update(bars, n, index);
  }, get(key) {
    if (!cache) {
      load();
      return;
    }
    return cache.get(key);
  } };
}
__name(createStudyCache, "createStudyCache");

// src/indicator-renderer.mjs
function indicatorInk(def, output, params = {}, color = () => void 0) {
  const raw = def.inputs.some((i) => i.type === "color" && i.key === output.color) ? params[output.color] : output.color;
  return color(raw) || raw;
}
__name(indicatorInk, "indicatorInk");
function drawIndicator(...args) {
  return perfMeasure("indicators", () => renderIndicator(...args));
}
__name(drawIndicator, "drawIndicator");
function renderIndicator(ctx, def, outputs, view) {
  const { start: from, end: to, x, y, top, bottom, width, step, color, params = {} } = view;
  let start = from, end = to;
  if (def.paint) return def.paint(ctx, outputs, view);
  if (def.display) {
    const future = end === outputs[def.outputs[0].key].length ? def.future?.(outputs) || 0 : 0;
    outputs = def.display(outputs);
    end += future;
  }
  const ink = /* @__PURE__ */ __name((o) => indicatorInk(def, o, params, color), "ink");
  function segments(a, b, visit) {
    let first = -1;
    for (let i = start; i <= end; i++) {
      const finite = i < end && Number.isFinite(a[i]) && (!b || Number.isFinite(b[i]));
      if (finite && first < 0) first = i;
      if (!finite && first >= 0) {
        visit(first, i);
        first = -1;
      }
    }
  }
  __name(segments, "segments");
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, top, width, bottom - top);
  ctx.clip();
  def.outputs.forEach((o, k) => {
    const values = outputs[o.key];
    if (!values) return;
    ctx.strokeStyle = ctx.fillStyle = ink(o);
    ctx.lineWidth = def.id === "ICHIMOKU" ? 1 : 1.25;
    if (def.id === "SUPER" && def.paintLine) {
      def.paintLine(ctx, values, { start, end, x, y, step });
      return;
    }
    if (o.style === "histogram") {
      ctx.globalAlpha = 0.65;
      const zero = y(0), barWidth = Math.max(1, Math.min(14, step * 0.6));
      for (let i = start; i < end; i++) if (Number.isFinite(values[i])) ctx.fillRect(x(i) - barWidth / 2, Math.min(zero, y(values[i])), barWidth, Math.max(1, Math.abs(y(values[i]) - zero)));
      ctx.globalAlpha = 1;
    } else {
      if (o.style === "band" || o.style === "area") {
        const lower = o.style === "band" ? outputs[def.outputs[k + 1].key] : null;
        ctx.globalAlpha = o.style === "band" ? 0.1 : 0.12;
        if (o.style === "band" && def.paintBand) def.paintBand(ctx, values, lower, { start, end, x, y, color });
        else segments(values, lower, (first, last) => {
          ctx.beginPath();
          ctx.moveTo(x(first), y(values[first]));
          if (step < 1) {
            for (const i of lineSamples(values, first, last, x)) if (i !== null) ctx.lineTo(x(i), y(values[i]));
            const back = lower ? lineSamples(lower, first, last, x).filter((i) => i !== null) : [first, last - 1];
            for (let n = back.length - 1; n >= 0; n--) {
              const i = back[n];
              ctx.lineTo(x(i), y(lower ? lower[i] : 0));
            }
          } else {
            for (let i = first + 1; i < last; i++) ctx.lineTo(x(i), y(values[i]));
            for (let i = last - 1; i >= first; i--) ctx.lineTo(x(i), y(lower ? lower[i] : 0));
          }
          ctx.closePath();
          ctx.fill();
        });
        ctx.globalAlpha = 1;
      }
      if (step < 1) {
        ctx.beginPath();
        let begun = false;
        for (const i of lineSamples(values, start, end, x)) {
          if (i === null) {
            begun = false;
            continue;
          }
          if (begun) ctx.lineTo(x(i), y(values[i]));
          else ctx.moveTo(x(i), y(values[i]));
          begun = true;
        }
        ctx.stroke();
      } else segments(values, null, (first, last) => {
        ctx.beginPath();
        ctx.moveTo(x(first), y(values[first]));
        for (let i = first + 1; i < last; i++) ctx.lineTo(x(i), y(values[i]));
        ctx.stroke();
      });
    }
  });
  ctx.restore();
}
__name(renderIndicator, "renderIndicator");
function indicatorExtent(def, outputs, start, end) {
  let min = Infinity, max = -Infinity, hasValues = false;
  if (def.outputs.some((o) => ["histogram", "area"].includes(o.style))) min = max = 0;
  for (const values of Object.values(outputs)) for (let i = start; i < end; i++) if (Number.isFinite(values[i])) {
    hasValues = true;
    min = Math.min(min, values[i]);
    max = Math.max(max, values[i]);
  }
  if (!hasValues || !Number.isFinite(min) || !Number.isFinite(max)) return null;
  if (def.range && def.range !== "auto") return def.range;
  const pad = (max - min) * 0.1 || Math.abs(max) * 0.05 || 1;
  return { min: min - pad, max: max + pad };
}
__name(indicatorExtent, "indicatorExtent");
function indicatorTick(def, value) {
  const r = def.range;
  return ["VOL", "OBV"].includes(def.id) ? formatVolume(value) : value.toFixed(r && r.max - r.min >= 10 && Number.isInteger(r.min) && Number.isInteger(r.max) ? 0 : def.precision ?? 2);
}
__name(indicatorTick, "indicatorTick");

// src/alert-runtime.mjs
var permissionRequests = /* @__PURE__ */ new WeakSet();
function mountAlertControls({ root, body, scope, registry, redraw, formatPrice, currentPrice, storage, context, deferList = false, book: providedBook }, appendRows) {
  const $ = /* @__PURE__ */ __name((id) => root.getElementById(id), "$"), doc = body.ownerDocument, win = doc.defaultView;
  const book = providedBook || createAlertBook(scope, { storage }), protection = createAlertProtection(registry);
  let toastTimer, external, advanced, pending2, disposed = false;
  const ensure = /* @__PURE__ */ __name(() => {
    if (book.current === null) book.baseline(currentPrice());
    return pending2 ??= import("./direct-dev-alert-advanced-PHGN2B2G.mjs").then((m) => {
      if (!disposed) advanced = m.mountAdvancedAlerts({ root, body, scope, storage, book, context, render: renderList, redraw, toast, notify: /* @__PURE__ */ __name((text, id) => notify(text, id, true), "notify"), permission: requestPermission, scriptRows: /* @__PURE__ */ __name(() => external?.list?.() || [], "scriptRows"), scriptImport: /* @__PURE__ */ __name((row, check) => external?.import?.(row, check), "scriptImport"), rearmExternal: /* @__PURE__ */ __name((id) => external?.rearm?.(id), "rearmExternal") });
      return advanced;
    }).catch(() => {
      pending2 = null;
      toast("提醒组件载入失败，请重试");
    });
  }, "ensure");
  const node = /* @__PURE__ */ __name((tag, text) => Object.assign(doc.createElement(tag), { textContent: text }), "node");
  function toast(text) {
    const output = $("alert-toast");
    output.textContent = text;
    output.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      output.hidden = true;
      redraw();
    }, 8e3);
    redraw();
  }
  __name(toast, "toast");
  let cancelList, listLoad;
  function renderList() {
    cancelList?.();
    cancelList = void 0;
    const rows = book.list(), total = rows.length + (external?.count?.() || 0);
    $("alert-count").textContent = total ? " (" + total + ")" : "";
    const listNode = $("alert-list");
    listNode.replaceChildren();
    if (!rows.length && !external) listNode.append(node("p", "暂无提醒 · Alt+A 设置十字线价格"));
    if (rows.length) {
      if (!appendRows) {
        listLoad ??= import("./direct-dev-alert-list-view-OG6S4I2U.mjs").then((module) => {
          appendRows = module.appendAlertRows;
          if (!disposed) renderList();
        }).catch((error) => {
          listLoad = null;
          if (!disposed) toast(error.message);
        });
        return;
      }
      appendRows(rows, listNode, { node, formatPrice, book, actions: { cancel: /* @__PURE__ */ __name((id) => advanced?.cancel(id), "cancel"), rebase: /* @__PURE__ */ __name((id) => advanced?.rebase(id), "rebase") }, renderList, redraw });
    }
    external?.render(listNode, doc);
    advanced?.decorate();
  }
  __name(renderList, "renderList");
  function notify(text, id, skipAdvanced = false) {
    if (!skipAdvanced) advanced?.fire(id, text);
    let sent = false;
    if (win.Notification?.permission === "granted") try {
      new win.Notification("Lumen 提醒", { body: text, tag: "lumen-alert-" + id, requireInteraction: advanced?.ringing(id) || false });
      sent = true;
    } catch {
    }
    if (!sent) toast(text);
  }
  __name(notify, "notify");
  function requestPermission() {
    const Notification = win.Notification;
    if (!Notification || Notification.permission !== "default" || permissionRequests.has(win)) return;
    permissionRequests.add(win);
    try {
      if (win.localStorage.getItem("lumen.alert-permission-requested.v1")) return;
      win.localStorage.setItem("lumen.alert-permission-requested.v1", "true");
    } catch {
    }
    try {
      Promise.resolve(Notification.requestPermission()).catch(() => {
      });
    } catch {
    }
  }
  __name(requestPermission, "requestPermission");
  const menu = $("price-alerts"), onToggle = /* @__PURE__ */ __name(() => {
    if (menu.open) {
      if (cancelList || !appendRows) renderList();
      ensure();
    }
  }, "onToggle");
  menu.addEventListener?.("toggle", onToggle);
  let savedAdvanced = false;
  try {
    savedAdvanced = !!["lumen.alert-defaults.v2", "lumen.alert-script-options.v2:" + scope, "lumen.alert-snoozes.v2:" + scope].some((key) => (storage || win.localStorage)?.getItem(key));
  } catch {
  }
  if (book.list().some((r) => r.options) || savedAdvanced) ensure();
  if (deferList && !book.list().length) cancelList = onWorkspaceIdle(win, renderList);
  else renderList();
  return {
    open: /* @__PURE__ */ __name(async () => {
      await ensure();
      advanced?.open();
    }, "open"),
    createAdvanced: /* @__PURE__ */ __name(async (spec) => {
      await ensure();
      await advanced?.ready();
      return advanced?.create(spec);
    }, "createAdvanced"),
    configure: /* @__PURE__ */ __name(async (id, options) => {
      await ensure();
      await advanced?.ready();
      return advanced?.configure(id, options);
    }, "configure"),
    export: /* @__PURE__ */ __name(async (options) => {
      await ensure();
      return advanced?.export(options);
    }, "export"),
    import: /* @__PURE__ */ __name(async (json, options) => {
      await ensure();
      await advanced?.ready();
      return advanced?.import(json, options);
    }, "import"),
    setDefaults: /* @__PURE__ */ __name(async (options) => {
      await ensure();
      return advanced?.setDefaults(options);
    }, "setDefaults"),
    alarm: /* @__PURE__ */ __name(async (action, id, minutes) => {
      await ensure();
      return advanced?.alarm(action, id, minutes);
    }, "alarm"),
    attach(provider) {
      external = provider;
      renderList();
      return { refresh: renderList, permission: requestPermission, notify, detach() {
        external = null;
        renderList();
      } };
    },
    list: book.list,
    get current() {
      return book.current;
    },
    createAt(price, condition, { requestNotification = true } = {}) {
      if (book.current === null) book.baseline(currentPrice());
      const level = Number.isFinite(price) && price > 0 ? Number(formatPrice(price).replaceAll(",", "")) : NaN;
      const first = book.list().length === 0, row = book.add(level, condition);
      if (!row) {
        toast("请先等待实时价格，并将十字线移入价格区");
        return null;
      }
      if (first && requestNotification) requestPermission();
      advanced?.applyDefaults(row.id);
      renderList();
      redraw();
      return row;
    },
    remove(id) {
      const exists = book.list().some((r) => r.id === id);
      advanced?.cancel(id);
      book.remove(id);
      renderList();
      redraw();
      return exists;
    },
    rearm(id) {
      const result = book.rearm(id);
      advanced?.rebase(id);
      renderList();
      redraw();
      return result;
    },
    setCondition(id, value) {
      const result = book.setCondition(id, value);
      advanced?.rebase(id);
      renderList();
      redraw();
      return result;
    },
    baseline(price) {
      book.baseline(price);
      advanced?.reset();
    },
    liveTick(event) {
      const extra = advanced?.observe(event) || [], fired = book.observe(event);
      if (!fired.length) return extra;
      renderList();
      redraw();
      for (const row of fired) {
        const text = scope + " " + ALERT_CONDITIONS[row.condition] + " " + formatPrice(row.price) + " · 现价 " + formatPrice(event.price);
        notify(text, row.id);
      }
      return [...extra, ...fired];
    },
    draw(ctx, { width, axisRight, top, bottom, y, color, chipFor }, occupied, rows = book.list()) {
      const rects = [], tags = [];
      for (const row of rows) {
        if (row.options && row.options.kind !== "price") continue;
        const py = y(row.price);
        if (py < top || py > bottom) continue;
        const ink = color(row.status === "armed" ? "accent" : "axis");
        ctx.save();
        ctx.strokeStyle = ink;
        ctx.globalAlpha = row.status === "armed" ? 0.8 : 0.4;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(0, py);
        ctx.lineTo(width, py);
        ctx.stroke();
        ctx.restore();
        rects.push({ left: 0, right: width, top: py - 2, bottom: py + 2, kind: "alert-line" });
        let chip = chipFor?.(row.id);
        for (const dy of chipFor ? [] : [0, 20, -20, 40, -40, 60, -60]) {
          const box = { left: width, right: axisRight - 2, top: py + dy - 9, bottom: py + dy + 9, kind: "alert-chip" };
          if (box.top >= top && box.bottom <= bottom && ![...occupied, ...tags].some((r) => rectsOverlap(box, r, 2))) {
            chip = box;
            break;
          }
        }
        if (chip) {
          ctx.save();
          ctx.font = numericFont(ctx, color("sans"), 11);
          ctx.fillStyle = color("raised");
          ctx.beginPath();
          ctx.roundRect(chip.left, chip.top, chip.right - chip.left, 18, 3);
          ctx.fill();
          ctx.fillStyle = ink;
          ctx.textAlign = "right";
          ctx.fillText("🔔 " + formatPrice(row.price), axisRight - 6, chip.top + 13, axisRight - width - 8);
          ctx.restore();
          tags.push(chip);
          rects.push(chip);
        }
      }
      protection.update(rects);
      return { tags, rects };
    },
    destroy() {
      disposed = true;
      cancelList?.();
      advanced?.destroy();
      menu.removeEventListener?.("toggle", onToggle);
      clearTimeout(toastTimer);
      protection.destroy();
    }
  };
}
__name(mountAlertControls, "mountAlertControls");

// src/candle-protection.mjs
var protectionWindows = /* @__PURE__ */ new WeakMap();
function candleProtection(bars, start, end, span, x, y, step, d, cap, revision, markers) {
  const recent = [], wide = span > 500, first = wide ? Math.max(start, end - 3) : start;
  if (markers || wide) {
    const candles = [];
    collectCandleProtection(bars, first, end, span, x, y, step, d, cap, recent, candles);
    return { recent, candles };
  }
  collectCandleProtection(bars, Math.max(start, end - 3), end, span, x, y, step, d, cap, recent, null);
  let window = protectionWindows.get(bars);
  if (!window || window.revision !== revision || window.start > first || window.end < end) {
    const begin = Math.floor(first / 128) * 128, limit = Math.min(bars.length / 5, Math.ceil(end / 128) * 128);
    window = { start: begin, end: limit, revision, data: bars.slice(begin * 5, limit * 5) };
    protectionWindows.set(bars, window);
  }
  let boxes;
  return { recent, get candles() {
    if (!boxes) {
      boxes = [];
      collectCandleProtection(window.data, first, end, span, x, y, step, d, cap, null, boxes, window.start);
    }
    return boxes;
  } };
}
__name(candleProtection, "candleProtection");

// src/drawing-renderer.mjs
var optionalKinds = [...longtailKinds, "斐波那契", "平行通道", "延长线", "文字", "箭头", "测量", "箭头标记"];
var extras;
var pending;
function loadDrawingTools() {
  return pending ??= import("./direct-dev-drawing-extras-VNPF4BST.mjs").then((m) => extras = m).catch((error) => {
    pending = void 0;
    throw error;
  });
}
__name(loadDrawingTools, "loadDrawingTools");
function renderDrawingLayer(ctx, rows, view, selected = -1, preview = null) {
  const { x, y, width, top, bottom, color, formatPrice, axisRight } = view, rects = [], tags = [], chips = [], diagnostics = [];
  const stroke = /* @__PURE__ */ __name((ax, ay, bx, by, ink) => {
    ctx.strokeStyle = ink;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }, "stroke");
  if (rows.length) {
    ctx.save();
    ctx.font = numericFont(ctx, color("sans"), 11);
  }
  for (let i = 0; i < rows.length; i++) {
    const row = i === selected && preview ? preview : rows[i];
    if (row[4]?.hidden || !drawingBefore(row, view.until)) continue;
    const [kind, a, b, label, style] = row, active = i === selected;
    const ink = color(style?.color || "accent"), ax = x(a[0]), ay = y(a[1]), bx = x(b[0]), by = y(b[1]), handles = [], points = expandedPoints(row);
    if (!extras && (points || optionalKinds.includes(kind))) {
      loadDrawingTools().then(() => view.onReady?.()).catch(() => {
      });
      continue;
    }
    const boxes = drawingBounds(row, view).filter((r) => r.right > r.left && r.bottom > r.top);
    rects.push(...boxes);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, top, width, bottom - top);
    ctx.clip();
    ctx.textAlign = "left";
    ctx.lineWidth = style?.width || (active ? 1.5 : 1);
    ctx.setLineDash(style?.style === "dashed" ? [5, 4] : []);
    if (isPosition(kind)) {
      const p = label, left = Math.max(1, Math.min(ax, bx)), right = Math.min(width - 2, Math.max(ax, bx)), ty = y(p.tp), sy = y(p.sl);
      const math = positionSize(kind === "多头仓位" ? "long" : "short", a[1], p.tp, p.sl, p.account, p.risk);
      for (const [price, yy, tone, title] of [[p.tp, ty, "up", "TP"], [p.sl, sy, "down", "SL"]]) {
        ctx.save();
        ctx.fillStyle = color(tone);
        ctx.globalAlpha = 0.12;
        ctx.fillRect(left, Math.min(ay, yy), Math.max(0, right - left), Math.abs(ay - yy));
        ctx.restore();
        stroke(left, yy, right, yy, color(tone));
        const zoneTop = Math.max(top + 24, Math.min(ay, yy) + 2), zoneBottom = Math.min(bottom - 2, Math.max(ay, yy) - 2);
        if (right - left > 65 && zoneBottom - zoneTop > 14) {
          const headline = title + " " + formatPrice(price), rr = title === "TP" && math ? "R:R " + math.rr.toFixed(2) : "";
          const combined = rr && ctx.measureText(headline + " · " + rr).width <= right - left - 10;
          const ticks = Math.abs(price - a[1]) / 10 ** -(view.pricePrecision ?? 2), lines = [headline + (combined ? " · " + rr : ""), (title === "TP" ? "+" : "−") + (Math.abs(price / a[1] - 1) * 100).toFixed(2) + "% · " + Math.abs(price - a[1]).toFixed(2) + " " + (view.localLabel?.("点") ?? "点"), ticks.toFixed(0) + " ticks"];
          if (rr && !combined) lines.splice(1, 0, rr);
          const visible = lines.filter((text) => ctx.measureText(text).width <= right - left - 10).slice(0, Math.floor((zoneBottom - zoneTop) / 14));
          ctx.fillStyle = color("ink");
          const baseline = (zoneTop + zoneBottom - visible.length * 14) / 2 + 11;
          visible.forEach((text, n) => ctx.fillText(text, left + 5, baseline + n * 14));
        }
      }
      stroke(left, ay, right, ay, ink);
      handles.push({ handle: 1, x: ax, y: ay }, { handle: 2, x: bx, y: ay }, { handle: 3, x: ax, y: ty }, { handle: 4, x: ax, y: sy });
    } else if ((points || optionalKinds.includes(kind)) && extras?.renderExtra(ctx, row, view, ink)) {
      if (points) points.forEach((p, i2) => handles.push({ handle: i2 + 1, x: x(p[0]), y: y(p[1]) }));
      else {
        handles.push({ handle: 1, x: ax, y: ay });
        if (!["文字", "箭头标记", "水平射线", "交叉线"].includes(kind)) handles.push({ handle: 2, x: bx, y: by });
        if (["平行通道", "安德鲁斯叉", "斐波扩展", "三角形"].includes(kind)) handles.push({ handle: 3, x: x(label[0]), y: y(label[1]) });
      }
    } else {
      if (kind === "水平线") stroke(0, ay, width, ay, ink);
      else if (kind === "垂直线") stroke(ax, top, ax, bottom, ink);
      else if (kind === "矩形") {
        ctx.strokeStyle = ink;
        ctx.strokeRect(ax, ay, bx - ax, by - ay);
      } else if (kind === "射线") {
        const [edge, yy] = rayEndpoint(ax, ay, bx, by, view);
        stroke(ax, ay, edge, yy, ink);
      } else stroke(ax, ay, bx, by, ink);
      handles.push({ handle: 1, x: ax, y: ay });
      if (!["水平线", "垂直线", "文字"].includes(kind)) handles.push({ handle: 2, x: bx, y: by });
    }
    if (active && !style?.locked) for (const h of handles) {
      ctx.beginPath();
      ctx.arc(h.x, h.y, view.touch ? 7 : 4, 0, Math.PI * 2);
      ctx.fillStyle = color("panel");
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.stroke();
    }
    ctx.restore();
    if (view.deferTags) {
      for (const [value, tone] of isPosition(kind) ? [[a[1], ink], [label.tp, color("up")], [label.sl, color("down")]] : kind === "水平线" ? [[a[1], ink]] : []) {
        const yy = y(value);
        if (yy >= top && yy <= bottom) chips.push({ kind: "drawing-price", y: yy, value, color: tone, priority: 60 });
      }
    }
    if (!view.deferTags && kind === "水平线" && ay >= top + 9 && ay <= bottom - 9) {
      const box = { left: width, right: axisRight - 2, top: ay - 9, bottom: ay + 9, kind: "drawing-price" };
      tags.push(box);
      rects.push(box);
      ctx.save();
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.roundRect(width, ay - 9, axisRight - width - 2, 18, 3);
      ctx.fill();
      ctx.fillStyle = color("price-label-ink");
      ctx.textAlign = "right";
      ctx.fillText(formatPrice(a[1]), axisRight - 6, ay + 4, axisRight - width - 8);
      ctx.restore();
    }
    diagnostics.push({ index: i, kind, anchors: structuredClone(row), handles: handles.filter((h) => h.x >= 0 && h.x <= width && h.y >= top && h.y <= bottom), boxes });
  }
  if (rows.length) ctx.restore();
  return { rects, tags, chips, diagnostics };
}
__name(renderDrawingLayer, "renderDrawingLayer");

// post-paint:workspace
import { html as __WORKSPACE_HTML__, css as __WORKSPACE_CSS__, layout as __WORKSPACE_LAYOUT__ } from "./direct-assets.mjs";

// src/view-events.mjs
function createViewEvents(emit) {
  let lastFrom, lastTo, lastCount, lastInterval, crosshairTime, lastPrice, lastX, lastY;
  function onPublicRange(from, to, count, intervalMs) {
    if (from === lastFrom && to === lastTo && count === lastCount && intervalMs === lastInterval) return;
    lastFrom = from;
    lastTo = to;
    lastCount = count;
    lastInterval = intervalMs;
    emit("range", { from, to, count, intervalMs });
  }
  __name(onPublicRange, "onPublicRange");
  function onPublicCrosshair(time, price, x, y) {
    if (time === crosshairTime && price === lastPrice && x === lastX && y === lastY) return;
    crosshairTime = time;
    lastPrice = price;
    lastX = x;
    lastY = y;
    emit("crosshair", time === null ? null : { time, price, x, y });
  }
  __name(onPublicCrosshair, "onPublicCrosshair");
  return { onPublicRange, onPublicCrosshair };
}
__name(createViewEvents, "createViewEvents");

// src/workspace-shell.mjs
var templates = /* @__PURE__ */ new WeakMap();
function prepareWorkspaceShell(doc, hostCSS, markup) {
  let template = templates.get(doc);
  if (!template) {
    template = doc.createElement("template");
    if (!template.content) return null;
    const close = markup.startsWith("<style>") ? markup.indexOf("</style>") : -1;
    template.innerHTML = close < 0 ? markup : markup.slice(close + 8);
    const hostStyle = doc.createElement("style");
    hostStyle.textContent = close < 0 ? hostCSS : hostCSS + "\n" + markup.slice(7, close);
    template.content.prepend(hostStyle);
    const shell = template.content;
    const card = shell.querySelector?.(".appearance-card");
    if (card) card.append(shell.getElementById("mobile-tools"), shell.getElementById("panels"));
    templates.set(doc, template);
  }
  return template;
}
__name(prepareWorkspaceShell, "prepareWorkspaceShell");
function cloneWorkspaceShell(doc, hostCSS, markup) {
  const template = prepareWorkspaceShell(doc, hostCSS, markup);
  return template ? doc.importNode(template.content, true) : null;
}
__name(cloneWorkspaceShell, "cloneWorkspaceShell");
function adoptPlotCanvas(root, canvas) {
  const plot = root.getElementById("plot");
  canvas.removeAttribute("style");
  for (const { name, value } of plot.attributes) canvas.setAttribute(name, value);
  delete canvas.lumenFoundationView;
  delete canvas.dataset.count;
  plot.replaceWith(canvas);
}
__name(adoptPlotCanvas, "adoptPlotCanvas");

// src/crypto-loader.mjs
function createCryptoBridge(args) {
  let pending2, loaded, closed = false;
  const load = /* @__PURE__ */ __name(() => pending2 ??= import("./direct-dev-crypto-workspace-UBN3FM2K.mjs").then((m) => {
    if (closed) throw Error("Chart destroyed");
    return loaded = m.mountCryptoWorkspace(args);
  }), "load");
  const paper = Object.fromEntries(["open", "modify", "undo", "place", "cancel", "close", "closeAll", "reverse", "setProtection", "reset", "state", "export", "import", "csv"].map((name) => [name, (...a) => load().then((api) => api.paper[name](...a))]));
  return { paper, configure: /* @__PURE__ */ __name((options) => load().then((api) => api.configure(options)), "configure"), destroy() {
    closed = true;
    loaded?.destroy();
  } };
}
__name(createCryptoBridge, "createCryptoBridge");

// src/watchlist-bridge.mjs
function createWatchlistBridge(args) {
  let api, pending2, closed = false;
  const load = /* @__PURE__ */ __name(() => pending2 ??= import("./direct-dev-watchlist-controls-W4SP7ESV.mjs").then((m) => {
    if (closed) throw Error("Chart destroyed");
    return api = m.mountWatchlistControls(args);
  }), "load");
  return Object.fromEntries([...["list", "preview", "export", "import", "open"].map((name) => [name, (...values) => load().then((a) => a[name](...values))]), ["destroy", () => {
    closed = true;
    api?.destroy();
  }]]);
}
__name(createWatchlistBridge, "createWatchlistBridge");

// src/session-loader.mjs
function createSessionBridge(load) {
  let pending2, api, closed = false;
  const get = /* @__PURE__ */ __name(() => pending2 ??= Promise.resolve().then(load).then((value) => {
    if (closed) {
      value.destroy();
      throw Error("Chart is destroyed");
    }
    return api = value;
  }).catch((e) => {
    pending2 = null;
    throw e;
  }), "get");
  const call = /* @__PURE__ */ __name((name, ...args) => closed ? Promise.reject(Error("Chart is destroyed")) : get().then((value) => value[name](...args)), "call");
  return { get active() {
    return api?.active || false;
  }, replay: Object.fromEntries(["start", "step", "play", "pause", "stop"].map((name) => [name, (...args) => call(name, ...args)])), pick: /* @__PURE__ */ __name(() => call("pick"), "pick"), search: /* @__PURE__ */ __name((q) => call("search", q), "search"), ingest: /* @__PURE__ */ __name((...args) => api?.ingest(...args) || false, "ingest"), sourceChanged: /* @__PURE__ */ __name(() => api?.sourceChanged(), "sourceChanged"), destroy() {
    closed = true;
    api?.destroy();
  } };
}
__name(createSessionBridge, "createSessionBridge");

// post-paint:workspace
function createStudyLegend(root, readouts, onToggle, { flashUpdates = false, translate = String, onSettings = /* @__PURE__ */ __name(() => {
}, "onSettings"), onRemove = /* @__PURE__ */ __name(() => {
}, "onRemove"), onResize = /* @__PURE__ */ __name(() => {
}, "onResize") } = {}) {
  const entries = /* @__PURE__ */ new Map();
  const primary = root.querySelector('[data-study-labels="main"]') || root;
  const panes = root.querySelector('[data-study-labels="panes"]') || root;
  let initialized = false;
  const lastPresentation = [];
  const presentationFields = ["key", "name", "shortName", "shown", "readout", "compact", "color", "valueColor", "editable", "paneY", "annualized", "annualDirection", "detailName"];
  function writeAttribute(button, key, value) {
    if (button.getAttribute(key) !== value) button.setAttribute(key, value);
  }
  __name(writeAttribute, "writeAttribute");
  function create(key) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "legend-item";
    button.dataset.series = key;
    button.onclick = () => onToggle(key);
    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.setAttribute("viewBox", "0 0 20 16");
    icon.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(icon.namespaceURI, "path");
    path.setAttribute("d", "M1 8Q10 -4 19 8Q10 20 1 8ZM12.5 8a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0Z");
    const slash = document.createElementNS(icon.namespaceURI, "path");
    slash.setAttribute("d", "M2 1L18 15");
    slash.setAttribute("class", "slash");
    icon.append(path, slash);
    const title = document.createElement("span");
    title.className = "series-name";
    const shortTitle = document.createElement("span");
    shortTitle.className = "series-short-name";
    shortTitle.setAttribute("aria-hidden", "true");
    const swatch = document.createElement("i");
    swatch.className = "series-color";
    swatch.setAttribute("aria-hidden", "true");
    const value = document.createElement("b");
    value.className = "series-readout";
    const annual = document.createElement("span");
    annual.className = "series-annualized";
    annual.hidden = true;
    button.append(swatch, icon, title, shortTitle, value, annual);
    const row = document.createElement("div");
    row.className = "legend-row";
    row.append(button);
    const actions = document.createElement("span");
    actions.className = "legend-actions";
    for (const [label, path2, click] of [["显隐", "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z", () => onToggle(key)], ["参数", "M4 6h16M4 12h16M4 18h16M8 3v6m8 0v6m-6 0v6", () => onSettings(key)], ["移除", "M4 6h16M9 3h6M6 6l1 15h10l1-15", () => onRemove(key)]]) {
      const control = document.createElement("button");
      control.type = "button";
      control.className = "legend-control";
      control.setAttribute("aria-label", label + " " + key);
      control.title = label;
      control.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="' + path2 + '"/></svg>';
      control.onclick = click;
      actions.append(control);
    }
    row.append(actions);
    row.onpointerenter = row.onpointerleave = () => onResize();
    entries.set(key, { row, button, title, shortTitle, value, swatch, annual });
    return entries.get(key);
  }
  __name(create, "create");
  function render(series, { animate = true, colors } = {}) {
    let changed = !initialized || series.length !== lastPresentation.length, updated = changed, structure = changed;
    initialized = true;
    for (let i = 0; i < series.length; i++) {
      const next = series[i], prev = lastPresentation[i];
      if (prev && presentationFields.every((key) => Object.is(prev[key], next[key]))) continue;
      updated = true;
      if (!prev || prev.key !== next.key || prev.paneY === void 0 !== (next.paneY === void 0)) structure = true;
      if (!prev || prev.key !== next.key || prev.name !== next.name || prev.shortName !== next.shortName || prev.shown !== next.shown || prev.paneY !== next.paneY || prev.editable !== next.editable || String(prev.compact ?? prev.readout ?? "").length !== String(next.compact ?? next.readout ?? "").length || String(prev.annualized || "").length !== String(next.annualized || "").length) changed = true;
      lastPresentation[i] = { ...next };
    }
    lastPresentation.length = series.length;
    if (!updated) return false;
    if (structure) {
      const active = new Set(series.map((s) => s.key));
      for (const [key, entry] of entries) if (!active.has(key)) {
        entry.row.remove();
        entries.delete(key);
      }
    }
    let primaryIndex = 0, paneIndex = 0;
    series.forEach((rowData, i) => {
      const { key, name, shortName, shown, readout, compact, color, valueColor, editable = true, paneY, annualized, annualDirection } = rowData;
      const entry = entries.get(key) || create(key), { row, button, title, shortTitle, value, swatch, annual } = entry;
      const hasPane = paneY !== void 0, parent = hasPane ? panes : primary, index = hasPane ? paneIndex++ : primaryIndex++;
      if (structure && parent.children[index] !== row) parent.insertBefore(row, parent.children[index] || null);
      if (entry.presentation === lastPresentation[i]) return;
      const old = entry.presentation;
      entry.presentation = lastPresentation[i];
      if (!old || old.name !== name) title.textContent = name;
      const mobileTitle = shortName || name;
      if (!old || (old.shortName || old.name) !== mobileTitle) shortTitle.textContent = mobileTitle;
      const nextValue = shown ? compact ?? readout ?? "" : "";
      if (!old || old.editable !== rowData.editable) {
        for (const action of row.children[1].children) if (action !== row.children[1].children[0] && action.hidden === editable) action.hidden = !editable;
      }
      if (entry.readoutInk !== (valueColor || "")) {
        entry.readoutInk = valueColor || "";
        value.style.color = entry.readoutInk;
      }
      if (swatch.hidden !== !color) swatch.hidden = !color;
      if (color && old?.color !== color) swatch.style.setProperty("--legend-color", color);
      const oldValue = old?.shown ? old.compact ?? old.readout ?? "" : "";
      if (nextValue !== oldValue) {
        if (flashUpdates && animate) flashNumberChange(value, oldValue, nextValue, colors);
        writeText(value, nextValue);
      }
      if (annual.hidden !== (!shown || !annualized)) annual.hidden = !shown || !annualized;
      const annualClass = "series-annualized " + (annualDirection || "");
      if (annual.className !== annualClass) annual.className = annualClass;
      writeText(annual, annualized || "");
      writeAttribute(button, "aria-pressed", String(shown));
      writeAttribute(button, "aria-label", name);
      writeAttribute(button, "title", translate(shown ? "隐藏" : "显示") + " " + name + (shown && readout ? " · " + readout : ""));
      if (shown && readout) writeAttribute(button, "aria-description", readout);
      else if (old?.shown && old.readout) button.removeAttribute("aria-description");
      if (hasPane) {
        if (!button.hasAttribute("data-pane")) button.setAttribute("data-pane", "");
        if (row.dataset.legendPane === void 0) row.dataset.legendPane = "";
        const top = paneY + "px";
        if (row.style.getPropertyValue("--legend-pane-y") !== top) row.style.setProperty("--legend-pane-y", top);
      } else if (button.hasAttribute("data-pane")) {
        button.removeAttribute("data-pane");
        delete row.dataset.legendPane;
        row.style.removeProperty("--legend-pane-y");
      }
    });
    let text = "";
    for (const row of series) if (row.shown && row.readout) text += (text ? "    ·    " : "") + row.detailName + " " + row.readout;
    writeText(readouts, text);
    return changed;
  }
  __name(render, "render");
  return { render, invalidate() {
    lastPresentation.length = 0;
  }, caption: /* @__PURE__ */ __name(() => lastPresentation.filter((s) => s.shown).map((s) => [s.name, s.readout].filter(Boolean).join(" ")).join("  ·  "), "caption") };
}
__name(createStudyLegend, "createStudyLegend");
function mountStudyPicker({ overlays, panes, root, preset, clear, defaultPanes, initialPanes, onChange }) {
  const controls = [overlays, panes];
  const noSelection = "关闭";
  const selected = [/* @__PURE__ */ new Set(), /* @__PURE__ */ new Set()];
  if (initialPanes !== void 0) {
    if (!Array.isArray(initialPanes)) throw RangeError("Unknown initial indicator pane");
    if (initialPanes.length) {
      const allowed = new Set([...panes.querySelectorAll("optgroup option")].map((option) => option.value));
      if (initialPanes.some((key) => !allowed.has(key))) throw RangeError("Unknown initial indicator pane");
    }
  }
  const choices = [/* @__PURE__ */ new Map(), /* @__PURE__ */ new Map()];
  const summaries2 = controls.map((control) => control.querySelector("[value=combined]"));
  function sync(group) {
    const keys = selected[group], control = controls[group], combined = summaries2[group];
    const hidden = keys.size < 2, summary = "已选 " + keys.size + " 项";
    if (combined.hidden !== hidden) combined.hidden = hidden;
    if (combined.text !== summary) combined.text = summary;
    const value = hidden ? keys.values().next().value ?? noSelection : "combined";
    if (control.value !== value) control.value = value;
    for (const [key, input] of choices[group]) {
      const checked = keys.has(key);
      if (input.checked !== checked) input.checked = checked;
    }
  }
  __name(sync, "sync");
  function replace(group, keys) {
    selected[group].clear();
    for (const key of keys) if (key && key !== noSelection && key !== "combined") selected[group].add(key);
    sync(group);
  }
  __name(replace, "replace");
  const section = root.closest("details"), menu = root.closest(".indicator-menu") || section;
  let loading = false, closed = false;
  function stopChoices() {
    menu.removeEventListener("toggle", mountChoices);
    if (section !== menu) section.removeEventListener("toggle", mountChoices);
  }
  __name(stopChoices, "stopChoices");
  async function mountChoices() {
    if (!menu.open || !section.open || loading || closed) return;
    loading = true;
    try {
      const mount = true ? (await import("./direct-dev-study-choices-OCE3SF4V.mjs")).mountStudyChoices : mountStudyChoices;
      if (!closed && menu.open && section.open) {
        mount({ root, overlays, panes, choices, selected, sync, onChange });
        stopChoices();
      }
    } catch (error) {
      if (!closed) root.textContent = error.message;
    } finally {
      loading = false;
    }
  }
  __name(mountChoices, "mountChoices");
  controls.forEach((control, group) => {
    const initial = control.value;
    replace(group, group === 1 && initial === noSelection ? initialPanes ?? defaultPanes : [initial]);
    control.addEventListener("change", () => {
      const key = control.value;
      if (key === "combined") return;
      replace(group, [key]);
      onChange(selected[group]);
    });
  });
  menu.addEventListener("toggle", mountChoices);
  if (section !== menu) section.addEventListener("toggle", mountChoices);
  mountChoices();
  preset.addEventListener("click", () => {
    replace(0, []);
    replace(1, defaultPanes);
    onChange(["VOL", ...selected[0], ...selected[1]]);
  });
  clear.addEventListener("click", () => {
    replace(0, []);
    replace(1, []);
    onChange([]);
  });
  return {
    overlays: selected[0],
    panes: selected[1],
    destroy() {
      closed = true;
      stopChoices();
    },
    remove(key) {
      for (let i = 0; i < 2; i++) {
        selected[i].delete(key);
        sync(i);
      }
      onChange([]);
    },
    setPane(key, enabled) {
      if (![...panes.querySelectorAll("optgroup option")].some((option) => option.value === key)) return;
      if (enabled) selected[1].add(key);
      else selected[1].delete(key);
      sync(1);
      onChange(enabled ? [key] : []);
    }
  };
}
__name(mountStudyPicker, "mountStudyPicker");
function tradeWalletKey(trade) {
  return trade.walletId ? "id:" + trade.walletId : "label:" + trade.wallet;
}
__name(tradeWalletKey, "tradeWalletKey");
function writeText(node, text) {
  const child = node.firstChild;
  if (child?.nodeType === 3 && child === node.lastChild) {
    if (child.data !== text) child.data = text;
  } else if (node.textContent !== text) node.textContent = text;
}
__name(writeText, "writeText");
function mountCandleReadout(root, { terse = false, flashUpdates = false } = {}) {
  const doc = root.ownerDocument;
  let labels, amounts, timestamp;
  const lengths = [];
  function write(values, change, time, direction, animate = true, colors) {
    if (!labels) {
      amounts = [];
      labels = ["O", "H", "L", "C", "本根"].map((label) => {
        const field = doc.createElement("span"), amount = doc.createElement("b");
        field.append(terse && label === "本根" ? "" : label + " ", amount);
        amounts.push(amount);
        return field;
      });
      timestamp = doc.createElement("time");
    }
    const reattached = timestamp.parentNode !== root;
    if (reattached) root.replaceChildren(...labels, timestamp);
    if (root.className !== direction) root.className = direction;
    for (let i = 0; i < 4; i++) {
      if (flashUpdates && animate) flashNumberChange(amounts[i], amounts[i].textContent, values[i], colors);
      writeText(amounts[i], values[i]);
    }
    if (labels[4].hidden !== (change === null)) labels[4].hidden = change === null;
    if (change !== null) {
      if (flashUpdates && animate) flashNumberChange(amounts[4], amounts[4].textContent, change, colors);
      writeText(amounts[4], change);
    }
    writeText(timestamp, time);
    let changed = reattached;
    for (let i = 0; i < 5; i++) {
      const length = String(i === 4 ? change : values[i]).length;
      if (lengths[i] !== length) {
        lengths[i] = length;
        changed = true;
      }
    }
    return changed;
  }
  __name(write, "write");
  write.readoutIndex = -1;
  write.showMessage = (message) => {
    write.readoutIndex = -1;
    writeText(root, message);
  };
  return write;
}
__name(mountCandleReadout, "mountCandleReadout");
function mountInspector(fields, names) {
  return names.map((name) => {
    const row = document.createElement("div"), term = document.createElement("dt"), value = document.createElement("dd");
    term.textContent = name;
    value.textContent = "—";
    row.append(term, value);
    fields.append(row);
    return value;
  });
}
__name(mountInspector, "mountInspector");
function historyOverview(canvas, slider, windowBox) {
  let paint, pending2, latestBars, latestCount;
  function paintVisible(bars, count) {
    if (canvas.closest("[hidden]")) return;
    if (false) paint ??= createHistoryPainter(canvas);
    if (paint) {
      paint(bars, count);
      return;
    }
    latestBars = bars;
    latestCount = count;
    pending2 ??= import("./direct-dev-history-overview-RIWZ3IO2.mjs").then(({ createHistoryPainter: createHistoryPainter2 }) => {
      paint = createHistoryPainter2(canvas);
      if (canvas.isConnected && !canvas.closest("[hidden]")) paint(latestBars, latestCount);
      latestBars = void 0;
    }).catch(() => {
      pending2 = null;
    });
  }
  __name(paintVisible, "paintVisible");
  let lastCount, lastEnd, lastSpan, lastRange;
  return /* @__PURE__ */ __name(function update(bars, count, end, span, rangeLabel) {
    paintVisible(bars, count);
    if (count === lastCount && end === lastEnd && span === lastSpan && rangeLabel === lastRange) return;
    const available = count - span;
    if (lastCount === void 0 || Boolean(count) !== Boolean(lastCount)) {
      slider.hidden = !count;
      windowBox.hidden = !count;
    }
    if (available !== lastCount - lastSpan) {
      if (slider.disabled !== available <= 0) slider.disabled = available <= 0;
      slider.max = String(Math.max(available, 0));
    }
    if (end - span !== lastEnd - lastSpan || available !== lastCount - lastSpan) slider.value = String(end - span);
    if (rangeLabel !== lastRange) slider.setAttribute("aria-valuetext", rangeLabel);
    if (count) {
      if (count !== lastCount || end - span !== lastEnd - lastSpan) windowBox.style.left = 100 * (end - span) / count + "%";
      if (count !== lastCount || span !== lastSpan) windowBox.style.width = 100 * span / count + "%";
    }
    lastCount = count;
    lastEnd = end;
    lastSpan = span;
    lastRange = rangeLabel;
  }, "update");
}
__name(historyOverview, "historyOverview");
function mountToolRail(root, picker) {
  const buttons = [...root.querySelectorAll("button")];
  const kinds = new Map(buttons.map((button, i) => [button, picker.options[i].value]));
  root.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    picker.value = kinds.get(button);
    picker.dispatchEvent(new Event("change"));
  });
  function reflect() {
    for (const button of buttons) {
      const pressed = String(kinds.get(button) === picker.value);
      if (button.getAttribute("aria-pressed") !== pressed) button.setAttribute("aria-pressed", pressed);
    }
  }
  __name(reflect, "reflect");
  picker.addEventListener("change", reflect);
  reflect();
  return (index) => buttons[index]?.click();
}
__name(mountToolRail, "mountToolRail");
function mountNavigator(root) {
  const get = /* @__PURE__ */ __name((id) => root.getElementById(id), "get");
  get("navigator").hidden = false;
  const slider = get("scrub"), summary = get("window-bars"), change = get("window-return");
  const presets = [[get("range-six"), 360], [get("range-day"), 1440], [get("range-all"), Infinity]];
  let previousBars, previousEnd, previousSpan;
  return (bars, count, end, span, period) => {
    if (previousBars === bars && previousEnd === end && previousSpan === span) return;
    previousBars = bars;
    previousEnd = end;
    previousSpan = span;
    slider.style.setProperty("--window-width", 100 * span / count + "%");
    for (const [button, minutes] of presets) {
      const matches = end === count && (minutes === Infinity ? span === count : span * period === minutes);
      button.setAttribute("aria-pressed", String(matches));
    }
    writeText(summary, "可见 K 线 " + span + " 根");
    const first = bars[(end - span) * 5], last = bars[end * 5 - 2];
    const pct = first ? (last - first) / Math.abs(first) * 100 : null;
    change.className = pct === null ? "" : pct < 0 ? "fall" : "rise";
    writeText(change, pct === null ? "—" : (pct >= 0 ? "+" : "") + pct.toFixed(2) + "%");
  };
}
__name(mountNavigator, "mountNavigator");
function mountWorkspaceAppearance(redraw, { root, body, appearanceSize }) {
  const themeMenu = root.getElementById("theme");
  const styleControl = root.getElementById("style-preference");
  const schemeControl = root.getElementById("theme-scheme");
  const panel = root.getElementById("research-panel");
  const panelToggle = root.getElementById("panels");
  const panelClose = root.getElementById("panel-close");
  const toolsToggle = root.getElementById("mobile-tools");
  const tools = root.getElementById("chart-tools");
  const rail = root.getElementById("tool-rail");
  const canvas = root.getElementById("plot");
  const sizes = appearanceSize || {
    desktop: matchMedia("(min-width: 851px)"),
    mobile: matchMedia("(max-width: 700px)")
  };
  const { desktop, mobile } = sizes;
  const wide = !body.classList.contains("embedded") && matchMedia("(min-width: 1240px)");
  const themes = { a: "dark", b: "light", c: "dark" };
  const schemes = /* @__PURE__ */ new Set(["default", "dark", "light"]);
  const preferenceKey = "lumen.workspace-appearance.v1";
  let store;
  try {
    store = JSON.parse(localStorage.getItem(preferenceKey));
  } catch {
  }
  let activeTheme = Object.hasOwn(themes, store?.theme) ? store.theme : "a";
  let scheme = schemes.has(store?.scheme) ? store.scheme : "default";
  const sideByTheme = {};
  for (const theme of Object.keys(themes)) {
    if (typeof store?.sideByTheme?.[theme] === "boolean") sideByTheme[theme] = store.sideByTheme[theme];
  }
  function persist() {
    try {
      localStorage.setItem(preferenceKey, JSON.stringify({ theme: activeTheme, scheme, sideByTheme, colors: body.dataset.colors, minimal: body.classList.contains("minimal") }));
    } catch {
    }
  }
  __name(persist, "persist");
  function syncPanel() {
    const defaultOpen = !!wide && (activeTheme === "b" && desktop.matches || activeTheme === "a" && wide.matches);
    const open = sideByTheme[activeTheme] ?? defaultOpen;
    body.classList.toggle("panels-open", open);
    panel.hidden = !open;
    panelToggle.setAttribute("aria-expanded", String(open));
    panelToggle.setAttribute("aria-pressed", String(open));
  }
  __name(syncPanel, "syncPanel");
  function syncAppearance() {
    const actualScheme = scheme === "default" ? themes[activeTheme] : scheme;
    body.dataset.theme = activeTheme;
    body.dataset.scheme = actualScheme;
    body.classList.toggle("light", actualScheme === "light");
    styleControl.querySelector(`[value="${activeTheme}"]`).checked = true;
    schemeControl.value = scheme;
    syncPanel();
    redraw();
  }
  __name(syncAppearance, "syncAppearance");
  styleControl.addEventListener("change", (event) => {
    const { value } = event.target;
    if (!Object.hasOwn(themes, value)) return;
    activeTheme = value;
    persist();
    syncAppearance();
  });
  schemeControl.addEventListener("change", () => {
    scheme = schemes.has(schemeControl.value) ? schemeControl.value : "default";
    persist();
    syncAppearance();
  });
  const sheet = root.getElementById("mobile-sheet");
  let cleanupMobile = /* @__PURE__ */ __name(() => {
  }, "cleanupMobile");
  let sheetReady;
  if (body.classList.contains("embedded")) {
    let screenChanged = function() {
      body.dataset.mobile = String(screen.matches);
      if (arrange) {
        arrange();
        return;
      }
      if (!screen.matches || sheetReady) return;
      const args = { root, themeMenu, tools, card, sheet, screen };
      if (false) {
        arrange = mountAppearanceSheet(args);
        return;
      }
      sheetReady = import("./direct-dev-appearance-sheet-6WRSYQ3N.mjs").then(({ mountAppearanceSheet: mountAppearanceSheet2 }) => {
        if (!closed && screen.matches) {
          arrange = mountAppearanceSheet2(args);
          redraw();
        }
      }).finally(() => {
        sheetReady = void 0;
      });
      sheetReady.catch(() => {
      });
    };
    __name(screenChanged, "screenChanged");
    const card = themeMenu.querySelector(".appearance-card");
    if (toolsToggle.parentNode !== card || panelToggle.parentNode !== card) card.append(toolsToggle, panelToggle);
    const screen = body.ownerDocument.defaultView.matchMedia("(max-width: 800px)");
    let arrange, closed = false;
    screenChanged();
    screen.addEventListener("change", screenChanged);
    themeMenu.addEventListener("toggle", () => {
      if (themeMenu.open && !arrange) screenChanged();
    });
    cleanupMobile = /* @__PURE__ */ __name(() => {
      closed = true;
      screen.removeEventListener("change", screenChanged);
    }, "cleanupMobile");
  }
  const minimal = root.getElementById("minimal-mode");
  minimal.checked = store?.minimal === true;
  body.classList.toggle("minimal", minimal.checked);
  minimal.onchange = () => {
    body.classList.toggle("minimal", minimal.checked);
    persist();
    redraw();
  };
  const info = root.getElementById("info");
  const toggleLegend = /* @__PURE__ */ __name(() => {
    const expanded = body.classList.toggle("legend-expanded");
    info.setAttribute("aria-expanded", String(expanded));
  }, "toggleLegend");
  info.onclick = toggleLegend;
  info.onkeydown = (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      toggleLegend();
    }
  };
  root.getElementById("menu-close").onclick = () => {
    themeMenu.open = false;
    if (sheet.open) sheet.close();
    themeMenu.querySelector("summary").focus({ preventScroll: true });
  };
  const palette = root.getElementById("color-palette");
  palette.value = store?.colors === "accessible" ? "accessible" : "default";
  body.dataset.colors = palette.value;
  palette.onchange = () => {
    body.dataset.colors = palette.value;
    persist();
    redraw();
  };
  function setTools(open, focus = false) {
    toolsToggle.setAttribute("aria-expanded", String(open));
    body.classList.toggle("mobile-tools-open", open);
    if (open && focus) tools.querySelector('button[aria-pressed="true"]')?.focus();
  }
  __name(setTools, "setTools");
  function setPanel(open) {
    sideByTheme[activeTheme] = open;
    persist();
    syncPanel();
    redraw();
  }
  __name(setPanel, "setPanel");
  panelToggle.addEventListener("click", () => {
    const open = panel.hidden;
    if (sheet.open) sheet.close();
    if (open) setTools(false);
    setPanel(open);
    if (open && !desktop.matches) panelClose.focus();
  });
  panelClose.addEventListener("click", () => {
    setPanel(false);
    panelToggle.focus();
  });
  toolsToggle.addEventListener("click", () => {
    const open = toolsToggle.getAttribute("aria-expanded") !== "true";
    if (sheet.open) sheet.close();
    setTools(open, true);
  });
  rail.addEventListener("click", (event) => {
    if (mobile.matches && event.target.closest("button")) {
      setTools(false);
      canvas.focus({ preventScroll: true });
    }
  });
  const popovers = [...root.querySelectorAll(".popover")];
  for (const menu of popovers) {
    menu.querySelector("summary").addEventListener("click", () => {
      if (menu.open) return;
      for (const other of popovers) if (other !== menu && !other.contains(menu) && !menu.contains(other) && !(other === themeMenu && sheet.contains(menu))) other.open = false;
      setTools(false);
    });
  }
  root.addEventListener("pointerdown", (event) => {
    for (const menu of popovers) if (menu.open && !menu.contains(event.target) && !(menu === themeMenu && sheet.open && sheet.contains(event.target))) menu.open = false;
    if (!toolsToggle.contains(event.target) && !tools.contains(event.target)) setTools(false);
  });
  root.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    const openMenu = popovers.find((menu) => menu.open);
    if (openMenu) {
      openMenu.open = false;
      openMenu.querySelector("summary").focus();
    } else if (toolsToggle.getAttribute("aria-expanded") === "true") {
      setTools(false);
      toolsToggle.focus();
    } else if (!desktop.matches && panel.contains(root.activeElement) && !panel.hidden) {
      setPanel(false);
      panelToggle.focus();
    } else {
      return;
    }
    event.preventDefault();
  });
  function closeOutside(event) {
    if (event.composedPath().includes(body)) return;
    for (const menu of popovers) if (menu.open) menu.open = false;
    if (toolsToggle.getAttribute("aria-expanded") === "true") setTools(false);
  }
  __name(closeOutside, "closeOutside");
  if (root !== document) body.ownerDocument.addEventListener("pointerdown", closeOutside);
  const onDesktop = /* @__PURE__ */ __name(() => {
    syncPanel();
    redraw();
  }, "onDesktop");
  const onMobile = /* @__PURE__ */ __name(() => setTools(false), "onMobile");
  if (wide) wide.addEventListener("change", onDesktop);
  desktop.addEventListener("change", onDesktop);
  mobile.addEventListener("change", onMobile);
  syncAppearance();
  return { get ready() {
    return sheetReady;
  }, destroy() {
    cleanupMobile();
    if (root !== document) body.ownerDocument.removeEventListener("pointerdown", closeOutside);
    if (wide) wide.removeEventListener("change", onDesktop);
    desktop.removeEventListener("change", onDesktop);
    mobile.removeEventListener("change", onMobile);
  } };
}
__name(mountWorkspaceAppearance, "mountWorkspaceAppearance");
function mountWorkspace({ root = document, body = document.body, embedded: useHostData = false, engine, drawingScope = null, appearanceSize, initialPanes, onCrosshairTime, markerScope, onPublicRange, onPublicCrosshair, walletFlow: flowOptions, effects = true, animations = true, bootstrapModels, bindWorkspaceLanguage }) {
  const embedded = true;
  const $ = /* @__PURE__ */ __name((id) => root.getElementById(id), "$");
  let disposed = false, dataPort, releaseLanguage;
  const localLabel = /* @__PURE__ */ __name((text) => (renderFrame.localLabel || String)(text), "localLabel");
  let awaitingSnapshot = embedded, externalLoading = false;
  const canvas = $("plot");
  canvas.style.fontVariantNumeric = "tabular-nums lining-nums";
  const appearance = createAppearanceBridge({ root, body, canvas, scope: drawingScope || markerScope || location.pathname, redraw: appearanceChanged, onScale: /* @__PURE__ */ __name((mode) => percentScale = mode === "percent", "onScale"), onStyle: /* @__PURE__ */ __name((style) => line = style === "line", "onStyle") });
  let ctx, measureText;
  const chipLayout = createAxisLayoutCache(), emptyDrawingLayer = { rects: [], tags: [], chips: [], diagnostics: [] };
  const fx = true ? createEffectsBridge({ root, body, canvas, redraw: schedule, effects, animations, scope: drawingScope || markerScope || location.pathname, motion: { read: /* @__PURE__ */ __name(() => ({ count, end, span, width: plotWidth(), margin: embedded ? 3 : 0 }), "read"), pan, zoom: zoomTo } }) : null;
  let sourceName = "", contextMenu, contextRequest = 0, axisTimer, liveRenderer, lastPointerTime, activeRange = "reset";
  const markets = [["Bitcoin", "BTC", 68e3], ["Ethereum", "ETH", 3e3], ["Solana", "SOL", 150]];
  const length = 7200, epoch = Date.UTC(2026, 10, 23);
  const decimalPrice = createDecimalPriceFormatter();
  const datasets = true ? [] : markets.map(([, symbol, base], index) => {
    let seed = 149 + index, close = base;
    const rand = /* @__PURE__ */ __name(() => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296, "rand");
    const data = new Float64Array(length * 5);
    for (let i = 0; i < length; i++) {
      const open = close;
      const drift = 55e-6 + 29e-5 * Math.sin(i / 49 + index) + 22e-5 * Math.sin(i / 27 + index * 2);
      close = open * (1 + drift + (rand() - 0.5) * 4e-3);
      data.set([open, Math.max(open, close) * (1 + rand() * 1e-3), Math.min(open, close) * (1 - rand() * 1e-3), close, 10 + rand() * 90], i * 5);
    }
    return data;
  });
  let market = 0, period = 5, bars, count, end, span, hover = null, inspectedTime = null, line = false, ma = false, frame = 0;
  const candleLOD = createCandleLODCache(true);
  let dataRevision = 0;
  let priceZoom = 1, initialViewPending = false, defaultWindow = true;
  let timestamps, projectPoint, prepareDrawingView, indexAtX, anchor = null;
  let alertHoverPrice = null;
  let lastViewState = null, latestProtected = [];
  const protectedRegistry = createProtectedRectRegistry(schedule);
  const overlayLayer = createOverlayLayer({ registry: protectedRegistry, schedule, onError: /* @__PURE__ */ __name((error, plugin) => body.dispatchEvent(new CustomEvent("lumen:error", { bubbles: true, composed: true, detail: { source: "plugin", plugin, message: error.message } })), "onError") });
  let customPriceFormatter;
  const priceLabels = /* @__PURE__ */ new Map();
  const baseSymbol = /* @__PURE__ */ __name(() => {
    for (const label of [$("title").textContent, $("pair").textContent]) {
      const match = label.match(/([A-Za-z][\w.-]{0,15})\s*(?:\/|\bPERP\b|永续)/i);
      if (match) return match[1];
    }
    return "";
  }, "baseSymbol");
  let manualMarkerFade = false;
  const markerPreferenceKey = "lumen.wallet-markers.v1:" + location.pathname + ":" + (markerScope || drawingScope || "chart");
  let avatars, avatarLoad;
  const mountAvatars = /* @__PURE__ */ __name((create) => avatars ??= create(root, "lumen.avatar-display.v1:" + (markerScope || drawingScope || "chart"), schedule), "mountAvatars");
  function loadAvatars() {
    return avatarLoad ??= import("./direct-dev-avatar-preferences-QCNHJEZ4.mjs").then((m) => mountAvatars(m.createAvatarPreferences)).catch((error) => {
      avatarLoad = void 0;
      throw error;
    });
  }
  __name(loadAvatars, "loadAvatars");
  if (false) mountAvatars(createAvatarPreferences);
  const drawingBook = bootstrapModels?.drawings || createDrawingBook();
  const undoButton = $("undo"), redoButton = $("redo");
  let drawingUI, drawingUIPending, presentSelection, openSelectedPosition = false, magnet = false, channelAnchor = null;
  function showDrawingSelection(row) {
    presentSelection(row);
    drawingUI.selected(row);
    $("drawing-selection").hidden = false;
    $("position-settings").hidden = !openSelectedPosition;
  }
  __name(showDrawingSelection, "showDrawingSelection");
  function drawingTools() {
    return drawingUIPending ??= loadDrawingTools().then((module) => {
      if (disposed) return;
      presentSelection = module.mountDrawingSelection({ root, book: drawingBook, getSelected: /* @__PURE__ */ __name(() => selectedDrawing, "getSelected"), formatPrice, deleteSelection, createAlert: /* @__PURE__ */ __name((price) => alerts.createAt(price), "createAlert"), redraw: schedule });
      drawingUI = module.mountDrawingTools({ root, body, canvas, picker: $("tool"), book: drawingBook, scope: drawingScope || markerScope || location.pathname, getView: /* @__PURE__ */ __name(() => {
        prepareDrawingView?.();
        return drawingView;
      }, "getView"), getSelected: /* @__PURE__ */ __name(() => selectedDrawing, "getSelected"), select: selectDrawing, redraw: schedule, fade: /* @__PURE__ */ __name((v) => {
        manualMarkerFade = v;
        syncMarkerFade();
      }, "fade"), getMagnet: /* @__PURE__ */ __name(() => magnet, "getMagnet"), setMagnet: /* @__PURE__ */ __name((v) => magnet = v, "setMagnet") });
      const row = drawingBook.rows[selectedDrawing];
      if (row) {
        showDrawingSelection(row);
        schedule();
      }
      return drawingUI;
    }).catch(() => {
      drawingUIPending = void 0;
      announce("绘图工具载入失败，请重试");
    });
  }
  __name(drawingTools, "drawingTools");
  $("tool-groups").onclick = (e) => {
    const group = e.target.closest("[data-drawing-group]");
    if (e.target.closest("#drawing-tree")) drawingTools().then((ui) => ui?.tree());
    else if (group) drawingTools().then((ui) => ui?.open(group.dataset.drawingGroup));
    else if (e.target.closest("#drawing-magnet") && !drawingUI) drawingTools().then((ui) => {
      if (ui) $("drawing-magnet").click();
    });
  };
  let drawingView = null, selectedDrawing = -1, editPreview = null, latestDrawingRects = [], drawingRectReleases = [];
  function syncDrawingProtection(rects) {
    latestDrawingRects = rects;
    if (drawingRectReleases.length !== rects.length) {
      drawingRectReleases.forEach((release) => release());
      drawingRectReleases = rects.map((_, index) => protectedRegistry.register("drawing:" + index, () => latestDrawingRects[index]));
    }
  }
  __name(syncDrawingProtection, "syncDrawingProtection");
  function selectDrawing(index, openPosition = false) {
    selectedDrawing = index;
    openSelectedPosition = openPosition;
    const row = drawingBook.rows[index];
    $("position-settings").hidden = true;
    if (!row) {
      $("drawing-selection").hidden = true;
      return;
    }
    if (drawingUI) showDrawingSelection(row);
    else drawingTools();
  }
  __name(selectDrawing, "selectDrawing");
  function clearDrawingSelection() {
    editPreview = null;
    if (gesture?.drawing) delete gesture.drawing;
    if (selectedDrawing !== -1) selectDrawing(-1);
  }
  __name(clearDrawingSelection, "clearDrawingSelection");
  function stepDrawingHistory(forward) {
    if (anchor && !forward) {
      cancelDrawing();
      return;
    }
    if (forward ? !drawingBook.canRedo : !drawingBook.canUndo) return;
    clearDrawingSelection();
    if (forward) drawingBook.redo();
    else drawingBook.undo();
    announce(forward ? "已重做标注编辑" : "已撤销标注编辑");
    schedule();
  }
  __name(stepDrawingHistory, "stepDrawingHistory");
  function deleteSelection() {
    if (selectedDrawing < 0) return;
    drawingBook.edit(selectedDrawing, null);
    clearDrawingSelection();
    announce("已删除所选标注");
    schedule();
    canvas.focus();
  }
  __name(deleteSelection, "deleteSelection");
  function duplicateDrawing(index) {
    const source = drawingBook.rows[index];
    if (!source) return false;
    let copy = null;
    try {
      prepareDrawingView?.();
      const anchor = source[1];
      if (drawingView && anchor && Number.isFinite(anchor[0]) && Number.isFinite(anchor[1])) {
        const origin = { x: drawingView.x(anchor[0]), y: drawingView.y(anchor[1]) };
        const target = { x: origin.x + 24, y: origin.y - 24 };
        copy = drawingView.shift(source, 0, origin, target, false, false);
      }
    } catch { copy = null; }
    if (!copy) copy = structuredClone(source);
    const next = structuredClone(copy);
    if (next[4] && next[4].locked) delete next[4].locked;
    if (!drawingBook.edit(drawingBook.rows.length, next)) return false;
    const created = drawingBook.rows.length - 1;
    selectDrawing(created);
    announce("已复制标注");
    schedule();
    return true;
  }
  __name(duplicateDrawing, "duplicateDrawing");
  const pointers = /* @__PURE__ */ new Map();
  let gesture = null;
  const metricNames = { TAKER: "主动买卖量", CVD: "本段累计成交量差", LIQUIDITY: "资金池流动性", OI: "未平仓量", FUNDING: "资金费率", LIQS: "多空强平量", LONG_SHORT: "账户多空比" };
  const signatures = { ...metricNames, VWAP: "VWAP · UTC", SUPER: "Supertrend (10, 3)", DONCH: "Donchian 20", KELT: "Keltner (20, 2)", STOCHRSI: "Stoch RSI (14, 14, 3, 3)", ADX: "ADX 14", CCI: "CCI 20", MFI: "MFI 14", WR: "Williams %R 14", BOLL: "BOLL (20, 2)", SMA: "SMA 20", EMA: "EMA 20", EMA_PANE: "EMA 20 · 副图", RSI: "RSI 14", MACD: "MACD (12, 26, 9)", STOCH: "STOCH (14, 3)", ATR: "ATR 14", OBV: "OBV", ROC: "ROC 12" };
  const plotScroll = $("plot-scroll"), plotStack = $("plot-stack"), browseStudies = $("browse-studies");
  const hiddenStudies = /* @__PURE__ */ new Set();
  let focused = false;
  const defaultPanes = ["EMA_PANE", "RSI", "MACD", "STOCH", "ATR", "OBV"];
  const studyPicker = mountStudyPicker({
    overlays: $("overlay"),
    panes: $("study"),
    root: $("study-options"),
    preset: $("study-preset"),
    clear: $("study-clear"),
    defaultPanes,
    initialPanes,
    onChange(keys) {
      if (focused) focusChart(false);
      renderFrame.studyPlan = void 0;
      for (const key of keys) hiddenStudies.delete(key);
      schedule();
    }
  });
  const overlayStyle = {
    EMA: { ink: 1 },
    SMA: { ink: 2 },
    VWAP: { ink: 3 },
    BOLL: { ink: 4 },
    DONCH: { ink: 5 },
    KELT: { ink: 3, dash: [6, 4] },
    SUPER: { ink: 1 }
  };
  const paneStyle = { EMA_PANE: 1, RSI: 2, STOCH: 5, ATR: 3, OBV: 4, ROC: 5 };
  const compactLabels = { EMA_PANE: "EMA 20", STOCH: "随机 K/D", SUPER: "Supertrend", DONCH: "Donchian", KELT: "Keltner", STOCHRSI: "Stoch RSI", WR: "%R" };
  let extraStudyHeight = 0;
  function refreshStudyScroll() {
    browseStudies.dataset.back = String(plotScroll.scrollTop > 0);
    browseStudies.textContent = plotScroll.scrollTop > 0 ? "返回主图 ↑" : "浏览副图 ↓";
  }
  __name(refreshStudyScroll, "refreshStudyScroll");
  plotScroll.addEventListener("scroll", refreshStudyScroll, { passive: true });
  browseStudies.onclick = () => {
    plotScroll.scrollTop = plotScroll.scrollTop > 0 ? 0 : plotScroll.scrollHeight;
  };
  const legend = createStudyLegend($("subnote"), $("study-values"), (key) => {
    renderFrame.studyPlan = void 0;
    if (hiddenStudies.has(key)) hiddenStudies.delete(key);
    else hiddenStudies.add(key);
    schedule();
  }, { flashUpdates: true, translate: localLabel, onSettings: /* @__PURE__ */ __name(async (key) => {
    if (!registeredRow(key)) {
      await loadBuiltinIndicators();
      const id = key === "EMA_PANE" ? "EMA" : key;
      if (hasIndicator(id)) {
        studyPicker.remove(key);
        hiddenStudies.add(key);
        if (key === "SMA") {
          ma = false;
          $("ma").setAttribute("aria-pressed", "false");
        }
        key = indicatorCollection.add(id);
      }
    }
    const menu = root.querySelector(".indicator-menu");
    menu.open = true;
    const ui = indicatorUI.load ? await indicatorUI.load() : indicatorUI;
    ui?.focusKey?.(key);
  }, "onSettings"), onRemove: /* @__PURE__ */ __name((key) => {
    if (registeredRow(key)) indicatorCollection.remove(key);
    else {
      studyPicker.remove(key);
      if (key === "SMA") {
        ma = false;
        $("ma").setAttribute("aria-pressed", "false");
      }
      hiddenStudies.add(key);
      schedule();
    }
  }, "onRemove"), onResize: schedule });
  $("legend-collapse").onclick = () => {
    const folded = body.classList.toggle("legend-collapsed");
    $("legend-collapse").setAttribute("aria-expanded", String(!folded));
    $("legend-collapse").textContent = folded ? "⌄" : "⌃";
    schedule();
  };
  if (embedded) plotStack.append($("subnote").querySelector("[data-study-labels=panes]"));
  const seriesLabels = {
    BOLL: ["上", "中", "下"],
    DONCH: ["上", "中", "下"],
    KELT: ["上", "中", "下"],
    SUPER: ["多", "空"],
    MACD: ["DIF", "DEA", "柱"],
    STOCH: ["K", "D"],
    STOCHRSI: ["K", "D"],
    ADX: ["ADX", "+DI", "−DI"],
    TAKER: ["买", "卖"],
    LIQS: ["多仓", "空仓"]
  };
  let readoutCache = /* @__PURE__ */ new WeakMap();
  function valuesAt(key, series, i) {
    const status = hiddenStudies.has(key) ? "已隐藏" : !series ? "未提供" : null;
    if (status) return { detail: status, short: status };
    const cached = readoutCache.get(series);
    if (cached?.key === key && cached.i === i && cached.revision === dataRevision && cached.unit === units[key] && cached.formatter === customPriceFormatter) return cached.result;
    const names = seriesLabels[key];
    let detail = "", short = "";
    series.forEach((line2, k) => {
      if (!Number.isFinite(line2[i]) && !["OI", "FUNDING"].includes(key)) return;
      let valueAt = line2[i];
      if (["OI", "FUNDING"].includes(key)) valueAt = stepSamples(line2, i, i + 1).at(-1)?.value;
      if (!Number.isFinite(valueAt)) return;
      const value = ["OBV", "CVD", "TAKER", "LIQS"].includes(key) ? formatVolume(valueAt) : formatPrice(valueAt);
      if (!short) short = value;
      if (detail) detail += "  ";
      if (names?.[k]) detail += localLabel(names[k]) + " ";
      detail += value;
    });
    const unit = units[key] ? " " + units[key] : "";
    const result = detail ? { detail: detail + unit, short: short + unit } : { detail: "—", short: "—" };
    const entry = cached || {};
    entry.key = key;
    entry.i = i;
    entry.revision = dataRevision;
    entry.unit = units[key];
    entry.formatter = customPriceFormatter;
    entry.result = result;
    if (!cached) readoutCache.set(series, entry);
    return result;
  }
  __name(valuesAt, "valuesAt");
  let showTrades = true, volumeBasis = "base", hostInterval;
  try {
    showTrades = localStorage.getItem(markerPreferenceKey) !== "hidden";
  } catch {
  }
  const studyCache = createStudyCache({ time: /* @__PURE__ */ __name((i) => barTime(i), "time"), volumeBasis: /* @__PURE__ */ __name(() => volumeBasis, "volumeBasis"), onReady: /* @__PURE__ */ __name(() => schedule(), "onReady") });
  let indicatorUI, indicatorState;
  const publicDefaults = /* @__PURE__ */ new Map(), orderedSeries = /* @__PURE__ */ new WeakMap();
  const indicatorChanged = /* @__PURE__ */ __name(() => {
    indicatorState = void 0;
    publicDefaults.clear();
    indicatorUI?.refresh();
    schedule();
  }, "indicatorChanged");
  if (bootstrapModels) bootstrapModels.indicatorsChanged = indicatorChanged;
  const indicatorCollection = bootstrapModels?.indicators || createIndicatorCollection({ scope: location.pathname + ":" + (drawingScope || markerScope || "standalone"), onChange: indicatorChanged });
  const indicatorArgs = { onAdded: /* @__PURE__ */ __name((def) => {
    if (focused && def.pane === "separate") focusChart(false);
  }, "onAdded"), collection: indicatorCollection, listIndicators, subscribeIndicators, isBuiltinIndicator, loadBuiltinIndicators };
  indicatorUI = true ? mountDeferredUI({ root: $("public-indicators"), menu: root.querySelector(".indicator-menu"), load: /* @__PURE__ */ __name(() => import("./direct-dev-optional-editors-RRYKPSLR.mjs"), "load"), mount: "mountIndicatorPicker", args: indicatorArgs }) : mountIndicatorPicker({ root: $("public-indicators"), ...indicatorArgs });
  const scripts = mountScriptLauncher({ root, element: body, collection: indicatorCollection, controls: /* @__PURE__ */ __name(() => alerts, "controls"), queued: bootstrapModels?.scriptsQueue });
  let mobileSymbol;
  let indicatorInput;
  function indicatorSnapshot() {
    if (!indicatorState) {
      const rows = Object.freeze(indicatorCollection.list().map((r) => Object.freeze({ ...r, params: Object.freeze(r.params) })));
      indicatorState = { rows, index: new Map(rows.map((r) => [r.key, r])) };
    }
    return indicatorState;
  }
  __name(indicatorSnapshot, "indicatorSnapshot");
  const registeredRow = /* @__PURE__ */ __name((key) => indicatorSnapshot().index.get(key), "registeredRow");
  const registeredDef = /* @__PURE__ */ __name((key) => {
    const row = registeredRow(key);
    return row && indicatorDefinition(row.id);
  }, "registeredDef");
  const registeredSeries = /* @__PURE__ */ __name((key) => {
    const def = registeredDef(key), raw = def && indicatorCollection.get(key), result = raw && (def.display ? def.display(raw) : raw);
    if (!result) return;
    if (def.display) return def.outputs.map((o) => result[o.key]);
    let lines = orderedSeries.get(result);
    if (!lines) {
      lines = def.outputs.map((o) => result[o.key]);
      orderedSeries.set(result, lines);
    }
    return lines;
  }, "registeredSeries");
  const indicators = new Proxy({}, { get: /* @__PURE__ */ __name((_, key) => {
    if (hiddenStudies.has(key)) return;
    if (registeredRow(key)) return registeredSeries(key);
    const id = key === "EMA_PANE" ? "EMA" : key;
    if (hasIndicator(id)) {
      let runner = publicDefaults.get(id);
      if (!runner) {
        runner = createIndicatorRunner(id);
        if (indicatorInput) runner.setData(indicatorInput);
        publicDefaults.set(id, runner);
      }
      const result = runner.get(), def = runner.definition;
      if (!result) return;
      let lines = orderedSeries.get(result);
      if (!lines) {
        lines = ["BOLL", "KELT", "DONCH"].includes(id) ? [result.upper, result.middle, result.lower] : def.outputs.map((o) => result[o.key]);
        orderedSeries.set(result, lines);
      }
      return lines;
    }
    return ["SMA", "EMA", "VWAP", "BOLL", "RSI", "MACD", "VOL", "STOCH", "ATR", "OBV"].includes(id) ? void 0 : studyCache.get(id);
  }, "get") });
  let replayUntil = null;
  let metricInput = {}, metricSource, metricByTime = {}, external = {}, units = {};
  function alignMarketData(from = 0) {
    if (metricSource !== metricInput) {
      metricSource = metricInput;
      metricByTime = {};
      units = {};
      for (const [key, { unit, points }] of Object.entries(metricInput)) {
        units[key] = unit;
        metricByTime[key] = new Map(points.map(({ time, value }) => [time, value]));
      }
    }
    if (!from) external = {};
    for (const [key, byTime] of Object.entries(metricByTime)) {
      const series = (external[key] ??= [[]])[0];
      for (let i = from; i < count; i++) series[i] = byTime.get(barTime(i)) ?? NaN;
    }
    for (const [key, a, b] of [["TAKER", "TAKER_BUY", "TAKER_SELL"], ["LIQS", "LIQ_LONG", "LIQ_SHORT"]]) {
      if (!external[a] || !external[b] || units[a] !== units[b]) continue;
      external[key] = [external[a][0], external[b][0]];
      units[key] = units[a];
    }
    if (external.TAKER) {
      const values = (external.CVD ??= [[]])[0];
      let sum = from && Number.isFinite(values[from - 1]) ? values[from - 1] : 0;
      const step = timestamps ? hostInterval : period * 6e4;
      for (let i = from; i < count; i++) {
        const buy = external.TAKER[0][i], sell = external.TAKER[1][i];
        if (!Number.isFinite(buy) || !Number.isFinite(sell)) {
          sum = 0;
          values[i] = NaN;
          continue;
        }
        if (i && step && barTime(i) - barTime(i - 1) !== step) sum = 0;
        values[i] = sum += buy - sell;
      }
      units.CVD = units.TAKER;
    }
  }
  __name(alignMarketData, "alignMarketData");
  let tradeLayer, markerLoad;
  let renderTradeList = true ? null : fillTradeList;
  let markerFactory = true ? null : createTradeLayer;
  let allTrades = [], legacyTrades = [], flowUI, flowDirty = false;
  const flowModel = createWalletFlow({ scope: location.pathname + ":" + (drawingScope || markerScope || "chart"), options: flowOptions || {}, onChange() {
    flowDirty = true;
    schedule();
  } });
  flowUI = true ? mountDeferredUI({ root: $("wallet-flow-controls"), menu: $("wallet-flow-menu"), load: /* @__PURE__ */ __name(() => import("./direct-dev-optional-editors-RRYKPSLR.mjs"), "load"), mount: "mountWalletFlowControls", args: { model: flowModel, formatVolume } }) : mountWalletFlowControls({ root: $("wallet-flow-controls"), model: flowModel, formatVolume });
  let displayedTrades = [];
  function filterTrades() {
    const active = $("wallet").value;
    const side = $("trade-side").value;
    const rows = allTrades.filter((t) => (!active || active === tradeWalletKey(t)) && (!side || t.side === side));
    $("trade-count").textContent = "最近 " + Math.min(5, rows.length) + " / " + rows.length + " 笔";
    if (rows.length && !markerFactory) {
      markerLoad ??= Promise.all([import("./direct-dev-markers-DYREXEJV.mjs"), loadAvatars()]).then(([module]) => {
        if (disposed) return;
        const style = body.ownerDocument.createElement("style");
        style.textContent = module.markerCSS;
        root.append(style);
        markerFactory = module.createTradeLayer;
        renderTradeList = module.fillTradeList;
        filterTrades();
      }).catch((error) => {
        markerLoad = void 0;
        if (!disposed) announce(error.message, true);
      });
      return;
    }
    if (rows.length && !tradeLayer) tradeLayer = markerFactory($("trade-layer"), $("trade-detail"), { formatPrice, formatVolume, visibility: avatars.visibility, effects: fx, appearance: /* @__PURE__ */ __name(() => appearance.view?.options.wallet, "appearance"), whaleUsd: /* @__PURE__ */ __name(() => appearance.view?.options.wallet.whaleUsd ?? flowModel.options.whaleUsd, "whaleUsd"), onVisibilityChange: refreshAvatarSettings, redraw: schedule });
    displayedTrades = rows;
    tradeLayer?.setTrades(rows);
    $("trades-list").replaceChildren();
    if (!rows.length) {
      $("trades-list").textContent = "暂无成交记录";
      schedule();
      return;
    }
    renderTradeList($("trades-list"), rows, formatPrice, selectTrade);
    schedule();
  }
  __name(filterTrades, "filterTrades");
  function selectTrade(t, side) {
    const indexInList = displayedTrades.indexOf(t);
    if (indexInList < 0) {
      announce("暂无成交记录");
      return;
    }
    if (!count) {
      announce("暂无对应 K 线");
      return;
    }
    const index = Math.floor(timeIndex(t.time));
    if (index < 0 || index >= count || hostInterval && t.time >= barTime(index) + hostInterval) {
      announce("成交时间不在当前历史中");
      return;
    }
    if (!showTrades) $("toggle-trades").click();
    if ($("tool").value !== "平移") {
      $("tool").value = "平移";
      $("tool").dispatchEvent(new Event("change"));
    }
    initializeView();
    if (!embedded && body.ownerDocument.defaultView.matchMedia("(max-width: 850px)").matches && !inspectorPanel.hidden) $("panel-close").click();
    stopReplay();
    pan(index + Math.ceil(span * 0.55));
    hover = null;
    inspectedTime = barTime(index);
    draw();
    const selected = tradeLayer.selectTrade(indexInList);
    canvas.focus({ preventScroll: true });
    if (selected) announce(t.wallet + " " + side + " " + formatPrice(t.price), true);
    else announce("已定位 K 线，当前未显示该成交标记");
  }
  __name(selectTrade, "selectTrade");
  function receiveTrades(input) {
    legacyTrades = [...input];
    rebuildTrades();
  }
  __name(receiveTrades, "receiveTrades");
  function rebuildTrades() {
    allTrades = [...legacyTrades, ...flowModel.markerTrades()].sort((a, b) => a.time - b.time);
    const picker = $("wallet"), previous = picker.value;
    picker.replaceChildren(new Option("全部钱包", ""));
    const wallets = new Map(allTrades.map((t) => [tradeWalletKey(t), t]));
    for (const [key, t] of wallets) {
      const label = t.walletId ? t.wallet + " · " + t.walletId : t.wallet;
      picker.add(new Option(label, key));
    }
    if (wallets.has(previous)) picker.value = previous;
    filterTrades();
  }
  __name(rebuildTrades, "rebuildTrades");
  $("trade-side").onchange = filterTrades;
  $("wallet").onchange = filterTrades;
  const avatarSet = true ? [] : [0, 1, 2].map(demoTradeAvatar);
  function syncMarkerControls() {
    for (const id of ["toggle-trades", "wallet-markers-toggle"]) $(id).setAttribute("aria-pressed", String(showTrades));
  }
  __name(syncMarkerControls, "syncMarkerControls");
  function toggleMarkers() {
    showTrades = !showTrades;
    syncMarkerControls();
    try {
      localStorage.setItem(markerPreferenceKey, showTrades ? "visible" : "hidden");
    } catch {
    }
    if (!showTrades) tradeLayer?.clearSelection();
    schedule();
  }
  __name(toggleMarkers, "toggleMarkers");
  $("toggle-trades").onclick = toggleMarkers;
  $("wallet-markers-toggle").onclick = toggleMarkers;
  syncMarkerControls();
  const avatarMenu = $("avatar-display");
  function refreshAvatarSettings() {
    if (avatarMenu.open) {
      if (avatars) avatars.refresh();
      else loadAvatars().then((value) => {
        if (!disposed && avatarMenu.open) value.refresh();
      }).catch((error) => announce(error.message, true));
    } else schedule();
  }
  __name(refreshAvatarSettings, "refreshAvatarSettings");
  avatarMenu.addEventListener("toggle", refreshAvatarSettings);
  avatarMenu.addEventListener("click", (event) => {
    const side = event.target.closest?.("[data-avatar-side]")?.dataset.avatarSide;
    if (!side) return;
    const apply = /* @__PURE__ */ __name((model) => {
      if (!disposed) {
        model.visibility.setMode(side);
        tradeLayer?.clearSelection();
        model.refresh();
      }
    }, "apply");
    if (avatars) apply(avatars);
    else loadAvatars().then(apply).catch((error) => announce(error.message, true));
  });
  if (avatarMenu.open) refreshAvatarSettings();
  function onMarkerShortcut(event) {
    if (event.defaultPrevented || event.key.toLowerCase() !== "w" || event.ctrlKey || event.metaKey || event.altKey) return;
    const path = event.composedPath();
    if (path.some((el) => el.matches?.("input,textarea,select,[contenteditable]:not([contenteditable=false])"))) return;
    const activeBody = path.find((el) => el.classList?.contains("lumen-workspace") || el === document.body && root === document);
    if (activeBody ? activeBody !== body : !body.matches(":hover")) return;
    event.preventDefault();
    toggleMarkers();
  }
  __name(onMarkerShortcut, "onMarkerShortcut");
  function onDrawingShortcut(event) {
    const path = event.composedPath();
    if (path.some((el) => el.matches?.("input,textarea,select,[contenteditable]:not([contenteditable=false])"))) return;
    const activeBody = path.find((el) => el.classList?.contains("lumen-workspace") || el === document.body && root === document);
    if (activeBody ? activeBody !== body : !body.matches(":hover")) return;
    if (event.defaultPrevented) return;
    const shortcuts = { t: "趋势线", h: "水平线", r: "射线", f: "斐波那契", b: "矩形", l: "多头仓位", s: "空头仓位" };
    if (event.key === "?") {
      event.preventDefault();
      drawingTools().then((ui) => ui?.help());
      return;
    }
    if (event.altKey && event.shiftKey && event.key.toLowerCase() !== "r") {
      event.preventDefault();
      drawingTools().then((ui) => ui?.shortcut(event));
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      stepDrawingHistory(event.shiftKey);
      return;
    }
    if (event.altKey && event.key.toLowerCase() === "r" && !event.shiftKey) {
      event.preventDefault();
      reset();
      return;
    }
    if (event.altKey && event.key.toLowerCase() === "a") {
      event.preventDefault();
      alerts.createAt(alertHoverPrice);
    } else if (event.altKey && shortcuts[event.key.toLowerCase()]) {
      event.preventDefault();
      $("tool").value = shortcuts[event.key.toLowerCase()];
      $("tool").dispatchEvent(new Event("change"));
    } else if (event.key === "Escape" && $("tool").value !== "平移") {
      event.preventDefault();
      $("tool").value = "平移";
      $("tool").dispatchEvent(new Event("change"));
    } else if (["Delete", "Backspace"].includes(event.key) && selectedDrawing >= 0 && !event.defaultPrevented) {
      event.preventDefault();
      deleteSelection();
    }
  }
  __name(onDrawingShortcut, "onDrawingShortcut");
  body.ownerDocument.addEventListener("keydown", onDrawingShortcut);
  body.ownerDocument.addEventListener("keydown", onMarkerShortcut);
  function syncMarkerFade(tool = $("tool").value) {
    tradeLayer?.fadeMarkers(manualMarkerFade || pointers.size > 0 || tool !== "平移");
  }
  __name(syncMarkerFade, "syncMarkerFade");
  const inspectorPanel = $("research-panel");
  let inspectorFields, inspectorCurrent = false;
  function visibleInspectorFields() {
    return inspectorFields ??= mountInspector($("fields"), ["开盘", "最高", "最低", "收盘", "成交量"]);
  }
  __name(visibleInspectorFields, "visibleInspectorFields");
  const writeCandleReadout = mountCandleReadout($("info"), { terse: embedded, flashUpdates: true });
  let percentScale = false, headerReadoutsPending = false;
  let displayedCount = -1;
  function writeHeaderReadouts(quoteText) {
    if (!headerReadoutsPending) return;
    headerReadoutsPending = false;
    writeText($("quote"), count ? quoteText ?? formatPrice(bars[count * 5 - 2]) : "—");
    if (count !== displayedCount) {
      displayedCount = count;
      writeText($("stats"), count ? (embedded ? "共 " : "已加载 ") + count.toLocaleString() + " 根 K 线" : "暂无成交数据");
    }
  }
  __name(writeHeaderReadouts, "writeHeaderReadouts");
  const overview = historyOverview($("history"), $("scrub"), $("windowbox"));
  const navigatorView = embedded ? null : mountNavigator(root);
  if (!embedded) $("navigator").append(browseStudies);
  $("scrub").oninput = () => {
    initializeView();
    stopReplay();
    defaultWindow = false;
    hover = null;
    inspectedTime = null;
    pan(Number($("scrub").value) + span);
  };
  const pickTool = mountToolRail($("tool-rail"), $("tool"));
  function studyControls() {
    $("log").onchange = schedule;
    $("tool").onchange = () => {
      clearDrawingSelection();
      cancelDrawing();
      syncMarkerFade();
      if ($("tool").value !== "平移") drawingTools();
      const sheet = $("mobile-sheet");
      if (sheet.open) sheet.close();
      $("theme").open = false;
      body.classList.remove("mobile-tools-open");
      canvas.focus({ preventScroll: true });
    };
    $("delete-all-drawings").onclick = () => {
      if (!drawingBook.rows.length || !body.ownerDocument.defaultView.confirm("删除此币对的全部绘图？")) return;
      for (let i = drawingBook.rows.length - 1; i >= 0; i--) drawingBook.edit(i, null);
      clearDrawingSelection();
      schedule();
    };
    $("undo").onclick = () => stepDrawingHistory(false);
    $("redo").onclick = () => stepDrawingHistory(true);
    updateDrawingHint();
  }
  __name(studyControls, "studyControls");
  function refreshData(from) {
    dataRevision++;
    if (from === void 0) {
      timeWindow = null;
      if (liveRenderer) {
        liveRenderer = null;
        canvas.removeAttribute("data-streaming");
      }
      studyCache.reset(bars, count);
    } else studyCache.update(bars, count, from);
    if (!(bootstrapModels?.indicators && awaitingSnapshot)) indicatorCollection.open(location.pathname + ":" + (mobileSymbol || (embedded ? drawingScope || markerScope || $("title").textContent : markets[market][1])));
    scripts.restore();
    indicatorInput = { bars, length: count, time: /* @__PURE__ */ __name((i) => barTime(i), "time"), volumeBasis, intervalMs: hostInterval || period * 6e4 };
    if (from === void 0) publicDefaults.clear();
    else for (const runner of publicDefaults.values()) runner.setData(indicatorInput, from);
    indicatorCollection.setData(indicatorInput, from ?? 0);
    alignMarketData(from);
    if (from === void 0 || writeCandleReadout.readoutIndex >= from) writeCandleReadout.readoutIndex = -1;
    headerReadoutsPending = true;
    if (!embedded) writeHeaderReadouts();
    if (!count) {
      inspectorCurrent = false;
      inspectorFields?.forEach((el) => writeText(el, "—"));
      $("plot-symbol").textContent = "";
      $("inspect-time").textContent = "—";
      legend.render([]);
      $("candle-pos").hidden = true;
    }
  }
  __name(refreshData, "refreshData");
  const displaySession = true ? null : (lastIndex) => {
    if (timestamps) return;
    const lastMinute = (lastIndex + 1) * period - 1, firstMinute = Math.max(0, lastMinute - 1439);
    const data = datasets[market], price = data[lastMinute * 5 + 3], open = data[firstMinute * 5];
    let min = Infinity, max = -Infinity;
    for (let i = firstMinute; i <= lastMinute; i++) {
      min = Math.min(min, data[i * 5 + 2]);
      max = Math.max(max, data[i * 5 + 1]);
    }
    const pct = (price / open - 1) * 100;
    $("quote").textContent = formatPrice(price);
    $("change").textContent = (pct >= 0 ? "+" : "") + pct.toFixed(2) + "%";
    $("change").className = pct >= 0 ? "rise" : "fall";
    $("min").textContent = formatPrice(min);
    $("max").textContent = formatPrice(max);
    drawSession($("session-line"), data, firstMinute, lastMinute);
  };
  function formatPrice(value) {
    const key = Object.is(value, -0) ? "-0" : value;
    let text = priceLabels.get(key);
    if (text === void 0) {
      text = customPriceFormatter ? customPriceFormatter.format(value) : value !== 0 && Math.abs(value) < 1 ? Number(value.toPrecision(5)).toString() : decimalPrice(value);
      if (priceLabels.size >= 256) priceLabels.delete(priceLabels.keys().next().value);
      priceLabels.set(key, text);
    }
    return text;
  }
  __name(formatPrice, "formatPrice");
  function button(parent, label, action) {
    const el = document.createElement("button");
    el.textContent = label;
    el.onclick = action;
    $(parent).append(el);
    return el;
  }
  __name(button, "button");
  const periods = [];
  const choices = [];
  if (false) {
    for (const p of [1, 5, 15, 60]) periods.push(button("period", p === 60 ? "1h" : p + "m", () => {
      period = p;
      load();
    }));
    markets.forEach((m, i) => {
      const tile = button("markets", m[0] + " · " + m[1], () => {
        market = i;
        load();
      });
      marketTile(tile, m, datasets[i], i, formatPrice);
      choices.push(tile);
      $("market-pick").add(new Option(m[1] + " / USD", String(i)));
    });
    $("market-pick").onchange = () => {
      market = Number($("market-pick").value);
      load();
    };
  }
  function setLatestSpan() {
    defaultWindow = true;
    activeRange = "reset";
    span = Math.min(count, 90);
    end = count;
  }
  __name(setLatestSpan, "setLatestSpan");
  function initializeView() {
    if (!initialViewPending) return;
    initialViewPending = false;
    setLatestSpan();
  }
  __name(initializeView, "initializeView");
  function reset() {
    fx?.input("stop");
    initialViewPending = false;
    priceZoom = 1;
    setLatestSpan();
    hover = null;
    inspectedTime = null;
    cancelDrawing();
  }
  __name(reset, "reset");
  let timer;
  function stopReplay() {
    clearInterval(timer);
    timer = null;
    $("replay").textContent = "回放";
    $("replay").setAttribute("aria-pressed", false);
  }
  __name(stopReplay, "stopReplay");
  const load = true ? null : () => {
    clearDrawingSelection();
    drawingBook.open(["demo", markets[market][1], period], true);
    anchor = null;
    timestamps = null;
    stopReplay();
    const data = datasets[market], memory = new Float64Array(engine.memory.buffer, engine.buffer(), data.length);
    memory.set(data);
    count = engine.aggregate(length, period);
    bars = memory.subarray(0, count * 5);
    $("title").textContent = markets[market][0];
    $("pair").textContent = markets[market][1] + " / USD";
    $("market-pick").value = String(market);
    $("coin").textContent = assetMarks[market][0];
    $("coin").style.background = assetMarks[market][1];
    $("quote").textContent = decimalPrice(bars[count * 5 - 2]);
    periods.forEach((b, i) => b.setAttribute("aria-pressed", [1, 5, 15, 60][i] === period));
    const sampleOffsets = [404, 292, 169, 83, 21];
    const demoFills = sampleOffsets.map((ago, i) => {
      const minute = length - ago, side = i % 2 === 0 ? "buy" : "sell";
      return {
        time: epoch + minute * 6e4,
        price: Number(data[minute * 5 + 3].toFixed(2)),
        wallet: ["Orbit", "Nova", "Moss"][i % 3],
        side,
        avatar: avatarSet[i % 3],
        amount: [1.25, 0.48, 2.1, 0.72, 0.54][i]
      };
    });
    const sharedSale = demoFills[3];
    for (const [wallet, avatarIndex, amount] of [["Nova", 1, 0.38], ["Moss", 2, 0.95], ["Reed", null, 0.26], ["Orbit", 0, 0.14]]) {
      demoFills.push({ ...sharedSale, wallet, avatar: avatarSet[avatarIndex], amount });
    }
    receiveTrades(demoFills);
    metricInput = { TAKER_BUY: { unit: markets[market][1], points: [] }, TAKER_SELL: { unit: markets[market][1], points: [] } };
    for (let i = 0; i < count; i++) {
      let bought = 0, sold = 0;
      for (let m = i * period; m < Math.min(length, (i + 1) * period); m++) {
        const total = data[m * 5 + 4], buy = total * (0.5 + 0.3 * Math.sin(m * 0.021 + market) + 0.15 * Math.cos(m * 0.13));
        bought += buy;
        sold += total - buy;
      }
      metricInput.TAKER_BUY.points.push({ time: barTime(i), value: bought });
      metricInput.TAKER_SELL.points.push({ time: barTime(i), value: sold });
    }
    refreshData();
    displaySession(count - 1);
    choices.forEach((b, i) => b.setAttribute("aria-pressed", i === market));
    reset();
  };
  const priceAxisWidth = 72;
  const plotWidth = /* @__PURE__ */ __name(() => canvas.clientWidth - priceAxisWidth, "plotWidth");
  const clamp = /* @__PURE__ */ __name((value, min, max) => Math.min(max, Math.max(min, value)), "clamp");
  const barTime = /* @__PURE__ */ __name((i) => timestamps ? timestamps[i] : epoch + i * period * 6e4, "barTime");
  function timeIndex(time) {
    if (!timestamps) return (time - epoch) / (period * 6e4);
    if (count === 1 || time > timestamps[count - 1]) return count - 1 + (time - timestamps[count - 1]) / (hostInterval || 6e4);
    let first = 0, last = count;
    while (first < last) {
      const middle = Math.floor((first + last) / 2);
      if (timestamps[middle] < time) first = middle + 1;
      else last = middle;
    }
    const right = clamp(first, 1, count - 1), left = right - 1;
    return left + (time - timestamps[left]) / (timestamps[right] - timestamps[left]);
  }
  __name(timeIndex, "timeIndex");
  function formatTime(i, precise = false) {
    const iso = new Date(barTime(i)).toISOString();
    return iso.slice(5, precise ? 19 : 16).replace("T", " ");
  }
  __name(formatTime, "formatTime");
  let timeWindow = null;
  function getTimeWindow(start, end2, width, future) {
    if (!timeWindow || timeWindow.start !== start || timeWindow.end !== end2 || timeWindow.width !== width || timeWindow.future !== future) {
      timeWindow = { start, end: end2, width, future, dates: formatTime(start) + " — " + formatTime(end2 - 1) + " UTC" };
    }
    return timeWindow;
  }
  __name(getTimeWindow, "getTimeWindow");
  function describeBar(i) {
    return formatTime(i, true) + " UTC · " + ["开", "高", "低", "收"].map((label, k) => label + " " + formatPrice(bars[i * 5 + k])).join("  ");
  }
  __name(describeBar, "describeBar");
  function announce(message, raw = false) {
    const status = $("announce");
    if (status) status.textContent = raw ? message : localLabel(message);
  }
  __name(announce, "announce");
  function updateDrawingHint() {
    const hint = $("drawhint");
    if (!hint) return;
    const kind = $("tool").value;
    writeText(hint, kind === "平移" ? "" : isPosition(kind) ? "点击设置入场 · 拖动 TP / SL" : drawingUI?.threePoint(kind) && channelAnchor ? "选择第三点 · Esc 取消" : anchor ? "选择第二点 · Esc 取消" : ["水平线", "垂直线", "文字", "箭头标记"].includes(kind) ? "在主图选择位置" : "选择第一点");
  }
  __name(updateDrawingHint, "updateDrawingHint");
  function cancelDrawing() {
    anchor = null;
    channelAnchor = null;
    updateDrawingHint();
    schedule();
  }
  __name(cancelDrawing, "cancelDrawing");
  function placePoint(point) {
    if (!point) return;
    const kind = $("tool").value;
    if (isPosition(kind)) {
      const row = initialPosition(kind, point, Math.round(drawingView.endTime(point[0])), drawingView.priceRange);
      if (drawingBook.edit(drawingBook.rows.length, row)) {
        const index = drawingBook.rows.length - 1;
        $("tool").value = "平移";
        $("tool").dispatchEvent(new Event("change"));
        selectDrawing(index, true);
      }
      cancelDrawing();
      schedule();
      return;
    }
    if (kind === "气泡标注") {
      drawingTools().then((ui) => ui?.editText(point, -1, "气泡标注"));
      return;
    }
    if (kind === "价格标签") {
      drawingBook.edit(drawingBook.rows.length, [kind, point, [Math.round(drawingView.endTime(point[0])), point[1]]]);
      schedule();
      return;
    }
    if (kind === "文字") {
      drawingTools().then((ui) => ui?.editText(point));
      return;
    }
    if (drawingUI?.threePoint(kind) && anchor && !channelAnchor) {
      channelAnchor = point;
      updateDrawingHint();
      schedule();
      return;
    }
    if (["水平线", "垂直线", "箭头标记", "水平射线", "交叉线"].includes(kind) || anchor) {
      drawingBook.edit(drawingBook.rows.length, drawingUI?.threePoint(kind) ? [kind, anchor, channelAnchor, point] : [kind, anchor || point, point]);
      cancelDrawing();
      announce("已添加" + kind);
    } else {
      anchor = point;
      updateDrawingHint();
      announce("已设置第一点。选择第二点，按 Esc 取消。");
      schedule();
    }
  }
  __name(placePoint, "placePoint");
  function scheduledDraw() {
    frame = 0;
    perfMeasure("draw", renderFrame);
  }
  __name(scheduledDraw, "scheduledDraw");
  function schedule() {
    if (!disposed && !awaitingSnapshot && !frame) frame = requestAnimationFrame(scheduledDraw);
  }
  __name(schedule, "schedule");
  let drawnWidth = -1, drawnHeight = -1, drawnDpr = 0;
  const perf = enablePerf();
  function draw() {
    renderFrame.styleCache?.flush();
    return perfMeasure("draw", renderFrame);
  }
  __name(draw, "draw");
  function renderFrame() {
    const localLabel2 = renderFrame.localLabel || String;
    if (disposed) return;
    const paint = appearance?.view;
    const minimal = body.classList.contains("minimal");
    const styleCache = renderFrame.styleCache ??= createPlotStyle(body, () => {
      renderFrame.legendBounds?.invalidate();
      uiGeometry.invalidate?.(true);
      schedule();
    });
    const theme = styleCache.read(), { color, colors } = theme;
    const up = colors.up, down = colors.down, muted = colors.axis, grid = minimal || paint?.options.canvas.horizontalGrid === false ? "transparent" : paint?.options.canvas.gridColor || colors.grid;
    if (flowDirty) {
      flowDirty = false;
      rebuildTrades();
      flowUI?.refresh();
    }
    const addedIndicators = indicatorSnapshot().rows;
    const flowVisible = flowModel.count > 0 && flowPaneVisible(flowModel);
    let plan = renderFrame.studyPlan;
    if (!plan || plan.rows !== addedIndicators || plan.flow !== flowVisible || plan.minimal !== minimal || plan.ma !== ma) {
      const selectedPanes2 = [...studyPicker.panes], overlayKeys2 = [...studyPicker.overlays];
      if (flowVisible) selectedPanes2.push("WALLET_FLOW");
      for (const row of addedIndicators) {
        const pane = registeredDef(row.key).pane;
        if (pane === "separate") selectedPanes2.push(row.key);
        if (pane === "overlay") overlayKeys2.push(row.key);
      }
      if (ma && !studyPicker.overlays.has("SMA")) overlayKeys2.push("SMA");
      const canFocus = !minimal && selectedPanes2.some((key) => !hiddenStudies.has(key));
      $("focus").hidden = !canFocus;
      if (focused && !canFocus) focusChart(false);
      if (focused) selectedPanes2.length = 0;
      plan = renderFrame.studyPlan = { rows: addedIndicators, flow: flowVisible, minimal, ma, selectedPanes: selectedPanes2, overlayKeys: overlayKeys2, paneNames: minimal ? [] : selectedPanes2.filter((key) => !hiddenStudies.has(key)) };
    }
    const { selectedPanes, overlayKeys, paneNames } = plan;
    const viewport = uiGeometry.readSize?.(plotScroll);
    const viewportHeight = viewport?.height ?? plotScroll.clientHeight;
    const compact = (viewport?.width ?? plotScroll.clientWidth) < 600;
    const paneCount = paneNames.length;
    const mobileLayout = body.dataset.mobile === "true";
    if (!plan.layout || plan.height !== viewportHeight || plan.compact !== compact || plan.mobile !== mobileLayout) {
      plan.layout = indicatorPaneLayout(viewportHeight, paneNames, { compact, embedded, mobile: mobileLayout, isPublic: registeredRow });
      plan.height = viewportHeight;
      plan.compact = compact;
      plan.mobile = mobileLayout;
    }
    const { sizes: paneSizes, total: panesHeight, extra } = plan.layout;
    const resized = extra !== extraStudyHeight;
    if (resized) {
      extraStudyHeight = extra;
      plotStack.style.setProperty("--extra-study-height", extra + "px");
      plotStack.dataset.overflow = String(extra > 0);
      browseStudies.hidden = extra === 0;
      refreshStudyScroll();
    }
    const box = uiGeometry.readSize?.(canvas, resized);
    const w = box?.width ?? canvas.clientWidth, h = box?.height ?? canvas.clientHeight, d = devicePixelRatio;
    if (Number(plotStack.dataset.panes) !== paneCount) plotStack.dataset.panes = paneCount;
    drawnWidth = w;
    drawnHeight = h;
    drawnDpr = d;
    if (w <= 0 || h <= 0) return;
    initializeView();
    if (defaultWindow && end === count) span = Math.min(count, 90);
    if (activeRange !== "reset" && activeRange && end === count && timestamps) {
      const target = rangeWindow(timestamps.subarray(0, count), Number(activeRange), hostInterval || 6e4);
      if (target) span = target.span;
    }
    const bitmapWidth = Math.round(w * d), bitmapHeight = Math.round(h * d);
    if (canvas.width !== bitmapWidth) canvas.width = bitmapWidth;
    if (canvas.height !== bitmapHeight) canvas.height = bitmapHeight;
    ctx ??= canvas.getContext("2d");
    ctx.setTransform(d, 0, 0, d, 0, 0);
    const undoDisabled = !anchor && !drawingBook.canUndo, redoDisabled = !drawingBook.canRedo;
    if (undoButton.disabled !== undoDisabled) undoButton.disabled = undoDisabled;
    if (redoButton.disabled !== redoDisabled) redoButton.disabled = redoDisabled;
    const tool = (renderFrame.tool ??= $("tool")).value;
    const cursor = hover?.x >= w - priceAxisWidth ? "ns-resize" : tool === "平移" ? pointers.size ? "grabbing" : "grab" : "crosshair";
    if (canvas.style.cursor !== cursor) canvas.style.cursor = cursor;
    if (paint) paint.background(ctx, w, h, color("panel"));
    else {
      ctx.fillStyle = color("panel");
      ctx.fillRect(0, 0, w, h);
    }
    const width = w - priceAxisWidth, start = end - span;
    const future = end === count ? addedIndicators.reduce((n, r) => hiddenStudies.has(r.key) ? n : Math.max(n, registeredDef(r.key).future?.(indicatorCollection.get(r.key)) || 0), 0) : 0;
    const slots = span + Math.max(embedded ? 3 : 0, future), step = embedded && span < 10 ? Math.min(24, width / Math.max(1, slots)) : width / Math.max(1, slots), plotLeft = width - slots * step;
    const totalStudies = overlayKeys.length + selectedPanes.length;
    const palette = totalStudies > 1 ? theme.fullPalette : theme.palette;
    const collapsedPaneCount = selectedPanes.length - paneNames.length;
    const cappedLegend = overlayKeys.length + collapsedPaneCount > 2;
    const legendDensity = cappedLegend ? "compact" : "regular";
    if (plotStack.dataset.studyDensity !== legendDensity) plotStack.dataset.studyDensity = legendDensity;
    const bounds = embedded ? null : (renderFrame.legendBounds ??= observePlotLegend(root, schedule)).read();
    const legendTop = paneCount || cappedLegend ? bounds?.top || 0 : 0;
    const hasSummary = bounds?.summary && showTrades && allTrades.length > 0 && tool === "平移";
    const legendReserve = bounds && (hasSummary || cappedLegend) ? bounds.top + bounds.height + (hasSummary ? 36 : 8) : 0;
    const showVolume = !minimal && !hiddenStudies.has("VOL");
    const markerMode = showTrades;
    const reserved = embedded ? 8 : Math.max(parseFloat(color("plot-top")) || 76, legendReserve);
    const timeBottom = h - 26, markerRailTop = timeBottom - 24;
    const paneStart = markerRailTop - panesHeight;
    if (Number(plotStack.dataset.pricePaneHeight) !== paneStart) plotStack.dataset.pricePaneHeight = paneStart;
    const top = Math.min(reserved, cappedLegend ? Math.max(14, paneStart - 128) : h * 0.31);
    const rawVolume = showVolume ? Math.max(16, (paneStart - top) * (mobileLayout ? 0.08 : 0.11)) : 0;
    const volumeHeight = embedded && mobileLayout ? Math.min(rawVolume, Math.max(0, paneStart - top - 7 - 280)) : rawVolume;
    const bottom = paneStart - volumeHeight - 7;
    if (Number(plotStack.dataset.plotTop) !== top) plotStack.dataset.plotTop = top;
    if (Number(plotStack.dataset.plotBottom) !== bottom) plotStack.dataset.plotBottom = bottom;
    if (Number(plotStack.dataset.visibleCandles) !== span) plotStack.dataset.visibleCandles = span;
    const rightMargin = Math.max(embedded ? 3 : 0, future);
    if (Number(plotStack.dataset.rightMarginBars) !== rightMargin) plotStack.dataset.rightMarginBars = rightMargin;
    const loading = externalLoading || !count;
    if (body.classList.contains("loading") !== loading) body.classList.toggle("loading", loading);
    const interval = hostInterval || period * 6e4;
    const cachedRanges = lastViewState && lastViewState.revision === dataRevision && lastViewState.interval === interval;
    const ranges = cachedRanges ? lastViewState.ranges : timestamps ? [30, 60].filter((minutes) => rangeWindow(timestamps.subarray(0, count), minutes, hostInterval || 6e4)) : [];
    const from = count ? barTime(start) : null, to = count ? barTime(end - 1) + interval : null;
    const prev = lastViewState;
    if (!prev || prev.from !== from || prev.to !== to || prev.count !== count || prev.activeRange !== activeRange || prev.minimal !== minimal || prev.paneHeight !== panesHeight || prev.panes.length !== paneNames.length || paneNames.some((key, i2) => key !== prev.panes[i2]) || !cachedRanges && (ranges.length !== prev.ranges.length || ranges.some((v, i2) => v !== prev.ranges[i2]))) {
      lastViewState = { count, ranges, activeRange, panes: paneNames, minimal, paneHeight: panesHeight, from, to, interval, revision: dataRevision };
      const detail = { count, ranges: ranges.slice(), activeRange, panes: paneNames.slice(), minimal, paneHeight: panesHeight, from, to };
      body.dispatchEvent(new CustomEvent("lumen:view", { bubbles: true, composed: true, detail }));
    } else if (!cachedRanges) {
      prev.revision = dataRevision;
      prev.interval = interval;
    }
    projectPoint = drawingView = null;
    const timeRange = count ? getTimeWindow(start, end, width, future) : null;
    const visibleDates = timeRange?.dates ?? "";
    overview(bars, count, end, span, visibleDates);
    navigatorView?.(bars, count, end, span, period);
    writeText($("range-date"), visibleDates);
    const latestHidden = !count || end === count;
    if ($("latest").hidden !== latestHidden) $("latest").hidden = latestHidden;
    if (!count || width <= 0 || bottom <= top) {
      if (!inspectorPanel.hidden) visibleInspectorFields();
      tradeLayer?.render({ enabled: false });
      writeCandleReadout.showMessage("暂无行情");
      writeHeaderReadouts();
      return;
    }
    const displayBars = paint?.bars(bars, count, dataRevision) || bars;
    let { low, high, volume } = candleExtent(displayBars, bars, start, end, dataRevision);
    const overlays = [];
    for (const key of overlayKeys) {
      const series = indicators[key];
      if (!series) continue;
      overlays.push({ key, series });
      for (const values of series) for (let i2 = start; i2 < end + future; i2++) if (Number.isFinite(values[i2])) {
        low = Math.min(low, values[i2]);
        high = Math.max(high, values[i2]);
      }
    }
    if (high === low) {
      const pad = Math.abs(high) * 1e-3 || 1;
      low -= pad;
      high += pad;
    }
    const log = $("log").checked && low > 0;
    const scale = /* @__PURE__ */ __name((v) => log ? Math.log(v) : v, "scale");
    const unscale = /* @__PURE__ */ __name((v) => log ? Math.exp(v) : v, "unscale");
    const midpoint = (scale(high) + scale(low)) / 2;
    const halfRange = (scale(high) - scale(low)) * 0.58 / priceZoom;
    high = unscale(midpoint + halfRange);
    low = unscale(midpoint - halfRange);
    const scaledHigh = scale(high), scaledRange = scaledHigh - scale(low), priceHeight = bottom - top;
    const inverted = paint?.options.scales.invert;
    const x = /* @__PURE__ */ __name((i2) => plotLeft + (i2 - start + 0.5) * step, "x"), y = inverted ? (v) => bottom - (scaledHigh - scale(v)) / scaledRange * priceHeight : (v) => top + (scaledHigh - scale(v)) / scaledRange * priceHeight;
    indexAtX = /* @__PURE__ */ __name((px) => clamp(start + Math.floor((px - plotLeft) / step), start, end - 1), "indexAtX");
    const priceAtY = inverted ? (py2) => unscale(scaledHigh - (bottom - py2) / priceHeight * scaledRange) : (py2) => unscale(scaledHigh - (py2 - top) / priceHeight * scaledRange);
    const gridLineWidth = pixelWidth(d);
    const stroke = /* @__PURE__ */ __name((a, b, c, e, ink) => {
      if (ctx.lineWidth !== gridLineWidth) ctx.lineWidth = gridLineWidth;
      if (a === c) a = c = snapPixel(a, d);
      if (b === e) b = e = snapPixel(b, d);
      ctx.strokeStyle = ink;
      ctx.beginPath();
      ctx.moveTo(a, b);
      ctx.lineTo(c, e);
      ctx.stroke();
    }, "stroke");
    const axisFont = numericFont(ctx, color("sans"), paint?.options.canvas.fontSize || 11), chipStyle = { formatPrice, ink: color("price-label-ink"), font: axisFont };
    if (ctx.font !== axisFont) ctx.font = axisFont;
    measureText ??= createTextMeasurer(ctx);
    const reference = bars[start * 5 + 3];
    const relativePrices = percentScale && reference;
    const axisPrice = /* @__PURE__ */ __name((value) => paint ? paint.axis(value, reference, formatPrice) : relativePrices ? ((value - reference) / Math.abs(reference) * 100).toFixed(2) + "%" : formatPrice(value), "axisPrice");
    const closeY = Math.round(y(bars[(end - 1) * 5 + 3]) * d) / d;
    const priceBand = { left: 0, right: w, top: closeY - 6, bottom: closeY + 6, kind: "last-price-band" };
    const rawMarks = timeRange.marks ??= timeAxisTicks(barTime(start), barTime(end - 1) + future * (hostInterval || period * 6e4), width, timeIndex, x, hostInterval || period * 6e4).filter((mark) => mark.px >= plotLeft);
    const marks = paint ? paint.marks(rawMarks) : rawMarks;
    paint?.extras(ctx, { marks, width, top, bottom, h, muted, symbol: $("title").textContent });
    const priceTickLabels = [], axisValues = priceAxisTicks(low, high, bottom - top), axisStep = Math.abs((axisValues[1] ?? 0) - (axisValues[0] ?? 0));
    let previousAxisY = Infinity;
    if (!minimal) {
      ctx.strokeStyle = grid;
      ctx.lineWidth = pixelWidth(d);
      ctx.beginPath();
    }
    for (const value of axisValues) {
      const py2 = y(value);
      if (Math.abs(previousAxisY - py2) < 30) continue;
      if (!minimal) {
        ctx.moveTo(0, snapPixel(py2, d));
        ctx.lineTo(width, snapPixel(py2, d));
      }
      priceTickLabels.push({ text: axisPrice(value), baseline: py2 + 4, bold: majorPriceTick(value, axisStep) });
      previousAxisY = py2;
    }
    if (!minimal) ctx.stroke();
    const boll = overlays.find((item) => item.key === "BOLL")?.series;
    if (boll) {
      const first = Math.max(start, 19);
      if (first < end) {
        ctx.save();
        ctx.globalAlpha = 0.065;
        ctx.fillStyle = palette[4] || color("study-4");
        ctx.beginPath();
        for (let i2 = first; i2 < end; i2++) i2 === first ? ctx.moveTo(x(i2), y(boll[0][i2])) : ctx.lineTo(x(i2), y(boll[0][i2]));
        for (let i2 = end - 1; i2 >= first; i2--) ctx.lineTo(x(i2), y(boll[2][i2]));
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
    const denseColumns = step < 1 ? perfMeasure("lod", () => candleLOD(displayBars, start, end, x, dataRevision)) : null;
    let indicatorProtected, indicatorText;
    for (const { key } of overlays) {
      const def = registeredDef(key);
      if (def?.background || def?.paintUnder) {
        const rects = (def.paintUnder || ((c, o, v) => drawIndicator(c, def, o, v)))(ctx, indicatorCollection.get(key), { start, end, x, y, top, bottom, width, step, color, params: registeredRow(key).params, avoid: uiGeometry.read() });
        if (rects) (indicatorProtected ??= []).push(...rects);
      }
    }
    drawPriceSeries(ctx, displayBars, { start, end, x, y, step, high, low, top, bottom, width, canvasWidth: w, log, denseColumns, paint, line, hollow: body.dataset.theme === "b", up, down, renderer: liveRenderer, effects: fx });
    if (showVolume) {
      ctx.save();
      ctx.globalAlpha = 0.28;
      const barWidth = Math.min(10, Math.max(1, step * 0.62)), volumeBase = paneStart - 2;
      let previousInk;
      if (step < 1) {
        const columns = denseColumns;
        let max = 1;
        for (const c of columns) max = Math.max(max, c.volume);
        for (const c of columns) {
          const ink = c.close >= c.open ? up : down;
          if (ink !== previousInk) {
            ctx.fillStyle = ink;
            previousInk = ink;
          }
          const vh = c.volume / max * volumeHeight;
          ctx.fillRect(c.pixel, volumeBase - vh, 1, vh);
        }
      } else for (let i2 = start; i2 < end; i2++) {
        const offset = i2 * 5, ink = bars[offset + 3] >= bars[offset] ? up : down;
        if (ink !== previousInk) {
          ctx.fillStyle = ink;
          previousInk = ink;
        }
        const vh = bars[offset + 4] / (volume || 1) * volumeHeight;
        ctx.fillRect(x(i2) - barWidth / 2, volumeBase - vh, barWidth, vh);
      }
      ctx.restore();
    }
    function plot(series, ordinate, ink) {
      ctx.strokeStyle = ink;
      ctx.beginPath();
      let begun = false;
      if (step < 1) {
        for (const i2 of lineSamples(series, start, end, x)) {
          if (i2 === null) {
            begun = false;
            continue;
          }
          if (begun) ctx.lineTo(x(i2), ordinate(series[i2]));
          else ctx.moveTo(x(i2), ordinate(series[i2]));
          begun = true;
        }
      } else for (let i2 = start; i2 < end; i2++) {
        const value = series[i2];
        if (!Number.isFinite(value)) {
          begun = false;
          continue;
        }
        const px = x(i2), py2 = ordinate(value);
        if (begun) ctx.lineTo(px, py2);
        else {
          ctx.moveTo(px, py2);
          begun = true;
        }
      }
      ctx.stroke();
    }
    __name(plot, "plot");
    if (overlays.length) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, top, width, bottom - top);
      ctx.clip();
      for (const { key, series } of overlays) {
        const superDef = key === "SUPER" && publicDefaults.get(key)?.definition, customDef = registeredDef(key) || superDef;
        if (customDef?.background) continue;
        if (customDef) {
          if (customDef.paintText) (indicatorText ??= []).push({ def: customDef, key });
          const protectedRects = drawIndicator(ctx, customDef, superDef ? { up: series[0], down: series[1] } : indicatorCollection.get(key), { start, end, x, y, top, bottom, width, step, color, params: registeredRow(key)?.params, avoid: uiGeometry.read() });
          if (protectedRects) (indicatorProtected ??= []).push(...protectedRects);
          continue;
        }
        const appearance2 = overlayStyle[key], ink = palette[appearance2.ink] || color("study-" + appearance2.ink);
        series.forEach((values, k) => {
          ctx.setLineDash(key === "BOLL" && k === 1 && overlayKeys.includes("SMA") ? [2, 4] : appearance2.dash || []);
          plot(values, y, key === "SUPER" ? [up, down][k] : ink);
        });
      }
      ctx.restore();
    }
    const close = bars[(end - 1) * 5 + 3], py = closeY, label = axisPrice(close), quoteInk = close >= bars[(end - 1) * 5] ? up : down;
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.globalAlpha = 0.5;
    stroke(0, py, width, py, quoteInk);
    ctx.restore();
    const flowData = (embedded ? paneNames : selectedPanes).includes("WALLET_FLOW") ? flowModel.aggregate(timestamps ? timestamps.subarray(0, count) : Array.from({ length: count }, (_, j) => barTime(j)), hostInterval || period * 6e4, bars) : null;
    const paneTags = [], paneTickLabels = [];
    if (showVolume && volumeHeight >= 20 && !paint?.hideChips) {
      const value = bars[(end - 1) * 5 + 4], chips = resolveAxisChips([{ kind: "volume", y: paneStart - 2 - value / (volume || 1) * volumeHeight, value, text: formatVolume(value), color: color("raised"), textColor: muted, height: 16 }], { left: width, right: w - 2, top: bottom + 7, bottom: paneStart - 1 });
      paneTags.push(...chips);
      paintAxisChips(ctx, chips, { ...chipStyle, font: numericFont(ctx, color("sans"), 10) });
    }
    const compactNumber = /* @__PURE__ */ __name((v) => (renderFrame.compactFormat ??= Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 })).format(v), "compactNumber");
    let paneOffset = paneStart;
    const paneTops = [];
    paneNames.forEach((name, index) => {
      const pane = indicators[name] || external[name];
      const paneHeight = paneSizes[index], topY = paneOffset, bottomY = topY + paneHeight, dense = paneHeight < 70;
      paneTops.push(topY);
      paneOffset = bottomY;
      if (name === "WALLET_FLOW") {
        stroke(0, topY, w, topY, color("line"));
        const domain = drawWalletFlow(ctx, flowData, { start, end, x, top: topY, bottom: bottomY, width, step, up, down, accent: color("accent"), grid });
        paneTickLabels.push({ text: formatVolume(domain.max), baseline: topY + 34 }, { text: formatVolume(domain.min), baseline: bottomY - 3 });
        return;
      }
      const ink = name === "OI" ? color("accent") : palette[paneStyle[name]] || (paneStyle[name] ? color("study-" + paneStyle[name]) : palette[1]);
      stroke(0, topY, w, topY, color("line"));
      ctx.fillStyle = muted;
      if (!pane) {
        ctx.fillText(localLabel2("数据源未提供"), 7, topY + 35, width - 14);
        return;
      }
      if (name === "OI" || name === "FUNDING") {
        const samples = stepSamples(pane[0], start, end), funding = name === "FUNDING";
        const firstObserved = pane[0].findIndex(Number.isFinite);
        const emptyRight = firstObserved > start ? Math.min(width - 8, x(firstObserved) - 12) : samples.length < 2 ? Math.max(0, x(end - 1) - 16) : 0;
        if (firstObserved > start) {
          ctx.save();
          ctx.globalAlpha = 0.25;
          ctx.setLineDash([1, 4]);
          stroke(4, topY + paneHeight * 0.65, emptyRight, topY + paneHeight * 0.65, muted);
          ctx.restore();
        }
        const note = localLabel2(firstObserved > start ? "无早于 " + new Date(barTime(firstObserved)).toISOString().slice(11, 16) + " 的数据" : samples.length < 2 ? "采集中…" : "");
        if (ctx.font !== axisFont) ctx.font = axisFont;
        if (note && emptyRight - 12 > ctx.measureText(note).width) {
          ctx.textAlign = "center";
          ctx.fillStyle = muted;
          ctx.fillText(note, (emptyRight + 8) / 2, topY + 24 + (paneHeight - 24) / 2 + 4);
          ctx.textAlign = "left";
        }
        if (!samples.length) {
          if (funding) {
            ctx.save();
            ctx.setLineDash([3, 3]);
            stroke(0, topY + (paneHeight + 17) / 2, width, topY + (paneHeight + 17) / 2, color("line"));
            ctx.restore();
          }
          return;
        }
        let min2 = Math.min(...samples.map((p) => p.value)), max2 = Math.max(...samples.map((p) => p.value));
        if (funding) {
          const range = fundingScale(samples.map((p) => p.value));
          min2 = range.min;
          max2 = range.max;
        }
        const pad = (max2 - min2) * 0.15 || Math.abs(max2) * 15e-5 || 1e-4;
        if (!funding) {
          min2 -= pad;
          max2 += pad;
        }
        const axis2 = /* @__PURE__ */ __name((value) => bottomY - 7 - (value - min2) / (max2 - min2) * (paneHeight - 31), "axis");
        for (const v of funding ? [min2, 0, max2] : [min2, (min2 + max2) / 2, max2]) {
          if (!funding) stroke(0, axis2(v), width, axis2(v), grid);
          paneTickLabels.push({ text: funding ? fundingTick(v) : compactNumber(v), baseline: axis2(v) + 4 });
        }
        const latest2 = samples.at(-1).value, chipY = axis2(latest2), chipInk = funding ? latest2 >= 0 ? up : down : color("accent");
        const chip = { left: width, right: w - 2, top: chipY - 9, bottom: chipY + 9, kind: funding ? "funding" : "oi" };
        if (!paint?.hideChips) {
          paneTags.push(chip);
          ctx.fillStyle = chipInk;
          ctx.beginPath();
          ctx.roundRect(width, chip.top, w - width - 2, 18, 3);
          ctx.fill();
          ctx.fillStyle = color("price-label-ink");
          ctx.textAlign = "right";
          ctx.fillText(funding ? latest2.toFixed(5) + "%" : compactNumber(latest2), w - 6, chipY + 4, w - width - 8);
          ctx.textAlign = "left";
        }
        if (funding) drawFundingStep(ctx, pane[0], { start, end, x, y: axis2, right: width, up, down, zeroInk: color("line") });
        else drawStepArea(ctx, pane[0], { start, end, x, y: axis2, bottom: bottomY, top: topY, right: width, ink: color("accent") });
        return;
      }
      const customDef = registeredDef(name);
      if (customDef) {
        const result = indicatorCollection.get(name), extent = indicatorExtent(customDef, result, start, end);
        if (!extent) {
          ctx.fillStyle = muted;
          ctx.fillText(localLabel2("样本不足"), 8, topY + 35);
          return;
        }
        const axis2 = /* @__PURE__ */ __name((value) => bottomY - 8 - (value - extent.min) / (extent.max - extent.min) * Math.max(9, paneHeight - 32), "axis");
        const format = /* @__PURE__ */ __name((value) => indicatorTick(customDef, value), "format");
        for (const level of customDef.levels || []) {
          if (level.value < extent.min || level.value > extent.max) continue;
          stroke(0, axis2(level.value), width, axis2(level.value), grid);
          paneTickLabels.push({ text: level.label, baseline: axis2(level.value) + 4 });
        }
        if (!customDef.levels?.length) for (const value of [extent.min, extent.max]) paneTickLabels.push({ text: format(value), baseline: axis2(value) + 4 });
        drawIndicator(ctx, customDef, result, { start, end, x, y: axis2, top: topY + 23, bottom: bottomY, width, step, color, params: registeredRow(name).params });
        if (paint?.hideChips) return;
        const paneChips = resolveAxisChips(customDef.outputs.flatMap((o) => {
          const value = result[o.key][end - 1];
          return Number.isFinite(value) ? [{ kind: "indicator-pane", y: axis2(value), value, text: format(value), color: indicatorInk(customDef, o, registeredRow(name).params, color) }] : [];
        }), { left: width, right: w - 2, top: topY + 23, bottom: bottomY - 1 });
        paneTags.push(...paneChips);
        paintAxisChips(ctx, paneChips, chipStyle);
        return;
      }
      const bounded = ["RSI", "STOCH", "STOCHRSI", "MFI", "ADX", "WR"].includes(name);
      const guides = name === "WR" ? [-80, -20] : ["STOCHRSI", "STOCH", "MFI"].includes(name) ? [20, 80] : name === "ADX" ? [25, 50] : [30, 70];
      let min = bounded ? name === "WR" ? -100 : 0 : Infinity, max = bounded ? name === "WR" ? 0 : 100 : -Infinity;
      if (["MACD", "TAKER", "LIQS", "FUNDING"].includes(name)) min = max = 0;
      let hasValues = false;
      for (const series of pane) {
        if (bounded) {
          for (let i2 = start; i2 < end; i2++) if (Number.isFinite(series[i2])) {
            hasValues = true;
            break;
          }
          if (hasValues) break;
        } else {
          const extent = paneExtent(series, start, end, dataRevision);
          if (extent.lowAt < 0) continue;
          hasValues = true;
          min = Math.min(min, extent.min);
          max = Math.max(max, extent.max);
        }
      }
      if (!hasValues) {
        ctx.fillText(localLabel2(metricNames[name] ? "当前时段无样本" : "样本不足"), 7, topY + 35, width - 14);
        return;
      }
      if (!bounded && max === min) {
        const pad = Math.abs(min) * 0.01 || 1;
        min -= pad;
        max += pad;
      }
      const axisBottom = bottomY - (dense ? 3 : 8), axisRange = max - min, axisHeight = Math.max(9, paneHeight - (dense ? 27 : 31));
      const axis = /* @__PURE__ */ __name((v) => axisBottom - (v - min) / axisRange * axisHeight, "axis");
      if (bounded) {
        ctx.save();
        ctx.fillStyle = ink;
        ctx.globalAlpha = 0.06;
        ctx.fillRect(0, axis(guides[1]), width, axis(guides[0]) - axis(guides[1]));
        ctx.restore();
      }
      if (!dense || bounded) for (const v of bounded ? guides : [min, max]) {
        stroke(0, axis(v), width, axis(v), grid);
        if (!dense) paneTickLabels.push({ text: bounded ? String(v) : formatPrice(v), baseline: axis(v) });
      }
      if (dense && Number.isFinite(pane[0][end - 1])) {
        const lastValue = pane[0][end - 1];
        const reference2 = bounded ? guides.reduce((best, v) => Math.abs(v - lastValue) < Math.abs(best - lastValue) ? v : best) : name === "MACD" ? 0 : lastValue;
        const labelY = clamp(axis(reference2) + 4, topY + 13, bottomY - 2);
        if (name === "MACD") stroke(0, axis(0), width, axis(0), grid);
        ctx.fillStyle = muted;
        paneTickLabels.push({ text: bounded || name === "MACD" ? String(reference2) : formatPrice(reference2), baseline: labelY });
      }
      if (name === "FUNDING") stroke(0, axis(0), width, axis(0), color("line"));
      pane.forEach((series, k) => {
        if (["TAKER", "LIQS", "FUNDING"].includes(name) || name === "MACD" && k === 2) {
          let lastFill;
          const paired = pane.length === 2, zero = axis(0), barWidth = Math.max(1, Math.min(6, step * (paired ? 0.37 : 0.32)));
          ctx.save();
          if (name === "FUNDING") ctx.globalAlpha = 0.7;
          for (let i2 = start; i2 < end; i2++) {
            const value = series[i2];
            if (!Number.isFinite(value)) continue;
            const fill = paired ? k === 0 ? up : down : value >= 0 ? up : down;
            if (fill !== lastFill) {
              ctx.fillStyle = fill;
              lastFill = fill;
            }
            const py2 = axis(value);
            ctx.fillRect(x(i2) + step * (paired ? k === 0 ? -0.4 : 0 : -0.16), Math.min(zero, py2), barWidth, Math.max(1, Math.abs(py2 - zero)));
          }
          ctx.restore();
        } else {
          const lineInk = k ? palette[k + 1] : ink;
          if (name === "OI") drawStepArea(ctx, series, { start, end, x, y: axis, bottom: bottomY, top: topY, step, ink: lineInk });
          else plot(series, axis, lineInk);
          if (metricNames[name]) {
            ctx.fillStyle = lineInk;
            for (let i2 = start; i2 < end; i2++) if (Number.isFinite(series[i2]) && (i2 === start || !Number.isFinite(series[i2 - 1])) && (i2 === end - 1 || !Number.isFinite(series[i2 + 1]))) {
              ctx.beginPath();
              ctx.arc(x(i2), axis(series[i2]), 2.5, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      });
      if (paint?.hideChips) return;
      const candidates = [];
      for (let k = 0; k < pane.length; k++) {
        const value = pane[k][end - 1];
        if (Number.isFinite(value)) candidates.push({ kind: "indicator-pane", y: axis(value), value, text: bounded ? String(Math.round(value)) : formatPrice(value), color: k ? palette[k + 1] : ink });
      }
      const chips = resolveAxisChips(candidates, { left: width, right: w - 2, top: topY + 23, bottom: bottomY - 1 });
      paneTags.push(...chips);
      paintAxisChips(ctx, chips, chipStyle);
    });
    const protection = candleProtection(displayBars, start, end, span, x, y, step, d, paint ? 14 : 10, dataRevision, tradeLayer);
    let coordinateMap, prepared = false;
    const coordinates = /* @__PURE__ */ __name(() => coordinateMap ??= createCoordinateMap({
      times: timestamps ? timestamps.subarray(0, count) : Array.from({ length: count }, (_, i2) => barTime(i2)),
      left: plotLeft - start * step,
      step,
      top: inverted ? bottom : top,
      bottom: inverted ? top : bottom,
      low,
      high,
      scale,
      unscale,
      intervalMs: hostInterval || period * 6e4
    }), "coordinates");
    prepareDrawingView = /* @__PURE__ */ __name(() => {
      if (prepared) return;
      prepared = true;
      coordinates();
      projectPoint = /* @__PURE__ */ __name((px, py2, snap = false, shift = false) => {
        if (shift && anchor) {
          const p = constrainPoint({ x: x(timeIndex(anchor[0])), y: y(anchor[1]) }, { x: px, y: py2 });
          px = p.x;
          py2 = p.y;
        }
        if (px < 0 || px >= width || py2 < top || py2 > bottom) return null;
        const index = indexAtX(px), price = priceAtY(py2);
        if (snap || magnet) {
          const candidates = [];
          for (let j = Math.max(0, index - 1); j <= Math.min(count - 1, index + 1); j++) candidates.push({ time: barTime(j), open: bars[j * 5], high: bars[j * 5 + 1], low: bars[j * 5 + 2], close: bars[j * 5 + 3] });
          const point = magnetPoint({ x: px, y: py2 }, candidates, { x: /* @__PURE__ */ __name((t) => x(timeIndex(t)), "x"), y });
          if (point) return point;
        }
        return coordinateMap.unproject({ x: px, y: py2 });
      }, "projectPoint");
      drawingView = {
        localLabel: /* @__PURE__ */ __name((text) => localLabel2(text), "localLabel"),
        touch: body.dataset.thumb === "true",
        sourceVersion: dataRevision,
        intervalMs: hostInterval || period * 6e4,
        volumeBasis,
        from: barTime(start),
        to: barTime(end - 1),
        barsInRange: /* @__PURE__ */ __name((a, b) => {
          const out = [];
          for (let i2 = Math.max(0, Math.ceil(timeIndex(Math.min(a, b)))); i2 <= Math.min(count - 1, Math.floor(timeIndex(Math.max(a, b)))); i2++) out.push([barTime(i2), bars[i2 * 5 + 3], bars[i2 * 5], bars[i2 * 5 + 1], bars[i2 * 5 + 2], bars[i2 * 5 + 4]]);
          return out;
        }, "barsInRange"),
        until: replayUntil,
        pointAt: /* @__PURE__ */ __name((x2, y2, snap = false, shift = false) => projectPoint(x2, y2, snap, shift), "pointAt"),
        lastPriceY: closeY,
        indexAtTime: timeIndex,
        x: /* @__PURE__ */ __name((time) => coordinateMap.project([time, low]).x, "x"),
        y,
        width,
        top,
        bottom,
        textWidth: /* @__PURE__ */ __name((label2) => ctx.measureText(label2).width, "textWidth"),
        priceRange: high - low,
        endTime: /* @__PURE__ */ __name((time) => {
          const px = coordinateMap.project([time, low]).x, delta = Math.min(180, width * 0.32);
          const edge = clamp(px + (px > width * 0.65 ? -delta : delta), 4, width - 4);
          return coordinateMap.unproject({ x: edge, y: top })[0];
        }, "endTime"),
        shift(row, handle, origin, target, snap = false, constrain = false) {
          if (row[4]?.locked) return row;
          if (constrain) target = constrainPoint(origin, target);
          const next = structuredClone(row), point = projectPoint(clamp(target.x, 0, width - 0.01), clamp(target.y, top, bottom), snap);
          if (!point) return next;
          const initial = projectPoint(clamp(origin.x, 0, width - 0.01), clamp(origin.y, top, bottom)), expanded = drawingUI?.shiftExpanded(row, handle, point, (p) => [p[0] + point[0] - initial[0], unscale(scale(p[1]) - (target.y - origin.y) * scaledRange / priceHeight * (inverted ? -1 : 1))]);
          if (expanded) return expanded;
          if (isPosition(row[0])) {
            const p = next[3], entry = next[1][1], long = row[0] === "多头仓位", epsilon = entry * 1e-6;
            if (handle === 3) p.tp = long ? Math.max(entry + epsilon, point[1]) : Math.max(epsilon, Math.min(entry - epsilon, point[1]));
            else if (handle === 4) p.sl = long ? Math.max(epsilon, Math.min(entry - epsilon, point[1])) : Math.max(entry + epsilon, point[1]);
            else if (handle === 1) {
              next[1] = [point[0], clamp(point[1], Math.min(p.tp, p.sl) + epsilon, Math.max(p.tp, p.sl) - epsilon)];
              next[2][1] = next[1][1];
            } else if (handle === 2) next[2] = [point[0] === next[1][0] ? point[0] + 1 : point[0], entry];
            else {
              const initial2 = projectPoint(clamp(origin.x, 0, width - 0.01), clamp(origin.y, top, bottom));
              const dt = point[0] - initial2[0], delta = point[1] - initial2[1];
              if (Math.min(entry + delta, p.tp + delta, p.sl + delta) > 0) {
                for (const a of [next[1], next[2]]) {
                  a[0] += dt;
                  a[1] += delta;
                }
                p.tp += delta;
                p.sl += delta;
              }
            }
          } else if (handle) {
            next[handle] = point;
            if (row[0] === "画笔") next[3][handle === 1 ? 0 : next[3].length - 1] = point;
          } else {
            const initial2 = projectPoint(clamp(origin.x, 0, width - 0.01), clamp(origin.y, top, bottom));
            const dt = point[0] - initial2[0], unit = scaledRange / priceHeight * (inverted ? -1 : 1), dy = target.y - origin.y;
            if (row[0] === "画笔") next[3] = row[3].map((p) => [p[0] + dt, unscale(scale(p[1]) - dy * unit)]);
            for (const i2 of drawingUI?.threePoint(row[0]) ? [1, 2, 3] : [1, 2]) next[i2] = [row[0] === "水平线" ? row[i2][0] : row[i2][0] + dt, row[0] === "垂直线" ? row[i2][1] : unscale(scale(row[i2][1]) - dy * unit)];
          }
          return next;
        }
      };
    }, "prepareDrawingView");
    projectPoint = /* @__PURE__ */ __name((...args) => {
      prepareDrawingView();
      return projectPoint(...args);
    }, "projectPoint");
    const selected = inspectedTime === null ? null : Math.round(timeIndex(inspectedTime));
    const keyboardIndex = selected !== null && selected >= start && selected < end ? selected : null;
    const pointerIndex = hover && hover.x >= 0 && hover.x < width && hover.y >= 0 && hover.y < h ? indexAtX(hover.x) : null;
    if (overlayLayer.count) {
      coordinates();
      overlayLayer.draw(ctx, {
        localLabel: localLabel2,
        from: barTime(start),
        to: barTime(end - 1) + (hostInterval || period * 6e4),
        intervalMs: hostInterval || period * 6e4,
        start,
        end,
        count,
        width,
        top,
        bottom,
        low,
        high,
        step,
        color,
        project: coordinateMap.project,
        unproject: coordinateMap.unproject,
        get placement() {
          const boxes = [...uiGeometry.read(), ...protection.recent, priceBand];
          return { tool, plotLeft, protectedRects: boxes.map((r) => ({ ...r })).concat(protectedRegistry.rects()) };
        }
      });
    }
    let drawingLayer = emptyDrawingLayer, drawingGeometryChanged = false;
    if (drawingBook.rows.length || anchor || drawingUI?.preview) {
      prepareDrawingView();
      const drawingRows = anchor || drawingUI?.preview ? drawingBook.rows.slice() : drawingBook.rows;
      drawingGeometryChanged = drawingUI?.position(editPreview || drawingRows[selectedDrawing], drawingView);
      if (drawingUI?.preview) drawingRows.push(drawingUI.preview);
      if (anchor) {
        const preview = hover ? projectPoint(hover.x, hover.y, hover.snap, hover.shift) : null;
        if (preview) drawingRows.push(drawingUI?.threePoint(tool) ? [tool, anchor, channelAnchor || preview, preview] : [tool, anchor, preview]);
      }
      drawingLayer = renderDrawingLayer(ctx, drawingRows, { ...drawingView, color, formatPrice, axisRight: w, deferTags: true, onReady: schedule, intervalMs: hostInterval || period * 6e4, pricePrecision: customPriceFormatter?.resolvedOptions().maximumFractionDigits ?? 2 }, selectedDrawing, editPreview);
      syncDrawingProtection(drawingLayer.rects);
    } else if (latestDrawingRects.length) syncDrawingProtection(emptyDrawingLayer.rects);
    const i = pointerIndex ?? keyboardIndex ?? end - 1;
    const crosshairActive = pointerIndex !== null || keyboardIndex !== null;
    const cursorY = crosshairActive ? hover && hover.y >= top && hover.y <= bottom ? hover.y : keyboardIndex !== null ? y(bars[i * 5 + 3]) : null : null;
    const timeTag = crosshairActive ? paint ? paint.time(barTime(i), true) : formatTime(i, true) : "", tagWidth = crosshairActive ? Math.min(width, measureText(timeTag).width + 12) : 0;
    const tagLeft = Math.max(0, Math.min(x(i) - tagWidth / 2, width - tagWidth));
    const intervalMs = hostInterval || period * 6e4, priceCountdown = end === count && (!paint || paint.options.scales.lastPrice === "value-countdown") ? barCountdown(barTime(end - 1), intervalMs) : null;
    if (priceCountdown && priceCountdown !== "00:00") {
      axisTimer ??= setTimeout(() => {
        axisTimer = null;
        schedule();
      }, 1e3 - Date.now() % 1e3);
    } else if (axisTimer != null) {
      clearTimeout(axisTimer);
      axisTimer = null;
    }
    const chipRows = [{ kind: "price", priority: 100, y: closeY, value: close, text: label, color: quoteInk, height: priceCountdown ? 32 : 18, countdown: priceCountdown }, ...drawingLayer.chips];
    if (cursorY !== null) chipRows.push({ kind: "crosshair-price", priority: 90, y: cursorY, value: priceAtY(cursorY), text: axisPrice(priceAtY(cursorY)), color: color("chip"), textColor: color("ink") });
    const alertRows = alerts.list();
    for (const row of alertRows) {
      if (row.options && row.options.kind !== "price") continue;
      const yy = y(row.price);
      if (yy >= top && yy <= bottom) chipRows.push({ id: row.id, kind: "alert-chip", priority: 70, y: yy });
    }
    for (const { key, series } of overlays) {
      if (hiddenStudies.has(key)) continue;
      const def = registeredDef(key), row = registeredRow(key);
      series.forEach((values, k) => {
        if (def?.noAxisChip) return;
        const value = values[end - 1], yy = y(value);
        if (!Number.isFinite(value) || yy < top || yy > bottom) return;
        const ink = def ? indicatorInk(def, def.outputs[k], row.params, color) : palette[(overlayStyle[key]?.ink || 1) + k] || color("study-1");
        chipRows.push({ kind: "indicator-price", priority: 50, y: yy, value, color: ink, series: key });
      });
    }
    const axisChips = chipLayout(paint ? paint.chips(chipRows, reference, formatPrice) : chipRows, { left: width, right: w - 2, top, bottom });
    const occupied = [...paneTags, ...axisChips];
    if (crosshairActive) occupied.push({ left: tagLeft, right: tagLeft + tagWidth, top: h - 23, bottom: h - 3, kind: "time" });
    alertHoverPrice = cursorY !== null ? priceAtY(cursorY) : null;
    const alertButton = $("alert-axis-create");
    let actionBox;
    if (alertHoverPrice !== null) for (const dy of [12, -34, 34, -56, 56]) {
      const box2 = { left: width + 2, right: width + 32, top: cursorY + dy, bottom: cursorY + dy + 22, kind: "alert-create" };
      if (box2.top >= top && box2.bottom <= bottom && axisLabelVisible(box2, occupied, 2)) {
        actionBox = box2;
        break;
      }
    }
    if (alertButton.hidden !== !actionBox) alertButton.hidden = !actionBox;
    if (actionBox) {
      const left = actionBox.left + "px", top2 = actionBox.top + "px";
      if (alertButton.style.left !== left) alertButton.style.left = left;
      if (alertButton.style.top !== top2) alertButton.style.top = top2;
      occupied.push(actionBox);
    }
    const alertLayer = alerts.draw(ctx, { width, axisRight: w, top, bottom, y, color, chipFor: /* @__PURE__ */ __name((id) => axisChips.find((c) => c.kind === "alert-chip" && c.id === id), "chipFor") }, occupied, alertRows);
    paintAxisChips(ctx, alertRows.length ? axisChips.filter((chip) => chip.kind !== "alert-chip") : axisChips, chipStyle);
    const visibleTicks = drawAxisTicks(ctx, { priceTickLabels, paneTickLabels, marks, occupied, font: axisFont, muted, w, width, h, interval: hostInterval || period * 6e4, measureText });
    stroke(0, timeBottom, w, timeBottom, color("line"));
    stroke(width, 0, width, timeBottom, color("line"));
    const diagnosticTimes = timestamps, diagnosticCount = count, diagnosticStart = start, diagnosticSpan = span, diagnosticPeriod = period;
    let diagnosticTimeArray;
    const diagnosticView = {
      get candleRects() {
        return protection.candles;
      },
      priceText: label,
      priceCountdown,
      priceInk: quoteInk,
      walletFlow: { filter: flowModel.filter, options: flowModel.options, count: flowModel.count },
      indicators: addedIndicators,
      gutter: embedded && !mobileLayout ? 36 : 0,
      plotLeft,
      alertCurrentPrice: alerts.current,
      priceBounds: { low, high, log },
      alerts: alertRows.map(({ options, ...row }) => row),
      drawings: drawingLayer.diagnostics,
      tool,
      intervalMs: hostInterval || period * 6e4,
      count,
      span,
      start,
      end,
      firstTime: barTime(start),
      lastTime: barTime(end - 1),
      defaultBars: Math.min(count, 90),
      defaultFirstTime: barTime(Math.max(0, count - 90)),
      defaultLastTime: barTime(count - 1),
      get barTimes() {
        return diagnosticTimes ? diagnosticTimeArray ??= Array.from(diagnosticTimes.subarray(0, diagnosticCount)) : void 0;
      },
      get visibleTimes() {
        return Array.from({ length: diagnosticSpan }, (_, n) => diagnosticTimes ? diagnosticTimes[diagnosticStart + n] : epoch + (diagnosticStart + n) * diagnosticPeriod * 6e4);
      },
      lod: step < 1,
      slotWidth: step,
      plotWidth: width,
      top,
      bottom,
      width: w,
      height: h,
      crosshair: crosshairActive ? { x: x(i), y: cursorY, index: i, price: alertHoverPrice } : null,
      tags: occupied.map((box2) => ({ ...box2 })),
      ticks: visibleTicks
    };
    const legendRows = [];
    function customReadout(key, index) {
      const def = registeredDef(key);
      if (def.legendOnly) return "";
      const raw = indicatorCollection.get(key), series = def.display ? def.display(raw) : raw;
      return def.outputs.map((o) => {
        const value = series[o.key][index];
        return Number.isFinite(value) ? (def.outputs.length === 1 ? "" : (/\p{Script=Han}/u.test(o.label) && isBuiltinIndicator(def.id) ? localLabel2(o.label) : o.label) + " ") + (["VOL", "OBV"].includes(def.id) ? formatVolume(value) : value.toFixed(def.precision ?? 2)) : "—";
      }).join("  ");
    }
    __name(customReadout, "customReadout");
    function addLegend(key, label2, detailName, readout, compact2, ink, paneY) {
      const readOnly = key === "OI" || key === "FUNDING" || key === "WALLET_FLOW";
      legendRows.push({ key, name: label2, shortName: readOnly || key === "VOL" ? label2 : compactLabels[key] || key, detailName, readout, compact: compact2, color: ink, valueColor: readOnly ? void 0 : ink, editable: !readOnly, shown: !hiddenStudies.has(key), paneY });
    }
    __name(addLegend, "addLegend");
    function addCustomLegend(key, def, paneY) {
      const params = registeredRow(key).params;
      const title = def.legendName ? def.legendName(params, localLabel2) : (def.shortName || def.name) + (params.period ? " " + params.period : "");
      const readout = customReadout(key, i);
      addLegend(key, title, def.name, readout, readout, indicatorInk(def, def.outputs[0], params, color), paneY);
      if (def.legendOnly && paneY === void 0) legendRows.at(-1).shortName = title;
    }
    __name(addCustomLegend, "addCustomLegend");
    for (const key of overlayKeys) {
      const series = indicators[key], customDef = registeredDef(key), tone = overlayStyle[key]?.ink || 1;
      if (customDef) {
        addCustomLegend(key, customDef);
        continue;
      }
      const { detail, short } = valuesAt(key, series, i);
      addLegend(
        key,
        signatures[key],
        key,
        detail,
        totalStudies > 3 ? short : void 0,
        palette[tone] || color("study-" + tone)
      );
    }
    const volumeText = formatVolume(bars[i * 5 + 4]), absoluteCloseText = relativePrices ? void 0 : label;
    if (!minimal) addLegend("VOL", embedded ? "Vol" : localLabel2("成交量"), "VOL", volumeText);
    for (const name of selectedPanes) {
      const tone = paneStyle[name] || 1;
      const paneIndex = paneNames.indexOf(name);
      if (embedded && paneIndex < 0) continue;
      const paneY = paneIndex < 0 ? void 0 : paneTops[paneIndex] + 1 - legendTop;
      const useShort = compact || paneSizes[paneIndex] < 70 || totalStudies > 3;
      if (name === "WALLET_FLOW") {
        const unit2 = flowModel.options.unit === "usd" ? "USD" : baseSymbol(), readout = flowReadout(flowData, start, end, crosshairActive ? i : null, unit2, formatVolume);
        const label2 = localLabel2("钱包流");
        addLegend(name, label2 + " · " + flowLabel(flowModel.filter, localLabel2), label2, localLabel2(readout), compact ? localLabel2(flowReadout(flowData, start, end, crosshairActive ? i : null, unit2, formatVolume, true)) : void 0, color("accent"), paneY);
        continue;
      }
      const customDef = registeredDef(name);
      if (customDef) {
        addCustomLegend(name, customDef, paneY);
        continue;
      }
      const series = indicators[name] || external[name], { detail, short } = valuesAt(name, series, i);
      const unit = name === "EMA_PANE" ? timestamps ? " · 主图单位" : " USD" : "";
      const clean = /* @__PURE__ */ __name((value) => localLabel2(value === "—" || value === "未提供" ? value : value + unit), "clean");
      addLegend(
        name,
        localLabel2(name === "OI" ? "持仓量 OI" : name === "FUNDING" ? "资金费率" : signatures[name]),
        localLabel2(metricNames[name] || name),
        clean(detail),
        useShort ? clean(short) : void 0,
        palette[tone] || color("study-" + tone),
        paneY
      );
      if (name === "OI") {
        const value = stepSamples(series?.[0] || [], i, i + 1).at(-1)?.value;
        if (Number.isFinite(value)) {
          legendRows.at(-1).readout = compactNumber(value);
          legendRows.at(-1).compact = compactNumber(value);
        }
      }
      if (name === "FUNDING") {
        const value = stepSamples(series?.[0] || [], i, i + 1).at(-1)?.value;
        if (Number.isFinite(value)) {
          const funding = fundingReadout(value), row = legendRows.at(-1);
          row.annualized = " · " + localLabel2("年化") + " " + funding.annualized;
          row.readout = funding.hourly + row.annualized;
          row.compact = funding.hourly;
          row.annualDirection = funding.positive ? "rise" : "fall";
        }
      }
    }
    const animateReadouts = !crosshairActive && end === count && !pointers.size && legend.lastRevision !== dataRevision;
    legend.lastRevision = dataRevision;
    const legendChanged = legend.render(legendRows, { animate: animateReadouts, colors });
    if (crosshairActive) {
      let axisTag = function(text, left, baseline, maxWidth, measuredWidth = ctx.measureText(text).width + 8) {
        const size = left >= width ? w - width - 2 : Math.min(maxWidth, measuredWidth);
        ctx.fillStyle = color("chip");
        ctx.beginPath();
        ctx.roundRect(left, baseline - 13, size, 18, 4);
        ctx.fill();
        ctx.fillStyle = color("ink");
        if (left >= width) {
          ctx.textAlign = "right";
          ctx.fillText(text, w - 6, baseline, maxWidth - 8);
          ctx.textAlign = "left";
        } else ctx.fillText(text, left + 4, baseline, maxWidth - 8);
      };
      __name(axisTag, "axisTag");
      if (paint) paint.crosshair(ctx);
      else ctx.setLineDash([3, 4]);
      const crosshairInk = paint?.options.canvas.crosshairColor || "rgba(255,255,255,.28)";
      stroke(x(i), top, x(i), h - 22, crosshairInk);
      if (cursorY !== null) stroke(0, cursorY, width, cursorY, crosshairInk);
      ctx.setLineDash([]);
      ctx.fillStyle = color("chip");
      ctx.beginPath();
      ctx.roundRect(tagLeft, h - 23, tagWidth, 20, 4);
      ctx.fill();
      ctx.fillStyle = color("ink");
      ctx.textAlign = "center";
      ctx.fillText(timeTag, tagLeft + tagWidth / 2, h - 9, tagWidth - 12);
      ctx.textAlign = "left";
    }
    const inspectorOpen = !inspectorPanel.hidden;
    if (!inspectorOpen) inspectorCurrent = false;
    let readoutGeometryChanged = false;
    if (i !== writeCandleReadout.readoutIndex || inspectorOpen && !inspectorCurrent) {
      writeCandleReadout.readoutIndex = i;
      const open = bars[i * 5], closePrice = bars[i * 5 + 3], pct = open ? (closePrice - open) / Math.abs(open) * 100 : null;
      const parts = $("title").textContent.split(" · "), symbol = timestamps ? parts[0] : markets[market][1] + " / USD", source = sourceName || parts.slice(1).join(" · ");
      const caption = symbol + " · " + (hostInterval || period * 6e4) / 6e4 + (source ? " · " + source : "");
      if ($("plot-symbol").textContent !== caption) {
        writeText($("plot-symbol"), caption);
        readoutGeometryChanged = true;
      }
      const timestamp = formatTime(i, true);
      const values = [
        formatPrice(open),
        formatPrice(bars[i * 5 + 1]),
        formatPrice(bars[i * 5 + 2]),
        (i === end - 1 ? absoluteCloseText : void 0) ?? formatPrice(closePrice),
        volumeText
      ];
      const direction = closePrice >= open ? "rise" : "fall";
      const change = pct === null ? null : (pct >= 0 ? "+" : "") + pct.toFixed(2) + "%";
      readoutGeometryChanged = writeCandleReadout(values, change, timestamp + " UTC", direction, animateReadouts, colors) || readoutGeometryChanged;
      if (inspectorOpen) {
        visibleInspectorFields();
        writeText($("inspect-time"), timestamp);
        inspectorFields.forEach((el, k) => writeText(el, values[k]));
        if (inspectorFields[3].className !== direction) inspectorFields[3].className = direction;
        const extent = bars[i * 5 + 1] - bars[i * 5 + 2], position = $("candle-pos");
        if (position.hidden !== !extent) position.hidden = !extent;
        if (extent) {
          const left = 100 * (bars[i * 5 + 3] - bars[i * 5 + 2]) / extent + "%";
          if (position.style.left !== left) position.style.left = left;
        }
        inspectorCurrent = true;
      }
    }
    const historyNote = $("history-note");
    if (!historyNote.hidden) {
      const noteTop = top + 44 + (overlayKeys.length + (minimal ? 0 : 1)) * 18 + 5 + "px";
      if (historyNote.style.top !== noteTop) historyNote.style.top = noteTop;
    }
    const uiRects = uiGeometry.read(legendChanged || drawingGeometryChanged || readoutGeometryChanged);
    const footerRect = { left: 0, right: w, top: h, bottom: h + 32, kind: "footer" };
    const candleRects = protection.recent;
    if (indicatorText) {
      const avoid = [...occupied, ...candleRects, ...uiRects, ...drawingLayer.rects, ...protectedRegistry.rects(), priceBand];
      for (const textRole of ["table", "label", "box"]) for (const { def, key } of indicatorText) {
        const rects = def.paintText(ctx, indicatorCollection.get(key), { start, end, x, y, top, bottom, width, step, color, avoid, textRole });
        if (rects) {
          (indicatorProtected ??= []).push(...rects);
          avoid.push(...rects);
        }
      }
    }
    latestProtected = [...occupied, ...indicatorProtected || emptyDrawingLayer.rects, priceBand, ...candleRects, ...uiRects, footerRect];
    const allProtected = [...latestProtected, ...protectedRegistry.rects()];
    syncMarkerFade(tool);
    tradeLayer?.render({
      start,
      end,
      barTime,
      timeIndex,
      x,
      y,
      width,
      top,
      bottom,
      barsRevision: bars,
      barLow: /* @__PURE__ */ __name((j) => displayBars[j * 5 + (inverted ? 1 : 2)], "barLow"),
      barHigh: /* @__PURE__ */ __name((j) => displayBars[j * 5 + (inverted ? 2 : 1)], "barHigh"),
      enabled: markerMode,
      intervalMs: timestamps ? hostInterval : period * 6e4,
      count,
      bounds: { left: 0, top: 0, right: width, bottom: paneStart - 1 },
      edgeBounds: { left: 0, top: markerRailTop, right: width, bottom: timeBottom },
      protectedRects: allProtected,
      candleRects: protection.candles
    });
    canvas.lumenView = Object.freeze(Object.assign(diagnosticView, { protectedRects: allProtected.map((rect) => ({ ...rect })), markerPlacements: tradeLayer?.placements() || [], markersVisible: showTrades, markersFaded: manualMarkerFade || pointers.size > 0 || tool !== "平移" }));
    writeHeaderReadouts(end === count ? absoluteCloseText : void 0);
    fx?.frame(canvas.lumenView, tradeLayer?.effectsView(), bars[(count - 1) * 5 + 3], colors);
    onPublicRange?.(barTime(start), barTime(end - 1), span, intervalMs);
    if (onPublicCrosshair) {
      if (crosshairActive) onPublicCrosshair(barTime(i), alertHoverPrice, x(i), cursorY);
      else onPublicCrosshair(null);
    }
    if (onCrosshairTime) {
      const time = pointerIndex === null ? null : barTime(pointerIndex);
      if (time !== lastPointerTime) {
        lastPointerTime = time;
        if (time !== null) onCrosshairTime(time);
      }
    }
  }
  __name(renderFrame, "renderFrame");
  function pan(target) {
    activeRange = null;
    if (Math.round(target) < count) defaultWindow = false;
    end = clamp(Math.round(target), span, count);
    schedule();
  }
  __name(pan, "pan");
  function zoomTo(targetSpan, fraction, anchorIndex) {
    if (!count) return;
    defaultWindow = false;
    activeRange = null;
    span = clamp(Math.round(targetSpan), Math.min(10, count), count);
    const column = Math.floor(fraction * (span + (embedded ? 3 : 0)) + 1e-8);
    pan(Math.floor(anchorIndex + 1e-8) - column + span);
  }
  __name(zoomTo, "zoomTo");
  function zoom(factor, fraction = 1) {
    initializeView();
    const view = zoomWindow({ count, end, span, target: span * factor, fraction, margin: embedded ? 3 : 0 });
    defaultWindow = false;
    span = view.span;
    pan(view.end);
  }
  __name(zoom, "zoom");
  function pointerPosition(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }
  __name(pointerPosition, "pointerPosition");
  function pinchGeometry() {
    const [a, b] = pointers.values();
    return {
      fraction: clamp((a.x + b.x) / (2 * plotWidth()), 0, 1),
      distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))
    };
  }
  __name(pinchGeometry, "pinchGeometry");
  canvas.onpointerdown = (event) => {
    fx?.input("stop");
    if (!count || event.button !== 0 || pointers.size === 2) return;
    if (pointers.size && (event.pointerType !== "touch" || gesture.pointerType !== "touch")) return;
    const width = canvas.clientWidth - priceAxisWidth;
    if (width <= 0) return;
    initializeView(width + priceAxisWidth);
    const point = pointerPosition(event);
    pointers.set(event.pointerId, point);
    syncMarkerFade();
    canvas.setPointerCapture(event.pointerId);
    inspectedTime = null;
    canvas.dataset.grabbing = "true";
    if (pointers.size === 2) {
      clearDrawingSelection();
      cancelDrawing();
      const { fraction, distance } = pinchGeometry();
      gesture = { distance, span, anchorIndex: end - span + fraction * (span + (embedded ? 3 : 0)) };
      hover = null;
    } else {
      gesture = { start: point, end, span, slotWidth: (canvas.clientWidth - priceAxisWidth) / (span + (embedded ? 3 : 0)), pointerType: event.pointerType, canTap: true, priceScale: point.x >= width, initialZoom: priceZoom };
      if ($("tool").value !== "平移") prepareDrawingView?.();
      if ($("tool").value !== "平移" && drawingView) {
        gesture.drawStart = projectPoint(point.x, point.y, event.ctrlKey || event.metaKey);
      }
      if ($("tool").value === "平移" && drawingBook.rows.length) {
        prepareDrawingView?.();
        const hit = findDrawing(drawingBook.rows, point, drawingView, event.pointerType === "touch" ? 13 : 6);
        selectDrawing(hit?.index ?? -1);
        if (hit && !drawingBook.rows[hit.index][4]?.locked) {
          gesture.drawing = { ...hit, original: drawingBook.rows[hit.index] };
          canvas.focus({ preventScroll: true });
          announce("已选中" + gesture.drawing.original[0]);
        }
      }
      hover = point;
    }
    if (pointers.size === 1 && !gesture.drawStart && !gesture.drawing && !gesture.priceScale) fx?.input("start", point.x, event.pointerType);
    schedule();
  };
  canvas.onpointermove = (event) => {
    const point = pointerPosition(event);
    const tracked = pointers.has(event.pointerId);
    if (pointers.size && !tracked) return;
    if (!tracked && point.x >= plotWidth() && !$("alert-axis-create").hidden) return;
    if (tracked) pointers.set(event.pointerId, point);
    if (pointers.size === 2) {
      const { fraction, distance } = pinchGeometry();
      zoomTo(gesture.span * gesture.distance / distance, fraction, gesture.anchorIndex);
      return;
    }
    inspectedTime = null;
    hover = { ...point, snap: event.ctrlKey || event.metaKey, shift: event.shiftKey };
    if (tracked) {
      fx?.input("move", point.x);
      const dx = point.x - gesture.start.x, dy = point.y - gesture.start.y;
      if (Math.hypot(dx, dy) > 6) gesture.canTap = false;
      if (gesture.drawing && drawingView) {
        if (!gesture.canTap) editPreview = drawingView.shift(gesture.drawing.original, gesture.drawing.handle, gesture.start, point, event.ctrlKey || event.metaKey, event.shiftKey);
      } else if (gesture.drawStart && !gesture.canTap && !anchor && !["水平线", "垂直线", "文字", "箭头标记"].includes($("tool").value) && !isPosition($("tool").value)) {
        anchor = gesture.drawStart;
      } else if (gesture.priceScale) priceZoom = clamp(gesture.initialZoom * Math.exp(dy / 165), 0.1, 10);
      else if ($("tool").value === "平移" && plotWidth() > 0) pan(panWindow({ count, end: gesture.end, span: gesture.span, deltaX: dx, slotWidth: gesture.slotWidth }));
    }
    schedule();
  };
  function finishPointer(event) {
    if (!pointers.has(event.pointerId)) return;
    const canDraw = event.type === "pointerup" && pointers.size === 1 && !!gesture.drawStart && $("tool").value !== "平移";
    if (event.type !== "pointerup" && gesture.drawStart) cancelDrawing();
    pointers.delete(event.pointerId);
    syncMarkerFade();
    if (!pointers.size) delete canvas.dataset.grabbing;
    if (pointers.size) {
      gesture = { start: pointers.values().next().value, end, span, slotWidth: plotWidth() / (span + (embedded ? 3 : 0)), pointerType: "touch", canTap: false };
      return;
    }
    if (gesture.drawing && editPreview && event.type === "pointerup") {
      drawingBook.edit(gesture.drawing.index, editPreview);
      selectDrawing(gesture.drawing.index);
      announce("已移动所选标注");
    }
    editPreview = null;
    const gestureWasTap = gesture.canTap && event.type === "pointerup";
    if (event.type === "pointerup" && !gestureWasTap && !gesture.drawing && !gesture.drawStart && !gesture.priceScale) fx?.input("end");
    else fx?.input("stop");
    gesture = null;
    if (event.pointerType === "touch") {
      const point = pointerPosition(event);
      if (gestureWasTap && $("tool").value === "平移" && point.x >= 0 && point.x < plotWidth()) {
        inspectedTime = barTime(indexAtX?.(point.x) ?? end - 1);
        const expanded = body.classList.toggle("legend-expanded");
        $("info").setAttribute("aria-expanded", String(expanded));
      }
      hover = null;
    }
    if (canDraw) {
      const point = pointerPosition(event);
      if (frame) draw();
      placePoint(projectPoint?.(point.x, point.y, event.ctrlKey || event.metaKey, event.shiftKey));
    }
    schedule();
  }
  __name(finishPointer, "finishPointer");
  canvas.ondblclick = (event) => {
    const p = pointerPosition(event);
    if (drawingBook.rows.length) prepareDrawingView?.();
    const hit = drawingBook.rows.length && drawingView && findDrawing(drawingBook.rows, p, drawingView, 6);
    if (hit) {
      selectDrawing(hit.index);
      drawingTools().then((ui) => ui?.settings(hit.index));
      return;
    }
    if (p.x >= plotWidth()) {
      priceZoom = 1;
      schedule();
      announce("价格轴已恢复自动");
    } else {
      stopReplay();
      reset();
      announce("已恢复最新时间窗口");
    }
  };
  canvas.onpointerup = finishPointer;
  canvas.onpointercancel = finishPointer;
  canvas.onlostpointercapture = finishPointer;
  canvas.onpointerleave = (event) => {
    if (event.relatedTarget === $("alert-axis-create") || event.relatedTarget?.closest?.(".chart-legend,.plot-context-menu")) return;
    hover = null;
    schedule();
  };
  const onPlotWheel = /* @__PURE__ */ __name((event) => {
    if (event.target?.closest?.("input,select,textarea,[role=menu]")) return;
    if (event.shiftKey && extraStudyHeight) {
      event.preventDefault();
      plotScroll.scrollTop += event.deltaY || event.deltaX;
      return;
    }
    if (!count || !event.deltaY || plotWidth() <= 0) return;
    event.preventDefault();
    const point = pointerPosition(event);
    if (!hover || Math.abs(hover.x - point.x) >= 1 || Math.abs(hover.y - point.y) >= 1) hover = point;
    const fraction = clamp(hover.x / plotWidth(), 0, 1);
    const factor = event.deltaY > 0 ? 1.15 : 0.87;
    if (!fx?.wheel(factor, fraction)) zoom(factor, fraction);
  }, "onPlotWheel");
  plotStack.addEventListener("wheel", onPlotWheel, { passive: false });
  canvas.oncontextmenu = async (event) => {
    event.preventDefault();
    const point = pointerPosition(event), data = projectPoint?.(point.x, point.y);
    if (!data) return;
    fx?.input("stop");
    contextMenu?.destroy();
    const request = ++contextRequest;
    prepareDrawingView?.();
    const hit = drawingBook.rows.length && drawingView ? findDrawing(drawingBook.rows, point, drawingView, 6) : null;
    const duplicateIndex = hit ? hit.index : selectedDrawing;
    if (hit) selectDrawing(hit.index);
    const m = true ? await import("./direct-dev-plot-context-TRXHKQN3.mjs") : { openPlotMenu };
    if (disposed || request !== contextRequest) return;
    contextMenu = m.openPlotMenu({ canvas, parent: plotStack, x: point.x, y: point.y, price: data[1], formatPrice, redraw: schedule, actions: { reset, alert: /* @__PURE__ */ __name((p) => alerts.createAt(p), "alert"), line: /* @__PURE__ */ __name((p) => {
      drawingBook.edit(drawingBook.rows.length, ["水平线", [data[0], p], [data[0], p]]);
      schedule();
    }, "line"), duplicate: duplicateIndex >= 0 && drawingBook.rows[duplicateIndex] ? /* @__PURE__ */ __name(() => duplicateDrawing(duplicateIndex), "duplicate") : void 0, settings: /* @__PURE__ */ __name(() => appearance.open(), "settings"), error: announce } });
  };
  canvas.onkeydown = (event) => {
    const { key, shiftKey } = event;
    if ((event.ctrlKey || event.metaKey) && key.toLowerCase() === "d") {
      if (selectedDrawing >= 0) {
        event.preventDefault();
        duplicateDrawing(selectedDrawing);
      }
      return;
    }
    if ((event.ctrlKey || event.metaKey) && key.toLowerCase() === "z") {
      event.preventDefault();
      stepDrawingHistory(shiftKey);
      return;
    }
    if (selectedDrawing >= 0 && ["Delete", "Backspace", "Escape"].includes(key)) {
      event.preventDefault();
      if (key === "Escape") {
        clearDrawingSelection();
        schedule();
      } else deleteSelection();
      return;
    }
    if (key === "Escape" && anchor) {
      event.preventDefault();
      cancelDrawing();
      announce("已取消标注");
      return;
    }
    if (!count || event.ctrlKey || event.metaKey || event.altKey) return;
    if (/^[1-9]$/.test(key)) {
      pickTool(Number(key) - 1);
      event.preventDefault();
      return;
    }
    if (key === "ArrowLeft" || key === "ArrowRight") {
      initializeView();
      const direction = key === "ArrowLeft" ? -1 : 1;
      hover = null;
      if (shiftKey) {
        inspectedTime = null;
        pan(end + direction * 5);
      } else {
        const current = inspectedTime === null ? end - 1 : clamp(Math.round(timeIndex(inspectedTime)), end - span, end - 1);
        const next = clamp(current + direction, 0, count - 1);
        pan(end + direction);
        if (next < end - span) pan(next + span);
        if (next >= end) pan(next + 1);
        inspectedTime = barTime(next);
        onCrosshairTime?.(inspectedTime);
        announce(describeBar(next));
        schedule();
      }
    } else if (["+", "=", "-"].includes(key)) {
      initializeView();
      hover = null;
      const fraction = inspectedTime === null ? 1 : clamp((timeIndex(inspectedTime) - (end - span) + 0.5) / span, 0, 1);
      zoom(key === "-" ? 1.25 : 0.8, fraction);
    } else if ((key === "Enter" || key === " ") && $("tool").value !== "平移") {
      event.preventDefault();
      if (event.repeat) return;
      initializeView();
      hover = null;
      const i = inspectedTime === null ? end - 1 : clamp(Math.round(timeIndex(inspectedTime)), end - span, end - 1);
      inspectedTime = barTime(i);
      placePoint([inspectedTime, bars[i * 5 + 3]]);
    } else return;
    event.preventDefault();
  };
  $("more").onclick = () => zoom(0.8);
  $("less").onclick = () => zoom(1.25);
  $("reset").onclick = () => {
    stopReplay();
    if (false) displaySession(count - 1);
    reset();
  };
  $("replay").onclick = () => {
    if (timer) {
      stopReplay();
      return;
    }
    initializeView();
    if (end === count) end = Math.max(span, count - 64);
    if (end === count) {
      span = Math.max(12, Math.floor(count / 2));
      end = span;
    }
    hover = null;
    inspectedTime = null;
    $("replay").textContent = "暂停";
    $("replay").setAttribute("aria-pressed", true);
    timer = setInterval(() => {
      pan(Math.min(count, end + 1));
      if (false) displaySession(end - 1);
      if (end === count) stopReplay();
    }, 180);
    schedule();
  };
  $("ma").onclick = () => {
    $("ma").setAttribute("aria-pressed", ma = !ma);
    schedule();
  };
  $("line").onclick = () => {
    $("line").setAttribute("aria-pressed", line = !line);
    schedule();
  };
  function latest() {
    if (!count) return;
    stopReplay();
    hover = null;
    inspectedTime = null;
    if (false) displaySession(count - 1);
    pan(count);
  }
  __name(latest, "latest");
  $("latest").onclick = latest;
  function showRange(ms) {
    if (!count) return;
    initialViewPending = false;
    const cutoff = ms === Infinity ? 0 : Math.max(0, Math.ceil(timeIndex(barTime(count - 1) + (timestamps ? hostInterval || 1 : period * 6e4) - ms)));
    defaultWindow = false;
    span = Math.max(1, count - cutoff);
    latest();
  }
  __name(showRange, "showRange");
  $("range-six").onclick = () => showRange(6 * 36e5);
  $("range-day").onclick = () => showRange(864e5);
  $("range-all").onclick = () => showRange(Infinity);
  $("percent").onclick = () => {
    $("percent").setAttribute("aria-pressed", String(percentScale = !percentScale));
    schedule();
  };
  $("log").oninput = () => $("log-short").setAttribute("aria-pressed", String($("log").checked));
  $("log-short").onclick = () => $("log").click();
  function focusChart(on) {
    focused = on;
    renderFrame.studyPlan = void 0;
    const button2 = $("focus");
    button2.setAttribute("aria-pressed", String(on));
    button2.title = on ? "还原副图" : "放大主图";
    button2.setAttribute("aria-label", button2.title);
    plotScroll.scrollTop = 0;
    schedule();
  }
  __name(focusChart, "focusChart");
  $("focus").onclick = () => focusChart(!focused);
  const searchButton = $("quick-search");
  const keyHint = searchButton.querySelector("kbd");
  if (keyHint && /Mac|iPhone|iPad/.test(body.ownerDocument.defaultView.navigator?.platform)) keyHint.textContent = "⌘ K";
  let quickSearch;
  async function openSearch() {
    if (searchButton.hasAttribute("aria-busy") || quickSearch?.open) return;
    searchButton.setAttribute("aria-busy", "true");
    try {
      const { openQuickSearch } = await import("./direct-dev-quick-search-GPOTII6I.mjs");
      if (disposed) return;
      quickSearch = openQuickSearch({
        root,
        body,
        canvas,
        embedded,
        localLabel,
        announce,
        drawingTools,
        appearance,
        indicatorUI,
        indicatorArgs,
        getTrades() {
          const visibility = avatars?.visibility;
          return visibility && (visibility.mode !== "all" || visibility.hidden.length) ? displayedTrades.filter(visibility.allows) : displayedTrades;
        },
        selectTrade,
        formatPrice
      });
      quickSearch.addEventListener("close", (event) => {
        if (quickSearch === event.target) quickSearch = void 0;
      }, { once: true });
    } catch {
      if (!disposed) announce("快捷操作加载失败，请重试");
    } finally {
      searchButton.removeAttribute("aria-busy");
    }
  }
  __name(openSearch, "openSearch");
  searchButton.onclick = openSearch;
  function onWorkspaceKey(e) {
    if (e.defaultPrevented || e.isComposing || e.repeat || e.shiftKey || e.composedPath().some((el) => el.matches?.("input,textarea,select,[contenteditable],dialog"))) return;
    if (!e.altKey && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      openSearch();
    } else if (e.altKey && !e.ctrlKey && !e.metaKey && e.key === "Enter" && !$("focus").hidden) {
      e.preventDefault();
      focusChart(!focused);
    } else if (e.key === "Escape" && focused && $("trade-detail").hidden && $("tool").value === "平移") {
      e.preventDefault();
      focusChart(false);
    }
  }
  __name(onWorkspaceKey, "onWorkspaceKey");
  $("save").onclick = async () => {
    if (!count) return;
    const saveButton = $("save");
    saveButton.disabled = true;
    saveButton.setAttribute("aria-busy", "true");
    try {
      const exportChart = true ? (await import("./direct-dev-chart-export-446OLQYF.mjs")).downloadChart : downloadChart;
      if (disposed) return;
      draw();
      const style = getComputedStyle(body), inHost = timestamps !== null && timestamps !== void 0;
      const title = $("title").textContent + (inHost ? "" : " / USD · " + period + "m");
      exportChart(canvas, {
        title,
        markerRoot: $("trade-layer"),
        subTitle: $("range-date").textContent,
        caption: [legend.caption(), percentScale ? "右轴 %" : "", $("log").checked ? "Log" : ""].filter(Boolean).join(" · "),
        stamp: inHost ? "宿主行情 · UTC" : "本地模拟行情 · UTC",
        background: style.getPropertyValue("--panel"),
        ink: style.getPropertyValue("--ink"),
        accent: style.getPropertyValue("--accent")
      });
    } catch {
      announce("导出暂不可用，请重试");
    } finally {
      saveButton.disabled = false;
      saveButton.setAttribute("aria-busy", "false");
    }
  };
  studyControls();
  if (embedded) {
    let writeRows = function(rows, from) {
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i], index = from + i, offset = index * 5;
        timestamps[index] = row.time;
        bars[offset] = row.open;
        bars[offset + 1] = row.high;
        bars[offset + 2] = row.low;
        bars[offset + 3] = row.close;
        bars[offset + 4] = row.volume;
      }
    }, replaceCandles = function(message) {
      const { rows, times, values, label, resetView } = message;
      const size = message.count ?? times?.length;
      const packed = message.type === "lumen:snapshot";
      if (packed ? !(times instanceof Float64Array && values instanceof Float64Array && values.length === times.length * 5 && Number.isSafeInteger(size) && size >= 0 && size <= times.length) : !Array.isArray(rows)) return;
      awaitingSnapshot = false;
      stream = packed ? message.stream : null;
      sequence = 0;
      const oldCount = count, follow = initialViewPending || end === oldCount, previousEnd = timestamps[end - 1];
      volumeBasis = message.volumeBasis === "quote" ? "quote" : "base";
      if ($("title").textContent !== label || hostInterval !== message.intervalMs) tradeLayer?.clearSelection();
      hostInterval = message.intervalMs;
      if (packed) {
        timestamps = times;
        bars = values;
        count = size;
      } else {
        count = rows.length;
        timestamps = new Float64Array(count);
        bars = new Float64Array(count * 5);
        writeRows(rows, 0);
      }
      $("title").textContent = label;
      refreshData();
      if (resetView || !oldCount) {
        clearDrawingSelection();
        drawingBook.open(["symbol", drawingScope || label, label], true);
        if (count && (!oldCount || initialViewPending)) {
          initialViewPending = true;
          span = 0;
          end = count;
          priceZoom = 1;
          anchor = hover = inspectedTime = null;
          updateDrawingHint();
        } else reset();
      } else if (initialViewPending) end = count;
      else {
        const located = count ? Math.round(timeIndex(previousEnd)) : 0;
        span = Math.min(span, count);
        pan(follow ? count : located + 1);
      }
    }, updateCandles = function({ from, rows }) {
      if (!Array.isArray(rows) || !rows.length || !Number.isInteger(from) || from < Math.max(0, count - 1) || from > count) return;
      if (from < count && rows[0]?.time !== timestamps[from]) return;
      let lastTime = from ? timestamps[from - 1] : -Infinity;
      for (const row of rows) {
        if (!row || !Number.isSafeInteger(row.time) || row.time <= lastTime || ![row.open, row.high, row.low, row.close, row.volume].every(Number.isFinite)) return;
        lastTime = row.time;
      }
      const nextCount = from + rows.length, oldCount = count, follow = initialViewPending || end === oldCount;
      if (nextCount > timestamps.length) {
        const capacity = Math.max(nextCount, Math.ceil(timestamps.length * 1.5), 16);
        const times = new Float64Array(capacity), values = new Float64Array(capacity * 5);
        times.set(timestamps);
        values.set(bars);
        timestamps = times;
        bars = values;
      }
      if (!liveRenderer) {
        liveRenderer = createCandleRenderer();
        canvas.setAttribute("data-streaming", "");
      }
      writeRows(rows, from);
      count = nextCount;
      refreshData(from);
      if (!oldCount) reset();
      else if (follow) end = count;
      return true;
    }, applyMessage = function(message) {
      if (message?.sequence !== void 0) {
        if (!nextInStream(message)) return;
        sequence = message.sequence;
      }
      const awaitingFirstCandle = !count;
      switch (message?.type) {
        case "lumen:metrics":
          metricInput = message.metrics || {};
          alignMarketData();
          break;
        case "lumen:trades":
          receiveTrades(message.trades);
          break;
        case "lumen:data":
        case "lumen:snapshot":
          replaceCandles(message);
          break;
        case "lumen:tail":
          updateCandles(message);
          break;
        default:
          return;
      }
      if (false) {
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        draw();
      } else schedule();
    }, paintTail = function(message, ordered) {
      if (ordered && (!count || !nextInStream(message))) return false;
      if (!updateCandles(message)) return false;
      if (ordered) sequence = message.sequence;
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      draw();
      return true;
    };
    __name(writeRows, "writeRows");
    __name(replaceCandles, "replaceCandles");
    __name(updateCandles, "updateCandles");
    __name(applyMessage, "applyMessage");
    __name(paintTail, "paintTail");
    body.classList.add("embedded");
    $("status").textContent = "宿主行情";
    bars = new Float64Array();
    timestamps = new Float64Array();
    count = end = span = 0;
    if (!bootstrapModels) refreshData();
    schedule();
    let stream = null, sequence = 0;
    const nextInStream = /* @__PURE__ */ __name((message) => message.stream === stream && message.sequence === sequence + 1, "nextInStream");
    dataPort = {
      apply: applyMessage,
      tail: paintTail,
      inspect(time) {
        if (time === null) {
          hover = inspectedTime = null;
          schedule();
          return true;
        }
        if (!Number.isSafeInteger(time) || !count || time < barTime(0)) return false;
        const index = Math.min(count - 1, Math.floor(timeIndex(time)));
        if (index < 0 || time !== barTime(index) && (!hostInterval || time - barTime(index) >= hostInterval)) return false;
        initializeView();
        if (!span) return false;
        if (index < end - span || index >= end) pan(index + Math.ceil(span / 2));
        hover = null;
        inspectedTime = barTime(index);
        schedule();
        return true;
      },
      showEmpty() {
        awaitingSnapshot = false;
        schedule();
      }
    };
  } else if (false) load();
  const alerts = mountAlertControls({ root, body, deferList: !!bootstrapModels, scope: drawingScope || markerScope || "chart", registry: protectedRegistry, redraw: schedule, formatPrice, context: /* @__PURE__ */ __name(() => ({ input: indicatorInput, drawings: drawingBook.rows, indicators: indicatorCollection.list(), symbol: mobileSymbol || $("title").textContent, tick: Number(formatPrice(1.01).includes(".") ? 10 ** -formatPrice(1.01).split(".")[1].length : 1) }), "context"), currentPrice: /* @__PURE__ */ __name(() => count ? bars[(count - 1) * 5 + 3] : null, "currentPrice"), book: bootstrapModels?.alertBook });
  $("chart-settings").onclick = () => appearance.open().catch(() => announce("设置载入失败，请重试"));
  $("alert-axis-create").onclick = () => alerts.createAt(alertHoverPrice);
  $("alert-axis-create").onpointerdown = (event) => event.stopPropagation();
  $("alert-axis-create").onpointerleave = (event) => {
    if (event.relatedTarget !== canvas) {
      hover = null;
      schedule();
    }
  };
  const uiGeometry = createUIRectCache({ root, canvas, viewport: embedded ? plotScroll : null, selector: ".chart-legend,.pane-study-labels .legend-row,#history-note:not([hidden]),#drawing-selection:not([hidden]),#position-settings:not([hidden]),#alert-axis-create:not([hidden]),#alert-toast:not([hidden]),.plot-context-menu,.drawing-flyout,.drawing-text-editor,.chart-tools", footer: /* @__PURE__ */ __name(() => root.host?.closest("article")?.querySelector(".card-footer"), "footer"), onChange: schedule });
  function appearanceChanged() {
    renderFrame.styleCache?.invalidate();
    renderFrame.legendBounds?.invalidate();
    uiGeometry.invalidate(true);
    schedule();
  }
  __name(appearanceChanged, "appearanceChanged");
  const releaseAppearance = mountWorkspaceAppearance(appearanceChanged, { root, body, appearanceSize });
  root.addEventListener("keydown", onWorkspaceKey);
  const observer = new ResizeObserver(([entry]) => {
    const { width, height } = entry.contentRect;
    if (Math.round(width) !== drawnWidth || Math.round(height) !== drawnHeight || devicePixelRatio !== drawnDpr) schedule();
  });
  observer.observe(canvas);
  const releasePerf = perf?.attach(canvas, { redraw() {
    cancelAnimationFrame(frame);
    frame = 0;
    draw();
  }, pan(delta) {
    pan(end + delta);
  }, zoom(factor) {
    zoom(factor, 0.5);
  }, view() {
    return { count, span, end };
  } });
  if (flowOptions?.trades?.length) flowModel.addTrades(flowOptions.trades);
  const mobile = createMobileBridge({ root, body, canvas, formatPrice, book: drawingBook, scope: drawingScope || markerScope || location.pathname, path: location.pathname, collection: indicatorCollection, scripts, input: /* @__PURE__ */ __name(() => indicatorInput, "input"), onScope: /* @__PURE__ */ __name((value) => {
    mobileSymbol = value;
    schedule();
  }, "onScope"), getView: /* @__PURE__ */ __name(() => {
    prepareDrawingView?.();
    return drawingView;
  }, "getView"), getSelected: /* @__PURE__ */ __name(() => selectedDrawing, "getSelected"), select: selectDrawing, redraw: schedule, tools: drawingTools, fade: /* @__PURE__ */ __name((value) => {
    manualMarkerFade = value;
    syncMarkerFade();
  }, "fade"), register: protectedRegistry.register });
  if (body.matches && body.ownerDocument?.defaultView?.MutationObserver) {
    releaseLanguage = bindWorkspaceLanguage(body, (label) => {
      renderFrame.localLabel = label;
      readoutCache = /* @__PURE__ */ new WeakMap();
      legend.invalidate();
      schedule();
    });
  }
  return {
    mobile,
    get markersReady() {
      return markerLoad;
    },
    flushFirstDraw() {
      if (frame && !canvas.lumenView) {
        cancelAnimationFrame(frame);
        frame = 0;
        draw();
      }
    },
    data: dataPort,
    effects: fx,
    showReadoutMessage: writeCandleReadout.showMessage,
    setReplayTime(time) {
      replayUntil = time;
      schedule();
    },
    snapshot() {
      return { trades: legacyTrades, metrics: metricInput, rows: Array.from({ length: count }, (_, i) => ({ time: barTime(i), open: bars[i * 5], high: bars[i * 5 + 1], low: bars[i * 5 + 2], close: bars[i * 5 + 3], volume: bars[i * 5 + 4] })), intervalMs: hostInterval || period * 6e4, volumeBasis };
    },
    readState() {
      initializeView();
      return { lastPrice: count ? bars[(count - 1) * 5 + 3] : null, range: { from: count ? barTime(end - span) : null, to: count ? barTime(end - 1) : null, bars: span || 0, count: count || 0 }, indicators: indicatorCollection.list(), drawings: { version: 3, drawings: structuredClone(drawingBook.rows) }, alerts: alerts.list() };
    },
    scrollToTime(time) {
      if (count) {
        fx?.input("stop");
        initializeView();
        defaultWindow = false;
        pan(Math.round(timeIndex(time) + span / 2));
      }
    },
    timeRange(from, to) {
      if (count) {
        fx?.input("stop");
        initializeView();
        defaultWindow = false;
        span = clamp(Math.ceil(timeIndex(to)) - Math.floor(timeIndex(from)) + 1, Math.min(10, count), count);
        pan(Math.ceil(timeIndex(to)) + 1);
      }
    },
    walletFlow: { addTrades: flowModel.addTrades, replaceTrades: flowModel.replaceTrades, clear: flowModel.clear, list: flowModel.list, filtered: flowModel.filtered, setFilter: flowModel.setFilter, configure: flowModel.configure, setWatched: flowModel.setWatched, get count() {
      return flowModel.count;
    }, get filter() {
      return flowModel.filter;
    }, get options() {
      return flowModel.options;
    } },
    addOverlay: /* @__PURE__ */ __name((spec, owner) => overlayLayer.add(spec, owner), "addOverlay"),
    addToolbarButton({ label, onClick }, owner) {
      if (typeof label !== "string" || !label.trim() || typeof onClick !== "function") throw TypeError("Toolbar button requires label and onClick");
      const button2 = body.ownerDocument.createElement("button");
      button2.type = "button";
      button2.textContent = label;
      button2.dataset.plugin = owner;
      button2.addEventListener("click", (event) => {
        onClick(event);
        schedule();
      });
      $("plugin-toolbar").append(button2);
      return () => button2.remove();
    },
    applyOptions: appearance.apply,
    get appearanceReady() {
      return releaseAppearance.ready ? Promise.all([releaseAppearance.ready, appearance.ready]) : appearance.ready;
    },
    setTheme(theme) {
      if (!["dark", "light", "default"].includes(theme)) throw TypeError("Theme must be dark, light or default");
      const select = $("theme-scheme");
      select.value = theme;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    },
    setPriceScale(scale) {
      priceLabels.clear();
      if (scale == null) {
        customPriceFormatter = void 0;
        schedule();
        return;
      }
      if (!Number.isSafeInteger(scale) || scale < 1 || !Number.isInteger(Math.log10(scale))) throw TypeError("priceScale must be a positive power of ten");
      const precision = Math.log10(scale);
      customPriceFormatter = priceFormatter(precision);
      schedule();
    },
    screenshot(type = "image/png", quality) {
      draw();
      return canvas.toDataURL(type, quality);
    },
    drawings: { subscribe: /* @__PURE__ */ __name((fn) => drawingBook.subscribe(fn), "subscribe"), export: /* @__PURE__ */ __name(() => ({ version: 3, drawings: structuredClone(drawingBook.rows) }), "export"), import(value) {
      if (![2, 3].includes(value?.version) || !Array.isArray(value.drawings)) throw TypeError("Expected drawings schema version 2 or 3");
      drawingBook.replace(value.drawings);
      clearDrawingSelection();
      schedule();
    } },
    alertControls: { open: /* @__PURE__ */ __name(() => alerts.open(), "open"), createAdvanced: /* @__PURE__ */ __name((spec) => alerts.createAdvanced(spec), "createAdvanced"), configure: /* @__PURE__ */ __name((id, options) => alerts.configure(id, options), "configure"), export: /* @__PURE__ */ __name((options) => alerts.export(options), "export"), import: /* @__PURE__ */ __name((json, options) => alerts.import(json, options), "import"), setDefaults: /* @__PURE__ */ __name((options) => alerts.setDefaults(options), "setDefaults"), alarm: /* @__PURE__ */ __name((action, id, minutes) => alerts.alarm(action, id, minutes), "alarm"), list: /* @__PURE__ */ __name(() => alerts.list(), "list"), create: /* @__PURE__ */ __name((price, condition) => alerts.createAt(price, condition, { requestNotification: false }), "create"), remove: /* @__PURE__ */ __name((id) => alerts.remove(id), "remove"), rearm: /* @__PURE__ */ __name((id) => alerts.rearm(id), "rearm"), setCondition: /* @__PURE__ */ __name((id, value) => alerts.setCondition(id, value), "setCondition") },
    scripts,
    indicators: { ready: /* @__PURE__ */ __name(() => indicatorCollection.ready(), "ready"), add: indicatorCollection.add, remove: /* @__PURE__ */ __name((key) => indicatorCollection.remove(key), "remove"), list: /* @__PURE__ */ __name(() => indicatorCollection.list(), "list"), update: /* @__PURE__ */ __name((key, params) => indicatorCollection.update(key, params), "update") },
    setAlertBaseline(price) {
      const previous = alerts.current;
      alerts.baseline(price);
      if (previous !== alerts.current) schedule();
    },
    pushAlertTick(event) {
      return alerts.liveTick(event);
    },
    alerts() {
      return alerts.list();
    },
    registerProtectedRect(key, rect) {
      return protectedRegistry.register(key, rect);
    },
    protectedRects() {
      return [...latestProtected, ...protectedRegistry.rects()].map((rect) => ({ ...rect }));
    },
    setSourceName(value) {
      sourceName = String(value || "");
      writeCandleReadout.readoutIndex = -1;
      schedule();
    },
    setLoading(value) {
      externalLoading = !!value;
      body.classList.toggle("loading", externalLoading || !count);
      schedule();
    },
    setHistoryNote(text) {
      const note = $("history-note");
      note.textContent = text;
      note.hidden = !text;
      schedule();
    },
    fadeMarkers(value) {
      manualMarkerFade = !!value;
      syncMarkerFade();
      schedule();
    },
    setVisibleRange(key) {
      fx?.input("stop");
      if (key === "reset") {
        stopReplay();
        reset();
        return;
      }
      if (key === "all" || key && typeof key === "object") {
        const requested = key === "all" ? count : key.bars;
        if (!Number.isFinite(requested) || requested <= 0) throw TypeError("Visible range bars must be positive");
        if (key !== "all" && key.end !== void 0 && !Number.isFinite(key.end)) throw TypeError("Visible range end must be finite");
        defaultWindow = false;
        initialViewPending = false;
        hover = null;
        inspectedTime = null;
        span = clamp(Math.round(requested), Math.min(10, count), count);
        pan(key === "all" ? count : key.end ?? count);
        return;
      }
      if (!["30", "60"].includes(String(key)) || !timestamps) return;
      const target = rangeWindow(timestamps.subarray(0, count), Number(key), hostInterval || 6e4);
      if (!target) return;
      defaultWindow = false;
      initialViewPending = false;
      hover = null;
      inspectedTime = null;
      span = target.span;
      pan(target.end);
      activeRange = String(key);
    },
    setPaneVisible(key, visible) {
      renderFrame.studyPlan = void 0;
      hiddenStudies.delete(key);
      studyPicker.setPane(key, visible);
    },
    destroy() {
      releaseLanguage?.();
      renderFrame.styleCache?.destroy();
      renderFrame.legendBounds?.destroy();
      root.removeEventListener("keydown", onWorkspaceKey);
      quickSearch?.close();
      mobile.destroy();
      appearance.destroy();
      plotStack.removeEventListener("wheel", onPlotWheel);
      contextRequest++;
      contextMenu?.destroy();
      drawingUI?.destroy();
      uiGeometry.destroy();
      releasePerf?.();
      fx?.destroy();
      disposed = true;
      overlayLayer.destroy();
      scripts.destroy();
      studyPicker.destroy();
      indicatorUI.destroy();
      flowUI?.destroy?.();
      indicatorCollection.destroy();
      alerts.destroy();
      protectedRegistry.clear();
      body.ownerDocument.removeEventListener("keydown", onMarkerShortcut);
      body.ownerDocument.removeEventListener("keydown", onDrawingShortcut);
      observer.disconnect();
      releaseAppearance.destroy();
      clearInterval(timer);
      clearTimeout(axisTimer);
      cancelAnimationFrame(frame);
      frame = 0;
    }
  };
}
__name(mountWorkspace, "mountWorkspace");
var workspaceLayout = __WORKSPACE_LAYOUT__;
function initialContentSize(host, view) {
  if (!host.isConnected || !host.getClientRects().length) return { width: 0, height: 0 };
  const computed = view.getComputedStyle(host);
  function contentBox(value, clientSize, paddings, borders) {
    const explicit = value.endsWith("px");
    const padding = paddings.reduce((total, part) => total + (parseFloat(part) || 0), 0);
    if (!explicit) return clientSize() - padding;
    const size = parseFloat(value);
    if (computed.boxSizing !== "border-box") return size;
    const border = borders.reduce((total, part) => total + (parseFloat(part) || 0), 0);
    return size - padding - border;
  }
  __name(contentBox, "contentBox");
  return {
    width: contentBox(
      computed.width,
      () => host.clientWidth,
      [computed.paddingLeft, computed.paddingRight],
      [computed.borderLeftWidth, computed.borderRightWidth]
    ),
    height: contentBox(
      computed.height,
      () => host.clientHeight,
      [computed.paddingTop, computed.paddingBottom],
      [computed.borderTopWidth, computed.borderBottomWidth]
    )
  };
}
__name(initialContentSize, "initialContentSize");
function containerBreakpoints(host, initialSize) {
  const view = host.ownerDocument.defaultView;
  const desktop = new view.EventTarget(), mobile = new view.EventTarget();
  let lastWidth, lastHeight, lastFlags = "";
  function update(query, matches) {
    if (query.matches === matches) return;
    const initialized = query.matches !== void 0;
    query.matches = matches;
    if (initialized) query.dispatchEvent(new view.Event("change"));
  }
  __name(update, "update");
  function sizeChanged({ width, height }) {
    width = Number.isFinite(width) && width > 0 ? width : 0;
    height = Number.isFinite(height) && height > 0 ? height : 0;
    if (width === lastWidth && height === lastHeight) return;
    if (width !== lastWidth) host.style.setProperty("--lumen-width", width + "px");
    if (height !== lastHeight) host.style.setProperty("--lumen-height", height + "px");
    lastWidth = width;
    lastHeight = height;
    const flags = workspaceLayout.breakpoints.filter(({ axis, max }) => {
      const size = axis === "width" ? width : height;
      return size > 0 && size <= max;
    }).map(({ token }) => token);
    const key = flags.join(" ");
    if (key !== lastFlags) {
      if (key) host.dataset.layout = key;
      else delete host.dataset.layout;
      lastFlags = key;
    }
    update(desktop, width > 0 && !flags.includes(workspaceLayout.appearance.panel));
    update(mobile, flags.includes(workspaceLayout.appearance.tools));
  }
  __name(sizeChanged, "sizeChanged");
  sizeChanged(initialSize ?? initialContentSize(host, view));
  const observer = new view.ResizeObserver(([entry]) => sizeChanged(entry.contentRect));
  observer.observe(host);
  return { desktop, mobile, destroy: /* @__PURE__ */ __name(() => observer.disconnect(), "destroy") };
}
__name(containerBreakpoints, "containerBreakpoints");
function mountChart(container, { label = "OHLCV", height = 640, volumeBasis = "base", intervalMs, drawingScope = null, initialPanes, onCrosshairTime, markerScope = container.id || label, datafeed, interval, history, theme, walletFlow, agentBridge, onTimeframe, effects = true, animations = true, appearance, symbols = [], onSymbolChange, crypto, __bootstrap } = {}, bindWorkspaceLanguage) {
  if (typeof effects !== "boolean" || typeof animations !== "boolean") throw TypeError("effects/animations must be boolean");
  agentBridge = agentBridge === void 0 ? void 0 : structuredClone(agentBridge);
  if (onSymbolChange !== void 0 && typeof onSymbolChange !== "function") throw TypeError("onSymbolChange must be a function");
  if (onTimeframe !== void 0 && typeof onTimeframe !== "function") throw TypeError("onTimeframe must be a function");
  if (interval !== void 0) intervalMilliseconds(interval);
  if (theme !== void 0 && !["dark", "light", "default"].includes(theme)) throw TypeError("Theme must be dark, light or default");
  const doc = container.ownerDocument;
  const element = __bootstrap?.element || doc.createElement("div");
  element.dataset.lumenAnimations = animations ? "on" : "off";
  element.style.height = typeof height === "number" ? height + "px" : height;
  const root = element.shadowRoot || element.attachShadow({ mode: "open" });
  const shell = cloneWorkspaceShell(doc, __WORKSPACE_CSS__, __WORKSPACE_HTML__);
  if (shell) {
    if (__bootstrap?.cover) adoptPlotCanvas(shell, __bootstrap.cover);
    root.replaceChildren(shell);
  } else {
    const style = doc.createElement("style");
    style.textContent = __WORKSPACE_CSS__;
    root.replaceChildren(style);
    style.insertAdjacentHTML("afterend", __WORKSPACE_HTML__);
    if (__bootstrap?.cover) adoptPlotCanvas(root, __bootstrap.cover);
  }
  if (!__bootstrap) container.append(element);
  const appearanceSize = containerBreakpoints(element, __bootstrap?.initialSize);
  const body = root.querySelector(".lumen-workspace");
  let workspace, chart, agent, sessions, releaseAgent = /* @__PURE__ */ __name(() => {
  }, "releaseAgent");
  const { backtest, destroy: releaseBacktest } = deferredBacktest(() => import("./direct-dev-backtest-api-H4BVXGWP.mjs").then(({ createBacktestAPI }) => {
    if (!workspace) throw Error("Chart is destroyed");
    return createBacktestAPI({ chart, snapshot: /* @__PURE__ */ __name(() => {
      flush();
      return { ...workspace.snapshot(), intervalMs: intervalMs || intervalMilliseconds(interval || "1m") };
    }, "snapshot"), closed: /* @__PURE__ */ __name(() => !workspace, "closed") });
  }));
  const emit = /* @__PURE__ */ __name((type, detail) => {
    if (type === "trade" && sessions?.active) return false;
    if (type === "ready") workspace?.setSourceName(detail.info?.name || detail.info?.source || "");
    return element.dispatchEvent(new doc.defaultView.CustomEvent(type, { detail }));
  }, "emit");
  const { onPublicRange, onPublicCrosshair } = createViewEvents(emit);
  const pluginError = /* @__PURE__ */ __name((event) => emit("error", event.detail), "pluginError");
  element.addEventListener("lumen:error", pluginError);
  try {
    workspace = mountWorkspace({ root, body, bindWorkspaceLanguage, embedded: true, drawingScope, appearanceSize, initialPanes, onCrosshairTime, markerScope, walletFlow, effects, animations, bootstrapModels: __bootstrap?.models, onPublicRange, onPublicCrosshair });
    root.getElementById("title").textContent = label;
    if (!__bootstrap) workspace.data.showEmpty();
  } catch (error) {
    appearanceSize.destroy();
    element.remove();
    throw error;
  }
  let count = 0, lastTime = -Infinity, frame = 0, tailFrom = 0, pending2 = [];
  function flush() {
    frame = 0;
    if (pending2.length && workspace) {
      workspace.data.tail({ from: tailFrom, rows: pending2 }, false);
      pending2 = [];
    }
  }
  __name(flush, "flush");
  function discardTail() {
    cancelAnimationFrame(frame);
    frame = 0;
    pending2 = [];
  }
  __name(discardTail, "discardTail");
  function setData(rows, title2 = label, options = {}, historical = true) {
    if (!workspace) return;
    const packed = packCandles(rows);
    if (sessions?.ingest("setData", [rows, title2, options])) return;
    const basis = options.volumeBasis ?? volumeBasis, interval2 = options.intervalMs ?? intervalMs;
    const changed = label !== title2 || basis !== volumeBasis || interval2 !== intervalMs;
    if (label !== title2 && count > 0) workspace.walletFlow.clear();
    discardTail();
    count = packed.count;
    lastTime = count ? packed.times[count - 1] : -Infinity;
    label = title2;
    volumeBasis = basis;
    intervalMs = interval2;
    if (changed) {
      workspace.data.apply({ type: "lumen:trades", trades: [] });
      workspace.data.apply({ type: "lumen:metrics", metrics: {} });
    }
    workspace.effects?.reset();
    workspace.data.apply({
      type: "lumen:snapshot",
      ...packed,
      label,
      volumeBasis,
      intervalMs,
      resetView: changed || !options.preserveView
    });
    emit("bar", { bar: rows.length ? checkedCandle(rows[rows.length - 1]) : null, historical, count: rows.length });
  }
  __name(setData, "setData");
  const feedController = __bootstrap?.controller || createDatafeedController({ setData, update: /* @__PURE__ */ __name((bar) => chart.update(bar), "update"), resetWalletFlow: /* @__PURE__ */ __name(() => workspace?.walletFlow.clear(), "resetWalletFlow"), addWalletTrades: /* @__PURE__ */ __name((rows) => workspace?.walletFlow.addTrades(rows), "addWalletTrades"), setTrades: /* @__PURE__ */ __name((rows) => chart.setTrades(rows), "setTrades"), setLoading: /* @__PURE__ */ __name((value) => workspace?.setLoading(value), "setLoading"), setHistoryNote: /* @__PURE__ */ __name((text) => workspace?.setHistoryNote(text), "setHistoryNote"), setPriceScale: /* @__PURE__ */ __name((scale) => workspace?.setPriceScale(scale), "setPriceScale"), setAlertBaseline: /* @__PURE__ */ __name((price) => workspace?.setAlertBaseline(price), "setAlertBaseline") }, { emit });
  let ready = Promise.resolve(), bridgeReady = Promise.resolve(), bridgeOptions, feedHistory = history;
  const connect = /* @__PURE__ */ __name((feed, options = feedHistory) => {
    sessions?.sourceChanged();
    datafeed = feed;
    feedHistory = options;
    if (feed == null) {
      feedController.clear();
      workspace?.walletFlow.clear();
      workspace?.setPriceScale(null);
      setData([], label);
      ready = Promise.resolve(chart);
      return ready;
    }
    ready = feedController.load(feed, interval, options).then(() => chart);
    ready.catch(() => {
    });
    return ready;
  }, "connect");
  let watchlist, cryptoBridge;
  const cryptoAccess = /* @__PURE__ */ __name(() => cryptoBridge ??= createCryptoBridge({ chart, root, scope: drawingScope || markerScope || label, feed: /* @__PURE__ */ __name(() => resolveDatafeed(datafeed), "feed"), snapshot: /* @__PURE__ */ __name(() => {
    flush();
    return workspace.snapshot();
  }, "snapshot"), options: crypto || {} }), "cryptoAccess");
  const alertMethods = Object.assign(() => workspace?.alerts() || [], workspace.alertControls);
  const plugins = createPluginHost({ addOverlay: /* @__PURE__ */ __name((spec, id) => workspace.addOverlay(spec, id), "addOverlay"), addToolbarButton: /* @__PURE__ */ __name((spec, id) => workspace.addToolbarButton(spec, id), "addToolbarButton"), on(type, cb) {
    const listener = /* @__PURE__ */ __name((e) => cb(e.detail), "listener");
    element.addEventListener(type, listener);
    return () => element.removeEventListener(type, listener);
  }, onError: /* @__PURE__ */ __name((error, plugin) => emit("error", { source: "plugin", plugin, message: error.message }), "onError") });
  chart = {
    element,
    exec(command) {
      const quick = !agent && stateCommand(command, () => {
        flush();
        return { symbol: label, interval: { "60m": "1h", "240m": "4h", "1440m": "1d" }[chart.interval] || chart.interval, ...workspace.readState() };
      }, !workspace);
      if (quick) return Promise.resolve(quick);
      if (!workspace) return Promise.resolve({ ok: false, error: { code: "DESTROYED", message: "Chart is destroyed", path: "" } });
      agent ??= bridgeReady.then(() => import("./direct-dev-agent-commands-JHMQEFG7.mjs")).then(({ createAgentExecutor }) => createAgentExecutor({ chart, state() {
        flush();
        return { symbol: label, interval: { "60m": "1h", "240m": "4h", "1440m": "1d" }[chart.interval] || chart.interval, ...workspace.readState() };
      }, scrollToTime: /* @__PURE__ */ __name((time) => workspace.scrollToTime(time), "scrollToTime"), timeRange: /* @__PURE__ */ __name((from, to) => workspace.timeRange(from, to), "timeRange"), closed: /* @__PURE__ */ __name(() => !workspace, "closed"), readOnly: bridgeOptions?.readOnly, requestTimeframe: onTimeframe }));
      return agent.then((exec) => exec(command)).catch((error) => ({ ok: false, error: { code: "LOAD_FAILED", message: error.message, path: "" } }));
    },
    plugins,
    backtest,
    effects: workspace.effects,
    get paper() {
      return cryptoAccess().paper;
    },
    configureCrypto: /* @__PURE__ */ __name((options) => cryptoAccess().configure(options), "configureCrypto"),
    get watchlist() {
      return watchlist ??= createWatchlistBridge({ chart, root, scope: drawingScope || markerScope || label, known: /* @__PURE__ */ __name(() => [chart.info?.symbol, ...(typeof symbols === "function" ? symbols() : symbols).map((s) => typeof s === "string" ? s : s.symbol)].filter(Boolean), "known"), selectSymbol: /* @__PURE__ */ __name(async (symbol) => {
        if (onSymbolChange) {
          const catalog = typeof symbols === "function" ? symbols() : symbols;
          return onSymbolChange(catalog.find((r) => (typeof r === "string" ? r : r.symbol) === symbol) || { symbol }, chart);
        }
        const feed = resolveDatafeed(datafeed);
        if (feed?.forSymbol) return chart.setDatafeed(await feed.forSymbol(symbol));
        throw Error("Host has not mapped this symbol");
      }, "selectSymbol") });
    },
    get replay() {
      return sessions.replay;
    },
    searchSymbols: /* @__PURE__ */ __name((query) => sessions.search(query), "searchSymbols"),
    walletFlow: workspace.walletFlow,
    get ready() {
      return Promise.all([ready, workspace?.markersReady, workspace?.appearanceReady, workspace?.mobile.ready, bridgeReady]).then(() => chart);
    },
    get info() {
      return feedController.info;
    },
    get interval() {
      return feedController.interval || interval || (intervalMs || 6e4) / 6e4 + "m";
    },
    get gaps() {
      return feedController.gaps;
    },
    setDatafeed: connect,
    setInterval(value) {
      const ms = intervalMilliseconds(value);
      sessions?.sourceChanged();
      interval = value;
      if (feedController.info) {
        ready = feedController.setInterval(value, feedHistory).then(() => chart);
        ready.catch(() => {
        });
        return ready;
      }
      intervalMs = ms;
      setData([], label, { intervalMs: ms });
      workspace?.setLoading(true);
      emit("intervalrequest", { interval: value, intervalMs: ms });
      ready = Promise.resolve(chart);
      return ready;
    },
    applyOptions(options) {
      return workspace ? workspace.applyOptions(options).then(() => chart) : Promise.reject(Error("Chart is destroyed"));
    },
    setTheme: /* @__PURE__ */ __name((value) => workspace?.setTheme(value), "setTheme"),
    screenshot: /* @__PURE__ */ __name((type, quality) => {
      flush();
      return workspace?.screenshot(type, quality);
    }, "screenshot"),
    drawings: workspace.drawings,
    addEventListener: /* @__PURE__ */ __name((...args) => element.addEventListener(...args), "addEventListener"),
    removeEventListener: /* @__PURE__ */ __name((...args) => element.removeEventListener(...args), "removeEventListener"),
    indicators: workspace.indicators,
    scripts: workspace.scripts,
    registerProtectedRect(key, rect) {
      return workspace?.registerProtectedRect(key, rect);
    },
    protectedRects() {
      return workspace?.protectedRects() || [];
    },
    fadeMarkers(value) {
      workspace?.fadeMarkers(value);
    },
    setVisibleRange(key) {
      workspace?.setVisibleRange(key);
    },
    setPaneVisible(key, visible) {
      workspace?.setPaneVisible(key, visible);
    },
    setLoading(value) {
      workspace?.setLoading(value);
    },
    setHistoryNote(text) {
      workspace?.setHistoryNote(text);
    },
    setAlertBaseline(price) {
      if (!sessions?.ingest("baseline", [price])) workspace?.setAlertBaseline(price);
    },
    pushAlertTick(event) {
      if (sessions?.ingest("pushAlertTick", [event])) return [];
      return workspace?.pushAlertTick(event) || [];
    },
    alerts: alertMethods,
    setData,
    update(row) {
      if (!workspace) return;
      const bar = checkedCandle(row);
      if (sessions?.ingest("update", [bar])) return;
      if (!count) {
        setData([bar], label, {}, false);
        return;
      }
      if (bar.time < lastTime) throw RangeError("Use setData for history corrections");
      const index = bar.time === lastTime ? count - 1 : count;
      if (index === count) count++;
      if (!pending2.length) tailFrom = index;
      pending2[index - tailFrom] = bar;
      lastTime = bar.time;
      if (!frame) frame = requestAnimationFrame(flush);
      emit("bar", { bar: { ...bar }, historical: false, count });
    },
    inspectTime(time) {
      return workspace?.data.inspect(time) ?? false;
    },
    setTrades(trades) {
      if (workspace) {
        const values = checkedTrades(trades);
        if (sessions?.ingest("setTrades", [values])) return;
        workspace.data.apply({ type: "lumen:trades", trades: values });
        for (const trade of values) emit("trade", { trade, historical: true });
      }
    },
    setMetrics(metrics) {
      if (workspace) {
        const values = validateMetrics(metrics);
        if (sessions?.ingest("setMetrics", [values])) return;
        workspace.data.apply({ type: "lumen:metrics", metrics: values });
      }
    },
    destroy() {
      if (!workspace) return;
      cryptoBridge?.destroy();
      watchlist?.destroy();
      releaseAgent();
      releaseSession();
      sessions?.destroy();
      releaseBacktest();
      feedController.destroy();
      plugins.destroy();
      element.removeEventListener("lumen:error", pluginError);
      discardTail();
      workspace.destroy();
      workspace = null;
      appearanceSize.destroy();
      element.remove();
      root.replaceChildren();
    }
  };
  workspace.scripts.connect({ chart, feed: /* @__PURE__ */ __name(() => resolveDatafeed(datafeed), "feed") });
  workspace.mobile.connect({ chart, feed: /* @__PURE__ */ __name(() => resolveDatafeed(datafeed), "feed"), symbols, selectSymbol: onSymbolChange });
  sessions = createSessionBridge(() => import("./direct-dev-chart-sessions-J4YKTKXN.mjs").then(({ createChartSessions }) => {
    if (!workspace) throw Error("Chart is destroyed");
    flush();
    return createChartSessions({ chart, root, body, workspace, emit, feed: /* @__PURE__ */ __name(() => datafeed, "feed"), symbols, selectSymbol: onSymbolChange, snapshot: /* @__PURE__ */ __name(() => {
      flush();
      return { ...workspace.snapshot(), label, flow: workspace.walletFlow.list() };
    }, "snapshot"), raw: { setData, setTrades: chart.setTrades, setMetrics: chart.setMetrics } });
  }));
  const fail = /* @__PURE__ */ __name((e) => emit("error", { source: "session", message: e.message }), "fail");
  for (const id of ["bar-replay", "bar-replay-menu"]) {
    const b = root.getElementById(id);
    b.hidden = false;
    b.onclick = () => sessions.pick().catch(fail);
  }
  const title = root.getElementById("title");
  title.setAttribute("role", "button");
  title.setAttribute("aria-label", "搜索品种");
  title.tabIndex = 0;
  title.onclick = () => sessions.search().catch(fail);
  const searchKey = /* @__PURE__ */ __name((e) => {
    if (e.composedPath().some((n) => n.matches?.("input,textarea,select,dialog,[contenteditable=true]"))) return;
    if (e.target === title && e.key === "Enter") {
      e.preventDefault();
      sessions.search().catch(fail);
    } else if (e.composedPath().includes(root.getElementById("plot")) && !e.ctrlKey && !e.metaKey && !e.altKey && /^[a-z]$/i.test(e.key) && e.key.toLowerCase() !== "w") {
      e.preventDefault();
      e.stopImmediatePropagation();
      sessions.search(e.key).catch(fail);
    }
  }, "searchKey");
  root.addEventListener("keydown", searchKey, true);
  const releaseSession = /* @__PURE__ */ __name(() => root.removeEventListener("keydown", searchKey, true), "releaseSession");
  if (agentBridge !== void 0) {
    bridgeReady = import("./direct-dev-agent-bridge-CRNV5UXC.mjs").then(({ checkedAgentBridge, attachAgentBridge }) => {
      bridgeOptions = checkedAgentBridge(agentBridge);
      if (workspace) releaseAgent = attachAgentBridge({ window: doc.defaultView, options: bridgeOptions, id: bridgeOptions.id || container.id || label, exec: /* @__PURE__ */ __name((command) => chart.exec(command), "exec"), closed: /* @__PURE__ */ __name(() => !workspace, "closed") });
    });
    bridgeReady.catch(() => {
    });
  }
  if (theme) chart.setTheme(theme);
  if (__bootstrap) {
    const packed = __bootstrap.snapshot();
    count = packed.count;
    lastTime = count ? packed.times[count - 1] : -Infinity;
    label = packed.label;
    volumeBasis = packed.volumeBasis;
    intervalMs = packed.intervalMs;
    workspace.data.apply({ type: "lumen:snapshot", ...packed, resetView: true });
    if (!__bootstrap.models.alertBook || __bootstrap.hasQueuedTicks) workspace.setAlertBaseline(__bootstrap.alertBaseline);
    if (__bootstrap.trades?.length) workspace.data.apply({ type: "lumen:trades", trades: __bootstrap.trades });
    if (__bootstrap.metrics && Object.keys(__bootstrap.metrics).length) workspace.data.apply({ type: "lumen:metrics", metrics: __bootstrap.metrics });
    if (__bootstrap.range) workspace.setVisibleRange(__bootstrap.range);
    workspace.setSourceName(feedController.info?.name || feedController.info?.source || "");
    __bootstrap.bind({ flushFirstDraw: workspace.flushFirstDraw, setData, update: chart.update, resetWalletFlow: /* @__PURE__ */ __name(() => workspace?.walletFlow.clear(), "resetWalletFlow"), addWalletTrades: /* @__PURE__ */ __name((rows) => workspace?.walletFlow.addTrades(rows), "addWalletTrades"), setTrades: chart.setTrades, setLoading: chart.setLoading, setHistoryNote: chart.setHistoryNote, setPriceScale: /* @__PURE__ */ __name((scale) => workspace?.setPriceScale(scale), "setPriceScale"), setAlertBaseline: chart.setAlertBaseline, emit });
    ready = __bootstrap.historyReady().then(() => chart);
  } else if (datafeed != null) connect(datafeed);
  else ready = Promise.resolve(chart);
  if (appearance) {
    ready = Promise.all([ready, chart.applyOptions({ appearance })]).then(() => chart);
    ready.catch(() => {
    });
  }
  if (crypto) chart.ready.then(() => cryptoAccess().configure(crypto)).catch(() => {
  });
  else try {
    if (doc.defaultView.localStorage.getItem("lumen.paper.enabled:" + (drawingScope || markerScope || label))) chart.ready.then(() => cryptoAccess().configure({ paper: true })).catch(() => {
    });
  } catch {
  }
  return chart;
}
__name(mountChart, "mountChart");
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
