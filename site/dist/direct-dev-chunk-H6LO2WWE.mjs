/* Readable contributor build; production uses direct.mjs. */
import {
  checkedCandle,
  checkedTrades,
  tradeSource
} from "./direct-dev-chunk-ALBW6P3L.mjs";
import {
  __name
} from "./direct-dev-chunk-XDJNM3OZ.mjs";

// src/wallet-flow.mjs
var fail = /* @__PURE__ */ __name((message) => {
  throw TypeError("WalletFlow: " + message);
}, "fail");
var same = /* @__PURE__ */ __name((a, b) => !!b && ["time", "price", "size", "side", "wallet", "chain", "tx", "logIndex", "id", "usd", "walletId", "avatar"].every((k) => a[k] === b[k]) && a.labels.length === b.labels.length && a.labels.every((v, i) => v === b.labels[i]) && a.source?.url === b.source?.url && a.source?.label === b.source?.label, "same");
var copy = /* @__PURE__ */ __name((t) => ({ ...t, labels: [...t.labels], source: t.source && { ...t.source } }), "copy");
function checkedFlowTrade(input) {
  if (!input || typeof input !== "object") fail("trade must be an object");
  const { time, price, size, side, wallet, usd, tx, chain, logIndex, id } = input;
  if (!Number.isSafeInteger(time) || Math.abs(time) > 864e13) fail("time must be UTC milliseconds");
  if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(size) || size < 0) fail("price > 0 and size >= 0 must be finite");
  if (!["buy", "sell"].includes(side) || typeof wallet !== "string" || !wallet.trim()) fail("side and wallet are required");
  if (usd !== void 0 && (!Number.isFinite(usd) || usd < 0)) fail("usd must be finite and nonnegative");
  for (const [name, value] of [["chain", chain], ["tx", tx]]) if (value !== void 0 && (typeof value !== "string" || !value.trim())) fail(name + " must be text");
  if (logIndex !== void 0 && (!Number.isSafeInteger(logIndex) || logIndex < 0)) fail("logIndex must be a nonnegative integer");
  if (id !== void 0 && !(typeof id === "string" && id.trim() || Number.isSafeInteger(id))) fail("id must be a string or safe integer");
  if (input.labels !== void 0 && (!Array.isArray(input.labels) || input.labels.some((l) => typeof l !== "string" || !l.trim()))) fail("labels must be text[]");
  for (const key of ["walletId", "avatar", "avatarUrl", "image"]) if (input[key] !== void 0 && typeof input[key] !== "string") fail(key + " must be text");
  const result = { time, price, size, side, wallet: wallet.trim(), chain: chain?.trim() || "unspecified", labels: [...new Set((input.labels || []).map((l) => l.trim()))] };
  for (const key of ["usd", "tx", "logIndex", "id", "avatar", "walletId"]) if (input[key] !== void 0) result[key] = input[key];
  if (result.avatar === void 0 && (input.avatarUrl || input.image)) result.avatar = input.avatarUrl || input.image;
  if (input.source !== void 0) {
    result.source = tradeSource(input.source);
    if (!result.source) fail("source must be labelled HTTPS");
  }
  return result;
}
__name(checkedFlowTrade, "checkedFlowTrade");
function flowTradeKey(t) {
  const discriminator = t.logIndex !== void 0 ? ["log", t.logIndex] : t.id !== void 0 ? ["id", t.id] : null;
  return JSON.stringify(discriminator ? [t.chain, t.tx || "", ...discriminator] : [t.chain, t.tx || "", t.time, t.wallet, t.side, t.price, t.size]);
}
__name(flowTradeKey, "flowTradeKey");
function tradeUsd(t, options) {
  if (t.usd !== void 0) return t.usd;
  if (options.quoteIsUsd) {
    const n = t.price * t.size;
    return Number.isFinite(n) ? n : null;
  }
  return null;
}
__name(tradeUsd, "tradeUsd");
function flowGroups(t, options) {
  const groups = new Set(t.labels);
  const usd = tradeUsd(t, options);
  if (usd !== null && usd >= options.whaleUsd) groups.add("whale");
  else groups.delete("whale");
  if (options.watched.includes(t.walletId || t.wallet) || options.watched.includes(t.wallet)) groups.add("watched");
  return [...groups];
}
__name(flowGroups, "flowGroups");
var defaults = { enabled: false, unit: "usd", quoteIsUsd: false, whaleUsd: 1e5, watched: [] };
function optionsChecked(input) {
  const o = Object.fromEntries(Object.keys(defaults).map((k) => [k, input[k] ?? defaults[k]]));
  if (typeof o.enabled !== "boolean" || typeof o.quoteIsUsd !== "boolean" || !["usd", "base"].includes(o.unit) || !Number.isFinite(o.whaleUsd) || o.whaleUsd < 0 || !Array.isArray(o.watched) || o.watched.some((w) => typeof w !== "string")) fail("invalid enabled/unit/quoteIsUsd/whaleUsd/watched options");
  return { ...o, watched: [...o.watched] };
}
__name(optionsChecked, "optionsChecked");
function filterChecked(input) {
  const f = { group: "all", label: "", minUsd: 0, ...input };
  if (!["all", "whale", "watched", "custom"].includes(f.group) || typeof f.label !== "string" || !Number.isFinite(f.minUsd) || f.minUsd < 0) fail("invalid group/label/minUsd filter");
  return f;
}
__name(filterChecked, "filterChecked");
function filterFlowTrade(t, filter, options) {
  const groups = flowGroups(t, options), usd = tradeUsd(t, options);
  if (filter.minUsd > 0 && (usd === null || usd < filter.minUsd)) return false;
  if (filter.group === "all") return true;
  if (filter.group === "custom") return filter.label ? groups.includes(filter.label) : t.labels.some((l) => !["whale", "watched"].includes(l));
  return groups.includes(filter.group);
}
__name(filterFlowTrade, "filterFlowTrade");
function aggregateWalletFlow(trades, times, intervalMs, { unit = "usd", quoteIsUsd = false } = {}) {
  const length = times.length, net = new Float64Array(length), cumulative = new Float64Array(length), buys = new Uint32Array(length), sells = new Uint32Array(length), unknown = new Uint32Array(length);
  let bar = 0;
  for (const t of trades) {
    while (bar + 1 < length && times[bar + 1] <= t.time) bar++;
    if (!length || t.time < times[bar] || t.time >= times[bar] + intervalMs) continue;
    (t.side === "buy" ? buys : sells)[bar]++;
    const value = unit === "base" ? t.size : tradeUsd(t, { quoteIsUsd });
    if (value === null) {
      unknown[bar]++;
      continue;
    }
    net[bar] += (t.side === "buy" ? 1 : -1) * value;
  }
  let sum = 0;
  for (let i = 0; i < length; i++) {
    sum += net[i];
    cumulative[i] = sum;
  }
  return { net, cumulative, buys, sells, unknown };
}
__name(aggregateWalletFlow, "aggregateWalletFlow");
function storageDefault() {
  try {
    return globalThis.localStorage;
  } catch {
  }
}
__name(storageDefault, "storageDefault");
function createWalletFlow({ scope = "chart", options = {}, storage = storageDefault(), onChange = /* @__PURE__ */ __name(() => {
}, "onChange") } = {}) {
  const key = "lumen.wallet-flow.v1:" + scope;
  let config = optionsChecked(options), filter = filterChecked({}), rows = [], records = /* @__PURE__ */ new Map(), revision = 0, cachedFilter, cachedAggregate, enabledChosen = options.enabled !== void 0;
  try {
    const saved = JSON.parse(storage?.getItem(key) || "null");
    if (saved?.version === 1) filter = filterChecked(saved.filter);
  } catch {
  }
  function changed() {
    revision++;
    cachedFilter = cachedAggregate = null;
    onChange();
  }
  __name(changed, "changed");
  function filtered() {
    return cachedFilter ??= rows.filter((t) => filterFlowTrade(t, filter, config));
  }
  __name(filtered, "filtered");
  function replace(input, append) {
    if (!Array.isArray(input)) fail("trades must be an array");
    const checked = input.map(checkedFlowTrade);
    if (append) {
      const added2 = [], batch = /* @__PURE__ */ new Set();
      for (const t of checked) {
        const id = flowTradeKey(t);
        if (!records.has(id) && !batch.has(id)) {
          batch.add(id);
          added2.push([id, t]);
        }
      }
      if (!added2.length) return 0;
      for (const [id, t] of added2) records.set(id, t);
      const next2 = added2.map(([, t]) => t);
      const ordered = next2.every((t, i) => !i || t.time >= next2[i - 1].time);
      if (ordered && (!rows.length || next2[0].time >= rows.at(-1).time)) rows.push(...next2);
      else rows = [...rows, ...next2].sort((a, b) => a.time - b.time);
      if (!enabledChosen) config.enabled = true;
      changed();
      return added2.length;
    }
    const next = /* @__PURE__ */ new Map();
    for (const t of checked) {
      const id = flowTradeKey(t);
      if (!next.has(id)) next.set(id, same(t, records.get(id)) ? records.get(id) : t);
    }
    if (next.size === records.size && [...next].every(([id, t]) => records.get(id) === t)) return 0;
    const added = [...next.keys()].filter((id) => !records.has(id)).length;
    records = next;
    rows = [...records.values()].sort((a, b) => a.time - b.time);
    if (input.length && !enabledChosen) config.enabled = true;
    changed();
    return added;
  }
  __name(replace, "replace");
  return {
    addTrades: /* @__PURE__ */ __name((input) => replace(input, true), "addTrades"),
    replaceTrades: /* @__PURE__ */ __name((input) => replace(input, false), "replaceTrades"),
    clear() {
      if (rows.length) {
        records.clear();
        rows = [];
        changed();
      }
    },
    list: /* @__PURE__ */ __name(() => rows.map(copy), "list"),
    filtered: /* @__PURE__ */ __name(() => filtered().map(copy), "filtered"),
    get count() {
      return rows.length;
    },
    get revision() {
      return revision;
    },
    get options() {
      return { ...config, watched: [...config.watched] };
    },
    get filter() {
      return { ...filter };
    },
    setFilter(next) {
      const value = filterChecked({ ...filter, ...next });
      if (JSON.stringify(value) === JSON.stringify(filter)) return;
      filter = value;
      try {
        storage?.setItem(key, JSON.stringify({ version: 1, filter }));
      } catch {
      }
      changed();
    },
    configure(next) {
      const checked = optionsChecked({ ...config, ...next });
      if (next.enabled !== void 0) enabledChosen = true;
      config = checked;
      changed();
    },
    setWatched(watched) {
      config = optionsChecked({ ...config, watched });
      changed();
    },
    markerTrades() {
      return filtered().map((t) => ({ time: t.time, price: t.price, amount: t.size, usd: tradeUsd(t, config), side: t.side, wallet: t.wallet, walletId: t.walletId || t.chain + ":" + t.wallet, _caseSensitive: !/^(ethereum|evm|eip155:)/i.test(t.chain), avatar: t.avatar, source: t.source, tx: t.tx, chain: t.chain, logIndex: t.logIndex }));
    },
    labels() {
      return [...new Set(rows.flatMap((t) => t.labels).filter((l) => !["whale", "watched"].includes(l)))].sort();
    },
    aggregate(times, intervalMs, identity = times) {
      const key2 = [revision, identity, times.length, times[0], times.at(-1), intervalMs];
      if (cachedAggregate && key2.every((v, i) => Object.is(v, cachedAggregate.key[i]))) return cachedAggregate.value;
      const value = aggregateWalletFlow(filtered(), times, intervalMs, config);
      cachedAggregate = { key: key2, value };
      return value;
    }
  };
}
__name(createWalletFlow, "createWalletFlow");

