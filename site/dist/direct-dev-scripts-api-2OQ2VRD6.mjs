/* Readable contributor build; production uses direct.mjs. */
import {
  backtestStats
} from "./direct-dev-chunk-5QOY6DD3.mjs";
import {
  renderScriptAlerts,
  scriptAlertRows
} from "./direct-dev-chunk-DJEKF5EP.mjs";
import {
  createLibraryUsers,
  createLocalLibraries,
  librarySource
} from "./direct-dev-chunk-K4DB5UHV.mjs";
import {
  analyzeScript,
  compileUserDiagnostics,
  compileUserScript
} from "./direct-dev-chunk-GFRPVL32.mjs";
import {
  COLORS,
  LIMITS,
  SOURCES,
  ScriptError,
  isProgram,
  securityProgram
} from "./direct-dev-chunk-X7KJZFVQ.mjs";
import {
  checkedCandle
} from "./direct-dev-chunk-ALBW6P3L.mjs";
import {
  createIndicatorRunner,
  indicatorDefinition,
  indicatorParams,
  isBuiltinIndicator,
  loadBuiltinIndicators,
  registerIndicator,
  unregisterIndicator
} from "./direct-dev-chunk-3WPHGCQA.mjs";
import "./direct-dev-chunk-MQWSE4YL.mjs";
import {
  trueRange
} from "./direct-dev-chunk-RU6O62AV.mjs";
import {
  __name
} from "./direct-dev-chunk-XDJNM3OZ.mjs";

// src/script-table-ui.mjs
function mountScriptTables({ root, element, storage, scope }) {
  const doc = element.ownerDocument, win = doc.defaultView, canvas = root.getElementById("plot"), el = /* @__PURE__ */ __name((tag, text) => Object.assign(doc.createElement(tag), { textContent: text || "" }), "el"), style = el("style"), top = el("div"), bottom = el("div"), layout = el("div"), dialog = el("dialog"), header = el("header"), title = el("strong", "脚本表格"), close = el("button", "关闭"), grid = el("div");
  let rows = [], active = null, closed = false;
  const buttons = /* @__PURE__ */ new Map(), preferences = /* @__PURE__ */ new Map();
  style.textContent = `.script-table-layout{display:flex;flex-direction:column;min-width:0;min-height:0;height:100%;grid-row:2;grid-column:1 / -1}.script-table-layout>.workspace{flex:1 1 0;min-height:0;min-width:0}.script-table-dock[hidden]{display:none!important}.script-table-dock{display:flex;flex:0 0 44px;height:44px;min-height:44px;max-height:44px;align-items:center;gap:4px;min-width:0;overflow:auto;background:var(--panel);padding:0 4px;box-sizing:border-box}.script-table-dock button{flex:none;max-width:160px;min-width:44px;min-height:44px;padding:4px 8px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;border:1px solid var(--line);border-radius:4px;background:var(--raised);color:var(--ink);font:11px var(--sans);font-variant-numeric:tabular-nums}.script-table-dock button[data-position$=right]{margin-inline-start:auto}.script-table-dock button[data-position$=center]{margin-inline:auto}.script-table-dock button:focus-visible{outline:2px solid var(--accent)}.script-table-dialog{max-width:calc(100vw - 16px);max-height:55dvh;border:1px solid var(--line);border-radius:8px;background:var(--panel);color:var(--ink);font:12px var(--sans);overflow:auto;padding:8px}.script-table-dialog header{display:flex;align-items:center;gap:8px;position:sticky;top:0;background:var(--panel);min-height:44px}.script-table-dialog header strong{flex:1}.script-table-dialog button{min-width:44px;min-height:44px;background:var(--raised);color:var(--ink);border:1px solid var(--line);border-radius:4px}.script-table-dialog table{border-collapse:collapse;font-variant-numeric:tabular-nums}.script-table-dialog td{padding:6px;border:1px solid var(--line);overflow-wrap:anywhere;max-width:180px}`;
  layout.className = "script-table-layout";
  top.className = bottom.className = "script-table-dock";
  top.dataset.edge = "top";
  bottom.dataset.edge = "bottom";
  dialog.className = "script-table-dialog";
  dialog.setAttribute("aria-label", "脚本表格");
  dialog.setAttribute("aria-modal", "true");
  close.type = "button";
  close.setAttribute("aria-label", "关闭脚本表格");
  header.append(title, close);
  dialog.append(header, grid);
  element.append(style, dialog);
  top.hidden = bottom.hidden = true;
  const narrow = /* @__PURE__ */ __name(() => (canvas.lumenView?.plotWidth ?? canvas.clientWidth) <= 768 || win.innerWidth <= 768, "narrow"), key = /* @__PURE__ */ __name((script) => "lumen.script.tables.v1:" + scope() + ":" + script, "key");
  function pref(script) {
    const k = key(script);
    if (!preferences.has(k)) {
      let value;
      try {
        value = JSON.parse(storage?.getItem(k) || "null");
      } catch {
      }
      preferences.set(k, value?.version === 1 && typeof value.expanded === "string" ? value.expanded : null);
    }
    return preferences.get(k);
  }
  __name(pref, "pref");
  function save(script, id) {
    preferences.set(key(script), id);
    try {
      storage?.setItem(key(script), JSON.stringify({ version: 1, expanded: id }));
    } catch {
    }
  }
  __name(save, "save");
  function renderTable(item) {
    if (title.textContent !== item.name + " · 表格") title.textContent = item.name + " · 表格";
    let table = grid.querySelector("table");
    if (!table) {
      table = el("table");
      grid.append(table);
    }
    while (table.children.length > item.table.rows) table.lastChild.remove();
    for (let r = 0; r < item.table.rows; r++) {
      let tr = table.children[r];
      if (!tr) {
        tr = el("tr");
        table.append(tr);
      }
      while (tr.children.length > item.table.columns) tr.lastChild.remove();
      for (let c = 0; c < item.table.columns; c++) {
        let td = tr.children[c];
        if (!td) {
          td = el("td");
          tr.append(td);
        }
        const value = item.table.cells[r * item.table.columns + c]?.text || "";
        if (td.textContent !== value) td.textContent = value;
        const cell = item.table.cells[r * item.table.columns + c];
        for (const [key2, color] of [["color", cell?.color || "var(--ink)"], ["backgroundColor", cell?.bgcolor || item.table.bgcolor || "var(--panel)"]]) if (td.style[key2] !== color) td.style[key2] = color;
      }
    }
  }
  __name(renderTable, "renderTable");
  function expand(item) {
    active = item;
    for (const b of buttons.values()) b.setAttribute("aria-expanded", String(b.item.key === item.key && b.item.table.id === item.table.id));
    save(item.key, String(item.table.id));
    renderTable(item);
    if (!dialog.open) dialog.showModal();
  }
  __name(expand, "expand");
  function dismiss() {
    for (const b of buttons.values()) b.setAttribute("aria-expanded", "false");
    if (active) save(active.key, null);
    active = null;
    if (dialog.open) dialog.close();
  }
  __name(dismiss, "dismiss");
  dialog.addEventListener("keydown", (e) => e.stopPropagation());
  close.onclick = dismiss;
  dialog.oncancel = (e) => {
    e.preventDefault();
    dismiss();
  };
  function refresh() {
    if (closed) return;
    const items = narrow() ? rows.flatMap((row) => (row.objects || []).filter((t) => t.kind === "table").map((table) => ({ key: row.key, name: row.name, table }))) : [], used = /* @__PURE__ */ new Set();
    let hasTop = false, hasBottom = false;
    for (const item of items) {
      const id = item.key + ":" + item.table.id;
      used.add(id);
      let b = buttons.get(id);
      if (!b) {
        b = el("button");
        b.type = "button";
        b.dataset.scriptTable = id;
        b.onclick = () => expand(b.item);
        buttons.set(id, b);
      }
      b.item = item;
      const label = item.table.cells.find((c) => c?.text)?.text || item.name;
      if (b.textContent !== label) b.textContent = label;
      if (b.getAttribute("aria-label") !== "展开脚本表格 " + label) b.setAttribute("aria-label", "展开脚本表格 " + label);
      if (b.dataset.position !== item.table.position) b.dataset.position = item.table.position;
      const lower = item.table.position.startsWith("bottom"), parent = lower ? bottom : top;
      if (b.parentNode !== parent) parent.append(b);
      if (lower) hasBottom = true;
      else hasTop = true;
      if (pref(item.key) === String(item.table.id) && !active) expand(item);
    }
    for (const [key2, b] of buttons) if (!used.has(key2)) {
      b.remove();
      buttons.delete(key2);
    }
    if (top.hidden === hasTop) top.hidden = !hasTop;
    if (bottom.hidden === hasBottom) bottom.hidden = !hasBottom;
    const visible = items.length > 0, workspace = root.querySelector(".workspace");
    if (visible && workspace && workspace.parentNode !== layout) {
      workspace.parentNode.insertBefore(layout, workspace);
      layout.append(top, workspace, bottom);
    } else if (!visible && layout.parentNode) {
      layout.parentNode.insertBefore(layout.querySelector(".workspace"), layout);
      layout.remove();
    }
    if (element.dataset.scriptTables !== String(visible)) element.dataset.scriptTables = String(visible);
    for (const [name, value] of [["--script-table-top", hasTop ? "44px" : "0px"], ["--script-table-bottom", hasBottom ? "44px" : "0px"]]) if (element.style.getPropertyValue(name) !== value) element.style.setProperty(name, value);
    if (active) {
      const current = items.find((i) => i.key === active.key && i.table.id === active.table.id);
      if (current) {
        active = current;
        renderTable(current);
      } else {
        active = null;
        if (dialog.open) dialog.close();
      }
    }
  }
  __name(refresh, "refresh");
  const observer = typeof win.ResizeObserver === "function" ? new win.ResizeObserver(refresh) : null;
  observer?.observe(canvas);
  win.addEventListener("resize", refresh);
  root.addEventListener("lumen:view", refresh);
  return { update(next) {
    rows = next;
    refresh();
  }, destroy() {
    closed = true;
    observer?.disconnect();
    win.removeEventListener("resize", refresh);
    root.removeEventListener("lumen:view", refresh);
    if (dialog.open) dialog.close();
    if (layout.parentNode) {
      const workspace = layout.querySelector(".workspace");
      if (workspace) layout.parentNode.insertBefore(workspace, layout);
      layout.remove();
    }
    for (const node of [style, top, bottom, dialog]) node.remove();
    delete element.dataset.scriptTables;
    element.style.removeProperty("--script-table-top");
    element.style.removeProperty("--script-table-bottom");
  } };
}
__name(mountScriptTables, "mountScriptTables");

// src/script-security-feed.mjs
function checkedSecurityBars(value, request) {
  if (!Array.isArray(value) || value.length > LIMITS.bars) throw new ScriptError("SECURITY_DATA", "getSecurityBars must return at most5000 bars");
  let previous = -Infinity;
  const output = [];
  for (let i = 0; i < value.length; i++) {
    const entry = Object.getOwnPropertyDescriptor(value, String(i));
    if (!entry || !Object.hasOwn(entry, "value")) throw new ScriptError("SECURITY_DATA", "Security arrays must not contain holes/accessors");
    const row = entry.value;
    if (!row || ![Object.prototype, null].includes(Object.getPrototypeOf(row))) throw new ScriptError("SECURITY_DATA", "Security bars must be plain records");
    const fields = Object.getOwnPropertyDescriptors(row);
    for (const k of ["time", "open", "high", "low", "close", "volume"]) if (!fields[k] || fields[k].get || fields[k].set) throw new ScriptError("SECURITY_DATA", "Security fields must be plain values");
    let bar;
    try {
      bar = checkedCandle(Object.fromEntries(["time", "open", "high", "low", "close", "volume"].map((k) => [k, fields[k].value])));
    } catch {
      throw new ScriptError("SECURITY_DATA", "Invalid security OHLCV");
    }
    if (bar.time <= previous || bar.time < request.from || bar.time > request.to) throw new ScriptError("SECURITY_DATA", "Security timestamps must be ordered, unique and inside requested bounds");
    previous = bar.time;
    output.push(bar);
  }
  return output;
}
__name(checkedSecurityBars, "checkedSecurityBars");
function securityPayload(row, resolution, charge = () => {
}) {
  const request = { from: 0, to: 864e13 }, bars = checkedSecurityBars(row.bars, request), times = [], values = [];
  for (const bar of bars) {
    charge();
    if ((bar.time - resolution.offset) % resolution.interval !== 0) throw new ScriptError("SECURITY_DATA", "Hook bars must align to UTC resolution boundaries");
    times.push(bar.time);
    values.push(bar.open, bar.high, bar.low, bar.close, bar.volume);
  }
  if (!times.length) throw new ScriptError("SECURITY_DATA", "Hook returned no security history");
  return { length: times.length, times: Float64Array.from(times), ends: Float64Array.from(times, (t) => t + resolution.interval), bars: Float64Array.from(values), intervalMs: resolution.interval, symbol: row.symbol, volumeBasis: "base" };
}
__name(securityPayload, "securityPayload");

