/* Readable contributor build; production uses direct.mjs. */
import {
  feeFraction
} from "./direct-dev-chunk-5QOY6DD3.mjs";
import {
  bindLanguage,
  display
} from "./direct-dev-chunk-WMGMUUHT.mjs";
import {
  intervalMilliseconds
} from "./direct-dev-chunk-H6LO2WWE.mjs";
import {
  checkedCandle
} from "./direct-dev-chunk-ALBW6P3L.mjs";
import "./direct-dev-chunk-3WPHGCQA.mjs";
import "./direct-dev-chunk-MQWSE4YL.mjs";
import {
  __name
} from "./direct-dev-chunk-XDJNM3OZ.mjs";

// src/paper-math.mjs
var finitePositive = /* @__PURE__ */ __name((v) => typeof v === "number" && Number.isFinite(v) && v > 0, "finitePositive");
function decimalsForStep(step) {
  if (!finitePositive(step)) throw TypeError("Invalid price/quantity step");
  const [base, exp = "0"] = String(step).toLowerCase().split("e");
  return Math.max(0, Math.min(20, (base.split(".")[1]?.length || 0) - Number(exp)));
}
__name(decimalsForStep, "decimalsForStep");
function roundStep(value, step, { floor = false } = {}) {
  if (!Number.isFinite(value) || !finitePositive(step)) throw TypeError("请输入有效数值");
  const units = value / step, result = (floor ? Math.floor(units + 1e-8) : Math.round(units)) * step;
  return Number(result.toFixed(decimalsForStep(step)));
}
__name(roundStep, "roundStep");
function paperPrecision(info = {}, last = 1) {
  const tick = finitePositive(info.minMove) ? info.minMove : finitePositive(info.priceScale) ? 1 / info.priceScale : Math.abs(last) >= 100 ? 0.01 : Math.abs(last) >= 1 ? 1e-3 : Number("1e" + (Math.floor(Math.log10(Math.max(Math.abs(last), 1e-8))) - 4)), qtyStep = finitePositive(info.qtyStep) ? info.qtyStep : Number("1e-" + Math.max(0, Math.min(8, Math.ceil(Math.log10(Math.max(Math.abs(last), 1))) + 1)));
  return { tick, priceDecimals: decimalsForStep(tick), qtyStep, minQty: finitePositive(info.minQty) ? info.minQty : qtyStep, qtyDecimals: decimalsForStep(qtyStep) };
}
__name(paperPrecision, "paperPrecision");
var priceText = /* @__PURE__ */ __name((value, precision) => Number.isFinite(value) ? roundStep(value, precision.tick).toFixed(precision.priceDecimals) : "—", "priceText");
var quantityText = /* @__PURE__ */ __name((value, p) => {
  if (!Number.isFinite(value)) return "—";
  const text = roundStep(value, p.qtyStep).toFixed(p.qtyDecimals);
  return text.includes(".") ? text.replace(/\.?0+$/, "") || "0" : text;
}, "quantityText");
function paperPreview(input, state, info = {}) {
  const p = paperPrecision(info, state.last?.close || 1), side = input.side || "buy", type = input.type || "market", mode = input.sizeMode || "quantity", amount = Number(input.quantity), lev = Number(input.leverage ?? 1), sign = side === "buy" ? 1 : -1;
  if (!["buy", "sell"].includes(side) || !["market", "limit", "stop"].includes(type) || !["quantity", "usd", "percent", "riskUsd", "riskPercent"].includes(mode)) throw TypeError("无效的订单类型");
  if (!finitePositive(amount) || !finitePositive(lev) || lev < 1 || lev > 100) throw RangeError("数量与杠杆必须有效（1–100倍）");
  const raw = type === "market" ? state.last?.close : roundStep(Number(input.price), p.tick);
  if (!finitePositive(raw)) throw RangeError("请输入有效委托价");
  const tp = input.tp == null || input.tp === "" ? null : roundStep(Number(input.tp), p.tick), sl = input.sl == null || input.sl === "" ? null : roundStep(Number(input.sl), p.tick), settings = state.settings, entry = raw * (1 + (type === "limit" ? 0 : sign * settings.slippage)), rate = type === "limit" ? settings.maker : settings.taker;
  if (tp !== null && (!finitePositive(tp) || (tp - entry) * sign <= 0) || sl !== null && (!finitePositive(sl) || (entry - sl) * sign <= 0)) throw RangeError("止盈/止损须位于入场价的正确方向");
  const unitPnl = /* @__PURE__ */ __name((target) => {
    const exit = target * (1 - sign * settings.slippage);
    return sign * (exit - entry) - entry * rate - exit * settings.taker;
  }, "unitPnl");
  let qty;
  if (mode === "quantity") qty = amount;
  else if (mode === "usd") qty = amount / raw;
  else if (mode === "percent") {
    if (amount > 100) throw RangeError("权益比例不能超过100%");
    qty = state.equity * amount / 100 * lev / raw;
  } else {
    if (sl === null) throw RangeError("风险定仓需要止损价");
    if (mode === "riskPercent" && amount > 100) throw RangeError("风险比例不能超过100%");
    const loss2 = -unitPnl(sl);
    if (loss2 <= 0) throw RangeError("止损距离必须大于零");
    qty = (mode === "riskPercent" ? state.equity * amount / 100 : amount) / loss2;
  }
  qty = roundStep(qty, p.qtyStep, { floor: true });
  if (qty < p.minQty) throw RangeError("计算数量低于最小下单数量 " + p.minQty);
  const notional = qty * entry, fee = notional * rate, margin = notional / lev, total = margin + fee, loss = sl === null ? null : -unitPnl(sl) * qty, reward = tp === null ? null : unitPnl(tp) * qty;
  return { precision: p, quantity: qty, entry, notional, fee, margin, total, loss, lossPercent: loss === null ? null : loss / state.equity * 100, reward, rr: loss > 0 && reward !== null ? reward / loss : null, liquidation: lev > 1 ? entry * (1 - sign / lev) : null, insufficient: state.position && state.position.side !== side ? Math.max(0, qty - state.position.quantity) * entry / lev + fee > state.available + state.margin + 1e-9 : total > state.available + 1e-9, input: { side, type, sizeMode: "quantity", quantity: qty, price: raw, leverage: lev, tp, sl } };
}
__name(paperPreview, "paperPreview");
function dockWidth(width) {
  return width > 768 ? Math.max(0, Math.min(328, Math.floor(width - 360))) : 0;
}
__name(dockWidth, "dockWidth");

// src/paper-modifications.mjs
function createPaperModifications(engine, { tick = /* @__PURE__ */ __name(() => 0.01, "tick"), limit = 20 } = {}) {
  const history = [];
  function current(kind, id) {
    const s = engine.state();
    if (kind === "tp" || kind === "sl") {
      if (!s.position) throw Error("模拟仓位已关闭");
      return { tp: s.position.tp, sl: s.position.sl, identity: [s.position.side, s.position.entryTime, s.position.entry, s.position.quantity].join(":") };
    }
    const order = s.orders.find((o) => o.id === id && o.status === "pending");
    if (!order) throw Error("挂单已成交或取消");
    return { price: order.price };
  }
  __name(current, "current");
  function change(kind, id, price) {
    const before = current(kind, id), value = roundStep(price, tick());
    if (value <= 0) throw RangeError("价格必须大于零");
    if (kind === "tp" || kind === "sl") engine.setProtection({ ...before, [kind]: value });
    else engine.modify(id, { price: value });
    history.push({ kind, id, before });
    if (history.length > limit) history.shift();
    return value;
  }
  __name(change, "change");
  return { change, get canUndo() {
    return history.length > 0;
  }, get size() {
    return history.length;
  }, undo() {
    const item = history.at(-1);
    if (!item) throw Error("没有可撤销的线条修改");
    const now = current(item.kind, item.id);
    if (item.before.identity && now.identity !== item.before.identity) throw Error("仓位已变化，不能撤销旧修改");
    if (item.kind === "tp" || item.kind === "sl") engine.setProtection({ tp: item.before.tp, sl: item.before.sl });
    else engine.modify(item.id, { price: item.before.price });
    history.pop();
  }, clear() {
    history.length = 0;
  } };
}
__name(createPaperModifications, "createPaperModifications");

// src/paper-locale.mjs
var zh = { buy: "买入", sell: "卖出", market: "市价", limit: "限价", stop: "止损", quantity: "数量", usd: "USD金额", percent: "权益%", riskUsd: "风险金额", riskPercent: "风险占权益%", submitted: "订单已提交", filled: "已成交", canceled: "已取消", rejected: "订单被拒绝", changed: "线条已修改", undone: "已撤销线条修改", pending: "待成交", balance: "余额", equity: "权益", entry: "入场", positions: "仓位", orders: "订单", history: "历史", price: "委托价", size: "数量/金额", tp: "止盈 TP", sl: "止损 SL", leverage: "杠杆", close: "关闭", submit: "提交模拟订单", undo: "撤销线条修改", estimate: "预计", sizeMode: "数量方式", type: "订单类型" };
var paperLabels = /* @__PURE__ */ __name(() => zh, "paperLabels");
function paperError(error) {
  const text = String(error?.message ?? error);
  if (/[\u3400-\u9fff]/.test(text)) return text;
  for (const [pattern, message] of [[/mix leverage/i, "同一仓位不能混用杠杆倍数"], [/margin/i, "可用保证金不足"], [/TP\/SL|protection/i, "止盈/止损须位于入场价的正确方向"], [/pending order/i, "挂单已成交、取消或不存在"], [/no.*position/i, "当前没有模拟仓位"], [/close exceeds/i, "平仓数量不能超过持仓数量"], [/history limit|orders limit/i, "模拟记录已达上限，请导出后重置"], [/positive|outside allowed|invalid|current price/i, "请输入有效数值，并等待有效行情"]]) if (pattern.test(text)) return message;
  return "模拟操作未完成，请检查输入后重试";
}
__name(paperError, "paperError");

