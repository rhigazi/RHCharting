/* Readable contributor build; production uses direct.mjs. */
import {
  callArguments,
  linkLibraries,
  logicalRows,
  mappedSource,
  scanPine
} from "./direct-dev-chunk-K4DB5UHV.mjs";
import {
  LIMITS,
  MATH,
  ScriptError,
  TA,
  compileScript
} from "./direct-dev-chunk-X7KJZFVQ.mjs";
import {
  createIndicatorRunner,
  isBuiltinIndicator
} from "./direct-dev-chunk-3WPHGCQA.mjs";
import "./direct-dev-chunk-MQWSE4YL.mjs";
import {
  __name
} from "./direct-dev-chunk-XDJNM3OZ.mjs";

// src/pine-structure-source.mjs
function structureSource(m) {
  const tokens = scanPine(m.text), rows = logicalRows(tokens), types = [], typeRanges = [], methods = [], edits = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (row[0]?.text === "type" && row[1]?.kind === "id") {
      types.push(row[1].text);
      let j = i + 1;
      while (j < rows.length && rows[j][0].col > row[0].col) j++;
      typeRanges.push([row[0].start, j < rows.length ? rows[j][0].start : m.text.length]);
    }
  }
  const typeText = /* @__PURE__ */ __name((t) => t.map((x) => x.text).join(""), "typeText");
  for (const row of rows) if (row[0]?.text === "method" && row[1]?.kind === "id") {
    const call = callArguments(row, 1), first = call?.parts[0]?.tokens;
    if (!first || first.length < 2) continue;
    const type = typeText(first.slice(0, -1)), name = row[1].text, fn = "__method_" + name + "_" + methods.length;
    methods.push({ name, type, fn, params: call.parts.map((p) => ({ name: p.tokens.at(-1).text, type: typeText(p.tokens.slice(0, -1)) })) });
    if (first.at(-1).text === "self") {
      const begin = row[0].start, index = rows.indexOf(row);
      let end = index + 1;
      while (end < rows.length && rows[end][0].col > row[0].col) end++;
      const until = end < rows.length ? rows[end][0].start : m.text.length;
      for (let k = 0; k < tokens.length; k++) if (tokens[k].start >= begin && tokens[k].start < until && tokens[k].text === "self" && tokens[k - 1]?.text !== ".") edits.push({ start: tokens[k].start, end: tokens[k].end, text: "__receiver_" + methods.length });
    }
    edits.push({ start: row[0].start, end: row[1].start, text: "" }, { start: row[1].start, end: row[1].end, text: fn });
  }
  m.apply(edits);
  return { types, methods, typeRanges };
}
__name(structureSource, "structureSource");

// src/pine-containers.mjs
var containerCalls = [...["new", "put", "get", "contains", "remove", "size", "clear", "keys", "values", "copy", "put_all"].map((k) => "map." + k), ...["new", "get", "set", "rows", "columns", "add_row", "add_col", "remove_row", "remove_col", "row", "col", "fill", "copy", "transpose", "sum", "avg", "min", "max", "mult", "det"].map((k) => "matrix." + k)];
var containerArities = { "map.new": [0, 2], "matrix.new": [0, 4], ...Object.fromEntries(["put", "get", "contains", "remove", "size", "clear", "keys", "values", "copy", "put_all"].map((k) => ["map." + k, k === "put" ? [3, 3] : ["get", "contains", "remove", "put_all"].includes(k) ? [2, 2] : [1, 1]])), ...Object.fromEntries(["get", "set", "rows", "columns", "add_row", "add_col", "remove_row", "remove_col", "row", "col", "fill", "copy", "transpose", "sum", "avg", "min", "max", "mult", "det"].map((k) => ["matrix." + k, k === "get" ? [3, 3] : k === "set" ? [4, 4] : ["add_row", "add_col"].includes(k) ? [1, 3] : k === "fill" ? [2, 6] : ["remove_row", "remove_col", "row", "col", "sum", "mult"].includes(k) ? [2, 2] : [1, 1]])) };
function createContainers(h) {
  const refs = /* @__PURE__ */ new WeakMap(), { makeArray, arrayValues, valid, allocate, step, error, reference } = h;
  const record = /* @__PURE__ */ __name((kind, value, n) => {
    const ref = reference(kind, n);
    refs.set(ref, { kind, ...value });
    return ref;
  }, "record"), get = /* @__PURE__ */ __name((ref, kind, n) => {
    const value = refs.get(ref);
    if (!value || value.kind !== kind) error("Expected " + kind + " reference", n);
    return value;
  }, "get"), integer = /* @__PURE__ */ __name((v, n, max = 1e5) => {
    if (!Number.isSafeInteger(v) || v < 0 || v > max) error("Index/dimension must be integer0…" + max, n);
    return v;
  }, "integer"), numeric = /* @__PURE__ */ __name((v, n) => {
    if (typeof v !== "number") error("Numeric matrix required", n);
    return v;
  }, "numeric"), index = /* @__PURE__ */ __name((v, limit, n) => {
    integer(v, n);
    if (v >= limit) error("Matrix index out of range", n, "MATRIX_BOUNDS");
    return v;
  }, "index");
  const matrix = /* @__PURE__ */ __name((type, rows, cols, values, n) => {
    if (rows * cols !== values.length || values.length > 1e5) error("Matrix exceeds100000 elements", n, "LIMIT_MATRIX");
    allocate(values.length, n);
    return record("matrix", { type, rows, cols, values }, n);
  }, "matrix");
  function map(method, n, arg) {
    if (method === "new") {
      const keyType = arg(0, "string"), type = arg(1, "float");
      if (!["int", "float", "bool", "string", "color"].includes(keyType)) error("Map keys must have primitive type", n);
      h.checkType(type, n);
      return record("map", { keyType, type, values: /* @__PURE__ */ new Map() }, n);
    }
    const m = get(arg(0), "map", n), v = m.values, key = /* @__PURE__ */ __name(() => {
      const k = valid(m.keyType, arg(1), n);
      if (typeof k === "number" && !Number.isFinite(k)) error("Map keys cannot be na", n);
      return k;
    }, "key");
    if (method === "size") return v.size;
    if (method === "clear") {
      step(n, v.size);
      v.clear();
      return NaN;
    }
    if (method === "get") return v.has(key()) ? v.get(key()) : NaN;
    if (method === "contains") return v.has(key());
    if (method === "remove") {
      const k = key(), old = v.get(k);
      v.delete(k);
      return old ?? NaN;
    }
    const put = /* @__PURE__ */ __name((k, value) => {
      valid(m.keyType, k, n);
      valid(m.type, value, n);
      if (!v.has(k)) {
        if (v.size >= 1e5) error("Map exceeds100000 entries", n, "LIMIT_MAP");
        allocate(2, n);
      }
      step(n);
      v.set(k, value);
    }, "put");
    if (method === "put") {
      put(key(), arg(2));
      return NaN;
    }
    if (method === "put_all") {
      const b = get(arg(1), "map", n);
      if (b.keyType !== m.keyType || b.type !== m.type) error("Map types must match", n);
      for (const [k, value] of [...b.values]) put(k, value);
      return NaN;
    }
    if (method === "keys" || method === "values") return makeArray(method === "keys" ? m.keyType : m.type, [...method === "keys" ? v.keys() : v.values()], n);
    if (method === "copy") {
      allocate(v.size * 2, n);
      return record("map", { keyType: m.keyType, type: m.type, values: new Map(v) }, n);
    }
    error("Unknown map method", n);
  }
  __name(map, "map");
  function mat(method, n, arg) {
    if (method === "new") {
      const typed = typeof arg(0) === "string", offset = typed ? 1 : 0, type = typed ? arg(0) : "float", rows = integer(arg(offset, 0), n, 1e3), cols = integer(arg(offset + 1, 0), n, 1e3), value = valid(type, arg(offset + 2, NaN), n);
      h.checkType(type, n);
      if (rows * cols > 1e5) error("Matrix exceeds100000 elements", n, "LIMIT_MATRIX");
      return matrix(type, rows, cols, new Array(rows * cols).fill(value), n);
    }
    const m = get(arg(0), "matrix", n), v = m.values, at = /* @__PURE__ */ __name((r, c) => index(r, m.rows, n) * m.cols + index(c, m.cols, n), "at");
    if (method === "rows") return m.rows;
    if (method === "columns") return m.cols;
    if (method === "get") return v[at(arg(1), arg(2))];
    if (method === "set") {
      v[at(arg(1), arg(2))] = valid(m.type, arg(3), n);
      return NaN;
    }
    if (method === "fill") {
      const value = valid(m.type, arg(1), n), a = integer(arg(2, 0), n, m.rows), b = integer(arg(3, m.rows), n, m.rows), c = integer(arg(4, 0), n, m.cols), d = integer(arg(5, m.cols), n, m.cols);
      if (a > b || c > d) error("Invalid fill range", n);
      for (let r = a; r < b; r++) for (let col = c; col < d; col++) {
        step(n);
        v[r * m.cols + col] = value;
      }
      return NaN;
    }
    if (method === "row" || method === "col") {
      const row = method === "row", idx = index(arg(1), row ? m.rows : m.cols, n), values = [];
      for (let j = 0; j < (row ? m.cols : m.rows); j++) {
        step(n);
        values.push(v[row ? idx * m.cols + j : j * m.cols + idx]);
      }
      return makeArray(m.type, values, n);
    }
    if (method === "copy") return matrix(m.type, m.rows, m.cols, v.slice(), n);
    if (method === "transpose") {
      const values = [];
      for (let c = 0; c < m.cols; c++) for (let r = 0; r < m.rows; r++) {
        step(n);
        values.push(v[r * m.cols + c]);
      }
      return matrix(m.type, m.cols, m.rows, values, n);
    }
    if (["add_row", "add_col", "remove_row", "remove_col"].includes(method)) {
      const row = method.endsWith("row"), add = method.startsWith("add"), limit = row ? m.rows : m.cols, idx = add ? integer(arg(1, limit), n, limit) : index(arg(1), limit, n), other = row ? m.cols : m.rows;
      let values;
      if (add) {
        const a = arg(2, NaN);
        values = Number.isNaN(a) ? new Array(other).fill(NaN) : arrayValues(a, n).slice();
        if (!other) {
          if (row) m.cols = values.length;
          else m.rows = values.length;
        }
        if (values.length !== (row ? m.cols : m.rows)) error("Added row/column has wrong length", n);
        values.forEach((x) => valid(m.type, x, n));
      }
      const rows = m.rows + (row ? add ? 1 : -1 : 0), cols = m.cols + (!row ? add ? 1 : -1 : 0);
      if (rows > 1e3 || cols > 1e3 || rows * cols > 1e5) error("Matrix dimension cap exceeded", n, "LIMIT_MATRIX");
      const next = [], removed = [];
      if (add) {
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
          step(n);
          next.push(row ? r === idx ? values[c] : v[(r - (r > idx ? 1 : 0)) * m.cols + c] : c === idx ? values[r] : v[r * m.cols + c - (c > idx ? 1 : 0)]);
        }
      } else {
        for (let r = 0; r < m.rows; r++) for (let c = 0; c < m.cols; c++) {
          step(n);
          (row ? r === idx : c === idx ? true : false) ? removed.push(v[r * m.cols + c]) : next.push(v[r * m.cols + c]);
        }
      }
      allocate(next.length, n);
      m.rows = rows;
      m.cols = cols;
      m.values = next;
      return add ? NaN : makeArray(m.type, removed, n);
    }
    if (["avg", "min", "max"].includes(method)) {
      step(n, v.length);
      v.forEach((x) => numeric(x, n));
      const finite = v.filter(Number.isFinite);
      if (!finite.length) return NaN;
      return method === "avg" ? finite.reduce((a, b) => a + b, 0) / finite.length : finite.reduce((a, b) => method === "min" ? Math.min(a, b) : Math.max(a, b));
    }
    if (method === "sum" || method === "mult") {
      const second = arg(1), b = refs.get(second), values = [];
      v.forEach((x) => numeric(x, n));
      if (b) {
        if (b.kind !== "matrix") error("Expected matrix or scalar", n);
        b.values.forEach((x) => numeric(x, n));
        if (method === "sum") {
          if (m.rows !== b.rows || m.cols !== b.cols) error("Matrix sum dimensions differ", n);
          for (let k = 0; k < v.length; k++) {
            step(n);
            values.push(v[k] + b.values[k]);
          }
          return matrix("float", m.rows, m.cols, values, n);
        }
        if (m.cols !== b.rows) error("Matrix multiplication dimensions differ", n);
        if (m.rows * b.cols > 1e5) error("Matrix result too large", n, "LIMIT_MATRIX");
        for (let r = 0; r < m.rows; r++) for (let c = 0; c < b.cols; c++) {
          let total = 0;
          for (let k = 0; k < m.cols; k++) {
            step(n);
            total += v[r * m.cols + k] * b.values[k * b.cols + c];
          }
          values.push(total);
        }
        return matrix("float", m.rows, b.cols, values, n);
      }
      numeric(second, n);
      for (const x of v) {
        step(n);
        values.push(method === "sum" ? x + second : x * second);
      }
      return matrix("float", m.rows, m.cols, values, n);
    }
    if (method === "det") {
      if (m.rows !== m.cols || m.rows > 8) error("det requires square matrix of size1…8", n);
      if (!m.rows) return NaN;
      const a = v.map((x) => numeric(x, n));
      let result = 1;
      for (let col = 0; col < m.cols; col++) {
        let pivot = col;
        for (let r = col + 1; r < m.rows; r++) {
          step(n);
          if (Math.abs(a[r * m.cols + col]) > Math.abs(a[pivot * m.cols + col])) pivot = r;
        }
        const p = a[pivot * m.cols + col];
        if (!Number.isFinite(p)) return NaN;
        if (p === 0) return 0;
        if (pivot !== col) {
          for (let c = col; c < m.cols; c++) {
            const k = col * m.cols + c, j = pivot * m.cols + c;
            [a[k], a[j]] = [a[j], a[k]];
          }
          result = -result;
        }
        result *= a[col * m.cols + col];
        for (let r = col + 1; r < m.rows; r++) {
          const f = a[r * m.cols + col] / a[col * m.cols + col];
          for (let c = col + 1; c < m.cols; c++) {
            step(n);
            a[r * m.cols + c] -= f * a[col * m.cols + c];
          }
        }
      }
      return result;
    }
    error("Unknown matrix method", n);
  }
  __name(mat, "mat");
  return { kind: /* @__PURE__ */ __name((ref) => refs.get(ref)?.kind, "kind"), signature(ref) {
    const r = refs.get(ref);
    return r ? r.kind + "<" + (r.kind === "map" ? r.keyType + "," : "") + r.type + ">" : void 0;
  }, call(n, h2) {
    const [kind, method] = n.name.split(".");
    return kind === "map" ? map(method, n, h2.arg) : mat(method, n, h2.arg);
  } };
}
__name(createContainers, "createContainers");

