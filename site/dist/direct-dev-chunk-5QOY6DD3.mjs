/* Readable contributor build; production uses direct.mjs. */
import {
  checkedCandle
} from "./direct-dev-chunk-ALBW6P3L.mjs";
import {
  createIndicatorRunner
} from "./direct-dev-chunk-3WPHGCQA.mjs";
import {
  __name
} from "./direct-dev-chunk-XDJNM3OZ.mjs";

// src/backtest-engine.mjs
var finite = /* @__PURE__ */ __name((value, name, min = 0) => {
  if (!Number.isFinite(value) || value < min) throw TypeError("Backtest " + name + " must be finite and >= " + min);
  return value;
}, "finite");
var positive = /* @__PURE__ */ __name((v, name) => {
  finite(v, name);
  if (!v) throw TypeError("Backtest " + name + " must be positive");
  return v;
}, "positive");
function feeFraction(fees = 0) {
  if (typeof fees === "number") return checked(fees);
  if (!fees || typeof fees !== "object" || Object.keys(fees).length !== 1) throw TypeError("Backtest fees: use a fraction or {bps} or {fraction}");
  return "bps" in fees ? checked(finite(fees.bps, "fees.bps") / 1e4) : "fraction" in fees ? checked(fees.fraction) : checked(NaN);
  function checked(f) {
    finite(f, "fee fraction");
    if (f > 1) throw RangeError("Backtest fee fraction must be <= 1");
    return f;
  }
  __name(checked, "checked");
}
__name(feeFraction, "feeFraction");
var emaCross = /* @__PURE__ */ __name((ctx) => {
  const fast = ctx.params.fast ?? 9, slow = ctx.params.slow ?? 21;
  const f = ctx.indicator("EMA", { period: fast }), s = ctx.indicator("EMA", { period: slow });
  if (!ctx.i) return;
  const pf = ctx.indicator("EMA", { period: fast }, "value", ctx.i - 1), ps = ctx.indicator("EMA", { period: slow }, "value", ctx.i - 1);
  if (![f, s, pf, ps].every(Number.isFinite)) return;
  if (f > s && pf <= ps) ctx.long();
  else if (f < s && pf >= ps) ctx.short();
}, "emaCross");
var builtinStrategies = Object.freeze({ EMA_CROSS: emaCross });
function dailySharpe(curve, initialCapital, intervalMs, annual) {
  const dayMs = 864e5, returns = [];
  let day, expected, baseline, last, valid = false, previousEnd, previousEquity = initialCapital, invalid = false;
  const finish = /* @__PURE__ */ __name(() => {
    if (valid && expected === day + dayMs) {
      if (baseline > 0 && Number.isFinite(last)) returns.push(last / baseline - 1);
      else invalid = true;
    }
  }, "finish");
  if (Number.isSafeInteger(intervalMs) && intervalMs > 0 && intervalMs <= dayMs && dayMs % intervalMs === 0) for (const p of curve) {
    if (!Number.isSafeInteger(p.time) || !Number.isFinite(p.equity)) {
      invalid = true;
      continue;
    }
    const nextDay = Math.floor(p.time / dayMs) * dayMs;
    if (nextDay !== day) {
      finish();
      day = nextDay;
      baseline = previousEnd === day || previousEnd === void 0 && p.time === day ? previousEquity : NaN;
      expected = day;
      valid = p.time === day && Number.isFinite(baseline);
    }
    const end = p.time + intervalMs;
    if (p.time !== expected || end > day + dayMs) valid = false;
    expected = end;
    last = p.equity;
    previousEnd = end;
    previousEquity = p.equity;
  }
  finish();
  const n = returns.length, mean = n ? returns.reduce((s, r) => s + r, 0) / n : 0, variance = n > 1 ? returns.reduce((s, r) => s + (r - mean) ** 2, 0) / (n - 1) : 0;
  const reason = invalid ? "invalid daily equity" : n < 2 ? "insufficient periods" : variance <= 1e-24 && Math.abs(mean) > 1e-12 ? "zero return variance" : null;
  return { sharpe: reason ? null : variance > 1e-24 ? mean / Math.sqrt(variance) * Math.sqrt(annual) : 0, sharpePeriods: n, sharpePeriod: "UTC day", sharpeReason: reason };
}
__name(dailySharpe, "dailySharpe");
function backtestStats(curve, trades, initialCapital, intervalMs, periodsPerYear) {
  const last = curve.at(-1)?.equity ?? initialCapital;
  let peak = initialCapital, drawdown = 0, amount = 0;
  for (const p of curve) {
    peak = Math.max(peak, p.equity);
    const loss = peak - p.equity;
    amount = Math.max(amount, loss);
    if (peak > 0) drawdown = Math.max(drawdown, loss / peak);
  }
  const annual = periodsPerYear ?? 365;
  const grossProfit = trades.reduce((s, t) => s + Math.max(0, t.pnl), 0), grossLoss = trades.reduce((s, t) => s + Math.max(0, -t.pnl), 0);
  return { netProfit: last - initialCapital, netPercent: 100 * (last / initialCapital - 1), winRate: trades.length ? 100 * trades.filter((t) => t.pnl > 0).length / trades.length : 0, maxDrawdown: 100 * drawdown, maxDrawdownAmount: amount, ...dailySharpe(curve, initialCapital, intervalMs, annual), profitFactor: grossLoss ? grossProfit / grossLoss : null, profitFactorInfinite: grossLoss === 0 && grossProfit > 0, tradeCount: trades.length, grossProfit, grossLoss, periodsPerYear: annual };
}
__name(backtestStats, "backtestStats");
function createBacktestSession(input, options = {}) {
  if (!Array.isArray(input) || !input.length) throw RangeError("Backtest needs real history bars");
  const bars = input.map((r, i) => {
    const b = Object.freeze(checkedCandle(r));
    if (i && b.time <= input[i - 1].time) throw RangeError("Backtest bars must be ordered with unique timestamps");
    return b;
  });
  const initialCapital = positive(options.initialCapital ?? 1e4, "initialCapital"), size = positive(options.size ?? 1, "size"), fee = feeFraction(options.fees), slip = finite(options.slippage ?? 0, "slippage") / 1e4;
  if (slip >= 1) throw RangeError("Backtest slippage must be < 10000 bps");
  const intervalMs = positive(options.intervalMs ?? (bars.length > 1 ? bars[1].time - bars[0].time : 6e4), "intervalMs");
  if (options.periodsPerYear !== void 0) positive(options.periodsPerYear, "periodsPerYear");
  if (options.volumeBasis !== void 0 && !["base", "quote"].includes(options.volumeBasis)) throw TypeError("Backtest volumeBasis must be base or quote");
  const strategy = typeof options.strategy === "function" ? options.strategy : builtinStrategies[options.strategy ?? "EMA_CROSS"];
  if (typeof strategy !== "function") throw TypeError("Unknown backtest strategy " + options.strategy);
  if (options.params !== void 0 && (!options.params || typeof options.params !== "object" || Array.isArray(options.params) || Object.entries(options.params).some(([k, v]) => ["__proto__", "constructor", "prototype"].includes(k) || !["number", "string", "boolean"].includes(typeof v) || typeof v === "number" && !Number.isFinite(v)))) throw TypeError("Backtest params must be finite scalar JSON values");
  const params = Object.freeze({ ...options.params });
  let cash = initialCapital, position = null, current = -1, done = false, lastResult;
  const trades = [], equity = [], events = [], runners = /* @__PURE__ */ new Map(), packed = Float64Array.from(bars.flatMap((b) => [b.open, b.high, b.low, b.close, b.volume]));
  function index(i) {
    if (!Number.isInteger(i) || i < 0 || i > current) throw RangeError("Backtest look-ahead/index guard: " + i + " at bar " + current);
    return i;
  }
  __name(index, "index");
  const read = /* @__PURE__ */ __name((i) => bars[index(i)], "read"), fill = /* @__PURE__ */ __name((price, buy) => price * (1 + (buy ? slip : -slip)), "fill");
  function exit(reason) {
    if (!position) return;
    const p = position, b = bars[current], price = fill(b.close, p.side === "short"), exitFee = Math.abs(price * p.quantity) * fee, pnl = (p.side === "long" ? 1 : -1) * p.quantity * (price - p.entryPrice) - p.entryFee - exitFee;
    cash += (p.side === "long" ? 1 : -1) * p.quantity * (price - p.entryPrice) - exitFee;
    trades.push({ ...p, exitTime: b.time, exitIndex: current, exitPrice: price, exitFee, fees: p.entryFee + exitFee, pnl, returnPercent: 100 * pnl / (p.entryPrice * p.quantity), reason });
    events.push({ time: b.time, price, index: current, side: p.side === "long" ? "sell" : "buy", action: p.side === "long" ? "多出" : "空出" });
    position = null;
  }
  __name(exit, "exit");
  function enter(side, quantity) {
    if (position?.side === side) return;
    if (position) exit("reverse");
    const b = bars[current], price = fill(b.close, side === "long"), entryFee = price * quantity * fee;
    cash -= entryFee;
    position = { side, quantity, entryTime: b.time, entryIndex: current, entryPrice: price, entryFee };
    events.push({ time: b.time, price, index: current, side: side === "long" ? "buy" : "sell", action: side === "long" ? "多入" : "空入" });
  }
  __name(enter, "enter");
  const mark = /* @__PURE__ */ __name(() => cash + (position ? (position.side === "long" ? 1 : -1) * position.quantity * (bars[current].close - position.entryPrice) : 0), "mark");
  const api = { get done() {
    return done;
  }, get progress() {
    return (current + 1) / bars.length;
  }, step(limit = 512) {
    if (done) return;
    const end = Math.min(bars.length, current + 1 + limit);
    while (current + 1 < end) {
      if (options.signal?.aborted) throw abortError();
      current++;
      let intent;
      const ctx = {
        i: current,
        length: current + 1,
        bar: bars[current],
        params,
        get position() {
          return position && Object.freeze({ ...position });
        },
        get equity() {
          return mark();
        },
        barAt: read,
        indicator(id, parameters = {}, output = "value", at = current) {
          index(at);
          const key = id + ":" + JSON.stringify(Object.entries(parameters).sort(([a], [b]) => a.localeCompare(b)));
          let entry = runners.get(key);
          if (!entry) {
            entry = { runner: createIndicatorRunner(id, parameters), length: 0 };
            runners.set(key, entry);
          }
          if (entry.length !== current + 1) {
            entry.runner.setData({ bars: packed.subarray(0, (current + 1) * 5), length: current + 1, time: /* @__PURE__ */ __name((i) => read(i).time, "time"), volumeBasis: options.volumeBasis || "base" }, entry.length);
            entry.values = entry.runner.get();
            entry.length = current + 1;
          }
          if (!Object.hasOwn(entry.values, output)) throw TypeError("Backtest indicator " + id + " output " + output + " not found");
          return entry.values[output][at];
        },
        long: /* @__PURE__ */ __name((q = size) => {
          intent = { side: "long", quantity: positive(q, "quantity") };
        }, "long"),
        short: /* @__PURE__ */ __name((q = size) => {
          intent = { side: "short", quantity: positive(q, "quantity") };
        }, "short"),
        close: /* @__PURE__ */ __name(() => {
          intent = { side: "flat" };
        }, "close")
      };
      for (const key of ["open", "high", "low", "close", "volume", "time"]) {
        if (key === "close") continue;
        ctx[key] = (at = current) => read(at)[key];
      }
      ctx.price = (at = current) => read(at).close;
      const result = strategy(Object.freeze(ctx));
      if (result && typeof result.then === "function") {
        Promise.resolve(result).catch(() => {
        });
        throw TypeError("Backtest strategy must be synchronous");
      }
      if (intent?.side === "flat") exit("signal");
      else if (intent) enter(intent.side, intent.quantity);
      if (current === bars.length - 1) {
        exit("end");
        done = true;
      }
      const value = mark();
      if (!Number.isFinite(value)) throw RangeError("Backtest arithmetic overflow at bar " + current);
      equity.push({ time: bars[current].time, equity: value });
    }
  }, result() {
    if (!done) throw Error("Backtest is not complete");
    return lastResult ??= { strategy: typeof options.strategy === "string" ? options.strategy : "custom", params: { ...params }, initialCapital, intervalMs, fees: fee, slippage: slip * 1e4, size, trades, equity, events, stats: backtestStats(equity, trades, initialCapital, intervalMs, options.periodsPerYear), assumptions: { fill: "signal-bar close, adverse slippage", liquidateAtEnd: true, pyramiding: false, capitalConstraints: false, shortBorrowCosts: false, zeroRiskFreeRate: true } };
  } };
  return api;
}
__name(createBacktestSession, "createBacktestSession");
function abortError() {
  const error = Error("Backtest cancelled");
  error.name = "AbortError";
  return error;
}
__name(abortError, "abortError");
async function runBacktestAsync(bars, options = {}) {
  const session = createBacktestSession(bars, options);
  while (!session.done) {
    session.step(512);
    options.onProgress?.(session.progress);
    if (!session.done) await new Promise((r) => setTimeout(r, 0));
  }
  return session.result();
}
__name(runBacktestAsync, "runBacktestAsync");

export {
  feeFraction,
  builtinStrategies,
  backtestStats,
  abortError,
  runBacktestAsync
};
