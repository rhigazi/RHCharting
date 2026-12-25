/* Readable contributor build; production uses direct.mjs. */
import {
  LIMITS,
  ScriptError
} from "./direct-dev-chunk-X7KJZFVQ.mjs";
import {
  __name
} from "./direct-dev-chunk-XDJNM3OZ.mjs";

// src/pine-source.mjs
function scanPine(source) {
  const out = [];
  let i = 0, line = 1, col = 1;
  const step = /* @__PURE__ */ __name(() => {
    const c = source[i++];
    if (c === "\n") {
      line++;
      col = 1;
    } else col++;
    return c;
  }, "step");
  while (i < source.length) {
    const c = source[i];
    if (/[ \t\r]/.test(c)) {
      step();
      continue;
    }
    if (c === "/" && source[i + 1] === "/") {
      while (i < source.length && source[i] !== "\n") step();
      continue;
    }
    const start = i, at = { line, col };
    let kind = "op";
    if (c === "\n") step();
    else if (c === '"' || c === "'") {
      kind = "string";
      const quote = step();
      let closed = false;
      while (i < source.length) {
        const x = step();
        if (x === "\\" && i < source.length) step();
        else if (x === quote) {
          closed = true;
          break;
        } else if (x === "\n") break;
      }
      if (!closed) throw new ScriptError("STRING", "Unterminated string", at);
    } else if (/[A-Za-z_]/.test(c)) {
      kind = "id";
      while (i < source.length && /[\w]/.test(source[i])) step();
    } else if (c === "#") {
      kind = "color";
      step();
      while (i < source.length && /[a-f0-9]/i.test(source[i])) step();
    } else if (/[0-9]/.test(c)) {
      kind = "number";
      while (i < source.length && /[0-9.]/.test(source[i])) step();
    } else if (["=>", ":=", "==", "!=", ">=", "<=", "&&", "||"].includes(source.slice(i, i + 2))) {
      step();
      step();
    } else step();
    out.push({ kind, text: source.slice(start, i), start, end: i, ...at });
    if (out.length > LIMITS.tokens * 2) throw new ScriptError("LIMIT_TOKENS", "Compatibility scan exceeds token budget", at);
  }
  return out;
}
__name(scanPine, "scanPine");
function mappedSource(original) {
  let text = original, map = Array.from({ length: original.length + 1 }, (_, i) => i);
  const starts = [0];
  for (let i = 0; i < original.length; i++) if (original[i] === "\n") starts.push(i + 1);
  const locate = /* @__PURE__ */ __name((offset) => {
    offset = Math.max(0, Math.min(original.length, offset));
    let lo = 0, hi = starts.length;
    while (lo + 1 < hi) {
      const mid = lo + hi >> 1;
      if (starts[mid] <= offset) lo = mid;
      else hi = mid;
    }
    return { line: lo + 1, col: offset - starts[lo] + 1 };
  }, "locate");
  return { get text() {
    return text;
  }, fragment(a, b) {
    return { text: text.slice(a, b), map: map.slice(a, b) };
  }, position(offset) {
    return locate(map[Math.min(offset, map.length - 1)] ?? original.length);
  }, offset(line, col) {
    let at = 0;
    for (let n = 1; n < line; n++) {
      const end = text.indexOf("\n", at);
      if (end < 0) return text.length;
      at = end + 1;
    }
    return Math.min(text.length, at + col - 1);
  }, apply(edits2) {
    let at = 0, next = "", positions = [];
    for (const e of edits2.sort((a, b) => a.start - b.start || b.end - a.end)) {
      if (e.start < at) continue;
      next += text.slice(at, e.start);
      positions.push(...map.slice(at, e.start));
      for (const part of e.parts || [{ text: e.text || "", origin: map[e.start] }]) {
        next += part.text;
        positions.push(...part.map || Array(part.text.length).fill(part.origin ?? map[e.start]));
      }
      at = e.end;
    }
    next += text.slice(at);
    positions.push(...map.slice(at, text.length), original.length);
    text = next;
    map = positions;
  }, remap(error) {
    const at = this.position(this.offset(error.line || 1, error.col || 1));
    return new ScriptError(error.code || "PINE_COMPILE", error.message, at);
  } };
}
__name(mappedSource, "mappedSource");
function callArguments(tokens, index) {
  if (tokens[index + 1]?.text !== "(") return null;
  let depth = 0, start = index + 2, parts = [];
  for (let k = index + 1; k < tokens.length; k++) {
    const t = tokens[k];
    if (["(", "[", "{"].includes(t.text)) depth++;
    if ([")", "]", "}"].includes(t.text)) depth--;
    if (depth === 0) {
      if (k > start) parts.push({ tokens: tokens.slice(start, k).filter((t2) => t2.text !== "\n"), start: tokens[start].start, end: tokens[k - 1].end, comma: tokens[k - 1].end });
      return { end: k, parts };
    }
    if (t.text === "," && depth === 1) {
      parts.push({ tokens: tokens.slice(start, k).filter((t2) => t2.text !== "\n"), start: tokens[start]?.start ?? t.start, end: t.start, comma: t.end });
      start = k + 1;
    }
  }
  return null;
}
__name(callArguments, "callArguments");
function logicalRows(tokens) {
  const rows = [];
  let current = [], depth = 0;
  for (const t of tokens) {
    if (t.text === "\n" && depth === 0) {
      if (current.length) {
        rows.push(current);
        current = [];
      }
      continue;
    }
    current.push(t);
    if (["(", "["].includes(t.text)) depth++;
    if ([")", "]"].includes(t.text)) depth--;
  }
  if (current.length) rows.push(current);
  return rows;
}
__name(logicalRows, "logicalRows");

