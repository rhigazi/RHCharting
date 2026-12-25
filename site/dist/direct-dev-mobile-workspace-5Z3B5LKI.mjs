/* Readable contributor build; production uses direct.mjs. */
import {
  iconSVG
} from "./direct-dev-chunk-6WTGYK7C.mjs";
import {
  __name
} from "./direct-dev-chunk-XDJNM3OZ.mjs";

// src/mobile-gestures.mjs
var LONG_PRESS_MS = 450;
function offsetPoint(point, bounds, offset = 64) {
  return { x: Math.max(bounds.left, Math.min(bounds.right, point.x)), y: Math.max(bounds.top, Math.min(bounds.bottom, point.y - offset)) };
}
__name(offsetPoint, "offsetPoint");
function longPressReady(start, point, elapsed) {
  return elapsed >= LONG_PRESS_MS && Math.hypot(point.x - start.x, point.y - start.y) <= 8;
}
__name(longPressReady, "longPressReady");
function swipeDirection(start, end, elapsed) {
  const dx = end.x - start.x, dy = end.y - start.y;
  return elapsed <= 900 && Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.5 ? dx < 0 ? 1 : -1 : 0;
}
__name(swipeDirection, "swipeDirection");
function sheetHeight(viewport, safe = 0, ratio = 0.55) {
  return Math.max(0, Math.min(viewport * 0.55, viewport * Math.max(0.25, Math.min(0.55, ratio))) - Math.max(0, safe));
}
__name(sheetHeight, "sheetHeight");
function createTouchState() {
  let start, mode = "idle";
  return { get mode() {
    return mode;
  }, start(point, drawing = false) {
    start = { ...point };
    mode = drawing ? "draw" : "pending";
  }, move(point, elapsed) {
    if (mode === "pending") mode = longPressReady(start, point, elapsed) ? "inspect" : Math.hypot(point.x - start.x, point.y - start.y) > 8 ? "pan" : "pending";
    return mode;
  }, hold(point, elapsed) {
    if (mode === "pending" && longPressReady(start, point, elapsed)) mode = "inspect";
    return mode;
  }, cancel() {
    mode = "idle";
    start = null;
  }, release() {
    const result = mode;
    mode = "idle";
    start = null;
    return result;
  } };
}
__name(createTouchState, "createTouchState");

// src/compact-checks.mjs
var compactChecksCSS = `
:where(.chart-first,.lumen-workspace,.lumen-layout,.lumen-mobile-sheet,.lumen-backtest-panel) input:is([type=checkbox],[type=radio]){appearance:none!important;-webkit-appearance:none!important;accent-color:var(--accent,#2962ff)!important;display:inline-grid!important;place-content:center!important;width:20px!important;height:20px!important;min-width:20px!important;min-height:20px!important;max-width:20px!important;max-height:20px!important;flex:0 0 20px!important;box-sizing:border-box!important;padding:0!important;margin:0!important;align-self:center!important;border:1px solid var(--muted,#6b7784)!important;border-radius:4px!important;background:var(--raised,#20262e)!important;box-shadow:none!important;vertical-align:middle;cursor:pointer}
:where(.chart-first,.lumen-workspace,.lumen-layout,.lumen-mobile-sheet,.lumen-backtest-panel) input:is([type=checkbox],[type=radio])::after{content:'';width:12px;height:12px;background:#fff;transform:scale(0);clip-path:polygon(10% 50%,35% 75%,90% 15%,100% 25%,36% 94%,0 60%)}
:where(.chart-first,.lumen-workspace,.lumen-layout,.lumen-mobile-sheet,.lumen-backtest-panel) input:is([type=checkbox],[type=radio]):checked{background:var(--accent,#2962ff)!important;border-color:var(--accent,#2962ff)!important}
:where(.chart-first,.lumen-workspace,.lumen-layout,.lumen-mobile-sheet,.lumen-backtest-panel) input:is([type=checkbox],[type=radio]):checked::after{transform:scale(1)}
:where(.chart-first,.lumen-workspace,.lumen-layout,.lumen-mobile-sheet,.lumen-backtest-panel) input[type=radio]{border-radius:50%!important}
:where(.chart-first,.lumen-workspace,.lumen-layout,.lumen-mobile-sheet,.lumen-backtest-panel) input[type=radio]::after{width:8px;height:8px;clip-path:none;border-radius:50%}
:where(.chart-first,.lumen-workspace,.lumen-layout,.lumen-mobile-sheet,.lumen-backtest-panel) input:is([type=checkbox],[type=radio]):focus-visible{outline:2px solid var(--accent)!important;outline-offset:2px}
`;

// src/mobile-sheet-style.mjs
var sheetRules = `
.lumen-mobile-sheet{scroll-padding-block:88px 32px!important;isolation:isolate}
.lumen-mobile-sheet .thumb-sheet-grip{display:flex!important;align-items:center!important;justify-content:center!important;position:sticky!important;top:0!important;z-index:30!important;flex:none!important;width:100%!important;height:44px!important;min-height:44px!important;max-height:44px!important;margin:0!important;padding:20px 0!important;border:0!important;border-radius:0!important;box-shadow:none!important;background:var(--panel,#101419)!important;color:var(--axis,#8b97a3)!important;cursor:ns-resize;touch-action:none;box-sizing:border-box!important;font-size:0!important}
.lumen-mobile-sheet .thumb-grabber{display:block;width:36px;height:4px;flex:none;border-radius:99px;background:currentColor;pointer-events:none}
.lumen-mobile-sheet .thumb-sheet-grip:focus-visible{outline:2px solid var(--accent)!important;outline-offset:-3px}
.lumen-mobile-sheet>header{position:sticky!important;top:44px!important;z-index:20!important;background:var(--panel)!important;box-sizing:border-box;min-height:44px;margin:0!important;gap:8px;flex:none}

.lumen-mobile-sheet label:has(>input[type=checkbox]),.lumen-mobile-sheet label:has(>input[type=radio]){display:flex!important;flex-direction:row!important;align-items:center!important;justify-content:flex-start;gap:10px!important;min-height:44px!important;box-sizing:border-box;line-height:1.4;padding:4px 0;cursor:pointer}
.lumen-mobile-sheet summary{min-height:44px;box-sizing:border-box;padding:10px 4px;line-height:24px;font-weight:500}
.lumen-mobile-sheet button:not(.thumb-sheet-grip),.lumen-mobile-sheet select{min-height:44px!important}
.lumen-mobile-sheet fieldset{min-width:0}.lumen-mobile-sheet textarea{scroll-margin-block:88px 16px}
`;
var mobileSheetCSS = compactChecksCSS + sheetRules;

