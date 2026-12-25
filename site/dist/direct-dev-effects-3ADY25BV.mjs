/* Readable contributor build; production uses direct.mjs. */
import {
  zoomWindow
} from "./direct-dev-chunk-JEIJVFEO.mjs";
import "./direct-dev-chunk-XUJYFIWQ.mjs";
import "./direct-dev-chunk-3656T56W.mjs";
import {
  __name
} from "./direct-dev-chunk-XDJNM3OZ.mjs";

// src/kinetic.mjs
function decayStep(velocity, dt) {
  const tau = 105, decay = Math.exp(-Math.min(64, Math.max(0, dt)) / tau);
  return { velocity: velocity * decay, delta: velocity * tau * (1 - decay) };
}
__name(decayStep, "decayStep");
var smoothProgress = /* @__PURE__ */ __name((t) => 1 - (1 - Math.max(0, Math.min(1, t))) ** 3, "smoothProgress");
function flickVelocity(drag, time) {
  const tail = drag.samples.at(-1), head = drag.samples[0], dt = tail.time - head.time;
  if (time - tail.time > 70 || dt <= 0) return 0;
  const velocity = (tail.x - head.x) / dt, speed = Math.abs(velocity), duration = tail.time - drag.startTime;
  if (speed < 0.9) return 0;
  if (drag.pointerType !== "touch" && (duration < 80 || speed < 1.4 * Math.abs(tail.x - drag.startX) / Math.max(1, duration))) return 0;
  return Math.max(-2, Math.min(2, velocity));
}
__name(flickVelocity, "flickVelocity");
function createKinetic({ read, pan, zoom, allowed, request, cancel, now }) {
  let frame = 0, drag, task, target, direction = 0;
  const stop = /* @__PURE__ */ __name(() => {
    cancel(frame);
    frame = 0;
    task = void 0;
    target = void 0;
    direction = 0;
  }, "stop");
  const tick = /* @__PURE__ */ __name((time) => {
    frame = 0;
    if (!allowed() || !task) {
      stop();
      return;
    }
    const s = read();
    if (task.kind === "zoom") {
      const p = Math.min(1, (time - task.time) / 150), span = task.from + (target - task.from) * smoothProgress(p);
      zoom(span, task.fraction, task.anchor);
      if (p >= 1) {
        stop();
        return;
      }
    } else {
      const step = decayStep(task.velocity, time - task.time), delta = Math.max(-task.remaining, Math.min(task.remaining, step.delta));
      task.remaining -= Math.abs(delta);
      task.velocity = step.velocity;
      task.time = time;
      task.pixels += delta;
      const end = Math.max(s.span, Math.min(s.count, Math.round(task.end - task.pixels / task.slot)));
      pan(end);
      if (task.remaining < 0.1 || Math.abs(step.velocity) < 0.015 || end === s.span && delta > 0 || end === s.count && delta < 0) {
        stop();
        return;
      }
    }
    frame = request(tick);
  }, "tick");
  return { stop, input(kind, x, pointerType = "mouse", stamp = now()) {
    if (kind === "stop") {
      stop();
      drag = void 0;
      return;
    }
    if (kind === "start") {
      stop();
      drag = { startX: x, startTime: stamp, pointerType, samples: [{ x, time: stamp }] };
      return;
    }
    if (kind === "move" && drag) {
      const t = stamp;
      drag.samples.push({ x, time: t });
      while (drag.samples.length > 2 && drag.samples[0].time < t - 60) drag.samples.shift();
      return;
    }
    if (kind === "end") {
      const velocity = drag && flickVelocity(drag, stamp);
      if (!velocity || !allowed()) {
        drag = void 0;
        return;
      }
      const s = read(), slot = s.width / (s.span + s.margin);
      task = { kind: "pan", time: now(), velocity, pixels: 0, end: s.end, slot, remaining: Math.min(120, 2 * slot) };
      drag = void 0;
      frame = request(tick);
    }
  }, wheel(factor, fraction) {
    if (!allowed()) return false;
    const s = read(), sign = factor > 1 ? 1 : -1, base = direction === sign && target !== void 0 ? target : s.span;
    cancel(frame);
    target = zoomWindow({ ...s, target: base * factor, fraction }).span;
    direction = sign;
    task = { kind: "zoom", from: s.span, time: now(), fraction, anchor: Math.floor(s.end - s.span + fraction * (s.span + s.margin) + 1e-8) };
    frame = request(tick);
    return true;
  }, get active() {
    return !!frame;
  } };
}
__name(createKinetic, "createKinetic");