// src/script-alerts.mjs
var SCRIPT_ALERT_MODES = ["once_per_bar_close", "once_per_bar", "once"];
function createScriptAlerts({ saved = [], now = Date.now, changed = /* @__PURE__ */ __name(() => {
}, "changed"), notify = /* @__PURE__ */ __name(() => {
}, "notify") } = {}) {
  const rows = /* @__PURE__ */ new Map(), states = /* @__PURE__ */ new Map();
  let baseline = null, lastLive = -Infinity, snapshot;
  const live = /* @__PURE__ */ new Set();
  const timestamp = /* @__PURE__ */ __name((v) => Number.isSafeInteger(v) && v >= 0 && v <= 864e13, "timestamp");
  for (const row of Array.isArray(saved) ? saved : []) if (row && Number.isInteger(row.condition) && row.condition >= 0 && row.condition < 16 && SCRIPT_ALERT_MODES.includes(row.mode) && typeof row.enabled === "boolean") rows.set(row.condition, { condition: row.condition, enabled: row.enabled, mode: row.mode, status: row.status === "triggered" ? "triggered" : "armed", createdAt: timestamp(row.createdAt) ? row.createdAt : now(), triggeredAt: timestamp(row.triggeredAt) ? row.triggeredAt : null, firedBar: timestamp(row.firedBar) ? row.firedBar : null });
  const list = /* @__PURE__ */ __name(() => [...rows.values()].map((r) => ({ ...r })), "list");
  return {
    list,
    configure(condition, { enabled = true, mode = "once_per_bar_close" } = {}) {
      if (!Number.isInteger(condition) || condition < 0 || condition >= 16 || typeof enabled !== "boolean" || !SCRIPT_ALERT_MODES.includes(mode)) throw TypeError("Invalid script alert condition/mode");
      const old = rows.get(condition);
      rows.set(condition, { condition, enabled, mode, status: "armed", createdAt: old?.createdAt ?? now(), triggeredAt: null, firedBar: old?.firedBar ?? null });
      if (snapshot) {
        const { data, result } = snapshot, i = mode === "once_per_bar" ? data.length - 1 : data.length - 2;
        if (i >= 0) states.set(condition, { time: data.times[i], value: !!result.conditions[condition]?.[i] });
      }
      changed();
      return list().find((r) => r.condition === condition);
    },
    reset() {
      baseline = null;
      snapshot = null;
      lastLive = -Infinity;
      live.clear();
      states.clear();
    },
    observe(event) {
      if (event?.source !== "live" || !Number.isSafeInteger(event.time) || event.time < lastLive) return;
      lastLive = event.time;
      live.add(event.time);
      if (live.size > 32) live.delete(live.values().next().value);
    },
    evaluate(data, result) {
      const n = data.length;
      if (!n) return [];
      const latest = data.times[n - 1], fired = [];
      for (const row of rows.values()) {
        const def = result.alertDefs?.[row.condition];
        if (!def) continue;
        const close = row.mode !== "once_per_bar", last = close ? n - 2 : n - 1;
        let prior = states.get(row.condition);
        if (last < 0) continue;
        if (baseline === null || !prior) {
          states.set(row.condition, { time: data.times[last], value: !!result.conditions[row.condition]?.[last] });
          continue;
        }
        for (let i = 0; i <= last; i++) {
          const time = data.times[i];
          if (time < prior.time || close && time === prior.time) continue;
          const value = !!result.conditions[row.condition]?.[i], authorized = live.has(data.times[close ? i + 1 : i]);
          if (authorized && row.enabled && row.status === "armed" && value && (!prior.value || def.direct && time > prior.time) && (row.firedBar === null || time > row.firedBar)) {
            row.firedBar = time;
            row.triggeredAt = now();
            if (row.mode === "once") row.status = "triggered";
            fired.push({ ...row, title: def.title, message: def.message });
          }
          prior = { time, value };
          states.set(row.condition, prior);
        }
      }
      snapshot = { data, result };
      baseline = latest;
      for (const t of live) if (t < latest) live.delete(t);
      if (fired.length) {
        changed();
        for (const row of fired) notify(row);
      }
      return fired;
    }
  };
}
__name(createScriptAlerts, "createScriptAlerts");

// src/script-realtime.mjs
function realtimeBindings(saved, fail, charge) {
  const records = /* @__PURE__ */ new Map();
  let cells = 0;
  if (saved !== void 0) {
    if (!saved || saved.version !== 1 || !Array.isArray(saved.records) || saved.records.length > 5e3) fail("REALTIME_STATE", "Invalid intrabar state");
    for (const r of saved.records) {
      if (!r || !Number.isFinite(r.time) || !r.values || Array.isArray(r.values) || typeof r.values !== "object") fail("REALTIME_STATE", "Invalid intrabar record");
      const values = /* @__PURE__ */ Object.create(null);
      for (const [key, v] of Object.entries(r.values)) {
        if (!/^root(?:\/\d+)*:[A-Za-z_][A-Za-z0-9_]*$/.test(key) || ["__proto__", "constructor", "prototype"].includes(key)) fail("REALTIME_STATE", "Invalid intrabar binding");
        values[key] = v;
        if (++cells > 2e5) fail("LIMIT_REALTIME", "Intrabar snapshot budget exceeded");
      }
      records.set(r.time, { time: r.time, values });
    }
  }
  return { read: /* @__PURE__ */ __name((time, key) => records.get(time)?.values[key], "read"), has: /* @__PURE__ */ __name((time, key) => Object.hasOwn(records.get(time)?.values || {}, key), "has"), put(time, values) {
    const old = records.get(time);
    cells -= old ? Object.keys(old.values).length : 0;
    cells += Object.keys(values).length;
    if (cells > 2e5) fail("LIMIT_REALTIME", "Intrabar snapshot budget exceeded");
    records.set(time, { time, values });
  }, snapshot(times) {
    const valid = new Set(times);
    return { version: 1, records: [...records.values()].filter((r) => valid.has(r.time)).sort((a, b) => a.time - b.time).map((r) => ({ time: r.time, values: { ...r.values } })) };
  } };
}
__name(realtimeBindings, "realtimeBindings");

// src/script-strategy.mjs
function createScriptStrategy(data, settings, fail, charge) {
  const initial = settings.initial_capital ?? 1e4, type = settings.default_qty_type ?? "fixed", qtyValue = settings.default_qty_value ?? 1, commission = settings.commission_type ?? "percent", fee = settings.commission_value ?? 0, pyramiding = settings.pyramiding ?? 0;
  if (!Number.isFinite(initial) || initial <= 0 || !["fixed", "cash", "percent_of_equity"].includes(type) || !Number.isFinite(qtyValue) || qtyValue <= 0 || !["percent", "cash_per_order"].includes(commission) || !Number.isFinite(fee) || fee < 0 || commission === "percent" && fee > 100 || !Number.isInteger(pyramiding) || pyramiding < 0 || pyramiding > 10) fail("STRATEGY", "Invalid strategy capital, sizing, commission or pyramiding");
  let cash = initial, current = -1, commissionPaid = 0, fills = 0;
  const lots = [], pending = /* @__PURE__ */ new Map(), trades = [], events = [], equity = [], history = { position_size: [], equity: [], netprofit: [] }, tick = data.tickSize ?? 0.01;
  const price = /* @__PURE__ */ __name((i, k) => data.bars[i * 5 + k], "price"), mark = /* @__PURE__ */ __name((p) => cash + lots.reduce((s, l) => s + l.sign * l.quantity * (p - l.entryPrice), 0), "mark"), cost = /* @__PURE__ */ __name((notional) => commission === "percent" ? Math.abs(notional) * fee / 100 : fee, "cost");
  function checkFill() {
    charge();
    if (++fills > 1e4 || trades.length >= 5e3) fail("LIMIT_TRADES", "Strategy limit: 5000 closed trades / 10000 fills");
  }
  __name(checkFill, "checkFill");
  function exit(selected, p, reason, feeOverride) {
    if (!selected.length) return;
    if (trades.length + selected.length > 5e3) fail("LIMIT_TRADES", "At most5000 closed trades");
    checkFill();
    const total = selected.reduce((s, l) => s + l.quantity, 0), allFee = feeOverride ?? cost(total * p);
    cash -= allFee;
    commissionPaid += allFee;
    for (const l of selected) {
      const exitFee = allFee * l.quantity / total, pnl = l.sign * l.quantity * (p - l.entryPrice) - l.entryFee - exitFee;
      cash += l.sign * l.quantity * (p - l.entryPrice);
      trades.push({ ...l, side: l.sign === 1 ? "long" : "short", exitTime: data.times[current], exitIndex: current, exitPrice: p, exitFee, fees: l.entryFee + exitFee, pnl, returnPercent: 100 * pnl / (l.entryPrice * l.quantity), reason });
      lots.splice(lots.indexOf(l), 1);
      events.push({ time: data.times[current], price: p, index: current, side: l.sign === 1 ? "sell" : "buy", action: l.sign === 1 ? "多出" : "空出" });
    }
  }
  __name(exit, "exit");
  function enter(o, p) {
    const opposite = lots.filter((l) => l.sign !== o.direction);
    exit(opposite, p, "reverse");
    if (lots.length >= Math.max(1, pyramiding)) return;
    const quantity = o.qty ?? (type === "fixed" ? qtyValue : type === "cash" ? qtyValue / p : Math.max(0, mark(p)) * qtyValue / 100 / p);
    if (!Number.isFinite(quantity) || quantity <= 0) fail("STRATEGY", "Invalid/nonpositive order quantity");
    checkFill();
    const entryFee = cost(quantity * p);
    cash -= entryFee;
    commissionPaid += entryFee;
    lots.push({ id: o.id, sign: o.direction, quantity, entryTime: data.times[current], entryIndex: current, entryPrice: p, entryFee });
    events.push({ time: data.times[current], price: p, index: current, side: o.direction === 1 ? "buy" : "sell", action: o.direction === 1 ? "多入" : "空入" });
  }
  __name(enter, "enter");
  function entryPrice(o, open, high, low) {
    if (o.stop !== void 0 && !o.activated) {
      const hit = o.direction === 1 ? high >= o.stop : low <= o.stop;
      if (!hit) return null;
      if (o.limit !== void 0) {
        o.activated = true;
        return null;
      }
      return o.direction === 1 ? Math.max(open, o.stop) : Math.min(open, o.stop);
    }
    if (o.limit !== void 0) return o.direction === 1 ? low <= o.limit ? Math.min(open, o.limit) : null : high >= o.limit ? Math.max(open, o.limit) : null;
    return open;
  }
  __name(entryPrice, "entryPrice");
  return {
    read(name, i = current) {
      return history[name]?.[i] ?? NaN;
    },
    order(kind, args) {
      charge();
      if (pending.size >= 64 && !pending.has(kind + ":" + args.id)) fail("LIMIT_ORDERS", "At most64 pending orders");
      const o = { ...args, kind, at: current };
      if (typeof o.id !== "string" || !o.id || o.id.length > 80 || o.from_entry !== void 0 && typeof o.from_entry !== "string") fail("STRATEGY", "Order ids must be bounded text");
      for (const k of ["qty", "limit", "stop", "profit", "loss"]) if (o[k] !== void 0 && (!Number.isFinite(o[k]) || o[k] <= 0)) fail("STRATEGY", "Order " + k + " must be positive finite");
      if (kind === "entry" && ![1, -1].includes(o.direction)) fail("STRATEGY", "Use strategy.long/short");
      if (kind === "exit" && ![o.limit, o.stop, o.profit, o.loss].some(Number.isFinite)) fail("STRATEGY", "exit requires stop, limit, profit or loss");
      pending.set(kind + ":" + o.id, o);
    },
    begin(i) {
      current = i;
      const open = price(i, 0), high = price(i, 1), low = price(i, 2);
      for (const [key, o] of [...pending]) {
        charge();
        if (o.at >= i || o.kind !== "entry") continue;
        const p = entryPrice(o, open, high, low);
        if (p !== null) {
          enter(o, p);
          pending.delete(key);
        }
      }
      for (const [key, o] of [...pending]) {
        charge();
        if (o.at >= i || o.kind === "entry") continue;
        const selected = lots.filter((l) => o.kind === "close_all" || o.kind === "exit" && o.from_entry === void 0 || l.id === (o.from_entry ?? o.id));
        if (o.kind === "close" || o.kind === "close_all") {
          exit(selected, open, "signal");
          pending.delete(key);
          continue;
        }
        const groups = /* @__PURE__ */ new Map();
        let totalQuantity = 0, totalNotional = 0;
        for (const l of selected) {
          const stop = o.stop ?? (o.loss !== void 0 ? l.entryPrice - l.sign * o.loss * tick : void 0), limit = o.limit ?? (o.profit !== void 0 ? l.entryPrice + l.sign * o.profit * tick : void 0), stopHit = stop !== void 0 && (l.sign === 1 ? low <= stop : high >= stop), limitHit = limit !== void 0 && (l.sign === 1 ? high >= limit : low <= limit);
          if (!stopHit && !limitHit) continue;
          const reason = stopHit ? "stop" : "limit", p = stopHit ? l.sign === 1 ? Math.min(open, stop) : Math.max(open, stop) : l.sign === 1 ? Math.max(open, limit) : Math.min(open, limit), key2 = p + ":" + reason, g = groups.get(key2) || { lots: [], price: p, reason };
          g.lots.push(l);
          groups.set(key2, g);
          totalQuantity += l.quantity;
          totalNotional += l.quantity * p;
        }
        const allFee = cost(totalNotional);
        for (const g of groups.values()) {
          const part = commission === "percent" ? g.lots.reduce((s, l) => s + l.quantity * g.price, 0) / totalNotional : g.lots.reduce((s, l) => s + l.quantity, 0) / totalQuantity;
          exit(g.lots, g.price, g.reason, allFee * part);
        }
        if (groups.size && !selected.some((l) => lots.includes(l))) pending.delete(key);
      }
      history.position_size[i] = lots.reduce((s, l) => s + l.sign * l.quantity, 0);
      history.equity[i] = mark(price(i, 3));
      history.netprofit[i] = cash - initial;
    },
    end() {
      const value = mark(price(current, 3));
      if (!Number.isFinite(value)) fail("STRATEGY", "Strategy arithmetic overflow");
      equity.push({ time: data.times[current], equity: value });
    },
    result() {
      const intervalMs = data.intervalMs || 6e4, stats = backtestStats(equity, trades, initial, intervalMs);
      Object.assign(stats, { averageTrade: trades.length ? trades.reduce((s, t) => s + t.pnl, 0) / trades.length : 0, largestWin: Math.max(0, ...trades.map((t) => t.pnl)), largestLoss: Math.min(0, ...trades.map((t) => t.pnl)), commissionPaid });
      return { strategy: settings.name, params: {}, initialCapital: initial, intervalMs, fees: commission === "percent" ? fee / 100 : 0, slippage: 0, size: qtyValue, trades, equity, events, stats, commission: { type: commission, value: fee, paid: commissionPaid }, openPositions: lots.map((l) => ({ ...l })), assumptions: { fill: "next bar open; resting stop/limit; stop before target on ambiguous bar", liquidateAtEnd: false, pyramiding, capitalConstraints: false, shortBorrowCosts: false, stopLimit: "activation then limit eligible from following bar" } };
    }
  };
}
__name(createScriptStrategy, "createScriptStrategy");

