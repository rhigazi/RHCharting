/* Readable contributor build; production uses direct.mjs. */
import {
  alertModeLabels
} from "./direct-dev-chunk-DJEKF5EP.mjs";
import {
  display,
  localeFor
} from "./direct-dev-chunk-WMGMUUHT.mjs";
import {
  isPineInput
} from "./direct-dev-chunk-GFRPVL32.mjs";
import {
  LIMITS,
  tokenize
} from "./direct-dev-chunk-X7KJZFVQ.mjs";
import {
  __name
} from "./direct-dev-chunk-XDJNM3OZ.mjs";

// src/script-library-ui.mjs
function mountLibraryUI({ container, api, getSource, setSource, open, showError, saved }) {
  const doc = container.ownerDocument, el = /* @__PURE__ */ __name((tag, text = "") => Object.assign(doc.createElement(tag), { textContent: text }), "el"), panel = el("section");
  panel.className = "script-libraries";
  panel.setAttribute("aria-label", "本地库");
  const heading = el("div"), versionsList = el("div"), versionRows = /* @__PURE__ */ new Map();
  panel.append(heading, versionsList);
  container.append(panel);
  let signature = "", report;
  const navigate = /* @__PURE__ */ __name((key) => {
    try {
      const exists = key.startsWith("library:") ? (api.libraries?.list() || []).some((r) => "library:" + r.namespace + "/" + r.name + "/" + r.version === key) : (api.list?.() || []).some((r) => r.key === key);
      if (!exists) throw Error("目标已删除或未保存在此图表：" + key);
      return Promise.resolve(open(key, { jump: true })).catch(showError);
    } catch (error) {
      showError(error);
    }
  }, "navigate");
  function refresh(next = report) {
    report = next;
    const rows = api.libraries?.list() || [], scripts = api.list?.() || [], source = getSource(), meta = report?.library, imports = report?.imports || [], key = JSON.stringify([rows, meta, imports, source, scripts.map((r) => [r.key, r.name])]);
    if (signature === key) return;
    signature = key;
    heading.replaceChildren();
    if (!meta && !imports.length && !rows.length) {
      panel.hidden = true;
      return;
    }
    panel.hidden = false;
    const labelFor = /* @__PURE__ */ __name((key2) => {
      const script = scripts.find((r) => r.key === key2), lib = rows.find((r) => "library:" + r.namespace + "/" + r.name + "/" + r.version === key2), label = script?.name?.trim();
      return label && label !== "Invalid script" ? label : lib ? lib.name + " v" + lib.version : "Untitled script · " + key2.slice(-8);
    }, "labelFor");
    const title = el("strong", meta ? "Library · " + meta.name : "LOCAL LIBRARIES · 本机库");
    heading.append(title, el("p", "仅当前图表 scope、本浏览器保存；版本固定，无网络导入。"));
    if (meta) {
      const versions = rows.filter((r) => r.name === meta.name), current = versions.find((r) => r.source === source);
      heading.append(el("p", "版本 " + (current ? current.version : "未保存") + " · Exports: " + meta.exports.map((e) => e.name + " (" + e.kind + ")").join(", ")));
      const namespace = el("input");
      namespace.value = current?.namespace || "local";
      namespace.setAttribute("aria-label", "库本地命名空间");
      namespace.maxLength = 64;
      const version = el("input");
      version.type = "number";
      version.min = "1";
      version.step = "1";
      version.value = String(Math.max(1, ...versions.filter((r) => r.namespace === namespace.value).map((r) => r.nextVersion || r.version + 1)));
      version.setAttribute("aria-label", "新库版本");
      const save = el("button", "保存为新版本");
      save.type = "button";
      save.onclick = async () => {
        save.disabled = true;
        try {
          const row = await api.libraries.save(getSource(), { namespace: namespace.value, version: Number(version.value) });
          saved("library:" + row.namespace + "/" + row.name + "/" + row.version);
          signature = "";
          refresh();
        } catch (e) {
          showError(e);
        } finally {
          save.disabled = false;
        }
      };
      heading.append(namespace, version, save);
    }
    if (imports.length) {
      heading.append(el("h4", "固定版本 Imports"));
      for (const r of imports) {
        const line = el("div", r.alias + " → " + r.id + " · Exports: " + r.exports.map((e) => e.name).join(", ")), jump = el("button", "查看库 " + r.id);
        jump.type = "button";
        jump.onclick = () => navigate("library:" + r.id);
        line.append(jump);
        heading.append(line);
      }
    }
    if (rows.length) heading.append(el("h4", "已保存版本 / Used by"));
    const live = /* @__PURE__ */ new Set();
    let index = 0;
    for (const row of rows) {
      const id = row.namespace + "/" + row.name + "/" + row.version, rowKey = JSON.stringify([row, row.usedBy.map(labelFor)]);
      live.add(id);
      let record = versionRows.get(id);
      if (!record || record.key !== rowKey) {
        const line = el("div");
        line.className = "script-library-row";
        line.dataset.libraryId = id;
        const edit = el("button", id);
        edit.translate = false;
        edit.type = "button";
        edit.onclick = () => navigate("library:" + id);
        const remove = el("button", "删除库版本");
        remove.type = "button";
        remove.onclick = async () => {
          try {
            let result = await api.libraries.remove(id);
            if (!result.removed && result.dependents?.length && doc.defaultView.confirm([display(localeFor(doc.defaultView).current, "此版本被以下脚本使用："), ...result.dependents.map(labelFor), display(localeFor(doc.defaultView).current, "确认删除？重新加载这些脚本将报告缺失版本。")].join("\n"))) result = await api.libraries.remove(id, { force: true });
            signature = "";
            refresh();
          } catch (e) {
            showError(e);
          }
        };
        line.append(edit, el("span", " · exports " + row.exports.map((e) => e.name).join(", ") + " · Used by: "));
        const users = el("span");
        users.className = "library-users";
        if (!row.usedBy.length) users.textContent = "无";
        for (const key2 of row.usedBy) {
          const button = el("button", labelFor(key2));
          button.type = "button";
          button.translate = !!labelFor(key2).startsWith("Untitled script · ");
          button.title = key2;
          button.dataset.libraryDependent = key2;
          button.onclick = () => navigate(key2);
          users.append(button);
        }
        line.append(users, remove);
        if (record) record.node.remove();
        record = { key: rowKey, node: line };
        versionRows.set(id, record);
      }
      if (versionsList.children[index] !== record.node) versionsList.insertBefore(record.node, versionsList.children[index] || null);
      index++;
    }
    for (const [id, record] of versionRows) if (!live.has(id)) {
      record.node.remove();
      versionRows.delete(id);
    }
  }
  __name(refresh, "refresh");
  return { refresh, source(key) {
    return api.libraries?.list().find((r) => "library:" + r.namespace + "/" + r.name + "/" + r.version === key)?.source;
  }, destroy() {
    panel.remove();
  } };
}
__name(mountLibraryUI, "mountLibraryUI");

