/* Readable contributor build; production uses direct.mjs. */
import {
  numericFont,
  rectsOverlap
} from "./direct-dev-chunk-R3EELA3Z.mjs";
import {
  applyMarkerPlacementState,
  stackWalletEvents,
  summarizeWalletEvent
} from "./direct-dev-chunk-WTNINELZ.mjs";
import {
  identiconData,
  paintIdenticon
} from "./direct-dev-chunk-MOJ4UILO.mjs";
import {
  formatVolume
} from "./direct-dev-chunk-CHDUIURP.mjs";
import {
  tradeSource
} from "./direct-dev-chunk-ALBW6P3L.mjs";
import {
  perfMeasure
} from "./direct-dev-chunk-XUJYFIWQ.mjs";
import {
  denseWalletBins
} from "./direct-dev-chunk-3656T56W.mjs";
import {
  __name
} from "./direct-dev-chunk-XDJNM3OZ.mjs";

// src/marker-label.mjs
function markerTradeLabel(trades) {
  if (!trades.length) return "";
  const usd = trades.every((t) => Number.isFinite(t.usd) && t.usd >= 0), amount = usd ? trades.reduce((n, t) => n + t.usd, 0) : trades.every((t) => t.quantity !== null && Number.isFinite(Number(t.quantity)) && Number(t.quantity) >= 0) ? trades.reduce((n, t) => n + Number(t.quantity), 0) : null;
  if (amount === null || !Number.isFinite(amount)) return "";
  return (trades[0].side === "buy" ? "B +" : "S −") + (usd ? "$" : "") + formatVolume(amount);
}
__name(markerTradeLabel, "markerTradeLabel");
var markerAmountVisible = /* @__PURE__ */ __name((mobile, whale, active) => !mobile || !!whale || !!active, "markerAmountVisible");

// src/hover-card.mjs
function placeHoverCard({ width, height, bounds, protectedRects = [], latestY, gap = 8 }) {
  const left = bounds.left + gap, right = left + width;
  if (width <= 0 || height <= 0 || right > bounds.right - gap) return null;
  const legendFloor = Math.max(bounds.top, ...protectedRects.filter((r) => r.kind === "legend" && r.left < right && r.right > left && r.top <= bounds.top + 32).map((r) => r.bottom));
  const top = Math.max(bounds.top + gap, legendFloor + gap), bottom = bounds.bottom - gap - height;
  const preferBottom = Number.isFinite(latestY) && latestY < bounds.top + (bounds.bottom - bounds.top) / 2;
  const candidates = preferBottom ? [[bottom, "bottom-left"], [top, "top-left"]] : [[top, "top-left"], [bottom, "bottom-left"]];
  for (const [y, anchor] of candidates) {
    const box = { left, right, top: y, bottom: y + height };
    if (box.top >= bounds.top + gap && box.bottom <= bounds.bottom - gap && !protectedRects.some((r) => rectsOverlap(box, r, 2))) return { box, anchor };
  }
  return null;
}
__name(placeHoverCard, "placeHoverCard");

// src/marker-placement.mjs
function contains(bounds, box) {
  return box.left >= bounds.left && box.right <= bounds.right && box.top >= bounds.top && box.bottom <= bounds.bottom;
}
__name(contains, "contains");
function union(rects) {
  return { left: Math.min(...rects.map((r) => r.left)), right: Math.max(...rects.map((r) => r.right)), top: Math.min(...rects.map((r) => r.top)), bottom: Math.max(...rects.map((r) => r.bottom)) };
}
__name(union, "union");
function placeMarkers(...args) {
  return perfMeasure("placement", () => place(...args));
}
__name(placeMarkers, "placeMarkers");
function place(markers, { bounds, edgeBounds, protectedRects = [], candleRects = [], slotWidth }) {
  const placed = [], occupied = [];
  const safe = /* @__PURE__ */ __name((box, area) => contains(area, box) && !protectedRects.some((r) => rectsOverlap(box, r, 2)) && !occupied.some((r) => rectsOverlap(box, r)), "safe");
  for (const marker of markers) {
    const { size, x: anchorX, wickY, side, pillWidth = 0, key, stackIndex = 0, overflow = false, preferredNudge = 0 } = marker, buy = side === "buy";
    let result;
    const nudges = [.../* @__PURE__ */ new Set([Math.max(-slotWidth, Math.min(slotWidth, preferredNudge)), 0, -slotWidth, slotWidth])];
    for (const dx of marker.forceEdge ? [] : nudges) {
      for (const extra of [0, size * 0.5, size, size * 1.5, size * 2]) {
        const fw = overflow ? Math.max(18, pillWidth) : size, fh = overflow ? 16 : size;
        const x = anchorX + dx, y = wickY + (buy ? 1 : -1) * (fh / 2 + 8 + stackIndex * (size + 2) + extra);
        const face = { left: x - fw / 2, right: x + fw / 2, top: y - fh / 2, bottom: y + fh / 2 };
        const from = buy ? face.top : face.bottom, targetY = Number.isFinite(marker.tradeY) ? marker.tradeY : wickY;
        const vx = anchorX - x, vy = targetY - from, length = Math.hypot(vx, vy), ratio = Math.min(1, (stackIndex ? 1 : 14) / (length || 1));
        const stem = overflow ? null : { x, from, toX: x + vx * ratio, to: from + vy * ratio };
        const stemBox = stem ? { left: Math.min(x, stem.toX) - 0.5, right: Math.max(x, stem.toX) + 0.5, top: Math.min(from, stem.to), bottom: Math.max(from, stem.to) } : face;
        for (const flip of [false, true]) {
          const pill = !overflow && pillWidth ? { left: flip ? face.left - 3 - pillWidth : face.right + 3, right: flip ? face.left - 3 : face.right + 3 + pillWidth, top: face.top + 1, bottom: face.top + 15 } : null;
          const badge = !overflow ? { left: face.right - 12, right: face.right, top: face.bottom - 12, bottom: face.bottom } : null;
          const glow = marker.effectPad ? { left: face.left - marker.effectPad, right: face.right + marker.effectPad, top: face.top - marker.effectPad, bottom: face.bottom + marker.effectPad } : face;
          const box = union([glow, stemBox, ...pill ? [pill] : []]);
          if (safe(box, bounds) && !candleRects.some((r) => rectsOverlap(glow, r, 2) || pill && rectsOverlap(pill, r, 2))) {
            result = { key, mode: overflow ? "overflow" : "avatar", x, y, size: fw, height: fh, flip, box, face, pill, badge, stem };
            break;
          }
        }
        if (result) break;
      }
      if (result) break;
    }
    if (!result) {
      const textWidth = Math.max(10, marker.edgeWidth || pillWidth), height = 10, y = edgeBounds.top + (buy ? 18 : 6);
      const tickX = Math.max(edgeBounds.left + 1, Math.min(edgeBounds.right - 1, anchorX));
      const tick = { left: tickX - 1, right: tickX + 1, top: y - 3, bottom: y + 3 };
      for (const flip of [false, true]) {
        const pill = { left: flip ? tickX - 4 - textWidth : tickX + 4, right: flip ? tickX - 4 : tickX + 4 + textWidth, top: y - height / 2, bottom: y + height / 2 };
        const box = union([tick, pill]);
        if (safe(box, edgeBounds)) {
          result = { key, mode: "edge", x: (box.left + box.right) / 2, y, size: box.right - box.left, height, box, tickX, tickOffset: tick.left - box.left, pillOffset: pill.left - box.left };
          break;
        }
      }
      if (!result) result = { key, mode: "edge", hidden: true, reason: "no-safe-axis-space" };
    }
    placed.push(result);
    if (!result.hidden) occupied.push(result.box);
  }
  const candidates = new Map(markers.map((marker) => [marker.key, marker]));
  for (const result of placed) {
    const marker = candidates.get(result.key);
    if (result.hidden || result.mode !== "avatar" || !marker.labelWidth) continue;
    const { face } = result, width = marker.labelWidth, top = result.y - 7, bottom = result.y + 7;
    const right = { left: face.right + 4, right: face.right + 4 + width, top, bottom }, left = { left: face.left - 4 - width, right: face.left - 4, top, bottom };
    for (const box of result.pill ? result.flip ? [right, left] : [left, right] : [right, left]) {
      const combined = union([result.box, box]);
      if (contains(bounds, combined) && !protectedRects.some((r) => rectsOverlap(combined, r, 2)) && !candleRects.some((r) => rectsOverlap(box, r, 2)) && !occupied.some((r) => r !== result.box && rectsOverlap(combined, r))) {
        const at = occupied.indexOf(result.box);
        result.labelBox = box;
        result.box = combined;
        occupied[at] = combined;
        break;
      }
    }
  }
  return placed;
}
__name(place, "place");