// src/script-security.mjs
function chartInterval(data) {
  if (Number.isSafeInteger(data.intervalMs) && data.intervalMs > 0) return data.intervalMs;
  let gcd = 0;
  const euclid = /* @__PURE__ */ __name((a, b) => {
    while (b) {
      const next = a % b;
      a = b;
      b = next;
    }
    return a;
  }, "euclid");
  for (let i = 1; i < data.length; i++) {
    const d = data.times[i] - data.times[i - 1];
    if (d > 0 && Number.isSafeInteger(d)) gcd = euclid(gcd, d);
  }
  return gcd || 6e4;
}
__name(chartInterval, "chartInterval");
function securityResolution(value, base, fail) {
  let interval, offset = 0;
  if (typeof value !== "string") return fail("SECURITY_TIMEFRAME", "Timeframe must be a minute string, D or W");
  const m = /^(\d+)?([DW])?$/.exec(value);
  if (!m || !m[1] && !m[2]) return fail("SECURITY_TIMEFRAME", "Use minute strings, D or W");
  const n = Number(m[1] || 1);
  interval = n * (m[2] === "W" ? 6048e5 : m[2] === "D" ? 864e5 : 6e4);
  if (m[2] === "W") offset = 3456e5;
  if (!Number.isSafeInteger(interval) || n < 1 || interval < base || interval % base) return fail("SECURITY_TIMEFRAME", "HTF must be >= chart timeframe and an integer multiple");
  return { interval, offset, key: interval + ":" + offset, base, fail };
}
__name(securityResolution, "securityResolution");
function aggregateSecurity(data, resolution, charge = () => {
}) {
  const { interval, offset } = resolution, times = [], values = [], ends = [];
  let bucket = -Infinity;
  for (let i = 0; i < data.length; i++) {
    charge();
    const time = data.times[i], start = Math.floor((time - offset) / interval) * interval + offset, j = i * 5;
    if ((time - start) % resolution.base !== 0 || time + resolution.base > start + interval) resolution.fail("SECURITY_ALIGNMENT", "Source bars must align with UTC HTF boundaries; straddling bars cannot be split");
    if (start !== bucket) {
      bucket = start;
      times.push(start);
      ends.push(start + interval);
      values.push(...data.bars.subarray(j, j + 5));
    } else {
      const k = values.length - 5;
      values[k + 1] = Math.max(values[k + 1], data.bars[j + 1]);
      values[k + 2] = Math.min(values[k + 2], data.bars[j + 2]);
      values[k + 3] = data.bars[j + 3];
      values[k + 4] += data.bars[j + 4];
    }
  }
  return { length: times.length, bars: Float64Array.from(values), times: Float64Array.from(times), ends: Float64Array.from(ends), intervalMs: interval, volumeBasis: data.volumeBasis, symbol: data.symbol };
}
__name(aggregateSecurity, "aggregateSecurity");
function securityIndex(data, aggregated, resolution, index, lookahead, gaps) {
  const time = data.times[index], a = aggregated;
  let lo = 0, hi = a.length;
  while (lo < hi) {
    const mid = lo + hi >> 1, edge = lookahead ? a.times[mid] : a.ends[mid];
    if (edge <= time) lo = mid + 1;
    else hi = mid;
  }
  const k = lo - 1;
  if (k < 0) return -1;
  const boundary = lookahead ? a.times[k] : a.ends[k];
  if (gaps && time !== boundary) return -1;
  if (lookahead && time >= a.ends[k]) return -1;
  return k;
}
__name(securityIndex, "securityIndex");

