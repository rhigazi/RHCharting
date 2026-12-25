/* Readable contributor build; production uses direct.mjs. */
import {
  validateMetrics
} from "./direct-dev-chunk-RRVBFKYP.mjs";
import {
  checkedFlowTrade,
  flowTradeKey,
  resolveDatafeed
} from "./direct-dev-chunk-H6LO2WWE.mjs";
import {
  checkedCandle,
  checkedTrades
} from "./direct-dev-chunk-ALBW6P3L.mjs";
import {
  __name
} from "./direct-dev-chunk-XDJNM3OZ.mjs";

// src/replay-session.mjs
function replayPrefix(source, index) {
  const rows = source.rows.slice(0, index + 1), until = rows.at(-1).time + source.intervalMs;
  return { ...source, rows, until, trades: (source.trades || []).filter((t) => t.time < until), flow: (source.flow || []).filter((t) => t.time < until), metrics: Object.fromEntries(Object.entries(source.metrics || {}).map(([key, value]) => [key, { ...value, points: value.points.filter((p) => p.time < until) }])) };
}
__name(replayPrefix, "replayPrefix");
function createReplaySession({ snapshot, publish, restore, emit = /* @__PURE__ */ __name(() => {
}, "emit"), setTimer = setInterval, clearTimer = clearInterval }) {
  let source, buffered, index = -1, playing = false, speed = 1, timer, closed = false;
  const state = /* @__PURE__ */ __name(() => ({ active: !!source, playing, speed, index, time: source?.rows[index]?.time ?? null, visible: source ? index + 1 : 0, total: source?.rows.length || 0 }), "state");
  const notify = /* @__PURE__ */ __name((action) => {
    const detail = { action, ...state() };
    emit(detail);
    return detail;
  }, "notify");
  function pause() {
    if (timer !== void 0) clearTimer(timer);
    timer = void 0;
    playing = false;
    return notify("pause");
  }
  __name(pause, "pause");
  function show() {
    publish(replayPrefix(source, index));
    return notify("cursor");
  }
  __name(show, "show");
  function start(time) {
    if (closed) throw Error("Replay is destroyed");
    if (!Number.isSafeInteger(time) || time < 0) throw TypeError("Replay time must be UTC milliseconds");
    const next = source || structuredClone(snapshot());
    if (!next.rows?.length) throw RangeError("Replay requires loaded history");
    if (time < next.rows[0].time) throw RangeError("Replay time precedes loaded history");
    pause();
    if (!source) buffered = structuredClone(next);
    source = next;
    let lo = 0, hi = source.rows.length;
    while (lo < hi) {
      const mid = lo + hi >> 1;
      if (source.rows[mid].time <= time) lo = mid + 1;
      else hi = mid;
    }
    index = Math.max(0, lo - 1);
    return show();
  }
  __name(start, "start");
  function step() {
    if (!source) throw Error("Start replay first");
    index = Math.min(index + 1, source.rows.length - 1);
    if (index === source.rows.length - 1) pause();
    return show();
  }
  __name(step, "step");
  function play(value = 1) {
    if (!Number.isFinite(value) || value < 0.1 || value > 10) throw RangeError("Replay speed must be 0.1–10 bars/s");
    if (!source) throw Error("Start replay first");
    pause();
    speed = value;
    playing = true;
    timer = setTimer(() => {
      if (!closed && source) step();
    }, 1e3 / value);
    return notify("play");
  }
  __name(play, "play");
  function stop() {
    if (!source) return state();
    pause();
    const saved = buffered;
    source = buffered = void 0;
    index = -1;
    restore(saved);
    return notify("stop");
  }
  __name(stop, "stop");
  function ingest(name, args) {
    if (!source) return false;
    const value = args[0], target = buffered;
    switch (name) {
      case "update": {
        const row = checkedCandle(value), last = target.rows.at(-1);
        if (last && row.time < last.time) throw RangeError("Use setData for history corrections");
        if (last?.time === row.time) target.rows[target.rows.length - 1] = row;
        else target.rows.push(row);
        break;
      }
      case "setData": {
        target.rows = value.map(checkedCandle);
        target.label = args[1] ?? target.label;
        Object.assign(target, args[2]);
        break;
      }
      case "setTrades":
        target.trades = checkedTrades(value);
        break;
      case "setMetrics":
        target.metrics = validateMetrics(value);
        break;
      case "replaceTrades":
        target.flow = value.map(checkedFlowTrade);
        break;
      case "addTrades": {
        const map = new Map(target.flow.map((t) => [flowTradeKey(t), t]));
        for (const t of value.map(checkedFlowTrade)) map.set(flowTradeKey(t), t);
        target.flow = [...map.values()];
        break;
      }
      case "clearFlow":
        target.flow = [];
        break;
      case "pushAlertTick":
        if (value?.source === "live" && Number.isFinite(value.price) && value.price > 0) target.baseline = value.price;
        break;
      case "baseline":
        if (Number.isFinite(value) && value > 0) target.baseline = value;
        break;
      // Replay is historical; buffered ticks never fire alerts later.
      default:
        return false;
    }
    return true;
  }
  __name(ingest, "ingest");
  return { start, step, play, pause, stop, ingest, state, get active() {
    return !!source;
  }, destroy() {
    pause();
    closed = true;
    source = buffered = void 0;
    index = -1;
  } };
}
__name(createReplaySession, "createReplaySession");