// src/trade-list.mjs
function fillTradeList(list, rows, formatPrice, select) {
  for (const t of rows.slice(-5).reverse()) {
    const btn = list.ownerDocument.createElement("button");
    btn.className = "trade-row";
    const badge = list.ownerDocument.createElement("b"), name = list.ownerDocument.createElement("span"), price = list.ownerDocument.createElement("strong");
    badge.className = t.side === "buy" ? "rise" : "fall";
    badge.textContent = t.side === "buy" ? "买" : "卖";
    name.textContent = t.wallet;
    const at = list.ownerDocument.createElement("small");
    at.textContent = new Date(t.time).toISOString().slice(11, 19) + " UTC";
    name.append(at);
    price.textContent = formatPrice(t.price);
    btn.append(badge, name, price);
    btn.onclick = () => select(t, badge.textContent);
    list.append(btn);
  }
}
__name(fillTradeList, "fillTradeList");

// src/markers.js
function tradeWalletKey(trade) {
  return trade.walletId ? "id:" + trade.walletId : "label:" + trade.wallet;
}
__name(tradeWalletKey, "tradeWalletKey");
function createTradeLayer(root, detail, opts = {}) {
  const doc = root.ownerDocument;
  const events = root.getRootNode();
  const halfBadge = 28;
  let hoverStack = null;
  let candleCache, eventCache, faded = false;
  const avatarCache = /* @__PURE__ */ new Map();
  let placements = [];
  const groups = /* @__PURE__ */ new Map();
  const empty = opts.emptyText || "";
  let trades = [];
  let revision = 0;
  let lastView = [];
  let selection = null;
  let selectedButton = null;
  let selectedPoint = null;
  let hovered = null, hoverTimer;
  let focused = null;
  let plot = null;
  let memberListOpen = false;
  let walletQuery = "";
  const walletPageSize = 16;
  let walletLimit = walletPageSize;
  root.classList.add("trade-layer");
  root.style.pointerEvents = "none";
  detail.classList.add("trade-detail");
  detail.setAttribute("aria-live", "polite");
  const make = /* @__PURE__ */ __name((tag, name, text) => {
    const node = doc.createElement(tag);
    node.className = name;
    if (text !== void 0) node.textContent = text;
    return node;
  }, "make");
  const lines = make("canvas", "trade-anchors");
  lines.setAttribute("aria-hidden", "true");
  lines.hidden = true;
  root.append(lines);
  let pen, labelPen;
  function paintAnchors() {
    if (!plot) return;
    const visible = [...groups.values()].some((g) => g.stem && g.button.isConnected);
    if (lines.hidden === visible) lines.hidden = !visible;
    if (!visible) return;
    const { width, bottom } = plot, ratio = doc.defaultView.devicePixelRatio;
    const height = Math.ceil(Math.max(bottom + 24, plot.edgeBottom || 0)), pw = Math.round(width * ratio), ph = Math.round(height * ratio);
    if (lines.width !== pw) lines.width = pw;
    if (lines.height !== ph) lines.height = ph;
    if (lines.style.width !== width + "px") lines.style.width = width + "px";
    if (lines.style.height !== height + "px") lines.style.height = height + "px";
    pen ??= lines.getContext("2d");
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    pen.clearRect(0, 0, width, height);
    for (const group of groups.values()) {
      if (!group.stem || !group.button.isConnected) continue;
      const active = group === hovered || group === focused || selectedButton === group.button;
      pen.strokeStyle = group.ink || doc.defaultView.getComputedStyle(group.button).color;
      pen.globalAlpha = active ? 1 : 0.5;
      pen.lineWidth = 1;
      const { x, from, to, toX = x } = group.stem;
      pen.beginPath();
      pen.moveTo(x, from);
      pen.lineTo(toX, to);
      pen.stroke();
    }
    pen.globalAlpha = 1;
  }
  __name(paintAnchors, "paintAnchors");
  async function attachPortrait(face, url, visible) {
    const load = true ? (await import("./direct-dev-avatar-image-SH24TUM6.mjs")).loadAvatarImage : loadAvatarImage;
    if (!visible || visible()) load(face, url);
  }
  __name(attachPortrait, "attachPortrait");
  function avatar(trade, forMarker = false) {
    const node = make("span", "trade-avatar", "");
    const identity = trade.walletId ? trade._caseSensitive ? trade.walletId : trade.walletId.toLowerCase() : trade.wallet;
    const { hue } = identiconData(identity);
    node.setAttribute("aria-hidden", "true");
    node.style.setProperty("--trade-avatar-hue", hue);
    let portrait = avatarCache.get(identity);
    if (!portrait) {
      const canvas = doc.createElement("canvas");
      canvas.width = canvas.height = 40;
      paintIdenticon(canvas, identity);
      portrait = canvas.toDataURL();
      avatarCache.set(identity, portrait);
    }
    node.style.backgroundImage = "url(" + JSON.stringify(portrait) + ")";
    node.style.backgroundSize = "cover";
    if (trade.avatar && !forMarker) queueMicrotask(() => attachPortrait(node, trade.avatar));
    return node;
  }
  __name(avatar, "avatar");
  function normalize(input, key) {
    if (!input || typeof input.wallet !== "string" || !input.wallet.trim()) return null;
    if (input.side !== "buy" && input.side !== "sell") return null;
    const isISO = typeof input.time === "string" && /^\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:\d\d)$/i.test(input.time);
    const time = isISO ? Date.parse(input.time) : typeof input.time === "number" ? input.time : NaN;
    const price = typeof input.price === "number" || typeof input.price === "string" && input.price.trim() ? Number(input.price) : NaN;
    const quantity = input.quantity ?? input.amount;
    if (!Number.isFinite(time) || Math.abs(time) > 864e13 || !Number.isFinite(price) || price <= 0) return null;
    return {
      key,
      time,
      price,
      usd: Number.isFinite(input.usd) && input.usd >= 0 ? input.usd : void 0,
      priceText: String(input.price),
      source: tradeSource(input.source),
      _caseSensitive: input._caseSensitive === true,
      tx: typeof input.tx === "string" ? input.tx : void 0,
      chain: typeof input.chain === "string" ? input.chain : void 0,
      walletId: typeof input.walletId === "string" ? input.walletId.trim() : "",
      wallet: input.wallet.trim(),
      side: input.side,
      avatar: input.avatar || input.avatarUrl || input.image,
      quantity: typeof quantity === "string" && quantity.trim() || Number.isFinite(quantity) ? String(quantity) : null
    };
  }
  __name(normalize, "normalize");
  function setTrades(input) {
    const selectedTrade = selection === null ? null : trades.find((t) => t.key === selection);
    trades = (Array.isArray(input) ? input : []).map(normalize).filter(Boolean).sort((a, b) => a.time - b.time || a.key - b.key);
    opts.effects?.ingest(trades);
    revision++;
    candleCache = eventCache = null;
    if (avatarCache.size) {
      const identities = new Set(trades.map((t) => t.walletId ? t._caseSensitive ? t.walletId : t.walletId.toLowerCase() : t.wallet));
      for (const id of avatarCache.keys()) if (!identities.has(id)) avatarCache.delete(id);
    }
    if (selectedTrade) {
      const preserved = trades.find((t) => t.time === selectedTrade.time && tradeWalletKey(t) === tradeWalletKey(selectedTrade) && t.side === selectedTrade.side && t.price === selectedTrade.price && t.quantity === selectedTrade.quantity && t.source?.url === selectedTrade.source?.url && t.source?.label === selectedTrade.source?.label);
      if (preserved) {
        selection = preserved.key;
        return;
      }
    }
    if (selection === null && hovered?.hoverPreview) return;
    clearSelection();
  }
  __name(setTrades, "setTrades");
  function lowerBound(time) {
    let low = 0;
    let high = trades.length;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (trades[mid].time < time) low = mid + 1;
      else high = mid;
    }
    return low;
  }
  __name(lowerBound, "lowerBound");
  function hasVisible(startTime, endTime) {
    return Number.isFinite(startTime) && Number.isFinite(endTime) && startTime < endTime && lowerBound(startTime) < lowerBound(endTime);
  }
  __name(hasVisible, "hasVisible");
  function clearSelection() {
    clearTimeout(hoverTimer);
    for (const group of groups.values()) group.hoverPreview = false;
    selection = null;
    memberListOpen = false;
    walletQuery = "";
    walletLimit = walletPageSize;
    selectedButton?.setAttribute("aria-pressed", "false");
    selectedButton = null;
    selectedPoint = null;
    paintAnchors();
    detail.replaceChildren();
    delete detail.dataset.preview;
    if (empty) detail.textContent = empty;
    hoverStack = null;
    opts.redraw?.();
    detail.hidden = !empty;
  }
  __name(clearSelection, "clearSelection");
  function positionDetail(button = selectedButton) {
    if (!button || !plot) return;
    const chart = detail.offsetParent;
    if (!chart) return;
    const box = chart.getBoundingClientRect();
    let pin = button.getBoundingClientRect();
    if (button.hidden && selectedPoint?.button === button && selectedPoint.point) {
      const { x, y } = selectedPoint.point, origin = root.getBoundingClientRect();
      pin = { left: origin.left + x, right: origin.left + x, top: origin.top + y, width: 0, height: 0 };
    }
    if (detail.dataset.preview === "true") {
      const origin = root.getBoundingClientRect();
      detail.style.maxWidth = Math.max(0, Math.min(280, plot.width - 16)) + "px";
      const size = detail.getBoundingClientRect(), band = plot.protectedRects.find((r) => r.kind === "last-price-band");
      const candidate = placeHoverCard({
        width: size.width,
        height: size.height,
        bounds: { left: Math.max(0, box.left - origin.left), right: Math.min(plot.width, box.right - origin.left), top: Math.max(plot.top, box.top - origin.top), bottom: Math.min(plot.bottom, box.bottom - origin.top) },
        protectedRects: [...plot.protectedRects, { left: pin.left - origin.left, right: pin.right - origin.left, top: pin.top - origin.top, bottom: pin.bottom - origin.top, kind: "hovered-marker" }],
        latestY: band ? (band.top + band.bottom) / 2 : void 0
      });
      detail.hidden = !candidate;
      if (!candidate) {
        delete detail.dataset.hoverPlacement;
        detail.dataset.hoverBlocked = "true";
        return;
      }
      delete detail.dataset.hoverBlocked;
      detail.dataset.hoverPlacement = candidate.anchor;
      detail.style.left = origin.left - box.left + candidate.box.left + "px";
      detail.style.top = origin.top - box.top + candidate.box.top + "px";
      return;
    }
    detail.style.maxWidth = "";
    delete detail.dataset.hoverPlacement;
    delete detail.dataset.hoverBlocked;
    const gap = 8, width = detail.offsetWidth, height = detail.offsetHeight;
    const left = pin.left - box.left, right = pin.right - box.left, top = pin.top - box.top;
    const fitsRight = right + gap + width <= box.width - gap;
    const fitsLeft = left - width - gap >= gap;
    const nextX = fitsRight ? right + gap : fitsLeft ? left - width - gap : left + (pin.width - width) / 2;
    const nextY = fitsRight || fitsLeft ? top + (pin.height - height) / 2 : top + pin.height + gap + height <= box.height - gap ? top + pin.height + gap : top - height - gap;
    detail.style.left = Math.max(gap, Math.min(box.width - width - gap, nextX)) + "px";
    detail.style.top = Math.max(gap, Math.min(box.height - height - gap, nextY)) + "px";
  }
  __name(positionDetail, "positionDetail");
  root.parentElement?.closest("#plot-scroll")?.addEventListener("scroll", () => {
    if (selection !== null) positionDetail();
  }, { passive: true });
  function selectPoint(group, index) {
    selection = group.trades[index].key;
    selectedButton?.setAttribute("aria-pressed", "false");
    selectedButton = group.button;
    group.button.setAttribute("aria-pressed", "true");
    selectedPoint = { point: selectedAnchor(group, index), button: group.button };
    paintAnchors();
  }
  __name(selectPoint, "selectPoint");
  function action(label, className, onClick, accessibleLabel = label) {
    const button = make("button", className, label);
    button.type = "button";
    button.setAttribute("aria-label", accessibleLabel);
    button.onclick = onClick;
    return button;
  }
  __name(action, "action");
  function dismiss() {
    const button = selectedButton;
    clearSelection();
    button?.focus({ preventScroll: true });
  }
  __name(dismiss, "dismiss");
  events.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && selection !== null) {
      event.preventDefault();
      dismiss();
    }
  });
  function walletMembers(fills) {
    const members = /* @__PURE__ */ new Map();
    for (let i = 0; i < fills.length; i++) {
      const key = tradeWalletKey(fills[i]);
      let member = members.get(key);
      if (!member) {
        member = { trade: fills[i], indices: [] };
        members.set(key, member);
      }
      member.indices.push(i);
    }
    return members;
  }
  __name(walletMembers, "walletMembers");
  function direction(trade) {
    return make("span", "trade-direction trade-" + trade.side, trade.side === "buy" ? "买入" : "卖出");
  }
  __name(direction, "direction");
  let walletUI, walletUIPromise, walletIntent;
  const walletState = { get selection() {
    return selection;
  }, get memberListOpen() {
    return memberListOpen;
  }, set memberListOpen(value) {
    memberListOpen = value;
  }, get walletQuery() {
    return walletQuery;
  }, set walletQuery(value) {
    walletQuery = value;
  }, get walletLimit() {
    return walletLimit;
  }, set walletLimit(value) {
    walletLimit = value;
  } };
  function walletContext() {
    return { doc, events, detail, state: walletState, make, selectPoint, direction, action, dismiss, avatar, formatVolume, opts, positionDetail, tradeWalletKey, clearSelection, summarizeWalletEvent, walletPageSize };
  }
  __name(walletContext, "walletContext");
  function requestWalletUI(method, args) {
    const group = args[0];
    if (method === "previewGroup" && selection !== null) return;
    if (method !== "previewGroup") {
      selectPoint(group, args[1] || 0);
      memberListOpen = method === "showMembers";
      delete detail.dataset.preview;
    } else detail.dataset.preview = "true";
    if (walletUI) {
      walletUI[method](...args);
      return;
    }
    walletIntent = { method, args, selection };
    if (method === "previewGroup") detail.hidden = true;
    else {
      detail.textContent = "正在载入成交详情…";
      detail.hidden = false;
      positionDetail();
    }
    if (false) {
      walletUI = createWalletDetailUI(walletContext());
      walletUI[method](...args);
      return;
    }
    walletUIPromise ??= import("./direct-dev-wallet-detail-ui-GCLTAJXA.mjs").then(({ createWalletDetailUI: createWalletDetailUI2 }) => {
      walletUI = createWalletDetailUI2(walletContext());
      const intent = walletIntent, group2 = intent?.args[0];
      if (!group2?.button.isConnected || selection !== intent.selection) return;
      if (intent.method === "previewGroup" && (group2.button.hidden || hovered !== group2 || !group2.hoverPreview)) return;
      walletUI[intent.method](...intent.args);
    }).catch(() => {
      walletUIPromise = null;
      if (!detail.hidden) detail.textContent = "成交详情暂不可用 · 再次点击重试";
    });
  }
  __name(requestWalletUI, "requestWalletUI");
  function showMembers(...args) {
    requestWalletUI("showMembers", args);
  }
  __name(showMembers, "showMembers");
  function showGroup(...args) {
    requestWalletUI("showGroup", args);
  }
  __name(showGroup, "showGroup");
  function previewGroup(...args) {
    requestWalletUI("previewGroup", args);
  }
  __name(previewGroup, "previewGroup");
  detail.addEventListener("pointerenter", () => clearTimeout(hoverTimer));
  detail.addEventListener("pointerdown", () => {
    for (const group of groups.values()) group.hoverPreview = false;
  });
  detail.addEventListener("pointerleave", () => {
    hoverTimer = setTimeout(() => {
      for (const group of groups.values()) if (group.hoverPreview) {
        group.hoverPreview = false;
        clearSelection();
        break;
      }
    }, 160);
  });
  function createButton(group) {
    const button = make("button", "trade-marker");
    button.type = "button";
    button.style.pointerEvents = "auto";
    button.style.position = "absolute";
    button.style.transform = "translate(-50%, -50%)";
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("pointerenter", (event) => {
      if (event.pointerType === "touch") return;
      clearTimeout(hoverTimer);
      if ([...groups.values()].some((other) => other !== group && other.hoverPreview)) clearSelection();
      hovered = group;
      hoverStack = group.stackKey;
      if (selection === null) {
        previewGroup(group);
        group.hoverPreview = true;
      }
      opts.redraw?.();
      paintAnchors();
    });
    button.addEventListener("pointerleave", () => {
      if (hovered === group) hovered = null;
      if (group.hoverPreview) hoverTimer = setTimeout(() => {
        if (group.hoverPreview) {
          group.hoverPreview = false;
          clearSelection();
        }
      }, 160);
      opts.redraw?.();
      paintAnchors();
    });
    button.addEventListener("focus", () => {
      focused = group;
      hoverStack = group.stackKey;
      opts.redraw?.();
      paintAnchors();
    });
    button.addEventListener("blur", () => {
      if (focused === group) focused = null;
      if (!hovered && selection === null) hoverStack = null;
      opts.redraw?.();
      paintAnchors();
    });
    button.addEventListener("pointerdown", (event) => event.stopPropagation());
    button.addEventListener("dblclick", (event) => event.stopPropagation());
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      clearTimeout(hoverTimer);
      group.hoverPreview = false;
      const preferred = group.displayTrades?.[0]?.key;
      const index = group.trades.findIndex((trade) => trade.key === preferred);
      walletQuery = "";
      walletLimit = walletPageSize;
      if (group.overflow) showMembers(group, Math.max(index, 0));
      else showGroup(group, Math.max(index, 0));
    });
    return button;
  }
  __name(createButton, "createButton");
  function candleBuckets(key, first, right, start, end, interval, barTime, timeIndex) {
    if (candleCache && key.every((v, i) => Object.is(v, candleCache.key[i]))) return candleCache.buckets;
    const buckets = [];
    let bar = -1, nextOpen = -Infinity, validUntil = -Infinity, sides;
    const stop = lowerBound(right);
    for (let n = lowerBound(first); n < stop; n++) {
      const trade = trades[n];
      if (opts.visibility && !opts.visibility.allows(trade)) continue;
      if (trade.time >= nextOpen) {
        const position = timeIndex(trade.time);
        bar = Math.min(end - 1, Math.floor(position + Number.EPSILON * Math.max(1, Math.abs(position))));
        nextOpen = bar + 1 < end ? barTime(bar + 1) : right;
        validUntil = interval > 0 ? Math.min(nextOpen, barTime(bar) + interval) : nextOpen;
        sides = {};
      }
      if (bar < start || bar >= end || trade.time >= validUntil) continue;
      if (!sides[trade.side]) {
        sides[trade.side] = { bar, time: barTime(bar), side: trade.side, trades: [] };
        buckets.push(sides[trade.side]);
      }
      sides[trade.side].trades.push(trade);
    }
    candleCache = { key, buckets };
    return buckets;
  }
  __name(candleBuckets, "candleBuckets");
  function cluster(buckets, width, x, y, barLow, barHigh, top, bottom) {
    if (!eventCache || eventCache.buckets !== buckets) eventCache = { buckets, events: stackWalletEvents(buckets) };
    return eventCache.events.map((event) => {
      const px = x(event.bar), edge = event.side === "buy" ? barLow?.(event.bar) : barHigh?.(event.bar), py = y(Number.isFinite(edge) ? edge : event.trades[0].price);
      const fills = event.primary ? event.allTrades : event.trades;
      return { ...event, x: px, points: [{ x: px, y: py, bucket: { bar: event.bar, side: event.side, trades: fills } }] };
    }).filter((group) => group.x >= 0 && group.x < width && group.points[0].y >= top && group.points[0].y <= bottom);
  }
  __name(cluster, "cluster");
  function selectedAnchor(item, index) {
    for (const point of item.points) {
      if (index < point.bucket.trades.length) return point;
      index -= point.bucket.trades.length;
    }
  }
  __name(selectedAnchor, "selectedAnchor");
  function renderDense(buckets, { start, end, x, y, width, top, bottom, edgeBounds, bounds, protectedRects, candleRects = [] }) {
    const bins = denseWalletBins(buckets, x, width), style = doc.defaultView.getComputedStyle(root);
    const candidates = [];
    for (const [key, group] of bins) {
      let item = groups.get(key);
      if (!item) {
        item = { trades: [], overflow: true, get points() {
          return this._points ??= this.buckets.map((bucket) => ({ x: this.x(bucket.bar), y: this.y(bucket.trades[0].price), bucket }));
        }, get members() {
          return this._members ??= walletMembers(this.trades);
        } };
        item.button = createButton(item);
        root.append(item.button);
        groups.set(key, item);
      }
      item.trades = group.trades;
      item.displayTrades = group.trades;
      item.buckets = group.buckets;
      item.x = x;
      item.y = y;
      item._points = item._members = null;
      item.stackKey = key;
      item.stem = null;
      item.densePosition = null;
      item.ink = style.getPropertyValue(group.side === "buy" ? "--up" : "--down");
      const button = item.button, count = String(group.trades.length), title = (group.side === "buy" ? "买入" : "卖出") + " · " + count + " 笔成交", name = "trade-marker trade-edge trade-dense trade-" + group.side, aria = (group.side === "buy" ? "买入" : "卖出") + " · " + new Set(group.trades.map(tradeWalletKey)).size + " 个钱包 · " + count + " 笔成交";
      if (button.dataset.count !== count) button.dataset.count = count;
      if (button.title !== title) button.title = title;
      if (button.className !== name) {
        button.className = name;
        button.replaceChildren();
      }
      if (button.getAttribute("aria-label") !== aria) button.setAttribute("aria-label", aria);
      candidates.push({ key, x: x(group.buckets.at(-1).bar), wickY: bottom, side: group.side, size: 24, forceEdge: true, edgeWidth: Math.max(10, count.length * 7) });
    }
    for (const [key, item] of groups) if (!bins.has(key)) {
      if (hovered === item) {
        hovered = null;
        if (detail.dataset.preview === "true") clearSelection();
      }
      if (focused === item) focused = null;
      item.button.remove();
      groups.delete(key);
    }
    placements = placeMarkers(candidates, { bounds: bounds || { left: 0, right: width, top, bottom }, edgeBounds, protectedRects, candleRects, slotWidth: Math.abs(x(start + 1) - x(start)) });
    let current;
    for (const p of placements) {
      const item = groups.get(p.key), button = item.button;
      applyMarkerPlacementState(button, p);
      if (selection !== null) {
        const i = item.trades.findIndex((t) => t.key === selection);
        if (i >= 0) current = { item, index: i };
      }
      if (p.hidden) continue;
      item.densePosition = p;
      if (item.left !== p.x) {
        button.style.left = p.x + "px";
        item.left = p.x;
      }
      if (item.top !== p.y) {
        button.style.top = p.y + "px";
        item.top = p.y;
      }
      if (item.width !== p.size) {
        button.style.width = p.size + "px";
        item.width = p.size;
      }
      if (item.height !== p.height) {
        button.style.height = p.height + "px";
        item.height = p.height;
      }
    }
    if (selection !== null) {
      if (!current) clearSelection();
      else if (memberListOpen) showMembers(current.item, current.index);
      else showGroup(current.item, current.index);
    }
    if (selection === null && hovered?.hoverPreview) {
      if (hovered.button.isConnected && !hovered.button.hidden) previewGroup(hovered);
      else detail.hidden = true;
    }
    paintAnchors();
  }
  __name(renderDense, "renderDense");
  function render(...args) {
    return perfMeasure("markers", () => renderMarkers(...args));
  }
  __name(render, "render");
  function renderMarkers({ start, end, count, barTime, timeIndex, x, y, width, top, bottom, barLow, barHigh, barsRevision, enabled, intervalMs, protectedRects = [], candleRects = [], edgeBounds, bounds }) {
    const active = Boolean(enabled && trades.length && start < end && width >= halfBadge * 2 && bottom > top);
    if (!active) {
      if (lastView[1] === false) return;
      for (const group of groups.values()) group.button.remove();
      groups.clear();
      placements = [];
      plot = null;
      hovered = focused = null;
      lines.hidden = true;
      clearSelection();
      lastView = [revision, false];
      return;
    }
    const interval = Number.isFinite(intervalMs) && intervalMs > 0 ? intervalMs : opts.intervalMs;
    const first = active ? barTime(start) : NaN;
    const last = active ? barTime(end - 1) : NaN;
    let right = active && (count === void 0 || end < count) ? barTime(end) : NaN;
    if (active && interval > 0) {
      right = Number.isFinite(right) ? Math.min(right, last + interval) : last + interval;
    }
    if (!Number.isFinite(right) && active) {
      const step = end > 1 ? last - barTime(end - 2) : 0;
      right = last + (step > 0 ? step : 1);
    }
    const view = [revision, active, start, end, count, interval, first, last, right, width, top, bottom, barsRevision];
    let markerFont = "";
    if (active) {
      const style = doc.defaultView.getComputedStyle(root);
      markerFont = style.getPropertyValue("--sans");
      view.push(
        barLow?.(end - 1),
        barHigh?.(end - 1),
        x(start),
        x(end - 1),
        y(1),
        y(2),
        y(8),
        doc.defaultView.devicePixelRatio,
        style.getPropertyValue("--up"),
        style.getPropertyValue("--down"),
        markerFont
      );
    }
    for (const r of [...protectedRects, ...candleRects]) view.push(r.left, r.top, r.right, r.bottom, r.kind);
    view.push(protectedRects.length, doc.defaultView.innerWidth, opts.visibility?.revision, hoverStack, hovered?.button, focused?.button, selectedButton, opts.effects?.revision, opts.appearance?.());
    if (view.length === lastView.length && view.every((value, index) => Object.is(value, lastView[index]))) return;
    lastView = view;
    const buckets = active && Number.isFinite(first) && Number.isFinite(right) ? candleBuckets([start, end, first, right, interval, barsRevision, opts.visibility?.revision], first, right, start, end, interval, barTime, timeIndex) : [];
    plot = { width, top, bottom, y, protectedRects, edgeBottom: edgeBounds?.bottom };
    if (end - start > 500) {
      renderDense(buckets, { start, end, x, y, width, top, bottom, edgeBounds, bounds, protectedRects });
      return;
    }
    const retained = /* @__PURE__ */ new Set();
    let current;
    const candidates = [];
    for (const group of cluster(buckets, width, x, y, barLow, barHigh, top, bottom)) {
      const trade = group.points[0].bucket.trades[0];
      const key = group.key;
      retained.add(key);
      let item = groups.get(key);
      if (!item) {
        item = { button: null, trades: [], points: [] };
        item.button = createButton(item);
        groups.set(key, item);
        root.append(item.button);
      }
      const contentsChanged = item.points.length !== group.points.length || item.points.some((point, index) => {
        const before = point.bucket.trades, after = group.points[index].bucket.trades;
        return before !== after && (before.length !== after.length || before[0] !== after[0] || before.at(-1) !== after.at(-1));
      });
      item.points = group.points;
      item.displayTrades = group.trades;
      item.stackKey = group.stackKey;
      item.overflow = group.overflow;
      if (contentsChanged) {
        item.trades = group.points.length === 1 ? group.points[0].bucket.trades : group.points.flatMap((point) => point.bucket.trades);
        item.members = walletMembers(item.trades);
        const amount = item.trades.length;
        const wallets = item.members.size;
        const direction2 = trade.side === "buy" ? "买入" : "卖出";
        const name = amount === 1 ? direction2 + " · " + trade.wallet : direction2 + " · " + wallets + " 个关注钱包 · " + amount + " 笔成交";
        item.button.className = "trade-marker trade-" + trade.side + (amount > 1 ? " trade-cluster" : "") + (group.overflow ? " trade-overflow" : "");
        item.button.setAttribute("aria-label", name);
        item.button.setAttribute("aria-description", group.overflow ? "点击查看其余钱包成交" : group.trades[0].wallet + " · " + group.trades.length + " 笔成交；点击查看该地址详情");
        const representative = group.trades.reduce((largest, t) => Number(t.quantity) > Number(largest.quantity) ? t : largest, group.trades[0]);
        item.representativeKey = representative.key;
        const face = avatar(representative, true), pill2 = make("span", "trade-marker-more", ""), badge = make("span", "trade-side-badge", trade.side === "buy" ? "B" : "S");
        item.pendingPortrait = representative.avatar ? { face, url: representative.avatar } : null;
        badge.setAttribute("aria-hidden", "true");
        pill2.setAttribute("aria-hidden", "true");
        pill2.hidden = amount <= 1;
        const label = make("span", "trade-value-label", "");
        label.setAttribute("aria-hidden", "true");
        label.hidden = true;
        item.button.replaceChildren(face, badge, pill2, label);
      }
      const anchor = group.points.find((point) => point.bucket.trades.some((t) => t.key === item.representativeKey)) || group.points[0];
      const walletAppearance = opts.appearance?.();
      const mobile = doc.defaultView.innerWidth < 801, fx = opts.effects?.marker(group.trades, mobile, opts.whaleUsd?.(), group.overflow), size = (fx?.size || (mobile ? 22 : 24)) * (walletAppearance?.avatarSize === "S" ? 0.75 : walletAppearance?.avatarSize === "L" ? 1.25 : 1);
      item.button.dataset.whale = String(!!fx?.whale);
      item.button.classList.remove("trade-edge");
      item.button.classList.toggle("trade-overflow", group.overflow);
      item.button.hidden = false;
      const pill = item.button.querySelector(".trade-marker-more");
      pill.textContent = group.overflow ? "+" + group.remaining : group.trades.length > 1 ? "×" + group.trades.length : "";
      pill.hidden = !group.overflow && group.trades.length <= 1;
      const measurementKey = pill.textContent + "|" + markerFont;
      if (!pill.hidden && !group.overflow && item.pillMeasurement?.key !== measurementKey) item.pillMeasurement = { key: measurementKey, width: pill.getBoundingClientRect().width };
      const pillWidth = pill.hidden ? 0 : group.overflow ? Math.ceil(pill.textContent.length * 7 + 8) : item.pillMeasurement.width;
      const valueLabel = item.button.querySelector(".trade-value-label"), valueText = group.overflow ? "" : markerTradeLabel(group.trades);
      valueLabel.textContent = valueText;
      valueLabel.hidden = true;
      if (item.valueMeasurement?.key !== valueText + "|" + markerFont) {
        const metric = labelPen ??= doc.createElement("canvas").getContext("2d");
        metric.font = numericFont(metric, markerFont || "sans-serif", 10);
        item.valueMeasurement = { key: valueText + "|" + markerFont, width: valueText ? Math.ceil(metric.measureText(valueText).width) + 8 : 0 };
      }
      const fan = hoverStack === group.stackKey && item !== hovered ? group.rank === 0 || group.rank === 1 ? -1 : group.rank === 2 ? 1 : 0 : 0;
      candidates.push({ key, x: anchor.x, wickY: anchor.y, tradeY: y(summarizeWalletEvent(group.trades).price), side: anchor.bucket.side, size, effectPad: fx?.pad || 0, pillWidth, labelWidth: walletAppearance?.amounts !== false && markerAmountVisible(mobile, fx?.whale, item === hovered || item === focused || selectedButton === item.button) ? item.valueMeasurement.width : 0, stackIndex: group.rank, overflow: group.overflow, edgeWidth: Math.max(10, String(item.trades.length).length * 6 + 2), preferredNudge: fan * Math.abs(x(start + 1) - x(start)) });
      item.button.dataset.stack = group.stackKey;
      item.button.dataset.wallet = group.trades[0].walletId || group.trades[0].wallet;
      item.button.dataset.primary = String(group.primary);
      item.button.dataset.overflow = String(group.overflow);
      item.button.dataset.eventCount = String(group.trades.length);
      item.stem = null;
      item.densePosition = null;
      if (selection !== null) {
        const index = item.trades.findIndex((trade2) => trade2.key === selection);
        if (index >= 0 && (!current || selectedButton === item.button)) current = { item, index, contentsChanged };
      }
    }
    for (const [key, item] of groups) {
      if (!retained.has(key)) {
        if (hovered === item) {
          hovered = null;
          if (detail.dataset.preview === "true") clearSelection();
        }
        if (focused === item) focused = null;
        item.button.remove();
        groups.delete(key);
      }
    }
    const anchorXs = new Map(candidates.map((c) => [c.key, c.x]));
    placements = placeMarkers(candidates, { bounds: bounds || { left: 0, top: 0, right: width, bottom }, edgeBounds, protectedRects, candleRects, slotWidth: Math.abs(x(start + 1) - x(start)) });
    for (const position of placements) {
      const item = groups.get(position.key), button = item.button;
      if (!applyMarkerPlacementState(button, position)) {
        item.stem = null;
        continue;
      }
      button.classList.toggle("trade-edge", position.mode === "edge");
      button.classList.toggle("trade-overflow", position.mode === "overflow");
      if (position.mode === "avatar" && item.pendingPortrait) {
        const portrait = item.pendingPortrait;
        item.pendingPortrait = null;
        attachPortrait(portrait.face, portrait.url, () => {
          if (portrait.face.parentElement !== button) return false;
          if (button.dataset.placement === "avatar") return true;
          item.pendingPortrait = portrait;
          return false;
        });
      }
      item.stem = position.stem || null;
      button.toggleAttribute("data-flip-count", !!position.flip);
      button.style.left = position.x + "px";
      button.style.top = position.y + "px";
      button.style.width = position.size + "px";
      button.style.height = (position.height || position.size) + "px";
      button.dataset.count = String(item.trades.length);
      button.title = (item.trades[0].side === "buy" ? "买入" : "卖出") + " · " + item.trades.length + " 笔成交";
      button.dataset.anchorX = String(anchorXs.get(position.key) ?? position.x);
      const pill = button.querySelector(".trade-marker-more");
      const valueLabel = button.querySelector(".trade-value-label");
      valueLabel.hidden = !position.labelBox;
      if (position.labelBox) {
        valueLabel.style.left = position.labelBox.left - (position.x - position.size / 2) + "px";
        valueLabel.style.top = position.labelBox.top - (position.y - (position.height || position.size) / 2) + "px";
        valueLabel.style.width = position.labelBox.right - position.labelBox.left + "px";
      }
      if (position.mode === "edge") {
        button.style.setProperty("--edge-tick", position.tickOffset + "px");
        button.style.setProperty("--edge-count", position.pillOffset + "px");
        pill.hidden = true;
        pill.textContent = "";
      }
    }
    if (selection !== null) {
      if (!current) clearSelection();
      else if (selectedButton !== current.item.button || current.contentsChanged) {
        if (memberListOpen && current.item.members.size > 1) showMembers(current.item, current.index);
        else showGroup(current.item, current.index);
      } else {
        selectedPoint = { point: selectedAnchor(current.item, current.index), button: current.item.button };
        positionDetail();
      }
    }
    if (selection === null && hovered?.hoverPreview) {
      if (hovered.button.isConnected && !hovered.button.hidden) previewGroup(hovered);
      else detail.hidden = true;
    }
    paintAnchors();
  }
  __name(renderMarkers, "renderMarkers");
  clearSelection();
  function selectTrade(key) {
    for (const group of groups.values()) {
      const i = group.trades.findIndex((trade) => trade.key === key);
      if (i >= 0) {
        clearTimeout(hoverTimer);
        for (const item of groups.values()) item.hoverPreview = false;
        showGroup(group, i);
        return true;
      }
    }
    return false;
  }
  __name(selectTrade, "selectTrade");
  return { effectsView: /* @__PURE__ */ __name(() => ({ groups, placements, plot, faded }), "effectsView"), setTrades, render, clearSelection, hasVisible, selectTrade, placements: /* @__PURE__ */ __name(() => placements.map((p) => ({ ...p })), "placements"), fadeMarkers(value) {
    if (faded === !!value) return;
    faded = !!value;
    root.dataset.faded = String(faded);
    detail.dataset.faded = String(faded);
    if (faded) {
      hoverStack = null;
      hovered = null;
    }
  } };
}
__name(createTradeLayer, "createTradeLayer");
var markerCSS = '.trade-marker{--marker-ink: var(--up);display:grid;place-items:center;border:var(--focus-width) solid var(--marker-ink);color:var(--marker-ink);line-height:1;overflow:visible}.trade-marker.trade-sell{--marker-ink: var(--down)}.trade-marker:before{content:"";position:absolute;inset:calc(-1 * var(--space-2));border-radius:var(--radius-pill)}.trade-marker:after{content:"";position:absolute;width:var(--space-2);height:var(--space-2);background:var(--marker-ink);clip-path:polygon(50% 0,100% 100%,0 100%);bottom:calc(100% + var(--stroke))}.trade-marker.trade-sell:after{top:calc(100% + var(--stroke));bottom:auto;transform:rotate(180deg)}.trade-marker[aria-pressed=true],.trade-marker:focus-visible{outline:var(--focus-width) solid var(--accent);outline-offset:var(--focus-width)}.trade-avatar{display:grid;place-items:center;position:relative;width:var(--space-6);height:var(--space-6);flex:none;overflow:hidden;border-radius:var(--radius-pill);background:hsl(var(--trade-avatar-hue) 40% 29%);color:var(--avatar-ink);font:var(--weight-bold) var(--small)/1 var(--sans)}.trade-marker .trade-avatar{width:100%;height:100%}.trade-marker{min-height:0;border:0;padding:0;border-radius:50%;background:transparent}.trade-marker:hover,.trade-marker[aria-pressed=true],.trade-marker:focus-visible{outline:2px solid var(--accent);outline-offset:2px}.trade-marker:after{display:none}.trade-marker>.trade-avatar{position:absolute;border-radius:50%;font-size:9px}.trade-marker[data-flip-count] .trade-marker-label{inset-inline-start:auto;inset-inline-end:calc(-6px - var(--cluster-extra,0px))}.trade-marker[data-flip-count] .trade-marker-label{left:calc(var(--cluster-end,18px) + 2px);right:auto}.trade-marker[data-flip-count] .trade-marker-more{transform:translate(calc(-100% + 18px))}.trade-marker{width:14px;height:14px}.trade-marker>.trade-avatar{border-width:1px;filter:saturate(.55)}.trade-marker:hover,.trade-marker[aria-pressed=true],.trade-marker:focus-visible{opacity:1}.trade-marker:hover>.trade-avatar,.trade-marker[aria-pressed=true]>.trade-avatar,.trade-marker:focus-visible>.trade-avatar{border-width:1.5px;filter:saturate(1)}.trade-marker[data-flip-count] .trade-marker-more{left:16px;top:-5px;transform:none;min-width:14px}.trade-marker[data-flip-count] .trade-marker-more{left:auto;right:16px}.lw.embedded[data-mobile=true] .trade-marker[data-flip-count] .trade-marker-more{left:auto;right:18px}.trade-marker:focus{opacity:1;outline-offset:2px}.trade-marker:focus>.trade-avatar{border-width:1.5px;filter:saturate(1)}.trade-marker{--portrait-size:18px;opacity:.85}.trade-marker>.trade-avatar{left:0;top:0;width:100%;height:100%;border:2px solid var(--marker-ink);filter:none}.lw.embedded[data-mobile=true] .trade-marker>.trade-avatar{width:100%;height:100%;border-width:2px;filter:none}.trade-marker:hover>.trade-avatar,.trade-marker[aria-pressed=true]>.trade-avatar,.trade-marker:focus>.trade-avatar{border-width:2px;filter:none}.trade-marker:not(.trade-edge):after{content:"";position:absolute;width:6px;height:6px;left:calc(50% - 3px);top:-8px;bottom:auto;background:var(--marker-ink);clip-path:polygon(50% 0,100% 100%,0 100%);transform:none;pointer-events:none}.trade-marker.trade-sell:not(.trade-edge):after{top:calc(100% + 2px);transform:rotate(180deg)}.trade-marker>.trade-marker-more,.lw.embedded[data-mobile=true] .trade-marker>.trade-marker-more{right:auto;min-width:14px;padding:0 3px}.trade-marker.trade-edge{padding:0;border:0;border-radius:2px;background:transparent}.trade-marker.trade-edge>.trade-avatar,.trade-marker.trade-edge:after{display:none}.trade-marker.trade-edge:before{content:"";position:absolute;inset:2px auto auto;width:2px;height:6px;border-radius:1px;background:var(--marker-ink);pointer-events:none}.trade-marker.trade-edge>.trade-marker-more,.lw.embedded[data-mobile=true] .trade-marker.trade-edge>.trade-marker-more{display:block;border:0}.trade-marker.trade-edge:hover,.trade-marker.trade-edge:focus,.trade-marker.trade-edge[aria-pressed=true]{background:var(--raised);outline:2px solid var(--accent);outline-offset:-1px}#trade-layer[data-faded=true] .trade-marker{opacity:.2!important;pointer-events:none!important}.trade-marker.trade-edge:before{left:var(--edge-tick,0px)}.trade-marker,.lw.embedded[data-mobile=true] .trade-marker{--portrait-size:24px;width:24px;height:24px;opacity:1;outline:none}.trade-marker>.trade-avatar,.lw.embedded[data-mobile=true] .trade-marker>.trade-avatar{border:2px solid var(--marker-ink);width:100%;height:100%;filter:none}.trade-marker:hover,.trade-marker:focus-visible,.trade-marker[aria-pressed=true]{opacity:1;outline:2px solid var(--accent);outline-offset:-1px}.trade-marker:not(.trade-edge):after{display:none}.trade-side-badge{position:absolute;right:0;bottom:0;width:12px;height:12px;border-radius:50%;background:var(--marker-ink);color:#fff;font:800 8px/12px var(--sans);text-align:center;pointer-events:none}.trade-marker>.trade-marker-more,.lw.embedded[data-mobile=true] .trade-marker>.trade-marker-more{top:1px;left:calc(100% + 3px);height:14px;font:600 9px/14px var(--sans)}.trade-marker[data-flip-count]>.trade-marker-more,.lw.embedded[data-mobile=true] .trade-marker[data-flip-count]>.trade-marker-more{left:auto;right:calc(100% + 3px)}.trade-marker.trade-overflow{border-radius:8px;background:var(--raised);color:var(--marker-ink)}.trade-marker.trade-overflow>.trade-avatar,.trade-overflow>.trade-side-badge,.trade-edge>.trade-side-badge{display:none}.trade-marker.trade-overflow>.trade-marker-more,.lw.embedded[data-mobile=true] .trade-marker.trade-overflow>.trade-marker-more{inset:0;margin:0;padding:0 4px;min-width:0;height:16px;background:transparent;font:600 10px/16px var(--sans);color:var(--marker-ink)}.trade-marker.trade-edge>.trade-marker-more,.lw.embedded[data-mobile=true] .trade-marker.trade-edge>.trade-marker-more{left:var(--edge-count,6px);top:0;right:auto;height:10px;padding:0;min-width:0;background:transparent;font:600 9px/10px var(--sans);color:var(--marker-ink)}.lw.embedded[data-mobile=true] .trade-marker{--portrait-size:22px;width:22px;height:22px}.trade-marker:focus{outline:2px solid var(--accent);outline-offset:-1px}.trade-marker:not(.trade-edge):before{content:none}.trade-marker.trade-dense:before,.trade-marker.trade-dense:after{content:none}.trade-side-badge{font-variant-numeric:tabular-nums lining-nums}.trade-avatar{box-shadow:inset 0 1px 3px #0005}.trade-avatar.has-image .trade-avatar-image{opacity:1}.trade-avatar:after{content:"";position:absolute;inset:0;border-radius:inherit;box-shadow:inset 0 1px 3px #0005;pointer-events:none;z-index:1}.trade-side-badge{z-index:3}.trade-marker>.trade-avatar{border-width:1.5px}.trade-marker.trade-edge>.trade-marker-more{display:none!important}.trade-marker.trade-edge:before{display:none!important}\n';
export {
  createTradeLayer,
  fillTradeList,
  markerCSS
};