// src/script-engine.mjs
var offsets = { open: 0, high: 1, low: 2, close: 3, volume: 4 };
var truth = /* @__PURE__ */ __name((x) => typeof x === "boolean" ? x : typeof x === "number" && Number.isFinite(x) && x !== 0, "truth");
function runScript(program, data, inputs = {}, options = {}) {
  if (!isProgram(program)) throw new ScriptError("PROGRAM", "Use compileScript() before execution");
  const { length, bars, times } = data;
  if (!Number.isInteger(length) || length < 0 || length > LIMITS.bars || !(bars instanceof Float64Array) || bars.length !== length * 5 || !(times instanceof Float64Array) || times.length !== length) throw new ScriptError("LIMIT_BARS", "Expected at most " + LIMITS.bars + " packed bars");
  if (!inputs || typeof inputs !== "object" || Array.isArray(inputs) || Object.keys(inputs).some((k) => !/^input_\d+$/.test(k))) throw new ScriptError("INPUT", "Unknown inputs");
  const now = options.now || (() => performance.now()), started = options.budget?.started ?? now(), budget = options.budget || { ops: 0, costs: /* @__PURE__ */ new Map(), started, contexts: /* @__PURE__ */ new Set(), ta: /* @__PURE__ */ new Set(), history: /* @__PURE__ */ new Set(), slots: 0 }, securityCache = /* @__PURE__ */ new Map(), securityValues = /* @__PURE__ */ new Map(), requestedValues = [], vars = /* @__PURE__ */ new Map(), locals = /* @__PURE__ */ new Map(), histories = /* @__PURE__ */ new Map(), states = /* @__PURE__ */ new Map(), plotValues = program.plots.map(() => new Array(length).fill(NaN)), plotOptions = program.plots.map(() => ({})), fills = [], backgrounds = [], marks = [], markValues = program.marks.map(() => new Array(length).fill(NaN)), markStyles = [], alertDefs = [], conditions = program.alerts.map(() => new Array(length).fill(false)), inputDefs = [];
  let ops = 0, perBar = 0, depth = 0, current = 0, localSlots = 0, iterations = 0;
  const loopScopes = [];
  const fail = /* @__PURE__ */ __name((code, msg, n) => {
    throw new ScriptError(code, msg, n);
  }, "fail"), charge = /* @__PURE__ */ __name((n) => {
    const key = times[current], cost = (budget.costs.get(key) || 0) + 1;
    budget.costs.set(key, cost);
    ops++;
    if (++budget.ops > LIMITS.totalOps || cost > LIMITS.opsPerBar || ++perBar > LIMITS.opsPerBar) fail("LIMIT_OPS", "Operation budget exceeded", n);
    if ((ops & 63) === 0 && now() - started > LIMITS.ms) fail("LIMIT_TIME", "Execution deadline exceeded", n);
  }, "charge"), number = /* @__PURE__ */ __name((v, n) => {
    if (typeof v !== "number") fail("TYPE", "Expected a numeric series", n);
    return v;
  }, "number"), integer = /* @__PURE__ */ __name((v, n, max = LIMITS.lookback, min = 0) => {
    if (!Number.isInteger(v) || v < min || v > max) fail("LIMIT_LOOKBACK", "Expected integer " + min + "…" + max, n);
    return v;
  }, "integer"), getVar = /* @__PURE__ */ __name((name, path) => {
    const loop = loopScopes.findLast((s) => s.path === path && s.has(name));
    if (loop) return loop.get(name);
    const scope = locals.get(path);
    return scope?.declared?.has(name) ? scope.get(name) : scope?.get(name) || vars.get(name);
  }, "getVar");
  const read = /* @__PURE__ */ __name((name, i) => {
    if (i < 0 || i >= length) return NaN;
    if (name in offsets) return bars[i * 5 + offsets[name]];
    if (name === "bar_index") return i;
    if (name === "time") return times[i];
    const h = bars[i * 5 + 1], l = bars[i * 5 + 2], c = bars[i * 5 + 3];
    return name === "hl2" ? (h + l) / 2 : name === "hlc3" ? (h + l + c) / 3 : (bars[i * 5] + h + l + c) / 4;
  }, "read");
  function value(n, i = current, path = "root") {
    charge(n);
    if (++depth > LIMITS.nesting) fail("LIMIT_DEPTH", "Evaluation nesting exceeded", n);
    let v;
    switch (n.type) {
      case "literal":
        v = n.value;
        break;
      case "field":
        if (!collections) fail("TYPE", "Fields require a declared UDT", n);
        v = collections.fieldGet(value(n.target, i, path), n.field, n);
        break;
      case "method":
        v = method(n, i, path);
        break;
      case "tuple":
        v = n.items.map((a) => value(a, i, path));
        break;
      case "ref":
        if (n.name.startsWith("strategy.")) {
          v = broker ? broker.read(n.name.slice(9), i) : NaN;
          break;
        }
        v = n.name === "na" ? NaN : n.name === "true" ? true : n.name === "false" ? false : SOURCES.includes(n.name) ? read(n.name, i) : getVar(n.name, path)?.values[i] ?? NaN;
        break;
      case "history": {
        const k = integer(value(n.offset, i, path), n);
        if (n.value.type === "ref") v = i - k < 0 ? NaN : value(n.value, i - k, path);
        else {
          const key = path + ":" + n.id;
          let history = histories.get(key);
          if (!history) {
            budget.history.add((options.context || "root") + ":" + key);
            if (budget.history.size > LIMITS.historySeries) fail("LIMIT_HISTORY", "Too many expression history series", n);
            history = [];
            histories.set(key, history);
          }
          if (i === current && !Object.hasOwn(history, i)) history[i] = value(n.value, i, path);
          v = i - k < 0 ? NaN : history[i - k] ?? NaN;
        }
        break;
      }
      case "unary": {
        const x = value(n.value, i, path);
        v = ["!", "not"].includes(n.op) ? !truth(x) : n.op === "-" ? -number(x, n) : +number(x, n);
        break;
      }
      case "ternary":
        v = value(truth(value(n.test, i, path)) ? n.yes : n.no, i, path);
        break;
      case "binary": {
        const a = value(n.left, i, path);
        if (["and", "&&"].includes(n.op)) {
          v = truth(a) && truth(value(n.right, i, path));
          break;
        }
        if (["or", "||"].includes(n.op)) {
          v = truth(a) || truth(value(n.right, i, path));
          break;
        }
        const b = value(n.right, i, path);
        if (["==", "!="].includes(n.op)) {
          if ((typeof a === "object" || typeof b === "object") && !(collections?.owns(a) || collections?.owns(b))) fail("TYPE", "No object coercion", n);
          v = Number.isNaN(a) || Number.isNaN(b) ? false : n.op === "==" ? a === b : a !== b;
          break;
        }
        if (n.op === "+" && typeof a === "string" && typeof b === "string") {
          v = a + b;
          if (v.length > LIMITS.string) fail("LIMIT_STRING", "String result too long", n);
          break;
        }
        number(a, n);
        number(b, n);
        switch (n.op) {
          case "+":
            v = a + b;
            break;
          case "-":
            v = a - b;
            break;
          case "*":
            v = a * b;
            break;
          case "/":
            v = b === 0 ? NaN : a / b;
            break;
          case "%":
            v = b === 0 ? NaN : a % b;
            break;
          case "<":
            v = a < b;
            break;
          case ">":
            v = a > b;
            break;
          case "<=":
            v = a <= b;
            break;
          case ">=":
            v = a >= b;
            break;
        }
        break;
      }
      case "call":
        v = call(n, i, path);
        break;
      default:
        fail("AST", "Unsupported expression", n);
    }
    depth--;
    return typeof v === "number" && !Number.isFinite(v) ? NaN : v;
  }
  __name(value, "value");
  const constant = /* @__PURE__ */ __name((node, defaultValue) => {
    if (!node) return defaultValue;
    if (node.type === "literal") return node.value;
    if (node.type === "tuple") return node.items.map((n) => constant(n));
    if (node.type === "call" && ["color.rgb", "color.new"].includes(node.name)) {
      const args = node.args.map((n) => constant(n));
      if (node.name === "color.rgb") {
        const [a, b, c2, t2 = 0] = args;
        if (![a, b, c2].every((v) => Number.isFinite(v) && v >= 0 && v <= 255) || !Number.isFinite(t2) || t2 < 0 || t2 > 100) fail("COLOR", "Invalid constant RGB", node);
        return "#" + [a, b, c2].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("") + (t2 ? Math.round(255 * (1 - t2 / 100)).toString(16).padStart(2, "0") : "");
      }
      const [c, t] = args;
      if (typeof c !== "string" || !/^#[a-f0-9]{6}$/i.test(c) || !Number.isFinite(t) || t < 0 || t > 100) fail("COLOR", "Invalid constant color.new", node);
      return c + Math.round(255 * (1 - t / 100)).toString(16).padStart(2, "0");
    }
    if (node.type === "ref" && ["true", "false"].includes(node.name)) return node.name === "true";
    if (node.type === "ref" && SOURCES.includes(node.name)) return node.name;
    fail("CONSTANT", "Expected constant metadata", node);
  }, "constant");
  const config = program.strategy;
  const strategySettings = config && { name: program.name, initial_capital: constant(config.named.initial_capital || config.args[1], 1e4), ...Object.fromEntries(Object.entries(config.named).map(([k, n]) => [k, constant(n)])) };
  const intrabar = program.body.some((n) => JSON.stringify(n).includes('"intrabar":true')) ? realtimeBindings(options.realtimeState, fail, charge) : null, loadedIntrabar = /* @__PURE__ */ new Set();
  const collections = program.compatRuntime?.create?.(program, data, fail, charge, budget);
  const broker = config ? createScriptStrategy(data, strategySettings, (code, msg) => fail(code, msg, config), () => charge(config)) : null;
  for (const [k, n] of program.alerts.entries()) {
    const direct = n.name === "alert", title = direct ? "alert() " + (k + 1) : constant(n.named.title || n.args[1], "Condition " + (k + 1)), message = constant(n.named.message || n.args[direct ? 0 : 2], title), freq = direct ? constant(n.named.freq || n.args[1], "once_per_bar_close") : "once_per_bar_close";
    if (typeof title !== "string" || typeof message !== "string" || !["once_per_bar_close", "once_per_bar", "once"].includes(freq)) fail("ALERT", "Alert text/frequency must be constants", n);
    alertDefs[k] = { title, message, freq, direct };
  }
  function method(n, i, path) {
    if (!collections) fail("METHOD", "Methods need Pine COMPAT", n);
    const target = value(n.target, i, path), kind = collections.kindOf(target), candidates = (program.methods || []).filter((m) => m.name === n.name && (m.type === kind || m.type === "float" && ["int", "float"].includes(kind) || m.type.startsWith(kind + "<")));
    if (candidates.length > 1) fail("METHOD", "Ambiguous method overload " + n.name, n);
    if (candidates.length) {
      collections.validateType(candidates[0].type, target, n);
      const def = program.functions.get(candidates[0].fn), args = [{ type: "literal", value: target, line: n.line, col: n.col }];
      for (let k = 1; k < def.params.length; k++) {
        const named = n.named[def.params[k]], pos = n.args[k - 1];
        if (named && pos) fail("ARGUMENT", "Duplicate method argument", n);
        if (!named && !pos) fail("ARGUMENT", "Missing method argument " + def.params[k], n);
        const expr = named || pos, checked = value(expr, i, path);
        collections.validateType(candidates[0].params[k].type, checked, n);
        args.push({ type: "literal", value: checked, line: n.line, col: n.col });
      }
      if (n.args.length > def.params.length - 1 || Object.keys(n.named).some((k) => !def.params.slice(1).includes(k))) fail("ARGUMENT", "Unknown method argument", n);
      return call({ ...n, name: def.name, args, named: {} }, i, path);
    }
    if (program.types?.has(kind) && n.name === "copy") {
      if (n.args.length || Object.keys(n.named).length) fail("ARGUMENT", "copy() takes no arguments", n);
      return collections.copyUDT(target, n);
    }
    const namespace = kind === "string" ? "str" : kind, name = namespace + "." + n.name;
    if (!program.compatRuntime?.accepts(name) && !collections.has(name)) fail("METHOD", "Unknown " + (kind || "na") + " method " + n.name, n);
    if (Object.keys(n.named).length) fail("ARGUMENT", "Built-in method form uses positional arguments", n);
    if (n.name === "new" || n.name.startsWith("new_")) fail("METHOD", "Use namespace constructors", n);
    return call({ ...n, name, args: [{ type: "literal", value: target, line: n.line, col: n.col }, ...n.args] }, i, path);
  }
  __name(method, "method");
  function call(n, i, path) {
    if (n.libraryCode && /^(?:label|line|box|table)\.(?:new|set_\w+|delete|cell|cell_set_\w+)$/.test(n.name)) fail("LIBRARY_OUTPUT", "Local libraries cannot mutate drawing objects", n);
    const fn = program.functions.get(n.name);
    if (fn) {
      if (n.args.length !== fn.params.length || Object.keys(n.named).length) fail("ARGUMENT", "Function argument count", n);
      const key = path + "/" + n.id;
      let scope = locals.get(key);
      if (!scope) {
        const slots = Math.max(1, (/* @__PURE__ */ new Set([...fn.params, ...fn.locals])).size);
        localSlots += slots;
        budget.slots += slots;
        if (budget.slots > LIMITS.variables) fail("LIMIT_VARIABLES", "Combined security/function bindings exceeded", n);
        if (localSlots > LIMITS.variables) fail("LIMIT_VARIABLES", "Too many function series", n);
        scope = /* @__PURE__ */ new Map();
        scope.returns = [];
        scope.declared = /* @__PURE__ */ new Set([...fn.params, ...fn.locals]);
        locals.set(key, scope);
        if (localSlots + vars.size > LIMITS.variables) fail("LIMIT_VARIABLES", "Too many function series", n);
      }
      if (Object.hasOwn(scope.returns, i) && !(i === current && loopScopes.length)) return scope.returns[i];
      if (i < current) return NaN;
      const args = n.args.map((a) => value(a, i, path));
      fn.params.forEach((name, k) => {
        if (!scope.has(name)) scope.set(name, { values: [] });
        scope.get(name).values[i] = args[k];
      });
      for (const entry of scope.values()) if (entry.persistent && !Object.hasOwn(entry.values, i)) entry.values[i] = entry.last ?? entry.values[i - 1] ?? NaN;
      let result;
      if (fn.block) {
        statements(fn.body.slice(0, -1), key);
        result = value(fn.body.at(-1).value, i, key);
      } else result = value(fn.body, i, key);
      for (const entry of scope.values()) if (entry.persistent) entry.last = entry.values[i];
      scope.returns[i] = result;
      return result;
    }
    const arg = /* @__PURE__ */ __name((k, fallback = NaN) => n.args[k] ? value(n.args[k], i, path) : fallback, "arg"), opt = /* @__PURE__ */ __name((key, fallback) => n.named[key] ? value(n.named[key], i, path) : fallback, "opt");
    if (n.name.endsWith(".new") && program.types?.has(n.name.slice(0, -4))) return collections.construct(n, i, path, value, arg, opt);
    if (program.compatRuntime?.accepts(n.name)) return program.compatRuntime.call(n, i, path, { data, arg, opt, value, read, charge, integer, constant, states, inputDefs, inputs, fail, budget, context: options.context || "root", collections, path });
    if (n.name === "request.security") return requestSecurity(n, i, path);
    if (n.name === "strategy") return NaN;
    if (n.name.startsWith("strategy.")) {
      if (!broker) fail("STRATEGY", "Orders require strategy() declaration", n);
      const kind = n.name.slice(9), args = { id: kind === "close_all" ? "all" : arg(0) };
      if (kind === "entry") args.direction = arg(1);
      const positions = kind === "entry" ? ["qty", "limit", "stop"] : kind === "exit" ? ["from_entry", "stop", "limit", "profit", "loss"] : [];
      const offset = kind === "entry" ? 2 : 1;
      positions.forEach((key, k) => {
        if (n.args[k + offset]) {
          if (n.named[key]) fail("ARGUMENT", "Duplicate order argument " + key, n);
          args[key] = arg(k + offset);
        }
      });
      for (const [key, node] of Object.entries(n.named)) args[key] = value(node, i, path);
      broker.order(kind, args);
      return NaN;
    }
    if (n.name === "indicator") return NaN;
    if (n.name === "na") return Number.isNaN(arg(0));
    if (n.name === "nz") {
      const x = arg(0);
      return Number.isNaN(x) ? arg(1, 0) : x;
    }
    if (n.name.startsWith("input.")) {
      const key = "input_" + n.input, type = n.name.slice(6), defval = constant(n.named.defval || n.args[0], type === "source" ? "close" : void 0), label = constant(n.named.title || n.args[1], key), min = constant(n.named.minval, void 0), max = constant(n.named.maxval, void 0), x = Object.hasOwn(inputs, key) ? inputs[key] : defval;
      if (typeof label !== "string" || label.length > LIMITS.string) fail("INPUT", "Input title must be text", n);
      if (["int", "float"].includes(type)) {
        if (!Number.isFinite(x) || type === "int" && !Number.isInteger(x) || min !== void 0 && x < min || max !== void 0 && x > max) fail("INPUT", "Input " + key + " outside declared range", n);
      } else if (type === "color" ? typeof x !== "string" || !/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(x) : type === "bool" ? typeof x !== "boolean" : type === "string" ? typeof x !== "string" || x.length > LIMITS.string : !["open", "high", "low", "close", "volume"].includes(x)) fail("INPUT", "Invalid " + type + " input", n);
      if (min !== void 0 && !Number.isFinite(min) || max !== void 0 && !Number.isFinite(max) || min !== void 0 && max !== void 0 && min > max) fail("INPUT", "Invalid input bounds", n);
      const step = constant(n.named.step, void 0), choices = constant(n.named.options, void 0);
      if (step !== void 0 && (!Number.isFinite(step) || step <= 0 || typeof x !== "number" || Math.abs((x - (min ?? 0)) / step - Math.round((x - (min ?? 0)) / step)) > 1e-7)) fail("INPUT", "Input step mismatch", n);
      if (choices !== void 0 && (!Array.isArray(choices) || !choices.includes(x))) fail("INPUT", "Input not in options", n);
      inputDefs[n.input] = { key, label, type: type === "int" || type === "float" ? "number" : type === "bool" ? "boolean" : type, default: defval, ...min !== void 0 ? { min } : {}, ...max !== void 0 ? { max } : {}, ...step !== void 0 ? { step } : type === "int" ? { step: 1 } : {} };
      return type === "source" ? read(x, i) : x;
    }
    if (n.name.startsWith("math.")) {
      const a = n.args.map((x) => number(value(x, i, path), n)), name = n.name.slice(5);
      if (!a.length) fail("ARGUMENT", "math function needs numbers", n);
      const fn2 = { abs: Math.abs, min: Math.min, max: Math.max, pow: Math.pow, sqrt: Math.sqrt, log: Math.log, exp: Math.exp, round: Math.round, floor: Math.floor, ceil: Math.ceil, sign: Math.sign, avg: /* @__PURE__ */ __name((...x) => x.reduce((a2, b) => a2 + b, 0) / x.length, "avg"), sum: /* @__PURE__ */ __name((...x) => x.reduce((a2, b) => a2 + b, 0), "sum") }[name];
      return fn2(...a);
    }
    if (n.name === "color.new") {
      const c = arg(0), transp = number(arg(1, 0), n);
      if (typeof c !== "string" || !/^#[0-9a-f]{6}$/i.test(c) || !Number.isFinite(transp) || transp < 0 || transp > 100) fail("COLOR", "Expected constant color and transparency0…100", n);
      return c + Math.round(255 * (1 - transp / 100)).toString(16).padStart(2, "0");
    }
    if (n.name === "plot" || n.name === "hline") {
      const y = number(arg(0), n), title = opt("title", constant(n.args[1], "Plot " + n.plot)), color = opt("color", arg(2, COLORS.blue)), style = n.name === "hline" ? "line" : opt("style", arg(4, "line")), width = n.name === "hline" ? 1 : opt("linewidth", arg(3, 1)), linestyle = opt("linestyle", n.name === "hline" ? arg(3, "solid") : "solid");
      if (typeof title !== "string" || title.length > LIMITS.string || typeof color !== "string" || !/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(color) || !["line", "histogram", "columns", "circles", "area", "stepline"].includes(style) || !Number.isInteger(width) || width < 1 || width > 4 || !["solid", "dashed", "dotted"].includes(linestyle)) fail("PLOT", "Invalid plot metadata", n);
      const old = plotOptions[n.plot];
      const meta = { title, color, style, width, linestyle };
      if (i && old.title && JSON.stringify(meta) !== JSON.stringify(old)) fail("PLOT", "Per-bar plot style/color changes are unsupported", n);
      plotOptions[n.plot] = meta;
      plotValues[n.plot][i] = y;
      return { plot: n.plot };
    }
    if (n.name === "fill") {
      const a = arg(0), b = arg(1), color = opt("color", arg(2, COLORS.blue + "22"));
      if (!a || !b || !Number.isInteger(a.plot) || !Number.isInteger(b.plot) || typeof color !== "string" || !/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(color)) fail("FILL", "fill needs plot/hline handles and color", n);
      if (!i) fills.push({ a: a.plot, b: b.plot, color });
      return NaN;
    }
    if (n.name === "bgcolor") {
      const c = arg(0);
      if (c !== null && !Number.isNaN(c) && (typeof c !== "string" || !/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(c))) fail("COLOR", "Invalid bgcolor", n);
      backgrounds[i] = c;
      return NaN;
    }
    if (n.name === "alertcondition" || n.name === "alert") {
      const k = program.alerts.indexOf(n), direct = n.name === "alert", title = alertDefs[k].title, message = alertDefs[k].message, freq = alertDefs[k].freq;
      if (typeof title !== "string" || typeof message !== "string" || title.length > LIMITS.string || message.length > LIMITS.string || !["once_per_bar_close", "once_per_bar", "once"].includes(freq)) fail("ALERT", "Invalid alert text/frequency", n);
      alertDefs[k] = { title, message, freq, direct };
      conditions[k][i] = direct || truth(arg(0));
      return NaN;
    }
    if (n.name === "plotshape" || n.name === "plotchar") {
      const raw = arg(0), location = opt("location", "abovebar"), style = n.name === "plotchar" ? "char" : opt("style", "triangleup"), color = opt("color", COLORS.blue), size = opt("size", "small"), title = opt("title", n.name), text = opt("text", ""), char = opt("char", "*");
      if (!["abovebar", "belowbar", "top", "bottom", "absolute"].includes(location) || !["triangleup", "triangledown", "circle", "square", "diamond", "xcross", "cross", "arrowup", "arrowdown", "labelup", "labeldown", "char"].includes(style) || !["tiny", "small", "normal", "large"].includes(size) || typeof color !== "string" || !/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(color) || typeof text !== "string" || text.length > 32 || typeof title !== "string" || title.length > LIMITS.string || typeof char !== "string" || !/^[-+*x^v!?A-Za-z0-9]$/.test(char)) fail("MARK", "Invalid shape/character metadata", n);
      const meta = { location, style, color, size, title, text, char };
      if (markStyles[n.mark] && JSON.stringify(meta) !== JSON.stringify(markStyles[n.mark])) fail("MARK", "Mark metadata must stay constant", n);
      markStyles[n.mark] = meta;
      if (location === "absolute" ? Number.isFinite(number(raw, n)) : truth(raw)) {
        if (marks.length >= LIMITS.marks) fail("LIMIT_MARKS", "Too many marks: " + LIMITS.marks, n);
        markValues[n.mark][i] = location === "absolute" ? raw : read(location === "abovebar" ? "high" : "low", i);
        marks.push({ index: i, group: n.mark, value: location === "absolute" ? raw : location === "abovebar" ? read("high", i) : read("low", i) });
      }
      return NaN;
    }
    if (n.name.startsWith("ta.")) return ta(n, i, path, arg);
    fail("CALL", "Unsupported call", n);
  }
  __name(call, "call");
  function requestSecurity(n, i, path) {
    if (program.securityExpression) fail("SECURITY_EXPRESSION", "Nested security contexts are forbidden", n);
    if (n.args.length && ![2, 3].includes(n.args.length) || n.args.length >= 2 && (n.named.timeframe || n.named.expression) || n.args.length === 3 && n.named.symbol) fail("ARGUMENT", "Do not mix/duplicate positional and named security arguments", n);
    const short = n.args.length === 2, symbolNode = n.named.symbol || (short ? null : n.args[0]), tfNode = n.named.timeframe || n.args[short ? 0 : 1], expression = n.named.expression || n.args[short ? 1 : 2];
    if (!tfNode || !expression || n.args.length === 1) fail("ARGUMENT", "security needs (timeframe, expression), (symbol,timeframe,expression), or named equivalents", n);
    const symbol = symbolNode ? value(symbolNode, i, path) : "@chart", tf = value(tfNode, i, path), lookahead = n.named.lookahead ? value(n.named.lookahead, i, path) : "lookahead_off", gaps = n.named.gaps ? value(n.named.gaps, i, path) : "gaps_off";
    if (typeof symbol !== "string" || symbol.length > 256) fail("SECURITY_SYMBOL", "Security symbol must be bounded text", n);
    const resolved = symbol === "@chart" ? data.symbol : symbol;
    if (data.security && !Array.isArray(data.security) || data.security?.length > 2) fail("SECURITY_DATA", "At most2 prepared security contexts", n);
    if (data.security?.some((r) => !r || typeof r.symbol !== "string" || typeof r.resolution !== "string")) fail("SECURITY_DATA", "Invalid prepared security record", n);
    const supplied = data.security?.find((r) => r.symbol === resolved && r.resolution === tf);
    if (options.requests) options.requests.set(resolved + ":" + tf, { symbol: resolved, resolution: tf, from: Math.max(0, data.times[0] - securityResolution(tf, chartInterval(data), (code, msg) => fail(code, msg, n)).interval * 2e3), to: data.times.at(-1) + chartInterval(data) });
    if (data.security && !options.requests && !supplied) fail("SECURITY_CONTEXT", "Hook context was not discovered; use independent security arguments", n);
    if (!options.requests && !supplied && (typeof symbol !== "string" || symbol !== "@chart" && symbol !== data.symbol)) fail("SECURITY_SYMBOL", "other symbols need datafeed support", n);
    if (program.strategy && lookahead === "lookahead_on") fail("STRATEGY_LOOKAHEAD", "Strategies require lookahead_off", n);
    if (!["lookahead_off", "lookahead_on"].includes(lookahead) || !["gaps_off", "gaps_on"].includes(gaps)) fail("ARGUMENT", "Use barmerge lookahead/gaps constants", n);
    const res = securityResolution(tf, chartInterval(data), (code, msg) => fail(code, msg, n)), key = path + ":" + n.id + ":" + resolved + ":" + res.key;
    if (!budget.contexts.has(key)) {
      if (budget.contexts.size >= LIMITS.securityContexts) fail("LIMIT_SECURITY", "At most2 distinct security contexts per script", n);
      budget.contexts.add(key);
    }
    const sourceKey = resolved + ":" + res.key;
    let a = securityCache.get(sourceKey);
    if (!a) {
      a = supplied ? securityPayload(supplied, res, () => charge(n)) : aggregateSecurity(data, res, () => charge(n));
      securityCache.set(sourceKey, a);
    }
    let result = securityValues.get(key);
    if (!result) {
      const child = securityProgram(program, expression);
      result = runScript(child, a, inputs, { now, budget, context: key }).requestedValues;
      securityValues.set(key, result);
    }
    const k = securityIndex(data, a, res, i, lookahead === "lookahead_on", gaps === "gaps_on");
    return k < 0 ? Array.isArray(result[0]) ? result[0].map(() => NaN) : NaN : result[k];
  }
  __name(requestSecurity, "requestSecurity");
  function ta(n, i, path, arg) {
    const name = n.name.slice(3), key = path + ":" + n.id;
    let s = states.get(key);
    if (!s) {
      budget.ta.add((options.context || "root") + ":" + key);
      if (budget.ta.size > LIMITS.taCalls) fail("LIMIT_TA", "Too many ta instances", n);
      s = { last: -1, values: [], packed: new Float64Array(length * 5) };
      states.set(key, s);
    }
    const src = /* @__PURE__ */ __name((j, k = 0) => n.args[k] ? number(value(n.args[k], j, path), n) : read("close", j), "src"), look = /* @__PURE__ */ __name((k) => integer(k, n), "look"), window = /* @__PURE__ */ __name((read2, count, at) => {
      if (at < count - 1) return [];
      const values = [];
      for (let j = at - count + 1; j <= at; j++) {
        charge(n);
        values.push(read2(j));
      }
      return values;
    }, "window");
    if (["highest", "lowest", "change", "cross", "crossover", "crossunder", "rising", "falling", "barssince", "valuewhen", "pivothigh", "pivotlow", "tr"].includes(name)) {
      if (name === "tr") return trueRange({ high: /* @__PURE__ */ __name((j) => read("high", j), "high"), low: /* @__PURE__ */ __name((j) => read("low", j), "low"), close: /* @__PURE__ */ __name((j) => read("close", j), "close") }, i);
      if (name === "change") {
        const lag = look(arg(1, 1));
        const a2 = src(i), b = i >= lag ? src(i - lag) : NaN;
        return name === "roc" ? b ? 100 * (a2 / b - 1) : NaN : a2 - b;
      }
      if (["cross", "crossover", "crossunder"].includes(name)) {
        if (!i) return false;
        const a2 = src(i), b = src(i, 1), pa = src(i - 1), pb = src(i - 1, 1);
        return name === "crossover" ? a2 > b && pa <= pb : name === "crossunder" ? a2 < b && pa >= pb : a2 > b && pa <= pb || a2 < b && pa >= pb;
      }
      if (name === "barssince") {
        if (i < s.last) return s.values[i] ?? NaN;
        for (let j = i === current && loopScopes.length ? i : s.last + 1; j <= i; j++) {
          charge(n);
          s.values[j] = truth(value(n.args[0], j, path)) ? 0 : Number.isFinite(s.values[j - 1]) ? s.values[j - 1] + 1 : NaN;
        }
        s.last = i;
        return s.values[i];
      }
      if (name === "valuewhen") {
        const occurrence = look(arg(2, 0));
        let found = 0;
        for (let j = i; j >= Math.max(0, i - LIMITS.lookback); j--) {
          charge(n);
          if (truth(value(n.args[0], j, path)) && found++ === occurrence) return src(j, 1);
        }
        return NaN;
      }
      if (name === "pivothigh" || name === "pivotlow") {
        const left = look(arg(1, 2)), right = look(arg(2, 2)), j = i - right;
        if (j < left) return NaN;
        const pivot = src(j);
        for (let k = j - left; k <= i; k++) {
          charge(n);
          if (!Number.isFinite(src(k)) || k !== j && (name === "pivothigh" ? src(k) >= pivot : src(k) <= pivot)) return NaN;
        }
        return pivot;
      }
      const count = integer(arg(1), n, LIMITS.lookback, 1), a = window((j) => src(j), count, ["rising", "falling"].includes(name) ? i - 1 : i);
      if (!a.length || a.some((v) => !Number.isFinite(v))) return NaN;
      return name === "highest" ? Math.max(...a) : name === "lowest" ? Math.min(...a) : name === "rising" ? src(i) > Math.max(...a) : src(i) < Math.min(...a);
    }
    const mapping = { sma: "SMA", ema: "EMA", rma: "RMA", wma: "WMA", vwma: "VWMA", hma: "HMA", rsi: "RSI", macd: "MACD", stoch: "STOCH", atr: "ATR", cci: "CCI", mfi: "MFI", obv: "OBV", bb: "BOLL", stdev: "STDDEV", roc: "ROC", mom: "MOM", vwap: "VWAP", supertrend: "SUPER" }, id = mapping[name], periodAt = name === "atr" ? 0 : 1;
    let params = {};
    if (!["obv", "vwap", "macd", "stoch", "supertrend"].includes(name)) params.period = integer(arg(periodAt, 20), n, LIMITS.lookback, 1);
    if (name === "macd") params = { fast: integer(arg(1, 12), n, LIMITS.lookback, 1), slow: integer(arg(2, 26), n, LIMITS.lookback, 1), signal: integer(arg(3, 9), n, LIMITS.lookback, 1) };
    if (name === "bb") params.deviation = arg(2, 2);
    if (name === "stoch") params.period = integer(arg(3, 14), n, LIMITS.lookback, 1);
    if (name === "supertrend") params = { multiplier: arg(0, 3), period: integer(arg(1, 10), n, LIMITS.lookback, 1) };
    if (!isBuiltinIndicator(id)) fail("TA_BUILTIN", "Required built-in is unavailable or replaced: " + id, n);
    if (!s.runner) {
      s.params = JSON.stringify(params);
      s.runner = createIndicatorRunner(id, indicatorParams(indicatorDefinition(id), params));
    } else if (s.params !== JSON.stringify(params)) fail("ARGUMENT", "TA parameters must be constant during a run", n);
    if (i > s.last || i === current && loopScopes.length) {
      const from = i > s.last ? s.last + 1 : i;
      for (let j = from; j <= i; j++) {
        charge(n);
        const original = ["atr", "obv", "supertrend"].includes(name), v = original ? read("close", j) : name === "vwap" && !n.args[0] ? read("hlc3", j) : src(j), high = name === "stoch" ? src(j, 1) : original ? read("high", j) : v, low = name === "stoch" ? src(j, 2) : original ? read("low", j) : v;
        s.packed.set([original ? read("open", j) : v, high, low, v, !original && data.volumeBasis === "quote" ? read("close", j) > 0 ? read("volume", j) / read("close", j) : NaN : read("volume", j)], j * 5);
      }
      s.runner.setData({ bars: s.packed, length: i + 1, time: /* @__PURE__ */ __name((j) => times[j], "time"), volumeBasis: ["atr", "obv", "supertrend"].includes(name) ? data.volumeBasis || "base" : "base" }, Math.max(0, from));
      s.out = s.runner.get();
      s.last = i;
    }
    const out = s.out;
    if (name === "macd") return [out.macd[i], out.signal[i], out.histogram[i]];
    if (name === "bb") return [out.middle[i], out.upper[i], out.lower[i]];
    if (name === "stoch") return out.k[i];
    if (name === "supertrend") return [Number.isFinite(out.up[i]) ? out.up[i] : out.down[i], Number.isFinite(out.up[i]) ? -1 : Number.isFinite(out.down[i]) ? 1 : NaN];
    return out.value[i];
  }
  __name(ta, "ta");
  function statements(rows, path = "root") {
    for (const n of rows) {
      charge(n);
      if (n.type === "function" || n.type === "typeDeclaration") continue;
      if (n.type === "fieldAssign") {
        if (!collections) fail("TYPE", "UDT field assignment unavailable", n);
        collections.fieldSet(value(n.target, current, path), n.field, value(n.value, current, path), n);
        continue;
      }
      if (n.type === "break" || n.type === "continue") return n.type;
      if (n.type === "if") {
        const signal = statements(truth(value(n.test, current, path)) ? n.yes : n.no, path);
        if (signal) return signal;
        continue;
      }
      if (n.type === "for" || n.type === "while") {
        if (loopScopes.length >= LIMITS.loopDepth) fail("LIMIT_LOOP_DEPTH", "Loop nesting exceeded", n);
        const scope = /* @__PURE__ */ new Map();
        let at, until, step;
        let items;
        if (n.type === "for" && n.iterable) {
          if (!collections) fail("TYPE", "for-in requires an array", n);
          items = collections.values(value(n.iterable, current, path), n).slice();
          for (const name of n.names) scope.set(name, { values: [] });
          at = 0;
          until = items.length - 1;
          step = 1;
        } else if (n.type === "for") {
          at = number(value(n.from, current, path), n);
          until = number(value(n.to, current, path), n);
          step = n.step ? number(value(n.step, current, path), n) : 1;
          if (!Number.isSafeInteger(at) || !Number.isSafeInteger(until) || !Number.isSafeInteger(step) || !step) fail("LOOP", "Loop bounds/step must be safe integers; step cannot be zero", n);
          scope.set(n.name, { values: [] });
        }
        scope.path = path;
        loopScopes.push(scope);
        let count = 0;
        try {
          while (n.type === "for" ? step > 0 ? at <= until : at >= until : truth(value(n.test, current, path))) {
            charge(n);
            if (++count > LIMITS.loopIterations || ++iterations > LIMITS.iterationsPerBar) fail("LIMIT_LOOP", "Loop iteration budget exceeded", n);
            if (n.type === "for") {
              if (items) {
                n.names.forEach((name, k) => scope.get(name).values[current] = n.names.length === 2 && k === 0 ? at : items[at]);
              } else scope.get(n.name).values[current] = at;
            }
            const signal = statements(n.body, path);
            if (signal === "break") break;
            if (n.type === "for") at += step;
          }
        } finally {
          loopScopes.pop();
        }
        continue;
      }
      if (n.type === "expression") {
        value(n.value, current, path);
        continue;
      }
      if (n.type === "assign") {
        const target = /* @__PURE__ */ __name((name) => loopScopes.findLast((s) => s.path === path && s.has(name)) || locals.get(path) || vars, "target"), existing = target(n.names[0]).get(n.names[0]);
        const stateKey = path + ":" + n.names[0];
        if (n.intrabar && intrabar?.has(times[current], stateKey) && !loadedIntrabar.has(stateKey)) {
          const store = target(n.names[0]), raw = intrabar.read(times[current], stateKey);
          const decoded = collections ? collections.decode(raw, n, current < length - 1) : raw;
          if (!collections && !["number", "boolean", "string"].includes(typeof decoded)) fail("REALTIME_STATE", "varip must be primitive", n);
          store.set(n.names[0], { ...existing || {}, values: existing?.values || [], persistent: true, intrabar: true, initialized: true, node: n });
          store.get(n.names[0]).values[current] = decoded;
          loadedIntrabar.add(stateKey);
          continue;
        }
        if (n.persistent && existing?.initialized) {
          if (!Object.hasOwn(existing.values, current)) existing.values[current] = existing.values[current - 1] ?? NaN;
          continue;
        }
        if (n.reassign && existing?.intrabar && current < length - 1 && intrabar?.has(times[current], stateKey)) continue;
        if (n.reassign && !existing) fail("BINDING", "Reassignment requires a declared variable", n);
        const v = value(n.value, current, path), list = n.names.length === 1 ? [v] : v;
        if (!Array.isArray(list) || list.length !== n.names.length) fail("TUPLE", "Tuple size does not match bindings", n);
        n.names.forEach((name, k) => {
          const store = target(name);
          let entry = store.get(name);
          if (!entry) {
            if (path === "root" && ++budget.slots > LIMITS.variables) fail("LIMIT_VARIABLES", "Combined security/script bindings exceeded", n);
            if (vars.size + localSlots >= LIMITS.variables) fail("LIMIT_VARIABLES", "Too many combined series bindings", n);
            entry = { values: [], persistent: n.persistent, intrabar: n.intrabar, node: n, initialized: true };
            store.set(name, entry);
          }
          entry.values[current] = list[k];
        });
      }
    }
  }
  __name(statements, "statements");
  for (current = 0; current < length; current++) {
    perBar = 0;
    iterations = 0;
    loadedIntrabar.clear();
    broker?.begin(current);
    for (const v of vars.values()) if (v.persistent) {
      const prior = v.values[current - 1] ?? NaN;
      v.values[current] = v.intrabar && collections ? collections.thaw(prior, v.node) : prior;
    }
    statements(program.body);
    if (intrabar) {
      const values = /* @__PURE__ */ Object.create(null);
      for (const [path, scope] of [["root", vars], ...locals.entries()]) for (const [key, entry] of scope.entries()) if (entry.intrabar) {
        charge(entry.node);
        const v = entry.values[current];
        values[path + ":" + key] = collections ? collections.encode(v, entry.node) : v;
      }
      if (current === length - 1 || intrabar.has(times[current], Object.keys(values)[0])) intrabar.put(times[current], values);
    }
    broker?.end();
    if (program.securityExpression) requestedValues[current] = value(program.securityExpression);
  }
  if ((config || program.hasObjects) && !plotValues.length && !markValues.length) {
    plotValues.push(new Array(length).fill(NaN));
    plotOptions.push({ title: program.name, color: COLORS.blue, style: null });
  }
  if (now() - started > LIMITS.ms) fail("LIMIT_TIME", "Execution deadline exceeded", program.body[0]);
  for (const k of Object.keys(inputs)) if (!inputDefs.some((i) => i.key === k)) fail("INPUT", "Undeclared input " + k, program.body[0]);
  return { plots: plotValues.concat(markValues), styles: plotOptions.concat(markStyles.map((s) => ({ ...s, style: null }))), fills, backgrounds, conditions, alertDefs, marks, markStyles, inputDefs, ops: budget.ops, requestedValues, securityContexts: budget.contexts.size, securityAggregations: securityCache.size, backtest: broker?.result(), ...intrabar ? { realtimeState: intrabar.snapshot(times) } : {}, ...collections && program.hasObjects ? { objects: collections.snapshot(), objectTimes: Array.from(times) } : {} };
}
__name(runScript, "runScript");

// src/script-text-index.mjs
function createScriptTextIndex(rects = [], cell = 64) {
  const buckets = /* @__PURE__ */ new Map(), boxes = [];
  let checks = 0;
  const bounds = /* @__PURE__ */ __name((r) => [Math.floor(r.left / cell), Math.floor(r.right / cell), Math.floor(r.top / cell), Math.floor(r.bottom / cell)], "bounds");
  function add(r) {
    if (![r.left, r.right, r.top, r.bottom].every(Number.isFinite)) return;
    const id = boxes.push(r) - 1, [l, h, t, b] = bounds(r);
    if ((h - l + 1) * (b - t + 1) > 4096) {
      global.push(id);
      return;
    }
    for (let x = l; x <= h; x++) for (let y = t; y <= b; y++) {
      const key = x + ":" + y;
      let a = buckets.get(key);
      if (!a) buckets.set(key, a = []);
      a.push(id);
    }
  }
  __name(add, "add");
  const global = [], overlap = /* @__PURE__ */ __name((r, id) => {
    checks++;
    const b = boxes[id];
    return r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top;
  }, "overlap");
  function intersects(r) {
    for (const id of global) if (overlap(r, id)) return true;
    const [l, h, t, b] = bounds(r);
    if ((h - l + 1) * (b - t + 1) > 4096) return boxes.some((_, id) => overlap(r, id));
    for (let x = l; x <= h; x++) for (let y = t; y <= b; y++) {
      const a = buckets.get(x + ":" + y);
      if (a) {
        for (const id of a) if (overlap(r, id)) return true;
      }
    }
    return false;
  }
  __name(intersects, "intersects");
  for (const r of rects) add(r);
  return { add, intersects, get checks() {
    return checks;
  } };
}
__name(createScriptTextIndex, "createScriptTextIndex");

// src/script-objects.mjs
var overlaps = /* @__PURE__ */ __name((a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top, "overlaps");
var textCache = /* @__PURE__ */ new WeakMap();
var framePlans = /* @__PURE__ */ new WeakMap();
function planKey(v) {
  return [v.objectPhase || "all", v.textRole || "", v.dockTables, v.start, v.end, v.step, v.width, v.top, v.bottom, v.x(v.start), v.x(v.end), v.y(1), v.y(2), v.y(100), ...(v.avoid || []).flatMap((r) => [r.left, r.right, r.top, r.bottom])].join("|");
}
__name(planKey, "planKey");
function textLayout(ctx, o, text, size, maxWidth) {
  let cache = textCache.get(o);
  if (!cache) {
    cache = /* @__PURE__ */ new Map();
    textCache.set(o, cache);
  }
  const key = size + ":" + maxWidth + ":" + text;
  let hit = cache.get(key);
  if (hit) return hit;
  const before = ctx.font;
  ctx.font = size + "px sans-serif";
  const measure = /* @__PURE__ */ __name((t) => ctx.measureText?.(t)?.width ?? t.length * size * 0.6, "measure");
  let display = text;
  if (measure(display) > maxWidth - 12) {
    let lo = 0, hi = display.length;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (measure(text.slice(0, mid) + "…") <= maxWidth - 12) lo = mid;
      else hi = mid - 1;
    }
    display = text.slice(0, lo) + "…";
  }
  hit = { text: display, width: Math.max(14, measure(display) + 12) };
  ctx.font = before;
  cache.set(key, hit);
  return hit;
}
__name(textLayout, "textLayout");
function placeScriptText(ctx, o, text, size, anchor, v) {
  const edge = Math.max(0, v.x(v.start) - v.step / 2), offset = o.yloc === "abovebar" ? -20 : o.yloc === "belowbar" ? 20 : 0;
  for (const cap of [180, 120, 80]) {
    const layout = textLayout(ctx, o, text, size, Math.min(cap, v.width - edge - 12)), height = size + 10;
    for (const dy of [offset, offset - 24, offset + 24, offset - 48, offset + 48]) for (const dx of [0, -v.step, v.step]) {
      const tile = { left: anchor.x + dx - layout.width / 2, right: anchor.x + dx + layout.width / 2, top: anchor.y + dy - height / 2, bottom: anchor.y + dy + height / 2 }, box = { left: tile.left - 4, right: tile.right + 4, top: tile.top - 4, bottom: tile.bottom + 4 };
      if (box.left >= edge && box.right <= v.width && box.top >= v.top && box.bottom <= v.bottom && !(v.blocked ? v.blocked(box) : (v.avoid || []).some((a) => overlaps(box, a)))) return { tile, box, text: layout.text };
    }
  }
  return null;
}
__name(placeScriptText, "placeScriptText");
function paintScriptObjects(result, ctx, v) {
  if (!result.objects?.length) return [];
  const signature = planKey(v), cache = framePlans.get(result), cached = cache?.get(v.objectPhase || "all");
  if (cached?.signature === signature && cached.objects === result.objects) {
    paintPlan(ctx, cached.groups, cached.texts);
    return cached.rects.slice();
  }
  const phase = v.objectPhase || "all", geometry = phase !== "text", textLayer = phase !== "geometry";
  const { x, y, start, end, width, top, bottom } = v, leftEdge = Math.max(0, x(start) - v.step / 2), rects = [], groups = /* @__PURE__ */ new Map(), texts = [], avoid = [...v.avoid || []], times = result.objectTimes || [], last = times.length - 1, index = textLayer ? createScriptTextIndex(avoid) : null;
  const xAt = /* @__PURE__ */ __name((value, xloc) => {
    if (!Number.isFinite(value)) return NaN;
    if (xloc !== "bar_time") return x(value);
    let low = 0, high = times.length;
    while (low < high) {
      const m = low + high >>> 1;
      if (times[m] < value) low = m + 1;
      else high = m;
    }
    if (low === 0) return x(0) + (value - times[0]) / (times[1] - times[0] || 6e4) * v.step;
    if (low > last) return x(last) + (value - times[last]) / (times[last] - times[last - 1] || 6e4) * v.step;
    return x(low - 1) + (value - times[low - 1]) / (times[low] - times[low - 1]) * v.step;
  }, "xAt");
  const free = /* @__PURE__ */ __name((box) => box.left >= leftEdge && box.right <= width && box.top >= top && box.bottom <= bottom && !index.intersects(box), "free");
  const group = /* @__PURE__ */ __name((type, color, lineWidth, style = "solid") => {
    const key = [type, color, lineWidth, style].join("|");
    if (!groups.has(key)) groups.set(key, { type, color, lineWidth, style, items: [] });
    return groups.get(key).items;
  }, "group");
  const textView = { ...v, avoid, blocked: /* @__PURE__ */ __name((box) => index.intersects(box), "blocked") }, priority = /* @__PURE__ */ __name((o) => o.kind === "table" ? 0 : o.kind === "label" ? 1 : 2, "priority"), ordered = textLayer ? result.objects.map((o, i) => ({ o, i })).sort((a, b) => priority(a.o) - priority(b.o) || (a.o.kind === "label" ? b.o.created - a.o.created || b.i - a.i : a.i - b.i)).map((r) => r.o) : result.objects;
  for (const o of ordered) {
    if (o.created > last || v.textRole && v.objectPhase === "text" && o.kind !== v.textRole) continue;
    if (o.kind === "label") {
      if (!textLayer) continue;
      const size = { tiny: 9, small: 10, normal: 12, large: 14, huge: 18, auto: 11 }[o.size] || 11, anchor = { x: xAt(o.x, o.xloc), y: y(o.anchorPrice ?? o.y) };
      if (!Number.isFinite(anchor.x) || !Number.isFinite(anchor.y) || anchor.x < leftEdge - 200 - v.step || anchor.x > width + 200 + v.step || anchor.y < top - 80 || anchor.y > bottom + 80) continue;
      const placed = placeScriptText(ctx, o, o.text, size, anchor, textView);
      if (!placed) continue;
      const box = placed.tile;
      group(o.style === "circle" ? "circle" : o.style === "diamond" ? "diamond" : ["up", "down", "left", "right"].includes(o.style) ? "label_" + o.style : "rect", o.style === "none" ? "#00000000" : o.color, 0).push(box);
      texts.push({ text: placed.text, x: box.left + 6, y: (box.top + box.bottom) / 2, color: o.textcolor, size });
      rects.push({ ...placed.box, kind: "script-object", objectKind: "label", role: "text", layer: "above-price", objectId: o.id, anchor });
      index.add(rects.at(-1));
    } else if (o.kind === "line") {
      if (!geometry) continue;
      let a = { x: xAt(o.x1, o.xloc), y: y(o.y1) }, b = { x: xAt(o.x2, o.xloc), y: y(o.y2) };
      if (![a.x, a.y, b.x, b.y].every(Number.isFinite)) continue;
      const slope = (b.y - a.y) / (b.x - a.x);
      if (b.x !== a.x) {
        if (o.extend === "left" || o.extend === "both") a = { x: leftEdge, y: a.y + (leftEdge - a.x) * slope };
        if (o.extend === "right" || o.extend === "both") b = { x: width, y: b.y + (width - b.x) * slope };
      }
      const box = { left: Math.min(a.x, b.x) - 2, right: Math.max(a.x, b.x) + 2, top: Math.min(a.y, b.y) - 2, bottom: Math.max(a.y, b.y) + 2 };
      if (box.right < 0 || box.left > width || box.bottom < top || box.top > bottom) continue;
      group("line", o.color, o.width, o.style).push({ a, b, arrow: o.style.startsWith("arrow_") ? o.style : null });
      rects.push({ ...box, kind: "script-object", objectKind: "line", role: "geometry", layer: "below-price", objectId: o.id });
    } else if (o.kind === "box") {
      let l = xAt(o.left, o.xloc), r = xAt(o.right, o.xloc), t = y(o.top), b = y(o.bottom);
      if (o.extend === "left" || o.extend === "both") l = leftEdge;
      if (o.extend === "right" || o.extend === "both") r = width;
      const box = { left: Math.min(l, r), right: Math.max(l, r), top: Math.min(t, b), bottom: Math.max(t, b) };
      if (![l, r, t, b].every(Number.isFinite) || box.right < 0 || box.left > width || box.bottom < top || box.top > bottom) continue;
      if (geometry) {
        group("rect", o.bgcolor, 0).push(box);
        group("border", o.border_color, o.border_width, o.border_style).push(box);
        rects.push({ ...box, kind: "script-object", objectKind: "box", role: "geometry", layer: "below-price", objectId: o.id });
      }
      if (textLayer && o.text) {
        const anchor = { x: (box.left + box.right) / 2, y: Math.max(top + 18, box.top + 12) }, placed = placeScriptText(ctx, o, o.text, 11, anchor, textView);
        if (placed) {
          texts.push({ text: placed.text, x: placed.tile.left + 6, y: (placed.tile.top + placed.tile.bottom) / 2, color: o.text_color });
          rects.push({ ...placed.box, kind: "script-object", objectKind: "box", role: "text", layer: "above-price", objectId: o.id, anchor });
          index.add(rects.at(-1));
        }
      }
    } else if (o.kind === "table") {
      if (!textLayer || (v.dockTables ?? width <= 768)) continue;
      const w = Math.min(width - leftEdge - 16, o.columns * 90), h = o.rows * 22;
      if (w < 40 || h > bottom - top - 16) continue;
      const preferred = { left: o.position.endsWith("right") ? width - w - 8 : o.position.endsWith("center") ? (leftEdge + width - w) / 2 : leftEdge + 8, top: o.position.startsWith("bottom") ? bottom - h - 8 : o.position.startsWith("middle") ? (top + bottom - h) / 2 : top + 8 };
      let box;
      for (const p of [preferred, { left: leftEdge + 8, top: top + 88 }, { left: leftEdge + 8, top: bottom - h - 8 }, { left: width - w - 8, top: top + 88 }]) {
        const candidate = { ...p, right: p.left + w, bottom: p.top + h };
        if (free(candidate)) {
          box = candidate;
          break;
        }
      }
      if (!box) continue;
      for (let row = 0; row < o.rows; row++) for (let col = 0; col < o.columns; col++) {
        const c = o.cells[row * o.columns + col];
        if (!c) continue;
        const cell = { left: box.left + col * w / o.columns, right: box.left + (col + 1) * w / o.columns, top: box.top + row * 22, bottom: box.top + (row + 1) * 22 };
        group("rect", c.bgcolor || o.bgcolor, 0).push(cell);
        texts.push({ text: textLayout(ctx, o, c.text || "", 11, w / o.columns).text, x: cell.left + 4, y: cell.top + 11, color: c.color || "#ffffff" });
      }
      rects.push({ ...box, kind: "script-table", objectKind: "table", role: "text", layer: "above-price", objectId: o.id });
      index.add(rects.at(-1));
    }
  }
  const plans = cache || /* @__PURE__ */ new Map();
  plans.set(phase, { signature, objects: result.objects, groups, texts, rects });
  if (!cache) framePlans.set(result, plans);
  paintPlan(ctx, groups, texts);
  return rects.slice();
}
__name(paintScriptObjects, "paintScriptObjects");
function paintPlan(ctx, groups, texts) {
  ctx.font = "11px sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  for (const g of groups.values()) {
    ctx.strokeStyle = ctx.fillStyle = g.color;
    ctx.lineWidth = g.lineWidth;
    ctx.setLineDash(g.style === "dashed" ? [5, 4] : g.style === "dotted" ? [1, 3] : []);
    ctx.beginPath();
    for (const item of g.items) {
      if (g.type === "line") {
        ctx.moveTo(item.a.x, item.a.y);
        ctx.lineTo(item.b.x, item.b.y);
        if (item.arrow) {
          for (const [p, q, show] of [[item.a, item.b, item.arrow !== "arrow_right"], [item.b, item.a, item.arrow !== "arrow_left"]]) if (show) {
            const angle = Math.atan2(p.y - q.y, p.x - q.x);
            ctx.moveTo(p.x - 6 * Math.cos(angle - 0.5), p.y - 6 * Math.sin(angle - 0.5));
            ctx.lineTo(p.x, p.y);
            ctx.lineTo(p.x - 6 * Math.cos(angle + 0.5), p.y - 6 * Math.sin(angle + 0.5));
          }
        }
      } else if (g.type === "circle") {
        const xx = (item.left + item.right) / 2, yy = (item.top + item.bottom) / 2, r = Math.min((item.right - item.left) / 2, 10);
        ctx.moveTo(xx + r, yy);
        ctx.arc(xx, yy, r, 0, Math.PI * 2);
      } else if (g.type === "diamond") {
        const xx = (item.left + item.right) / 2, yy = (item.top + item.bottom) / 2;
        ctx.moveTo(xx, item.top);
        ctx.lineTo(item.right, yy);
        ctx.lineTo(xx, item.bottom);
        ctx.lineTo(item.left, yy);
        ctx.closePath();
      } else {
        ctx.rect(item.left, item.top, item.right - item.left, item.bottom - item.top);
        if (g.type.startsWith("label_")) {
          const xx = (item.left + item.right) / 2, yy = (item.top + item.bottom) / 2, dir = g.type.slice(6);
          ctx.moveTo(xx - 3, dir === "up" ? item.bottom : dir === "down" ? item.top : yy - 3);
          ctx.lineTo(dir === "left" ? item.right + 4 : dir === "right" ? item.left - 4 : xx, dir === "up" ? item.bottom + 4 : dir === "down" ? item.top - 4 : yy);
          ctx.lineTo(xx + 3, dir === "up" ? item.bottom : dir === "down" ? item.top : yy + 3);
          ctx.closePath();
        }
      }
    }
    if (g.type === "line" || g.type === "border") ctx.stroke();
    else ctx.fill();
  }
  const textGroups = /* @__PURE__ */ new Map();
  for (const t of texts) {
    const size = t.size || 11;
    if (!textGroups.has(size)) textGroups.set(size, []);
    textGroups.get(size).push(t);
  }
  let activeSize = 11;
  for (const [size, items] of textGroups) {
    if (size !== activeSize) {
      ctx.font = size + "px sans-serif";
      activeSize = size;
    }
    for (const t of items) {
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
  }
}
__name(paintPlan, "paintPlan");

// src/script-marks.mjs
var textWidths = /* @__PURE__ */ new WeakMap();
function paintScriptMarks(result, ctx, v) {
  if (!result.marks?.length) return [];
  const rects = [], { start, end, x, y, top, bottom, width } = v;
  ctx.setLineDash([]);
  ctx.font = "bold 10px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let k = 0; k < result.markStyles.length; k++) {
    const s = result.markStyles[k];
    if (!s) continue;
    const r = { tiny: 3, small: 5, normal: 7, large: 9 }[s.size];
    let widths = textWidths.get(s);
    if (!widths) {
      widths = new Map([s.text, s.char].filter(Boolean).map((text) => [text, (ctx.measureText?.(text)?.width ?? text.length * 7) / 2 + 1]));
      textWidths.set(s, widths);
    }
    ctx.fillStyle = ctx.strokeStyle = s.color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const labels = [];
    for (const m of result.marks) {
      if (m.group !== k || m.index < start || m.index >= end) continue;
      const xx = x(m.index), yy = s.location === "top" ? top + r + 3 : s.location === "bottom" ? bottom - r - 3 : s.location === "absolute" ? y(m.value) : y(m.value) + (s.location === "abovebar" ? -r - 5 : r + 5);
      if (!Number.isFinite(yy) || yy < top + r || yy > bottom - r || xx < r || xx > width - r) continue;
      const box = { left: xx - r - 2, right: xx + r + 2, top: yy - r - 2, bottom: yy + r + 2, kind: "script-mark" };
      if (v.avoid?.some((a) => box.left < a.right && box.right > a.left && box.top < a.bottom && box.bottom > a.top)) continue;
      rects.push(box);
      if (s.style === "circle") {
        ctx.moveTo(xx + r, yy);
        ctx.arc(xx, yy, r, 0, Math.PI * 2);
      } else if (s.style === "square") {
        ctx.rect(xx - r, yy - r, r * 2, r * 2);
      } else if (s.style === "labelup" || s.style === "labeldown") {
        const d = s.style === "labelup" ? 1 : -1;
        ctx.rect(xx - r, yy - r, r * 2, r * 1.5);
        ctx.moveTo(xx - r / 2, yy + d * r / 2);
        ctx.lineTo(xx, yy + d * r);
        ctx.lineTo(xx + r / 2, yy + d * r / 2);
        ctx.closePath();
      } else if (s.style === "diamond") {
        ctx.moveTo(xx, yy - r);
        ctx.lineTo(xx + r, yy);
        ctx.lineTo(xx, yy + r);
        ctx.lineTo(xx - r, yy);
        ctx.closePath();
      } else if (["triangleup", "triangledown", "arrowup", "arrowdown"].includes(s.style)) {
        const sign = s.style.endsWith("up") ? -1 : 1;
        ctx.moveTo(xx, yy + sign * r);
        ctx.lineTo(xx + r, yy - sign * r);
        ctx.lineTo(xx - r, yy - sign * r);
        ctx.closePath();
        if (s.style.startsWith("arrow")) ctx.rect(xx - r / 3, yy - sign * r, r * 2 / 3, sign * r * 1.6);
      } else if (s.style === "xcross" || s.style === "cross") {
        const a = s.style === "cross" ? 0 : r;
        ctx.moveTo(xx - r, yy - a);
        ctx.lineTo(xx + r, yy + a);
        ctx.moveTo(xx - a, yy + r);
        ctx.lineTo(xx + a, yy - r);
      }
      if (s.style === "char") labels.push([s.char, xx, yy]);
      if (s.text) labels.push([s.text, xx, Math.max(top + 6, Math.min(bottom - 6, yy + (s.location === "belowbar" ? 1 : -1) * (r + 8)))]);
    }
    if (s.style === "xcross" || s.style === "cross") ctx.stroke();
    else ctx.fill();
    for (const [text, xx, yy] of labels) {
      const b = { left: xx - widths.get(text), right: xx + widths.get(text), top: yy - 6, bottom: yy + 6, kind: "script-mark" };
      if (b.left < 0 || b.right > width || v.avoid?.some((a) => b.left < a.right && b.right > a.left && b.top < a.bottom && b.bottom > a.top)) continue;
      ctx.fillText(text, xx, yy);
      rects.push(b);
    }
  }
  return rects;
}
__name(paintScriptMarks, "paintScriptMarks");

// src/script-paint.mjs
function scriptPaint(result, ctx, v) {
  if (!result) return;
  const { start, end, x, y, width, top, bottom, color } = v;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, top, width, bottom - top);
  ctx.clip();
  const objectRects = v.objectPhase !== "series" ? paintScriptObjects(result, ctx, { ...v, objectPhase: "geometry" }) : [];
  for (let i = start; i < end; i++) {
    const ink = result.backgrounds[i];
    if (typeof ink === "string") {
      ctx.fillStyle = ink;
      ctx.fillRect(x(i) - v.step / 2, top, v.step, bottom - top);
    }
  }
  for (const f of result.fills) {
    ctx.fillStyle = f.color;
    const a = result.plots[f.a], b = result.plots[f.b];
    ctx.beginPath();
    for (let i = start + 1; i < end; i++) if ([a[i - 1], a[i], b[i - 1], b[i]].every(Number.isFinite)) {
      ctx.moveTo(x(i - 1), y(a[i - 1]));
      ctx.lineTo(x(i), y(a[i]));
      ctx.lineTo(x(i), y(b[i]));
      ctx.lineTo(x(i - 1), y(b[i - 1]));
      ctx.closePath();
    }
    ctx.fill();
  }
  for (let k = 0; k < result.plots.length; k++) {
    const a = result.plots[k], s = result.styles[k];
    if (!s?.style) continue;
    ctx.strokeStyle = ctx.fillStyle = s.color;
    ctx.lineWidth = s.width;
    ctx.setLineDash(s.linestyle === "dashed" ? [5, 4] : s.linestyle === "dotted" ? [1, 3] : []);
    ctx.beginPath();
    if (s.style === "area") {
      const zero = Math.max(top, Math.min(bottom, y(0)));
      let first = -1;
      for (let i = start; i <= end; i++) {
        if (i < end && Number.isFinite(a[i])) {
          if (first < 0) {
            first = i;
            ctx.moveTo(x(i), zero);
            ctx.lineTo(x(i), y(a[i]));
          } else ctx.lineTo(x(i), y(a[i]));
        } else if (first >= 0) {
          ctx.lineTo(x(i - 1), zero);
          ctx.closePath();
          first = -1;
        }
      }
      ctx.fill();
      continue;
    }
    let active = false;
    for (let i = start; i < end; i++) {
      const value = a[i];
      if (!Number.isFinite(value)) {
        active = false;
        continue;
      }
      const xx = x(i), yy = y(value);
      if (s.style === "circles") {
        ctx.moveTo(xx + 2, yy);
        ctx.arc(xx, yy, 2, 0, Math.PI * 2);
      } else if (["histogram", "columns", "area"].includes(s.style)) {
        const zero = Math.max(top, Math.min(bottom, y(0)));
        ctx.rect(xx - v.step * 0.3, Math.min(yy, zero), Math.max(1, v.step * 0.6), Math.abs(yy - zero) || 1);
      } else {
        if (!active) ctx.moveTo(xx, yy);
        else {
          if (s.style === "stepline") ctx.lineTo(xx, y(a[i - 1]));
          ctx.lineTo(xx, yy);
        }
        active = true;
      }
    }
    if (["circles", "histogram", "columns", "area"].includes(s.style)) ctx.fill();
    else ctx.stroke();
  }
  const rects = paintScriptMarks(result, ctx, v);
  rects.push(...objectRects);
  if (v.objectPhase !== "series") rects.push(...paintScriptObjects(result, ctx, { ...v, objectPhase: "text" }));
  ctx.restore();
  return rects;
}
__name(scriptPaint, "scriptPaint");
function scriptObjectLayer(result, ctx, v, phase) {
  if (!result?.objects?.length) return [];
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, v.top, v.width, v.bottom - v.top);
  ctx.clip();
  const rects = paintScriptObjects(result, ctx, { ...v, objectPhase: phase });
  ctx.restore();
  return rects;
}
__name(scriptObjectLayer, "scriptObjectLayer");