// src/paper-lines.mjs
function paperLineRows(state, info = {}) {
  const p = state.position, precision = paperPrecision(info, state.last?.close || 1), rows = [], base = (typeof info.baseSymbol === "string" ? info.baseSymbol : typeof info.symbol === "string" ? info.symbol.split(/[ /:-]/)[0] : "").slice(0, 16), signed = /* @__PURE__ */ __name((v) => (v >= 0 ? "+" : "") + v.toFixed(2), "signed"), textPrice = /* @__PURE__ */ __name((v) => priceText(v, precision), "textPrice");
  if (p) {
    const sign = p.side === "buy" ? 1 : -1, unrealized = sign * p.quantity * ((state.last?.close || p.entry) - p.entry), percent = unrealized / (p.entry * p.quantity) * 100;
    rows.push({ kind: "entry", price: p.entry, color: unrealized >= 0 ? "up" : "down", label: `${p.side === "buy" ? "多" : "空"} ${quantityText(p.quantity, precision)} ${base} ${signed(unrealized)} USD (${signed(percent)}%)` });
    for (const kind of ["tp", "sl"]) if (p[kind] !== null) {
      const target = p[kind], exit = target * (1 - sign * state.settings.slippage), pnl = sign * p.quantity * (exit - p.entry) - p.entryFee - exit * p.quantity * state.settings.taker;
      rows.push({ kind, price: target, color: pnl >= 0 ? "up" : "down", label: `${kind.toUpperCase()} ${textPrice(target)} · ${signed(pnl)} USD (${signed(pnl / (p.entry * p.quantity) * 100)}%)`, editable: true });
    }
    if (p.leverage > 1) rows.push({ kind: "liquidation", price: p.liquidation, color: "down", label: "模拟强平 " + textPrice(p.liquidation) });
  }
  for (const o of state.orders) if (o.status === "pending") rows.push({ kind: "order", id: o.id, price: o.price, color: o.side === "buy" ? "up" : "down", label: `${o.side === "buy" ? "买" : "卖"} ${o.type === "limit" ? "限价" : "止损"} ${textPrice(o.price)} · ${quantityText(o.quantity, precision)} ${base}`, editable: true });
  return rows;
}
__name(paperLineRows, "paperLineRows");
function paperLabelBox(width, y, top, bottom, blocked = [], editable = false) {
  const above = y - 22, below = y + 22;
  if (above < top + 32 || below > bottom) return null;
  const w = Math.min(240, Math.max(110, width * 0.48));
  const box = /* @__PURE__ */ __name((left2, size) => ({ left: left2, right: left2 + size, top: above, bottom: below }), "box");
  const overlapsY = /* @__PURE__ */ __name((r) => above < r.bottom + 2 && below > r.top - 2, "overlapsY");
  for (const left2 of [8, width * 0.22, width - w - 8]) {
    if (left2 >= 0 && left2 + w <= width && !blocked.some((r) => overlapsY(r) && left2 < r.right + 2 && left2 + w > r.left - 2)) return box(left2, w);
  }
  if (!editable) return null;
  let left = 8, best;
  function consider(end) {
    const size = Math.min(w, width - 8 - left, end - left);
    if (size >= 44 && (!best || size > best.right - best.left)) best = box(left, size);
  }
  __name(consider, "consider");
  for (const r of blocked.filter(overlapsY).sort((a, b) => a.left - b.left)) {
    consider(r.left - 2);
    left = Math.max(left, r.right + 2);
  }
  consider(width - 8);
  return best || null;
}
__name(paperLabelBox, "paperLabelBox");
function paperConfirmBox(view, y, left, blocked = []) {
  const width = Math.min(248, view.width - 16), height = 84;
  if (width < 148 || view.bottom - view.top < height + 48) return null;
  const clamp = /* @__PURE__ */ __name((v, a, b) => Math.max(a, Math.min(b, v)), "clamp"), xs = [clamp(left, 8, view.width - width - 8), 8, view.width - width - 8], ys = [y + 28, y - height - 28, y - height / 2, view.bottom - height - 8, view.top + 40];
  for (const top0 of ys) for (const x of xs) {
    const top = clamp(top0, view.top + 36, view.bottom - height - 8), box = { left: x, right: x + width, top, bottom: top + height };
    if (!blocked.some((r) => box.left < r.right + 2 && box.right > r.left - 2 && box.top < r.bottom + 2 && box.bottom > r.top - 2)) return box;
  }
  return null;
}
__name(paperConfirmBox, "paperConfirmBox");
function paperDragY(view, pointerY, rects, handle = { left: 8, width: 240 }) {
  const max = Math.max(view.top, view.bottom - 24), base = Math.min(max, view.top + 36);
  const legends = rects.filter((r) => r.kind === "legend" && r.right > 0 && r.left < view.width && r.right > handle.left && r.left < handle.left + handle.width && r.bottom > view.top && r.top < Math.min(view.bottom, view.top + 100));
  const floor = Math.min(max, Math.max(base, ...legends.map((r) => r.bottom + 24)));
  return Math.max(floor, Math.min(max, pointerY));
}
__name(paperDragY, "paperDragY");
function mountPaperLines({ chart, root, getState, modify, undo, canUndo, message = /* @__PURE__ */ __name(() => {
}, "message") }) {
  const doc = chart.element.ownerDocument, win = doc.defaultView, canvas = root.getElementById?.("plot") || root.querySelector("#plot") || doc.getElementById("plot"), host = canvas.parentElement, layer = doc.createElement("div"), css = doc.createElement("style");
  layer.className = "paper-line-layer";
  css.textContent = ".paper-line-layer{position:absolute;inset:0;pointer-events:none;z-index:5}.paper-line-handle,.paper-line-confirm{position:absolute;box-sizing:border-box;pointer-events:auto;font:11px var(--sans);font-variant-numeric:tabular-nums}.paper-line-handle{height:44px;min-height:44px;max-width:55%;padding:0;border:0;background:transparent;color:var(--ink);touch-action:none;cursor:grab}.paper-line-handle:active{cursor:grabbing}.paper-line-handle span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:3px 6px;border:1px solid var(--line);border-radius:3px;background:var(--panel);color:var(--paper-line-color)}.paper-line-confirm{display:flex;gap:4px;padding:4px;background:var(--panel);border:1px solid var(--line);border-radius:4px;max-width:100%;flex-wrap:wrap;align-content:start;box-shadow:0 4px 12px #0005}.paper-line-confirm button{height:44px;min-height:44px;min-width:64px;background:var(--raised);color:var(--ink);border:1px solid var(--line);border-radius:4px}.paper-line-confirm output{width:100%;height:20px;line-height:20px;white-space:nowrap;color:var(--ink);font-size:12px}.paper-line-layer [hidden]{display:none!important}";
  host.append(css, layer);
  let overlay, rows = [], view, drag = null, pending = null, closed = false, buttons = [], snapshotState, undoArmed = false, frame = 0, confirmBox = null;
  const confirm = doc.createElement("div"), readout = doc.createElement("output"), yes = doc.createElement("button"), no = doc.createElement("button");
  confirm.className = "paper-line-confirm";
  confirm.hidden = true;
  confirm.setAttribute("role", "group");
  confirm.setAttribute("aria-label", "确认线条修改");
  yes.type = no.type = "button";
  yes.textContent = "✓ 确认";
  no.textContent = "✕ 取消";
  confirm.append(readout, yes, no);
  layer.append(confirm);
  let placement, obstacles = [], labelObstacles = [];
  function geometry(row, v) {
    const active = drag || pending, preview = active?.key === row.key, price = preview ? active.price : row.price, y = v.project([snapshotState.last.time, price]).y;
    if (!Number.isFinite(y) || y < v.top + 36 || y > v.bottom - 6) return null;
    const localLabel = v.localLabel || String;
    const labelBox = paperLabelBox(v.width, y, v.top, v.bottom, labelObstacles, row.editable);
    return { row, preview, price, y, left: labelBox?.left ?? active?.left ?? 8, width: labelBox ? labelBox.right - labelBox.left : Math.min(180, v.width * 0.48), labelBox, ink: v.color(row.color) || "#8b97a3", label: localLabel(preview ? row.kind.toUpperCase() + " 新价格 " + priceText(price, paperPrecision(chart.info, snapshotState.last?.close || price)) : row.label) };
  }
  __name(geometry, "geometry");
  function placeHandle(g) {
    const button = buttons.find((b) => b.dataset.paperKey === g.row.key);
    if (!button) return;
    const hidden = drag?.key === g.row.key ? false : !g.labelBox && !g.preview || placement?.tool !== "平移";
    if (button.hidden !== hidden) button.hidden = hidden;
    button.style.left = g.left + "px";
    button.style.top = g.y - 22 + "px";
    button.style.width = g.width + "px";
    button.style.setProperty("--paper-line-color", g.ink);
    button.firstChild.textContent = g.label;
    return !hidden;
  }
  __name(placeHandle, "placeHandle");
  function presentActive() {
    const active = drag || pending;
    if (!active || !view) {
      confirm.hidden = true;
      confirmBox = null;
      return;
    }
    const row = rows.find((r) => r.key === active.key), g = row && geometry(row, view);
    if (!g) {
      confirm.hidden = true;
      confirmBox = null;
      return;
    }
    placeHandle(g);
    active.left = g.left;
    readout.textContent = (row.kind === "order" ? "挂单" : row.kind.toUpperCase()) + " 新价格 " + priceText(active.price, paperPrecision(chart.info, snapshotState.last?.close || active.price));
    confirmBox = paperConfirmBox(view, g.y, g.left, obstacles);
    if (!confirmBox) {
      confirm.hidden = true;
      return;
    }
    confirm.style.left = confirmBox.left + "px";
    confirm.style.top = confirmBox.top + "px";
    confirm.style.width = confirmBox.right - confirmBox.left + "px";
    confirm.style.height = confirmBox.bottom - confirmBox.top + "px";
    confirm.hidden = false;
  }
  __name(presentActive, "presentActive");
  function draw(ctx, v) {
    view = v;
    placement = v.placement ?? canvas.lumenView;
    obstacles = (placement?.protectedRects || []).filter((r) => ["legend", "recent-candle", "drawing-toolbar", "last-price-band"].includes(r.kind));
    if (placement?.plotLeft > 0) obstacles.push({ left: 0, right: placement.plotLeft, top: v.top, bottom: v.bottom, kind: "drawing-toolbar" });
    labelObstacles = obstacles.filter((r) => r.kind !== "last-price-band");
    const rects = [], geometries = [];
    ctx.font = "11px sans-serif";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    for (const row of rows) {
      const g = geometry(row, v);
      if (!g) {
        const button = buttons.find((b) => b.dataset.paperKey === row.key);
        if (button && drag?.key !== row.key && !button.hidden) button.hidden = true;
        continue;
      }
      const { y, left, width, ink, label: label2 } = g;
      ctx.strokeStyle = ink;
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(v.width, y);
      ctx.stroke();
      rects.push({ left: 0, right: v.width, top: y - 16, bottom: y + 3, kind: "plugin-custom" });
      geometries.push({ key: row.key, kind: row.kind, id: row.id, price: g.price, y, left, width });
      if (row.editable) {
        if (placeHandle(g)) rects.push({ left, right: left + width, top: y - 22, bottom: y + 22, kind: "paper-handle" });
      } else if (g.labelBox) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(left, y - 18, v.width * 0.54, 18);
        ctx.clip();
        ctx.fillText(label2, left, y - 4);
        ctx.restore();
      }
    }
    presentActive();
    if (confirmBox && !confirm.hidden) rects.push({ ...confirmBox, kind: "paper-confirm" });
    layer.geometry = geometries;
    return rects;
  }
  __name(draw, "draw");
  function install() {
    if (closed) return;
    overlay?.dispose();
    overlay = chart.plugins.use({ id: "lumen-paper-lines", setup(api) {
      api.addOverlay({ draw });
    } });
  }
  __name(install, "install");
  function cancelFrame() {
    if (frame) win.cancelAnimationFrame(frame);
    frame = 0;
  }
  __name(cancelFrame, "cancelFrame");
  function requestDraw() {
    if (!frame) frame = win.requestAnimationFrame(() => {
      frame = 0;
      install();
    });
  }
  __name(requestDraw, "requestDraw");
  function flushDraw() {
    cancelFrame();
    install();
  }
  __name(flushDraw, "flushDraw");
  function cancel() {
    cancelFrame();
    drag = pending = null;
    confirm.hidden = true;
    confirmBox = null;
    chart.fadeMarkers?.(false);
    update();
  }
  __name(cancel, "cancel");
  yes.onclick = () => {
    if (!pending) return;
    try {
      modify(pending.kind, pending.id, pending.price);
      undoArmed = true;
      message("线条已修改");
      cancel();
      canvas.focus?.({ preventScroll: true });
    } catch (e) {
      message(e.message, true);
      readout.textContent = paperError(e);
    }
  };
  no.onclick = () => {
    cancel();
    canvas.focus?.({ preventScroll: true });
  };
  function move(e) {
    if (!drag || drag.pointerId !== e.pointerId) return false;
    e.preventDefault();
    const y = paperDragY(view, e.clientY - drag.rect.top, obstacles, drag), price = view.unproject({ x: 0, y })[1];
    drag.price = roundStep(price, paperPrecision(chart.info, snapshotState.last?.close || price).tick);
    presentActive();
    return true;
  }
  __name(move, "move");
  function update() {
    if (closed) return;
    snapshotState = getState();
    rows = paperLineRows(snapshotState, chart.info).map((r) => ({ ...r, key: r.kind + ":" + (r.id || "position") }));
    if ((drag || pending) && !rows.some((r) => r.key === (drag || pending).key)) {
      cancelFrame();
      drag = pending = null;
      confirm.hidden = true;
      confirmBox = null;
      chart.fadeMarkers?.(false);
    }
    const oldButtons = new Map(buttons.map((b) => [b.dataset.paperKey, b]));
    buttons = [];
    for (const row of rows) if (row.editable) {
      let button = oldButtons.get(row.key);
      if (button) {
        oldButtons.delete(row.key);
        button.paperRow = row;
        buttons.push(button);
        continue;
      }
      button = doc.createElement("button");
      button.paperRow = row;
      const label2 = doc.createElement("span");
      button.type = "button";
      button.className = "paper-line-handle";
      button.dataset.paperKey = row.key;
      button.dataset.paperKind = row.kind;
      button.setAttribute("aria-label", "拖动模拟 " + (row.kind === "order" ? "挂单" : row.kind.toUpperCase()) + " 线");
      button.append(label2);
      button.hidden = true;
      button.onpointerdown = (e) => {
        if (e.button !== 0 || drag || pending || !view || canvas.lumenView?.tool !== "平移") return;
        e.preventDefault();
        e.stopPropagation();
        drag = { ...button.paperRow, rect: canvas.getBoundingClientRect(), pointerId: e.pointerId, left: parseFloat(button.style.left) || 8, width: parseFloat(button.style.width) || 240 };
        button.setPointerCapture(e.pointerId);
        chart.fadeMarkers?.(true);
      };
      button.onpointermove = (e) => {
        if (move(e)) requestDraw();
      };
      button.onpointerup = (e) => {
        if (!drag || drag.pointerId !== e.pointerId) return;
        e.preventDefault();
        e.stopPropagation();
        move(e);
        pending = drag;
        drag = null;
        presentActive();
        flushDraw();
      };
      button.onpointercancel = cancel;
      layer.append(button);
      buttons.push(button);
    }
    for (const b of oldButtons.values()) b.remove();
    if (view) for (const row of rows) {
      const g = geometry(row, view);
      if (g) placeHandle(g);
    }
    presentActive();
    if (rows.length) {
      if (drag) requestDraw();
      else flushDraw();
    } else {
      cancelFrame();
      overlay?.dispose();
      overlay = null;
      layer.geometry = [];
    }
  }
  __name(update, "update");
  function key(e) {
    if (e.key === "Escape" && (drag || pending)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      cancel();
    } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z" && undoArmed && canUndo() && !e.composedPath().some((n) => n.matches?.("input,textarea,select,[contenteditable=true]")) && canvas.lumenView?.tool === "平移") {
      e.preventDefault();
      e.stopImmediatePropagation();
      try {
        undo();
        message("已撤销线条修改");
        cancel();
      } catch (error) {
        message(error.message, true);
      }
    }
  }
  __name(key, "key");
  const disarm = /* @__PURE__ */ __name((e) => {
    if (e.composedPath().includes(canvas) && !drag && !pending) undoArmed = false;
  }, "disarm");
  root.addEventListener("pointerdown", disarm, true);
  root.addEventListener("keydown", key, true);
  return { update, cancel, get pending() {
    return pending;
  }, destroy() {
    closed = true;
    cancelFrame();
    root.removeEventListener("pointerdown", disarm, true);
    root.removeEventListener("keydown", key, true);
    chart.fadeMarkers?.(false);
    overlay?.dispose();
    layer.remove();
    css.remove();
  } };
}
__name(mountPaperLines, "mountPaperLines");