// src/script-saved-list.mjs
function mountSavedScripts({ saved, api, open, removed, backtest, refresh, showError }) {
  const doc = saved.ownerDocument, entries = /* @__PURE__ */ new Map(), authored = /* @__PURE__ */ new WeakMap(), el = /* @__PURE__ */ __name((tag, text = "") => Object.assign(doc.createElement(tag), { textContent: text }), "el"), write = /* @__PURE__ */ __name((n, text) => {
    if (authored.get(n) !== text) {
      authored.set(n, text);
      n.textContent = text;
    }
  }, "write"), button = /* @__PURE__ */ __name((label, fn) => {
    const b = el("button", label);
    b.type = "button";
    b.onclick = () => Promise.resolve().then(fn).catch(showError);
    return b;
  }, "button");
  return { render(rows, alerts = []) {
    const keys = new Set(rows.map((r) => r.key));
    for (const [key, e] of entries) if (!keys.has(key)) {
      e.item.remove();
      for (const a of e.conditions.values()) a.line.remove();
      entries.delete(key);
    }
    const order = [];
    for (const row of rows) {
      let e = entries.get(row.key);
      if (!e) {
        e = { item: el("div"), title: el("span"), status: el("span"), conditions: /* @__PURE__ */ new Map() };
        e.title.translate = false;
        e.item.className = "script-saved-row";
        e.item.dataset.scriptKey = row.key;
        const edit = button("编辑", () => open(row.key)), copy = button("复制", async () => {
          await api.add(e.row.source, { inputs: e.row.inputs });
          refresh();
        }), remove = button("删除", async () => {
          await api.remove(row.key);
          removed(row.key);
          refresh();
        });
        const heading = el("span");
        heading.append(e.title, e.status);
        e.item.append(heading, edit, copy, remove);
        e.remove = remove;
        entries.set(row.key, e);
      }
      e.row = row;
      write(e.title, row.name);
      write(e.status, row.error ? " · 错误" : row.ready ? " · 已计算" : " · 等待计算");
      if (row.strategy && !e.run) {
        e.run = button("运行策略回测", () => backtest(row.key));
        e.item.insertBefore(e.run, e.remove);
      } else if (!row.strategy && e.run) {
        e.run.remove();
        e.run = null;
      }
      if (e.run && e.run.disabled !== !row.ready) e.run.disabled = !row.ready;
      order.push(e.item);
      const conditions = row.conditions || [], seen = new Set(conditions.map((d) => d.condition));
      for (const [id, a] of e.conditions) if (!seen.has(id)) {
        a.line.remove();
        e.conditions.delete(id);
      }
      for (const def of conditions) {
        let a = e.conditions.get(def.condition);
        if (!a) {
          a = { line: el("div"), mode: el("select") };
          a.line.className = "script-alert-setting";
          a.line.dataset.scriptKey = row.key;
          a.line.dataset.condition = String(def.condition);
          a.bell = button("", () => api.alerts.set(row.key, def.condition, { enabled: !a.setting?.enabled, mode: a.mode.value, requestNotification: true }));
          for (const [value, label2] of Object.entries(alertModeLabels)) {
            const option = el("option", label2);
            option.value = value;
            a.mode.append(option);
          }
          a.mode.onchange = () => {
            if (a.setting) return api.alerts.set(row.key, def.condition, { enabled: a.setting.enabled, mode: a.mode.value }).catch(showError);
          };
          a.line.append(a.bell, a.mode);
          e.conditions.set(def.condition, a);
        }
        a.setting = alerts.find((s) => s.key === row.key && s.condition === def.condition);
        write(a.bell, (a.setting?.enabled ? "🔔 已启用 · " : "🔔 启用提醒 · ") + def.title);
        const label = "脚本提醒 " + def.title, pressed = String(!!a.setting?.enabled), mode = a.setting?.mode || def.freq;
        if (a.bell.getAttribute("aria-label") !== label) a.bell.setAttribute("aria-label", label);
        if (a.bell.getAttribute("aria-pressed") !== pressed) a.bell.setAttribute("aria-pressed", pressed);
        if (a.mode.getAttribute("aria-label") !== "触发方式 " + def.title) a.mode.setAttribute("aria-label", "触发方式 " + def.title);
        if (a.mode.value !== mode) a.mode.value = mode;
        order.push(a.line);
      }
    }
    order.forEach((n, i) => {
      if (saved.children[i] !== n) saved.insertBefore(n, saved.children[i] || null);
    });
  } };
}
__name(mountSavedScripts, "mountSavedScripts");