// src/pine-udt.mjs
function createUDTs(program, h) {
  const instances = /* @__PURE__ */ new WeakMap(), { error, allocate, reference, valid } = h;
  return { kind: /* @__PURE__ */ __name((ref) => instances.get(ref)?.type, "kind"), owns: /* @__PURE__ */ __name((ref) => instances.has(ref), "owns"), construct(n, i, path, value, arg, opt) {
    const name = n.name.slice(0, -4), def = program.types.get(name);
    if (!def) error("Unknown user type " + name, n);
    if (n.args.length > def.fields.length) error("Too many constructor arguments for " + name, n);
    const positional = n.args.map((_, k) => arg(k)), named = new Map(Object.keys(n.named).map((k) => [k, opt(k)])), fields = /* @__PURE__ */ new Map();
    for (const [k, f] of def.fields.entries()) {
      if (n.args[k] && Object.hasOwn(n.named, f.name)) error("Duplicate constructor argument " + f.name, n);
      fields.set(f.name, valid(f.fieldType, Object.hasOwn(n.named, f.name) ? named.get(f.name) : n.args[k] ? positional[k] : value(f.value, i, path), n));
    }
    allocate(fields.size, n);
    const ref = reference(name, n);
    instances.set(ref, { type: name, fields });
    return ref;
  }, get(ref, key, n) {
    const o = instances.get(ref);
    if (!o || !o.fields.has(key)) error("Field " + key + " needs a non-na UDT with that declared field", n, "UDT_FIELD");
    return o.fields.get(key);
  }, set(ref, key, value, n) {
    const o = instances.get(ref), field = o && program.types.get(o.type).fields.find((f) => f.name === key);
    if (!field) error("Unknown/unset UDT field " + key, n, "UDT_FIELD");
    o.fields.set(key, valid(field.fieldType, value, n));
    return value;
  }, copy(ref, n) {
    const o = instances.get(ref);
    if (!o) error("Expected UDT reference", n);
    allocate(o.fields.size, n);
    const copy = reference(o.type, n);
    instances.set(copy, { type: o.type, fields: new Map(o.fields) });
    return copy;
  } };
}
__name(createUDTs, "createUDTs");

