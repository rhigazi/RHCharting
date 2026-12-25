/* Readable contributor build; production uses direct.mjs. */
import {
  __name
} from "./direct-dev-chunk-XDJNM3OZ.mjs";

// src/dense-series.mjs
function candleColumns(bars, start, end, x, out = [], pool) {
  let last, used = 0;
  for (let i = start; i < end; i++) {
    const pixel = Math.floor(x(i)), j = i * 5;
    if (last?.pixel === pixel) {
      last.high = Math.max(last.high, bars[j + 1]);
      last.low = Math.min(last.low, bars[j + 2]);
      last.close = bars[j + 3];
      last.volume += bars[j + 4];
      last.last = i;
    } else {
      last = pool ? pool[used] ??= {} : {};
      last.pixel = pixel;
      last.first = last.last = i;
      last.open = bars[j];
      last.high = bars[j + 1];
      last.low = bars[j + 2];
      last.close = bars[j + 3];
      last.volume = bars[j + 4];
      out[used++] = last;
    }
  }
  out.length = used;
  return out;
}
__name(candleColumns, "candleColumns");
function lineSamples(values, start, end, x) {
  const out = [];
  let first = -1, last, min, max, column;
  function flush() {
    if (first < 0) return;
    out.push(first);
    const earlier = Math.min(min, max), later = Math.max(min, max);
    if (earlier !== first && earlier !== last) out.push(earlier);
    if (later !== earlier && later !== first && later !== last) out.push(later);
    if (last !== first) out.push(last);
    first = -1;
  }
  __name(flush, "flush");
  for (let i = start; i < end; i++) {
    if (!Number.isFinite(values[i])) {
      flush();
      if (out.at(-1) !== null) out.push(null);
      continue;
    }
    const pixel = Math.floor(x(i));
    if (first < 0 || column !== pixel) {
      flush();
      column = pixel;
      first = min = max = i;
    } else {
      if (values[i] < values[min]) min = i;
      if (values[i] > values[max]) max = i;
    }
    last = i;
  }
  flush();
  return out;
}
__name(lineSamples, "lineSamples");
function denseWalletBins(buckets, x, width, binWidth = 40) {
  const bins = /* @__PURE__ */ new Map();
  for (const bucket of buckets) {
    const px = x(bucket.bar);
    if (px < 0 || px >= width) continue;
    const key = "dense:" + bucket.side + ":" + Math.floor(px / binWidth);
    let group = bins.get(key);
    if (!group) {
      group = { key, side: bucket.side, trades: [], buckets: [] };
      bins.set(key, group);
    }
    group.trades.push(...bucket.trades);
    group.buckets.push(bucket);
  }
  return bins;
}
__name(denseWalletBins, "denseWalletBins");
function createCandleLODCache(reuse = false) {
  const pool = reuse ? [] : void 0, buffer = reuse ? [] : void 0;
  let last;
  return (bars, start, end, x, revision) => {
    const left = x(start), right = x(end - 1);
    if (last && last.bars === bars && last.start === start && last.end === end && last.left === left && last.right === right && last.revision === revision) return last.columns;
    const columns = candleColumns(bars, start, end, x, buffer, pool);
    last = { bars, start, end, left, right, revision, columns };
    return columns;
  };
}
__name(createCandleLODCache, "createCandleLODCache");

export {
  candleColumns,
  lineSamples,
  denseWalletBins,
  createCandleLODCache
};