// src/paper-engine.mjs
var LIMIT = 2 * 1024 * 1024;
var MAX_ROWS = 1e4;
var positive = /* @__PURE__ */ __name((v, name, min = Number.MIN_VALUE, max = 1e15) => {
  if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max) throw TypeError("Paper " + name + " is outside allowed range");
  return v;
}, "positive");
var stamp = /* @__PURE__ */ __name((v) => {
  if (!Number.isSafeInteger(v) || v < 0 || v > 864e13) throw TypeError("Paper invalid time");
  return v;
}, "stamp");
var label = /* @__PURE__ */ __name((v) => {
  if (typeof v !== "string" || v.length > 128 || /[\u0000-\u001f]/.test(v)) throw TypeError("Invalid paper label");
  return v;
}, "label");
function paperSettings(value = {}) {
  return { initialBalance: positive(value.initialBalance ?? 1e4, "starting balance"), maker: feeFraction(value.maker ?? 5e-4), taker: feeFraction(value.taker ?? 1e-3), slippage: positive(value.slippage ?? 0, "slippage", 0, 0.25) };
}
__name(paperSettings, "paperSettings");
function paperCSV(rows) {
  const keys = ["id", "side", "quantity", "entry", "exit", "entryTime", "exitTime", "pnl", "fees", "reason"], cell = /* @__PURE__ */ __name((v) => {
    let s = String(v ?? "");
    if (/^[=+\-@]/.test(s)) s = "'" + s;
    return /[",\r\n]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s;
  }, "cell");
  return [keys.join(","), ...rows.map((row) => keys.map((k) => cell(row[k])).join(","))].join("\r\n");
}
__name(paperCSV, "paperCSV");
function createPaperEngine({ settings = {}, saved, emit = /* @__PURE__ */ __name(() => {
}, "emit") } = {}) {
  let config = paperSettings(settings), cash = config.initialBalance, position = null, orders = [], history = [], last = null, next = 1;
  const mark = /* @__PURE__ */ __name(() => last?.close ?? null, "mark"), unrealized = /* @__PURE__ */ __name(() => position && mark() ? (position.side === "buy" ? 1 : -1) * position.quantity * (mark() - position.entry) : 0, "unrealized");
  const equity = /* @__PURE__ */ __name(() => cash + unrealized(), "equity"), margin = /* @__PURE__ */ __name(() => position ? position.quantity * position.entry / position.leverage : 0, "margin");
  const state = /* @__PURE__ */ __name(() => ({ version: 1, settings: { ...config }, balance: cash, equity: equity(), unrealized: unrealized(), realized: history.reduce((n, t) => n + t.pnl, 0), margin: margin(), available: equity() - margin(), position: position && { ...position, liquidation: position.entry * (1 - (position.side === "buy" ? 1 : -1) / position.leverage) }, orders: structuredClone(orders), history: structuredClone(history), last: last && { ...last }, next }), "state");
  function notify(type, detail) {
    emit({ type, ...detail, state: state() });
  }
  __name(notify, "notify");
  function close(quantity = position?.quantity, price = mark(), reason = "close", time = last?.time, rate = config.taker, slip = config.slippage) {
    if (!position) throw Error("Paper: no open position");
    positive(quantity, "close quantity");
    if (quantity > position.quantity + 1e-10) throw RangeError("Paper close exceeds position");
    if (history.length >= MAX_ROWS) throw RangeError("Paper history limit10000; export and reset");
    const p = position, sign = p.side === "buy" ? 1 : -1, fill2 = positive(price, "close price") * (1 - sign * slip), fee = fill2 * quantity * rate, entryFee = p.entryFee * quantity / p.quantity;
    let gross = sign * (fill2 - p.entry) * quantity;
    if (reason === "liquidation") gross = Math.max(gross, -quantity * p.entry / p.leverage);
    cash += gross - fee;
    const trade = { id: "trade-" + next++, side: p.side, quantity, entry: p.entry, exit: fill2, entryTime: p.entryTime, exitTime: time, pnl: gross - fee - entryFee, fees: fee + entryFee, reason };
    history.push(trade);
    p.quantity -= quantity;
    p.entryFee -= entryFee;
    if (p.quantity < 1e-10) position = null;
    notify("fill", { trade });
    return trade;
  }
  __name(close, "close");
  function fill(order, raw, maker, time) {
    let quantity = order.quantity;
    const sign = order.side === "buy" ? 1 : -1, price = raw * (1 + (maker ? 0 : sign * config.slippage)), feeRate = maker ? config.maker : config.taker;
    const opposite = position && position.side !== order.side, net = opposite ? Math.min(quantity, position.quantity) : 0, residual = quantity - net;
    if (residual > 1e-10) {
      const closingFee = net * price * feeRate, available = equity() - margin() + (opposite ? margin() : 0) - closingFee, needed = residual * price / order.leverage + residual * price * feeRate;
      if (needed > available + 1e-9) throw RangeError("Paper insufficient available margin");
      if (order.tp !== null && (order.tp - price) * sign <= 0 || order.sl !== null && (price - order.sl) * sign <= 0) throw RangeError("Paper TP/SL must be beyond fill entry");
      if (position && !opposite && position.leverage !== order.leverage) throw RangeError("Paper cannot mix leverage in one position");
    }
    if (net) {
      close(net, raw, "netting", time, feeRate, maker ? 0 : config.slippage);
      quantity -= net;
    }
    if (quantity > 1e-10) {
      const fee = quantity * price * feeRate;
      cash -= fee;
      if (position) {
        const total = position.quantity + quantity;
        position.entry = (position.entry * position.quantity + price * quantity) / total;
        position.quantity = total;
        position.entryFee += fee;
        position.tp = order.tp ?? position.tp;
        position.sl = order.sl ?? position.sl;
      } else position = { side: order.side, quantity, entry: price, entryFee: fee, entryTime: time, leverage: order.leverage, tp: order.tp, sl: order.sl };
    }
    order.status = "filled";
    order.fillPrice = price;
    order.fillTime = time;
    notify("fill", { order: { ...order } });
  }
  __name(fill, "fill");
  function orderSpec(input) {
    if (!input || typeof input !== "object") throw TypeError("Paper order required");
    const side = input.side, type = input.type ?? "market", sizeMode = input.sizeMode ?? "quantity";
    if (!["buy", "sell"].includes(side) || !["market", "limit", "stop"].includes(type) || !["quantity", "usd", "percent"].includes(sizeMode)) throw TypeError("Paper invalid side/type/size mode");
    if (!(mark() > 0)) throw Error("Paper needs a positive current price");
    const amount = positive(input.quantity ?? input.amount, "size"), leverage = positive(input.leverage ?? 1, "leverage", 1, 100), price = type === "market" ? mark() : positive(input.price, "order price");
    const quantity = sizeMode === "quantity" ? amount : sizeMode === "usd" ? amount / price : equity() * positive(amount, "equity percent", 1e-4, 100) / 100 * leverage / price;
    return { id: "order-" + next, side, type, sizeMode, quantity: positive(quantity, "quantity"), price, leverage, tp: input.tp == null ? null : positive(input.tp, "TP"), sl: input.sl == null ? null : positive(input.sl, "SL"), createdTime: last.time, status: "pending" };
  }
  __name(orderSpec, "orderSpec");
  const crossed = /* @__PURE__ */ __name((bar, level, up) => up ? bar.high >= level : bar.low <= level, "crossed"), gapFill = /* @__PURE__ */ __name((bar, level, up) => up ? Math.max(bar.open, level) : Math.min(bar.open, level), "gapFill");
  function protect(bar) {
    if (!position) return;
    const p = position, buy = p.side === "buy", liquidation = p.entry * (1 - (buy ? 1 : -1) / p.leverage);
    const gapLiquidated = buy ? bar.open <= liquidation : bar.open >= liquidation, slBeforeLiquidation = p.sl !== null && (p.sl - liquidation) * (buy ? 1 : -1) > 0;
    if (p.leverage > 1 && crossed(bar, liquidation, !buy) && (!slBeforeLiquidation || gapLiquidated)) {
      close(p.quantity, Math.max(Number.MIN_VALUE, gapFill(bar, liquidation, !buy)), "liquidation", bar.time);
      return;
    }
    if (p.sl !== null && crossed(bar, p.sl, !buy)) {
      close(p.quantity, gapFill(bar, p.sl, !buy), "SL", bar.time);
      return;
    }
    if (p.tp !== null && crossed(bar, p.tp, buy)) close(p.quantity, gapFill(bar, p.tp, buy), "TP", bar.time);
  }
  __name(protect, "protect");
  const api = {
    state,
    baseline(bar) {
      last = bar ? checkedCandle(bar) : null;
    },
    place(input) {
      if (orders.length >= MAX_ROWS) throw RangeError("Paper orders limit10000; export and reset");
      const order = orderSpec(input);
      if (order.type === "market") fill(order, mark(), false, last.time);
      orders.push(order);
      next++;
      notify("order", { order });
      return { ...order };
    },
    cancel(id) {
      const order = orders.find((o) => o.id === id);
      if (!order || order.status !== "pending") throw Error("Paper pending order not found");
      order.status = "canceled";
      notify("order", { order });
      return { ...order };
    },
    modify(id, { price }) {
      const o = orders.find((o2) => o2.id === id && o2.status === "pending");
      if (!o) throw Error("Paper pending order not found");
      const value = positive(price, "order price"), sign = o.side === "buy" ? 1 : -1;
      if (o.tp !== null && (o.tp - value) * sign <= 0 || o.sl !== null && (value - o.sl) * sign <= 0) throw RangeError("Paper invalid TP/SL for order price");
      o.price = value;
      notify("order", { order: { ...o }, modified: true });
      return { ...o };
    },
    close(quantity) {
      const result = close(quantity);
      return result;
    },
    closeAll() {
      return position ? close() : null;
    },
    reverse() {
      if (!position) throw Error("Paper no position");
      const spec = { side: position.side === "buy" ? "sell" : "buy", quantity: position.quantity, leverage: position.leverage };
      close();
      return api.place(spec);
    },
    setProtection({ tp, sl }) {
      if (!position) throw Error("Paper no position");
      const sign = position.side === "buy" ? 1 : -1;
      if (tp != null && positive(tp, "TP") * sign <= position.entry * sign || sl != null && positive(sl, "SL") * sign >= position.entry * sign) throw RangeError("Paper invalid TP/SL");
      position.tp = tp ?? null;
      position.sl = sl ?? null;
      notify("position", {});
    },
    process(input, { historical = false, mode = "bar" } = {}) {
      const b = checkedCandle(input);
      for (const key of ["open", "high", "low", "close"]) positive(b[key], key);
      if (historical) {
        api.baseline(b);
        return [];
      }
      if (last && b.time < last.time) return [];
      const before = history.length, point = mode === "tick" || last?.time === b.time, bar = point ? { ...b, open: b.close, high: last?.time === b.time && b.high > last.high ? Math.max(b.close, b.high) : b.close, low: last?.time === b.time && b.low < last.low ? Math.min(b.close, b.low) : b.close } : b;
      last = b;
      protect(bar);
      for (const order of orders) {
        if (order.status !== "pending") continue;
        if (!point && bar.time <= order.createdTime) continue;
        const buy = order.side === "buy", up = order.type === "stop" ? buy : !buy;
        if (!crossed(bar, order.price, up)) continue;
        try {
          fill(order, gapFill(bar, order.price, up), order.type === "limit", bar.time);
          protect(bar);
        } catch (e) {
          order.status = "rejected";
          order.reason = e.message;
          notify("order", { order });
        }
      }
      notify("mark", {});
      return history.slice(before);
    },
    reset(settings2 = {}) {
      config = paperSettings({ ...config, ...settings2 });
      cash = config.initialBalance;
      position = null;
      orders = [];
      history = [];
      next = 1;
      notify("reset", {});
      return state();
    },
    export() {
      const s = state();
      return JSON.stringify({ version: 1, settings: s.settings, balance: s.balance, position: s.position, orders: s.orders, history: s.history, last: s.last, next: s.next });
    },
    import(source) {
      if (typeof source !== "string" || new TextEncoder().encode(source).length > LIMIT) throw TypeError("Paper import exceeds2MiB");
      let data;
      try {
        data = JSON.parse(source);
      } catch {
        throw TypeError("Paper invalid JSON");
      }
      if (data?.version !== 1 || !Array.isArray(data.orders) || !Array.isArray(data.history) || data.orders.length > MAX_ROWS || data.history.length > MAX_ROWS) throw TypeError("Paper invalid schema");
      const settings2 = paperSettings(data.settings), balance = positive(data.balance, "balance", -1e15), counter = positive(data.next, "counter", 1, 1e9);
      if (!Number.isSafeInteger(counter)) throw TypeError("Paper invalid counter");
      const lastBar = data.last === null ? null : checkedCandle(data.last), p = data.position;
      let clean = null;
      if (p) {
        if (!["buy", "sell"].includes(p.side)) throw TypeError("Paper invalid position");
        clean = { side: p.side, quantity: positive(p.quantity, "quantity"), entry: positive(p.entry, "entry"), entryFee: positive(p.entryFee, "fee", 0), entryTime: stamp(p.entryTime), leverage: positive(p.leverage, "leverage", 1, 100), tp: p.tp == null ? null : positive(p.tp, "TP"), sl: p.sl == null ? null : positive(p.sl, "SL") };
      }
      const cleanOrders = data.orders.map((o) => {
        if (!["buy", "sell"].includes(o.side) || !["market", "limit", "stop"].includes(o.type) || !["quantity", "usd", "percent"].includes(o.sizeMode) || !["pending", "filled", "canceled", "rejected"].includes(o.status)) throw TypeError("Paper invalid order");
        const row = { id: label(o.id), side: o.side, type: o.type, sizeMode: o.sizeMode, quantity: positive(o.quantity, "quantity"), price: positive(o.price, "price"), leverage: positive(o.leverage, "leverage", 1, 100), tp: o.tp == null ? null : positive(o.tp, "TP"), sl: o.sl == null ? null : positive(o.sl, "SL"), createdTime: stamp(o.createdTime), status: o.status };
        for (const key of ["fillPrice", "fillTime"]) if (o[key] !== void 0) row[key] = key === "fillTime" ? stamp(o[key]) : positive(o[key], key);
        if (o.reason !== void 0) row.reason = label(o.reason);
        return row;
      });
      const cleanHistory = data.history.map((t) => {
        if (!["buy", "sell"].includes(t.side)) throw TypeError("Paper invalid trade");
        return { id: label(t.id), side: t.side, quantity: positive(t.quantity, "quantity"), entry: positive(t.entry, "entry"), exit: positive(t.exit, "exit"), entryTime: stamp(t.entryTime), exitTime: stamp(t.exitTime), pnl: positive(t.pnl, "pnl", -1e15), fees: positive(t.fees, "fees", 0), reason: label(t.reason) };
      });
      if (cleanOrders.some((o) => !/^order-[1-9]\d*$/.test(o.id) || Number(o.id.slice(6)) >= counter || o.type === "market" && o.status === "pending" || o.status === "filled" && (o.fillPrice === void 0 || o.fillTime === void 0)) || cleanHistory.some((t) => !/^trade-[1-9]\d*$/.test(t.id) || Number(t.id.slice(6)) >= counter || t.exitTime < t.entryTime)) throw TypeError("Paper inconsistent persisted orders");
      if (clean && (clean.tp !== null && (clean.tp - clean.entry) * (clean.side === "buy" ? 1 : -1) <= 0 || clean.sl !== null && (clean.entry - clean.sl) * (clean.side === "buy" ? 1 : -1) <= 0)) throw TypeError("Paper invalid protection");
      if ((/* @__PURE__ */ new Set([...cleanOrders.map((o) => o.id), ...cleanHistory.map((t) => t.id)])).size !== cleanOrders.length + cleanHistory.length) throw TypeError("Paper duplicate IDs");
      config = settings2;
      cash = balance;
      position = clean;
      orders = cleanOrders;
      history = cleanHistory;
      last = lastBar;
      next = counter;
      return state();
    }
  };
  if (saved) api.import(saved);
  return api;
}
__name(createPaperEngine, "createPaperEngine");

// src/paper-dock.mjs
function mountPaperDock({ chart, body, dialog }) {
  const win = chart.element.ownerDocument.defaultView;
  let last = "", closed = false;
  function update() {
    if (closed) return;
    const width = chart.element.clientWidth, height = chart.element.clientHeight, mobile = width <= 768, reserved = dialog.open && !mobile ? dockWidth(width) : 0, bottom = dialog.open && mobile && body.dataset.thumb !== "true" ? Math.max(0, Math.floor(Math.min(height * 0.45, height - 330))) : 0, key = [reserved, bottom, mobile, dialog.open].join(":");
    if (key === last) return;
    last = key;
    body.toggleAttribute("data-paper-dock", reserved > 0);
    body.toggleAttribute("data-paper-bottom", bottom > 0);
    dialog.dataset.paperMobile = String(mobile);
    body.style.setProperty("--paper-dock-width", reserved + "px");
    body.style.setProperty("--paper-bottom", bottom + "px");
  }
  __name(update, "update");
  const observer = new win.ResizeObserver(update);
  observer.observe(chart.element);
  dialog.addEventListener("close", update);
  win.addEventListener("resize", update);
  return { update, destroy() {
    closed = true;
    observer.disconnect();
    win.removeEventListener("resize", update);
    dialog.removeEventListener("close", update);
    body.removeAttribute("data-paper-dock");
    body.removeAttribute("data-paper-bottom");
    body.style.removeProperty("--paper-dock-width");
    body.style.removeProperty("--paper-bottom");
  } };
}
__name(mountPaperDock, "mountPaperDock");

// src/paper-ui.mjs
function mountPaperUI({ chart, root, engine, changed, modify, undo, canUndo = /* @__PURE__ */ __name(() => false, "canUndo"), locale }) {
  const doc = chart.element.ownerDocument, body = root.querySelector(".lumen-workspace"), t = paperLabels(), el = /* @__PURE__ */ __name((tag, text) => Object.assign(doc.createElement(tag), { textContent: text || "" }), "el");
  let unbind, opener, dialog, view, instrument, accountValue, notice, calc, cost, dock, submit, undoButton, side = "buy", type = "market", tab = "positions", preview, signature = "";
  const inputs = {}, segments = {}, tabs = [];
  const precision = /* @__PURE__ */ __name(() => paperPrecision(chart.info, engine.state().last?.close || 1), "precision"), money = /* @__PURE__ */ __name((n) => Number.isFinite(n) ? n.toFixed(2) : "—", "money");
  function message(text, error = false) {
    if (!notice) return;
    notice.textContent = error ? paperError(text) : text;
    notice.dataset.error = String(error);
  }
  __name(message, "message");
  function read() {
    return { side, type, sizeMode: inputs.sizeMode.value, quantity: Number(inputs.quantity.value), price: Number(inputs.price.value), leverage: Number(inputs.leverage.value), tp: inputs.tp.value, sl: inputs.sl.value };
  }
  __name(read, "read");
  function normalize() {
    const p = precision();
    for (const key of ["price", "tp", "sl"]) if (inputs[key].value !== "") {
      const n = Number(inputs[key].value);
      if (Number.isFinite(n)) inputs[key].value = priceText(n, p);
    }
    if (inputs.quantity.value !== "") {
      const step = inputs.sizeMode.value === "quantity" ? p.qtyStep : 0.01;
      inputs.quantity.value = String(roundStep(Number(inputs.quantity.value), step));
    }
  }
  __name(normalize, "normalize");
  function calculate() {
    if (!dialog?.open) return;
    try {
      preview = paperPreview(read(), engine.state(), chart.info);
      const p = preview.precision;
      calc.textContent = `${t.quantity} ${quantityText(preview.quantity, p)} · 名义 ${money(preview.notional)} USD · 保证金 ${money(preview.margin)} USD
止损最大亏损 ${money(preview.loss)} USD (${money(preview.lossPercent)}%) · 目标收益 ${money(preview.reward)} USD · R:R ${money(preview.rr)}`;
      cost.textContent = `${t.estimate} · 成交 ${priceText(preview.entry, p)} · ${type === "limit" ? "挂单" : "吃单"}手续费 ${money(preview.fee)} USD · 总保证金/成本 ${money(preview.total)} USD${preview.liquidation !== null ? " · 强平 " + priceText(preview.liquidation, p) : ""}`;
      submit.disabled = preview.insufficient;
      if (preview.insufficient) cost.textContent += " · 可用保证金不足";
      calc.removeAttribute("data-error");
    } catch (e) {
      preview = null;
      calc.textContent = paperError(e);
      calc.dataset.error = "true";
      cost.textContent = t.estimate + " · —";
      submit.disabled = true;
    }
  }
  __name(calculate, "calculate");
  function action(text, fn, status = t.changed) {
    const b = el("button", text);
    b.type = "button";
    b.onclick = () => {
      try {
        fn();
        changed();
        render();
        message(typeof status === "function" ? status() : status);
      } catch (e) {
        message(e.message, true);
      }
    };
    return b;
  }
  __name(action, "action");
  function render(event) {
    if (!dialog?.open) return;
    const s = engine.state(), p = precision();
    const symbol = chart.info?.symbol;
    instrument.translate = !symbol;
    if (instrument.textContent !== (symbol || "图表")) instrument.textContent = symbol || "图表";
    accountValue.textContent = " · " + priceText(s.last?.close, p) + "\n" + t.equity + " " + money(s.equity) + " USD · " + t.balance + " " + money(s.balance) + " USD";
    undoButton.disabled = !canUndo();
    calculate();
    if (event?.type === "fill") message(t.filled);
    else if (event?.type === "order") message(event.modified ? t.changed : t[event.order?.status] || t.submitted);
    const key = JSON.stringify(tab === "positions" ? [tab, s.position, s.unrealized] : tab === "orders" ? [tab, s.orders] : [tab, s.history]);
    if (key === signature) return;
    signature = key;
    view.replaceChildren();
    for (const b of tabs) {
      const on = b.dataset.paperTab === tab;
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on ? 0 : -1;
    }
    if (tab === "positions") {
      const pos = s.position;
      if (!pos) view.append(el("p", "无模拟仓位"));
      else {
        const row = el("article");
        row.className = "paper-row";
        const pnl = s.unrealized, percent = pnl / (pos.entry * pos.quantity) * 100, title = el("strong", `${pos.side === "buy" ? "多" : "空"} ${quantityText(pos.quantity, p)} @ ${priceText(pos.entry, p)}`), value = el("span", `${pnl >= 0 ? "+" : ""}${money(pnl)} USD (${money(percent)}%)`);
        value.style.color = pnl >= 0 ? "var(--up)" : "var(--down)";
        row.append(title, value, el("small", `TP ${pos.tp === null ? "—" : priceText(pos.tp, p)} · SL ${pos.sl === null ? "—" : priceText(pos.sl, p)}`), action("平仓50%", () => engine.close(pos.quantity / 2), t.filled), action("反手", () => engine.reverse(), t.filled), action("全部平仓", () => engine.closeAll(), t.filled));
        view.append(row);
      }
    } else if (tab === "orders") for (const o of s.orders) {
      const row = el("article");
      row.className = "paper-row";
      row.append(el("strong", `${t[o.side]} · ${t[o.type]} ${priceText(o.price, p)}`), el("span", `${quantityText(o.quantity, p)} · ${t[o.status] || o.status}`));
      if (o.reason) row.append(el("small", paperError(o.reason)));
      if (o.status === "pending") row.append(action("撤单", () => engine.cancel(o.id), t.canceled));
      view.append(row);
    }
    else for (const h of s.history) {
      const row = el("article");
      row.className = "paper-row";
      row.dataset.paperTrade = h.id;
      const percent = h.pnl / (h.entry * h.quantity) * 100;
      row.append(el("strong", `${h.side === "buy" ? "多" : "空"} ${quantityText(h.quantity, p)} · ${priceText(h.entry, p)} → ${priceText(h.exit, p)}`), el("span", `${h.pnl >= 0 ? "+" : ""}${money(h.pnl)} USD (${money(percent)}%)`), el("small", h.reason === "SL" ? "止损" : h.reason === "TP" ? "止盈" : h.reason === "close" ? "平仓" : h.reason === "liquidation" ? "强平" : "反向平仓"));
      view.append(row);
    }
  }
  __name(render, "render");
  function field(key, label2, type2 = "number", value = "") {
    const wrap = el("label", label2), input = el(type2 === "select" ? "select" : "input");
    input.setAttribute("aria-label", label2);
    if (type2 === "select") for (const [v, text] of value) {
      const o = el("option", text);
      o.value = v;
      input.append(o);
    }
    else {
      input.type = type2;
      input.value = String(value);
      input.step = "any";
    }
    inputs[key] = input;
    wrap.append(input);
    return wrap;
  }
  __name(field, "field");
  function segment(key, items, select) {
    const group = el("div");
    group.className = "paper-segment " + key;
    group.setAttribute("role", "group");
    for (const [value, text] of items) {
      const b = el("button", text);
      b.type = "button";
      b.dataset[key] = value;
      b.setAttribute("aria-pressed", String((key === "side" ? side : type) === value));
      b.onclick = () => {
        select(value);
        for (const n of group.children) n.setAttribute("aria-pressed", String(n === b));
        inputs.price.disabled = type === "market";
        calculate();
      };
      group.append(b);
    }
    segments[key] = group;
    return group;
  }
  __name(segment, "segment");
  function open() {
    if (!dialog?.open) opener = root.activeElement || doc.activeElement;
    if (dialog) {
      dialog.show();
      dock.update();
      render();
      return;
    }
    dialog = el("dialog");
    dialog.className = "paper-dialog";
    dialog.setAttribute("aria-label", "Paper trading / 模拟交易");
    dialog.dataset.tab = tab;
    const css = el("style");
    css.textContent = `.lumen-workspace[data-paper-dock]{padding-right:var(--paper-dock-width)!important;box-sizing:border-box;position:relative}.lumen-workspace[data-paper-bottom]{padding-bottom:var(--paper-bottom)!important;box-sizing:border-box;position:relative}.paper-dialog{box-sizing:border-box;position:absolute;inset:0 0 0 auto;margin:0;width:var(--paper-dock-width,328px);max-width:100%;height:100%;max-height:100%;padding:12px;background:var(--panel);color:var(--ink);border:0;border-left:1px solid var(--line);border-radius:0;z-index:50;overflow:auto;font:12px/1.45 var(--sans);font-variant-numeric:tabular-nums;scroll-padding-block:64px 24px}.paper-dialog header{position:sticky;top:-12px;background:var(--panel);z-index:3;display:flex;align-items:center;justify-content:space-between;gap:8px;padding-block:8px}.paper-dialog strong{font-size:12px}.paper-dialog p{white-space:pre-line;margin:6px 0;overflow-wrap:anywhere}.paper-dialog button,.paper-dialog input,.paper-dialog select{font:inherit;color:var(--ink);background:var(--raised);border:1px solid var(--line-strong,#ffffff57);border-radius:4px;box-sizing:border-box;min-width:0;max-width:100%;min-height:30px;padding:4px 6px}.paper-dialog button{cursor:pointer}.paper-dialog button:disabled{opacity:.45;cursor:default}.paper-dialog :focus-visible{outline:2px solid var(--accent);outline-offset:1px}.paper-ticket{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.paper-ticket label,.paper-dialog details>label{display:grid;gap:4px;color:var(--muted);font-size:11px}.paper-segment{display:flex;gap:4px;margin:8px 0}.paper-segment button{flex:1;border:0;min-height:32px}.paper-segment.side button{font-weight:650;font-size:14px;min-height:36px}.paper-segment [data-side=buy][aria-pressed=true]{background:var(--up);color:#fff}.paper-segment [data-side=sell][aria-pressed=true]{background:var(--down);color:#fff}.paper-segment.type [aria-pressed=true]{background:var(--accent-bg);color:var(--ink);box-shadow:inset 0 -2px var(--accent)}.paper-risk,.paper-cost{padding:8px;background:var(--raised);border-radius:4px;font-size:11px}.paper-notice{color:var(--muted);font-size:11px}.paper-submit{width:100%;margin-block:8px;background:var(--accent-bg)!important}.paper-tabs{display:flex;border-bottom:1px solid var(--line);gap:4px;margin-block:8px}.paper-tabs button{flex:1;border:0;background:transparent}.paper-tabs [aria-selected=true]{box-shadow:inset 0 -2px var(--accent);color:var(--ink)}.paper-row{display:flex;flex-wrap:wrap;gap:6px;padding:8px 0;border-bottom:1px solid var(--line)}.paper-row strong,.paper-row small{flex-basis:100%}.paper-row small{color:var(--muted)}.paper-dialog [data-error=true]{color:var(--down)}.paper-dialog details{margin-top:12px}.paper-dialog details>label{margin-block:8px}.paper-dialog[data-paper-mobile=true]{inset:auto 0 0;width:100%;height:var(--paper-bottom,45dvh);max-height:55dvh;border-top:1px solid var(--line);border-left:0;border-radius:8px 8px 0 0}.paper-dialog[data-paper-mobile=true] button,.paper-dialog[data-paper-mobile=true] input,.paper-dialog[data-paper-mobile=true] select{min-height:44px}`;
    const header = el("header"), close = el("button", t.close);
    close.type = "button";
    close.onclick = () => dialog.close();
    header.append(el("strong", "Paper trading / 模拟交易"), close);
    const warning = el("p", "No real funds / 无真实资金 · 不连接钱包，不签名，不下真实订单。");
    warning.className = "paper-notice";
    const summary = el("p");
    summary.className = "paper-summary";
    instrument = el("span");
    accountValue = el("span");
    summary.append(instrument, accountValue);
    notice = el("p");
    notice.setAttribute("role", "status");
    const ticket = el("section");
    ticket.className = "paper-ticket";
    const p = precision(), s = engine.state();
    ticket.append(field("sizeMode", t.sizeMode, "select", ["quantity", "usd", "percent", "riskUsd", "riskPercent"].map((k) => [k, t[k]])), field("quantity", t.size, "number", 1), field("price", t.price, "number", priceText(s.last?.close || 1, p)), field("leverage", t.leverage, "number", 1), field("tp", t.tp, "number", ""), field("sl", t.sl, "number", ""));
    inputs.price.disabled = true;
    calc = el("p");
    calc.className = "paper-risk";
    cost = el("p");
    cost.className = "paper-cost";
    submit = action(t.submit, () => {
      normalize();
      const result = paperPreview(read(), engine.state(), chart.info);
      engine.place(result.input);
    }, () => type === "market" ? t.filled : t.submitted);
    submit.className = "paper-submit";
    submit.dataset.paperPlace = "";
    const nav = el("nav");
    nav.className = "paper-tabs";
    nav.setAttribute("role", "tablist");
    for (const key of ["positions", "orders", "history"]) {
      const b = el("button", t[key]);
      b.type = "button";
      b.setAttribute("role", "tab");
      b.dataset.paperTab = key;
      b.onclick = () => {
        tab = key;
        dialog.dataset.tab = key;
        signature = "";
        render();
      };
      b.onkeydown = (e) => {
        if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
          e.preventDefault();
          const i = tabs.indexOf(b), next = tabs[(i + (e.key === "ArrowLeft" ? -1 : 1) + tabs.length) % tabs.length];
          next.click();
          next.focus();
        }
      };
      tabs.push(b);
      nav.append(b);
    }
    view = el("section");
    view.className = "paper-view";
    view.setAttribute("role", "tabpanel");
    undoButton = action(t.undo, () => undo(), t.undone);
    undoButton.dataset.paperUndo = "";
    const exportButton = action("导出历史 CSV", () => {
      const url = URL.createObjectURL(new Blob([paperCSV(engine.state().history)], { type: "text/csv;charset=utf-8" })), a = el("a");
      a.href = url;
      a.download = "paper-trades.csv";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    }, "历史 CSV 已导出");
    const account = el("details");
    account.append(el("summary", "账户设置 / 重置"));
    account.append(field("initialBalance", "初始余额", "number", s.settings.initialBalance), field("maker", "挂单费率%", "number", s.settings.maker * 100), field("taker", "吃单费率%", "number", s.settings.taker * 100), field("slippage", "滑点%", "number", s.settings.slippage * 100), action("确认重置账户", () => {
      if (!doc.defaultView.confirm(display(dialog.lang || "zh", "重置本地模拟账户与订单历史？"))) return;
      engine.reset({ initialBalance: Number(inputs.initialBalance.value), maker: Number(inputs.maker.value) / 100, taker: Number(inputs.taker.value) / 100, slippage: Number(inputs.slippage.value) / 100 });
    }, "模拟账户已重置"));
    dialog.append(css, header, warning, summary, segment("side", [["buy", t.buy], ["sell", t.sell]], (v) => side = v), segment("type", ["market", "limit", "stop"].map((k) => [k, t[k]]), (v) => type = v), ticket, calc, cost, submit, notice, nav, view, undoButton, exportButton, account);
    for (const [key, input] of Object.entries(inputs)) {
      input.oninput = calculate;
      input.onchange = calculate;
      if (["price", "tp", "sl", "quantity"].includes(key)) input.onblur = () => {
        try {
          normalize();
          calculate();
        } catch (e) {
          message(e.message, true);
        }
      };
    }
    dialog.onkeydown = (e) => {
      e.stopPropagation();
      if (e.key === "Escape") {
        e.preventDefault();
        dialog.close();
      }
    };
    dialog.addEventListener("close", () => {
      if (!dialog.open && opener?.isConnected) opener.focus({ preventScroll: true });
    });
    body.append(dialog);
    if (doc.defaultView.MutationObserver) unbind = bindLanguage(dialog, void 0, { region: true, initialLocale: locale });
    dock = mountPaperDock({ chart, body, dialog });
    dialog.show();
    dock.update();
    render();
  }
  __name(open, "open");
  return { open, render, message, destroy() {
    unbind?.();
    dock?.destroy();
    dialog?.remove();
  } };
}
__name(mountPaperUI, "mountPaperUI");

