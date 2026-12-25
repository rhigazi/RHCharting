/* Readable contributor build; production uses direct.mjs. */
import {
  crossesAlert
} from "./direct-dev-chunk-C3I6ZXJP.mjs";
import {
  createIndicatorRunner,
  isBuiltinIndicator,
  listIndicators,
  loadBuiltinIndicators
} from "./direct-dev-chunk-3WPHGCQA.mjs";
import "./direct-dev-chunk-MQWSE4YL.mjs";
import {
  __name
} from "./direct-dev-chunk-XDJNM3OZ.mjs";

// src/alert-options.mjs
var finite = /* @__PURE__ */ __name((v, a, b) => Number.isFinite(v) && v >= a && v <= b, "finite");
var TAB_NOTE = "提醒仅在此标签页打开时触发 / Alerts only fire while this tab is open";
var WEBHOOK_NOTE = "请求从此浏览器发送；URL 和模板保存在本地，端点将收到提醒数据。不要在 URL 中放置无法承受泄露的秘密。仅在此标签页打开时有效。";
function alertOptions(input = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw TypeError("Invalid alert options");
  const out = { kind: input.kind || "price", mode: input.mode || (input.kind && input.kind !== "price" ? "close" : "intrabar"), repeat: input.repeat === true, cooldown: input.cooldown ?? 6e4, tolerance: input.tolerance ?? 0, toleranceUnit: input.toleranceUnit || "ticks", alarm: input.alarm === true, volume: input.volume ?? 0.5, maxRing: input.maxRing ?? 12e4 };
  if (!["price", "indicator", "drawing"].includes(out.kind) || !["intrabar", "close"].includes(out.mode) || !["ticks", "percent"].includes(out.toleranceUnit)) throw TypeError("Invalid alert kind/mode/tolerance");
  for (const [k, a, b] of [["cooldown", 1e3, 864e5], ["tolerance", 0, 1e4], ["volume", 0, 1], ["maxRing", 1e3, 6e5]]) if (!finite(out[k], a, b)) throw TypeError("Invalid alert " + k);
  if (out.kind === "indicator") {
    const ref = /* @__PURE__ */ __name((r) => {
      if (!r || typeof r.id !== "string" || !/^[a-z][\w.-]{0,99}$/i.test(r.id)) throw TypeError("Invalid indicator reference");
      const params = {};
      for (const [k, v] of Object.entries(r.params || {})) {
        if (["__proto__", "prototype", "constructor"].includes(k) || !["number", "string", "boolean"].includes(typeof v) || typeof v === "number" && !Number.isFinite(v)) throw TypeError("Invalid indicator params");
        params[k] = v;
      }
      return { id: r.id, params, output: typeof r.output === "string" ? r.output.slice(0, 100) : "" };
    }, "ref");
    out.left = input.left === "price" ? "price" : ref(input.left);
    out.right = typeof input.right === "number" && Number.isFinite(input.right) ? input.right : ref(input.right);
  }
  if (out.kind === "drawing") {
    if (!Number.isSafeInteger(input.drawing) || input.drawing < 0) throw TypeError("Invalid drawing index");
    out.drawing = input.drawing;
  }
  if (input.webhook?.enabled) {
    const w = input.webhook;
    let u;
    try {
      u = new URL(w.url);
    } catch {
      throw TypeError("Invalid webhook URL (endpoint redacted)");
    }
    if (u.username || u.password || u.hash || !(u.protocol === "https:" || u.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname))) throw TypeError("Webhook requires HTTPS or loopback HTTP");
    if (typeof w.template !== "string" || w.template.length > 16384) throw TypeError("Invalid webhook template");
    out.webhook = { enabled: true, url: u.href, template: w.template, contentType: w.contentType === "application/json" ? "application/json" : "text/plain", timeout: finite(w.timeout, 100, 3e4) ? w.timeout : 5e3, perMinute: finite(w.perMinute, 1, 60) ? Math.floor(w.perMinute) : 5 };
  }
  return out;
}
__name(alertOptions, "alertOptions");
function exportAlerts(rows, { includeSecrets = false } = {}) {
  return JSON.stringify({ version: 2, alerts: rows.map((r) => {
    const options = alertOptions(r.options);
    if (!includeSecrets) delete options.webhook;
    return { price: r.price, condition: r.condition, options };
  }) }, null, 2);
}
__name(exportAlerts, "exportAlerts");
function importAlerts(json) {
  if (typeof json !== "string" || json.length > 1048576) throw TypeError("Alert import exceeds 1 MB");
  let data;
  try {
    data = JSON.parse(json);
  } catch {
    throw TypeError("Invalid alert JSON");
  }
  if (data?.version !== 2 || !Array.isArray(data.alerts)) throw TypeError("Expected alert schema version 2");
  return data.alerts.map((r) => {
    if (!r || !finite(r.price, Number.MIN_VALUE, Number.MAX_VALUE) || !["up", "down", "touch"].includes(r.condition)) throw TypeError("Invalid alert level/condition");
    return { price: r.price, condition: r.condition, options: alertOptions(r.options) };
  });
}
__name(importAlerts, "importAlerts");
function importScriptAlertSettings(json) {
  importAlerts(json);
  const rows = JSON.parse(json).scripts ?? [];
  if (!Array.isArray(rows)) throw TypeError("Invalid script alert list");
  return rows.map((r) => {
    if (!r || typeof r.key !== "string" || !r.key || r.key.length > 128 || !Number.isSafeInteger(r.condition) || r.condition < 0 || r.condition >= 16 || typeof r.enabled !== "boolean" || !["once", "once_per_bar", "once_per_bar_close"].includes(r.mode)) throw TypeError("Invalid script alert reference");
    return { key: r.key, condition: r.condition, enabled: r.enabled, mode: r.mode, options: alertOptions(r.options) };
  });
}
__name(importScriptAlertSettings, "importScriptAlertSettings");