// src/pine-collections.mjs
var COLLECTION_LIMITS = Object.freeze({ arraySize: 1e5, elements: 2e5, objects: 500, tables: 4, cells: 100 });
var arrayMethods = "from get set push pop unshift shift insert remove size clear slice concat copy sort reverse includes indexof sum avg min max stdev first last median".split(" ");
var kinds = ["float", "int", "bool", "string", "color", "line", "label", "box"];
var setters = { label: "xy x y text color textcolor style size tooltip", line: "xy1 xy2 x1 x2 y1 y2 color width style extend", box: "lefttop rightbottom left right top bottom bgcolor border_color border_width border_style text text_color extend" };
var getters = { label: "x y text", line: "x1 x2 y1 y2 price", box: "left right top bottom" };
var collectionCalls = [...kinds.map((k) => "array.new_" + k), ...arrayMethods.map((k) => "array." + k), ...Object.keys(setters).flatMap((k) => [k + ".new", k + ".delete", k + ".all", ...setters[k].split(" ").map((m) => k + ".set_" + m), ...getters[k].split(" ").map((m) => k + ".get_" + m)]), "table.new", "table.cell", "table.cell_set_text", "table.cell_set_bgcolor", "table.set_bgcolor", "table.delete"];
var collectionConstants = [["order.ascending", "ascending"], ["order.descending", "descending"], ...["bar_index", "bar_time"].map((k) => ["xloc." + k, k]), ...["price", "abovebar", "belowbar"].map((k) => ["yloc." + k, k]), ...["none", "left", "right", "both"].map((k) => ["extend." + k, k]), ...["solid", "dashed", "dotted", "arrow_left", "arrow_right", "arrow_both"].map((k) => ["line.style_" + k, k]), ...["up", "down", "left", "right", "none", "circle", "square", "diamond"].map((k) => ["label.style_label_" + k, k]), ...["none", "circle", "square", "diamond"].map((k) => ["label.style_" + k, k]), ...["top_left", "top_center", "top_right", "middle_left", "middle_center", "middle_right", "bottom_left", "bottom_center", "bottom_right"].map((k) => ["position." + k, k])];
var collectionArguments = { ...Object.fromEntries(collectionCalls.map((k) => [k, []])), ...Object.fromEntries(kinds.map((k) => ["array.new_" + k, ["size", "initial_value"]])), "label.new": ["x", "y", "text", "xloc", "yloc", "color", "style", "textcolor", "size", "tooltip"], "line.new": ["x1", "y1", "x2", "y2", "xloc", "extend", "color", "style", "width"], "box.new": ["left", "top", "right", "bottom", "xloc", "extend", "border_color", "border_width", "border_style", "bgcolor", "text", "text_color"], "table.new": ["position", "columns", "rows", "bgcolor", "border_width", "border_color"], "table.cell": ["text", "width", "height", "text_color", "text_size", "bgcolor"] };
var collectionArities = { ...Object.fromEntries(kinds.map((k) => ["array.new_" + k, [0, 2]])), "array.from": [0, 128], ...Object.fromEntries(arrayMethods.filter((k) => k !== "from").map((k) => ["array." + k, ["get", "includes", "indexof", "concat", "push", "unshift"].includes(k) ? [2, 2] : ["set", "insert"].includes(k) ? [3, 3] : k === "slice" ? [2, 3] : ["sort", "stdev"].includes(k) ? [1, 2] : k === "remove" ? [2, 2] : [1, 1]])), ...Object.fromEntries(Object.keys(setters).flatMap((k) => [[k + ".new", [0, k === "label" ? 10 : k === "line" ? 9 : 12]], [k + ".all", [0, 0]], [k + ".delete", [1, 1]], ...setters[k].split(" ").map((m) => [k + ".set_" + m, [["xy", "xy1", "xy2", "lefttop", "rightbottom"].includes(m) ? 3 : 2, ["xy", "xy1", "xy2", "lefttop", "rightbottom"].includes(m) ? 3 : 2]]), ...getters[k].split(" ").map((m) => [k + ".get_" + m, [m === "price" ? 2 : 1, m === "price" ? 2 : 1]])])), "table.new": [0, 6], "table.cell": [3, 11], "table.cell_set_text": [4, 4], "table.cell_set_bgcolor": [4, 4], "table.set_bgcolor": [2, 2], "table.delete": [1, 1] };
function createCollections(program, data, fail, charge, budget) {
  budget.references = budget.references || 0;
  const arrays = /* @__PURE__ */ new WeakMap(), readonlyArrays = /* @__PURE__ */ new WeakSet(), objects = /* @__PURE__ */ new WeakMap(), lists = { label: [], line: [], box: [], table: [] }, visits = /* @__PURE__ */ new Map();
  let sequence = 0;
  const objectId = /* @__PURE__ */ __name((kind, n, i, path) => {
    const key = kind + ":" + path + ":" + n.id + ":" + i, count = visits.get(key) || 0;
    visits.set(key, count + 1);
    return key + ":" + count;
  }, "objectId");
  const error = /* @__PURE__ */ __name((message, n, code = "COLLECTION") => fail(code, message, n), "error"), step = /* @__PURE__ */ __name((n, count = 1) => {
    for (let i = 0; i < count; i++) charge(n);
  }, "step"), plain = /* @__PURE__ */ __name((v) => typeof v === "number" || typeof v === "boolean" || typeof v === "string", "plain"), text = /* @__PURE__ */ __name((v, n) => {
    if (typeof v !== "string" || v.length > 256) error("Expected text of at most256 characters", n);
    return v;
  }, "text"), color = /* @__PURE__ */ __name((v, n) => {
    if (typeof v !== "string" || !/^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/i.test(v)) error("Expected an RGB/RGBA color", n);
    return v;
  }, "color"), number = /* @__PURE__ */ __name((v, n) => {
    if (typeof v !== "number") error("Expected number", n);
    return v;
  }, "number"), int = /* @__PURE__ */ __name((v, n, max = COLLECTION_LIMITS.arraySize) => {
    if (!Number.isSafeInteger(v) || v < 0 || v > max) error("Expected integer0…" + max, n);
    return v;
  }, "int");
  function allocate(count, n) {
    if (count > COLLECTION_LIMITS.arraySize) error("Array size exceeds100000", n, "LIMIT_ARRAY");
    budget.elements = (budget.elements || 0) + count;
    if (budget.elements > COLLECTION_LIMITS.elements) error("Total array element budget exceeds200000", n, "LIMIT_ARRAY");
    step(n, count);
  }
  __name(allocate, "allocate");
  function valid(type, v, n) {
    if (program.types?.has(type)) {
      if (Number.isNaN(v)) return v;
      if (udts.kind(v) !== type) error("Expected " + type + " UDT reference", n);
      return v;
    }
    if (/^(array|map|matrix)</.test(type)) {
      if (Number.isNaN(v)) return v;
      const kind = type.slice(0, type.indexOf("<"));
      if (kindOf(v) !== kind) error("Expected " + type + " reference", n);
      if (kind === "array" && arrays.get(v).type !== type.slice(6, -1)) error("Array element type differs", n);
      if (kind !== "array" && containers.signature(v) !== type) error("Container type differs from " + type, n);
      return v;
    }
    if (Number.isNaN(v)) return v;
    if (type === "any") {
      if (!plain(v) && !objects.has(v) && !arrays.has(v) && !containers.kind(v) && !udts.owns(v)) error("Invalid array value", n);
      return v;
    }
    if (["line", "label", "box"].includes(type)) {
      if (objects.get(v)?.kind !== type) error("Expected " + type + " id", n);
    } else if (type === "color") color(v, n);
    else if (typeof v !== (type === "float" || type === "int" ? "number" : type === "bool" ? "boolean" : "string") || type === "int" && !Number.isInteger(v)) error("Incorrect " + type + " array element", n);
    if (typeof v === "string") text(v, n);
    return v;
  }
  __name(valid, "valid");
  function make(type, values, n) {
    allocate(values.length, n);
    const ref = reference("array", n);
    arrays.set(ref, { type, values });
    return ref;
  }
  __name(make, "make");
  const arr = /* @__PURE__ */ __name((v, n) => {
    const a = arrays.get(v);
    if (!a) error("Expected an array reference", n);
    return a;
  }, "arr"), index = /* @__PURE__ */ __name((a, v, n, append = false) => {
    const k = int(v, n);
    if (k >= a.values.length + (append ? 1 : 0)) error("Array index out of range: " + k, n, "ARRAY_BOUNDS");
    return k;
  }, "index");
  function array(name, n, arg) {
    if (name.startsWith("new_")) {
      const type = name.slice(4), size = int(arg(0, 0), n);
      if (size > COLLECTION_LIMITS.arraySize) error("Array too large", n, "LIMIT_ARRAY");
      const initial = valid(type, arg(1, NaN), n);
      return make(type, new Array(size).fill(initial), n);
    }
    if (name === "from") {
      const values = n.args.map((_, k) => valid("any", arg(k), n)), types = values.filter((x) => !Number.isNaN(x)).map((v2) => typeof v2 === "number" ? "float" : typeof v2 === "string" ? "string" : typeof v2 === "boolean" ? "bool" : kindOf(v2)), type = types.length && types.every((t) => t === types[0]) ? types[0] : "any";
      return make(type, values, n);
    }
    const a = arr(arg(0), n), v = a.values;
    if (readonlyArrays.has(arg(0)) && ["set", "clear", "push", "unshift", "insert", "pop", "shift", "remove", "concat", "reverse", "sort"].includes(name)) return name === "concat" ? arg(0) : NaN;
    if (name === "size") return v.length;
    if (name === "get") return v[index(a, arg(1), n)];
    if (name === "set") {
      v[index(a, arg(1), n)] = valid(a.type, arg(2), n);
      return NaN;
    }
    if (name === "clear") {
      v.length = 0;
      return NaN;
    }
    if (name === "push" || name === "unshift" || name === "insert") {
      if (v.length >= COLLECTION_LIMITS.arraySize) error("Array size exceeds100000", n, "LIMIT_ARRAY");
      const at = name === "insert" ? index(a, arg(1), n, true) : name === "push" ? v.length : 0, item = valid(a.type, arg(name === "insert" ? 2 : 1), n);
      allocate(1, n);
      step(n, v.length - at);
      v.splice(at, 0, item);
      return NaN;
    }
    if (["pop", "shift", "remove", "first", "last"].includes(name)) {
      if (!v.length) error("Cannot access an empty array", n, "ARRAY_BOUNDS");
      if (name === "first") return v[0];
      if (name === "last") return v.at(-1);
      const at = name === "remove" ? index(a, arg(1), n) : name === "pop" ? v.length - 1 : 0;
      step(n, v.length - at);
      return v.splice(at, 1)[0];
    }
    if (name === "copy") return make(a.type, v.slice(), n);
    if (name === "slice") {
      const from = int(arg(1, 0), n), to = int(arg(2, v.length), n);
      if (from > to || to > v.length) error("Invalid array slice range", n, "ARRAY_BOUNDS");
      return make(a.type, v.slice(from, to), n);
    }
    if (name === "concat") {
      const b = arr(arg(1), n);
      if (a.type !== b.type && a.type !== "any") error("Incompatible array types", n);
      if (v.length + b.values.length > COLLECTION_LIMITS.arraySize) error("Array size exceeds100000", n, "LIMIT_ARRAY");
      allocate(b.values.length, n);
      const appended = b.values.slice();
      for (const value of appended) v.push(valid(a.type, value, n));
      return arg(0);
    }
    step(n, v.length);
    if (name === "reverse") {
      v.reverse();
      return NaN;
    }
    if (name === "sort") {
      const order = arg(1, "ascending");
      if (!["ascending", "descending"].includes(order) || v.some((x) => !["number", "string"].includes(typeof x))) error("Sort expects numbers or strings and order constant", n);
      step(n, Math.ceil(v.length * Math.log2(Math.max(1, v.length))));
      v.sort((x, y) => (x < y ? -1 : x > y ? 1 : 0) * (order === "ascending" ? 1 : -1));
      return NaN;
    }
    if (name === "includes" || name === "indexof") return name === "includes" ? v.includes(arg(1)) : v.indexOf(arg(1));
    const finite = v.filter((x) => typeof x === "number" && Number.isFinite(x));
    if (finite.length !== v.filter((x) => !Number.isNaN(x)).length) error("Numeric array operation needs numbers", n);
    if (!finite.length) return NaN;
    const sum = finite.reduce((a2, b) => a2 + b, 0), avg = sum / finite.length;
    if (name === "sum") return sum;
    if (name === "avg") return avg;
    if (name === "min") return finite.reduce((a2, b) => Math.min(a2, b), Infinity);
    if (name === "max") return finite.reduce((a2, b) => Math.max(a2, b), -Infinity);
    if (name === "median") {
      step(n, Math.ceil(v.length * Math.log2(Math.max(1, v.length))));
      finite.sort((a2, b) => a2 - b);
      return (finite[Math.floor((finite.length - 1) / 2)] + finite[Math.floor(finite.length / 2)]) / 2;
    }
    if (name === "stdev") {
      const biased = arg(1, true);
      if (typeof biased !== "boolean") error("biased must be boolean", n);
      return Math.sqrt(finite.reduce((s, x) => s + (x - avg) ** 2, 0) / (finite.length - (biased ? 0 : 1)));
    }
    error("Unknown array operation", n);
  }
  __name(array, "array");
  function reference(kind, n) {
    if (++budget.references > 1e4) error("At most10000 allocated references per run", n, "LIMIT_REFERENCES");
    return Object.freeze({ reference: kind, id: ++sequence });
  }
  __name(reference, "reference");
  function checkType(type, n, depth = 0) {
    if (typeof type !== "string" || type.length > 128 || depth > 8) error("Invalid/nested type", n);
    const generic = /^(array|map|matrix)<(.+)>$/.exec(type);
    if (generic) {
      const parts = [];
      let at = 0, level = 0;
      for (let i = 0; i <= generic[2].length; i++) {
        const c = generic[2][i];
        if (c === "<") level++;
        if (c === ">") level--;
        if (i === generic[2].length || c === "," && level === 0) {
          parts.push(generic[2].slice(at, i));
          at = i + 1;
        }
      }
      if (parts.length !== (generic[1] === "map" ? 2 : 1)) error("Invalid generic type " + type, n);
      for (const part of parts) checkType(part, n, depth + 1);
      if (generic[1] === "map" && !["float", "int", "bool", "string", "color"].includes(parts[0])) error("Map key type must be primitive", n);
      return;
    }
    if (![...program.types?.keys() || [], ...kinds, "any", "map", "matrix"].includes(type)) error("Unknown/unsafe type " + type, n);
  }
  __name(checkType, "checkType");
  const udts = createUDTs(program, { error, allocate, reference, valid }), containers = createContainers({ makeArray: make, arrayValues: /* @__PURE__ */ __name((ref, n) => arr(ref, n).values, "arrayValues"), valid, allocate, step, error, reference, checkType });
  for (const def of program.types?.values() || []) for (const f of def.fields) checkType(f.fieldType, f);
  const kindOf = /* @__PURE__ */ __name((ref) => arrays.has(ref) ? "array" : containers.kind(ref) || udts.kind(ref) || objects.get(ref)?.kind || (typeof ref === "string" ? "string" : typeof ref === "number" ? Number.isInteger(ref) ? "int" : "float" : typeof ref === "boolean" ? "bool" : void 0), "kindOf");
  const caps = {};
  for (const k of ["label", "line", "box"]) {
    const node = program.body.find((n) => n.value?.name === "indicator" || n.value?.name === "strategy")?.value;
    const plural = k === "box" ? "boxes" : k + "s", x = node?.named["max_" + plural + "_count"];
    const c = x ? x.type === "literal" ? x.value : NaN : 50;
    if (!Number.isInteger(c) || c < 1 || c > 500) error("max_" + plural + "_count must be1…500", x || program.body[0]);
    caps[k] = c;
  }
  function object(ref, kind, n) {
    const o = objects.get(ref);
    if (!o || o.kind !== kind) error("Expected " + kind + " id", n);
    return o;
  }
  __name(object, "object");
  function fields(kind, fields2, n) {
    const out = {};
    for (const [key, v] of Object.entries(fields2)) {
      if (["text", "tooltip"].includes(key)) out[key] = text(v, n);
      else if (["color", "textcolor", "bgcolor", "border_color", "text_color"].includes(key)) out[key] = Number.isNaN(v) ? "#00000000" : color(v, n);
      else if (["x", "x1", "x2", "y", "y1", "y2", "left", "right", "top", "bottom"].includes(key)) {
        out[key] = number(v, n);
        if (Number.isFinite(v) && Math.abs(v) > 1e16) error("Coordinate out of range", n);
      } else if (["width", "border_width"].includes(key)) {
        if (!Number.isInteger(v) || v < 0 || v > 8) error("Width must be0…8", n);
        out[key] = v;
      } else if (key === "xloc") {
        if (!["bar_index", "bar_time"].includes(v)) error("Invalid xloc", n);
        out[key] = v;
      } else if (key === "yloc") {
        if (!["price", "abovebar", "belowbar"].includes(v)) error("Invalid yloc", n);
        out[key] = v;
      } else if (key === "extend") {
        if (!["none", "left", "right", "both"].includes(v)) error("Invalid extend", n);
        out[key] = v;
      } else if (key === "style" || key === "border_style") {
        if (!(kind === "label" ? ["up", "down", "left", "right", "none", "circle", "square", "diamond"] : ["solid", "dashed", "dotted", "arrow_left", "arrow_right", "arrow_both"]).includes(v)) error("Invalid object style", n);
        out[key] = v;
      } else if (key === "size") {
        if (!["tiny", "small", "normal", "large", "huge", "auto"].includes(v)) error("Invalid size", n);
        out[key] = v;
      }
    }
    return out;
  }
  __name(fields, "fields");
  function drawing(kind, method, n, arg, opt, i, path) {
    if (method === "all") return make(kind, lists[kind].filter((o2) => !o2.deleted).map((o2) => o2.ref), n);
    if (method === "new") {
      const keys = kind === "label" ? ["x", "y", "text", "xloc", "yloc", "color", "style", "textcolor", "size", "tooltip"] : kind === "line" ? ["x1", "y1", "x2", "y2", "xloc", "extend", "color", "style", "width"] : ["left", "top", "right", "bottom", "border_color", "border_width", "border_style", "extend", "xloc", "bgcolor", "text", "text_color"];
      const defaults = kind === "label" ? { x: NaN, y: NaN, text: "", xloc: "bar_index", yloc: "price", color: "#2962ff", style: "down", textcolor: "#ffffff", size: "small", tooltip: "" } : kind === "line" ? { x1: NaN, y1: NaN, x2: NaN, y2: NaN, xloc: "bar_index", extend: "none", color: "#2962ff", style: "solid", width: 1 } : { left: NaN, top: NaN, right: NaN, bottom: NaN, xloc: "bar_index", extend: "none", border_color: "#2962ff", border_width: 1, border_style: "solid", bgcolor: "#2962ff22", text: "", text_color: "#ffffff" };
      const values = { ...defaults };
      keys.forEach((k2, j) => values[k2] = opt(k2, arg(j, defaults[k2])));
      const ref2 = Object.freeze({ reference: kind, id: objectId(kind, n, i, path) }), o2 = { kind, id: ref2.id, created: i, deleted: false, ...fields(kind, values, n) };
      o2.ref = ref2;
      objects.set(ref2, o2);
      lists[kind].push(o2);
      if (lists[kind].length > caps[kind]) lists[kind].shift().deleted = true;
      return ref2;
    }
    const ref = arg(0);
    if (Number.isNaN(ref)) return NaN;
    const o = object(ref, kind, n);
    if (method === "delete") {
      o.deleted = true;
      const at = lists[kind].indexOf(o);
      if (at >= 0) lists[kind].splice(at, 1);
      return NaN;
    }
    if (method.startsWith("get_")) {
      const k2 = method.slice(4);
      if (k2 === "price") {
        if (o.xloc !== "bar_index") error("line.get_price requires xloc.bar_index", n);
        return o.x2 === o.x1 ? NaN : o.y1 + (o.y2 - o.y1) * (number(arg(1), n) - o.x1) / (o.x2 - o.x1);
      }
      return o[k2];
    }
    const k = method.slice(4), pair = { xy: ["x", "y"], xy1: ["x1", "y1"], xy2: ["x2", "y2"], lefttop: ["left", "top"], rightbottom: ["right", "bottom"] }[k], changes = pair ? Object.fromEntries(pair.map((key, j) => [key, arg(j + 1)])) : { [k]: arg(1) };
    Object.assign(o, fields(kind, changes, n));
    return NaN;
  }
  __name(drawing, "drawing");
  function table(method, n, arg, opt, i, path) {
    if (method === "new") {
      if (lists.table.length >= COLLECTION_LIMITS.tables) error("At most4 tables", n, "LIMIT_OBJECTS");
      const position = opt("position", arg(0)), columns = int(opt("columns", arg(1)), n, 10), rows = int(opt("rows", arg(2)), n, 10);
      if (!columns || !rows || columns * rows > 100 || !collectionConstants.some(([k2, v]) => k2.startsWith("position.") && v === position)) error("Invalid table position/dimensions (max100 cells)", n);
      allocate(columns * rows, n);
      const ref = Object.freeze({ reference: "table", id: objectId("table", n, i, path) }), o2 = { kind: "table", id: ref.id, position, columns, rows, bgcolor: color(opt("bgcolor", arg(3, "#101319dd")), n), cells: [], created: i };
      objects.set(ref, o2);
      o2.ref = ref;
      lists.table.push(o2);
      return ref;
    }
    const o = object(arg(0), "table", n);
    if (method === "delete") {
      const at = lists.table.indexOf(o);
      if (at >= 0) lists.table.splice(at, 1);
      return NaN;
    }
    if (method === "set_bgcolor") {
      o.bgcolor = color(arg(1), n);
      return NaN;
    }
    const col = int(arg(1), n, o.columns - 1), row = int(arg(2), n, o.rows - 1), k = row * o.columns + col;
    if (method === "cell_set_text" || method === "cell_set_bgcolor") {
      if (!o.cells[k]) o.cells[k] = {};
      if (method === "cell_set_text") o.cells[k].text = text(arg(3), n);
      else o.cells[k].bgcolor = color(arg(3), n);
      return NaN;
    }
    o.cells[k] = { text: text(opt("text", arg(3, "")), n), color: color(opt("text_color", "#ffffff"), n), bgcolor: color(opt("bgcolor", o.bgcolor), n) };
    return NaN;
  }
  __name(table, "table");
  return { encode(value, n) {
    if (plain(value)) return value;
    const a = arr(value, n);
    if (!["float", "int", "bool", "string", "color", "any"].includes(a.type) || a.values.some((v) => !plain(v))) error("varip accepts only primitive arrays", n);
    step(n, a.values.length);
    return { arrayType: a.type, values: a.values.slice() };
  }, thaw(value, n) {
    if (!readonlyArrays.has(value)) return value;
    const a = arr(value, n);
    return make(a.type, a.values.slice(), n);
  }, decode(value, n, readonly = false) {
    if (plain(value)) return typeof value === "string" ? text(value, n) : value;
    if (!value || !kinds.includes(value.arrayType) && value.arrayType !== "any" || !Array.isArray(value.values) || value.values.length > 1e5) error("Invalid varip snapshot", n);
    const ref = make(value.arrayType, value.values.map((v) => valid(value.arrayType, v, n)), n);
    if (readonly) readonlyArrays.add(ref);
    return ref;
  }, kindOf, checkType, validateType: /* @__PURE__ */ __name((type, value, n) => {
    checkType(type, n);
    return valid(type, value, n);
  }, "validateType"), owns: /* @__PURE__ */ __name((ref) => arrays.has(ref) || !!containers.kind(ref) || udts.owns(ref) || objects.has(ref), "owns"), fieldGet: udts.get, fieldSet: udts.set, construct: udts.construct, copyUDT: udts.copy, has: /* @__PURE__ */ __name((name) => collectionCalls.includes(name) || containerCalls.includes(name) || name.startsWith("array.new_") && program.types?.has(name.slice(10)), "has"), call(n, i, h) {
    if (containerCalls.includes(n.name)) return containers.call(n, h);
    const [kind, method] = n.name.split(".");
    return kind === "array" ? array(method, n, (k, fallback) => method.startsWith("new_") ? h.opt(k === 0 ? "size" : "initial_value", h.arg(k, fallback)) : h.arg(k, fallback)) : kind === "table" ? table(method, n, h.arg, h.opt, i, h.path) : drawing(kind, method, n, h.arg, h.opt, i, h.path);
  }, values: /* @__PURE__ */ __name((ref, n) => arr(ref, n).values, "values"), make: /* @__PURE__ */ __name((values, n) => make("string", values, n), "make"), snapshot() {
    return Object.values(lists).flat().filter((o) => !o.deleted).map(({ ref, deleted, ...o }) => ({ ...o, ...o.kind === "label" && o.yloc !== "price" ? { anchorPrice: (() => {
      let index2 = o.x;
      if (o.xloc === "bar_time") {
        let l = 0, r = data.length;
        while (l < r) {
          const mid = l + r >>> 1;
          if (data.times[mid] < o.x) l = mid + 1;
          else r = mid;
        }
        index2 = l;
      }
      return Number.isInteger(index2) && index2 >= 0 && index2 < data.length ? data.bars[index2 * 5 + (o.yloc === "abovebar" ? 1 : 2)] : NaN;
    })() } : {}, ...o.cells ? { cells: o.cells.map((c) => c ? { ...c } : null) } : {} }));
  } };
}
__name(createCollections, "createCollections");