// src/replay-controls.mjs
function mountReplayControls({ root, body, canvas, session, pick }) {
  const doc = canvas.ownerDocument, bar = doc.createElement("div"), style = doc.createElement("style");
  bar.className = "replay-controls";
  bar.setAttribute("role", "toolbar");
  bar.setAttribute("aria-label", "K 线回放");
  bar.hidden = true;
  style.textContent = `.replay-controls{display:flex;align-items:center;justify-content:center;gap:6px;flex-wrap:wrap;padding:4px 8px;background:var(--raised);color:var(--ink);font:12px var(--sans);font-variant-numeric:tabular-nums;border-top:1px solid var(--line)}.replay-controls[hidden]{display:none}.replay-controls button,.replay-controls select{min-height:28px;background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:4px;font:inherit}.replay-controls button:disabled{opacity:.4}.chart:has(>.replay-controls:not([hidden])){display:flex;flex-direction:column}.chart:has(>.replay-controls:not([hidden]))>#plot-scroll{height:auto;flex:1;min-height:0}#plot[data-replay-picking=true]{cursor:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'%3E%3Cpath d='m6 6 14 14M6 18 20 4M7 6a3 3 0 1 0-6 0 3 3 0 0 0 6 0m0 12a3 3 0 1 0-6 0 3 3 0 0 0 6 0' fill='none' stroke='%238B97A3' stroke-width='2'/%3E%3C/svg%3E") 10 10,crosshair!important}.replay-note{font-size:11px;color:var(--axis)}`;
  const add = /* @__PURE__ */ __name((label, action) => {
    const button = doc.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.setAttribute("aria-label", label);
    button.onclick = () => {
      try {
        Promise.resolve(action()).catch((e) => note.textContent = e.message);
      } catch (e) {
        note.textContent = e.message;
      }
    };
    bar.append(button);
    return button;
  }, "add");
  const repick = add("选择起点", pick), play = add("播放", () => session.state().playing ? session.pause() : session.play(Number(speed.value))), step = add("下一根", () => session.step()), speed = doc.createElement("select");
  speed.setAttribute("aria-label", "回放速度 bars/s");
  for (const v of [0.1, 0.5, 1, 2, 5, 10]) {
    const o = doc.createElement("option");
    o.value = String(v);
    o.textContent = v + "× · " + v + " bars/s";
    speed.append(o);
  }
  speed.value = "1";
  speed.onchange = () => {
    if (session.state().playing) session.play(Number(speed.value));
  };
  bar.append(speed);
  add("实时", () => session.stop());
  add("退出", () => session.stop());
  const note = doc.createElement("span");
  note.className = "replay-note";
  bar.append(note);
  const stack = root.getElementById("plot-stack");
  stack.parentElement.parentElement.append(style, bar);
  function refresh(detail = session.state()) {
    bar.hidden = !detail.active;
    play.textContent = detail.playing ? "暂停" : "播放";
    play.setAttribute("aria-label", detail.playing ? "暂停" : "播放");
    step.disabled = play.disabled = detail.index >= detail.total - 1;
    note.textContent = detail.active ? detail.index + 1 + " / " + detail.total + " · 历史回放" : "";
  }
  __name(refresh, "refresh");
  const key = /* @__PURE__ */ __name((e) => {
    if (e.shiftKey && e.key === "ArrowRight" && session.state().active && !e.composedPath().some((n) => n.matches?.("input,textarea,select,dialog"))) {
      e.preventDefault();
      e.stopImmediatePropagation();
      session.step();
    }
  }, "key");
  canvas.addEventListener("keydown", key, true);
  return { refresh, destroy() {
    canvas.removeEventListener("keydown", key, true);
    bar.remove();
    style.remove();
  } };
}
__name(mountReplayControls, "mountReplayControls");