// src/script-templates.mjs
var scriptTemplates = {
  "RSI with bands": `//@version=lumen1
indicator("Script RSI bands", overlay=false)
length = input.int(14, title="RSI Length", minval=2, maxval=200)
r = ta.rsi(close, length)
p = plot(r, title="RSI", color=color.blue, linewidth=2)
upper = hline(70, title="Overbought", color=color.red, linestyle=hline.style_dashed)
lower = hline(30, title="Oversold", color=color.green, linestyle=hline.style_dashed)
fill(upper, lower, color=color.new(color.blue, 92))`,
  "MA cross with alert": `//@version=lumen1
indicator("Script MA cross", overlay=true)
fastLength = input.int(5, title="Fast", minval=1, maxval=200)
slowLength = input.int(20, title="Slow", minval=1, maxval=500)
fast = ta.ema(close, fastLength)
slow = ta.ema(close, slowLength)
plot(fast, title="Fast", color=color.green)
plot(slow, title="Slow", color=color.orange)
plotshape(ta.crossover(fast, slow), title="Cross up", style=shape.triangleup, location=location.belowbar, color=color.green)
alertcondition(ta.crossover(fast, slow), "MA cross up", "Fast crossed above slow")`,
  "Swing high/low shapes": `//@version=lumen1
indicator("Script Swing shapes", overlay=true)
left = input.int(3, title="Left / Right", minval=1, maxval=30)
ph = ta.pivothigh(high, left, left)
pl = ta.pivotlow(low, left, left)
plotshape(not na(ph), title="Swing high confirmed", style=shape.triangledown, location=location.abovebar, color=color.red, text="H")
plotshape(not na(pl), title="Swing low confirmed", style=shape.triangleup, location=location.belowbar, color=color.green, text="L")
alertcondition(not na(ph), "Swing high", "Swing high confirmed on the current bar")`,
  "Bollinger squeeze": `//@version=lumen1
indicator("Script Bollinger squeeze", overlay=false)
n = input.int(20, title="Length", minval=2, maxval=200)
[middle, upper, lower] = ta.bb(close, n, 2)
width = 100 * (upper - lower) / middle
p = plot(width, title="Width %", color=color.purple, style=plot.style_area)
h = hline(2, title="Squeeze threshold", color=color.orange)
fill(p, h, color=color.new(color.purple, 90))`,
  "HTF trend filter (request.security)": `//@version=lumen1
indicator("HTF trend filter", overlay=true)
htf = request.security("60", ta.ema(close, 20), lookahead=barmerge.lookahead_off)
plot(htf, title="HTF EMA 20", color=color.orange, linewidth=2, style=plot.style_stepline)`,
  "Multi-line function example": `//@version=lumen1
indicator("Multi-line bands", overlay=true)
length = input.int(14, title="Length", minval=2, maxval=200)
bands(src, n) =>
    var samples = 0
    samples := samples + 1
    mean = ta.ema(src, n)
    spread = ta.atr(n)
    [mean + spread, mean - spread]
[upper, lower] = bands(close, length)
u = plot(upper, title="Upper", color=color.green)
l = plot(lower, title="Lower", color=color.purple)
fill(u, l, color=color.new(color.blue, 94))`,
  "MA cross strategy": `//@version=lumen1
strategy("MA cross strategy", initial_capital=10000, default_qty_type=strategy.percent_of_equity, default_qty_value=20, commission_type=strategy.commission.percent, commission_value=0.1)
fast = ta.ema(close, 5)
slow = ta.ema(close, 20)
plot(fast, title="Fast", color=color.green)
plot(slow, title="Slow", color=color.orange)
if ta.crossover(fast, slow) { strategy.entry("L", strategy.long) }
if ta.crossunder(fast, slow) { strategy.close("L") }`,
  "Breakout with stop/limit": `//@version=lumen1
strategy("Breakout with stop/limit", initial_capital=10000, default_qty_value=1)
resistance = ta.highest(high, 12)[1]
plot(resistance, title="Previous resistance", color=color.orange)
if strategy.position_size == 0 and close > resistance { strategy.entry("L", strategy.long) }
if strategy.position_size > 0 { strategy.exit("Protection", "L", stop=close * 0.98, limit=close * 1.04) }`
};