// src/alert-evaluator.mjs
function drawingValue(row, time) {
  if (!row || !Array.isArray(row[1]) || !Array.isArray(row[2])) return NaN;
  const [a, b] = [row[1], row[2]];
  if (["水平线", "水平射线"].includes(row[0])) return row[0] === "水平射线" && time < a[0] ? NaN : a[1];
  if (!["趋势线", "射线", "延长线"].includes(row[0]) || a[0] === b[0] || row[0] === "射线" && time < a[0]) return NaN;
  return a[1] + (time - a[0]) * (b[1] - a[1]) / (b[0] - a[0]);
}
__name(drawingValue, "drawingValue");
function alertDifference(options, { price, time, index, drawings, series }) {
  if (options.kind === "price") return price;
  if (options.kind === "drawing") return price - drawingValue(drawings[options.drawing], time);
  const at = /* @__PURE__ */ __name((ref) => ref === "price" ? price : typeof ref === "number" ? ref : series(ref, index), "at");
  return at(options.left) - at(options.right);
}
__name(alertDifference, "alertDifference");
function touchesOrCrosses(previous, current, condition, tolerance = 0) {
  if (!Number.isFinite(previous) || !Number.isFinite(current)) return false;
  return condition === "touch" ? Math.abs(current) <= tolerance || previous < -tolerance && current > tolerance || previous > tolerance && current < -tolerance : crossesAlert(previous, current, 0, condition);
}
__name(touchesOrCrosses, "touchesOrCrosses");
function createConditionState() {
  let previous = null, lastTime = -Infinity, lastBar = null, firedAt = -Infinity;
  return { reset() {
    previous = null;
    lastTime = -Infinity;
    lastBar = null;
  }, baseline(value) {
    previous = value;
  }, observe({ source, time, bar, value, closed = false }, options, condition, now, tolerance) {
    if (source !== "live" || !Number.isSafeInteger(time) || time < lastTime || options.mode === "close" && !closed) return false;
    lastTime = time;
    if (options.mode === "close" && bar === lastBar) return false;
    const from = previous;
    previous = value;
    const match = touchesOrCrosses(from, value, condition, tolerance);
    if (!Number.isFinite(value)) previous = null;
    if (!match || bar === lastBar || now - firedAt < options.cooldown) return false;
    lastBar = bar;
    firedAt = now;
    return true;
  } };
}
__name(createConditionState, "createConditionState");

// src/alert-alarm.mjs
function createAlarm({ win = globalThis, now = Date.now, setTimer = setTimeout, clearTimer = clearTimeout, changed = /* @__PURE__ */ __name(() => {
}, "changed"), rearm = /* @__PURE__ */ __name(() => {
}, "rearm") } = {}) {
  let context, gain, oscillator, timer, baseTitle = win.document?.title || "Lumen", blocked = true;
  const ringing = /* @__PURE__ */ new Map(), snoozed = /* @__PURE__ */ new Map();
  let flash = false;
  const motion = win.matchMedia?.("(prefers-reduced-motion: reduce)");
  const emit = /* @__PURE__ */ __name(() => changed({ blocked, ringing: [...ringing.values()].map((r) => ({ ...r })) }), "emit");
  function silence() {
    try {
      oscillator?.stop();
      oscillator?.disconnect();
      gain?.disconnect();
    } catch {
    }
    oscillator = gain = null;
    win.navigator?.vibrate?.(0);
  }
  __name(silence, "silence");
  function pulse() {
    clearTimer(timer);
    silence();
    const at = now();
    for (const [id, r2] of ringing) if (at >= r2.until) ringing.delete(id);
    if (!ringing.size) {
      if (win.document) win.document.title = baseTitle;
      emit();
      return;
    }
    const r = [...ringing.values()].at(-1);
    if (context?.state === "running") try {
      gain = context.createGain();
      gain.gain.value = r.volume * 0.3;
      oscillator = context.createOscillator();
      oscillator.type = "sine";
      oscillator.frequency.value = 880;
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.35);
    } catch {
      blocked = true;
    }
    else blocked = true;
    try {
      win.navigator?.vibrate?.([200, 100, 200]);
    } catch {
    }
    flash = motion?.matches || !flash;
    if (win.document) win.document.title = flash ? "🔔 Lumen — " + r.text : baseTitle;
    emit();
    timer = setTimer(pulse, Math.min(1e3, Math.max(1, Math.min(...[...ringing.values()].map((x) => x.until)) - at)));
  }
  __name(pulse, "pulse");
  return { async unlock() {
    try {
      const Audio = win.AudioContext || win.webkitAudioContext;
      if (!context) context = new Audio();
      await context.resume();
      blocked = context.state !== "running";
    } catch {
      blocked = true;
    }
    emit();
    if (ringing.size) pulse();
    return !blocked;
  }, ring(id, text, options) {
    ringing.set(id, { id, text, until: now() + options.maxRing, volume: options.volume });
    pulse();
  }, dismiss(id) {
    ringing.delete(id);
    clearTimer(snoozed.get(id));
    snoozed.delete(id);
    pulse();
  }, snooze(id, minutes) {
    if (![5, 15, 60].includes(minutes)) throw TypeError("Invalid snooze");
    ringing.delete(id);
    clearTimer(snoozed.get(id));
    snoozed.set(id, setTimer(() => {
      snoozed.delete(id);
      rearm(id);
    }, minutes * 6e4));
    pulse();
  }, get state() {
    return { blocked, ringing: [...ringing.values()] };
  }, destroy() {
    clearTimer(timer);
    for (const t of snoozed.values()) clearTimer(t);
    snoozed.clear();
    ringing.clear();
    silence();
    if (win.document) win.document.title = baseTitle;
    context?.close?.();
  } };
}
__name(createAlarm, "createAlarm");