// src/pine-extras.mjs
var extraNames = ["color.new", "pine.tr", "math.round_to_mintick", "math.random", ...["contains", "startswith", "endswith", "length", "upper", "lower", "replace", "split"].map((k) => "str." + k), ...["r", "g", "b", "t"].map((k) => "color." + k), ...["ema", "macd", "highestbars", "lowestbars", "correlation", "swma", "alma", "bbw", "kc"].map((k) => "pine." + k)];
var extraConstants = [["math.pi", Math.PI], ["math.e", Math.E], ["math.phi", (1 + Math.sqrt(5)) / 2], ...["mintick", "percent", "volume"].map((k) => ["format." + k, k]), ["size.huge", "huge"], ["size.auto", "auto"]];
var extraArity = { "color.new": [2, 2], "pine.tr": [0, 1], "math.random": [0, 3], "math.round_to_mintick": [1, 1], ...Object.fromEntries(["r", "g", "b", "t"].map((k) => ["color." + k, [1, 1]])), ...Object.fromEntries(["contains", "startswith", "endswith", "split"].map((k) => ["str." + k, [2, 2]])), ...Object.fromEntries(["length", "upper", "lower"].map((k) => ["str." + k, [1, 1]])), "str.replace": [3, 4], "pine.ema": [2, 2], "pine.macd": [4, 4], "pine.highestbars": [2, 2], "pine.lowestbars": [2, 2], "pine.correlation": [3, 3], "pine.swma": [1, 1], "pine.alma": [4, 5], "pine.bbw": [3, 3], "pine.kc": [3, 4] };
function pineFormat(v, format, tick, fail, n) {
  if (!["number", "boolean", "string"].includes(typeof v) || typeof format !== "string") fail("FORMAT", "Only primitive formatting is supported", n);
  if (typeof v !== "number" || !format) return String(v);
  if (!Number.isFinite(v)) return "NaN";
  if (format === "mintick") {
    const digits = Math.min(8, Math.max(0, String(tick).includes("e-") ? Number(String(tick).split("e-")[1]) : (String(tick).split(".")[1] || "").length));
    return (Math.round(v / tick) * tick).toFixed(digits);
  }
  if (format === "percent") return v.toFixed(2) + "%";
  if (format === "volume") {
    const divisor = Math.abs(v) >= 1e9 ? 1e9 : Math.abs(v) >= 1e6 ? 1e6 : Math.abs(v) >= 1e3 ? 1e3 : 1;
    return (v / divisor).toFixed(2).replace(/\.?0+$/, "") + { 1: "", 1e3: "K", 1e6: "M", 1e9: "B" }[divisor];
  }
  if (!/^#(?:\.[#0]{1,8})?$/.test(format)) fail("FORMAT", "Use # or #.## or format.mintick/percent/volume", n);
  return v.toFixed(format.includes(".") ? format.length - 2 : 0);
}
__name(pineFormat, "pineFormat");
function extraCall(n, i, path, h) {
  const { arg, read, value, integer, charge, states, fail, data } = h, key = "extras:" + path + ":" + n.id, name = n.name;
  let s = states.get(key);
  if (!s) {
    if (name.startsWith("pine.")) {
      h.budget.ta.add(h.context + ":" + key);
      if (h.budget.ta.size > 32) fail("LIMIT_TA", "Too many combined TA instances", n);
    }
    s = { last: -1, values: [], ema: /* @__PURE__ */ new Map() };
    states.set(key, s);
  }
  const num = /* @__PURE__ */ __name((x) => {
    if (typeof x !== "number") fail("TYPE", "Expected number", n);
    return x;
  }, "num"), txt = /* @__PURE__ */ __name((x) => {
    if (typeof x !== "string" || x.length > 256) fail("LIMIT_STRING", "Expected text up to256 characters", n);
    return x;
  }, "txt"), source = /* @__PURE__ */ __name((j, k = 0) => num(value(n.args[k], j, path)), "source"), count = /* @__PURE__ */ __name((k) => integer(k, n, 2e3, 1), "count"), window = /* @__PURE__ */ __name((length2, k = 0) => {
    const a = [];
    for (let j = i - length2 + 1; j <= i; j++) {
      charge(n);
      a.push(j < 0 ? NaN : source(j, k));
    }
    return a;
  }, "window");
  if (name === "pine.tr") {
    const handle = arg(0, true);
    if (typeof handle !== "boolean") fail("ARGUMENT", "tr handle_na must be boolean", n);
    const prior = read("close", i - 1);
    return Number.isFinite(prior) ? Math.max(read("high", i) - read("low", i), Math.abs(read("high", i) - prior), Math.abs(read("low", i) - prior)) : handle ? read("high", i) - read("low", i) : NaN;
  }
  if (name === "color.new") {
    const c = arg(0), alpha = num(arg(1));
    if (typeof c !== "string" || !/^#[a-f0-9]{6}(?:[a-f0-9]{2})?$/i.test(c) || !Number.isFinite(alpha) || alpha < 0 || alpha > 100) fail("COLOR", "Expected RGB/RGBA and transparency0…100", n);
    return c.slice(0, 7) + Math.round(255 * (1 - alpha / 100)).toString(16).padStart(2, "0");
  }
  if (name.startsWith("str.")) {
    const x = txt(arg(0)), method = name.slice(4);
    if (method === "length") return x.length;
    if (method === "upper") return txt(x.toUpperCase());
    if (method === "lower") return txt(x.toLowerCase());
    const y = txt(arg(1));
    if (method === "contains") return x.includes(y);
    if (method === "startswith") return x.startsWith(y);
    if (method === "endswith") return x.endsWith(y);
    if (method === "split") return h.collections.make(x.split(y), n);
    const z = txt(arg(2)), occurrence = integer(arg(3, 0), n, 2e3), parts = x.split(y);
    if (!y) fail("ARGUMENT", "Empty replace target unsupported", n);
    if (occurrence >= parts.length - 1) return x;
    let result = parts[0];
    for (let k = 1; k < parts.length; k++) result += (k === occurrence + 1 ? z : y) + parts[k];
    return txt(result);
  }
  if (name.startsWith("color.")) {
    const c = arg(0);
    if (typeof c !== "string" || !/^#[a-f0-9]{6}(?:[a-f0-9]{2})?$/i.test(c)) fail("COLOR", "Expected RGB/RGBA", n);
    const k = name.slice(6);
    return k === "t" ? 100 * (1 - (c.length === 9 ? parseInt(c.slice(7), 16) : 255) / 255) : parseInt(c.slice({ r: 1, g: 3, b: 5 }[k], { r: 3, g: 5, b: 7 }[k]), 16);
  }
  if (name === "math.round_to_mintick") {
    const tick = data.tickSize || 0.01;
    return Math.round(num(arg(0)) / tick) * tick;
  }
  if (name === "math.random") {
    const low = num(arg(0, 0)), high = num(arg(1, 1)), seed = arg(2, 42);
    if (!Number.isFinite(low) || !Number.isFinite(high) || high < low || !Number.isSafeInteger(seed)) fail("ARGUMENT", "Random needs finite min≤max and integer seed", n);
    if (s.seed !== void 0 && s.seed !== seed) fail("ARGUMENT", "Random seed must remain constant", n);
    s.seed = seed;
    for (let j = s.last + 1; j <= i; j++) {
      charge(n);
      s.random = (s.random ?? seed) * 1664525 + 1013904223 >>> 0;
      s.values[j] = s.random / 4294967296;
    }
    s.last = Math.max(i, s.last);
    return low + s.values[i] * (high - low);
  }
  const ema = /* @__PURE__ */ __name((id, j, v2, length2) => {
    let state = s.ema.get(id);
    if (!state) {
      state = { last: -1, values: [] };
      s.ema.set(id, state);
    }
    if (j <= state.last) return state.values[j];
    const prior = state.values[j - 1], out = Number.isFinite(v2) ? Number.isFinite(prior) ? prior + 2 / (length2 + 1) * (v2 - prior) : v2 : prior ?? NaN;
    state.last = j;
    state.values[j] = out;
    return out;
  }, "ema");
  if (name === "pine.ema" || name === "pine.macd" || name === "pine.kc") {
    const len = count(arg(1)), slow = name === "pine.macd" ? count(arg(2)) : 0, signal = name === "pine.macd" ? count(arg(3)) : 0, mult = name === "pine.kc" ? num(arg(2)) : 0;
    for (let j = s.last + 1; j <= i; j++) {
      charge(n);
      const x = source(j), a = ema("fast", j, x, len);
      if (name === "pine.ema") s.values[j] = a;
      else if (name === "pine.macd") {
        const m = a - ema("slow", j, x, slow), sig = ema("signal", j, m, signal);
        s.values[j] = [m, sig, m - sig];
      } else {
        const use = arg(3, true);
        if (typeof use !== "boolean") fail("ARGUMENT", "useTrueRange must be bool", n);
        const span = use ? j ? Math.max(read("high", j) - read("low", j), Math.abs(read("high", j) - read("close", j - 1)), Math.abs(read("low", j) - read("close", j - 1))) : read("high", j) - read("low", j) : read("high", j) - read("low", j), d = ema("span", j, span, len) * mult;
        s.values[j] = [a, a + d, a - d];
      }
    }
    s.last = Math.max(i, s.last);
    return s.values[i];
  }
  if (name === "pine.swma") {
    const v2 = window(4);
    return v2[0] / 6 + v2[1] / 3 + v2[2] / 3 + v2[3] / 6;
  }
  const length = count(arg(name === "pine.correlation" ? 2 : 1)), v = window(length);
  if (v.some((x) => !Number.isFinite(x))) return NaN;
  if (name === "pine.highestbars" || name === "pine.lowestbars") {
    let at = v.length - 1;
    for (let k = v.length - 2; k >= 0; k--) if (name === "pine.highestbars" ? v[k] > v[at] : v[k] < v[at]) at = k;
    return at - (v.length - 1);
  }
  const mean = v.reduce((a, b) => a + b, 0) / length;
  if (name === "pine.correlation") {
    const b = window(length, 1);
    if (b.some((x) => !Number.isFinite(x))) return NaN;
    const bm = b.reduce((a, b2) => a + b2, 0) / length, den = Math.sqrt(v.reduce((s2, x) => s2 + (x - mean) ** 2, 0) * b.reduce((s2, x) => s2 + (x - bm) ** 2, 0));
    return den ? v.reduce((s2, x, k) => s2 + (x - mean) * (b[k] - bm), 0) / den : NaN;
  }
  if (name === "pine.bbw") return mean ? 2 * num(arg(2)) * Math.sqrt(v.reduce((s2, x) => s2 + (x - mean) ** 2, 0) / length) / mean : NaN;
  if (name === "pine.alma") {
    const offset = num(arg(2)), sigma = num(arg(3)), floor = arg(4, false);
    if (!Number.isFinite(offset) || !Number.isFinite(sigma) || sigma <= 0 || typeof floor !== "boolean") fail("ARGUMENT", "Invalid ALMA offset/sigma/floor", n);
    const m = floor ? Math.floor(offset * (length - 1)) : offset * (length - 1), st = length / sigma;
    let sum = 0, weights = 0;
    v.forEach((x, k) => {
      const w = Math.exp(-((k - m) ** 2) / (2 * st * st));
      sum += w * x;
      weights += w;
    });
    return sum / weights;
  }
  fail("CALL", "Unknown compatibility helper", n);
}
__name(extraCall, "extraCall");

// src/pine-runtime.mjs
var names = ["pine.round", "fixnan", "math.log10", "color.rgb", "color.from_gradient", "str.tostring", "str.format", ...["cum", "sum", "variance", "median", "percentrank", "linreg", "stdev", "dmi", "sar"].map((n) => "pine." + n), ...["isfirst", "islast", "ishistory", "isrealtime", "isconfirmed"].map((n) => "pine.barstate_" + n), ...["ticker", "mintick", "pointvalue"].map((n) => "pine.syminfo_" + n), ...["period", "multiplier", "isintraday", "isdaily", "isweekly"].map((n) => "pine.timeframe_" + n)];
var pineRuntime = { create: createCollections, calls: [...names, ...extraNames, ...collectionCalls, ...containerCalls, "input.color"], accepts: /* @__PURE__ */ __name((name) => names.includes(name) || extraNames.includes(name) || collectionCalls.includes(name) || containerCalls.includes(name) || name.startsWith("array.new_"), "accepts"), call(n, i, path, h) {
  if (h.collections?.has(n.name)) {
    const args = /* @__PURE__ */ new Map(), opts = /* @__PURE__ */ new Map(), arg2 = /* @__PURE__ */ __name((k, fallback = NaN) => {
      if (!n.args[k]) return fallback;
      if (!args.has(k)) args.set(k, h.arg(k));
      return args.get(k);
    }, "arg"), opt = /* @__PURE__ */ __name((k, fallback) => {
      if (!n.named[k]) return fallback;
      if (!opts.has(k)) opts.set(k, h.opt(k));
      return opts.get(k);
    }, "opt");
    return h.collections.call(n, i, { ...h, arg: arg2, opt });
  }
  if (extraNames.includes(n.name)) return extraCall(n, i, path, h);
  const { data, arg, value, read, charge, integer, constant, states, fail } = h, name = n.name, key = "compat:" + path + ":" + n.id;
  let s = states.get(key);
  if (!s) {
    if (name === "fixnan" || /^pine\.(?:cum|sum|variance|median|percentrank|linreg|stdev|dmi|sar)$/.test(name)) {
      h.budget.ta.add(h.context + ":" + key);
      if (h.budget.ta.size > 32) fail("LIMIT_TA", "Too many combined TA/helper instances", n);
    }
    s = { last: -1, values: [] };
    states.set(key, s);
  }
  const number = /* @__PURE__ */ __name((x) => {
    if (typeof x !== "number") fail("TYPE", "Expected a number", n);
    return x;
  }, "number"), source = /* @__PURE__ */ __name((j) => number(value(n.args[0], j, path)), "source"), bounded = /* @__PURE__ */ __name((x) => {
    if (typeof x !== "string" || x.length > 256) fail("LIMIT_STRING", "String result exceeds256 characters", n);
    return x;
  }, "bounded");
  if (name === "pine.round") {
    const x = number(arg(0)), p = integer(arg(1), n, 8);
    return Math.round(x * 10 ** p) / 10 ** p;
  }
  if (name === "math.log10") return Math.log10(number(arg(0)));
  if (name.startsWith("pine.barstate_")) {
    const state = name.slice(14);
    return state === "isfirst" ? i === 0 : state === "islast" ? i === data.length - 1 : state === "isrealtime" ? false : state === "isconfirmed" ? i < data.length - 1 : true;
  }
  if (name.startsWith("pine.syminfo_")) {
    const k = name.slice(13);
    return k === "ticker" ? data.symbol || "" : k === "mintick" ? data.tickSize || 0.01 : 1;
  }
  if (name.startsWith("pine.timeframe_")) {
    const ms = data.intervalMs || (data.length > 1 ? data.times[1] - data.times[0] : 6e4), k = name.slice(15);
    return k === "period" ? ms >= 6048e5 && ms % 6048e5 === 0 ? ms === 6048e5 ? "W" : ms / 6048e5 + "W" : ms >= 864e5 && ms % 864e5 === 0 ? ms / 864e5 === 1 ? "D" : ms / 864e5 + "D" : String(ms / 6e4) : k === "multiplier" ? ms >= 6048e5 && ms % 6048e5 === 0 ? ms / 6048e5 : ms >= 864e5 ? ms / 864e5 : ms / 6e4 : k === "isintraday" ? ms < 864e5 : k === "isdaily" ? ms === 864e5 : ms === 6048e5;
  }
  if (name === "color.rgb") {
    const a = [0, 1, 2].map((k) => number(arg(k)));
    if (a.some((x) => !Number.isFinite(x) || x < 0 || x > 255)) fail("COLOR", "RGB components must be0…255", n);
    const alpha = number(arg(3, 0));
    if (!Number.isFinite(alpha) || alpha < 0 || alpha > 100) fail("COLOR", "Transparency must be0…100", n);
    return "#" + a.map((x) => Math.round(x).toString(16).padStart(2, "0")).join("") + (alpha ? Math.round(255 * (1 - alpha / 100)).toString(16).padStart(2, "0") : "");
  }
  if (name === "color.from_gradient") {
    const x = number(arg(0)), low = number(arg(1)), high = number(arg(2)), a = arg(3), b = arg(4);
    if (![low, high].every(Number.isFinite) || high <= low || ![a, b].every((c) => typeof c === "string" && /^#[a-f0-9]{6}$/i.test(c))) fail("COLOR", "Gradient needs numeric low<high and two RGB colors", n);
    const t = Math.max(0, Math.min(1, (x - low) / (high - low)));
    return "#" + [1, 3, 5].map((k) => Math.round(parseInt(a.slice(k, k + 2), 16) * (1 - t) + parseInt(b.slice(k, k + 2), 16) * t).toString(16).padStart(2, "0")).join("");
  }
  if (name === "str.tostring") return bounded(pineFormat(arg(0), arg(1, ""), data.tickSize || 0.01, fail, n));
  if (name === "str.format") {
    const template = arg(0);
    if (typeof template !== "string") fail("TYPE", "Format must be text", n);
    return bounded(template.replace(/\{(\d{1,2})(?:,number,([^{}]+))?\}/g, (_, key2, format) => pineFormat(arg(Number(key2) + 1), format || "", data.tickSize || 0.01, fail, n)));
  }
  if (name === "fixnan" || name === "pine.cum") {
    for (let j = s.last + 1; j <= i; j++) {
      charge(n);
      const v = source(j);
      s.values[j] = name === "fixnan" ? Number.isFinite(v) ? v : s.values[j - 1] ?? NaN : (s.values[j - 1] ?? 0) + (Number.isFinite(v) ? v : 0);
    }
    s.last = Math.max(s.last, i);
    return s.values[i];
  }
  if (name === "pine.dmi" || name === "pine.sar") {
    const id = name === "pine.dmi" ? "ADX" : "SAR", a = arg(0), b = arg(1), params = id === "ADX" ? { period: integer(a, n, 2e3, 1) } : { acceleration: a, maximum: arg(2) };
    if (id === "ADX" && b !== a) fail("ARGUMENT", "DMI currently requires equal DI length and ADX smoothing; use matching lengths", n);
    if (id === "SAR" && a !== b) fail("ARGUMENT", "SAR currently requires equal start/increment", n);
    if (!isBuiltinIndicator(id)) fail("TA_BUILTIN", "Required built-in unavailable: " + id, n);
    if (!s.runner) {
      s.runner = createIndicatorRunner(id, params);
      s.params = JSON.stringify(params);
    } else if (s.params !== JSON.stringify(params)) fail("ARGUMENT", "Parameters must stay constant", n);
    if (i > s.last) {
      for (let j = s.last + 1; j <= i; j++) charge(n);
      s.runner.setData({ bars: data.bars, length: i + 1, time: /* @__PURE__ */ __name((j) => data.times[j], "time"), intervalMs: data.intervalMs }, Math.max(0, s.last));
      s.out = s.runner.get();
      s.last = i;
    }
    return id === "ADX" ? [s.out.plus[i], s.out.minus[i], s.out.adx[i]] : s.out.value[i];
  }
  const length = integer(arg(1), n, 2e3, 1), vals = [];
  if (i < length - 1) return NaN;
  for (let j = i - length + 1; j <= i; j++) {
    charge(n);
    vals.push(source(j));
  }
  if (vals.some((v) => !Number.isFinite(v))) return NaN;
  const sum = vals.reduce((a, b) => a + b, 0), mean = sum / length;
  if (name === "pine.sum") return sum;
  if (name === "pine.median") {
    vals.sort((a, b) => a - b);
    return (vals[Math.floor((length - 1) / 2)] + vals[Math.floor(length / 2)]) / 2;
  }
  if (name === "pine.percentrank") return 100 * vals.filter((x) => x <= vals.at(-1)).length / length;
  if (name === "pine.linreg") {
    const offset = integer(arg(2, 0), n, 2e3), xm = (length - 1) / 2, den = length * (length * length - 1) / 12, slope = den ? vals.reduce((s2, y, k) => s2 + (k - xm) * (y - mean), 0) / den : 0;
    return mean + slope * (length - 1 - offset - xm);
  }
  if (name === "pine.variance" || name === "pine.stdev") {
    const biased = arg(2, true);
    if (typeof biased !== "boolean") fail("TYPE", "biased must be boolean", n);
    const d = length - (biased ? 0 : 1), variance = d > 0 ? vals.reduce((s2, x) => s2 + (x - mean) ** 2, 0) / d : NaN;
    return name === "pine.stdev" ? Math.sqrt(variance) : variance;
  }
  fail("CALL", "Unsupported compatibility runtime call", n);
} };
var pineExtensions = { taCalls: [...extraNames.filter((n) => n.startsWith("pine.")), ...names.filter((n) => n === "fixnan" || /^pine\.(?:cum|sum|variance|median|percentrank|linreg|stdev|dmi|sar)$/.test(n))], calls: pineRuntime.calls, objectCalls: true, constants: [...collectionConstants, ...extraConstants, ["color.lime", "#00e676"], ["color.teal", "#00897b"], ["color.silver", "#b2b5be"], ["color.maroon", "#880e4f"], ["color.navy", "#1a237e"], ["color.olive", "#827717"], ["color.fuchsia", "#e040fb"], ["color.yellow", "#fdd835"]], arguments: { ...Object.fromEntries([...names, ...extraNames].map((name) => [name, []])), ...collectionArguments, ...Object.fromEntries(containerCalls.map((k) => [k, []])), indicator: ["overlay", "max_labels_count", "max_lines_count", "max_boxes_count"], strategy: ["overlay", "initial_capital", "default_qty_type", "default_qty_value", "commission_type", "commission_value", "pyramiding", "max_labels_count", "max_lines_count", "max_boxes_count"] }, arities: { ...extraArity, ...collectionArities, ...containerArities, "pine.round": [2, 2], fixnan: [1, 1], "math.log10": [1, 1], "color.rgb": [3, 4], "color.from_gradient": [5, 5], "str.tostring": [1, 2], "str.format": [1, 16], "pine.cum": [1, 1], "pine.sum": [2, 2], "pine.variance": [2, 3], "pine.stdev": [2, 3], "pine.median": [2, 2], "pine.percentrank": [2, 2], "pine.linreg": [2, 3], "pine.dmi": [2, 2], "pine.sar": [3, 3], ...Object.fromEntries(names.filter((n) => /pine\.(?:barstate|syminfo|timeframe)_/.test(n)).map((n) => [n, [0, 0]])) } };

// src/pine-compat.mjs
var danger = new Set("constructor prototype __proto__ this globalThis window document self parent fetch eval Function Object Reflect Proxy WebAssembly Worker toString valueOf".split(" "));
var objectNamespaces = /* @__PURE__ */ new Set(["polyline", "chart"]);
var mappedHelpers = /* @__PURE__ */ new Set(["cum", "sum", "variance", "median", "percentrank", "linreg", "stdev", "dmi", "sar", "ema", "macd", "highestbars", "lowestbars", "correlation", "swma", "alma", "bbw", "kc", "tr"]);
var hasCall = /* @__PURE__ */ __name((name) => pineRuntime.calls.includes(name), "hasCall");
var qualified = /* @__PURE__ */ __name((tokens, i) => {
  let name = tokens[i].text, k = i;
  while (tokens[k + 1]?.text === "." && tokens[k + 2]?.kind === "id") {
    name += "." + tokens[k + 2].text;
    k += 2;
  }
  return { name, last: k };
}, "qualified");
var suggestion = /* @__PURE__ */ __name((name) => /^(?:line|label|box|table)\./.test(name) ? name + " → use plotshape(), plot(), hline() or the host drawing API." : name.startsWith("array.") ? "Use a series variable or ta.* function instead of arrays." : "Use the documented compatible subset; this construct cannot run.", "suggestion");
function prepare(source) {
  const report = { mode: "pine-compat", supported: false, partial: false, canRun: false, unsupported: [], infos: [] }, original = source, m = mappedSource(typeof source === "string" && source.length <= LIMITS.source ? source : "");
  const entry = /* @__PURE__ */ __name((token, message, severity = "info", suggestion2 = "Mapped without changing the stored source.", code = "PINE_MAP") => {
    const at = token.start !== void 0 ? m.position(token.start) : token;
    return { ...at, code, message, severity, snippet: typeof source === "string" ? source.length > LIMITS.source ? source.slice(0, 240) : (source.split("\n")[at.line - 1] || "").trim().slice(0, 240) : "", suggestion: suggestion2 };
  }, "entry");
  const info = /* @__PURE__ */ __name((token, message, severity = "info", hint) => report.infos.push(entry(token, message, severity, hint)), "info");
  const problem = /* @__PURE__ */ __name((token, message, severity = "error", hint, code) => report.unsupported.push(entry(token, message, severity, hint || suggestion(message), code || "PINE_UNSUPPORTED")), "problem");
  if (typeof source !== "string" || source.length > LIMITS.source) {
    problem({ line: 1, col: 1 }, "Source exceeds " + LIMITS.source + " characters or is not text; full source retained.", "error", "Shorten the script explicitly; the editor never truncates.", "LIMIT_SOURCE");
    return { report, m };
  }
  let tokens, structure;
  try {
    structure = structureSource(m);
    tokens = scanPine(m.text);
  } catch (e) {
    problem(e, e.message, "error", "Fix the indicated source text.", e.code);
    return { report, m };
  }
  const rows = logicalRows(tokens), groups = [];
  let group;
  for (const row of rows) {
    const first = row.find((t) => t.text !== "\n");
    if (!first) continue;
    if (!group || first.col === 1) {
      group = { tokens: [], start: first.start, end: row.at(-1).end, defs: /* @__PURE__ */ new Set(), bad: [] };
      groups.push(group);
    }
    group.tokens.push(...row);
    group.end = row.at(-1).end;
  }
  for (const g of groups) {
    const t = g.tokens;
    if (t[0]?.text === "[") {
      for (let k = 1; k < t.length && t[k].text !== "]"; k++) if (t[k].kind === "id") g.defs.add(t[k].text);
    }
    for (let i = 0; i < t.length; i++) {
      if (t[i].text === "[") {
        let end = i + 1, depth2 = 1;
        for (; end < t.length; end++) {
          if (t[end].text === "[") depth2++;
          if (t[end].text === "]" && !--depth2) break;
        }
        if (t[end + 1]?.text === "=") {
          for (let k = i + 1; k < end; k++) if (t[k].kind === "id") g.defs.add(t[k].text);
        }
      }
      if (t[i].kind !== "id") continue;
      const { name, last } = qualified(t, i);
      if (danger.has(t[i].text)) {
        g.bad.push({ token: t[i], name: "Forbidden sandbox identifier " + t[i].text, fatal: true });
      }
      if (["import", "library", "export"].includes(t[i].text)) g.bad.push({ token: t[i], name: ["import", "library", "export"].includes(t[i].text) ? "Local library/import resolution is not implemented; no remote fetch — inline definitions instead (" + t[i].text + ")" : "Unsupported " + t[i].text, fatal: true });
      if (name.startsWith("ta.") && !(/* @__PURE__ */ new Set([...TA, ...mappedHelpers])).has(name.slice(3)) || name.startsWith("math.") && ![...MATH, "log10"].includes(name.slice(5)) && !hasCall(name) && !pineExtensions.constants.some(([k]) => k === name) || name.startsWith("input.") && !["int", "float", "bool", "string", "color", "source", "timeframe", "symbol"].includes(name.slice(6)) || name.startsWith("str.") && !hasCall(name)) g.bad.push({ token: t[i], name, fatal: false });
      if (objectNamespaces.has(t[i].text) && t[i + 1]?.text === "." || /^(array|line|label|box|table)\./.test(name) && !hasCall(name) && !pineExtensions.constants.some(([k]) => k === name) && name !== "array.new" && !structure.types.some((t2) => name === "array.new_" + t2) || name === "barcolor") g.bad.push({ token: t[i], name, fatal: false });
      if (["=", ":="].includes(t[i + 1]?.text) && t[i - 1]?.text !== ".") g.defs.add(t[i].text);
      if (t[last + 1]?.text === "(") {
        const call = callArguments(t, last);
        if (call && t[call.end + 1]?.text === "=>") g.defs.add(name);
      }
      if (i === 0 && t[i].text === "[") {
        for (let k = i + 1; k < t.length && t[k].text !== "]"; k++) if (t[k].kind === "id") g.defs.add(t[k].text);
      }
    }
  }
  for (const g of groups) g.bad = g.bad.filter((b, i, all) => all.findIndex((x) => x.token.start === b.token.start && x.name === b.name) === i);
  const tainted = /* @__PURE__ */ new Map();
  for (const g of groups) if (g.bad.length) for (const name of g.defs) tainted.set(name, g.bad[0].name);
  let changed = true;
  while (changed) {
    changed = false;
    for (const g of groups) {
      const dependency = g.tokens.find((t) => t.kind === "id" && tainted.has(t.text) && !g.defs.has(t.text));
      if (dependency && !g.dependency) {
        g.dependency = { token: dependency, name: tainted.get(dependency.text) };
        for (const name of g.defs) if (!tainted.has(name)) {
          tainted.set(name, g.dependency.name);
          changed = true;
        }
      }
    }
  }
  const used = /* @__PURE__ */ new Set();
  for (const g of groups) if (g.dependency) {
    for (const t of g.tokens) if (tainted.has(t.text)) used.add(t.text);
  }
  const removals = [];
  for (const g of groups) {
    if (g.dependency) problem(g.dependency.token, "Depends on unsupported " + g.dependency.name, "error", "Remove this dependency or replace the unsupported producer.", "PINE_DEPENDENCY");
    if (!g.bad.length) continue;
    const required = [...g.defs].some((name) => used.has(name)) || g.bad.length && g.tokens.some((t) => ["plot", "hline", "fill", "plotshape", "plotchar", "alert", "alertcondition", "strategy"].includes(t.text));
    for (const bad of g.bad) problem(bad.token, bad.name, bad.fatal || required ? "error" : "warning", suggestion(bad.name), bad.name.startsWith("Forbidden sandbox identifier") ? "FORBIDDEN" : void 0);
    if (!required && !g.bad.some((b) => b.fatal)) removals.push({ start: g.start, end: g.end, text: m.text.slice(g.start, g.end).replace(/[^\n]/g, " ") });
  }
  if (report.unsupported.some((d) => d.severity === "error")) return { report, m };
  m.apply(removals);
  const header = m.text.match(/^\s*\/\/@version\s*=\s*([456])/);
  if (header) {
    const start = header.index + header[0].lastIndexOf(header[1]);
    info({ start }, "Pine version " + header[1] + " → Lumen compatible subset");
    m.apply([{ start: 0, end: header[0].length, text: header[0].replace(/\/\/@version[\s\S]*$/, "// Pine compatibility") }]);
  }
  tokens = scanPine(m.text);
  let edits = [];
  const typeRanges = [];
  const typeRows = logicalRows(tokens);
  for (let r = 0; r < typeRows.length; r++) if (typeRows[r][0]?.text === "type") {
    let end = r + 1;
    while (end < typeRows.length && typeRows[end][0].col > typeRows[r][0].col) end++;
    typeRanges.push([typeRows[r][0].start, end < typeRows.length ? typeRows[end][0].start : m.text.length]);
  }
  const inType = /* @__PURE__ */ __name((t) => typeRanges.some(([a, b]) => t.start >= a && t.start < b), "inType");
  const helpers = mappedHelpers, legacy = /* @__PURE__ */ new Set([...TA, "highest", "lowest", "sum", "cum", "stdev", "variance", "median", "percentrank", "linreg", "dmi", "sar", "crossover", "crossunder", "cross"]);
  const ignoredHeader = /* @__PURE__ */ new Set(["shorttitle", "precision", "format", "max_bars_back", "explicit_plot_zorder", "scale", "behind_chart"]);
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.kind === "color") {
      if (!/^#[a-f0-9]{6}([a-f0-9]{2})?$/i.test(t.text)) problem(t, "Invalid hexadecimal color");
      else edits.push({ start: t.start, end: t.end, text: JSON.stringify(t.text) });
      continue;
    }
    if (t.kind !== "id" || tokens[i - 1]?.text === ".") continue;
    let { name, last } = qualified(tokens, i), replacement;
    if (["ta.vwap", "vwap"].includes(name) && tokens[last + 1]?.text === "(") info(t, "VWAP is anchored to UTC day, not an exchange session", "warning", "Use UTC-day data or a custom session implementation.");
    if (["array.new", "map.new", "matrix.new"].includes(name) && tokens[last + 1]?.text === "<") {
      let j = last + 2, depth2 = 1, parts = [""];
      for (; j < tokens.length; j++) {
        const text = tokens[j].text;
        if (text === "<") depth2++;
        if (text === ">" && !--depth2) break;
        if (text === "," && depth2 === 1) parts.push("");
        else parts[parts.length - 1] += text;
      }
      if (!tokens[j] || !parts.every((p) => /^[A-Za-z_]\w*(?:<[^<>]+>)?$/.test(p))) problem(t, "Unsupported generic type");
      else {
        edits.push({ start: t.start, end: tokens[j].end, text: name === "array.new" ? "array.new_" + parts[0] : name });
        if (name !== "array.new") {
          const open = tokens[j + 1];
          if (open?.text !== "(") problem(t, "Expected generic constructor call");
          else edits.push({ start: open.end, end: open.end, text: parts.map((p) => JSON.stringify(p)).join(",") + (tokens[j + 2]?.text !== ")" ? "," : "") });
        }
        info(t, "Generic " + name + " constructor uses checked typed references");
      }
      continue;
    }
    if (["array", "map", "matrix"].includes(name) && tokens[last + 1]?.text === "<" && !inType(t)) {
      let j = last + 2, depth2 = 1;
      for (; j < tokens.length; j++) {
        if (tokens[j].text === "<") depth2++;
        if (tokens[j].text === ">" && !--depth2) break;
      }
      if (tokens[j + 1]?.kind === "id") edits.push({ start: t.start, end: tokens[j].end, text: "" });
      continue;
    }
    if (["label.all", "line.all", "box.all"].includes(name) && tokens[last + 1]?.text !== "(") replacement = name + "()";
    if (name === "math.sum" && tokens[last + 1]?.text === "(") {
      replacement = "pine.sum";
      info(t, "Pine math.sum(source,length) mapped to rolling sum");
    }
    if (name === "math.round" && callArguments(tokens, last)?.parts.length === 2) {
      replacement = "pine.round";
      info(t, "Two-argument math.round retains bounded decimal precision");
    }
    if (name === "label.set_tooltip") info(t, "Label tooltip retained in script state; canvas objects have no hover inspector", "warning", "Read tooltip from chart.scripts.list().objects or use a visible label text.");
    if (name === "varip") info(t, "varip retains intrabar state on passive live bar events; historical evaluation is once per bar");
    if (["float", "int", "bool", "string", "color", "line", "label", "box", "table", ...structure.types].includes(name) && tokens[last + 1]?.kind === "id" && !inType(t)) {
      edits.push({ start: t.start, end: t.end, text: " ".repeat(t.text.length) });
      info(t, "Type annotation removed; runtime operation/input checks remain.");
      continue;
    }
    if (name === "strategy" && tokens[last + 1]?.text === "(") info(t, "Strategy uses Lumen next-open fills and stop-before-limit same-bar ordering", "warning", "This simplified client-side fill model differs from Pine intrabar path simulation.");
    if (name === "study") {
      replacement = "indicator";
      info(t, "Legacy study() mapped to indicator()");
    }
    if (legacy.has(name) && tokens[last + 1]?.text === "(") {
      replacement = helpers.has(name) ? "pine." + name : "ta." + name;
      info(t, "Legacy " + name + "() mapped to " + replacement + "()");
    }
    if (name.startsWith("ta.") && helpers.has(name.slice(3))) {
      replacement = "pine." + name.slice(3);
      if (["dmi", "sar"].includes(name.slice(3))) info(t, name + " uses Lumen reference math; DMI lengths and SAR start/increment must match", "warning");
    }
    if (name === "input.timeframe" || name === "input.symbol") {
      replacement = "input.string";
      info(t, name + " mapped to a bounded string input");
    }
    if (name === "input" && tokens[last + 1]?.text === "(") {
      const call2 = callArguments(tokens, last), first = call2?.parts[0]?.tokens[0];
      replacement = first?.kind === "string" ? "input.string" : first && ["true", "false"].includes(first.text) ? "input.bool" : first && ["open", "high", "low", "close", "volume"].includes(first.text) ? "input.source" : first?.kind === "number" && /^\d+$/.test(first.text) ? "input.int" : "input.float";
      info(t, "Legacy input() inferred as " + replacement);
    }
    if (name === "plot.style_cross") {
      replacement = "plot.style_circles";
      info(t, "Cross plot style approximated as circles", "warning");
    }
    if (/^(?:barstate|syminfo|timeframe)\./.test(name) && !["syminfo.tickerid"].includes(name)) {
      replacement = "pine." + name.replace(".", "_") + "()";
      info(t, name + " mapped to snapshot metadata", name === "syminfo.pointvalue" || name.startsWith("barstate.") && !["barstate.isfirst", "barstate.islast"].includes(name) ? "warning" : "info", "Snapshot policy: isrealtime=false; isconfirmed excludes the final bar.");
    }
    if (["ta.tr", "ta.obv"].includes(name) && tokens[last + 1]?.text !== "(") {
      replacement = (helpers.has(name.slice(3)) ? "pine." + name.slice(3) : name) + "()";
      info(t, name + " variable mapped to its zero-argument function");
    }
    if (replacement) edits.push({ start: t.start, end: tokens[last].end, text: replacement });
    const call = callArguments(tokens, last);
    if (!call) continue;
    const mapped = replacement || name;
    if (["ta.highest", "ta.lowest", "highest", "lowest", "ta.highestbars", "ta.lowestbars"].includes(name) && call.parts.length === 1 && !call.parts[0].tokens.some((t2) => t2.text === "=")) {
      edits.push({ start: call.parts[0].start, end: call.parts[0].start, text: name.includes("highest") ? "high," : "low," });
      info(t, "Implicit high/low source supplied");
    }
    if (["ta.pivothigh", "ta.pivotlow", "pivothigh", "pivotlow"].includes(name) && call.parts.length === 2) {
      edits.push({ start: call.parts[0].start, end: call.parts[0].start, text: name.includes("high") ? "high," : "low," });
      info(t, "Implicit pivot source supplied");
    }
    for (let a = 0; a < call.parts.length; a++) {
      const part = call.parts[a], pt = part.tokens;
      if (pt[0]?.kind !== "id" || pt[1]?.text !== "=") continue;
      const key = pt[0].text;
      let ignored = false;
      if (name === "table.cell" && ["width", "height", "text_size"].includes(key) || name === "table.new" && ["border_width", "border_color"].includes(key)) info(pt[0], name + " " + key + " uses the compact fixed-cell renderer", "warning", "Use compact table text or the host UI for custom table layout.");
      if (name === "label.new" && key === "tooltip") info(pt[0], "Label tooltip retained in state without a canvas hover inspector", "warning", "Use visible label text or the host API to inspect tooltip text.");
      if (["indicator", "strategy", "study"].includes(name)) {
        if (key === "title") {
          if (a !== 0) problem(pt[0], "title must be the first header argument", "error", "Move title= to the first argument.");
          else edits.push({ start: pt[0].start, end: pt[1].end, text: "" });
        } else if (ignoredHeader.has(key)) {
          ignored = true;
          info(pt[0], "Header " + key + " ignored (presentation metadata)");
        } else if (["calc_on_every_tick", "process_orders_on_close", "calc_on_order_fills"].includes(key)) problem(pt[0], key + " order-timing semantics unsupported", "error", "Use the documented next-open strategy fill model.");
      }
      if (mapped.startsWith("input.") && ["group", "tooltip", "inline", "display", "confirm"].includes(key)) {
        ignored = true;
        info(pt[0], "Input " + key + " ignored (editor presentation)");
      }
      if (["plot", "plotshape", "plotchar", "hline", "fill"].includes(name) && ["display", "trackprice", "editable", "show_last", "force_overlay"].includes(key)) {
        ignored = true;
        info(pt[0], name + " " + key + " ignored", "warning", "Rendering uses the current Lumen pane and visibility controls.");
      }
      if (["plot", "plotshape", "plotchar"].includes(name) && key === "offset") {
        if (pt[2]?.text === "0" && pt.length === 3) {
          ignored = true;
          info(pt[0], "Zero plot offset retained");
        } else problem(pt[0], "Nonzero plot offset unsupported", "error", "Move this series using the host indicator/drawing API or use offset=0.");
      }
      if (ignored) {
        const start = a ? tokensBetween(call.parts[a - 1].end, part.start, tokens) : part.start, end = a ? part.end : part.comma;
        edits.push({ start, end, text: "" });
      }
    }
  }
  function tokensBetween(end, start, tokens2) {
    return tokens2.find((t) => t.start >= end && t.end <= start && t.text === ",")?.start ?? end;
  }
  __name(tokensBetween, "tokensBetween");
  if (report.unsupported.some((d) => d.severity === "error")) return { report, m };
  m.apply(edits);
  tokens = scanPine(m.text);
  edits = [];
  let depth = 0;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (["(", "["].includes(t.text)) depth++;
    if ([")", "]"].includes(t.text)) depth--;
    if (t.text === "\n" && (depth > 0 || ["+", "-", "*", "/", "?", "or", "and"].includes(tokens[i - 1]?.text))) edits.push({ start: t.start, end: t.end, text: " " });
  }
  m.apply(edits);
  tokens = scanPine(m.text);
  edits = [];
  for (const row of logicalRows(tokens)) if (row[0]?.text === "switch") {
    let temp = "__pine_discard_" + row[0].start;
    while (tokens.some((t) => t.text === temp)) temp += "_";
    edits.push({ start: row[0].start, end: row[0].start, text: temp + " = " });
  }
  m.apply(edits);
  tokens = scanPine(m.text);
  let logical = logicalRows(tokens);
  edits = [];
  for (let r = 0; r < logical.length; r++) {
    const row = logical[r], at = row.findIndex((t2) => ["if", "switch"].includes(t2.text) && row.some((p) => p.start < t2.start && p.text === "="));
    if (at < 0) continue;
    const t = row[at], kind = t.text, indent = row[0].col, branches = [];
    let end = row.at(-1).end, next = r + 1;
    while (next < logical.length && (logical[next][0].col > indent || kind === "if" && logical[next][0].text === "else" && logical[next][0].col === indent)) {
      branches.push(logical[next]);
      end = logical[next].at(-1).end;
      next++;
    }
    const fragment = /* @__PURE__ */ __name((a, b) => m.fragment(a, b), "fragment"), literal = /* @__PURE__ */ __name((text) => ({ text, origin: m.fragment(t.start, t.start + 1).map[0] }), "literal"), parts = [];
    if (kind === "if" && branches.length === 3 && branches[1][0].text === "else" && branches[0][0].col > indent && branches[2][0].col > indent && !branches[0].some((n) => ["=", ":=", "=>"].includes(n.text)) && !branches[2].some((n) => ["=", ":=", "=>"].includes(n.text))) {
      parts.push(literal("("), fragment(row[at + 1].start, row.at(-1).end), literal(") ? ("), fragment(branches[0][0].start, branches[0].at(-1).end), literal(") : ("), fragment(branches[2][0].start, branches[2].at(-1).end), literal(")"));
    } else if (kind === "switch" && branches.length) {
      let valid = true;
      let sequence = r + 1, temp = "__pine_switch_" + sequence;
      while (tokens.some((n) => n.text === temp)) temp = "__pine_switch_" + ++sequence;
      const hasSelector = row.length > at + 1, selector = literal(temp), prelude = { start: row[0].start, end: row[0].start, parts: [literal((row[0].text === "var" ? "var " : "") + temp + " = "), hasSelector ? fragment(row[at + 1].start, row.at(-1).end) : literal("na"), literal("\n" + " ".repeat(row[0].col - 1))] };
      for (const branch of branches) {
        const arrow = branch.findIndex((n) => n.text === "=>");
        if (arrow < 0 || arrow === branch.length - 1 || branch.slice(arrow + 1).some((n) => ["=", ":="].includes(n.text))) {
          valid = false;
          break;
        }
        if (arrow) {
          if (hasSelector) parts.push(literal("(("), selector, literal(")==("));
          else parts.push(literal("("));
          parts.push(fragment(branch[0].start, branch[arrow - 1].end), literal(hasSelector ? ")) ? (" : ") ? ("), fragment(branch[arrow + 1].start, branch.at(-1).end), literal(") : "));
        } else parts.push(literal("("), fragment(branch[1].start, branch.at(-1).end), literal(")"));
      }
      if (!valid) parts.length = 0;
      else {
        if (branches.at(-1)?.[0]?.text !== "=>") parts.push(literal("na"));
        if (hasSelector) edits.push(prelude);
      }
    }
    if (!parts.length) problem(t, "Complex " + kind + " expression unsupported", "error", "Use a ternary or a single-expression branch with a default.");
    else {
      edits.push({ start: t.start, end, parts });
      info(t, kind + " expression lowered to lazy ternaries");
    }
    r = next - 1;
  }
  if (report.unsupported.some((d) => d.severity === "error")) return { report, m };
  m.apply(edits);
  tokens = scanPine(m.text);
  logical = logicalRows(tokens);
  edits = [];
  const stack = [];
  for (let r = 0; r < logical.length; r++) {
    const row = logical[r], first = row[0];
    while (stack.length && first.col <= stack.at(-1).indent) {
      const s = stack.pop();
      edits.push({ start: first.start, end: first.start, text: "}".repeat(s.count) + "\n" });
    }
    const ends = row.at(-1), needs = ["if", "else", "for", "while", "type"].includes(first.text) || ends.text === "=>";
    if (needs && !row.some((t) => t.text === "{")) {
      const next = logical[r + 1];
      if (!next || next[0].col <= first.col) {
        problem(first, "Expected an indented block");
        continue;
      }
      const lead = m.text.slice(m.text.lastIndexOf("\n", first.start - 1) + 1, first.start);
      if (lead.includes("	") || (next[0].col - first.col) % 4 !== 0) {
        problem(first, "Use four-space indentation, not tabs", "error", "Indent each block by four spaces.");
        continue;
      }
      let count = 1;
      if (first.text === "else" && row[1]?.text === "if") {
        edits.push({ start: row[1].start, end: row[1].start, text: "{ " });
        count = 2;
      }
      edits.push({ start: ends.end, end: ends.end, text: " {" });
      stack.push({ indent: first.col, count });
    }
  }
  if (stack.length) edits.push({ start: m.text.length, end: m.text.length, text: "\n" + stack.reverse().map((s) => "}".repeat(s.count)).join("\n") });
  m.apply(edits);
  return { report, m, structure };
}
__name(prepare, "prepare");
function finishRaw(source) {
  const { report, m, structure } = prepare(source);
  let program;
  if (!report.unsupported.some((d) => d.severity === "error")) try {
    program = compileScript(m.text, { ...pineExtensions, references: true, types: structure.types, methods: structure.methods, arguments: { ...pineExtensions.arguments, ...Object.fromEntries(structure.types.map((t) => ["array.new_" + t, ["size", "initial_value"]])) }, arities: { ...pineExtensions.arities, ...Object.fromEntries(structure.types.map((t) => ["array.new_" + t, [0, 2]])) }, calls: [...pineExtensions.calls, ...structure.types.map((t) => "array.new_" + t)] });
    const walk = /* @__PURE__ */ __name((n) => {
      if (!n || typeof n !== "object") return;
      if (Array.isArray(n)) {
        n.forEach(walk);
        return;
      }
      if (n.type) {
        const at = m.position(m.offset(n.line, n.col));
        n.line = at.line;
        n.col = at.col;
      }
      for (const [k, v] of Object.entries(n)) if (!["line", "col"].includes(k)) walk(v);
    }, "walk");
    walk(program.body);
    for (const def of program.types.values()) for (const field of def.fields) {
      walk(field.value);
      const at = m.position(m.offset(field.line, field.col));
      field.line = at.line;
      field.col = at.col;
    }
    program.source = source;
    program.compatRuntime = pineRuntime;
  } catch (error) {
    const e = m.remap(error), d = e.diagnostic();
    report.unsupported.push({ ...d, severity: "error", snippet: typeof source === "string" ? (source.split("\n")[d.line - 1] || "").trim().slice(0, 240) : "", suggestion: "Use the documented subset or replace this construct; source is unchanged." });
  }
  report.canRun = !!program;
  report.partial = !!program && (report.unsupported.length > 0 || report.infos.some((d) => d.severity === "warning"));
  report.supported = !!program && !report.partial;
  if (program) program.compatReport = report;
  return { report, program };
}
__name(finishRaw, "finishRaw");
function finish(source, options = {}) {
  if (typeof source !== "string" || !/^\s*(?:import\s|library\s*\()/m.test(source)) return finishRaw(source);
  let linked;
  try {
    linked = linkLibraries(source, options.libraries || []);
  } catch (e) {
    const d = e instanceof ScriptError ? e.diagnostic() : { code: "LIBRARY_DATA", message: "Invalid local library data", line: 1, col: 1 };
    return { report: { mode: "pine-compat", canRun: false, supported: false, partial: false, unsupported: [{ ...d, severity: "error", snippet: source.split("\n")[d.line - 1] || "", suggestion: "Save the requested version locally or correct its exports; no remote fetch." }], infos: [] } };
  }
  const text = linked.source + (linked.library ? "\nindicator(" + JSON.stringify(linked.library.name) + ")\nplot(na)" : ""), out = finishRaw(text);
  for (const d of [...out.report.unsupported, ...out.report.infos]) {
    const e = linked.remap(new ScriptError(d.code, d.message, d));
    d.line = e.line;
    d.col = e.col;
    d.message = e.message;
    d.snippet = source.split("\n")[d.line - 1] || "";
  }
  out.report.library = linked.library;
  out.report.imports = linked.imports;
  if (out.program) {
    out.program.source = source;
    out.program.library = linked.library;
    out.program.libraries = structuredClone(options.libraries || []);
    const seen = /* @__PURE__ */ new Set(), walk = /* @__PURE__ */ __name((n) => {
      if (!n || typeof n !== "object" || seen.has(n)) return;
      seen.add(n);
      if (n.type) {
        n.libraryCode = !!linked.library || n.line <= linked.preludeLines;
        const at = linked.remap(new ScriptError("", "", n));
        n.line = at.line;
        n.col = at.col;
      }
      for (const v of Object.values(n)) if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === "object") walk(v);
    }, "walk");
    walk(out.program.body);
  }
  return out;
}
__name(finish, "finish");
function analyzePine(source, options) {
  return finish(source, options).report;
}
__name(analyzePine, "analyzePine");
function compilePine(source, options) {
  const { report, program } = finish(source, options);
  if (!program) {
    const d = report.unsupported.find((d2) => d2.severity === "error") || { message: "Unsupported Pine script", line: 1, col: 1 };
    throw new ScriptError(d.code || "PINE_UNSUPPORTED", d.message, d);
  }
  return program;
}
__name(compilePine, "compilePine");
export {
  analyzePine,
  compilePine
};