// src/script-editor.mjs
function mountScriptEditor({ root, element, api }) {
  const doc = element.ownerDocument, win = doc.defaultView, el = /* @__PURE__ */ __name((tag, text2) => Object.assign(doc.createElement(tag), { textContent: text2 || "" }), "el"), dialog = el("dialog"), style = el("style");
  let active = null, returnFocus, timer, generation = 0, dirty = false, rawSource = null, displaySource = null, closed = false;
  dialog.className = "lumen-script-editor";
  dialog.setAttribute("aria-label", "Lumen Script 编辑器");
  dialog.setAttribute("aria-modal", "true");
  style.textContent = `.lumen-script-editor{width:min(980px,calc(100vw - 32px));max-width:100%;max-height:92dvh;box-sizing:border-box;padding:12px;border:1px solid var(--line);border-radius:8px;background:var(--panel);color:var(--ink);font:12px var(--sans);overflow:auto}.script-editor-tools>summary{cursor:pointer;min-height:30px}.script-editor-tools{margin-bottom:8px}.lumen-script-editor::backdrop{background:#0008}.lumen-script-editor header,.script-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px}.lumen-script-editor header strong{flex:1}.lumen-script-editor button,.lumen-script-editor select{color:var(--ink);background:var(--raised);border:1px solid var(--line-strong,#ffffff57);border-radius:4px;min-height:30px;font:inherit;padding:4px 8px;cursor:pointer}.lumen-script-editor :focus-visible{outline:2px solid var(--accent);outline-offset:1px}.script-libraries{border:1px solid var(--line);padding:8px;border-radius:4px;overflow-wrap:anywhere}.script-libraries input{max-width:140px;background:var(--raised);color:var(--ink);border:1px solid var(--line-strong,#ffffff57);min-height:30px}.script-library-row{display:flex;align-items:center;gap:4px;flex-wrap:wrap;padding:4px 0}.script-library-row span{flex:1}.script-warning,.script-status{color:var(--axis);margin:6px 0}.script-code{display:grid;grid-template-columns:38px 1fr;height:310px;position:relative;border:1px solid var(--line);border-radius:4px;overflow:hidden;background:var(--raised)}.script-numbers{margin:0;padding:8px 4px;text-align:right;color:var(--axis);font:12px/20px var(--mono);overflow:hidden;user-select:none}.script-text{position:relative;overflow:hidden}.script-highlight,.script-text textarea{position:absolute;inset:0;box-sizing:border-box;margin:0;padding:8px;font:12px/20px var(--mono);letter-spacing:normal;white-space:pre;tab-size:2;border:0;width:100%;height:100%;overflow:auto}.script-highlight{pointer-events:none;color:var(--ink)}.script-text textarea{resize:none;background:transparent;color:transparent;caret-color:var(--ink);-webkit-text-fill-color:transparent}.script-text textarea.script-plain{color:var(--ink);-webkit-text-fill-color:var(--ink)}.pine-compat-banner{color:var(--accent);font-size:11px}.pine-report{max-height:240px;overflow:auto}.pine-report>summary{position:sticky;top:0;z-index:3;background:var(--panel);font-weight:600}.pine-report-group>summary{font-weight:500}.pine-report-row{cursor:pointer;min-height:44px;padding:6px;border-top:1px solid var(--line);overflow-wrap:anywhere}.pine-report-row strong,.pine-report-row code{display:block}.pine-report-row code{white-space:pre-wrap}.pine-report-row[data-severity=error]{color:var(--down)}.pine-report-row p{margin:4px 0;color:var(--axis)}.script-token-num{color:#e6ba77}.script-token-str{color:#80c8a8}.script-token-id{color:#9dc2f6}.script-error-mark{color:var(--down);font-weight:700}.script-diagnostic{border-left:2px solid var(--down);padding:4px 8px;color:var(--down);font:11px/18px var(--mono);white-space:pre-wrap}.script-saved{display:grid;gap:4px;margin-top:8px}.script-saved-row{display:flex;align-items:center;gap:4px;flex-wrap:wrap;border-top:1px solid var(--line);padding:5px 0}.script-saved-row span{flex:1}.script-alert-setting{display:flex;gap:8px;flex-wrap:wrap;padding:4px 0 8px 8px}.script-alert-setting select{max-width:100%}.lumen-script-editor a{color:var(--accent)}@media(min-width:769px){.script-editor-tools{display:contents}.script-editor-tools>summary{display:none}}@media(max-width:600px){.lumen-script-editor{inset:auto 0 0;margin:0;width:100%;max-height:96dvh;border-radius:10px 10px 0 0}.script-code{height:42dvh}.script-actions button{min-height:36px}}@media(prefers-reduced-motion:reduce){.lumen-script-editor{animation:none}}`;
  const header = el("header"), title = el("strong", "Lumen Script"), close = el("button", "关闭 ×");
  close.type = "button";
  close.setAttribute("aria-label", "关闭脚本编辑器");
  header.append(title, close);
  const warning = el("p", "Pine-inspired compatible SUBSET；不是完整 Pine，与 TradingView 无关联。客户端提醒仅响应加载后的实时信号；默认收盘触发。");
  warning.className = "script-warning";
  const docs = el("details"), summary = el("summary", "语言与资源限制");
  docs.append(summary, el("p", "花括号 if/else；函数体支持4空格缩进和元组返回。HTF 默认只读已完成桶，最多2个上下文；历史索引只读过去。有界 for/while；无递归/宿主属性/远程代码访问。每循环1000次、每根总5000次、嵌套8层。上限：源码16KB、5000根、回看2000、每根20000步、总200万步、协作超时250ms。完整参考见项目 docs/scripting.md。"));
  warning.append(docs);
  const actions = el("div");
  actions.className = "script-actions";
  const templates = el("select");
  templates.setAttribute("aria-label", "脚本模板");
  for (const name of Object.keys(scriptTemplates)) {
    const o = el("option", name);
    o.value = name;
    templates.append(o);
  }
  templates.value = Object.keys(scriptTemplates)[0];
  const load = el("button", "加载模板"), apply = el("button", "添加到图表 · ⌘/Ctrl+Enter"), copy = el("button", "复制源码"), download = el("button", "导出 .lumen.txt"), importButton = el("button", "从文本导入"), file = el("input");
  file.type = "file";
  file.accept = ".txt,.lumen.txt,text/plain";
  file.setAttribute("aria-label", "导入 Lumen Script 文件");
  for (const b of [load, apply, copy, download, importButton]) b.type = "button";
  const bundle = el("button", "导出含库依赖 JSON");
  bundle.type = "button";
  actions.append(templates, load, apply, copy, download, bundle, importButton, file);
  const code = el("div");
  code.className = "script-code";
  const numbers = el("pre");
  numbers.className = "script-numbers";
  numbers.setAttribute("aria-hidden", "true");
  const text = el("div");
  text.className = "script-text";
  const highlight = el("pre"), textarea = el("textarea");
  highlight.className = "script-highlight";
  highlight.setAttribute("aria-hidden", "true");
  textarea.setAttribute("aria-label", "Lumen Script 源码");
  textarea.spellcheck = false;
  textarea.wrap = "off";
  text.append(highlight, textarea);
  code.append(numbers, text);
  const setSource = /* @__PURE__ */ __name((source) => {
    rawSource = source;
    textarea.value = source;
    displaySource = textarea.value;
  }, "setSource"), getSource = /* @__PURE__ */ __name(() => rawSource !== null && displaySource === textarea.value ? rawSource : textarea.value, "getSource");
  const errors = el("section"), status = el("p");
  errors.setAttribute("aria-live", "polite");
  status.className = "script-status";
  status.setAttribute("role", "status");
  const saved = el("section");
  saved.className = "script-saved";
  saved.setAttribute("aria-label", "已保存脚本");
  const tools = el("details");
  tools.className = "script-editor-tools";
  tools.open = !win.matchMedia?.("(max-width:768px)").matches;
  tools.append(el("summary", "编辑器操作 / 模板 / 导入导出"), warning, actions);
  dialog.append(header, tools, code, errors, status, saved);
  element.append(style, dialog);
  function diagnose(items = []) {
    errors.replaceChildren();
    numbers.textContent = textarea.value.split("\n").slice(0, LIMITS.lines).map((_, i) => (items.some((d) => d.line === i + 1) ? "! " : "") + (i + 1)).join("\n");
    for (const d of items) {
      const row = el("div");
      row.className = "script-diagnostic";
      row.dataset.errorLine = String(d.line);
      row.setAttribute("role", "alert");
      const source = textarea.value.split("\n")[d.line - 1] || "";
      const excerpt = el("span", source + "\n" + " ".repeat(Math.min(200, Math.max(0, d.col - 1))) + "^ " + d.line + ":" + d.col + " "), reason = el("span", d.message);
      excerpt.translate = false;
      if (!d.ui) reason.translate = false;
      row.append(excerpt, reason);
      errors.append(row);
    }
  }
  __name(diagnose, "diagnose");
  function paint() {
    highlight.replaceChildren();
    const source = getSource(), large = source.length > LIMITS.source;
    highlight.hidden = large;
    textarea.classList.toggle("script-plain", large);
    if (large) {
      numbers.textContent = "源码超限";
      diagnose([{ line: 1, col: 1, ui: true, message: "源码超过 " + LIMITS.source + " 字符；全文已保留，拒绝编译，请手动缩短。" }]);
      return;
    }
    try {
      let end = 0;
      for (const token of tokenize(source)) {
        if (token.kind === "eof") break;
        if (token.start > end) highlight.append(doc.createTextNode(source.slice(end, token.start)));
        const span = el("span", source.slice(token.start, token.end));
        span.className = "script-token-" + token.kind;
        highlight.append(span);
        end = token.end;
      }
      highlight.append(doc.createTextNode(source.slice(end)));
    } catch {
      highlight.textContent = source;
    }
    numbers.textContent = source.split("\n").slice(0, LIMITS.lines).map((_, i) => i + 1).join("\n");
  }
  __name(paint, "paint");
  const showError = /* @__PURE__ */ __name((e, ui = false) => diagnose([e?.diagnostic?.() || { line: e.line || 1, col: e.col || 1, ui, message: e.message || String(e) }]), "showError");
  async function check() {
    const token = generation;
    try {
      const source = getSource();
      if (isPineInput(source) || reportUI) await report();
      const result = await api.compile(source);
      if (token !== generation || getSource() !== source) return false;
      libraryUI.refresh(result.report);
      diagnose(result.diagnostics);
      if (result.report) reportUI?.show(result.report);
      return result.ok;
    } catch (e) {
      if (!closed) showError(e);
      return false;
    }
  }
  __name(check, "check");
  const reportHost = el("section");
  reportHost.className = "pine-report-host";
  const reportButton = el("button", "兼容性报告");
  reportButton.type = "button";
  actions.append(reportButton);
  tools.insertBefore(reportHost, warning);
  let reportUI, reportPending;
  async function report(open2 = false) {
    if (!api.analyze || closed) return;
    reportUI ??= await (reportPending ??= import("./direct-dev-pine-report-ui-7OG2VUXN.mjs").then((m) => closed ? null : m.mountPineReport({ container: reportHost, api, textarea, getSource, onJump(line, col) {
      if (win.matchMedia?.("(max-width:768px)").matches) tools.open = false;
      const lines = textarea.value.split("\n"), before = lines.slice(0, line - 1).join("\n"), offset = Math.min(textarea.value.length, before.length + (line > 1 ? 1 : 0) + Math.max(0, col - 1));
      textarea.focus();
      textarea.setSelectionRange?.(offset, offset);
      textarea.scrollTop = Math.max(0, (line - 3) * 20);
      textarea.onscroll?.();
      setStatus("已跳转到 " + line + ":" + col);
    } })));
    if (!reportUI || closed) return;
    if (open2) {
      tools.open = true;
      return reportUI.open();
    }
    return reportUI.analyze();
  }
  __name(report, "report");
  reportButton.onclick = () => report(true).catch(showError);
  function selectKey(key) {
    active = key || null;
    dialog.dataset.scriptKey = active || "";
    title.textContent = api.list().find((r) => r.key === active)?.name || api.libraries?.list().find((r) => "library:" + r.namespace + "/" + r.name + "/" + r.version === active)?.name || "Lumen Script";
  }
  __name(selectKey, "selectKey");
  const libraryUI = mountLibraryUI({ container: tools, api, getSource, setSource, open, showError, saved: /* @__PURE__ */ __name((key) => {
    selectKey(key);
    setStatus("本地库版本已保存");
    refresh();
  }, "saved") });
  const list = mountSavedScripts({ saved, api, open, removed: /* @__PURE__ */ __name((key) => {
    if (active === key) active = null;
  }, "removed"), backtest: /* @__PURE__ */ __name(async (key) => {
    await api.backtest(key);
    dialog.close();
  }, "backtest"), refresh: /* @__PURE__ */ __name(() => refresh(), "refresh"), showError });
  let lastError = "", lastStatus;
  function setStatus(text2) {
    if (lastStatus !== text2) {
      lastStatus = text2;
      status.textContent = text2;
    }
  }
  __name(setStatus, "setStatus");
  function refresh() {
    libraryUI.refresh();
    const rows = api.list();
    list.render(rows, api.alerts?.list() || []);
    const current = rows.find((r) => r.key === active);
    if (current?.error) {
      const key = JSON.stringify(current.error);
      if (key !== lastError) {
        lastError = key;
        diagnose([current.error]);
      }
    } else if (current?.ready) {
      lastError = "";
      const text2 = "已计算 · " + current.name + (current.report?.partial ? " · 部分兼容（见报告）" : "");
      setStatus(text2);
    }
  }
  __name(refresh, "refresh");
  async function commit() {
    if (!await check()) return;
    apply.disabled = true;
    try {
      active = active && !active.startsWith("library:") ? await api.update(active, getSource()) : await api.add(getSource());
      selectKey(active);
      dirty = false;
      setStatus("已保存，等待计算");
      refresh();
    } catch (e) {
      showError(e);
    } finally {
      apply.disabled = false;
    }
  }
  __name(commit, "commit");
  function open(key, options = {}) {
    generation++;
    const requested = key ? api.list().find((r) => r.key === key)?.source ?? libraryUI.source(key) : void 0;
    if (key && requested === void 0) {
      showError(Error("目标已删除或未保存在此图表：" + key), true);
      if (!dialog.open) dialog.showModal();
      return;
    }
    if (!dialog.open) returnFocus = root.activeElement || doc.activeElement;
    selectKey(key);
    if (options.jump) tools.open = key.startsWith("library:") || !win.matchMedia?.("(max-width:768px)").matches;
    const row = api.list().find((r) => r.key === active);
    setSource(requested ?? scriptTemplates[templates.value]);
    dirty = false;
    paint();
    diagnose(row?.error ? [row.error] : []);
    refresh();
    if (!dialog.open) dialog.showModal();
    if (options.jump && win.matchMedia?.("(max-width:768px)").matches && tools.open) {
      title.tabIndex = -1;
      title.focus({ preventScroll: true });
    } else textarea.focus();
    if (isPineInput(textarea.value)) {
      report().catch(showError);
      check();
    }
  }
  __name(open, "open");
  const dismiss = /* @__PURE__ */ __name(() => {
    dialog.close();
    returnFocus?.focus?.({ preventScroll: true });
  }, "dismiss");
  close.onclick = dismiss;
  dialog.oncancel = (e) => {
    e.preventDefault();
    dismiss();
  };
  dialog.onkeydown = (e) => {
    e.stopPropagation();
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      commit();
    }
    if (e.key === "Tab") {
      const controls = [...dialog.querySelectorAll("button,input,select,textarea,a")].filter((n) => !n.disabled), focus = root.activeElement || doc.activeElement;
      if (e.shiftKey && focus === controls[0]) {
        e.preventDefault();
        controls.at(-1).focus();
      } else if (!e.shiftKey && focus === controls.at(-1)) {
        e.preventDefault();
        controls[0].focus();
      }
    }
  };
  textarea.oninput = () => {
    if (textarea.value !== displaySource) {
      rawSource = null;
      displaySource = textarea.value;
    }
    dirty = true;
    paint();
    clearTimeout(timer);
    timer = setTimeout(check, 120);
  };
  textarea.onpaste = (e) => {
    const text2 = e.clipboardData?.getData("text/plain");
    if (typeof text2 !== "string" || !text2) return;
    e.preventDefault();
    const start = textarea.selectionStart || 0, end = textarea.selectionEnd || 0, source = getSource(), offset = /* @__PURE__ */ __name((index) => {
      let d = 0, r = 0;
      while (d < index && r < source.length) {
        if (source[r] === "\r" && source[r + 1] === "\n") r++;
        r++;
        d++;
      }
      return r;
    }, "offset");
    setSource(source.slice(0, offset(start)) + text2 + source.slice(offset(end)));
    const at = start + text2.replace(/\r\n?/g, "\n").length;
    textarea.setSelectionRange?.(at, at);
    textarea.oninput();
  };
  textarea.onscroll = () => {
    highlight.scrollTop = textarea.scrollTop;
    highlight.scrollLeft = textarea.scrollLeft;
    numbers.scrollTop = textarea.scrollTop;
  };
  load.onclick = () => {
    active = null;
    setSource(scriptTemplates[templates.value]);
    paint();
    check();
  };
  apply.onclick = commit;
  copy.onclick = async () => {
    try {
      if (!win.navigator.clipboard) return showError(Error("复制不可用，请选择源码手动复制"), true);
      await win.navigator.clipboard.writeText(getSource());
      setStatus("源码已复制");
    } catch (e) {
      showError(e);
    }
  };
  download.onclick = () => {
    const url = win.URL.createObjectURL(new win.Blob([getSource()], { type: "text/plain" })), a = el("a");
    a.href = url;
    a.download = "indicator.lumen.txt";
    a.click();
    win.setTimeout(() => win.URL.revokeObjectURL(url), 1e3);
  };
  importButton.onclick = () => {
    active = null;
    paint();
    check();
    setStatus("将文本粘贴到编辑器，然后添加到图表");
    textarea.focus();
  };
  bundle.onclick = async () => {
    try {
      if (!active || active.startsWith("library:")) return showError(Error("先保存导入脚本，再导出依赖"), true);
      const text2 = await api.export(active, { includeLibraries: true }), url = win.URL.createObjectURL(new win.Blob([text2], { type: "application/json" })), a = el("a");
      a.href = url;
      a.download = "script-bundle.json";
      a.click();
      win.setTimeout(() => win.URL.revokeObjectURL(url), 1e3);
    } catch (e) {
      showError(e);
    }
  };
  file.accept += ",.json,application/json";
  file.onchange = async () => {
    try {
      const f = file.files[0];
      if (!f) return;
      if (f.size > 1048576) return showError(Error("文件超过1MiB编辑器打开上限，文件未修改；请在外部编辑器缩短。"), true);
      const source = await f.text();
      if (f.name?.endsWith(".json")) {
        active = await api.import(source);
        open(active);
        return;
      }
      setSource(source);
      active = null;
      paint();
      check();
    } catch (e) {
      showError(e);
    }
  };
  const unsubscribe = api.subscribe(refresh);
  return { open, destroy() {
    closed = true;
    clearTimeout(timer);
    unsubscribe();
    libraryUI.destroy();
    reportUI?.destroy();
    dialog.remove();
    style.remove();
  } };
}
__name(mountScriptEditor, "mountScriptEditor");
export {
  mountScriptEditor
};
