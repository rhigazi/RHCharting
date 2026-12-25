/* Readable contributor build; production uses direct.mjs. */
import {
  abortError,
  builtinStrategies,
  runBacktestAsync
} from "./direct-dev-chunk-5QOY6DD3.mjs";
import {
  designCSS
} from "./direct-dev-chunk-LORN3LEJ.mjs";
import "./direct-dev-chunk-ALBW6P3L.mjs";
import {
  loadBuiltinIndicators
} from "./direct-dev-chunk-3WPHGCQA.mjs";
import "./direct-dev-chunk-MQWSE4YL.mjs";
import {
  __name
} from "./direct-dev-chunk-XDJNM3OZ.mjs";

// src/backtest-sweep.mjs
function sweepGrid(grid) {
  if (!grid || typeof grid !== "object" || Array.isArray(grid)) throw TypeError("Sweep grid must be an object");
  const keys = Object.keys(grid);
  if (keys.length < 1 || keys.length > 2) throw RangeError("Sweep supports one or two parameter dimensions");
  let total = 1;
  for (const key of keys) {
    if (["__proto__", "constructor", "prototype"].includes(key) || !Array.isArray(grid[key]) || !grid[key].length || grid[key].some((v) => !["number", "string", "boolean"].includes(typeof v) || typeof v === "number" && !Number.isFinite(v))) throw TypeError("Invalid sweep grid " + key);
    total *= grid[key].length;
  }
  if (!Number.isSafeInteger(total)) throw RangeError("Sweep grid is too large");
  return { keys, total };
}
__name(sweepGrid, "sweepGrid");
async function runSweep(bars, options = {}) {
  const { keys, total } = sweepGrid(options.grid), cells = [];
  for (let index = 0; index < total; index++) {
    if (options.signal?.aborted) throw abortError();
    const params = { ...options.params, [keys[0]]: options.grid[keys[0]][Math.floor(index / (keys[1] ? options.grid[keys[1]].length : 1))] };
    if (keys[1]) params[keys[1]] = options.grid[keys[1]][index % options.grid[keys[1]].length];
    if ((options.strategy === void 0 || options.strategy === "EMA_CROSS") && (params.fast ?? 9) >= (params.slow ?? 21)) cells.push({ params, valid: false, reason: "EMA_CROSS 需要 fast < slow", stats: null });
    else {
      const result = await runBacktestAsync(bars, { ...options, params, onProgress: void 0 });
      cells.push({ params, stats: result.stats });
    }
    options.onProgress?.({ completed: index + 1, total });
    await new Promise((r) => setTimeout(r, 0));
  }
  return { keys, grid: options.grid, cells, total };
}
__name(runSweep, "runSweep");
function sweepWithWorker(bars, options = {}, environment = globalThis) {
  const supported = typeof options.strategy !== "function" && (!options.strategy || options.strategy === "EMA_CROSS") && environment.Worker && environment.Blob && environment.URL?.createObjectURL;
  if (!supported) return runSweep(bars, options).then((result) => ({ ...result, execution: "cooperative" }));
  return new Promise((resolve, reject) => {
    let worker, url, timer, settled = false, started = false;
    const signal = options.signal;
    const clean = /* @__PURE__ */ __name(() => {
      clearTimeout(timer);
      worker?.terminate();
      if (url) environment.URL.revokeObjectURL(url);
      signal?.removeEventListener?.("abort", cancel);
    }, "clean");
    const cancel = /* @__PURE__ */ __name(() => {
      if (settled) return;
      settled = true;
      clean();
      reject(abortError());
    }, "cancel");
    const fallback = /* @__PURE__ */ __name(() => {
      if (settled) return;
      clean();
      settled = true;
      if (signal?.aborted) {
        reject(abortError());
        return;
      }
      runSweep(bars, options).then((r) => resolve({ ...r, execution: "cooperative" }), reject);
    }, "fallback");
    try {
      if (signal?.aborted) {
        cancel();
        return;
      }
      const source = "import " + JSON.stringify((false ? new URL("./direct-backtest-worker.mjs", document.baseURI) : new URL("./direct-backtest-worker.mjs", import.meta.url)).href) + ";";
      url = environment.URL.createObjectURL(new environment.Blob([source], { type: "text/javascript" }));
      worker = new environment.Worker(url, { type: "module" });
      timer = setTimeout(fallback, 5e3);
      worker.onmessage = (event) => {
        if (settled) return;
        const m = event.data;
        if (m.type === "ready") {
          clearTimeout(timer);
          started = true;
          const { onProgress, signal: signal2, ...serial } = options;
          worker.postMessage({ bars, options: serial });
        } else if (m.type === "progress") options.onProgress?.(m.value);
        else if (m.type === "result") {
          settled = true;
          clean();
          resolve({ ...m.value, execution: "worker" });
        } else if (m.type === "error") {
          settled = true;
          clean();
          reject(Error(m.message));
        }
      };
      worker.onerror = (event) => {
        event.preventDefault?.();
        if (!started) fallback();
        else {
          settled = true;
          clean();
          reject(Error(event.message || "Sweep worker failed"));
        }
      };
      signal?.addEventListener?.("abort", cancel, { once: true });
    } catch {
      fallback();
    }
  });
}
__name(sweepWithWorker, "sweepWithWorker");