// src/alert-webhook.mjs
var keys = /* @__PURE__ */ new Set(["symbol", "price", "time", "alert", "condition", "interval", "value"]);
function webhookPayload(template, values) {
  const source = template.replace(/"\{\{(\w+)\}\}"/g, "{{$1}}").replace(/\{\{(\w+)\}\}/g, (_, key) => {
    if (!keys.has(key)) throw TypeError("Unknown webhook placeholder");
    return JSON.stringify(values[key] ?? null);
  });
  let result;
  try {
    result = JSON.parse(source);
  } catch {
    throw TypeError("Webhook template must be valid JSON with value placeholders");
  }
  return JSON.stringify(result);
}
__name(webhookPayload, "webhookPayload");
var webhookError = /* @__PURE__ */ __name((code) => "Webhook " + (["timeout", "rate limit", "failed", "invalid template"].includes(code) ? code : "failed") + " (endpoint redacted)", "webhookError");
function createWebhook({ fetch: send = globalThis.fetch, now = Date.now, setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
  const attempts = /* @__PURE__ */ new Map(), pending = /* @__PURE__ */ new Set();
  return { async send(options, values) {
    const key = options.url, at = now(), recent = (attempts.get(key) || []).filter((t) => at - t < 6e4);
    if (recent.length >= options.perMinute) throw Error(webhookError("rate limit"));
    recent.push(at);
    attempts.set(key, recent);
    let body;
    try {
      body = webhookPayload(options.template, values);
    } catch {
      throw Error(webhookError("invalid template"));
    }
    const controller = new AbortController();
    pending.add(controller);
    let timer;
    try {
      const response = await Promise.race([send(options.url, { method: "POST", headers: { "Content-Type": options.contentType }, body, signal: controller.signal, credentials: "omit", redirect: "error", referrerPolicy: "no-referrer" }), new Promise((_, reject) => {
        timer = setTimer(() => {
          controller.abort();
          reject(Error(webhookError("timeout")));
        }, options.timeout);
      })]);
      if (!response.ok) throw Error();
      return "Webhook sent";
    } catch {
      throw Error(webhookError(controller.signal.aborted ? "timeout" : "failed"));
    } finally {
      clearTimer(timer);
      pending.delete(controller);
    }
  }, destroy() {
    for (const c of pending) c.abort();
    pending.clear();
  } };
}
__name(createWebhook, "createWebhook");

// src/alert-dialog.mjs
function onChartIndicatorCaption(def, params, output) {
  const values = def.inputs.filter((input) => Object.hasOwn(params ?? {}, input.key)).map((input) => String(params[input.key]));
  return "图上 " + def.shortName + (values.length ? " (" + values.join(", ") + ")" : "") + " · " + output.label;
}
__name(onChartIndicatorCaption, "onChartIndicatorCaption");
function mountAdvancedAlertUI({ root, body, api }) {
  const doc = body.ownerDocument, el = /* @__PURE__ */ __name((tag, text) => Object.assign(doc.createElement(tag), { textContent: text || "" }), "el"), dialog = el("dialog"), style = el("style");
  dialog.className = "advanced-alert-dialog";
  dialog.setAttribute("aria-label", "高级提醒");
  style.textContent = `.advanced-alert-dialog,.alarm-banner{box-sizing:border-box;border:1px solid var(--line);border-radius:8px;background:var(--panel);color:var(--ink);font:13px var(--sans);font-variant-numeric:tabular-nums;padding:12px;width:min(560px,96vw);max-height:85dvh;overflow:auto}.advanced-alert-dialog input[type=checkbox]{width:18px;height:18px;min-height:18px;flex:none;accent-color:var(--accent)}.advanced-alert-dialog summary{cursor:pointer;line-height:24px;font-weight:500}.alert-options-section,.advanced-alert-dialog details{border-top:1px solid var(--line);padding-top:4px}.advanced-alert-dialog::backdrop{background:#0006}.advanced-alert-dialog header{display:flex;justify-content:space-between;align-items:center}.advanced-alert-dialog label{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:8px 0}.advanced-alert-dialog input:not([type=checkbox]),.advanced-alert-dialog select,.advanced-alert-dialog textarea{min-width:0;max-width:100%;flex:1;color:var(--ink);background:var(--raised);border:1px solid var(--line);border-radius:4px;padding:6px}.advanced-alert-dialog button,.advanced-alert-dialog select,.advanced-alert-dialog input{min-height:32px}.advanced-alert-dialog textarea{width:100%;min-height:80px}.advanced-alert-dialog button,.alarm-banner button{background:var(--raised);color:var(--ink);border:1px solid var(--line);border-radius:4px;padding:6px 10px}.price-alerts>.advanced-alert-note,.advanced-alert-dialog>.advanced-alert-note{position:sticky;top:0;background:var(--panel);z-index:2}.advanced-alert-note{color:var(--axis);font-size:11px;line-height:1.5}.alarm-banner{position:fixed;inset:auto auto 8px 8px;margin:0;z-index:6000}.alarm-banner button{margin:4px;min-height:44px}.advanced-alert-status{white-space:pre-wrap;overflow-wrap:anywhere}.advanced-alert-dialog footer{display:flex;gap:8px;flex-wrap:wrap}.advanced-alert-dialog :focus-visible{outline:2px solid var(--accent)}@media(min-width:769px){.advanced-alert-dialog{width:min(740px,96vw)}.advanced-alert-fields{display:grid;grid-template-columns:1fr 1fr;column-gap:16px;align-items:start}.advanced-alert-fields>details,.advanced-alert-fields>label:has(textarea){grid-column:1/-1}.advanced-alert-dialog>header{position:sticky;top:-12px;background:var(--panel);z-index:3;min-height:40px}.advanced-alert-dialog>.advanced-alert-note{top:28px}.advanced-alert-fields>label{margin:4px 0;display:grid;grid-template-columns:1fr 1.2fr}.alert-options-section[open]{display:grid;grid-template-columns:1fr 1fr;column-gap:16px}.alert-options-section>summary{grid-column:1/-1}}@media(max-width:768px){.advanced-alert-dialog>.advanced-alert-note{top:88px!important}.advanced-alert-dialog{inset:auto 0 52px;width:100%;margin:0;max-height:55dvh}.advanced-alert-dialog button,.advanced-alert-dialog select,.advanced-alert-dialog input{min-height:44px}.advanced-alert-dialog label{display:grid;grid-template-columns:1fr}.advanced-alert-dialog summary{min-height:44px}}`;
  const header = el("header"), close = el("button", "关闭"), title = el("strong", "创建 / 编辑提醒");
  close.type = "button";
  close.setAttribute("aria-label", "关闭高级提醒");
  header.append(title, close);
  const note = el("p", TAB_NOTE + "。手机请保持屏幕唤醒；锁屏和后台可能暂停。");
  note.className = "advanced-alert-note";
  const form = el("form");
  form.className = "advanced-alert-fields";
  form.onsubmit = (e) => {
    e.preventDefault();
    save.click();
  };
  const field = /* @__PURE__ */ __name((label, input2) => {
    const l = el("label", label);
    l.append(input2);
    form.append(l);
    input2.setAttribute("aria-label", label);
    return input2;
  }, "field"), input = /* @__PURE__ */ __name((label, type = "text", value = "") => {
    const n = el("input");
    n.type = type;
    n.value = value;
    return field(label, n);
  }, "input"), select = /* @__PURE__ */ __name((label, items) => {
    const n = el("select");
    for (const [v, t] of items) {
      const o = el("option", t);
      o.value = v;
      n.append(o);
    }
    return field(label, n);
  }, "select"), check = /* @__PURE__ */ __name((label) => input(label, "checkbox"), "check");
  const kind = select("提醒类型", [["price", "价格"], ["indicator", "指标 / MA / EMA"], ["drawing", "绘图线"]]), price = input("价格 / 参考价格", "number"), condition = select("条件", [["touch", "触及"], ["up", "上穿"], ["down", "下穿"]]), mode = select("计算时机", [["close", "每根收盘"], ["intrabar", "实时 / intrabar"]]), left = select("左侧序列", [["price", "价格"]]), right = select("目标序列", [["level", "水平值"]]), level = input("指标水平值", "number", "70"), length = input("均线长度", "number", "20"), drawing = select("绘图线", []), tolerance = input("触及容差", "number", "1"), unit = select("容差单位", [["ticks", "ticks"], ["percent", "%"]]), repeat = check("重复提醒（冷却后重新启用）"), cooldown = input("冷却秒数", "number", "60");
  const alarm = check("响铃模式"), volume = input("音量", "range", ".5");
  volume.min = "0";
  volume.max = "1";
  volume.step = ".05";
  const cap = input("最大响铃秒数", "number", "120"), unlock = el("button", "点击启用声音");
  unlock.type = "button";
  unlock.onclick = async () => {
    unlock.textContent = await api.unlock() ? "声音已启用" : "声音被阻止，请点击重试";
  };
  form.append(unlock);
  const defaults = check("保存为全局默认（声音 / 重复选项）");
  const webhook = el("details"), summary = el("summary", "浏览器 Webhook（可选）");
  webhook.append(summary);
  const enabled = check("启用 Webhook"), url = input("Webhook URL", "url"), template = el("textarea");
  template.value = '{"symbol":{{symbol}},"price":{{price}},"alert":{{alert}},"time":{{time}}}';
  field("JSON 模板（占位符代表值）", template);
  const content = select("Content-Type", [["text/plain", "text/plain（默认）"], ["application/json", "application/json（可能预检）"]]), timeout = input("超时毫秒", "number", "5000"), rate = input("每分钟最多请求", "number", "5");
  for (const n of [enabled, url, template, content, timeout, rate]) webhook.append(n.parentElement);
  const webnote = el("p", WEBHOOK_NOTE);
  webnote.append(" ", el("span", TAB_NOTE));
  webnote.className = "advanced-alert-note";
  const test = el("button", "发送测试");
  test.type = "button";
  webhook.append(webnote, test);
  form.append(webhook);
  const footer = el("footer"), save = el("button", "保存提醒"), exportButton = el("button", "导出 JSON"), importButton = el("button", "导入 JSON"), secrets = check("导出包含 Webhook URL（敏感）"), replace = check("导入替换（默认合并）"), transfer = el("textarea");
  field("导入 / 导出 JSON", transfer);
  for (const b of [save, exportButton, importButton]) b.type = "button";
  footer.append(save, exportButton, importButton);
  const status = el("p");
  status.className = "advanced-alert-status";
  status.setAttribute("role", "status");
  const alarmOptions = el("details"), alarmTitle = el("summary", "响铃 / 重复 / 容差");
  alarmOptions.className = "alert-options-section";
  alarmOptions.append(alarmTitle);
  for (const n of [tolerance, unit, repeat, cooldown, alarm, volume, cap, defaults]) alarmOptions.append(n.parentElement);
  alarmOptions.append(unlock);
  form.insertBefore(alarmOptions, webhook);
  dialog.append(header, note, form, footer, status);
  body.append(style, dialog);
  let editing = null;
  const getWebhook = /* @__PURE__ */ __name(() => ({ enabled: enabled.checked, url: url.value, template: template.value, contentType: content.value, timeout: +timeout.value, perMinute: +rate.value }), "getWebhook"), ref = /* @__PURE__ */ __name((value) => {
    const [id, output] = value.split(":");
    if (id.startsWith("@")) {
      const row = api.context().indicators.find((r) => r.key === id.slice(1));
      if (!row) throw TypeError("Indicator no longer exists");
      return { id: row.id, output, params: row.params };
    }
    return { id, output, params: ["SMA", "EMA", "WMA", "HMA", "VWMA", "DEMA", "TEMA", "RMA"].includes(id) ? { period: +length.value } : {} };
  }, "ref");
  const options = /* @__PURE__ */ __name(() => alertOptions({ kind: kind.value, mode: mode.value, alarm: alarm.checked, volume: +volume.value, maxRing: +cap.value * 1e3, repeat: repeat.checked, cooldown: +cooldown.value * 1e3, tolerance: +tolerance.value, toleranceUnit: unit.value, left: left.value === "price" ? "price" : ref(left.value), right: right.value === "level" ? +level.value : ref(right.value), drawing: +drawing.value, webhook: getWebhook() }), "options");
  const showError = /* @__PURE__ */ __name((e) => {
    status.translate = false;
    status.textContent = e.message;
  }, "showError");
  save.onclick = () => {
    try {
      const o = options();
      if (defaults.checked) api.setDefaults({ alarm: o.alarm, volume: o.volume, maxRing: o.maxRing, repeat: o.repeat, cooldown: o.cooldown });
      api.requestPermission();
      if (o.alarm) api.unlock();
      if (editing) api.configure(editing, o);
      else api.create({ price: +price.value, condition: condition.value, options: o });
      status.translate = true;
      status.textContent = "已保存 · " + TAB_NOTE;
    } catch (e) {
      showError(e);
    }
  };
  exportButton.onclick = () => {
    transfer.value = api.export({ includeSecrets: secrets.checked });
    status.translate = true;
    status.textContent = secrets.checked ? "导出包含敏感 URL，请谨慎保存" : "导出已排除 Webhook URL";
  };
  importButton.onclick = () => {
    try {
      api.import(transfer.value, { mode: replace.checked ? "replace" : "merge" });
      status.translate = true;
      status.textContent = "导入成功；仅后续实时事件可以触发";
    } catch (e) {
      showError(e);
    }
  };
  test.onclick = async () => {
    try {
      status.translate = false;
      status.textContent = await api.test(getWebhook());
    } catch (e) {
      showError(e);
    }
  };
  const sync = /* @__PURE__ */ __name(() => {
    for (const n of [left, right, level, length]) n.parentElement.hidden = kind.value !== "indicator";
    drawing.parentElement.hidden = kind.value !== "drawing";
  }, "sync");
  kind.onchange = () => {
    mode.value = kind.value === "price" ? "intrabar" : "close";
    sync();
  };
  close.onclick = () => dialog.close();
  dialog.oncancel = (e) => {
    e.preventDefault();
    dialog.close();
  };
  dialog.onkeydown = (e) => {
    e.stopPropagation();
    if (e.key === "Tab") {
      const all = [...dialog.querySelectorAll("button,input,select,textarea,summary")].filter((n) => !n.disabled && n.getClientRects().length), focus = root.activeElement || doc.activeElement;
      if (e.shiftKey && focus === all[0]) {
        e.preventDefault();
        all.at(-1)?.focus();
      } else if (!e.shiftKey && focus === all.at(-1)) {
        e.preventDefault();
        all[0]?.focus();
      }
    }
  };
  const entry = el("button", "新增高级提醒 / 声音 / Webhook"), always = el("p", TAB_NOTE + "。手机请保持唤醒。");
  entry.type = "button";
  always.className = "advanced-alert-note";
  const menu = root.getElementById("price-alerts");
  menu.insertBefore(always, root.getElementById("alert-list"));
  menu.append(entry);
  entry.onclick = () => api.open();
  const banner = el("dialog");
  banner.className = "alarm-banner";
  banner.setAttribute("aria-label", "提醒正在响铃");
  body.append(banner);
  let ringingKey = "";
  return {
    async open(id) {
      editing = id || null;
      await api.ready();
      const c = api.context();
      for (const n of [left, right]) {
        const first = n.firstChild;
        n.replaceChildren(first);
        for (const def of listIndicators()) for (const o2 of def.outputs) {
          const item = el("option", def.name + " · " + o2.label);
          if (!isBuiltinIndicator(def.id)) item.translate = false;
          item.value = def.id + ":" + o2.key;
          n.append(item);
        }
      }
      for (const current of c.indicators || []) {
        const def = listIndicators().find((d) => d.id === current.id);
        if (def) for (const n of [left, right]) for (const output of def.outputs) {
          const item = el("option", onChartIndicatorCaption(def, current.params, output));
          if (!isBuiltinIndicator(def.id)) item.translate = false;
          item.value = "@" + current.key + ":" + output.key;
          n.append(item);
        }
      }
      drawing.replaceChildren();
      for (const [rowIndex, row2] of (c.drawings || []).entries()) if (["水平线", "水平射线", "趋势线", "射线", "延长线"].includes(row2[0])) {
        const o2 = el("option", row2[0] + " " + (rowIndex + 1));
        o2.value = String(rowIndex);
        drawing.append(o2);
      }
      const row = api.list().find((r) => r.id === id), o = id ? api.getOptions(id) : api.defaults();
      price.value = String(row?.price || api.current() || root.getElementById("plot")?.lumenView?.alertCurrentPrice || 1);
      condition.value = row?.condition || "touch";
      kind.value = o.kind || "price";
      mode.value = o.mode || "intrabar";
      alarm.checked = o.alarm;
      volume.value = o.volume;
      cap.value = o.maxRing / 1e3;
      repeat.checked = o.repeat;
      cooldown.value = o.cooldown / 1e3;
      tolerance.value = o.tolerance || 0;
      unit.value = o.toleranceUnit || "ticks";
      length.value = String((o.right && typeof o.right === "object" ? o.right.params?.period : null) || (o.left && typeof o.left === "object" ? o.left.params?.period : null) || 20);
      if (o.left) left.value = o.left === "price" ? "price" : o.left.id + ":" + o.left.output;
      if (o.right !== void 0) {
        right.value = typeof o.right === "number" ? "level" : o.right.id + ":" + o.right.output;
        level.value = typeof o.right === "number" ? o.right : 70;
      }
      if (o.drawing !== void 0) drawing.value = String(o.drawing);
      defaults.checked = false;
      secrets.checked = false;
      replace.checked = false;
      transfer.value = "";
      enabled.checked = !!o.webhook?.enabled;
      url.value = o.webhook?.url || "";
      status.textContent = "";
      sync();
      if (!dialog.open) dialog.showModal();
      close.focus();
    },
    decorate() {
      for (const item of root.getElementById("alert-list").querySelectorAll("[data-alert-id],.script-alert-row")) if (!item.querySelector("[data-advanced-alert]")) {
        const row = api.list().find((r) => r.id === item.dataset.alertId);
        if (row?.options && row.options.kind !== "price") {
          const o = row.options, ref2 = /* @__PURE__ */ __name((r) => r === "price" ? "价格" : typeof r === "number" ? String(r) : r.id + (r.params?.period ? " " + r.params.period : "") + (r.output ? " · " + r.output : ""), "ref"), heading = item.querySelector("strong");
          if (heading) heading.textContent = o.kind === "drawing" ? "绘图线 " + (o.drawing + 1) : ref2(o.left) + " → " + ref2(o.right);
        }
        const b = el("button", "设置 / 声音");
        b.type = "button";
        b.dataset.advancedAlert = "true";
        b.onclick = () => api.open(item.dataset.alertId || item.dataset.scriptKey + ":" + item.dataset.condition);
        item.append(b);
      }
    },
    status: /* @__PURE__ */ __name((text, literal = false) => {
      status.translate = !literal;
      status.textContent = text;
    }, "status"),
    ring(state) {
      const key = JSON.stringify(state);
      if (key === ringingKey) return;
      ringingKey = key;
      banner.replaceChildren();
      if (!state.ringing.length) {
        if (banner.open) banner.close();
        return;
      }
      banner.append(el("strong", "提醒正在响铃"));
      if (state.blocked) {
        const b = el("button", "点击启用声音");
        b.onclick = () => api.unlock();
        banner.append(b);
      }
      for (const row of state.ringing) {
        banner.append(el("p", row.text));
        for (const minutes of [5, 15, 60]) {
          const b = el("button", "稍后 " + minutes + " 分钟");
          b.onclick = () => api.alarm("snooze", row.id, minutes);
          banner.append(b);
        }
        const d = el("button", "停止 / Dismiss");
        d.onclick = () => api.alarm("dismiss", row.id);
        banner.append(d);
      }
      if (!banner.open) banner.showModal();
    },
    destroy() {
      dialog.remove();
      banner.remove();
      entry.remove();
      always.remove();
      style.remove();
    }
  };
}
__name(mountAdvancedAlertUI, "mountAdvancedAlertUI");

// src/alert-advanced.mjs
function mountAdvancedAlerts({ root, body, scope, storage, book, context, render, redraw, toast, notify, permission, rearmExternal, scriptRows = /* @__PURE__ */ __name(() => [], "scriptRows"), scriptImport }) {
  const win = body.ownerDocument.defaultView;
  storage ??= win.localStorage;
  const states = /* @__PURE__ */ new Map(), timers = /* @__PURE__ */ new Map(), disposers = [], snoozes = /* @__PURE__ */ new Map(), drawingVersions = /* @__PURE__ */ new Map();
  let defaults = {}, scriptOptions = {}, ui, disposed = false, lastClose = null;
  try {
    defaults = alertOptions(JSON.parse(storage?.getItem("lumen.alert-defaults.v2") || "{}"));
  } catch {
    defaults = alertOptions();
  }
  try {
    scriptOptions = JSON.parse(storage?.getItem("lumen.alert-script-options.v2:" + scope) || "{}");
  } catch {
  }
  const hooks = createWebhook({ fetch: /* @__PURE__ */ __name((...args) => win.fetch(...args), "fetch") }), saveScript = /* @__PURE__ */ __name(() => {
    try {
      storage?.setItem("lumen.alert-script-options.v2:" + scope, JSON.stringify(scriptOptions));
    } catch {
    }
  }, "saveScript");
  const onUnlock = /* @__PURE__ */ __name(() => {
    alarm.unlock();
    body.removeEventListener("pointerdown", onUnlock);
    body.removeEventListener("keydown", onUnlock);
  }, "onUnlock");
  body.addEventListener("pointerdown", onUnlock);
  body.addEventListener("keydown", onUnlock);
  disposers.push(() => {
    body.removeEventListener("pointerdown", onUnlock);
    body.removeEventListener("keydown", onUnlock);
  });
  const alarm = createAlarm({ win, rearm(id) {
    if (!book.rearm(id)) rearmExternal?.(id);
    render();
    redraw();
  }, changed: /* @__PURE__ */ __name((state) => ui?.ring(state), "changed") });
  function config(id) {
    const row = book.list().find((r) => r.id === id);
    try {
      return alertOptions(row?.options || Object.hasOwn(scriptOptions, id) && scriptOptions[id] || defaults);
    } catch {
      return alertOptions();
    }
  }
  __name(config, "config");
  function fire(id, text, values = {}) {
    if (disposed) return;
    const options = config(id);
    if (options.alarm) alarm.ring(id, text, options);
    if (options.webhook?.enabled) hooks.send(options.webhook, { symbol: context?.()?.symbol || scope, price: book.current, time: Date.now(), alert: text, condition: book.list().find((r) => r.id === id)?.condition || "script", interval: context?.()?.input?.intervalMs || null, value: book.current, ...values }).then((message) => ui?.status(message), (error) => ui?.status(error.message, true));
    const row = book.list().find((r) => r.id === id);
    if (row && options.repeat) {
      clearTimeout(timers.get(id));
      timers.set(id, setTimeout(() => {
        timers.delete(id);
        book.rearm(id);
        states.delete(id);
        const r = book.list().find((r2) => r2.id === id);
        if (r) seed(r);
        render();
        redraw();
      }, options.cooldown));
    }
  }
  __name(fire, "fire");
  function observe(event, closed = false) {
    if (event?.source !== "live") return [];
    const c = context?.(), input = c?.input;
    if (!input?.length) return [];
    const index = closed ? input.length - 2 : input.length - 1;
    if (index < 0) return [];
    const time = input.time(index), price = closed ? input.bars[index * 5 + 3] : event.price, cache = /* @__PURE__ */ new Map(), fired = [];
    const series = /* @__PURE__ */ __name((ref, i) => {
      const key = JSON.stringify(ref);
      if (!cache.has(key)) {
        const runner = createIndicatorRunner(ref.id, ref.params);
        runner.setData(input);
        const out = runner.get();
        cache.set(key, out[ref.output] || out[runner.definition.outputs[0].key]);
      }
      return cache.get(key)?.[i];
    }, "series");
    for (const row of book.list()) {
      if (row.status !== "armed" || !row.options || event.time < row.armedAt) continue;
      try {
        const options = alertOptions(row.options);
        if (options.mode === "close" !== closed) continue;
        let state = states.get(row.id);
        if (!state) {
          state = createConditionState();
          states.set(row.id, state);
        }
        const signature = options.kind === "drawing" ? JSON.stringify(c.drawings[options.drawing]) : null;
        if (signature !== null && drawingVersions.get(row.id) !== signature) {
          drawingVersions.set(row.id, signature);
          seed(row);
          state = states.get(row.id) || state;
        }
        const value = options.kind === "price" ? price - row.price : alertDifference(options, { price, time, index, drawings: c.drawings, series }), tol = options.toleranceUnit === "percent" ? Math.abs(price) * options.tolerance / 100 : options.tolerance * (c.tick || 0.01);
        if (state.observe({ source: "live", time: event.time, bar: time, value, closed }, options, row.condition, Date.now(), tol)) {
          const result = book.trigger(row.id, price, Date.now());
          if (result) {
            fired.push(result);
            const text = (c.symbol || scope) + " · " + row.condition + " · " + price;
            fire(row.id, text, { price, time: event.time, value });
            notify(text, row.id);
          }
        }
      } catch {
        ui?.status("条件计算失败：检查指标参数或绘图是否仍存在");
      }
    }
    if (fired.length) {
      render();
      redraw();
    }
    return fired;
  }
  __name(observe, "observe");
  function seed(row) {
    const c = context?.(), input = c?.input;
    if (!input?.length) return;
    const options = alertOptions(row.options), index = options.mode === "close" ? input.length - 2 : input.length - 1;
    if (index < 0) return;
    try {
      const price = input.bars[index * 5 + 3], series = /* @__PURE__ */ __name((ref, i) => {
        const r = createIndicatorRunner(ref.id, ref.params);
        r.setData(input);
        const out = r.get();
        return (out[ref.output] || out[r.definition.outputs[0].key])[i];
      }, "series"), value = options.kind === "price" ? price - row.price : alertDifference(options, { price, time: input.time(index), index, drawings: c.drawings, series }), state = createConditionState();
      state.baseline(value);
      states.set(row.id, state);
    } catch {
    }
  }
  __name(seed, "seed");
  function reset() {
    states.clear();
    lastClose = context?.()?.input?.length ? context().input.time(context().input.length - 1) : null;
    for (const row of book.list()) if (row.options) seed(row);
  }
  __name(reset, "reset");
  const target = root.host || body;
  let barFrame = 0, pendingBar;
  const onBar = /* @__PURE__ */ __name((e) => {
    if (!book.list().some((r) => r.options && r.status === "armed")) return;
    if (e.detail?.historical !== false) {
      pendingBar = null;
      if (barFrame) win.cancelAnimationFrame(barFrame);
      barFrame = 0;
      reset();
      return;
    }
    pendingBar = e.detail.bar;
    if (!barFrame) barFrame = win.requestAnimationFrame(() => {
      barFrame = 0;
      if (disposed || !pendingBar) return;
      const input = context?.()?.input;
      if (!input?.length) return;
      const time = input.time(input.length - 1), at = Date.now();
      if (lastClose !== null && time > lastClose) observe({ source: "live", time: at, price: book.current }, true);
      lastClose = time;
      observe({ source: "live", time: at, price: pendingBar.close });
      pendingBar = null;
    });
  }, "onBar");
  target.addEventListener("bar", onBar);
  disposers.push(() => {
    target.removeEventListener("bar", onBar);
    if (barFrame) win.cancelAnimationFrame(barFrame);
  });
  const saveSnoozes = /* @__PURE__ */ __name(() => {
    try {
      storage?.setItem("lumen.alert-snoozes.v2:" + scope, JSON.stringify([...snoozes]));
    } catch {
    }
  }, "saveSnoozes");
  const resume = /* @__PURE__ */ __name((id, until, delay = Math.max(0, until - Date.now())) => {
    clearTimeout(timers.get("snooze:" + id));
    snoozes.set(id, until);
    timers.set("snooze:" + id, setTimeout(() => {
      snoozes.delete(id);
      saveSnoozes();
      if (!book.rearm(id)) rearmExternal?.(id);
      const r = book.list().find((r2) => r2.id === id);
      if (r) seed(r);
      render();
      redraw();
    }, delay));
  }, "resume");
  const currentQuote = /* @__PURE__ */ __name(() => {
    const input = context?.()?.input;
    return input?.length ? input.bars[(input.length - 1) * 5 + 3] : book.current;
  }, "currentQuote");
  const api = {
    current: currentQuote,
    list: /* @__PURE__ */ __name(() => book.list(), "list"),
    context: /* @__PURE__ */ __name(() => context?.() || {}, "context"),
    defaults: /* @__PURE__ */ __name(() => ({ ...defaults }), "defaults"),
    getOptions: config,
    async ready() {
      await loadBuiltinIndicators();
    },
    create({ price = currentQuote(), condition = "touch", options = {} } = {}) {
      const settings = alertOptions({ ...defaults, ...options, mode: options.mode ?? (options.kind && options.kind !== "price" ? "close" : defaults.mode) });
      for (const ref of [settings.left, settings.right]) if (ref && typeof ref === "object") createIndicatorRunner(ref.id, ref.params);
      const row = book.add(price, condition);
      if (!row) throw TypeError("Wait for current price");
      book.configure(row.id, settings);
      reset();
      render();
      redraw();
      return book.list().find((r) => r.id === row.id);
    },
    configure(id, options) {
      const checked = alertOptions({ ...config(id), ...options });
      for (const ref of [checked.left, checked.right]) if (ref && typeof ref === "object") createIndicatorRunner(ref.id, ref.params);
      if (!book.configure(id, checked)) {
        if (!scriptRows().some((r) => r.key + ":" + r.condition === id)) throw TypeError("Unknown alert");
        Object.defineProperty(scriptOptions, id, { value: checked, enumerable: true, writable: true, configurable: true });
        saveScript();
      }
      states.delete(id);
      const row = book.list().find((r) => r.id === id);
      if (row) seed(row);
      render();
      return checked;
    },
    setDefaults(options) {
      defaults = alertOptions({ ...defaults, ...options });
      try {
        storage?.setItem("lumen.alert-defaults.v2", JSON.stringify(defaults));
      } catch {
      }
      return defaults;
    },
    export(options) {
      const data = JSON.parse(exportAlerts(book.list(), options));
      data.scripts = scriptRows().map(({ key, condition, enabled, mode }) => {
        const settings = config(key + ":" + condition);
        if (!options?.includeSecrets) delete settings.webhook;
        return { key, condition, enabled, mode, options: settings };
      });
      return JSON.stringify(data, null, 2);
    },
    import(json, { mode = "merge" } = {}) {
      if (!["merge", "replace"].includes(mode)) throw TypeError("Expected merge or replace");
      const incoming = importAlerts(json), scriptSettings = importScriptAlertSettings(json);
      for (const row of scriptSettings) if (!scriptImport?.(row, true)) throw TypeError("Import the referenced script first");
      for (const row of incoming) for (const ref of [row.options.left, row.options.right]) if (ref && typeof ref === "object") createIndicatorRunner(ref.id, ref.params);
      if (book.current === null) throw TypeError("Wait for current price");
      if (mode === "replace") {
        for (const r of book.list()) {
          api.cancel(r.id);
          book.remove(r.id);
        }
        for (const row of scriptRows()) {
          api.cancel(row.key + ":" + row.condition);
          scriptImport?.({ ...row, enabled: false });
        }
      }
      for (const r of incoming) {
        const row = book.add(r.price, r.condition);
        book.configure(row.id, r.options);
      }
      for (const row of scriptSettings) {
        scriptImport(row);
        Object.defineProperty(scriptOptions, row.key + ":" + row.condition, { value: row.options, enumerable: true, writable: true, configurable: true });
      }
      saveScript();
      reset();
      render();
      redraw();
      return book.list();
    },
    requestPermission: permission,
    unlock: /* @__PURE__ */ __name(() => alarm.unlock(), "unlock"),
    alarm(action, id, minutes) {
      if (action === "unlock") return alarm.unlock();
      if (typeof id !== "string" || !id) throw TypeError("Invalid alarm id");
      if (action === "dismiss") {
        alarm.dismiss(id);
        clearTimeout(timers.get("snooze:" + id));
        snoozes.delete(id);
        saveSnoozes();
      } else if (action === "snooze") {
        clearTimeout(timers.get(id));
        timers.delete(id);
        if (![5, 15, 60].includes(minutes)) throw TypeError("Invalid snooze");
        alarm.dismiss(id);
        const delay = minutes * 6e4;
        resume(id, Date.now() + delay, delay);
        saveSnoozes();
      } else throw TypeError("Invalid alarm action");
      return alarm.state;
    },
    test: /* @__PURE__ */ __name((options) => {
      const checked = alertOptions({ webhook: options });
      if (!checked.webhook) throw TypeError("Enable webhook first");
      return hooks.send(checked.webhook, { symbol: "TEST", price: 0, time: Date.now(), alert: "User requested test", condition: "test", interval: "1m", value: 0 });
    }, "test"),
    rebase(id) {
      states.delete(id);
      const row = book.list().find((r) => r.id === id);
      if (row?.options) seed(row);
    },
    open(id) {
      return ui.open(id);
    },
    fire,
    observe,
    reset,
    ringing: /* @__PURE__ */ __name((id) => alarm.state.ringing.some((r) => r.id === id), "ringing"),
    applyDefaults(id) {
      book.configure(id, defaults);
      seed(book.list().find((r) => r.id === id));
    },
    decorate() {
      ui?.decorate();
    },
    cancel(id) {
      alarm.dismiss(id);
      clearTimeout(timers.get(id));
      clearTimeout(timers.get("snooze:" + id));
      timers.delete(id);
      snoozes.delete(id);
      saveSnoozes();
      states.delete(id);
    },
    destroy() {
      disposed = true;
      alarm.destroy();
      hooks.destroy();
      for (const t of timers.values()) clearTimeout(t);
      for (const d of disposers) d();
      ui.destroy();
    }
  };
  ui = mountAdvancedAlertUI({ root, body, api });
  reset();
  if (book.list().some((r) => r.options?.kind === "indicator")) loadBuiltinIndicators().then(() => {
    if (!disposed) reset();
  }).catch(() => ui.status("指标载入失败，请打开提醒设置重试"));
  for (const row of book.list()) if (row.status === "triggered" && row.options?.repeat && Number.isSafeInteger(row.triggeredAt)) {
    const options = config(row.id);
    timers.set(row.id, setTimeout(() => {
      timers.delete(row.id);
      book.rearm(row.id);
      seed(book.list().find((r) => r.id === row.id));
      render();
      redraw();
    }, Math.max(0, row.triggeredAt + options.cooldown - Date.now())));
  }
  try {
    const saved = JSON.parse(storage?.getItem("lumen.alert-snoozes.v2:" + scope) || "[]");
    for (const entry of saved) if (Array.isArray(entry) && typeof entry[0] === "string" && Number.isSafeInteger(entry[1]) && entry[1] <= Date.now() + 36e5) resume(entry[0], entry[1]);
  } catch {
  }
  return api;
}
__name(mountAdvancedAlerts, "mountAdvancedAlerts");
export {
  mountAdvancedAlerts
};