// src/pine-libraries.mjs
var LIBRARY_LIMITS = Object.freeze({ depth: 8, importedSource: 16384, versions: 128, storageBytes: 2097152 });
var unsafe = /* @__PURE__ */ new Set(["constructor", "prototype", "__proto__", "this", "window", "globalThis", "fetch", "eval", "Function", "import", "export"]);
var identifier = /* @__PURE__ */ __name((s, at) => {
  if (typeof s !== "string" || !/^[A-Za-z_]\w{0,63}$/.test(s) || unsafe.has(s)) throw new ScriptError("LIBRARY_NAME", "Invalid local library identifier", at);
  return s;
}, "identifier");
var key = /* @__PURE__ */ __name((r) => r.namespace + "/" + r.name + "/" + r.version, "key");
var blank = /* @__PURE__ */ __name((s) => s.replace(/[^\n]/g, " "), "blank");
var literal = /* @__PURE__ */ __name((t) => {
  if (t?.kind !== "string") return;
  try {
    return t.text[0] === '"' ? JSON.parse(t.text) : t.text.slice(1, -1);
  } catch {
  }
}, "literal");
function librarySource(source) {
  if (typeof source !== "string" || source.length > LIMITS.source) throw new ScriptError("LIMIT_SOURCE", "Source exceeds " + LIMITS.source + " characters; full source retained");
  const tokens = scanPine(source), rows = logicalRows(tokens), declarations = rows.filter((r) => r[0]?.text === "library" && r[1]?.text === "(");
  if (!declarations.length) return null;
  if (declarations.length !== 1) throw new ScriptError("LIBRARY_HEADER", "Only one library declaration", declarations[1][0]);
  const header = declarations[0], call = callArguments(header, 0);
  for (const arg of call?.parts.slice(1) || []) {
    const t = arg.tokens;
    if (t.length !== 3 || t[0].text !== "overlay" || t[1].text !== "=" || !["true", "false"].includes(t[2].text)) throw new ScriptError("LIBRARY_HEADER", "Only literal overlay=true/false is supported in library headers", t[0] || header[0]);
  }
  const name = identifier(literal(call?.parts[0]?.tokens[0]), header[0]), exports = [], bindings = /* @__PURE__ */ new Set(), edits2 = [];
  for (const row of rows) {
    if (row === header) {
      edits2.push({ start: row[0].start, end: row.at(-1).end, text: blank(source.slice(row[0].start, row.at(-1).end)) });
      continue;
    }
    if (row[0].col !== 1 || row[0].text === "import") continue;
    let r = row;
    if (r[0].text === "export") {
      edits2.push({ start: r[0].start, end: r[1].start, text: "" });
      r = r.slice(1);
    }
    const exported = row[0].text === "export";
    let kind, n;
    if (r[0]?.text === "type") {
      kind = "type";
      n = r[1];
    } else if (r[0]?.text === "method") {
      kind = "method";
      n = r[1];
    } else if (r[0]?.kind === "id" && r[1]?.text === "(" && r.some((t) => t.text === "=>")) {
      kind = "function";
      n = r[0];
    } else if (r.some((t) => t.text === "=")) {
      const eq = r.findIndex((t) => t.text === "=");
      n = r[eq - 1];
      kind = "binding";
    } else if (r[0]?.text === "}" || r[0]?.text === "//") continue;
    else throw new ScriptError("LIBRARY_BODY", "Libraries contain definitions, not output statements", r[0]);
    identifier(n?.text, n || row[0]);
    bindings.add(n.text);
    if (exported) {
      if (kind === "binding") throw new ScriptError("LIBRARY_EXPORT", "Export functions, types or methods, not global variables", n);
      if (exports.some((e) => e.name === n.text)) throw new ScriptError("LIBRARY_EXPORT", "Duplicate export " + n.text, n);
      exports.push({ name: n.text, kind });
    }
  }
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].kind !== "id" || tokens[i - 1]?.text === ".") continue;
    let name2 = tokens[i].text, j = i;
    while (tokens[j + 1]?.text === "." && tokens[j + 2]?.kind === "id") {
      name2 += "." + tokens[j + 2].text;
      j += 2;
    }
    if (tokens[j + 1]?.text === "(" && (/^(?:plot|plotshape|plotchar|hline|fill|bgcolor|barcolor|alert|alertcondition|strategy|indicator)$/.test(name2) || /^(?:label|line|box|table)\.(?:new|set_\w+|delete|cell|cell_set_\w+)$/.test(name2) || name2.startsWith("input."))) throw new ScriptError("LIBRARY_OUTPUT", "Libraries cannot plot, draw, create alerts or inputs: " + name2, tokens[i]);
  }
  if (!exports.length) throw new ScriptError("LIBRARY_EXPORT", "Library needs at least one export", header[0]);
  return { name, exports, bindings: [...bindings], tokens, edits: edits2 };
}
__name(librarySource, "librarySource");
function edits(source, changes) {
  const m = mappedSource(source);
  m.apply(changes);
  return m;
}
__name(edits, "edits");
function sourceImports(source) {
  const out = [];
  for (const row of logicalRows(scanPine(source))) if (row[0]?.text === "import") {
    const text = source.slice(row[0].start, row.at(-1).end), m = text.match(/^import\s+([A-Za-z_]\w*)\/([A-Za-z_]\w*)\/([1-9]\d*)\s+as\s+([A-Za-z_]\w*)\s*$/);
    if (!m) throw new ScriptError("LIBRARY_IMPORT", "Use import local/Name/1 as alias (local registry only)", row[0]);
    for (const s of [m[1], m[2], m[4]]) identifier(s, row[0]);
    const version = Number(m[3]);
    if (!Number.isSafeInteger(version)) throw new ScriptError("LIBRARY_VERSION", "Version must be a positive integer", row[0]);
    out.push({ namespace: m[1], name: m[2], version, alias: m[4], at: row[0], start: row[0].start, end: row.at(-1).end });
  }
  return out;
}
__name(sourceImports, "sourceImports");
function linkLibraries(source, libraries = []) {
  if (typeof source !== "string" || source.length > LIMITS.source) throw new ScriptError("LIMIT_SOURCE", "Source exceeds " + LIMITS.source + " characters; full source retained");
  if (!Array.isArray(libraries) || libraries.length > LIBRARY_LIMITS.versions) throw new ScriptError("LIMIT_LIBRARY_STORAGE", "At most128 local library versions");
  const records = /* @__PURE__ */ new Map();
  for (const r of libraries) {
    identifier(r.namespace);
    identifier(r.name);
    if (!Number.isSafeInteger(r.version) || r.version < 1 || typeof r.source !== "string" || r.source.length > LIMITS.source) throw new ScriptError("LIBRARY_DATA", "Invalid local library record");
    if (records.has(key(r))) throw new ScriptError("LIBRARY_VERSION", "Duplicate local library version");
    records.set(key(r), r);
  }
  const emitted = /* @__PURE__ */ new Map(), stack = [], imports = [], sources = [], identifiers = new Set([source, ...records.values()].flatMap((s) => scanPine(typeof s === "string" ? s : s.source).filter((t) => t.kind === "id").map((t) => t.text)));
  let bytes = 0, prefixId = 0;
  const freshPrefix = /* @__PURE__ */ __name(() => {
    let prefix;
    do {
      prefix = "__local_module" + prefixId++ + "_";
    } while ([...identifiers].some((n) => n.startsWith(prefix)));
    return prefix;
  }, "freshPrefix");
  function module(text, info, prefix = "", at = { line: 1, col: 1 }) {
    const changes = info ? [...info.edits] : [], tokens = scanPine(text), aliases = /* @__PURE__ */ new Map();
    for (const im of sourceImports(text)) {
      const id = key(im), entry = records.get(id);
      if (!entry) {
        const available = [...records.values()].filter((r) => r.namespace === im.namespace && r.name === im.name).map((r) => r.version).sort((a, b) => a - b);
        throw new ScriptError("LIBRARY_MISSING", "library " + id + " not found locally; available versions: " + (available.join(", ") || "none") + " — save it in the script editor first; no remote fetch", im.at);
      }
      if (stack.includes(id)) throw new ScriptError("LIBRARY_CYCLE", "Local library cycle: " + [...stack, id].join(" -> "), im.at);
      if (stack.length >= LIBRARY_LIMITS.depth) throw new ScriptError("LIMIT_LIBRARY_DEPTH", "Local library import depth exceeds " + LIBRARY_LIMITS.depth, im.at);
      let item = emitted.get(id);
      if (!item) {
        bytes += entry.source.length;
        if (bytes > LIBRARY_LIMITS.importedSource) throw new ScriptError("LIMIT_LIBRARY_SOURCE", "Imported source exceeds " + LIBRARY_LIMITS.importedSource + " characters", im.at);
        const meta2 = librarySource(entry.source);
        if (!meta2 || meta2.name !== entry.name) throw new ScriptError("LIBRARY_DATA", "Library name does not match saved version " + id, im.at);
        item = { prefix: freshPrefix(), meta: meta2, id };
        emitted.set(id, item);
        stack.push(id);
        const origin = info ? at : im.at;
        try {
          sources.push({ mapped: module(entry.source, meta2, item.prefix, origin), id, at: origin });
        } catch (e) {
          throw new ScriptError(e.code || "LIBRARY_COMPILE", id + ":" + e.line + ":" + e.col + " " + e.message, im.at);
        } finally {
          stack.pop();
        }
      }
      if (aliases.has(im.alias)) throw new ScriptError("LIBRARY_IMPORT", "Duplicate import alias " + im.alias, im.at);
      aliases.set(im.alias, item);
      imports.push({ id, alias: im.alias, exports: item.meta.exports });
      changes.push({ start: im.start, end: im.end, text: blank(text.slice(im.start, im.end)) });
    }
    const rows = logicalRows(tokens), fields = /* @__PURE__ */ new Set(), scopes = [];
    if (info) for (let k = 0; k < rows.length; k++) {
      let row = rows[k];
      if (row[0].col !== 1) continue;
      if (row[0].text === "export") row = row.slice(1);
      let end = k + 1;
      while (end < rows.length && rows[end][0].col > 1) end++;
      if (row[0]?.text === "type") for (let n = k + 1; n < end; n++) {
        const eq = rows[n].findIndex((t) => t.text === "="), field = eq < 0 ? rows[n].at(-1) : rows[n][eq - 1];
        if (field) fields.add(field.start);
      }
      const fn = row[0]?.text === "method" ? row[1] : row[0], call = fn && callArguments(row, row.indexOf(fn));
      if (row.some((t) => t.text === "=>") && call) {
        const locals = new Set(call.parts.map((p) => p.tokens.at(-1)?.text));
        for (let n = k + 1; n < end; n++) {
          const r = rows[n], at2 = ["var", "varip"].includes(r[0]?.text) ? 1 : 0;
          if (r[at2 + 1]?.text === "=") locals.add(r[at2].text);
        }
        scopes.push({ start: row.find((t) => t.text === "=>").end, end: end < rows.length ? rows[end][0].start : text.length, locals, params: call.parts.map((p) => p.tokens.at(-1)?.start) });
      }
    }
    const binding = new Set(info?.bindings || []), methodNames = new Set(info?.exports.filter((e) => e.kind === "method").map((e) => e.name) || []);
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      if (t.kind !== "id" || changes.some((e) => t.start >= e.start && t.start < e.end)) continue;
      if (aliases.has(t.text) && tokens[i - 1]?.text !== ".") {
        const item = aliases.get(t.text), member = tokens[i + 2];
        if (tokens[i + 1]?.text !== "." || !member) throw new ScriptError("LIBRARY_EXPORT", "Import alias must name an export", t);
        const e = item.meta.exports.find((e2) => e2.name === member.text);
        if (!e) throw new ScriptError("LIBRARY_EXPORT", "Unknown export " + t.text + "." + member.text + "; available exports: " + item.meta.exports.map((e2) => e2.name).join(", "), member);
        changes.push({ start: t.start, end: member.end, text: item.prefix + member.text });
        i += 2;
        continue;
      }
      if (binding.has(t.text) && !methodNames.has(t.text) && !fields.has(t.start) && !scopes.some((s) => s.params.includes(t.start) || t.start >= s.start && t.start < s.end && s.locals.has(t.text)) && tokens[i - 1]?.text !== "." && !(tokens[i + 1]?.text === "=" && ["(", ","].includes(tokens[i - 1]?.text))) changes.push({ start: t.start, end: t.end, text: prefix + t.text });
    }
    return edits(text, changes);
  }
  __name(module, "module");
  const meta = librarySource(source);
  let own = module(source, meta), prelude = sources.map((s) => s.mapped.text).join("\n"), linked = prelude + (prelude ? "\n" : "") + own.text;
  if (linked.length > LIMITS.source) throw new ScriptError("LIMIT_LIBRARY_SOURCE", "Combined script and libraries exceed " + LIMITS.source + " characters");
  const preLines = prelude ? prelude.split("\n").length : 0;
  return { source: linked, library: meta ? { name: meta.name, exports: meta.exports } : null, imports, preludeLines: preLines, remap(error) {
    if (error.line > preLines) {
      const loc = own.position(own.offset(error.line - preLines, error.col));
      return new ScriptError(error.code, error.message, loc);
    }
    let offset = 0;
    for (const part of sources) {
      const lines = part.mapped.text.split("\n").length;
      if (error.line <= offset + lines) {
        const loc = part.mapped.position(part.mapped.offset(error.line - offset, error.col));
        return new ScriptError(error.code, part.id + ":" + loc.line + ":" + loc.col + " " + error.message, part.at);
      }
      offset += lines;
    }
    return error;
  } };
}
__name(linkLibraries, "linkLibraries");
function createLocalLibraries({ storage, scope }) {
  const storageKey = /* @__PURE__ */ __name(() => "lumen.libraries.v1:" + scope(), "storageKey");
  let namespace = "", rows = [], highs = /* @__PURE__ */ new Map();
  const load = /* @__PURE__ */ __name(() => {
    if (namespace === storageKey()) return;
    namespace = storageKey();
    rows = [];
    highs = /* @__PURE__ */ new Map();
    try {
      const text = storage?.getItem(namespace);
      if (text && new TextEncoder().encode(text).length <= LIBRARY_LIMITS.storageBytes) {
        const data = JSON.parse(text);
        if (data.version === 1 && Array.isArray(data.highs)) for (const h of data.highs) {
          try {
            identifier(h.namespace);
            identifier(h.name);
            if (Number.isSafeInteger(h.version) && h.version > 0) highs.set(h.namespace + "/" + h.name, h.version);
          } catch {
          }
        }
        if (data.version === 1 && Array.isArray(data.rows)) for (const r of data.rows.slice(0, LIBRARY_LIMITS.versions)) {
          try {
            const meta = librarySource(r.source);
            identifier(r.namespace);
            if (meta && meta.name === r.name && Number.isSafeInteger(r.version) && r.version > 0 && !rows.some((x) => key(x) === key(r))) {
              rows.push({ namespace: r.namespace, name: r.name, version: r.version, source: r.source });
              const id = r.namespace + "/" + r.name;
              highs.set(id, Math.max(highs.get(id) || 0, r.version));
            }
          } catch {
          }
        }
      }
    } catch {
    }
  }, "load");
  const persist = /* @__PURE__ */ __name(() => {
    const text = JSON.stringify({ version: 1, rows, highs: [...highs].map(([id, version]) => ({ namespace: id.split("/")[0], name: id.split("/")[1], version })) });
    if (new TextEncoder().encode(text).length > LIBRARY_LIMITS.storageBytes) throw new ScriptError("LIMIT_LIBRARY_STORAGE", "Local libraries exceed2MiB");
    storage?.setItem(namespace, text);
  }, "persist");
  return { nextVersion(ns, name) {
    load();
    return (highs.get(ns + "/" + name) || 0) + 1;
  }, list() {
    load();
    return structuredClone(rows);
  }, save(source, { namespace: ns = "local", version } = {}) {
    load();
    identifier(ns);
    const meta = librarySource(source);
    if (!meta) throw new ScriptError("LIBRARY_HEADER", 'Declare library("Name") first');
    const previous = rows.filter((r) => r.namespace === ns && r.name === meta.name), latest = Math.max(highs.get(ns + "/" + meta.name) || 0, ...previous.map((r) => r.version));
    version ??= latest + 1;
    if (!Number.isSafeInteger(version) || version <= latest) throw new ScriptError("LIBRARY_VERSION", "Save a new monotonic integer version greater than " + latest);
    if (rows.length >= LIBRARY_LIMITS.versions) throw new ScriptError("LIMIT_LIBRARY_STORAGE", "At most128 locally saved versions per scope");
    const row = { namespace: ns, name: meta.name, version, source };
    const highKey = ns + "/" + meta.name, oldHigh = highs.get(highKey);
    highs.set(highKey, version);
    rows.push(row);
    try {
      persist();
    } catch (e) {
      rows.pop();
      oldHigh === void 0 ? highs.delete(highKey) : highs.set(highKey, oldHigh);
      throw e;
    }
    return structuredClone(row);
  }, remove(id, { force = false, dependents = [] } = {}) {
    load();
    if (dependents.length && !force) return { removed: false, dependents: [...dependents], warning: "Library has dependents; confirm deletion explicitly" };
    const i = rows.findIndex((r) => key(r) === id);
    if (i < 0) return { removed: false, dependents: [] };
    const old = rows.splice(i, 1)[0];
    try {
      persist();
    } catch (e) {
      rows.splice(i, 0, old);
      throw e;
    }
    return { removed: true, dependents: [...dependents] };
  } };
}
__name(createLocalLibraries, "createLocalLibraries");
function createLibraryUsers() {
  let userCache;
  return (records, scripts) => {
    const items = [...scripts.map((r) => ({ key: r.key, source: r.source })), ...records.map((r) => ({ key: "library:" + r.namespace + "/" + r.name + "/" + r.version, source: r.source }))];
    if (userCache && items.length === userCache.items.length && items.every((r, i) => r.key === userCache.items[i].key && r.source === userCache.items[i].source)) return userCache.users;
    const users = /* @__PURE__ */ new Map();
    for (const row of items) try {
      for (const ref of sourceImports(row.source)) {
        const id = ref.namespace + "/" + ref.name + "/" + ref.version;
        let set = users.get(id);
        if (!set) users.set(id, set = /* @__PURE__ */ new Set());
        set.add(row.key);
      }
    } catch {
    }
    const value = new Map([...users].map(([id, set]) => [id, [...set]]));
    userCache = { items, users: value };
    return value;
  };
}
__name(createLibraryUsers, "createLibraryUsers");

export {
  scanPine,
  mappedSource,
  callArguments,
  logicalRows,
  LIBRARY_LIMITS,
  librarySource,
  sourceImports,
  linkLibraries,
  createLocalLibraries,
  createLibraryUsers
};