// src/backtest-trade-table.mjs
function tradesCSV(trades) {
  const fields = ["side", "entryTime", "entryPrice", "exitTime", "exitPrice", "quantity", "pnl", "fees", "reason"], escape = /* @__PURE__ */ __name((x) => '"' + String(x ?? "").replaceAll('"', '""') + '"', "escape");
  return fields.join(",") + "\r\n" + trades.map((t) => fields.map((k) => escape(t[k])).join(",")).join("\r\n");
}
__name(tradesCSV, "tradesCSV");
function mountTradeTable(doc, trades, onSelect) {
  const holder = doc.createElement("div");
  holder.className = "bt-trade-scroll";
  holder.style.cssText = "height:152px;overflow:auto;position:relative";
  const table = doc.createElement("table");
  holder.append(table);
  let order = trades.slice(), key = "entryTime", ascending = true;
  const columns = [["side", "方向"], ["entryTime", "入场 UTC"], ["entryPrice", "入场价"], ["exitTime", "出场 UTC"], ["exitPrice", "出场价"], ["quantity", "数量"], ["pnl", "净收益"], ["fees", "费用"]];
  function render() {
    const scroll = holder.scrollTop || 0;
    table.replaceChildren();
    const head = doc.createElement("thead"), tr = doc.createElement("tr");
    head.style.cssText = "position:sticky;top:0;background:var(--panel);z-index:1";
    for (const [field, label] of columns) {
      const th = doc.createElement("th"), b = doc.createElement("button");
      b.type = "button";
      b.textContent = label + (key === field ? ascending ? " ↑" : " ↓" : "");
      b.onclick = () => {
        ascending = key === field ? !ascending : true;
        key = field;
        order.sort((a, b2) => typeof a[field] === "number" ? (a[field] - b2[field]) * (ascending ? 1 : -1) : String(a[field]).localeCompare(String(b2[field])) * (ascending ? 1 : -1));
        render();
      };
      th.append(b);
      tr.append(th);
    }
    head.append(tr);
    table.append(head);
    const body = doc.createElement("tbody"), start = Math.max(0, Math.floor(scroll / 26) - 4), end = Math.min(order.length, start + 18), space = /* @__PURE__ */ __name((height) => {
      if (height <= 0) return;
      const r = doc.createElement("tr"), td = doc.createElement("td");
      r.setAttribute("aria-hidden", "true");
      r.dataset.tradeSpacer = "";
      td.colSpan = columns.length;
      td.style.cssText = "padding:0;border:0;height:" + height + "px";
      r.append(td);
      body.append(r);
    }, "space");
    space(start * 26);
    for (let i = start; i < end; i++) {
      const t = order[i], r = doc.createElement("tr");
      r.style.height = "26px";
      r.dataset.tradeIndex = String(i);
      r.dataset.tradeRow = "";
      for (const [field] of columns) {
        const td = doc.createElement("td"), v = t[field];
        td.textContent = field.endsWith("Time") ? new Date(v).toISOString().slice(5, 19) : typeof v === "number" ? v.toLocaleString("en-US", { maximumFractionDigits: 2 }) : v;
        r.append(td);
      }
      r.onclick = () => onSelect?.(t);
      body.append(r);
    }
    space((order.length - end) * 26);
    table.append(body);
    if (holder.scrollTop !== scroll) holder.scrollTop = scroll;
  }
  __name(render, "render");
  let previous = -1;
  holder.onscroll = () => {
    if (holder.scrollTop !== previous) {
      previous = holder.scrollTop;
      render();
    }
  };
  render();
  return holder;
}
__name(mountTradeTable, "mountTradeTable");