// src/datafeeds.mjs
var registry = globalThis[/* @__PURE__ */ Symbol.for("lumen.datafeeds.v1")] ??= /* @__PURE__ */ new Map();
function intervalMilliseconds(interval) {
  const m = /^([1-9]\d*)(s|m|h|d|D|w)$/.exec(String(interval)), units = { s: 1e3, m: 6e4, h: 36e5, d: 864e5, D: 864e5, w: 6048e5 };
  const value = m && Number(m[1]) * units[m[2]];
  if (!Number.isSafeInteger(value) || value <= 0) throw TypeError("Datafeed interval must use a positive integer with s/m/h/d/w");
  return value;
}
__name(intervalMilliseconds, "intervalMilliseconds");
function checkedFeedInfo(feed) {
  if (!feed || typeof feed.info !== "function" || typeof feed.history !== "function" || typeof feed.subscribe !== "function") throw TypeError("Datafeed requires info, history and subscribe functions");
  const info = feed.info();
  if (!info || typeof info.symbol !== "string" || !info.symbol.trim()) throw TypeError("Datafeed info.symbol must be nonempty");
  if (!Number.isSafeInteger(info.priceScale) || info.priceScale < 1 || !Number.isInteger(Math.log10(info.priceScale))) throw TypeError("Datafeed info.priceScale must be a positive power of ten");
  if (!Array.isArray(info.intervals) || !info.intervals.length || new Set(info.intervals).size !== info.intervals.length) throw TypeError("Datafeed info.intervals must be a nonempty unique array");
  info.intervals.forEach(intervalMilliseconds);
  return { ...info, intervals: [...info.intervals] };
}
__name(checkedFeedInfo, "checkedFeedInfo");
function registerDatafeed(id, feed) {
  if (typeof id !== "string" || !id.trim()) throw TypeError("Datafeed id must be nonempty");
  checkedFeedInfo(feed);
  if (registry.has(id)) throw TypeError("Datafeed " + id + " is already registered");
  registry.set(id, feed);
  return id;
}
__name(registerDatafeed, "registerDatafeed");
function unregisterDatafeed(id) {
  return registry.delete(id);
}
__name(unregisterDatafeed, "unregisterDatafeed");
function listDatafeeds() {
  return [...registry.keys()];
}
__name(listDatafeeds, "listDatafeeds");
function resolveDatafeed(input) {
  if (typeof input !== "string") return input;
  const feed = registry.get(input);
  if (!feed) throw TypeError("Unknown datafeed " + input);
  return feed;
}
__name(resolveDatafeed, "resolveDatafeed");
function dataGaps(rows, interval) {
  const step = intervalMilliseconds(interval), gaps = [];
  for (let i = 1; i < rows.length; i++) if (rows[i].time - rows[i - 1].time > step) gaps.push({ from: rows[i - 1].time + step, to: rows[i].time, missing: Math.max(1, Math.ceil((rows[i].time - rows[i - 1].time) / step) - 1) });
  return gaps;
}
__name(dataGaps, "dataGaps");
function historyRows(rows) {
  if (!Array.isArray(rows)) throw TypeError("Datafeed history must return Bar[]");
  const checked = rows.map(checkedCandle);
  for (let i = 1; i < checked.length; i++) if (checked[i].time <= checked[i - 1].time) throw RangeError("Datafeed history requires ordered unique timestamps");
  return checked;
}
__name(historyRows, "historyRows");
function createDatafeedController(target, { emit = /* @__PURE__ */ __name(() => {
}, "emit"), now = Date.now } = {}) {
  let generation = 0, unsubscribe, feed, info, interval, rows = [], trades = [], reportedGaps = [], disposed = false;
  const reported = /* @__PURE__ */ new WeakSet(), normalize = /* @__PURE__ */ __name((error) => error instanceof Error ? error : new Error(String(error?.message || error)), "normalize");
  const report = /* @__PURE__ */ __name((error) => {
    error = normalize(error);
    if (reported.has(error)) return;
    reported.add(error);
    emit("error", { source: "datafeed", message: error.message, error });
  }, "report");
  function stop() {
    generation++;
    if (unsubscribe) {
      const release = unsubscribe;
      unsubscribe = void 0;
      try {
        release();
      } catch (error) {
        report(error);
      }
    }
  }
  __name(stop, "stop");
  async function runLoad(input, selected, options = {}) {
    if (disposed) throw Error("Datafeed controller is destroyed");
    const next = resolveDatafeed(input), meta = checkedFeedInfo(next);
    selected ??= meta.intervals[0];
    if (!meta.intervals.includes(selected)) throw RangeError("Datafeed " + meta.symbol + " does not support interval " + selected);
    const ms = intervalMilliseconds(selected), limit = options.limit ?? 300, to = options.to ?? now(), from = options.from ?? to - ms * limit;
    if (!Number.isSafeInteger(limit) || limit < 1 || !Number.isSafeInteger(from) || !Number.isSafeInteger(to) || from > to) throw RangeError("Datafeed history requires valid from/to/limit");
    const changingSource = !!feed && feed !== next;
    stop();
    if (changingSource) target.resetWalletFlow?.();
    const token = generation;
    feed = next;
    info = meta;
    interval = selected;
    rows = [];
    trades = [];
    reportedGaps = [];
    const pendingBars = [], pendingTrades = [];
    let loading = true;
    target.setData([], meta.symbol, { intervalMs: ms });
    target.setLoading?.(true);
    target.setPriceScale?.(meta.priceScale);
    target.setHistoryNote?.("");
    target.setTrades?.([]);
    const publishGaps = /* @__PURE__ */ __name(() => {
      emit("gap", { symbol: meta.symbol, interval: selected, gaps: reportedGaps.map((g) => ({ ...g })) });
      target.setHistoryNote?.(!rows.length ? "所选区间暂无 K 线" : reportedGaps.length ? "部分时段无成交 · " + reportedGaps.length + " 段数据缺口" : "");
    }, "publishGaps");
    function bar(input2) {
      if (disposed || generation !== token) return;
      try {
        const value = checkedCandle(input2);
        if (loading) {
          pendingBars.push(value);
          return;
        }
        const last = rows.at(-1);
        if (last && value.time < last.time) throw RangeError("Datafeed live bar is older than the current tail");
        if (last?.time === value.time) rows[rows.length - 1] = value;
        else rows.push(value);
        target.update(value);
        if (!last) publishGaps();
        else if (value.time > last.time) {
          const added = dataGaps([last, value], selected);
          if (added.length) {
            reportedGaps.push(...added);
            publishGaps();
          }
        }
      } catch (error) {
        report(error);
      }
    }
    __name(bar, "bar");
    function trade(input2) {
      if (disposed || generation !== token) return;
      try {
        const flow = input2 && Object.hasOwn(input2, "size"), value = flow ? checkedFlowTrade(input2) : checkedTrades([input2])[0];
        if (loading) {
          pendingTrades.push(value);
          return;
        }
        if (flow) {
          if (typeof target.addWalletTrades !== "function") throw TypeError("Datafeed target does not support walletFlow");
          target.addWalletTrades([value]);
        } else {
          trades.push(value);
          target.setTrades(trades);
        }
        emit("trade", { trade: { ...value, labels: value.labels && [...value.labels], source: value.source && { ...value.source } }, historical: false });
      } catch (error) {
        report(error);
      }
    }
    __name(trade, "trade");
    try {
      const release = next.subscribe({ interval: selected }, bar, trade);
      if (typeof release !== "function") throw TypeError("Datafeed subscribe must return an unsubscribe function");
      unsubscribe = release;
      const history = historyRows(await next.history({ interval: selected, from, to, limit }));
      if (disposed || generation !== token) return;
      rows = [...new Map([...history, ...pendingBars].map((b) => [b.time, b])).values()].sort((a, b) => a.time - b.time);
      loading = false;
      target.setData(rows, meta.symbol, { intervalMs: ms });
      target.setAlertBaseline?.(rows.at(-1)?.close ?? null);
      for (const value of pendingTrades) trade(value);
      target.setLoading?.(false);
      reportedGaps = dataGaps(rows, selected);
      publishGaps();
      emit("ready", { info: { ...meta, intervals: [...meta.intervals] }, interval: selected, count: rows.length });
    } catch (error) {
      if (generation === token && !disposed) {
        stop();
        target.setLoading?.(false);
        target.setHistoryNote?.("数据源暂不可用");
      }
      throw error;
    }
  }
  __name(runLoad, "runLoad");
  const load = /* @__PURE__ */ __name((...args) => runLoad(...args).catch((error) => {
    const normalized = normalize(error);
    report(normalized);
    throw normalized;
  }), "load");
  return { load, clear() {
    stop();
    feed = info = interval = void 0;
    rows = [];
    trades = [];
    reportedGaps = [];
    target.setLoading?.(false);
  }, setInterval(selected, options) {
    if (!feed) throw Error("No datafeed selected");
    return load(feed, selected, options);
  }, get info() {
    return info && { ...info, intervals: [...info.intervals] };
  }, get interval() {
    return interval;
  }, get gaps() {
    return reportedGaps.map((g) => ({ ...g }));
  }, destroy() {
    disposed = true;
    stop();
  } };
}
__name(createDatafeedController, "createDatafeedController");

export {
  checkedFlowTrade,
  flowTradeKey,
  createWalletFlow,
  intervalMilliseconds,
  registerDatafeed,
  unregisterDatafeed,
  listDatafeeds,
  resolveDatafeed,
  createDatafeedController
};