// src/mobile-sheet-layout.mjs
function mobileSheetLayout({ viewport, available, top = 8, priceHeight = 0, reserve = 0, extra = 0, requested = 0 }) {
  const minimum = 280, base = Math.max(0, available + reserve), height = Math.max(0, Math.floor(Math.min(requested, viewport * 0.55, base - top - minimum - 4)));
  return { height, extra: Math.max(0, Math.ceil(extra + minimum - priceHeight + height - reserve - 1e-6)) };
}
__name(mobileSheetLayout, "mobileSheetLayout");

// src/mobile-sheets.mjs
function mountMobileSheets({ root, body, canvas }) {
  const doc = canvas.ownerDocument, win = doc.defaultView, heights = /* @__PURE__ */ new WeakMap(), closeHooks = /* @__PURE__ */ new WeakSet(), panels = /* @__PURE__ */ new Set();
  let active = null, closed = false, host, frame = 0, reserve = 0, extra = 0, retries = 0;
  const scroll = root.getElementById("plot-scroll"), parent = root.getElementById("mobile-sheet"), clearOwner = /* @__PURE__ */ __name(() => {
    delete parent.dataset.thumbPickerOwner;
  }, "clearOwner");
  parent.addEventListener("close", clearOwner);
  const css = doc.createElement("style");
  css.textContent = `[data-thumb=true]{padding-bottom:calc(52px + env(safe-area-inset-bottom,0px) + var(--thumb-reserve,0px))!important;box-sizing:border-box;position:relative;min-width:0!important}[data-thumb=true] .workspace{grid-template-columns:minmax(0,1fr)!important;min-height:0!important}[data-thumb=true] #mobile-sheet .chart-tools,[data-thumb=true].mobile-tools-open .chart-tools{display:flex!important}[data-thumb=true] #plot-scroll{min-height:0!important;overflow:auto!important}[data-thumb=true] #plot-stack{height:calc(100% + var(--extra-study-height,0px) + var(--thumb-chart-extra,0px))!important}[data-thumb=true] #plot{touch-action:none!important}[data-thumb=true] dialog[open]{position:fixed!important;inset:auto 0 calc(52px + env(safe-area-inset-bottom,0px))!important;margin:0!important;box-sizing:border-box!important;width:100%!important;max-width:100%!important;height:var(--thumb-height)!important;max-height:55dvh!important;border-radius:12px 12px 0 0!important;overflow:auto!important;overscroll-behavior:contain;padding-bottom:calc(24px + env(safe-area-inset-bottom,0px))!important;scroll-padding-bottom:32px!important}[data-thumb=true] dialog::backdrop{background:#0002}[data-thumb=true] dialog .menu-card,[data-thumb=true] dialog .appearance-card{max-height:none!important;overflow:visible!important}[data-thumb=true] .lumen-script-editor[open]{display:flex!important;flex-direction:column;overflow:hidden!important;padding:0 10px env(safe-area-inset-bottom,0px)!important}[data-thumb=true] .lumen-script-editor>header{flex:none;margin:0;min-height:44px}[data-thumb=true] .lumen-script-editor>.script-editor-tools{flex:none;margin:0;max-height:35%;overflow:auto}[data-thumb=true] .lumen-script-editor>.script-editor-tools:not([open]){position:absolute;right:70px;top:44px;font-size:10px;max-width:55%}[data-thumb=true] .lumen-script-editor>.script-editor-tools[open]{flex:1 1 0;max-height:none;min-height:0;overflow:auto}[data-thumb=true] .script-editor-tools[open]~.script-code,[data-thumb=true] .script-editor-tools[open]~.script-saved{display:none}[data-thumb=true] .script-editor-tools>summary{min-height:44px}[data-thumb=true] .script-editor-tools[open]~.script-code{min-height:48px!important}[data-thumb=true] .script-code{height:88px!important;min-height:48px;flex:1 1 88px}[data-thumb=true] .lumen-script-editor>.script-status{flex:none;margin:2px 0;font-size:10px}[data-thumb=true] .lumen-script-editor>.script-saved{flex:1 1 44px;min-height:44px;overflow:auto;overscroll-behavior:contain;scroll-padding-block:4px;margin:0;padding:0 0 8px!important}[data-thumb=true] .lumen-script-editor>section:not(.script-saved){max-height:48px;overflow:auto;flex:none}[data-thumb=true] .script-actions{gap:4px}[data-thumb=true] .script-saved{padding-bottom:24px}[data-thumb=true] #public-indicators .indicator-fixed{max-height:55%;overflow:auto;flex:none}[data-thumb=true] #public-indicators .indicator-categories,[data-thumb=true] #public-indicators .indicator-views{flex-wrap:nowrap;overflow-x:auto;white-space:nowrap}[data-thumb=true] #public-indicators .indicator-categories button{flex:none;white-space:nowrap}[data-thumb=true] dialog .indicator-scroll{min-height:0;overflow:auto;padding-bottom:24px}[data-thumb=true] dialog button,[data-thumb=true] dialog summary,[data-thumb=true] dialog select{min-height:44px!important}.thumb-sheet-grip{display:block;position:sticky;top:0;z-index:20;width:100%;min-height:44px!important;border:0;background:var(--panel);color:var(--axis);cursor:ns-resize;touch-action:none;flex:none}.thumb-sheet-grip:focus-visible{outline:2px solid var(--accent)}` + mobileSheetCSS;
  body.append(css);
  const globalCSS = doc.createElement("style");
  globalCSS.textContent = `.lumen-mobile-backtest-host>.lumen-backtest-chart{min-height:0!important;flex:1 1 0!important}.lumen-backtest-panel[data-thumb-panel=true]:not([hidden]){position:fixed!important;z-index:5000;inset:auto 0 calc(52px + env(safe-area-inset-bottom,0px));height:var(--thumb-height)!important;max-height:55dvh;overflow:auto;max-width:100vw;box-sizing:border-box;padding-bottom:calc(24px + env(safe-area-inset-bottom,0px))}.lumen-backtest-panel[data-thumb-panel=true] .thumb-sheet-grip{min-height:44px;touch-action:none}.lumen-backtest-panel[data-thumb-panel=true] table{display:table}.lumen-backtest-panel[data-thumb-panel=true] .bt-trade-scroll{max-width:100%;overflow:auto}` + mobileSheetCSS;
  doc.head.append(globalCSS);
  function dismiss(node) {
    if (node.tagName === "DIALOG") {
      node.dispatchEvent(new win.Event("cancel", { cancelable: true }));
      if (node.open) node.close();
    } else node.hidden = true;
    scan();
  }
  __name(dismiss, "dismiss");
  function equip(node) {
    node.classList.add("lumen-mobile-sheet");
    if (node.querySelector(":scope > .thumb-sheet-grip")) return;
    if (node.classList.contains("indicator-modal") && !closeHooks.has(node)) {
      closeHooks.add(node);
      node.addEventListener("close", () => {
        const menu = root.getElementById("mobile-sheet");
        if (menu.dataset.thumbPickerOwner === "true") {
          delete menu.dataset.thumbPickerOwner;
          if (menu.open) menu.close();
        }
      });
    }
    const grip = doc.createElement("button");
    grip.type = "button";
    grip.className = "thumb-sheet-grip";
    const pill = doc.createElement("span");
    pill.className = "thumb-grabber";
    pill.setAttribute("aria-hidden", "true");
    grip.append(pill);
    grip.setAttribute("aria-label", "调整或关闭面板");
    grip.title = "上下拖动调整；向下拖动关闭；方向键调整，Esc关闭";
    node.prepend(grip);
    let drag;
    const resize2 = /* @__PURE__ */ __name((h) => {
      heights.set(node, Math.max(88, Math.min(sheetHeight(win.innerHeight), h)));
      scan();
    }, "resize");
    grip.onpointerdown = (e) => {
      e.preventDefault();
      drag = { y: e.clientY, height: heights.get(node) || sheetHeight(win.innerHeight, 0, 0.45) };
      grip.setPointerCapture(e.pointerId);
    };
    grip.onpointermove = (e) => {
      if (drag) {
        e.preventDefault();
        resize2(drag.height + drag.y - e.clientY);
      }
    };
    grip.onpointerup = (e) => {
      if (drag && e.clientY - drag.y > 120) dismiss(node);
      drag = null;
    };
    grip.onpointercancel = () => drag = null;
    grip.onkeydown = (e) => {
      if (["ArrowUp", "ArrowDown", "Escape"].includes(e.key)) {
        e.preventDefault();
        e.stopPropagation();
        if (e.key === "Escape") dismiss(node);
        else resize2((heights.get(node) || sheetHeight(win.innerHeight, 0, 0.45)) + (e.key === "ArrowUp" ? 40 : -40));
      }
    };
  }
  __name(equip, "equip");
  function scan() {
    if (closed) return;
    const enabled = body.dataset.thumb === "true", nodes = [...root.querySelectorAll("dialog[open]"), ...host?.querySelectorAll(".lumen-backtest-panel:not([hidden])") || []];
    active = enabled ? nodes.at(-1) : null;
    host?.classList.toggle("lumen-mobile-backtest-host", enabled);
    const v = canvas.lumenView, available = scroll.clientHeight;
    if (!enabled) {
      for (const panel of panels) {
        delete panel.dataset.thumbPanel;
        panel.classList.remove("lumen-mobile-sheet");
      }
      for (const n of root.querySelectorAll(".lumen-mobile-sheet")) n.classList.remove("lumen-mobile-sheet");
      for (const grip of root.querySelectorAll(".thumb-sheet-grip")) grip.remove();
      for (const panel of panels) panel.querySelector(".thumb-sheet-grip")?.remove();
      reserve = extra = 0;
    } else if (available > 0 && v && (!Number.isFinite(v.height) || v.height === canvas.clientHeight)) {
      retries = 0;
      const requested = active ? heights.get(active) ?? sheetHeight(win.innerHeight, 0, 0.45) : 0, layout = mobileSheetLayout({ viewport: win.innerHeight, available, top: v.top, priceHeight: v.bottom - v.top, reserve, extra, requested });
      reserve = layout.height;
      extra = layout.extra;
    } else if (enabled && available > 0 && v && retries++ < 3) request();
    for (const node of nodes) {
      if (!enabled) {
        node.style.removeProperty("--thumb-height");
        continue;
      }
      equip(node);
      const height = active ? Math.min(reserve, heights.get(node) ?? sheetHeight(win.innerHeight, 0, 0.45)) : 0;
      if (node.style.getPropertyValue("--thumb-height") !== height + "px") node.style.setProperty("--thumb-height", height + "px");
      if (node.tagName !== "DIALOG") {
        node.dataset.thumbPanel = "true";
        panels.add(node);
      }
    }
    for (const [key, value] of [["--thumb-reserve", reserve], ["--thumb-chart-extra", extra]]) if (body.style.getPropertyValue(key) !== value + "px") body.style.setProperty(key, value + "px");
  }
  __name(scan, "scan");
  function request() {
    if (closed || frame || body.dataset.thumb !== "true") return;
    frame = win.requestAnimationFrame(() => {
      frame = 0;
      scan();
    });
  }
  __name(request, "request");
  const observer = new win.MutationObserver((records) => {
    if (records.some((r) => r.type === "childList" && [...r.addedNodes, ...r.removedNodes].some((n) => n.nodeType === 1 && n.tagName === "DIALOG" || n.classList?.contains("lumen-backtest-panel")) || r.type === "attributes" && ["open", "hidden"].includes(r.attributeName))) scan();
  });
  observer.observe(body, { subtree: true, childList: true, attributes: true, attributeFilter: ["open", "hidden"] });
  const resize = /* @__PURE__ */ __name(() => {
    retries = 0;
    scan();
  }, "resize"), onView = /* @__PURE__ */ __name(() => {
    retries = 0;
    request();
  }, "onView"), geometry = new win.ResizeObserver(onView);
  geometry.observe(canvas);
  geometry.observe(scroll);
  root.addEventListener("lumen:view", onView);
  win.addEventListener("resize", resize);
  return { scan, connect(chart) {
    host = chart.element.parentElement;
    host.classList.add("lumen-mobile-backtest-host");
    observer.observe(host, { subtree: true, childList: true, attributes: true, attributeFilter: ["open", "hidden"] });
  }, destroy() {
    closed = true;
    parent.removeEventListener("close", clearOwner);
    clearOwner();
    observer.disconnect();
    geometry.disconnect();
    root.removeEventListener("lumen:view", onView);
    win.cancelAnimationFrame(frame);
    win.removeEventListener("resize", resize);
    body.style.removeProperty("--thumb-reserve");
    body.style.removeProperty("--thumb-chart-extra");
    host?.classList.remove("lumen-mobile-backtest-host");
    for (const p of panels) {
      delete p.dataset.thumbPanel;
      p.classList.remove("lumen-mobile-sheet");
    }
    for (const n of root.querySelectorAll(".lumen-mobile-sheet")) n.classList.remove("lumen-mobile-sheet");
    css.remove();
    globalCSS.remove();
  } };
}
__name(mountMobileSheets, "mountMobileSheets");