// src/backtest-heatmap.mjs
var neutral = "var(--raised,#1b232c)";
function heatmapCell(cell, format) {
  const invalid = cell.valid === false, empty = !invalid && cell.stats.tradeCount === 0;
  return { disabled: invalid, empty, text: invalid || empty ? "—" : format(cell.stats.netProfit), title: invalid ? "无效组合 · " + cell.reason : empty ? "无成交 / no trades" : "净收益 " + format(cell.stats.netProfit) };
}
__name(heatmapCell, "heatmapCell");
function heatmapScale(cells) {
  let min = Infinity, max = -Infinity;
  for (const cell of cells) if (cell.valid !== false) {
    min = Math.min(min, cell.stats.netProfit);
    max = Math.max(max, cell.stats.netProfit);
  }
  const empty = min === Infinity, equal = !empty && min === max, extent = empty ? 0 : Math.max(Math.abs(min), Math.abs(max));
  if (empty) min = max = 0;
  const note = empty ? "无有效组合" : equal ? "结果相同 · " + min + (max <= 0 ? " · 无盈利组合" : "") : max <= 0 ? "无盈利组合 / no profitable combination" : "";
  return { min, max, equal, empty, note, color(cell) {
    if (equal || cell.valid === false || cell.stats.tradeCount === 0 || !cell.stats.netProfit) return neutral;
    return `rgba(${cell.stats.netProfit > 0 ? "8,153,129" : "242,54,69"},${0.1 + 0.55 * Math.abs(cell.stats.netProfit) / extent})`;
  } };
}
__name(heatmapScale, "heatmapScale");

// src/backtest-markers.mjs
var overlaps = /* @__PURE__ */ __name((a, b) => a.left < b.right + 2 && a.right > b.left - 2 && a.top < b.bottom + 2 && a.bottom > b.top - 2, "overlaps");
function placeBacktestEvents(events, view, protectedRects) {
  const placed = [], avoid = protectedRects.filter((r) => r.kind !== "backtest-event");
  for (const event of events) {
    if (event.time < view.from || event.time >= view.to) continue;
    const p = view.project([event.time, event.price]);
    let box;
    for (const offset of [14, 28, 42]) for (const dx of [0, -view.step, view.step]) {
      if (box) continue;
      const y = p.y + (event.side === "buy" ? offset : -offset), x = p.x + dx, candidate = { left: x - 13, right: x + 13, top: y - 7, bottom: y + 7, kind: "backtest-event" };
      if (candidate.left >= 0 && candidate.right <= view.width && candidate.top >= view.top && candidate.bottom <= view.bottom && !avoid.some((r) => overlaps(candidate, r))) {
        box = candidate;
        avoid.push(box);
        placed.push({ event, box, x, y });
      }
    }
  }
  return placed;
}
__name(placeBacktestEvents, "placeBacktestEvents");