// src/crypto-status.mjs
function checkedBondingCurve(input) {
  if (!input || typeof input !== "object" || !["active", "graduated"].includes(input.status) || !Number.isFinite(input.progress) || input.progress < 0 || input.progress > 1 || !Number.isSafeInteger(input.updatedAt) || input.updatedAt < 0) throw TypeError("Invalid bonding curve status/progress/time");
  const result = { progress: input.progress, status: input.status, updatedAt: input.updatedAt };
  for (const key of ["marketCap", "graduationCap", "raised", "target"]) if (input[key] !== void 0) {
    if (typeof input[key] !== "number" || !Number.isFinite(input[key]) || input[key] < 0 || input[key] > 1e18) throw TypeError("Invalid bonding curve " + key);
    result[key] = input[key];
  }
  return result;
}
__name(checkedBondingCurve, "checkedBondingCurve");
function intervalChips(info) {
  const intervals = info?.intervals || [], provenance = info?.intervalSources || {};
  return ["1s", "1m", "5m", "15m", "1h", "4h", "1d"].map((interval) => ({ interval, enabled: intervals.includes(interval) && (interval !== "1s" || info?.capabilities?.subMinute === true), source: provenance[interval] === "aggregated" ? "本地聚合" : provenance[interval] === "native" ? "源原生" : "数据源声明", title: interval === "1s" && (!intervals.includes("1s") || !info?.capabilities?.subMinute) ? "数据源未声明原生秒级能力；不能由1m伪造1s" : provenance[interval] === "aggregated" ? "从已收集低周期 K 线本地聚合" : "仅加载数据源实际声明的周期" }));
}
__name(intervalChips, "intervalChips");
function staleThreshold(intervalMs) {
  if (!Number.isFinite(intervalMs) || intervalMs <= 0) throw TypeError("Invalid stale interval");
  return intervalMs >= 36e5 ? 6e5 : Math.max(3 * intervalMs, 3e4);
}
__name(staleThreshold, "staleThreshold");
function formatStale(age) {
  const seconds = Math.floor(Math.max(0, age) / 1e3);
  return "数据停滞 " + (seconds < 1 ? "<1s" : seconds < 60 ? seconds + "s" : Math.floor(seconds / 60) + "m" + (seconds % 60 ? seconds % 60 + "s" : ""));
}
__name(formatStale, "formatStale");
function createStaleDetector({ now = /* @__PURE__ */ __name(() => Date.now(), "now"), intervalMs = 6e4, threshold, mode = "live" } = {}) {
  let seen = now(), replay = false, paused = false;
  return { touch() {
    seen = now();
  }, configure(options) {
    if (options.intervalMs !== void 0) intervalMs = options.intervalMs;
    if (options.threshold !== void 0) threshold = options.threshold;
    if (options.mode !== void 0) mode = options.mode;
    if (options.replay !== void 0) replay = !!options.replay;
    if (options.paused !== void 0) paused = !!options.paused;
  }, state() {
    const limit = threshold ?? staleThreshold(intervalMs);
    if (!Number.isFinite(limit) || limit <= 0) throw TypeError("Stale threshold must be positive");
    const age = Math.max(0, now() - seen), enabled = mode === "live" && !replay && !paused;
    return { enabled, stale: enabled && age >= limit, age, seconds: Math.floor(age / 1e3), threshold: limit };
  } };
}
__name(createStaleDetector, "createStaleDetector");
function createStaleMonitor(detector, { setTimer = setTimeout, clearTimer = clearTimeout, render }) {
  let timer, closed = false, enabled = true;
  const api = { refresh(on = enabled) {
    enabled = !!on;
    if (timer !== void 0) clearTimer(timer);
    timer = void 0;
    if (closed) return;
    const state = detector.state();
    render({ ...state, stale: enabled && state.stale });
    if (enabled && state.enabled) timer = setTimer(() => {
      timer = void 0;
      api.refresh();
    }, state.stale ? 1e3 : Math.max(1, state.threshold - state.age));
  }, destroy() {
    closed = true;
    if (timer !== void 0) clearTimer(timer);
  } };
  return api;
}
__name(createStaleMonitor, "createStaleMonitor");
var selectedIntervalMs = /* @__PURE__ */ __name((interval) => intervalMilliseconds(interval || "1m"), "selectedIntervalMs");

