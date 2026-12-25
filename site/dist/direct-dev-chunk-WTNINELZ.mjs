/* Readable contributor build; production uses direct.mjs. */
import {
  __name
} from "./direct-dev-chunk-XDJNM3OZ.mjs";

// src/wallet-events.mjs
function walletIdentity(trade) {
  return trade.walletId ? "id:" + (trade._caseSensitive ? trade.walletId.trim() : trade.walletId.trim().toLowerCase()) : "label:" + trade.wallet.trim();
}
__name(walletIdentity, "walletIdentity");
function stackWalletEvents(buckets) {
  const result = [];
  for (const bucket of buckets) {
    const wallets = /* @__PURE__ */ new Map(), stackKey = String(bucket.time ?? bucket.bar) + ":" + bucket.side;
    for (const trade of bucket.trades) {
      const key = walletIdentity(trade);
      if (!wallets.has(key)) wallets.set(key, []);
      wallets.get(key).push(trade);
    }
    const rows = [...wallets.entries()];
    for (let rank = 0; rank < Math.min(3, rows.length); rank++) {
      const [wallet, trades] = rows[rank];
      result.push({ key: stackKey + ":" + wallet, stackKey, rank, primary: rank === 0, overflow: false, trades, allTrades: bucket.trades, bar: bucket.bar, side: bucket.side });
    }
    if (rows.length > 3) result.push({ key: stackKey + ":more", stackKey, rank: 3, primary: false, overflow: true, remaining: rows.length - 3, trades: rows.slice(3).flatMap(([, fills]) => fills), allTrades: bucket.trades, bar: bucket.bar, side: bucket.side });
  }
  return result;
}
__name(stackWalletEvents, "stackWalletEvents");
function summarizeWalletEvent(trades) {
  const known = trades.filter((t) => t.quantity !== null && t.quantity !== void 0 && Number.isFinite(Number(t.quantity)) && Number(t.quantity) >= 0);
  const amount = known.reduce((sum, t) => sum + Number(t.quantity), 0);
  const price = amount > 0 ? known.reduce((sum, t) => sum + t.price * Number(t.quantity), 0) / amount : trades.at(-1)?.price;
  return { count: trades.length, amount: known.length === trades.length ? amount : null, price, time: trades.at(-1)?.time };
}
__name(summarizeWalletEvent, "summarizeWalletEvent");
function createWalletVisibility(key, storage = globalThis.localStorage) {
  let mode = "all", hidden = /* @__PURE__ */ new Map(), revision = 0;
  try {
    const data = JSON.parse(storage?.getItem(key) || "null");
    if (data?.version === 1) {
      if (["all", "buy", "sell"].includes(data.mode)) mode = data.mode;
      if (Array.isArray(data.hidden)) hidden = new Map(data.hidden.filter((r) => r && typeof r.key === "string" && typeof r.label === "string").map((r) => [r.key, { ...r }]));
    }
  } catch {
  }
  function save() {
    revision++;
    try {
      storage?.setItem(key, JSON.stringify({ version: 1, mode, hidden: [...hidden.values()] }));
    } catch {
    }
  }
  __name(save, "save");
  return {
    get revision() {
      return revision;
    },
    get mode() {
      return mode;
    },
    get hidden() {
      return [...hidden.values()].map((r) => ({ ...r }));
    },
    allows: /* @__PURE__ */ __name((trade) => !hidden.has(walletIdentity(trade)) && (mode === "all" || mode === trade.side), "allows"),
    setMode(value) {
      if (!["all", "buy", "sell"].includes(value)) return false;
      mode = value;
      save();
      return true;
    },
    hide(trade) {
      const id = walletIdentity(trade);
      hidden.set(id, { key: id, label: trade.wallet, walletId: trade.walletId || "" });
      save();
    },
    restore(id) {
      hidden.delete(id);
      save();
    }
  };
}
__name(createWalletVisibility, "createWalletVisibility");
function applyMarkerPlacementState(button, position) {
  const hidden = !!position.hidden;
  if (button.hidden !== hidden) button.hidden = hidden;
  if (hidden) {
    if (button.dataset.placement !== void 0) delete button.dataset.placement;
    if (button.dataset.anchorX !== void 0) delete button.dataset.anchorX;
    return false;
  }
  if (button.dataset.placement !== position.mode) button.dataset.placement = position.mode;
  return true;
}
__name(applyMarkerPlacementState, "applyMarkerPlacementState");

export {
  stackWalletEvents,
  summarizeWalletEvent,
  createWalletVisibility,
  applyMarkerPlacementState
};