// src/symbol-search.mjs
function checkedSymbols(rows) {
  if (!Array.isArray(rows)) throw TypeError("searchSymbols must return SymbolInfo[]");
  const seen = /* @__PURE__ */ new Set();
  return rows.map((r, i) => {
    if (!r || typeof r.symbol !== "string" || !r.symbol.trim() || typeof r.name !== "string" || typeof r.exchange !== "string" || typeof r.type !== "string") throw TypeError("Invalid search symbol at " + i);
    return { ...r };
  }).filter((r) => !seen.has(r.symbol) && seen.add(r.symbol));
}
__name(checkedSymbols, "checkedSymbols");
function createSymbolQuery({ feed, symbols = [], storage, scope = "chart" }) {
  let abort, sequence = 0;
  const key = "lumen.recent-symbols.v1:" + scope;
  return { async search(query) {
    abort?.abort();
    abort = new AbortController();
    const token = ++sequence, signal = abort.signal;
    try {
      const source = resolveDatafeed(feed());
      let rows;
      if (source?.searchSymbols) rows = await source.searchSymbols(query, { signal });
      else {
        rows = typeof symbols === "function" ? symbols() : symbols;
        if (!rows?.length && source) {
          const info = source.info();
          rows = [{ symbol: info.symbol, name: info.name || info.symbol, exchange: info.name || "Host", type: "configured" }];
        }
      }
      const result = checkedSymbols(rows || []).filter((r) => (r.symbol + " " + r.name + " " + r.exchange).toLowerCase().includes(query.toLowerCase()));
      return token === sequence && !signal.aborted ? result : null;
    } catch (e) {
      if (token !== sequence || signal.aborted) return null;
      throw e;
    }
  }, recent() {
    try {
      const r = JSON.parse(storage?.getItem(key) || "[]");
      return Array.isArray(r) ? r.filter((x) => typeof x === "string") : [];
    } catch {
      return [];
    }
  }, remember(symbol) {
    const recent = [symbol, ...this.recent().filter((x) => x !== symbol)].slice(0, 20);
    try {
      storage?.setItem(key, JSON.stringify(recent));
    } catch {
    }
  }, destroy() {
    sequence++;
    abort?.abort();
  } };
}
__name(createSymbolQuery, "createSymbolQuery");
function mountSymbolSearch({ root, body, chart, feed, symbols, select, scope }) {
  const doc = body.ownerDocument, query = createSymbolQuery({ feed, symbols, scope, storage: doc.defaultView.localStorage });
  let dialog, style, destroyed = false;
  const el = /* @__PURE__ */ __name((tag, text) => Object.assign(doc.createElement(tag), { textContent: text ?? "" }), "el");
  function close() {
    query.destroy();
    dialog?.close();
    dialog?.remove();
    style?.remove();
    dialog = style = null;
    root.getElementById("plot")?.focus({ preventScroll: true });
  }
  __name(close, "close");
  async function open(initial = "") {
    if (destroyed) return;
    if (dialog) {
      const input2 = dialog.querySelector("input");
      input2.value = initial;
      input2.oninput();
      input2.focus();
      return;
    }
    style = el("style");
    style.textContent = ".symbol-search-dialog{padding:16px;width:min(680px,calc(100vw - 32px));height:min(620px,80dvh);box-sizing:border-box;background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:8px;font:13px var(--sans)}.symbol-search-dialog::backdrop{background:#0007}.symbol-search-dialog header{display:flex;align-items:center;justify-content:space-between}.symbol-search-dialog input{width:100%;box-sizing:border-box;min-height:36px;padding:8px;margin:12px 0;background:var(--raised);color:var(--ink);border:1px solid var(--line-strong,#ffffff57)}.symbol-search-dialog .symbol-results{max-height:55%;overflow:auto}.symbol-search-dialog button{background:transparent;color:var(--axis);border:0;border-radius:4px;min-height:30px;font:inherit;cursor:pointer}.symbol-search-dialog button:disabled{opacity:.5}.symbol-search-dialog button:hover,.symbol-search-dialog button[aria-selected=true],.symbol-search-dialog button[aria-pressed=true]{background:var(--raised);color:var(--ink)}.symbol-search-dialog button:focus-visible{outline:2px solid var(--accent)}.symbol-result{display:flex;justify-content:space-between;gap:12px;width:100%;text-align:left;padding:8px}.symbol-result small{color:var(--axis)}.symbol-filter{display:flex;gap:4px;flex-wrap:wrap;margin:8px 0}.symbol-error{color:var(--axis);font-size:12px}@media(max-width:600px){.symbol-search-dialog{width:100vw;height:90dvh;max-width:none;max-height:none;inset:auto 0 0;margin:0;border-radius:12px 12px 0 0}}";
    dialog = el("dialog");
    const current = dialog;
    dialog.className = "symbol-search-dialog";
    dialog.setAttribute("aria-label", "搜索品种");
    const header = el("header"), title = el("strong", "搜索品种"), exit = el("button", "关闭 ×"), input = el("input"), filters = el("div"), recent = el("div"), list = el("div"), status = el("p");
    exit.onclick = close;
    input.type = "search";
    input.value = initial;
    input.setAttribute("aria-label", "品种搜索");
    list.className = "symbol-results";
    list.setAttribute("role", "listbox");
    list.setAttribute("aria-label", "搜索结果");
    filters.className = recent.className = "symbol-filter";
    status.className = "symbol-error";
    status.setAttribute("role", "status");
    header.append(title, exit);
    dialog.append(header, input, filters, recent, list, status);
    body.append(style, dialog);
    let rows = [], exchange = "", type = "", active = 0, busy = false, request = 0;
    input.setAttribute("role", "combobox");
    input.setAttribute("aria-expanded", "true");
    input.setAttribute("aria-controls", "symbol-search-results");
    list.id = "symbol-search-results";
    function render() {
      const visible = rows.filter((r) => (!exchange || r.exchange === exchange) && (!type || r.type === type));
      list.replaceChildren();
      filters.replaceChildren();
      for (const [field, values] of [["exchange", [...new Set(rows.map((r) => r.exchange))]], ["type", [...new Set(rows.map((r) => r.type))]]]) for (const value of ["", ...values]) {
        const b = el("button", value || "全部" + (field === "exchange" ? "交易所" : "类型"));
        if (value) b.translate = false;
        b.type = "button";
        b.setAttribute("aria-pressed", String((field === "exchange" ? exchange : type) === value));
        b.onclick = () => {
          if (field === "exchange") exchange = value;
          else type = value;
          active = 0;
          render();
        };
        filters.append(b);
      }
      active = Math.max(0, Math.min(active, visible.length - 1));
      visible.forEach((row, i) => {
        const b = el("button"), name = el("span", row.symbol), description = el("small", row.name + " · " + row.exchange + " · " + row.type);
        b.type = "button";
        b.className = "symbol-result";
        b.id = "symbol-result-" + i;
        b.setAttribute("role", "option");
        b.setAttribute("aria-selected", String(i === active));
        b.dataset.symbol = row.symbol;
        b.append(name, description);
        b.onclick = async () => {
          if (busy) return;
          busy = true;
          for (const item of list.children) item.disabled = true;
          status.textContent = "载入 " + row.symbol + "…";
          try {
            await select(row);
            if (destroyed || dialog !== current) return;
            query.remember(row.symbol);
            close();
          } catch (e) {
            if (dialog === current) {
              status.textContent = e.message;
              busy = false;
              render();
            }
          }
        };
        list.append(b);
      });
      input.setAttribute("aria-activedescendant", visible.length ? "symbol-result-" + active : "");
      if (!visible.length) list.append(el("p", "无匹配品种"));
    }
    __name(render, "render");
    async function search() {
      const version = ++request;
      list.setAttribute("aria-busy", "true");
      status.textContent = "搜索中…";
      try {
        const next = await query.search(input.value);
        if (!next || version !== request || dialog !== current || destroyed) return;
        rows = next;
        exchange = type = "";
        active = 0;
        render();
        status.textContent = rows.length + " 个品种";
      } catch (e) {
        if (version === request && dialog === current && e.name !== "AbortError") {
          status.textContent = "搜索失败 · " + e.message;
          rows = [];
          render();
        }
      } finally {
        if (version === request && dialog === current) list.setAttribute("aria-busy", "false");
      }
    }
    __name(search, "search");
    for (const name of query.recent()) {
      const b = el("button", name);
      b.translate = false;
      b.type = "button";
      b.onclick = () => {
        input.value = name;
        search();
      };
      recent.append(b);
    }
    input.oninput = search;
    dialog.oncancel = (e) => {
      e.preventDefault();
      close();
    };
    dialog.onkeydown = (e) => {
      e.stopPropagation();
      if (["ArrowDown", "ArrowUp"].includes(e.key) && !e.target?.closest?.(".symbol-filter")) {
        e.preventDefault();
        active += e.key === "ArrowDown" ? 1 : -1;
        render();
        list.querySelector("[aria-selected=true]")?.scrollIntoView?.({ block: "nearest" });
      } else if (e.key === "Enter" && e.target === input) {
        e.preventDefault();
        list.querySelector("[aria-selected=true]")?.click();
      } else if (e.key === "Tab") {
        const items = [...dialog.querySelectorAll("button,input")].filter((n) => !n.disabled), focus = root.activeElement || doc.activeElement;
        if (e.shiftKey && focus === items[0]) {
          e.preventDefault();
          items.at(-1)?.focus();
        } else if (!e.shiftKey && focus === items.at(-1)) {
          e.preventDefault();
          items[0]?.focus();
        }
      }
    };
    dialog.showModal();
    input.focus();
    await search();
  }
  __name(open, "open");
  return { open, destroy() {
    destroyed = true;
    close();
  } };
}
__name(mountSymbolSearch, "mountSymbolSearch");