// src/effects-model.mjs
var ease = /* @__PURE__ */ __name((t) => 1 - (1 - Math.max(0, Math.min(1, t))) ** 3, "ease");
var motionAllowed = /* @__PURE__ */ __name((options, reduced) => options.animations !== false && !reduced, "motionAllowed");
function markerStyle(trades, mobile, threshold, enabled = true, overflow = false) {
  const whale = enabled && !overflow && trades.some((t) => Number.isFinite(t.usd) && t.usd >= threshold);
  return { size: whale ? mobile ? 26 : 30 : mobile ? 22 : 24, pad: enabled && !overflow ? whale ? 18 : 8 : 0, whale };
}
__name(markerStyle, "markerStyle");
var intersects = /* @__PURE__ */ __name((a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top, "intersects");
function haloSafe(face, pad, rects, bounds) {
  const box = { left: face.left - pad, right: face.right + pad, top: face.top - pad, bottom: face.bottom + pad };
  return box.left >= 0 && box.right <= bounds.width && box.top >= bounds.top && box.bottom <= bounds.bottom && !rects.some((r) => intersects(box, r));
}
__name(haloSafe, "haloSafe");
function safeTrail(a, b, rects) {
  if (Math.hypot(b.x - a.x, b.y - a.y) > 160) return false;
  return !rects.some((r) => {
    let lo = 0, hi = 1;
    for (const [p, q] of [[a.x - b.x, a.x - r.left + 1], [b.x - a.x, r.right + 1 - a.x], [a.y - b.y, a.y - r.top + 1], [b.y - a.y, r.bottom + 1 - a.y]]) {
      if (!p) {
        if (q < 0) return false;
        continue;
      }
      const t = q / p;
      if (p < 0) lo = Math.max(lo, t);
      else hi = Math.min(hi, t);
      if (lo > hi) return false;
    }
    return true;
  });
}
__name(safeTrail, "safeTrail");
function priceFlash() {
  let previous, state;
  return { observe(value, time) {
    if (!Number.isFinite(value)) return;
    if (previous !== void 0 && previous !== value) state = { direction: value > previous ? "up" : "down", start: time, value };
    previous = value;
  }, reset() {
    previous = state = void 0;
  }, at(time) {
    if (!state) return null;
    const t = (time - state.start) / 500;
    return t >= 0 && t < 1 ? { ...state, progress: ease(t), alpha: 1 - ease(t) } : null;
  } };
}
__name(priceFlash, "priceFlash");
function arrivalTracker() {
  let known = /* @__PURE__ */ new Set(), latest = -Infinity, initialized = false, pending = /* @__PURE__ */ new Set();
  const key = /* @__PURE__ */ __name((t) => [t.time, t.walletId || t.wallet, t.side, t.tx || t.source?.url, t.logIndex, t.price, t.quantity].join("|"), "key");
  return { key, ingest(rows) {
    for (const t of rows) {
      const id = key(t);
      if (initialized && !known.has(id) && t.time >= latest) pending.add(id);
      known.add(id);
    }
    latest = Math.max(latest, rows.at(-1)?.time ?? -Infinity);
    initialized = true;
  }, get hasPending() {
    return pending.size > 0;
  }, take() {
    const out = pending;
    pending = /* @__PURE__ */ new Set();
    return out;
  }, reset() {
    known.clear();
    pending.clear();
    latest = -Infinity;
    initialized = false;
  } };
}
__name(arrivalTracker, "arrivalTracker");
function columnPieces(box, rects) {
  let parts = [box];
  for (const r of rects) {
    if (r.right <= box.left || r.left >= box.right) continue;
    parts = parts.flatMap((p) => r.bottom <= p.top || r.top >= p.bottom ? [p] : [...r.top > p.top ? [{ ...p, bottom: r.top }] : [], ...r.bottom < p.bottom ? [{ ...p, top: r.bottom }] : []]);
  }
  return parts;
}
__name(columnPieces, "columnPieces");

// src/effects.mjs
function mountEffects({ root, body, canvas, settings, onChange, scope, motion, idleDecoration = true }) {
  const win = canvas.ownerDocument.defaultView, doc = canvas.ownerDocument, host = root.host, parent = host.parentElement, media = win.matchMedia("(prefers-reduced-motion: reduce)"), tracker = arrivalTracker(), flash = priceFlash(), jobs = /* @__PURE__ */ new Map(), running = /* @__PURE__ */ new Set(), motions = /* @__PURE__ */ new WeakMap();
  let view, layer, frameColors, raf = 0, frozen = null, origin = 0, disposed = false, lastSpan, lastInterval, observedPrice, lastPrice, highlightOn = false, lastPaint, dormantClean = false, wasAnimating = false, textureCanvas, textureKey;
  const kinetic = motion && createKinetic({ ...motion, allowed: /* @__PURE__ */ __name(() => motionAllowed(settings, media.matches), "allowed"), request: /* @__PURE__ */ __name((fn) => win.requestAnimationFrame(fn), "request"), cancel: /* @__PURE__ */ __name((id) => win.cancelAnimationFrame(id), "cancel"), now: /* @__PURE__ */ __name(() => win.performance.now(), "now") });
  const storageKey = "lumen.effects.v1:" + scope;
  try {
    if (settings.effects && win.localStorage.getItem(storageKey) === "off") settings.effects = false;
  } catch {
  }
  const overlay = doc.createElement("canvas");
  if (!idleDecoration) {
    overlay.hidden = true;
    overlay.width = overlay.height = 0;
  }
  overlay.className = "lumen-effects";
  overlay.setAttribute("aria-hidden", "true");
  overlay.style.cssText = "position:absolute;left:0;top:0;pointer-events:none;z-index:2";
  canvas.parentElement.append(overlay);
  const ctx = overlay.getContext("2d");
  const css = doc.createElement("style");
  css.textContent = `[data-fx=on] .chart-tools,[data-fx=on] .trade-detail,[data-fx=on] .topbar{box-shadow:0 4px 18px #0002,inset 0 1px #ffffff06}[data-fx=on] .trade-marker[data-whale=true]>.trade-avatar{border-width:2px}[data-motion=on] .indicator-modal,[data-motion=on] .menu-card,[data-motion=on] #research-panel{opacity:1;transform:translateY(0);transition:opacity 180ms cubic-bezier(.2,.7,.2,1),transform 180ms cubic-bezier(.2,.7,.2,1),display 180ms allow-discrete,overlay 180ms allow-discrete}[data-motion=on] #research-panel{transition:opacity 180ms cubic-bezier(.2,.7,.2,1),transform 180ms cubic-bezier(.2,.7,.2,1)}[data-motion=on] .indicator-modal:not([open]),[data-motion=on] #research-panel[hidden]{opacity:0;transform:translateY(3px)}@starting-style{[data-motion=on] .indicator-modal[open],[data-motion=on] details[open]>.menu-card,[data-motion=on] #research-panel:not([hidden]){opacity:0;transform:translateY(3px)}}.lumen-fx-toggle{display:flex;align-items:center;gap:8px;padding:6px;font:11px system-ui;color:var(--muted)}@media(prefers-reduced-motion:reduce){[data-motion] *{animation-duration:0s!important;transition-duration:0s!important}}`;
  root.append(css);
  const toggle = doc.createElement("label"), input = doc.createElement("input");
  toggle.className = "lumen-fx-toggle";
  input.type = "checkbox";
  input.setAttribute("aria-label", "钱包标记动效");
  toggle.append(input, "钱包标记动效");
  root.getElementById("wallet-markers-toggle")?.after(toggle);
  input.onchange = () => configure({ ...settings, effects: input.checked });
  const allowed = /* @__PURE__ */ __name(() => motionAllowed(settings, media.matches), "allowed"), clock = /* @__PURE__ */ __name(() => frozen === null ? win.performance.now() : origin + frozen, "clock");
  function stop(cancelAll = false) {
    win.cancelAnimationFrame(raf);
    raf = 0;
    for (const a of running) a.cancel();
    running.clear();
    if (cancelAll && !allowed()) for (const a of body.getAnimations?.({ subtree: true }) || []) a.cancel();
  }
  __name(stop, "stop");
  function configure(next) {
    Object.assign(settings, next);
    input.checked = settings.effects;
    body.dataset.fx = settings.effects ? "on" : "off";
    body.dataset.motion = allowed() ? "on" : "off";
    host.dataset.lumenAnimations = allowed() ? "on" : "off";
    lastPaint = void 0;
    if (!allowed()) {
      stop(true);
      kinetic?.stop();
    }
    if (!settings.effects) {
      jobs.clear();
      overlay.hidden = true;
    }
    try {
      win.localStorage.setItem(storageKey, settings.effects ? "on" : "off");
    } catch {
    }
    onChange();
    if (view) paint();
  }
  __name(configure, "configure");
  const reduced = /* @__PURE__ */ __name(() => configure(settings), "reduced");
  media.addEventListener("change", reduced);
  function animate(node, frames, duration = 180, key) {
    if (!allowed() || !node?.animate) return;
    const previous = motions.get(node), a = previous?.animation;
    if (key !== void 0 && previous?.key === key && running.has(a) && a.playState === "running") {
      a.currentTime = frozen ?? 0;
      return a;
    }
    a?.cancel();
    const animation = node.animate(frames, { duration, easing: "cubic-bezier(.2,.7,.2,1)" });
    motions.set(node, { key, animation });
    running.add(animation);
    animation.onfinish = animation.oncancel = () => running.delete(animation);
    if (frozen !== null) {
      animation.pause();
      animation.currentTime = frozen;
    }
    return animation;
  }
  __name(animate, "animate");
  const click = /* @__PURE__ */ __name((event) => {
    const button = event.composedPath().find((n) => n?.dataset?.backtestTab !== void 0);
    if (button) animate(parent.querySelector(`[data-backtest-view]:not([hidden])`), [{ opacity: 0.4, transform: "translateY(3px)" }, { opacity: 1, transform: "translateY(0)" }]);
  }, "click");
  parent.addEventListener("click", click);
  function visible() {
    return layer?.placements.filter((p) => !p.hidden && p.mode === "avatar") || [];
  }
  __name(visible, "visible");
  function pulse(p) {
    const group = layer.groups.get(p.key);
    if (group) {
      origin = win.performance.now();
      jobs.set(p.key, { start: origin, side: group.displayTrades[0].side, whale: group.button.dataset.whale === "true" });
    }
  }
  __name(pulse, "pulse");
  function schedule() {
    if (!raf && frozen === null && allowed() && (jobs.size || view?.end === view?.count && flash.at(clock()))) raf = win.requestAnimationFrame(() => {
      raf = 0;
      paint();
    });
  }
  __name(schedule, "schedule");
  const color = /* @__PURE__ */ __name((name) => frameColors?.[name] ?? win.getComputedStyle(body).getPropertyValue("--" + name).trim(), "color");
  function paint() {
    if (disposed || !view) return;
    const dormant = !idleDecoration && !jobs.size && !(view.end === view.count && flash.at(clock())) && !layer?.placements.some((p) => !p.hidden && p.mode === "avatar");
    if (dormant) {
      if (dormantClean) return;
      dormantClean = true;
      if (overlay.dataset.active === "true") overlay.dataset.active = "false";
      if (overlay.dataset.priceFx) overlay.dataset.priceFx = "";
      if (overlay.dataset.candleHighlight === "true") overlay.dataset.candleHighlight = "false";
      if (!overlay.hidden) overlay.hidden = true;
      if (overlay.width) overlay.width = 0;
      if (overlay.height) overlay.height = 0;
      wasAnimating = false;
      lastPaint = void 0;
      return;
    }
    dormantClean = false;
    const hidden = !settings.effects || view.span > 500;
    if (overlay.hidden !== hidden) overlay.hidden = hidden;
    if (hidden) {
      jobs.clear();
      win.cancelAnimationFrame(raf);
      raf = 0;
      return;
    }
    const v = view, dpr = win.devicePixelRatio, w = v.width ?? canvas.clientWidth, h = v.height ?? canvas.clientHeight;
    if (!w || !h) return;
    if (overlay.width !== Math.round(w * dpr)) overlay.width = Math.round(w * dpr);
    if (overlay.height !== Math.round(h * dpr)) overlay.height = Math.round(h * dpr);
    const positions = v.markersFaded || !v.markersVisible ? [] : visible(), now = clock(), rects = v.protectedRects, flashing = allowed() && v.end === v.count && flash.at(now);
    if (!jobs.size && !flashing && !wasAnimating) {
      const signature = [w, h, dpr, v.top, v.bottom, v.plotWidth, v.start, v.end, v.count, v.span, layer?.plot?.edgeBottom, v.markersVisible, v.markersFaded, v.priceText, v.priceCountdown, v.priceInk, lastPrice?.direction, color("up"), color("down"), color("accent")];
      for (const r of [...rects, ...v.tags]) signature.push(r.left, r.top, r.right, r.bottom, r.kind);
      for (const p of positions) {
        const g = layer.groups.get(p.key);
        signature.push(p.key, p.x, p.y, p.size, p.face.left, p.face.top, p.face.right, p.face.bottom, p.box.left, p.box.top, p.box.right, p.box.bottom, g?.displayTrades[0]?.price, g?.button.dataset.whale, g?.points[0]?.x, g?.trades.length, g?.displayTrades.length, g?.overflow, g?.displayTrades[0]?.side, layer?.plot?.y(g?.displayTrades[0]?.price));
      }
      if (lastPaint && signature.length === lastPaint.length && signature.every((v2, i) => Object.is(v2, lastPaint[i]))) return;
      lastPaint = signature;
    } else lastPaint = void 0;
    if (overlay.style.width !== w + "px") overlay.style.width = w + "px";
    if (overlay.style.height !== h + "px") overlay.style.height = h + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const key = [w, h, dpr, v.top, v.bottom, v.plotWidth].join("|");
    if (textureKey !== key) {
      textureCanvas ??= doc.createElement("canvas");
      textureCanvas.className = "lumen-effects-texture";
      textureCanvas.width = Math.round(w * dpr);
      textureCanvas.height = Math.round(h * dpr);
      const pen = textureCanvas.getContext("2d");
      pen.setTransform(dpr, 0, 0, dpr, 0, 0);
      pen.save();
      pen.beginPath();
      pen.rect(0, v.top, v.plotWidth, v.bottom - v.top);
      pen.clip();
      const texture = pen.createLinearGradient(0, v.top, w, v.bottom);
      texture.addColorStop(0, "#ffffff03");
      texture.addColorStop(0.5, "#ffffff00");
      texture.addColorStop(1, "#00000009");
      pen.fillStyle = texture;
      pen.fillRect(0, v.top, v.plotWidth, v.bottom - v.top);
      pen.restore();
      textureKey = key;
    }
    ctx.drawImage(textureCanvas, 0, 0, w, h);
    for (const r of rects) ctx.clearRect(r.left - 1, r.top - 1, r.right - r.left + 2, r.bottom - r.top + 2);
    if (jobs.size) {
      const current = new Set(positions.map((p) => p.key));
      for (const key2 of jobs.keys()) if (!current.has(key2)) jobs.delete(key2);
    }
    for (const p of positions) {
      const group = layer.groups.get(p.key), trade = group?.displayTrades[0];
      if (!trade) continue;
      const other = positions.filter((q) => q !== p).map((q) => q.box), avoid = [...rects, ...other], safe = haloSafe(p.face, group.button.dataset.whale === "true" ? 18 : 8, avoid, { width: v.plotWidth, top: 0, bottom: layer.plot.edgeBottom || v.bottom });
      ctx.strokeStyle = color(trade.side === "buy" ? "up" : "down");
      ctx.setLineDash([]);
      if (safe && group.button.dataset.whale === "true") {
        ctx.globalAlpha = 0.12;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size / 2 + 3, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (group.trades.length === 1 && group.displayTrades.length === 1 && !group.overflow) {
        const a = { x: p.x, y: trade.side === "buy" ? p.face.top : p.face.bottom }, b = { x: group.points[0].x, y: layer.plot.y(trade.price) };
        if (safeTrail(a, b, avoid)) {
          ctx.globalAlpha = 0.18;
          ctx.lineWidth = 1;
          ctx.setLineDash([2, 4]);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
      const job = jobs.get(p.key);
      if (job) {
        const t = (now - job.start) / (job.whale ? 1200 : 800);
        if (t >= 1 || !allowed() || !safe) jobs.delete(p.key);
        else {
          ctx.globalAlpha = (job.whale ? 0.95 : 0.6) * (1 - ease(t));
          ctx.setLineDash([]);
          ctx.lineWidth = job.whale ? 3 : 1.5;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size / 2 + 1 + (job.whale ? 16 : 6) * ease(t), 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }
    let priceFx = "";
    const tag = v.tags.find((t) => t.kind === "price");
    if (tag && v.end === v.count) {
      const y = (tag.top + tag.bottom) / 2, blocks = rects.filter((r) => !["price", "last-price-band"].includes(r.kind) && r.top <= y + 3 && r.bottom >= y - 3).sort((a, b) => a.left - b.left);
      ctx.strokeStyle = lastPrice ? color(lastPrice.direction) : v.priceInk || color("accent");
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.16;
      ctx.setLineDash([3, 5]);
      let left = 0;
      for (const b of [...blocks, { left: v.plotWidth, right: v.plotWidth }]) {
        if (b.left > left) {
          ctx.beginPath();
          ctx.moveTo(left, y);
          ctx.lineTo(Math.min(b.left, v.plotWidth), y);
          ctx.stroke();
        }
        left = Math.max(left, b.right);
      }
      ctx.setLineDash([]);
      const f = flashing;
      if (f && haloSafe(tag, 0, rects.filter((r) => !["price", "last-price-band"].includes(r.kind)), { width: w, top: 0, bottom: h })) {
        priceFx = f.direction;
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(tag.left, tag.top, tag.right - tag.left, tag.bottom - tag.top, 3);
        ctx.clip();
        ctx.globalAlpha = 1;
        ctx.fillStyle = v.priceInk;
        ctx.fillRect(tag.left, tag.top, tag.right - tag.left, tag.bottom - tag.top);
        ctx.globalAlpha = 1 - 0.15 * f.alpha;
        ctx.font = canvas.getContext("2d").font;
        ctx.textAlign = "right";
        ctx.fillStyle = color("price-label-ink");
        ctx.fillText(v.priceText, w - 6, tag.top + 13 + 2 * f.alpha, tag.right - tag.left - 6);
        if (v.priceCountdown) ctx.fillText(v.priceCountdown, w - 6, tag.top + 26, tag.right - tag.left - 6);
        ctx.restore();
      }
    }
    if (overlay.dataset.priceFx !== priceFx) overlay.dataset.priceFx = priceFx;
    ctx.globalAlpha = 1;
    ctx.setLineDash([]);
    wasAnimating = allowed() && (jobs.size > 0 || !!flashing);
    if (overlay.dataset.active !== String(wasAnimating)) overlay.dataset.active = String(wasAnimating);
    const highlight2 = [...jobs.values()].some((j) => j.whale && now - j.start < 1200) && !v.markersFaded && v.markersVisible;
    if (highlight2 || highlightOn) {
      highlightOn = highlight2;
      onChange(false);
    }
    schedule();
  }
  __name(paint, "paint");
  function frame(v, nextLayer, price, colors) {
    view = v;
    layer = nextLayer;
    frameColors = colors;
    if (!v) return;
    if (v.span > 500) {
      if (!overlay.hidden) {
        overlay.hidden = true;
        jobs.clear();
        stop();
        flash.reset();
        observedPrice = void 0;
        lastPaint = void 0;
      }
      return;
    }
    if (lastSpan !== void 0 && (lastSpan !== v.span || lastInterval !== v.intervalMs)) animate(canvas, [{ opacity: 0.88 }, { opacity: 1 }], 200, "zoom");
    lastSpan = v.span;
    lastInterval = v.intervalMs;
    if (price !== observedPrice) {
      observedPrice = price;
      const now = win.performance.now();
      flash.observe(price, now);
      const f = flash.at(now);
      if (f && f.start !== lastPrice?.start) {
        lastPrice = f;
        origin = f.start;
        if (settings.effects && allowed() && v.end === v.count) {
          const ink = color(f.direction);
          for (const node of [root.getElementById("quote"), parent.parentElement?.querySelector("[data-lumen-price],.quote > output")]) animate(node, [{ opacity: 0.45, transform: "translateY(3px)", backgroundColor: `color-mix(in srgb, ${ink} 20%, transparent)` }, { opacity: 1, transform: "translateY(0)", backgroundColor: "transparent" }], 500, ink);
        }
      }
    }
    if (tracker.hasPending) {
      const incoming = tracker.take();
      if (settings.effects && allowed() && nextLayer && !v.markersFaded) for (const p of visible()) {
        const g = layer.groups.get(p.key);
        if (g?.displayTrades.some((t) => incoming.has(tracker.key(t)))) pulse(p);
      }
    }
    if (dormantClean && !idleDecoration && !jobs.size && !layer?.placements.length && !(lastPrice && v.end === v.count && flash.at(clock()))) return;
    if (raf) {
      win.cancelAnimationFrame(raf);
      raf = 0;
    }
    paint();
  }
  __name(frame, "frame");
  configure(settings);
  function highlight(ctx2, v) {
    if (!view || view.span > 500 || !jobs.size || !settings.effects || !allowed() || view.markersFaded || !view.markersVisible || view.start !== v.start || view.end !== v.end || view.plotWidth !== v.width || view.top !== v.top || view.bottom !== v.bottom) {
      if (overlay.dataset.candleHighlight !== "false") overlay.dataset.candleHighlight = "false";
      return;
    }
    let highlighted = false;
    const now = clock();
    ctx2.save();
    ctx2.beginPath();
    ctx2.rect(0, v.top, v.width, v.bottom - v.top);
    ctx2.clip();
    for (const [key, job] of jobs) {
      const age = now - job.start, g = layer?.groups.get(key), bar = g?.points[0].bucket.bar;
      if (!g || bar === void 0 || !job.whale || age < 0 || age >= 1200 || bar < v.start || bar >= v.end) continue;
      const mid = v.x(bar), half = Math.max(3, Math.min(12, v.step * 0.45)), box = { left: Math.max(0, mid - half), right: Math.min(v.width, mid + half), top: v.top, bottom: v.bottom };
      ctx2.fillStyle = color(job.side === "buy" ? "up" : "down");
      ctx2.globalAlpha = 0.12 * (1 - age / 1200);
      for (const p of columnPieces(box, view.protectedRects)) ctx2.fillRect(p.left, p.top, p.right - p.left, p.bottom - p.top);
      highlighted = true;
    }
    ctx2.restore();
    if (overlay.dataset.candleHighlight !== String(highlighted)) overlay.dataset.candleHighlight = String(highlighted);
  }
  __name(highlight, "highlight");
  return { highlight, input: /* @__PURE__ */ __name((...args) => kinetic?.input(...args), "input"), wheel: /* @__PURE__ */ __name((...args) => kinetic?.wheel(...args), "wheel"), frame, ingest: /* @__PURE__ */ __name((rows) => tracker.ingest(rows), "ingest"), marker: /* @__PURE__ */ __name((trades, mobile, threshold, overflow) => markerStyle(trades, mobile, threshold, settings.effects, overflow), "marker"), configure, freeze(ms) {
    if (ms !== null && (!Number.isFinite(ms) || ms < 0)) throw TypeError("freeze requires nonnegative milliseconds or null");
    frozen = ms;
    win.cancelAnimationFrame(raf);
    raf = 0;
    for (const a of running) if (ms === null) a.play();
    else {
      a.pause();
      a.currentTime = ms;
    }
    paint();
  }, replay() {
    if (!view || !settings.effects || !allowed()) return;
    for (const p of visible()) pulse(p);
    paint();
  }, reset() {
    lastPaint = void 0;
    kinetic?.stop();
    flash.reset();
    jobs.clear();
    tracker.reset();
    lastPrice = observedPrice = void 0;
  }, destroy() {
    disposed = true;
    kinetic?.stop();
    stop();
    view = layer = void 0;
    tracker.reset();
    jobs.clear();
    media.removeEventListener("change", reduced);
    parent.removeEventListener("click", click);
    toggle.remove();
    css.remove();
    overlay.remove();
    if (textureCanvas) {
      textureCanvas.width = textureCanvas.height = 0;
      textureCanvas = void 0;
    }
    delete host.dataset.lumenAnimations;
  } };
}
__name(mountEffects, "mountEffects");
export {
  mountEffects
};