// src/backtest-panel.mjs
var number = /* @__PURE__ */ __name((value) => value == null ? "—" : Number(value).toLocaleString("en-US", { maximumFractionDigits: 2 }), "number");
function mountBacktestPanel({ chart, run, sweep, cancel }) {
  const doc = chart.element.ownerDocument, host = chart.element.parentElement, root = doc.createElement("section"), style = doc.createElement("style");
  root.className = "lumen-backtest-panel";
  root.id = "backtest-" + Math.random().toString(36).slice(2);
  root.setAttribute("aria-label", "模拟回测结果");
  style.textContent = designCSS().replace(":root", ".lumen-backtest-panel") + `.lumen-backtest-host:has(>.lumen-backtest-chart[data-lumen-animations=on])>.lumen-backtest-panel{opacity:1;transform:translateY(0);transition:opacity 180ms ease,transform 180ms ease,display 180ms allow-discrete}.lumen-backtest-host>.lumen-backtest-panel[hidden]{opacity:0;transform:translateY(3px)}@starting-style{.lumen-backtest-panel:not([hidden]){opacity:0;transform:translateY(3px)}}@media(prefers-reduced-motion:reduce){.lumen-backtest-panel{transition:none!important}}.lumen-backtest-host{display:flex!important;flex-direction:column;min-height:0;overflow:auto}.lumen-backtest-host>.lumen-backtest-chart{height:auto!important;min-height:420px;flex:1 0 420px}.lumen-backtest-panel{box-sizing:border-box;flex:none;height:232px;padding:10px 12px;overflow:auto;background:var(--panel);color:var(--ink);border-top:1px solid var(--line);font:var(--type-legend)/1.5 var(--sans);font-variant-numeric:tabular-nums}.lumen-backtest-panel nav{display:flex;align-items:center;gap:5px;position:sticky;top:-10px;background:var(--panel);padding:4px 0;z-index:1}.lumen-backtest-panel button{font:inherit;color:var(--muted);background:transparent;border:0;padding:5px 9px;border-radius:4px;min-height:30px;cursor:pointer}.lumen-backtest-panel button[aria-selected=true],.lumen-backtest-panel button:hover{background:var(--raised);color:var(--ink)}.lumen-backtest-panel button:focus-visible{outline:2px solid var(--accent)}.lumen-backtest-panel small{color:var(--muted);font-size:var(--type-axis)}.lumen-backtest-panel .bt-stats{display:grid;grid-template-columns:repeat(4,minmax(100px,1fr));gap:8px;margin:8px 0}.bt-stats strong{display:block;font-size:15px}.lumen-backtest-panel table{border-collapse:collapse;white-space:nowrap;width:100%;font:var(--type-axis) var(--sans);font-variant-numeric:tabular-nums}.lumen-backtest-panel td,.lumen-backtest-panel th{padding:4px 8px;text-align:right;border-bottom:1px solid var(--line)}.lumen-backtest-panel input,.lumen-backtest-panel textarea{background:var(--raised);color:var(--ink);border:1px solid var(--line-strong,#ffffff57);border-radius:4px;padding:5px;font:var(--type-axis) ui-monospace,monospace;max-width:100%;box-sizing:border-box}.lumen-backtest-panel textarea{width:360px;height:44px;vertical-align:middle}.bt-heatmap{display:grid;gap:4px;width:max-content;max-width:none;margin-top:6px}.lumen-backtest-panel[data-tab="2"]{height:320px}.bt-heatmap button:disabled{cursor:default;color:var(--muted)}.bt-color-scale{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:11px;padding-top:6px}.bt-heatmap button{min-width:132px;white-space:pre-line;line-height:1.3;border:1px solid var(--line-strong,#ffffff57);color:var(--ink)}.lumen-backtest-panel [hidden]{display:none!important}@media(max-width:600px){.lumen-backtest-host>.lumen-backtest-chart{min-height:600px;flex-basis:600px}.lumen-backtest-panel{height:144px;padding:6px 8px}.lumen-backtest-panel .bt-stats{grid-template-columns:repeat(4,minmax(90px,1fr));width:max-content}.lumen-backtest-panel nav{top:-6px}.lumen-backtest-panel textarea{width:230px}.lumen-backtest-panel[data-tab="2"]{height:260px}}`;
  const make = /* @__PURE__ */ __name((tag, text = "") => Object.assign(doc.createElement(tag), { textContent: text }), "make"), nav = make("nav"), status = make("output"), views = ["概览", "交易", "参数扫描"].map((label, index) => {
    const n = make("div");
    n.id = root.id + "-panel-" + index;
    n.setAttribute("role", "tabpanel");
    n.tabIndex = 0;
    n.dataset.backtestView = label;
    root.append(n);
    return n;
  }), buttons = [];
  let lastOptions = {}, lastResult, releaseOverlay, indicatorKey, indicatorId = "BACKTEST_EQUITY_" + Math.random().toString(36).slice(2), disposePlugin, registry, alive = true, candleRows = [], revision = 0;
  function select(index) {
    root.dataset.tab = String(index);
    views.forEach((n, i) => {
      n.hidden = i !== index;
      buttons[i].setAttribute("aria-selected", String(i === index));
      buttons[i].tabIndex = i === index ? 0 : -1;
    });
  }
  __name(select, "select");
  nav.setAttribute("role", "tablist");
  for (let i = 0; i < views.length; i++) {
    const b = make("button", ["概览", "交易", "参数扫描"][i]);
    b.type = "button";
    b.setAttribute("role", "tab");
    b.id = root.id + "-tab-" + i;
    b.setAttribute("aria-controls", views[i].id);
    views[i].setAttribute("aria-labelledby", b.id);
    b.onclick = () => select(i);
    b.dataset.backtestTab = String(i);
    nav.append(b);
    buttons.push(b);
  }
  nav.onkeydown = (event) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key) || !buttons.includes(doc.activeElement)) return;
    event.preventDefault();
    const old = buttons.indexOf(doc.activeElement), next = event.key === "Home" ? 0 : event.key === "End" ? 2 : (old + (event.key === "ArrowLeft" ? 2 : 1)) % 3;
    select(next);
    buttons[next].focus();
  };
  const stop = make("button", "取消"), hide = make("button", "收起");
  stop.type = hide.type = "button";
  stop.dataset.backtestCancel = "";
  stop.hidden = true;
  stop.onclick = cancel;
  hide.onclick = () => {
    root.hidden = true;
  };
  nav.append(stop, hide);
  status.setAttribute("aria-live", "polite");
  status.dataset.backtestStatus = "";
  const paramReadout = make("small");
  paramReadout.dataset.backtestParams = "";
  const fillNote = make("small", "模拟回测 · 信号当根收盘成交；末根强制平仓 · ");
  root.prepend(style, nav, fillNote, status, paramReadout);
  host.classList.add("lumen-backtest-host");
  chart.element.classList.add("lumen-backtest-chart");
  host.append(root);
  const csv = make("button", "导出交易 CSV");
  csv.type = "button";
  csv.onclick = () => {
    if (!lastResult) return;
    const win = doc.defaultView, url = win.URL.createObjectURL(new win.Blob([tradesCSV(lastResult.trades)], { type: "text/csv;charset=utf-8" })), a = make("a");
    a.href = url;
    a.download = "lumen-trades.csv";
    a.click();
    win.setTimeout(() => win.URL.revokeObjectURL(url), 1e3);
  };
  nav.append(csv);
  const summary = make("div");
  summary.className = "bt-stats";
  views[0].append(summary);
  const gridInput = make("textarea");
  gridInput.setAttribute("aria-label", "扫描参数 JSON");
  gridInput.value = JSON.stringify({ fast: [3, 5, 8], slow: [13, 21, 34] });
  const start = make("button", "运行参数扫描");
  start.type = "button";
  start.dataset.backtestSweep = "";
  const colorScale = make("div");
  colorScale.className = "bt-color-scale";
  colorScale.dataset.sweepScale = "";
  const heatmap = make("div");
  heatmap.className = "bt-heatmap";
  heatmap.dataset.backtestHeatmap = "";
  views[2].append(gridInput, start, colorScale, heatmap);
  start.onclick = () => {
    let grid;
    try {
      grid = JSON.parse(gridInput.value);
    } catch (e) {
      setError(e.message);
      return;
    }
    sweep({ ...lastOptions, grid }).catch((e) => {
      setError(e.message);
    });
  };
  const setError = /* @__PURE__ */ __name((text) => {
    status.translate = false;
    status.textContent = text;
  }, "setError");
  const onBar = /* @__PURE__ */ __name((event) => {
    const bar = event.detail?.bar;
    if (!bar || event.detail.historical || !candleRows.length) return;
    if (bar.time === candleRows.at(-1).time) candleRows[candleRows.length - 1] = { ...bar };
    else if (bar.time > candleRows.at(-1).time) candleRows.push({ ...bar });
  }, "onBar");
  chart.element.addEventListener("bar", onBar);
  let releaseLanguage;
  if (doc.defaultView?.MutationObserver && root.matches) import("./direct-dev-ui-i18n-3AJYLEC6.mjs").then(({ bindLanguage }) => {
    if (alive) releaseLanguage = bindLanguage(root);
  });
  select(0);
  function show() {
    root.hidden = false;
  }
  __name(show, "show");
  function clear() {
    revision++;
    disposePlugin?.();
    disposePlugin = void 0;
    root.hidden = true;
    releaseOverlay?.();
    releaseOverlay = void 0;
    if (indicatorKey) {
      chart.indicators.remove(indicatorKey);
      indicatorKey = void 0;
    }
    if (registry) {
      registry.unregisterIndicator(indicatorId);
      registry = void 0;
    }
    lastResult = void 0;
    candleRows = [];
  }
  __name(clear, "clear");
  return {
    show,
    progress(value) {
      show();
      stop.hidden = false;
      status.translate = true;
      status.textContent = typeof value === "number" ? "运行中 " + Math.round(value * 100) + "%" : `扫描 ${value.completed}/${value.total}`;
    },
    error(error) {
      show();
      stop.hidden = true;
      if (error.name === "AbortError") {
        status.translate = true;
        status.textContent = "已取消";
      } else setError(error.message);
    },
    async result(result, options, rows) {
      const own = ++revision;
      candleRows = rows.slice();
      show();
      lastOptions = { ...options };
      delete lastOptions.signal;
      delete lastOptions.onProgress;
      delete lastOptions.grid;
      lastResult = result;
      buttons[2].disabled = !!result.commission;
      buttons[2].title = result.commission ? "脚本策略本轮不支持参数扫描" : "";
      fillNote.textContent = result.assumptions.liquidateAtEnd ? "模拟回测 · 信号当根收盘成交；末根强制平仓 · " : "脚本策略 · 下一根开盘撮合；同根止损优先；未强平 · ";
      stop.hidden = true;
      status.translate = true;
      status.textContent = result.trades.length + " 笔模拟交易";
      paramReadout.textContent = " · " + Object.entries(result.params).map(([k, v]) => k + "=" + v).join(" / ") + (result.commission?.type === "cash_per_order" ? " · 每单费用 " + number(result.commission.value) : " · 每侧费率 " + number(result.fees * 1e4) + " bps") + " · 滑点 " + number(result.slippage) + " bps";
      summary.replaceChildren();
      for (const [label, value] of [["净收益", number(result.stats.netProfit)], ["净收益 %", number(result.stats.netPercent) + "%"], ["胜率", number(result.stats.winRate) + "%"], ["最大回撤", number(result.stats.maxDrawdown) + "%"], ["Sharpe", number(result.stats.sharpe)], ["利润因子", result.stats.profitFactorInfinite ? "∞（无亏损）" : number(result.stats.profitFactor)], ["交易数", result.stats.tradeCount], ["手续费", number(result.stats.commissionPaid ?? result.trades.reduce((s, t) => s + t.fees, 0))], ...result.stats.averageTrade !== void 0 ? [["平均交易", number(result.stats.averageTrade)], ["最大盈利", number(result.stats.largestWin)], ["最大亏损", number(result.stats.largestLoss)]] : []]) {
        const cell = make("div"), title = make("small", label), v = make("strong", String(value));
        if (label === "Sharpe") {
          v.title = result.stats.sharpeReason || "UTC daily returns · " + result.stats.sharpePeriods + " complete periods · risk-free 0";
        }
        cell.append(title, v);
        summary.append(cell);
      }
      views[1].replaceChildren(mountTradeTable(doc, result.trades, (t) => chart.inspectTime?.(t.entryTime)));
      releaseOverlay?.();
      disposePlugin?.();
      disposePlugin = chart.plugins.use({ id: "lumen-backtest-result", setup(api) {
        releaseOverlay = api.addOverlay({ draw(ctx, view) {
          const protect = chart.protectedRects(), last = candleRows.at(-1);
          protect.push({ left: 0, right: view.width, top: view.top, bottom: view.top + 28, kind: "backtest-legend-guard" });
          if (last) {
            const y = view.project([last.time, last.close]).y;
            protect.push({ left: 0, right: view.width, top: y - 6, bottom: y + 6 });
          }
          for (const bar of candleRows.slice(Math.max(0, view.end - 3), view.end)) {
            const a = view.project([bar.time, bar.open]), b = view.project([bar.time, bar.close]), half = Math.min(7, view.step / 2);
            protect.push({ left: a.x - half, right: a.x + half, top: Math.min(a.y, b.y) - 2, bottom: Math.max(a.y, b.y) + 2 });
          }
          for (const alert of chart.alerts.list()) {
            const y = view.project([last?.time || view.to, alert.price]).y;
            protect.push({ left: 0, right: view.width, top: y - 6, bottom: y + 6 });
          }
          const placed = placeBacktestEvents(result.events, view, protect);
          ctx.font = "11px Arial,sans-serif";
          for (const side of ["buy", "sell"]) {
            ctx.fillStyle = view.color(side === "buy" ? "up" : "down");
            ctx.beginPath();
            for (const { event, box, x, y } of placed) if (event.side === side) {
              const d = side === "buy" ? -1 : 1;
              ctx.moveTo(x, y + d * 6);
              ctx.lineTo(box.left, y - d * 5);
              ctx.lineTo(box.right, y - d * 5);
              ctx.closePath();
            }
            ctx.fill();
          }
          for (const { event, x, y } of placed) {
            ctx.fillStyle = view.color("ink");
            ctx.textAlign = "center";
            ctx.fillText(view.localLabel?.(event.action) ?? event.action, x, y + 3);
          }
          return placed.map((p) => p.box);
        } });
      } }).dispose;
      const loadedRegistry = await import("./direct-dev-indicator-registry-XUWSML3Y.mjs");
      if (!alive || own !== revision) return;
      registry = loadedRegistry;
      if (indicatorKey) chart.indicators.remove(indicatorKey);
      registry.unregisterIndicator(indicatorId);
      const values = new Map(result.equity.map((p) => [p.time, p.equity]));
      registry.registerIndicator({ id: indicatorId, name: "回测权益 · 模拟", shortName: "模拟权益", legendName: /* @__PURE__ */ __name((_, label = String) => label("模拟权益"), "legendName"), pane: "separate", inputs: [], outputs: [{ key: "value", label: "权益", style: "line", color: "accent" }], compute: /* @__PURE__ */ __name((ctx) => ({ value: Array.from({ length: ctx.length }, (_, i) => values.get(ctx.time(i)) ?? NaN) }), "compute") });
      indicatorKey = chart.indicators.add(indicatorId, {}, { persist: false });
      select(0);
    },
    sweepResult(result, options) {
      show();
      lastOptions = { ...options };
      delete lastOptions.grid;
      delete lastOptions.signal;
      delete lastOptions.onProgress;
      stop.hidden = true;
      status.translate = true;
      status.textContent = `完成 ${result.total} 组 · ${result.execution}`;
      gridInput.value = JSON.stringify(result.grid);
      heatmap.replaceChildren();
      const [a, b] = result.keys, columns = b ? result.grid[b].length : result.grid[a].length, scale = heatmapScale(result.cells);
      colorScale.replaceChildren();
      for (const [value, label, ink] of scale.equal || scale.empty ? [] : [[scale.min, "最小", "--down"], [0, "零", "--muted"], [scale.max, "最大", "--up"]]) {
        const tick = make("span", label + " " + number(value));
        tick.style.color = `var(${ink})`;
        colorScale.append(tick);
      }
      if (scale.note) {
        const note = make("span", scale.note);
        note.dataset.sweepNotice = "";
        colorScale.append(note);
      }
      heatmap.style.gridTemplateColumns = `repeat(${columns}, minmax(132px,1fr))`;
      for (const cell of result.cells) {
        const display = heatmapCell(cell, number), button = make("button", Object.entries(cell.params).filter(([k]) => result.keys.includes(k)).map(([k, v]) => k + "=" + v).join(" / ") + "\n" + display.text);
        button.type = "button";
        button.dataset.sweepCell = JSON.stringify(cell.params);
        button.disabled = display.disabled;
        button.dataset.noTrades = String(display.empty);
        button.title = display.title;
        button.setAttribute("aria-label", button.textContent + " · " + display.title);
        button.dataset.valid = String(cell.valid !== false);
        button.style.background = scale.color(cell);
        button.onclick = () => run({ ...lastOptions, params: cell.params }).catch((e) => {
          setError(e.message);
        });
        heatmap.append(button);
      }
      select(2);
    },
    clear,
    destroy() {
      alive = false;
      releaseLanguage?.();
      chart.element.removeEventListener("bar", onBar);
      clear();
      disposePlugin?.();
      root.remove();
      chart.element.classList.remove("lumen-backtest-chart");
      host.classList.remove("lumen-backtest-host");
    },
    get resultValue() {
      return lastResult;
    }
  };
}
__name(mountBacktestPanel, "mountBacktestPanel");