// src/chart-sessions.mjs
function createChartSessions({ chart, root, body, workspace, snapshot, raw, feed, symbols, selectSymbol, emit }) {
  const canvas = root.getElementById("plot");
  let applying = false, controls, picking = false, pickRelease = /* @__PURE__ */ __name(() => {
  }, "pickRelease"), closed = false;
  const flow = chart.walletFlow, originalFlow = { addTrades: flow.addTrades, replaceTrades: flow.replaceTrades, clear: flow.clear };
  const transaction = /* @__PURE__ */ __name((fn) => {
    applying = true;
    try {
      return fn();
    } finally {
      applying = false;
    }
  }, "transaction");
  const prepare = /* @__PURE__ */ __name(() => {
    chart.backtest.clear();
    const tool = root.getElementById("tool");
    tool.value = "平移";
    tool.dispatchEvent(new canvas.ownerDocument.defaultView.Event("change"));
  }, "prepare");
  const session = createReplaySession({ snapshot: /* @__PURE__ */ __name(() => ({ ...snapshot(), flow: originalFlow.list ? originalFlow.list() : flow.list() }), "snapshot"), publish: /* @__PURE__ */ __name((view) => transaction(() => {
    workspace.setReplayTime(view.until);
    raw.setTrades(view.trades);
    raw.setMetrics(view.metrics);
    originalFlow.replaceTrades(view.flow);
    raw.setData(view.rows, view.label, { volumeBasis: view.volumeBasis, intervalMs: view.intervalMs, preserveView: true });
    workspace.setAlertBaseline(view.rows.at(-1)?.close);
  }), "publish"), restore: /* @__PURE__ */ __name((source) => transaction(() => {
    workspace.setReplayTime(null);
    raw.setData(source.rows, source.label, { volumeBasis: source.volumeBasis, intervalMs: source.intervalMs, preserveView: true });
    raw.setTrades(source.trades || []);
    raw.setMetrics(source.metrics || {});
    originalFlow.replaceTrades(source.flow);
    workspace.setAlertBaseline(source.baseline ?? source.rows.at(-1)?.close);
    chart.setVisibleRange("reset");
  }), "restore"), emit: /* @__PURE__ */ __name((detail) => {
    controls?.refresh(detail);
    emit("replay", detail);
  }, "emit") });
  for (const [method, name] of [["addTrades", "addTrades"], ["replaceTrades", "replaceTrades"], ["clear", "clearFlow"]]) flow[method] = (...args) => {
    if (!applying && session.ingest(name, args)) return method === "addTrades" ? 0 : void 0;
    return originalFlow[method](...args);
  };
  async function pick() {
    await chart.ready;
    if (closed) throw Error("Chart is destroyed");
    pickRelease();
    prepare();
    session.pause();
    picking = true;
    canvas.style.cursor = "crosshair";
    canvas.dataset.replayPicking = "true";
    const finish = /* @__PURE__ */ __name(() => {
      canvas.removeEventListener("pointerdown", down, true);
      canvas.removeEventListener("pointerup", up, true);
      canvas.removeEventListener("keydown", key, true);
      delete canvas.dataset.replayPicking;
      canvas.style.cursor = "";
      picking = false;
      pickRelease = /* @__PURE__ */ __name(() => {
      }, "pickRelease");
    }, "finish");
    const down = /* @__PURE__ */ __name((e) => {
      e.preventDefault();
      e.stopImmediatePropagation();
    }, "down");
    const up = /* @__PURE__ */ __name((e) => {
      const v = canvas.lumenView, r = canvas.getBoundingClientRect(), at = Math.floor((e.clientX - r.left - v.plotLeft) / v.slotWidth);
      if (at < 0 || at >= v.visibleTimes.length) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const time = v.visibleTimes[at];
      finish();
      session.start(time);
    }, "up");
    const key = /* @__PURE__ */ __name((e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        finish();
      }
    }, "key");
    pickRelease = finish;
    canvas.addEventListener("pointerdown", down, true);
    canvas.addEventListener("pointerup", up, true);
    canvas.addEventListener("keydown", key, true);
    canvas.focus();
    return { picking: true };
  }
  __name(pick, "pick");
  controls = mountReplayControls({ root, body, canvas, session, pick });
  const search = mountSymbolSearch({ root, body, chart, feed, symbols, scope: chart.element.id || body.dataset.scope || chart.info?.symbol || "chart", select: /* @__PURE__ */ __name(async (row) => {
    session.stop();
    if (selectSymbol) return selectSymbol(row, chart);
    if (row.datafeed) return chart.setDatafeed(row.datafeed);
    const current = resolveDatafeed(feed());
    if (current?.info().symbol === row.symbol) return;
    if (current?.forSymbol) return chart.setDatafeed(await current.forSymbol(row.symbol));
    throw Error("宿主需为此品种提供 datafeed 或 onSymbolChange");
  }, "select") });
  return { get active() {
    return session.active;
  }, start: /* @__PURE__ */ __name(async (time) => {
    await chart.ready;
    if (closed) throw Error("Chart is destroyed");
    pickRelease();
    prepare();
    return session.start(time);
  }, "start"), step: session.step, play: session.play, pause: session.pause, stop: /* @__PURE__ */ __name(() => {
    pickRelease();
    return session.stop();
  }, "stop"), pick, search: /* @__PURE__ */ __name((q) => search.open(q), "search"), sourceChanged() {
    pickRelease();
    session.stop();
  }, ingest(name, args) {
    return !applying && session.ingest(name, args);
  }, destroy() {
    closed = true;
    pickRelease();
    session.destroy();
    controls.destroy();
    search.destroy();
    for (const [key, value] of Object.entries(originalFlow)) flow[key] = value;
    workspace.setReplayTime(null);
  } };
}
__name(createChartSessions, "createChartSessions");
export {
  createChartSessions
};