// src/mobile-symbols.mjs
function createMobileSymbols({ chart, feed, symbols, selectSymbol, setScope, view, storage, scope, status = /* @__PURE__ */ __name(() => {
}, "status") }) {
  let busy = false;
  const key = "lumen.mobile-views.v1:" + scope;
  let saved = /* @__PURE__ */ Object.create(null);
  try {
    const data = JSON.parse(storage?.getItem(key) || "null");
    if (data?.version === 1 && data.views && typeof data.views === "object") {
      for (const [symbol, value] of Object.entries(data.views)) if (value && Number.isFinite(value.bars) && Number.isFinite(value.end) && typeof value.interval === "string") saved[symbol] = value;
    }
  } catch {
  }
  const save = /* @__PURE__ */ __name(() => {
    try {
      storage?.setItem(key, JSON.stringify({ version: 1, views: saved }));
    } catch {
    }
  }, "save");
  const current = /* @__PURE__ */ __name(() => chart.info?.symbol, "current");
  return { get busy() {
    return busy;
  }, async initialize() {
    await chart.ready;
    if (current()) {
      setScope(current(), true);
      await chart.scripts.ready();
    }
  }, async list() {
    const host = typeof symbols === "function" ? symbols() : symbols;
    if (host?.length) return host;
    const source = feed();
    return source?.searchSymbols ? source.searchSymbols("", {}) : current() ? [{ symbol: current(), name: current(), exchange: "Host", type: "configured" }] : [];
  }, async switchTo(row) {
    if (busy || !row || row.symbol === current()) return false;
    busy = true;
    const previous = current(), previousFeed = feed(), v = view();
    saved[previous] = { bars: v?.span, end: v?.end, interval: chart.interval };
    save();
    status("载入 " + row.symbol + "…", true);
    chart.setLoading(true);
    try {
      setScope(row.symbol);
      if (selectSymbol) await selectSymbol(row, chart);
      else if (row.datafeed) await chart.setDatafeed(row.datafeed);
      else {
        const source = feed();
        if (!source?.forSymbol) throw Error("当前数据源未提供此品种");
        await chart.setDatafeed(await source.forSymbol(row.symbol));
      }
      await chart.ready;
      const state = saved[row.symbol];
      if (state?.interval && state.interval !== chart.interval && chart.info?.intervals.includes(state.interval)) await chart.setInterval(state.interval);
      await chart.scripts.ready();
      if (Number.isFinite(state?.bars) && state.bars > 0) chart.setVisibleRange({ bars: state.bars, ...Number.isFinite(state.end) ? { end: state.end } : {} });
      status(row.symbol);
      return true;
    } catch (e) {
      setScope(previous);
      try {
        if (previousFeed) await chart.setDatafeed(previousFeed);
      } catch {
      }
      status("切换失败 · " + e.message, false, true);
      return false;
    } finally {
      chart.setLoading(false);
      busy = false;
    }
  }, async swipe(start, end, elapsed) {
    const direction = swipeDirection(start, end, elapsed);
    if (!direction || busy) return false;
    const rows = await this.list(), i = rows.findIndex((r) => r.symbol === current());
    if (rows.length < 2) return false;
    return this.switchTo(rows[(Math.max(0, i) + direction + rows.length) % rows.length]);
  } };
}
__name(createMobileSymbols, "createMobileSymbols");
function createMobileScope({ collection, scripts, storage, path, base, input, onScope }) {
  return (symbol, migrate = false) => {
    const tag = base + ":touch:" + symbol, scope = path + ":" + tag, old = collection.scope, next = "lumen.indicators.v1:" + scope;
    if (migrate) try {
      for (const [a, b] of [[old, next], ["lumen.scripts.v1:" + old, "lumen.scripts.v1:" + next]]) if (!storage?.getItem(b) && storage?.getItem(a)) storage.setItem(b, storage.getItem(a));
    } catch {
    }
    onScope(tag);
    collection.open(scope);
    scripts.restore();
    const data = input();
    if (data) collection.setData(data);
  };
}
__name(createMobileScope, "createMobileScope");