// src/scripts-api.mjs
var instance = 0;
function createScripts({ root, element, collection, storage, scope, controls, host }) {
  const libraries = createLocalLibraries({ storage, scope }), compileOptions = /* @__PURE__ */ __name((source) => /^\s*import\s/m.test(source) ? { libraries: libraries.list() } : {}, "compileOptions");
  let cacheData, cacheFeed;
  const sourceCache = /* @__PURE__ */ new Map();
  let rows = [], namespace = "", sequence = 0, disposed = false, editor, editorPending;
  const listeners = /* @__PURE__ */ new Set(), owner = ++instance, win = element.ownerDocument.defaultView, key = /* @__PURE__ */ __name(() => "lumen.scripts.v1:" + scope(), "key");
  let tableUI;
  const tableRows = /* @__PURE__ */ __name(() => rows.map((r) => ({ key: r.key, name: r.name, objects: r.result?.objects || [] })), "tableRows");
  let notifications;
  const emit = /* @__PURE__ */ __name(() => {
    if (!tableUI && rows.some((r) => r.result?.objects?.some((o) => o.kind === "table"))) tableUI = mountScriptTables({ root, element, storage, scope });
    tableUI?.update(tableRows());
    for (const f of listeners) f();
    notifications?.refresh();
  }, "emit");
  const persist = /* @__PURE__ */ __name(() => {
    try {
      storage?.setItem(namespace, JSON.stringify({ version: 1, rows: rows.map(({ key: key2, source, inputs, alertBook }) => ({ key: key2, source, inputs, alerts: alertBook?.list() || [] })) }));
    } catch {
    }
  }, "persist");
  const setError = /* @__PURE__ */ __name((row, error) => {
    row.error = error;
    const button = root.getElementById("script-editor");
    if (button) {
      button.textContent = rows.some((r) => r.error) ? "Lumen Script · 错误" : "Lumen Script…";
      button.title = error ? `${error.line}:${error.col} ${error.message}` : "受限自定义指标";
    }
    emit();
  }, "setError");
  const columns = /* @__PURE__ */ __name((ctx) => {
    if (ctx.length > LIMITS.bars) throw new ScriptError("LIMIT_BARS", "Script bar limit is " + LIMITS.bars);
    const bars = new Float64Array(ctx.length * 5), times = new Float64Array(ctx.length);
    for (let i = 0; i < ctx.length; i++) {
      bars.set([ctx.open(i), ctx.high(i), ctx.low(i), ctx.close(i), ctx.volume(i)], i * 5);
      times[i] = ctx.time(i);
    }
    return { length: ctx.length, bars, times, volumeBasis: ctx.volumeBasis, intervalMs: ctx.intervalMs, tickSize: 1 / (host?.chart?.info?.priceScale || 100), symbol: host?.feed?.()?.info().symbol || root.getElementById("title")?.textContent.split(" · ")[0] || "" };
  }, "columns");
  const equal = /* @__PURE__ */ __name((a, b) => a && a.length === b.length && a.volumeBasis === b.volumeBasis && a.intervalMs === b.intervalMs && a.symbol === b.symbol && a.bars.every((v, i) => Object.is(v, b.bars[i])) && a.times.every((v, i) => v === b.times[i]), "equal");
  const synthetic = { length: 1, bars: new Float64Array([1, 1, 1, 1, 1]), times: new Float64Array([0]), volumeBasis: "base" };
  function stop(row) {
    row.worker?.terminate();
    clearTimeout(row.timer);
    row.worker = null;
  }
  __name(stop, "stop");
  function release(row) {
    stop(row);
    if (row.indicator) collection.remove(row.indicator);
    if (row.id) unregisterIndicator(row.id);
  }
  __name(release, "release");
  function result(row, data, value) {
    if (disposed || !rows.includes(row) || row.pending !== data) return;
    stop(row);
    row.data = data;
    row.result = value;
    row.realtimeState = value.realtimeState;
    row.pending = null;
    row.alertBook.evaluate(data, value);
    setError(row, null);
    collection.invalidate(row.indicator);
  }
  __name(result, "result");
  function failed(row, data, error) {
    if (disposed || !rows.includes(row) || row.pending !== data) return;
    stop(row);
    row.data = data;
    row.result = null;
    row.pending = null;
    setError(row, error);
    collection.invalidate(row.indicator);
  }
  __name(failed, "failed");
  async function prepare(row, data) {
    const feed = host?.feed?.();
    if (!row.program.hasSecurity || typeof feed?.getSecurityBars !== "function") return;
    if (feed !== cacheFeed || !equal(cacheData, data)) {
      sourceCache.clear();
      cacheData = data;
      cacheFeed = feed;
    }
    const requests = /* @__PURE__ */ new Map();
    runScript(row.program, data, row.inputs, { requests });
    data.security = [];
    for (const request of requests.values()) {
      const key2 = request.symbol + ":" + request.resolution;
      let work = sourceCache.get(key2);
      if (!work) {
        const { symbol, resolution, from, to } = request;
        work = (async () => {
          let timer;
          try {
            return checkedSecurityBars(await Promise.race([Promise.resolve().then(() => feed.getSecurityBars({ symbol, resolution, from, to })), new Promise((_, reject) => timer = setTimeout(() => reject(new ScriptError("SECURITY_TIMEOUT", "Security hook timed out")), 1e4))]), request);
          } finally {
            clearTimeout(timer);
          }
        })();
        sourceCache.set(key2, work);
        work.catch(() => {
          if (sourceCache.get(key2) === work) sourceCache.delete(key2);
        });
      }
      data.security.push({ symbol: request.symbol, resolution: request.resolution, bars: await work });
    }
  }
  __name(prepare, "prepare");
  function execute(row, data) {
    stop(row);
    row.pending = data;
    if (!row.program.hasSecurity || typeof host?.feed?.()?.getSecurityBars !== "function") {
      launch(row, data);
      return;
    }
    prepare(row, data).then(() => {
      if (!disposed && rows.includes(row) && row.pending === data) launch(row, data);
    }).catch((e) => failed(row, data, e instanceof ScriptError ? e.diagnostic() : { code: "SECURITY_DATA", message: e.message, line: 1, col: 1 }));
  }
  __name(execute, "execute");
  function launch(row, data) {
    const fallback = /* @__PURE__ */ __name(() => {
      if (disposed || !rows.includes(row) || row.pending !== data) return;
      try {
        result(row, data, runScript(row.program, data, row.inputs, { realtimeState: row.realtimeState }));
      } catch (e) {
        failed(row, data, e instanceof ScriptError ? e.diagnostic() : { code: "RUNTIME", message: e.message, line: 1, col: 1 });
      }
    }, "fallback");
    if (typeof win.Worker !== "function") {
      queueMicrotask(fallback);
      return;
    }
    try {
      const worker = new win.Worker(false ? new URL("./direct-script-worker.mjs", document.baseURI) : new URL("./direct-script-worker.mjs", import.meta.url), { type: "module" });
      row.worker = worker;
      row.timer = setTimeout(() => failed(row, data, { code: "WORKER_TIMEOUT", message: "Worker startup deadline exceeded", line: 1, col: 1 }), 5e3);
      worker.onmessage = (e) => {
        if (worker !== row.worker) return;
        if (e.data.ready) {
          clearTimeout(row.timer);
          row.timer = setTimeout(() => failed(row, data, { code: "WORKER_TIMEOUT", message: "Script worker deadline exceeded", line: 1, col: 1 }), 1200);
          worker.postMessage({ source: row.source, data, inputs: row.inputs, realtimeState: row.realtimeState, libraries: row.program.libraries });
        } else if (e.data.ok) result(row, data, e.data.result);
        else failed(row, data, e.data.error);
      };
      worker.onerror = () => {
        if (worker !== row.worker) return;
        stop(row);
        queueMicrotask(fallback);
      };
    } catch {
      queueMicrotask(fallback);
    }
  }
  __name(launch, "launch");
  async function install(row) {
    row.program = await compileUserScript(row.source, compileOptions(row.source));
    const preview = runScript(row.program, { ...synthetic, intervalMs: 6e4, tickSize: 1 / (host?.chart?.info?.priceScale || 100), symbol: host?.feed?.()?.info().symbol || root.getElementById("title")?.textContent.split(" · ")[0] || "" }, row.inputs, { requests: /* @__PURE__ */ new Map() });
    row.outputs = [...row.program.plots, ...row.program.marks];
    if (!row.outputs.length) row.outputs = [{}];
    row.name = row.program.name;
    row.alertDefs = preview.alertDefs;
    row.alertBook = createScriptAlerts({ saved: row.alerts, changed() {
      persist();
      emit();
    }, notify(event) {
      notifications?.notify(row.name + " · " + event.title + " · " + event.message, row.key + ":" + event.condition);
    } });
    row.id = "LS_" + owner + "_" + ++sequence;
    const defs = preview.inputDefs.map((d) => ({ ...d, type: d.type === "string" ? "string" : d.type }));
    registerIndicator({ id: row.id, name: row.name, shortName: row.name, category: "Lumen Script", scriptKey: row.key, description: "Pine-inspired subset · 自定义脚本", pane: row.program.overlay ? "overlay" : "separate", inputs: defs, outputs: row.outputs.map((n, i) => ({ key: "plot" + i, label: preview.styles[i]?.title || "Plot " + i, style: "line", color: preview.styles[i]?.color || "#2962ff" })), compute(ctx) {
      if (JSON.stringify(row.inputs) !== JSON.stringify(ctx.params)) {
        row.inputs = { ...ctx.params };
        row.data = row.pending = row.result = null;
        row.realtimeState = void 0;
        row.alertBook.reset();
        persist();
      }
      let data;
      try {
        data = columns(ctx);
      } catch (e) {
        stop(row);
        row.pending = row.paintResult = null;
        setError(row, e instanceof ScriptError ? e.diagnostic() : { code: "DATA", message: e.message, line: 1, col: 1 });
        return Object.fromEntries(row.outputs.map((_, i) => ["plot" + i, new Array(ctx.length).fill(NaN)]));
      }
      if (!equal(row.data, data) && !equal(row.pending, data)) execute(row, data);
      const valid = equal(row.data, data) && row.result;
      row.paintResult = valid || null;
      return Object.fromEntries(row.outputs.map((_, i) => ["plot" + i, valid ? row.result.plots[i] : new Array(ctx.length).fill(NaN)]));
    }, paint(ctx, outputs, view) {
      return scriptPaint(row.paintResult, ctx, { ...view, objectPhase: row.program.overlay ? "series" : "all" }) || [];
    }, ...row.program.overlay && row.program.hasObjects ? { paintUnder: /* @__PURE__ */ __name((ctx, outputs, view) => scriptObjectLayer(row.paintResult, ctx, view, "geometry"), "paintUnder"), paintText: /* @__PURE__ */ __name((ctx, outputs, view) => scriptObjectLayer(row.paintResult, ctx, view, "text"), "paintText") } : {} });
    row.indicator = collection.add(row.id, row.inputs, { persist: false });
  }
  __name(install, "install");
  async function sync() {
    if (namespace === key()) return;
    for (const r of rows) release(r);
    rows = [];
    namespace = key();
    let saved;
    try {
      saved = JSON.parse(storage?.getItem(namespace) || "null");
    } catch {
    }
    if (saved?.version === 1 && Array.isArray(saved.rows)) for (const item of saved.rows.slice(0, LIMITS.scripts)) {
      if (!item || rows.some((r) => r.key === item.key) || typeof item.key !== "string" || !item.key || item.key.length > 128 || typeof item.source !== "string") continue;
      const row = { key: item.key, source: item.source, inputs: item.inputs || {}, alerts: item.alerts || [] };
      rows.push(row);
      try {
        await install(row);
      } catch (e) {
        setError(row, e instanceof ScriptError ? e.diagnostic() : { code: "RESTORE", message: e.message, line: 1, col: 1 });
      }
    }
    emit();
  }
  __name(sync, "sync");
  let queue = Promise.resolve();
  const serial = /* @__PURE__ */ __name((fn) => {
    const p = queue.then(async () => {
      await loadBuiltinIndicators();
      await sync();
      if (disposed) throw Error("Chart destroyed");
      return fn();
    });
    queue = p.catch(() => {
    });
    return p;
  }, "serial");
  const eventTarget = root.host || element, onBar = /* @__PURE__ */ __name((e) => {
    for (const row of rows) if (e.detail?.historical !== false) {
      row.alertBook?.reset();
      row.realtimeState = void 0;
      row.data = row.pending = null;
      stop(row);
      collection.invalidate(row.indicator);
    } else if (e.detail?.bar) row.alertBook?.observe({ source: "live", time: e.detail.bar.time });
  }, "onBar");
  eventTarget.addEventListener("bar", onBar);
  function completed(row) {
    collection.get(row.indicator);
    if (row.error) return Promise.reject(Error(row.error.message));
    if (row.result && !row.pending) return Promise.resolve();
    if (!row.pending) return Promise.reject(Error("Load chart bars before running a strategy"));
    return new Promise((resolve, reject) => {
      const finish = /* @__PURE__ */ __name((error) => {
        clearTimeout(timer);
        listeners.delete(check);
        error ? reject(error) : resolve();
      }, "finish"), check = /* @__PURE__ */ __name(() => {
        if (disposed || !rows.includes(row)) finish(Error("Script removed"));
        else if (row.error) finish(Error(row.error.message));
        else if (row.result && !row.pending) finish();
      }, "check");
      const timer = setTimeout(() => finish(Error("Strategy computation timed out")), 2e4);
      listeners.add(check);
      check();
    });
  }
  __name(completed, "completed");
  const userIndex = createLibraryUsers(), libraryUsers = /* @__PURE__ */ __name((records) => userIndex(records, rows), "libraryUsers");
  const dependents = /* @__PURE__ */ __name((id) => libraryUsers(libraries.list()).get(id) || [], "dependents");
  const api = {
    libraries: { list: /* @__PURE__ */ __name(() => {
      const records = libraries.list(), users = libraryUsers(records);
      return records.map((r) => ({ ...r, exports: librarySource(r.source).exports, nextVersion: libraries.nextVersion(r.namespace, r.name), usedBy: [...users.get(r.namespace + "/" + r.name + "/" + r.version) || []] }));
    }, "list"), save(source, options) {
      return serial(async () => {
        await compileUserScript(source, compileOptions(source));
        const saved = libraries.save(source, options);
        emit();
        return { ...saved, exports: librarySource(saved.source).exports, usedBy: [...dependents(saved.namespace + "/" + saved.name + "/" + saved.version)] };
      });
    }, remove(id, options = {}) {
      return serial(() => {
        const result2 = libraries.remove(id, { force: options.force === true, dependents: [...dependents(id)] });
        emit();
        return result2;
      });
    } },
    connect(next) {
      host = next;
    },
    async backtest(key2) {
      await serial(() => {
      });
      const row = rows.find((r) => r.key === key2);
      if (!row?.program.strategy) throw Error("Select a strategy() script");
      await completed(row);
      if (!row.result?.backtest) throw Error("Strategy computation produced no result");
      const value = structuredClone(row.result.backtest), data = row.data, bars = Array.from({ length: data.length }, (_, i) => ({ time: data.times[i], open: data.bars[i * 5], high: data.bars[i * 5 + 1], low: data.bars[i * 5 + 2], close: data.bars[i * 5 + 3], volume: data.bars[i * 5 + 4] }));
      if (host?.chart) await host.chart.backtest.present(value, bars);
      return value;
    },
    add(source, options = {}, forcedKey) {
      return serial(async () => {
        if (librarySource(source)) {
          await compileUserScript(source, compileOptions(source));
          const item = libraries.save(source, options);
          emit();
          return "library:" + item.namespace + "/" + item.name + "/" + item.version;
        }
        if (rows.length >= LIMITS.scripts) throw new ScriptError("LIMIT_SCRIPTS", "At most " + LIMITS.scripts + " scripts per chart");
        let key2 = forcedKey || "script-" + Date.now() + "-" + ++sequence;
        if (rows.some((r) => r.key === key2)) throw Error("Duplicate script key");
        const row = { key: key2, source, inputs: options.inputs || {} };
        await install(row);
        rows.push(row);
        persist();
        emit();
        return key2;
      });
    },
    update(key2, source, options = {}) {
      return serial(async () => {
        const row = rows.find((r) => r.key === key2);
        if (!row) throw Error("Unknown script key");
        const next = { key: key2, source, inputs: options.inputs || row.inputs, alerts: source === row.source ? row.alertBook.list() : [] };
        await install(next);
        release(row);
        rows[rows.indexOf(row)] = next;
        persist();
        emit();
        return key2;
      });
    },
    remove(key2) {
      return serial(() => {
        const index = rows.findIndex((r) => r.key === key2);
        if (index < 0) return false;
        release(rows[index]);
        rows.splice(index, 1);
        persist();
        emit();
        return true;
      });
    },
    list: /* @__PURE__ */ __name(() => rows.map((r) => ({ key: r.key, name: r.name || "Invalid script", strategy: !!r.program?.strategy, source: r.source, inputs: structuredClone(r.inputs), error: r.error || null, ready: !!r.result && !r.pending, computedTime: r.data?.times.at(-1), indicator: r.indicator, conditions: r.alertDefs?.map((d, i) => ({ ...d, condition: i })), marks: r.result?.marks?.length || 0, objects: structuredClone(r.result?.objects || []), report: structuredClone(r.program?.compatReport) })), "list"),
    alerts: { list: /* @__PURE__ */ __name(() => scriptAlertRows(rows), "list"), set(key2, condition, options = {}) {
      return serial(() => {
        const row = rows.find((r) => r.key === key2);
        if (!row || !row.program.alerts[condition]) throw TypeError("Unknown script alert condition");
        const out = row.alertBook.configure(condition, { mode: row.alertDefs[condition]?.freq, ...options });
        if (options.requestNotification) notifications?.permission();
        return out;
      });
    } },
    compile: /* @__PURE__ */ __name((source) => compileUserDiagnostics(source, compileOptions(source)), "compile"),
    analyze: /* @__PURE__ */ __name((source) => analyzeScript(source, compileOptions(source)), "analyze"),
    ready: /* @__PURE__ */ __name(() => serial(() => api.list()), "ready"),
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    export(key2, options = {}) {
      const row = rows.find((r) => r.key === key2);
      if (!row) throw Error("Unknown script key");
      if (!options.includeLibraries) return row.source;
      const ids = new Set(row.program?.compatReport?.imports?.map((r) => r.id) || []);
      return JSON.stringify({ version: 1, source: row.source, inputs: row.inputs, libraries: (row.program?.libraries || libraries.list()).filter((r) => ids.has(r.namespace + "/" + r.name + "/" + r.version)) }, null, 2);
    },
    import(text) {
      return serial(async () => {
        if (typeof text !== "string" || text.length > 2097152) throw Error("Script bundle exceeds2MiB");
        let bundle;
        try {
          bundle = JSON.parse(text);
        } catch {
          throw Error("Expected versioned script bundle JSON");
        }
        if (bundle?.version !== 1 || typeof bundle.source !== "string" || !Array.isArray(bundle.libraries) || bundle.libraries.length > 128) throw Error("Invalid script bundle");
        const saved = libraries.list(), merged = [...saved];
        for (const r of bundle.libraries) {
          const old = merged.find((s) => s.namespace === r.namespace && s.name === r.name && s.version === r.version);
          if (old && old.source !== r.source) throw Error("Conflicting pinned library version");
          if (!old) merged.push(r);
        }
        await compileUserScript(bundle.source, { libraries: merged });
        if (rows.length >= LIMITS.scripts) throw Error("Script count limit");
        const installed = [];
        try {
          for (const r of bundle.libraries.filter((r2) => !saved.some((s) => s.namespace === r2.namespace && s.name === r2.name && s.version === r2.version)).sort((a, b) => a.version - b.version)) {
            const x = libraries.save(r.source, { namespace: r.namespace, version: r.version });
            installed.push(x.namespace + "/" + x.name + "/" + x.version);
          }
          const row = { key: "script-" + Date.now() + "-" + ++sequence, source: bundle.source, inputs: bundle.inputs || {} };
          await install(row);
          rows.push(row);
          persist();
          emit();
          return row.key;
        } catch (e) {
          for (const id of installed) libraries.remove(id, { force: true });
          throw e;
        }
      });
    },
    async open(key2) {
      await serial(() => {
      });
      editor ??= await (editorPending ??= import("./direct-dev-script-editor-2UJPYQUC.mjs").then((m) => m.mountScriptEditor({ root, element, api })));
      editor.open(key2);
    },
    destroy() {
      disposed = true;
      eventTarget.removeEventListener("bar", onBar);
      notifications?.detach();
      tableUI?.destroy();
      for (const row of rows) release(row);
      rows = [];
      emit();
      listeners.clear();
      editor?.destroy();
    }
  };
  notifications = controls?.()?.attach({ import: /* @__PURE__ */ __name((a, check) => {
    const row = rows.find((r) => r.key === a.key);
    if (!row?.program?.alerts[a.condition]) return false;
    if (check) return true;
    row.alertBook.configure(a.condition, { enabled: a.enabled, mode: a.mode });
    return true;
  }, "import"), list: /* @__PURE__ */ __name(() => api.alerts.list(), "list"), rearm: /* @__PURE__ */ __name((id) => {
    const colon = id.lastIndexOf(":"), key2 = id.slice(0, colon), condition = Number(id.slice(colon + 1)), row = api.alerts.list().find((a) => a.key === key2 && a.condition === condition);
    return row && api.alerts.set(key2, condition, { enabled: true, mode: row.mode });
  }, "rearm"), count: /* @__PURE__ */ __name(() => api.alerts.list().filter((a) => a.enabled).length, "count"), render: /* @__PURE__ */ __name((target, doc) => renderScriptAlerts(target, doc, api), "render") });
  return api;
}
__name(createScripts, "createScripts");
export {
  createScripts
};