// src/backtest-api.mjs
function createBacktestAPI({ chart, snapshot, closed, panelFactory = mountBacktestPanel }) {
  const strategies = new Map(Object.entries(builtinStrategies));
  let job = 0, abort, panel, destroyed = false;
  const view = /* @__PURE__ */ __name(() => panel ??= panelFactory({ chart, run, sweep, cancel }), "view");
  function cancel(notify = true) {
    job++;
    abort?.abort();
    if (notify) panel?.error(abortError());
  }
  __name(cancel, "cancel");
  function resolve(options) {
    const strategy = typeof options.strategy === "string" ? strategies.get(options.strategy) : options.strategy;
    if (options.strategy && typeof strategy !== "function") throw TypeError("Unknown strategy " + options.strategy);
    return { ...options, strategy: typeof options.strategy === "string" && Object.hasOwn(builtinStrategies, options.strategy) ? options.strategy : strategy ?? "EMA_CROSS" };
  }
  __name(resolve, "resolve");
  async function execute(options, sweepMode) {
    if (destroyed || closed()) throw Error("Chart is destroyed");
    cancel(false);
    const id = job;
    abort = new AbortController();
    const controller = abort, signal = controller.signal;
    const forward = /* @__PURE__ */ __name(() => controller.abort(), "forward");
    options.signal?.addEventListener("abort", forward, { once: true });
    if (options.signal?.aborted) abort.abort();
    try {
      await chart.ready;
      await loadBuiltinIndicators();
      if (signal.aborted) throw abortError();
      const data = snapshot(), args = { intervalMs: data.intervalMs, volumeBasis: data.volumeBasis, ...resolve(options), signal, onProgress: /* @__PURE__ */ __name((value) => {
        if (job === id) view().progress(value);
        options.onProgress?.(value);
      }, "onProgress") };
      view().progress(sweepMode ? { completed: 0, total: 0 } : 0);
      const result = await (sweepMode ? sweepWithWorker(data.rows, args) : runBacktestAsync(data.rows, args));
      if (signal.aborted || destroyed || closed() || job !== id) throw abortError();
      if (sweepMode) view().sweepResult(result, args);
      else await view().result(result, args, data.rows);
      if (signal.aborted || destroyed || closed() || job !== id) throw abortError();
      chart.element.dispatchEvent(new chart.element.ownerDocument.defaultView.CustomEvent(sweepMode ? "sweep" : "backtest", { detail: result }));
      return result;
    } catch (error) {
      if (!destroyed && job === id) view().error(error);
      throw error;
    } finally {
      options.signal?.removeEventListener("abort", forward);
    }
  }
  __name(execute, "execute");
  const onHistory = /* @__PURE__ */ __name((event) => {
    if (event.detail?.historical) {
      cancel(false);
      panel?.clear();
    }
  }, "onHistory");
  chart.element.addEventListener("bar", onHistory);
  const run = /* @__PURE__ */ __name((options = {}) => execute(options, false), "run"), sweep = /* @__PURE__ */ __name((options = {}) => execute(options, true), "sweep");
  return { async present(result, rows) {
    if (destroyed || closed()) throw Error("Chart destroyed");
    cancel(false);
    await view().result(result, { strategy: result.strategy }, rows);
    chart.element.dispatchEvent(new chart.element.ownerDocument.defaultView.CustomEvent("backtest", { detail: result }));
    return result;
  }, run, sweep, cancel, show() {
    view().show();
  }, clear() {
    cancel(false);
    panel?.clear();
  }, register(id, fn) {
    if (!/^[a-z][\w.-]*$/i.test(id) || typeof fn !== "function" || strategies.has(id)) throw TypeError("Strategy requires a new id and function");
    strategies.set(id, fn);
    return id;
  }, strategies: /* @__PURE__ */ __name(() => [...strategies.keys()], "strategies"), destroy() {
    destroyed = true;
    cancel(false);
    chart.element.removeEventListener("bar", onHistory);
    panel?.destroy();
  } };
}
__name(createBacktestAPI, "createBacktestAPI");
export {
  createBacktestAPI
};