// src/crypto-workspace.mjs
function mountCryptoWorkspace({ chart, root, scope, feed, snapshot, options = {} }) {
  const doc = chart.element.ownerDocument, win = doc.defaultView, body = root.querySelector(".lumen-workspace");
  let settings = { mode: "live", ...options }, storage;
  try {
    storage = win.localStorage;
  } catch {
  }
  let engine, ui, key, symbol, closed = false, replay = false, cursor = null, pendingBar, lineLayer, mods, curveOff, generation = 0;
  const releases = [], status = doc.createElement("div");
  status.className = "crypto-strip";
  const style = doc.createElement("style");
  style.textContent = ".crypto-strip{display:flex;gap:4px;align-items:center;flex-wrap:wrap;max-width:100%;font:11px var(--sans);font-variant-numeric:tabular-nums}.crypto-strip:empty{display:none}.crypto-strip [role=status]{color:var(--axis);font-size:11px;max-width:200px;overflow-wrap:anywhere}.crypto-strip button{min-height:28px;background:var(--raised);color:var(--ink);font:11px var(--sans);border:0;border-radius:4px}.crypto-strip progress{width:50px;height:4px}.crypto-intervals{display:flex;gap:2px;max-width:100%;overflow:auto}.crypto-intervals button{flex:none}.crypto-strip button[aria-pressed=true]{color:var(--ink);background:var(--accent-bg)}@media(max-width:768px){.crypto-strip button{min-height:44px}.crypto-strip{flex-wrap:nowrap;overflow:auto}.crypto-intervals{min-width:0}}";
  body.append(style);
  root.querySelector(".market-group")?.append(status);
  const stale = createStaleDetector({ intervalMs: selectedIntervalMs(chart.interval), mode: settings.mode, threshold: typeof settings.stale === "object" ? settings.stale.threshold : void 0 }), staleNode = doc.createElement("span"), curve = doc.createElement("span"), chips = doc.createElement("div");
  staleNode.setAttribute("role", "status");
  staleNode.dataset.stale = "";
  curve.setAttribute("role", "status");
  curve.dataset.bondingCurve = "";
  chips.className = "crypto-intervals";
  function persist() {
    try {
      storage?.setItem(key, engine.export());
      storage?.setItem("lumen.paper.enabled:" + scope, "1");
    } catch {
    }
  }
  __name(persist, "persist");
  function redraw() {
    lineLayer?.update();
  }
  __name(redraw, "redraw");
  function changed(event = { type: "change" }) {
    persist();
    redraw();
    ui?.render(event);
    chart.element.dispatchEvent(new win.CustomEvent("paper", { detail: event }));
  }
  __name(changed, "changed");
  function select() {
    const nextSymbol = chart.info?.symbol || scope, nextKey = "lumen.paper.v1:" + scope + ":" + nextSymbol;
    if (key === nextKey) return;
    ui?.destroy();
    ui = null;
    lineLayer?.destroy();
    key = nextKey;
    symbol = nextSymbol;
    let saved;
    try {
      saved = storage?.getItem(key);
    } catch {
    }
    try {
      engine = createPaperEngine({ settings: settings.paper === true ? {} : settings.paper || {}, saved, emit: /* @__PURE__ */ __name((event) => changed(event), "emit") });
    } catch {
      engine = createPaperEngine();
    }
    mods = createPaperModifications(engine, { tick: /* @__PURE__ */ __name(() => paperPrecision(chart.info, engine.state().last?.close || 1).tick, "tick") });
    lineLayer = mountPaperLines({ chart, root, getState: /* @__PURE__ */ __name(() => engine.state(), "getState"), modify: changeLine, undo: undoLine, canUndo: /* @__PURE__ */ __name(() => mods.canUndo, "canUndo"), message: /* @__PURE__ */ __name((...args) => ui?.message(...args), "message") });
    const bars = snapshot().rows;
    engine.baseline(bars.at(-1) || null);
    redraw();
  }
  __name(select, "select");
  const monitor = createStaleMonitor(stale, { setTimer: /* @__PURE__ */ __name((fn, delay) => win.setTimeout(fn, delay), "setTimer"), clearTimer: /* @__PURE__ */ __name((id) => win.clearTimeout(id), "clearTimer"), render: /* @__PURE__ */ __name((s) => {
    const text = s.stale ? formatStale(s.age) : "";
    if (staleNode.textContent !== text) staleNode.textContent = text;
    staleNode.hidden = !s.stale;
  }, "render") });
  function staleRefresh() {
    monitor.refresh(!!settings.stale);
  }
  __name(staleRefresh, "staleRefresh");
  function changeLine(kind, id, price) {
    const value = mods.change(kind, id, price);
    ui?.render();
    return value;
  }
  __name(changeLine, "changeLine");
  function undoLine() {
    mods.undo();
    ui?.render();
  }
  __name(undoLine, "undoLine");
  async function curveRefresh() {
    const token = ++generation;
    curveOff?.();
    curveOff = null;
    curve.replaceChildren();
    const source = feed();
    if (!settings.bonding || typeof source?.getBondingCurve !== "function") return;
    const show = /* @__PURE__ */ __name((input) => {
      if (closed || token !== generation) return;
      try {
        const value = checkedBondingCurve(input);
        curve.replaceChildren();
        const text = doc.createElement("span");
        text.textContent = "Bonding " + Math.round(value.progress * 100) + "% · " + (value.status === "graduated" ? "已毕业" : "进行中") + (source.info().synthetic ? " · 合成" : "");
        const progress = doc.createElement("progress");
        progress.max = 1;
        progress.value = value.progress;
        progress.setAttribute("aria-label", "Bonding curve progress");
        curve.append(text, progress);
        curve.title = "仅数据源提供的状态 · " + (source.info().synthetic ? "SYNTHETIC / 合成演示" : "数据源声明");
      } catch {
        curve.textContent = "Bonding 数据无效";
      }
    }, "show");
    try {
      show(await source.getBondingCurve(symbol));
      if (token === generation && typeof source.subscribeBondingCurve === "function") {
        const off = source.subscribeBondingCurve(symbol, show);
        if (typeof off !== "function") throw Error("Invalid unsubscribe");
        curveOff = off;
      }
    } catch {
      if (token === generation) curve.textContent = "Bonding 暂不可用";
    }
  }
  __name(curveRefresh, "curveRefresh");
  function configure(next = {}) {
    settings = { ...settings, ...next };
    stale.configure({ mode: settings.mode, threshold: typeof settings.stale === "object" ? settings.stale.threshold : staleThreshold(selectedIntervalMs(chart.interval)) });
    status.replaceChildren();
    if (settings.paper) {
      const b = doc.createElement("button");
      b.textContent = "模拟交易";
      b.setAttribute("aria-label", "Paper trading / 模拟交易");
      b.onclick = () => paper.open();
      status.append(b);
    }
    if (settings.bonding) status.append(curve);
    if (settings.stale) status.append(staleNode);
    staleRefresh();
    if (settings.intervals) {
      chips.replaceChildren();
      for (const c of intervalChips(chart.info)) {
        const b = doc.createElement("button");
        b.textContent = c.interval === "1d" ? "1D" : c.interval;
        const source = doc.createElement("small");
        source.style.cssText = "display:block;font-size:9px;line-height:11px";
        source.textContent = c.enabled ? c.source : "未支持";
        b.append(source);
        b.dataset.cryptoInterval = c.interval;
        b.disabled = !c.enabled;
        b.title = c.title + " · " + c.source;
        b.setAttribute("aria-pressed", String(chart.interval === c.interval));
        b.onclick = () => chart.setInterval(c.interval).catch(() => {
        });
        chips.append(b);
      }
      status.append(chips);
    }
    curveRefresh();
    return { mode: settings.mode };
  }
  __name(configure, "configure");
  const on = /* @__PURE__ */ __name((type, fn) => {
    const guarded = /* @__PURE__ */ __name((e) => {
      try {
        fn(e);
      } catch {
        let error = status.querySelector("[data-paper-error]");
        if (!error) {
          error = doc.createElement("span");
          error.dataset.paperError = "";
          error.setAttribute("role", "status");
          status.append(error);
        }
        error.textContent = "模拟账户无法处理本次更新；请检查余额或导出/重置。";
      }
    }, "guarded");
    chart.addEventListener(type, guarded);
    releases.push(() => chart.removeEventListener(type, guarded));
  }, "on");
  on("bar", (e) => {
    const d = e.detail;
    if (!d?.bar) return;
    pendingBar = d.bar;
    if (d.historical) {
      if (!replay) {
        engine.baseline(d.bar);
        redraw();
        ui?.render();
      }
      return;
    }
    stale.touch();
    staleRefresh();
    if (settings.paper) engine.process(d.bar, { mode: engine.state().last?.time === d.bar.time ? "tick" : "bar" });
    else engine.baseline(d.bar);
  });
  on("ready", () => {
    select();
    engine.baseline(snapshot().rows.at(-1) || null);
    stale.touch();
    stale.configure({ intervalMs: selectedIntervalMs(chart.interval) });
    configure();
  });
  on("replay", (e) => {
    const d = e.detail;
    stale.configure({ replay: d.active });
    staleRefresh();
    if (d.action === "cursor") {
      if (settings.paper && replay && cursor !== null && d.index > cursor && pendingBar) engine.process(pendingBar, { mode: "bar" });
      else engine.baseline(pendingBar || snapshot().rows.at(-1));
      cursor = d.index;
    }
    if (d.action === "stop") {
      cursor = null;
      engine.baseline(snapshot().rows.at(-1) || null);
    }
    replay = d.active;
    redraw();
    ui?.render();
  });
  const paper = { open() {
    settings.paper = true;
    select();
    ui ??= mountPaperUI({ chart, root, engine, changed, modify: changeLine, undo: undoLine, canUndo: /* @__PURE__ */ __name(() => mods.canUndo, "canUndo"), locale: settings.locale });
    ui.open();
  }, state: /* @__PURE__ */ __name(() => engine.state(), "state"), modify: /* @__PURE__ */ __name((id, spec) => {
    changeLine("order", id, spec.price);
    return engine.state().orders.find((o) => o.id === id);
  }, "modify"), undo: /* @__PURE__ */ __name(() => {
    undoLine();
    lineLayer.cancel();
  }, "undo"), place: /* @__PURE__ */ __name((spec) => {
    settings.paper = true;
    return engine.place(spec);
  }, "place"), cancel: /* @__PURE__ */ __name((id) => engine.cancel(id), "cancel"), close: /* @__PURE__ */ __name((quantity) => engine.close(quantity), "close"), closeAll: /* @__PURE__ */ __name(() => engine.closeAll(), "closeAll"), reverse: /* @__PURE__ */ __name(() => engine.reverse(), "reverse"), setProtection: /* @__PURE__ */ __name((spec) => engine.setProtection(spec), "setProtection"), reset: /* @__PURE__ */ __name((spec) => {
    mods.clear();
    lineLayer.cancel();
    return engine.reset(spec);
  }, "reset"), export: /* @__PURE__ */ __name(() => engine.export(), "export"), import: /* @__PURE__ */ __name((source) => {
    const result = engine.import(source);
    mods.clear();
    lineLayer.cancel();
    changed();
    return result;
  }, "import"), csv: /* @__PURE__ */ __name(() => paperCSV(engine.state().history), "csv") };
  select();
  configure();
  return { paper, configure, destroy() {
    closed = true;
    generation++;
    monitor.destroy();
    curveOff?.();
    releases.splice(0).forEach((off) => off());
    lineLayer?.destroy();
    ui?.destroy();
    status.remove();
    style.remove();
  } };
}
__name(mountCryptoWorkspace, "mountCryptoWorkspace");
export {
  mountCryptoWorkspace
};