// src/mobile-workspace.mjs
function mountMobileWorkspace(args) {
  const { root, body, canvas, getView, formatPrice, book, getSelected, select, redraw, tools, fade, register } = args, doc = canvas.ownerDocument, win = doc.defaultView, $ = /* @__PURE__ */ __name((id) => root.getElementById(id), "$"), stack = canvas.parentElement, el = /* @__PURE__ */ __name((tag, text) => Object.assign(doc.createElement(tag), { textContent: text || "" }), "el");
  let host, navigator, closed = false, enabled = false, synthetic = 0, gesture, timer, raf, refreshFrame, lastTap, swipe, thumbChoice = false;
  const state = createTouchState(), blocked = /* @__PURE__ */ new Set(), queued = /* @__PURE__ */ new Map(), listeners = [];
  body.dataset.touchPlacement = "thumb";
  if (typeof formatPrice !== "function") throw TypeError("Mobile workspace requires chart formatPrice");
  const on = /* @__PURE__ */ __name((node, type, fn, options) => {
    node.addEventListener(type, fn, options);
    listeners.push(() => node.removeEventListener(type, fn, options));
  }, "on");
  const style = el("style");
  style.textContent = `.thumb-toolbar{position:absolute;inset:auto 0 0;height:calc(52px + env(safe-area-inset-bottom,0px));padding:0 4px env(safe-area-inset-bottom,0px);display:flex;align-items:start;justify-content:space-around;border-top:1px solid var(--line);background:var(--panel);z-index:90;box-sizing:border-box}.thumb-toolbar button{min-width:44px;min-height:48px;display:grid;place-items:center;gap:0;background:none;border:0;border-radius:4px;color:var(--axis);font:10px var(--sans);padding:3px}.thumb-toolbar svg{width:18px;height:18px;stroke-width:1.5}.thumb-toolbar button:disabled{opacity:.35}.thumb-toolbar button:focus-visible,.thumb-toolbar button[aria-pressed=true]{background:var(--raised);color:var(--ink);outline:2px solid var(--accent)}.thumb-status{position:absolute;inset:0 0 auto;background:var(--panel);color:var(--axis);font:11px var(--sans);z-index:90;padding:6px;pointer-events:none}.thumb-loupe{position:absolute;width:154px;height:132px;overflow:hidden;padding:5px;border:1px solid var(--accent);border-radius:8px;background:var(--raised);color:var(--ink);font:10px var(--sans);font-variant-numeric:tabular-nums;z-index:80;pointer-events:none;box-sizing:border-box}.thumb-loupe canvas{width:142px;height:72px;display:block}.thumb-loupe span{display:block;white-space:normal;font:10px/12px var(--sans)}.thumb-cancel{position:absolute;right:4px;bottom:4px;min-width:64px;min-height:44px;z-index:101;border:1px solid var(--line-strong,#ffffff57);background:var(--raised);color:var(--ink);border-radius:8px}.thumb-handle{position:absolute;width:44px;height:44px;border:0;padding:0;background:transparent;transform:translate(-50%,-50%);z-index:70;touch-action:none}.thumb-handle:after{content:'';position:absolute;inset:15px;border-radius:50%;background:var(--panel);border:2px solid var(--accent);transform:translate(var(--handle-dx,0px),var(--handle-dy,0px))}.thumb-handle:focus-visible{outline:2px solid var(--accent);border-radius:50%}.thumb-tool-list{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}.thumb-tool-list button{white-space:normal;min-width:0}.thumb-dialog{background:var(--panel);color:var(--ink);border:1px solid var(--line);padding:8px;font:12px var(--sans)}.thumb-dialog header{display:flex;justify-content:space-between;align-items:center}.thumb-dialog button{background:var(--raised);color:var(--ink);border:0;border-radius:4px;font:inherit;padding:6px}.thumb-loupe[hidden],.thumb-cancel[hidden],.thumb-toolbar[hidden],.thumb-status[hidden]{display:none!important}`;
  body.append(style);
  const toolbar = el("nav");
  toolbar.className = "thumb-toolbar";
  toolbar.setAttribute("aria-label", "拇指工具栏");
  const status = el("div");
  status.className = "thumb-status";
  status.setAttribute("role", "status");
  status.hidden = true;
  body.append(toolbar, status);
  const loupe = el("div");
  loupe.className = "thumb-loupe";
  loupe.setAttribute("role", "status");
  loupe.setAttribute("aria-label", "精确定位放大镜");
  loupe.hidden = true;
  const glass = el("canvas");
  glass.width = 284;
  glass.height = 144;
  const readout = el("span");
  loupe.append(glass, readout);
  stack.append(loupe);
  const cancel = el("button", "取消定位");
  cancel.type = "button";
  cancel.className = "thumb-cancel";
  cancel.hidden = true;
  body.append(cancel);
  let loupeRect;
  const releaseRect = register("touch-loupe", () => loupeRect);
  const sheets = mountMobileSheets({ root, body, canvas });
  const setScope = args.setScope || createMobileScope({ collection: args.collection, scripts: args.scripts, storage: win.localStorage, path: args.path, base: args.scope, input: args.input, onScope: args.onScope });
  function dialog(title) {
    const d = el("dialog");
    d.className = "thumb-dialog";
    d.setAttribute("aria-label", title);
    const header = el("header"), label = el("strong", title), close = el("button", "关闭");
    close.type = "button";
    close.onclick = () => d.close();
    header.append(label, close);
    d.append(header);
    d.addEventListener("close", () => {
      d.remove();
      sheets.scan();
    });
    d.onkeydown = (e) => {
      e.stopPropagation();
      if (e.key === "Tab") {
        const a = [...d.querySelectorAll("button,input,select")].filter((n) => !n.disabled), focus = root.activeElement;
        if (e.shiftKey && focus === a[0]) {
          e.preventDefault();
          a.at(-1)?.focus();
        } else if (!e.shiftKey && focus === a.at(-1)) {
          e.preventDefault();
          a[0]?.focus();
        }
      }
    };
    body.append(d);
    d.showModal();
    sheets.scan();
    return d;
  }
  __name(dialog, "dialog");
  function action(label, icon, fn) {
    const b = el("button");
    b.type = "button";
    b.setAttribute("aria-label", label);
    b.innerHTML = iconSVG(icon);
    b.append(el("span", label));
    b.onclick = () => Promise.resolve(fn()).catch((e) => {
      status.hidden = false;
      status.textContent = e.message;
    });
    toolbar.append(b);
    return b;
  }
  __name(action, "action");
  on($("mobile-tools"), "click", (event) => {
    if (!enabled) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    tools().then(() => {
      $("theme").open = true;
      const sheet = $("mobile-sheet");
      if (!sheet.open) sheet.showModal();
      body.classList.add("mobile-tools-open");
      $("mobile-tools").setAttribute("aria-expanded", "true");
      $("chart-tools").scrollIntoView?.({ block: "nearest" });
    }).catch((error) => {
      status.textContent = error.message;
      status.hidden = false;
    });
  }, { capture: true });
  const drawingButton = action("绘图", "trendline", async () => {
    await tools();
    const d = dialog("触摸绘图工具"), grid = el("div");
    grid.className = "thumb-tool-list";
    for (const option of $("tool").options) {
      if (option.disabled) continue;
      const b = el("button", option.value);
      b.type = "button";
      b.dataset.touchTool = option.value;
      b.setAttribute("aria-pressed", String($("tool").value === option.value));
      b.onclick = () => {
        thumbChoice = true;
        $("tool").value = option.value;
        $("tool").dispatchEvent(new win.Event("change"));
        d.close();
      };
      grid.append(b);
    }
    d.append(grid);
  });
  action("指标", "indicators", async () => {
    const menu = root.querySelector(".indicator-menu"), sheet = $("mobile-sheet");
    if (menu.closest("#mobile-sheet") && !sheet.open) {
      sheet.dataset.thumbPickerOwner = "true";
      sheet.showModal();
      await new Promise((resolve) => win.setTimeout(resolve, 0));
    }
    menu.open = true;
  });
  const undo = action("撤销", "undo", () => $("undo").click()), redo = action("重做", "redo", () => $("redo").click());
  action("品种", "search", async () => {
    if (!host) {
      const d2 = dialog("快速切换品种"), picker = $("market-pick");
      for (const option of picker.options) {
        const b = el("button", option.textContent);
        b.type = "button";
        b.dataset.touchSymbol = option.textContent;
        b.setAttribute("aria-pressed", String(option.selected));
        b.onclick = () => {
          d2.close();
          picker.value = option.value;
          picker.dispatchEvent(new win.Event("change"));
        };
        d2.append(b);
      }
      return;
    }
    if (!navigator) {
      await host?.chart.searchSymbols();
      return;
    }
    const d = dialog("快速切换品种"), list = el("div"), rows = await navigator.list();
    for (const row of rows) {
      const b = el("button", row.symbol);
      b.type = "button";
      b.dataset.touchSymbol = row.symbol;
      b.style.display = "block";
      b.onclick = async () => {
        d.close();
        await navigator.switchTo(row);
      };
      list.append(b);
    }
    if (rows.length < 2) list.append(el("p", "宿主未配置其他品种；可使用品种搜索。"));
    d.append(list);
  });
  action("周期", "replay", () => {
    const d = dialog("切换周期");
    if (!host) {
      for (const period of $("period").children) {
        const b = el("button", period.textContent);
        b.type = "button";
        b.setAttribute("aria-pressed", period.getAttribute("aria-pressed"));
        b.onclick = () => {
          d.close();
          period.click();
        };
        d.append(b);
      }
      return;
    }
    for (const interval of host?.chart.info?.intervals || ["1m"]) {
      const b = el("button", interval);
      b.type = "button";
      b.onclick = async () => {
        try {
          if (host) await host.chart.setInterval(interval);
          d.close();
        } catch (e) {
          b.title = e.message;
        }
      };
      d.append(b);
    }
  });
  action("更多", "settings", () => {
    const d = dialog("图表操作");
    for (const [name, fn] of [["脚本", () => host ? host.chart.scripts.open() : $("script-editor").click()], ["提醒", () => {
      $("theme").open = true;
      $("price-alerts").open = true;
    }], ["外观设置", () => $("chart-settings").click()], ["对象树", async () => {
      await tools();
      $("drawing-tree").click();
    }], ["回测与交易", () => host?.chart.backtest.show()]]) {
      const b = el("button", name);
      b.type = "button";
      b.style.display = "block";
      b.onclick = () => {
        d.close();
        Promise.resolve(fn()).catch((e) => {
          status.textContent = e.message;
          status.hidden = false;
        });
      };
      d.append(b);
    }
  });
  const historyObserver = new win.MutationObserver(() => {
    undo.disabled = $("undo").disabled;
    redo.disabled = $("redo").disabled;
  });
  for (const id of ["undo", "redo"]) historyObserver.observe($(id), { attributes: true, attributeFilter: ["disabled"] });
  undo.disabled = $("undo").disabled;
  redo.disabled = $("redo").disabled;
  function active() {
    return !closed && win.matchMedia("(pointer:coarse) and (max-width:768px)").matches;
  }
  __name(active, "active");
  function arrange() {
    enabled = active();
    body.dataset.thumb = String(enabled);
    toolbar.hidden = !enabled;
    if (!enabled) {
      abort();
      status.hidden = true;
    }
    sheets.scan();
    refreshHandles();
  }
  __name(arrange, "arrange");
  const media = win.matchMedia("(pointer:coarse) and (max-width:768px)");
  on(media, "change", arrange);
  on(win, "resize", () => {
    abort();
    arrange();
  });
  const handles = [], handleReleases = [];
  function refreshHandles() {
    for (const release of handleReleases) release();
    handleReleases.length = 0;
    for (const h of handles) h.remove();
    handles.length = 0;
    if (!enabled) return;
    const index = getSelected(), row = book.rows[index], diag = canvas.lumenView?.drawings.find((d) => d.index === index);
    if (!row || row[4]?.locked || !diag) return;
    for (const h of diag.handles) {
      const b = el("button");
      b.type = "button";
      b.className = "thumb-handle";
      b.setAttribute("aria-label", "拖动锚点 " + h.handle);
      b.dataset.touchHandle = String(h.handle);
      b.dataset.drawingIndex = String(index);
      const v = canvas.lumenView, cx = Math.max(22, Math.min(v.plotWidth - 22, h.x)), cy = Math.max(v.top + 22, Math.min(v.bottom - 22, h.y));
      b.style.left = cx + "px";
      b.style.top = cy + "px";
      b.style.setProperty("--handle-dx", h.x - cx + "px");
      b.style.setProperty("--handle-dy", h.y - cy + "px");
      stack.append(b);
      handles.push(b);
      handleReleases.push(register("touch-handle:" + index + ":" + h.handle, { left: cx - 22, right: cx + 22, top: cy - 22, bottom: cy + 22, kind: "touch-handle" }));
    }
  }
  __name(refreshHandles, "refreshHandles");
  function refresh() {
    if (closed || refreshFrame) return;
    refreshFrame = win.requestAnimationFrame(() => {
      refreshFrame = win.requestAnimationFrame(() => {
        refreshFrame = 0;
        refreshHandles();
      });
    });
  }
  __name(refresh, "refresh");
  function eventPoint(e) {
    const r = gesture?.rect || canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  __name(eventPoint, "eventPoint");
  function forward(type, point, id = 991, extra = {}) {
    synthetic++;
    try {
      const r = canvas.getBoundingClientRect();
      canvas.dispatchEvent(new win.PointerEvent(type, { bubbles: true, composed: true, cancelable: true, button: 0, buttons: type === "pointerup" || type === "pointercancel" ? 0 : 1, pointerId: id, pointerType: "mouse", clientX: r.left + point.x, clientY: r.top + point.y, ...extra }));
    } finally {
      synthetic--;
    }
  }
  __name(forward, "forward");
  function stop(e) {
    e.preventDefault();
    e.stopImmediatePropagation();
  }
  __name(stop, "stop");
  function hideLoupe() {
    loupe.hidden = cancel.hidden = true;
    loupeRect = null;
  }
  __name(hideLoupe, "hideLoupe");
  function locate(point) {
    const v = getView(), view = canvas.lumenView;
    if (!v || !view) return point;
    const target = offsetPoint(point, { left: view.plotLeft || 0, right: view.plotWidth - 2, top: v.top + 2, bottom: v.bottom - 2 }), snap = v.pointAt(target.x, target.y, true), screen = snap ? { x: v.x(snap[0]), y: v.y(snap[1]) } : target;
    const row = snap ? (v.barsInRange?.(snap[0] - (v.intervalMs || 6e4), snap[0] + (v.intervalMs || 6e4)) || []).sort((a, b) => Math.abs(a[0] - snap[0]) - Math.abs(b[0] - snap[0]))[0] : null;
    const context = glass.getContext("2d"), dpr = canvas.width / canvas.clientWidth;
    context.clearRect(0, 0, glass.width, glass.height);
    context.drawImage(canvas, (screen.x - 35) * dpr, (screen.y - 18) * dpr, 70 * dpr, 36 * dpr, 0, 0, 284, 144);
    context.strokeStyle = "#5b9cff";
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(142, 0);
    context.lineTo(142, 144);
    context.moveTo(0, 72);
    context.lineTo(284, 72);
    context.stroke();
    const text = (snap ? "吸附 " + formatPrice(snap[1]) : "定位") + (row ? " · O " + formatPrice(row[2]) + " H " + formatPrice(row[3]) + " L " + formatPrice(row[4]) + " C " + formatPrice(row[1]) : "");
    if (readout.textContent !== text) readout.textContent = text;
    const width = 154, height = 132, candidates = [{ left: Math.max(0, screen.x - width / 2), top: screen.y - height - 12 }, { left: 4, top: v.top + 70 }, { left: 4, top: v.bottom - height - 4 }], avoid = view.protectedRects || [];
    const box = candidates.find((a) => a.left + width < view.plotWidth && a.top >= v.top && a.top + height < v.bottom && !avoid.some((b) => b.kind !== "touch-loupe" && a.left < b.right && a.left + width > b.left && a.top < b.bottom && a.top + height > b.top));
    loupe.style.left = (box?.left ?? 4) + "px";
    loupe.style.top = (box?.top ?? v.top) + "px";
    loupeRect = box ? { ...box, right: box.left + width, bottom: box.top + height, kind: "touch-loupe" } : null;
    loupe.hidden = !box;
    cancel.hidden = false;
    cancel.title = text;
    cancel.textContent = box ? "取消定位" : "取消 · " + (snap ? formatPrice(snap[1]) : "定位");
    loupe.dataset.anchorX = String(screen.x);
    loupe.dataset.anchorY = String(screen.y);
    return screen;
  }
  __name(locate, "locate");
  function clearTimer() {
    win.clearTimeout(timer);
    timer = null;
  }
  __name(clearTimer, "clearTimer");
  function abort() {
    clearTimer();
    queued.clear();
    win.cancelAnimationFrame(raf);
    raf = 0;
    if (gesture?.native || gesture?.stroke) forward("pointercancel", gesture.start, gesture.id, { pointerType: "touch" });
    if (gesture?.owned) {
      synthetic++;
      try {
        canvas.dispatchEvent(new win.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      } finally {
        synthetic--;
      }
    }
    gesture = null;
    state.cancel();
    hideLoupe();
    fade(false);
    refresh();
  }
  __name(abort, "abort");
  cancel.onclick = () => abort();
  function flush() {
    raf = 0;
    const events = [...queued.values()];
    queued.clear();
    for (const e of events) forward("pointermove", e.point, e.id, { pointerType: "touch", ctrlKey: e.ctrlKey });
  }
  __name(flush, "flush");
  function down(e) {
    if (synthetic || !enabled || e.pointerType !== "touch") return;
    const isHandle = e.target.closest?.(".thumb-handle"), inPlot = e.composedPath().includes(canvas);
    if (!inPlot && !isHandle) return;
    if (gesture && gesture.id !== e.pointerId) {
      if (gesture.owned) {
        blocked.add(gesture.id);
        blocked.add(e.pointerId);
        abort();
        stop(e);
      }
      return;
    }
    const point = eventPoint(e), v = canvas.lumenView;
    if (!v || point.x >= v.plotWidth) return;
    const index = isHandle ? Number(isHandle.dataset.drawingIndex) : getSelected(), diag = v.drawings.find((d) => d.index === index), hit = isHandle ? diag?.handles.find((h) => h.handle === Number(isHandle.dataset.touchHandle)) : diag?.handles.find((h) => Math.hypot(h.x - point.x, h.y - point.y) <= 22), drawing = $("tool").value !== "平移";
    if (drawing && body.dataset.touchPlacement === "legacy") return;
    gesture = { id: e.pointerId, start: point, point, time: win.performance.now(), rect: canvas.getBoundingClientRect(), owned: drawing || !!hit, native: !drawing && !hit, edit: hit ? { index, handle: hit.handle, original: structuredClone(book.rows[index]), origin: { x: hit.x, y: hit.y } } : null };
    state.start(point, drawing || !!hit);
    if (gesture.owned) {
      stop(e);
      canvas.setPointerCapture(e.pointerId);
      fade(true);
      const target = locate(point);
      if (["画笔", "荧光笔"].includes($("tool").value)) {
        gesture.stroke = true;
        forward("pointerdown", target, e.pointerId, { ctrlKey: true });
      }
    } else {
      timer = win.setTimeout(() => {
        if (gesture && state.hold(gesture.point, win.performance.now() - gesture.time) === "inspect") {
          forward("pointercancel", gesture.start, gesture.id, { pointerType: "touch" });
          gesture.native = false;
          gesture.owned = true;
          locate(gesture.point);
        }
      }, LONG_PRESS_MS);
    }
  }
  __name(down, "down");
  function move(e) {
    if (synthetic || !enabled || e.pointerType !== "touch") return;
    if (blocked.has(e.pointerId)) {
      stop(e);
      return;
    }
    if (!gesture) return;
    const inPlot = e.composedPath().includes(canvas) || e.target.closest?.(".thumb-handle");
    if (!inPlot) return;
    const point = eventPoint(e);
    if (gesture.id === e.pointerId) {
      gesture.point = point;
      state.move(point, win.performance.now() - gesture.time);
      if (state.mode === "pan") clearTimer();
    }
    if (gesture.owned) {
      stop(e);
      const target = locate(point);
      if (!gesture.edit) forward("pointermove", target, gesture.stroke ? gesture.id : 991, { ctrlKey: true });
      return;
    }
    stop(e);
    queued.set(e.pointerId, { id: e.pointerId, point, ctrlKey: e.ctrlKey });
    if (!raf) raf = win.requestAnimationFrame(flush);
  }
  __name(move, "move");
  function up(e) {
    if (synthetic || !enabled || e.pointerType !== "touch") return;
    if (blocked.delete(e.pointerId)) {
      stop(e);
      return;
    }
    if (!gesture) return;
    if (gesture.id !== e.pointerId) {
      if (raf) {
        win.cancelAnimationFrame(raf);
        flush();
      }
      return;
    }
    clearTimer();
    if (raf) {
      win.cancelAnimationFrame(raf);
      flush();
    }
    const g = gesture, point = eventPoint(e);
    if (g.owned) {
      stop(e);
      if (e.type === "pointerup" && state.mode !== "inspect") {
        const target = locate(point);
        if (g.stroke) forward("pointerup", target, g.id, { ctrlKey: true });
        else if (g.edit && Math.hypot(point.x - g.start.x, point.y - g.start.y) > 3) {
          const next = getView().shift(g.edit.original, g.edit.handle, g.edit.origin, target, true);
          if (next) book.edit(g.edit.index, next);
          select(g.edit.index);
          redraw();
        } else if (!g.edit) {
          forward("pointerdown", target, g.id, { ctrlKey: true });
          forward("pointerup", target, g.id, { ctrlKey: true });
        }
      } else if (e.type !== "pointerup") abort();
      hideLoupe();
      fade(false);
    } else if (e.type === "pointerup" && state.mode === "pending") {
      const time = win.performance.now();
      if (lastTap && time - lastTap.time < 300 && Math.hypot(point.x - lastTap.x, point.y - lastTap.y) < 24) {
        host?.chart.setVisibleRange("reset");
        lastTap = null;
      } else lastTap = { ...point, time };
    }
    gesture = null;
    state.release();
    refresh();
  }
  __name(up, "up");
  on(root, "pointerdown", down, { capture: true, passive: false });
  on(root, "pointermove", move, { capture: true, passive: false });
  for (const type of ["pointerup", "pointercancel"]) on(root, type, up, { capture: true, passive: false });
  on(root, "pointerup", refresh);
  on($("tool"), "change", (event) => {
    body.dataset.touchPlacement = thumbChoice || event.detail?.thumb ? "thumb" : "legacy";
    thumbChoice = false;
    try {
      win.localStorage.setItem("lumen.touch-tool.v1:" + args.scope, $("tool").value);
      win.localStorage.setItem("lumen.touch-placement.v1:" + args.scope, body.dataset.touchPlacement);
    } catch {
    }
    drawingButton.setAttribute("aria-pressed", String($("tool").value !== "平移"));
    refresh();
  });
  const strip = $("title").parentElement;
  strip.style.touchAction = "pan-y";
  on(strip, "pointerdown", (e) => {
    if (enabled && e.pointerType === "touch") {
      swipe = { x: e.clientX, y: e.clientY, time: win.performance.now() };
      strip.setPointerCapture(e.pointerId);
    }
  });
  on(strip, "pointerup", (e) => {
    if (!swipe) return;
    const start = swipe;
    swipe = null;
    const end = { x: e.clientX, y: e.clientY }, elapsed = win.performance.now() - start.time;
    if (swipeDirection(start, end, elapsed)) {
      strip.dataset.suppressTap = String(win.performance.now());
      e.preventDefault();
      navigator?.swipe(start, end, elapsed).catch((error) => {
        status.textContent = error.message;
        status.hidden = false;
      });
    }
  });
  on(strip, "pointercancel", () => swipe = null);
  on(strip, "click", (e) => {
    if (enabled && win.performance.now() - Number(strip.dataset.suppressTap || -1e3) < 400) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, { capture: true });
  try {
    const value = win.localStorage.getItem("lumen.touch-tool.v1:" + args.scope);
    if (value) tools().then(() => {
      if ([...$("tool").options].some((o) => o.value === value)) {
        thumbChoice = win.localStorage.getItem("lumen.touch-placement.v1:" + args.scope) === "thumb";
        $("tool").value = value;
        $("tool").dispatchEvent(new win.Event("change"));
      }
    });
  } catch {
  }
  arrange();
  return { async connect(value) {
    host = value;
    sheets.connect(value.chart);
    navigator = createMobileSymbols({ ...value, setScope, view: /* @__PURE__ */ __name(() => canvas.lumenView, "view"), storage: win.localStorage, scope: args.scope, status: /* @__PURE__ */ __name((text, loading = false, error = false) => {
      status.textContent = text;
      status.hidden = !loading && !error;
      refresh();
    }, "status") });
    try {
      await navigator.initialize();
    } catch (e) {
      status.hidden = false;
      status.textContent = e.message;
    }
    on(value.chart.element, "range", refresh);
    on(value.chart.element, "bar", (event) => {
      if (event.detail?.historical && gesture) abort();
      else if (gesture?.owned) win.requestAnimationFrame(() => {
        if (gesture?.owned) locate(gesture.point);
      });
    });
  }, destroy() {
    closed = true;
    abort();
    for (const stop2 of listeners) stop2();
    historyObserver.disconnect();
    sheets.destroy();
    win.cancelAnimationFrame(refreshFrame);
    for (const release of handleReleases) release();
    for (const h of handles) h.remove();
    releaseRect();
    for (const n of [toolbar, status, loupe, cancel, style]) n.remove();
    delete body.dataset.thumb;
    delete body.dataset.touchPlacement;
  } };
}
__name(mountMobileWorkspace, "mountMobileWorkspace");
export {
  mountMobileWorkspace
};
