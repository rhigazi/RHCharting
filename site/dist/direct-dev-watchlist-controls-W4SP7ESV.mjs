/* Readable contributor build; production uses direct.mjs. */
import {
  __name
} from "./direct-dev-chunk-XDJNM3OZ.mjs";

// src/watchlist-io.mjs
var WATCHLIST_BYTES = 4 * 1024 * 1024;
var text = /* @__PURE__ */ __name((value, max = 256) => {
  if (typeof value !== "string" || value.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)) throw TypeError("Invalid watchlist text field");
  return value;
}, "text");
var symbol = /* @__PURE__ */ __name((value) => {
  if (typeof value !== "string") throw TypeError("Symbol must be text");
  value = text(value.trim(), 128).replace(/^'(?=[=+@-])/, "").toUpperCase();
  if (!value || !/^[A-Z0-9._:/!^+@=\-]+$/.test(value)) throw TypeError("Invalid symbol: use ticker/exchange characters");
  return value;
}, "symbol");
function csvRows(source) {
  const rows = [];
  let row = [], cell = "", quoted = false, closed = false;
  for (let i = 0; i <= source.length; i++) {
    const c = source[i];
    if (quoted) {
      if (c === '"') {
        if (source[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else if (c === void 0) throw TypeError("Unclosed CSV quote");
      else cell += c;
      continue;
    }
    if (c === '"' && !cell && !closed) {
      quoted = true;
      continue;
    }
    if (c === "," || c === "\n" || c === "\r" || c === void 0) {
      row.push(cell);
      cell = "";
      closed = false;
      if (c !== ",") {
        if (row.some((v) => v.trim())) rows.push(row);
        row = [];
        if (c === "\r" && source[i + 1] === "\n") i++;
      }
      continue;
    }
    if (closed && c !== " " && c !== "	") throw TypeError("Unexpected character after CSV quote");
    if (!closed) cell += c;
  }
  return rows;
}
__name(csvRows, "csvRows");
function parseWatchlist(source, { format = "txt", known = [] } = {}) {
  if (typeof source !== "string" || new TextEncoder().encode(source).length > WATCHLIST_BYTES) throw TypeError("Watchlist exceeds4MiB; nothing imported");
  source = source.replace(/^\uFEFF/, "");
  if (source.split(/\r?\n/).some((l) => l.length > 262144)) throw TypeError("Watchlist line exceeds262144 characters");
  let input = [];
  if (format === "json") {
    let data;
    try {
      data = JSON.parse(source);
    } catch {
      throw TypeError("Invalid watchlist JSON");
    }
    if (data?.version !== 1 || !Array.isArray(data.entries)) throw TypeError("Expected watchlist schema version1");
    input = data.entries.map((r) => ({ symbol: symbol(r?.symbol || ""), section: text(r?.section || "") }));
  } else if (format === "csv") {
    const rows = csvRows(source);
    if (rows[0]?.[0]?.trim().toLowerCase() === "symbol") rows.shift();
    input = rows.map((row) => ({ symbol: symbol(row[0] || ""), section: text((row[1] || "").trim().replace(/^'(?=[=+@-])/, "")) }));
  } else if (format === "txt") {
    let section = "";
    for (const row of csvRows(source)) for (const token of row) {
      const value = token.trim();
      if (!value) continue;
      if (value.startsWith("###")) section = text(value.slice(3).trim());
      else input.push({ symbol: symbol(value), section });
    }
  } else throw TypeError("Unknown watchlist format");
  const seen = /* @__PURE__ */ new Set(), entries = [], knownSet = new Set(known.map((s) => String(s).toUpperCase()));
  let duplicates = 0;
  for (const r of input) {
    if (seen.has(r.symbol)) {
      duplicates++;
      continue;
    }
    seen.add(r.symbol);
    entries.push({ ...r, unknown: !knownSet.has(r.symbol) });
  }
  return { entries, duplicates, unknown: entries.filter((e) => e.unknown).map((e) => e.symbol) };
}
__name(parseWatchlist, "parseWatchlist");
function exportWatchlist(entries, { format = "json" } = {}) {
  const rows = entries.map((r) => ({ symbol: symbol(r.symbol), section: text(r.section || "") }));
  if (format === "json") return JSON.stringify({ version: 1, entries: rows }, null, 2);
  const safe = /* @__PURE__ */ __name((value) => {
    if (/^[=+@-]/.test(value)) value = "'" + value;
    return /[",\r\n]/.test(value) ? '"' + value.replaceAll('"', '""') + '"' : value;
  }, "safe");
  if (format === "csv") return ["symbol,section", ...rows.map((r) => [safe(r.symbol), safe(r.section)].join(","))].join("\r\n");
  if (format !== "txt") throw TypeError("Unknown export format");
  let section = "";
  return rows.flatMap((r) => {
    const out = [];
    if (r.section !== section) {
      section = r.section;
      out.push(safe("###" + section));
    }
    out.push(r.symbol);
    return out;
  }).join("\n");
}
__name(exportWatchlist, "exportWatchlist");
function createWatchlistModel({ scope, storage, known = /* @__PURE__ */ __name(() => [], "known") } = {}) {
  const key = "lumen.watchlist.items.v1:" + scope;
  let entries = [], listeners = /* @__PURE__ */ new Set();
  try {
    entries = parseWatchlist(storage?.getItem(key) || '{"version":1,"entries":[]}', { format: "json", known: known() }).entries;
  } catch {
  }
  const api = { list: /* @__PURE__ */ __name(() => entries.map((r) => ({ ...r })), "list"), preview: /* @__PURE__ */ __name((source, options) => parseWatchlist(source, { ...options, known: known() }), "preview"), export: /* @__PURE__ */ __name((options) => exportWatchlist(entries, options), "export"), import(source, { mode = "merge", format = "json" } = {}) {
    if (!["merge", "replace"].includes(mode)) throw TypeError("Expected merge or replace");
    const parsed = parseWatchlist(source, { format, known: known() }), next = mode === "replace" ? parsed.entries : [...entries, ...parsed.entries], unique = /* @__PURE__ */ new Map();
    for (const r of next) if (!unique.has(r.symbol)) unique.set(r.symbol, r);
    entries = [...unique.values()];
    try {
      storage?.setItem(key, exportWatchlist(entries));
    } catch {
    }
    for (const f of listeners) f();
    return { ...parsed, count: entries.length };
  }, subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }, destroy() {
    listeners.clear();
  } };
  return api;
}
__name(createWatchlistModel, "createWatchlistModel");

// src/watchlist-controls.mjs
function mountWatchlistControls({ chart, root, scope, known = /* @__PURE__ */ __name(() => [], "known"), selectSymbol }) {
  const doc = chart.element.ownerDocument, body = root.querySelector(".lumen-workspace");
  let storage;
  try {
    storage = doc.defaultView.localStorage;
  } catch {
  }
  const model = createWatchlistModel({ scope, storage, known });
  let dialog, unsubscribe;
  const el = /* @__PURE__ */ __name((tag, text2) => Object.assign(doc.createElement(tag), { textContent: text2 || "" }), "el");
  function open() {
    if (dialog) {
      dialog.showModal();
      return;
    }
    dialog = el("dialog");
    dialog.className = "watchlist-transfer-dialog";
    dialog.setAttribute("aria-label", "自选导入导出");
    const style = el("style");
    style.textContent = ".watchlist-transfer-dialog{background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:8px;width:min(600px,96vw);max-height:85dvh;overflow:auto;font:12px var(--sans)}.watchlist-transfer-dialog header{display:flex;justify-content:space-between;gap:8px}.watchlist-transfer-dialog button,.watchlist-transfer-dialog select{min-height:32px;background:var(--raised);color:var(--ink);border:1px solid var(--line);border-radius:4px;margin:4px;padding:6px}.watchlist-transfer-dialog textarea{display:block;box-sizing:border-box;width:100%;min-height:120px;background:var(--raised);color:var(--ink);font:12px var(--mono)}.watchlist-import-preview{white-space:pre-wrap;overflow-wrap:anywhere}.watchlist-import-rows button{display:block;width:100%;text-align:left}.watchlist-transfer-dialog [data-unknown=true]{color:var(--axis)}@media(max-width:768px){.watchlist-transfer-dialog button,.watchlist-transfer-dialog select{min-height:44px}}";
    const header = el("header"), close = el("button", "关闭");
    close.type = "button";
    close.onclick = () => dialog.close();
    header.append(el("strong", "自选 · 导入 / 导出（无条目上限）"), close);
    const format = el("select");
    format.setAttribute("aria-label", "自选格式");
    for (const v of ["txt", "csv", "json"]) {
      const o = el("option", v.toUpperCase());
      o.value = v;
      format.append(o);
    }
    const mode = el("select");
    mode.setAttribute("aria-label", "自选导入方式");
    for (const [v, t] of [["merge", "合并"], ["replace", "替换"]]) {
      const o = el("option", t);
      o.value = v;
      mode.append(o);
    }
    const source = el("textarea");
    source.setAttribute("aria-label", "自选导入导出文本");
    const preview = el("pre");
    preview.className = "watchlist-import-preview";
    preview.setAttribute("role", "status");
    const rows = el("section");
    rows.className = "watchlist-import-rows";
    let limit = 100;
    const render = /* @__PURE__ */ __name(() => {
      rows.replaceChildren();
      const all = model.list();
      for (const r of all.slice(0, limit)) {
        const b = el("button"), name = el("span", r.symbol + (r.section ? " · " + r.section : ""));
        name.translate = false;
        b.append(name);
        if (r.unknown) b.append(el("span", " · 未映射"));
        b.type = "button";
        b.dataset.unknown = String(r.unknown);
        b.onclick = () => {
          if (r.unknown || !selectSymbol) {
            preview.textContent = "未映射符号已保留；宿主需配置数据源：" + r.symbol;
            return;
          }
          Promise.resolve(selectSymbol(r.symbol)).catch(() => {
            preview.textContent = "品种切换失败";
          });
        };
        rows.append(b);
      }
      if (limit < all.length) {
        const more = el("button", "继续显示 · " + all.length + " 总条目");
        more.onclick = () => {
          limit += 100;
          render();
        };
        rows.append(more);
      }
    }, "render");
    const action = /* @__PURE__ */ __name((text2, fn) => {
      const b = el("button", text2);
      b.type = "button";
      b.onclick = () => {
        try {
          fn();
        } catch (e) {
          preview.textContent = e.message;
        }
      };
      return b;
    }, "action");
    const check = action("预览", () => {
      const r = model.preview(source.value, { format: format.value });
      const unknown = el("span", r.unknown.slice(0, 20).join(", "));
      unknown.translate = false;
      preview.replaceChildren(el("span", r.entries.length + " 条 · 重复 " + r.duplicates + " · 未映射 " + r.unknown.length), "\n", unknown);
    }), apply = action("导入", () => {
      const r = model.import(source.value, { format: format.value, mode: mode.value });
      preview.textContent = "已导入 · " + r.count + " 总条目 · 未映射 " + r.unknown.length;
      render();
    }), out = action("导出", () => {
      source.value = model.export({ format: format.value });
      preview.textContent = "已导出全部 " + model.list().length + " 条；CSV 已转义公式前缀";
    });
    dialog.append(style, header, el("p", "未知符号保留并标记，不自动请求网络。4MiB 文件限制；无条目数量截断。"), format, mode, source, check, apply, out, preview, rows);
    body.append(dialog);
    unsubscribe = model.subscribe(render);
    render();
    dialog.onkeydown = (e) => {
      e.stopPropagation();
    };
    dialog.showModal();
  }
  __name(open, "open");
  return { ...model, open, destroy() {
    unsubscribe?.();
    dialog?.remove();
    model.destroy();
  } };
}
__name(mountWatchlistControls, "mountWatchlistControls");
export {
  mountWatchlistControls
};
