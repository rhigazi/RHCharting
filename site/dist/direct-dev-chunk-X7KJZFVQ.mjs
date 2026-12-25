/* Readable contributor build; production uses direct.mjs. */
import {
  __name
} from "./direct-dev-chunk-XDJNM3OZ.mjs";

// src/script-indent.mjs
function functionIndent(tokens, source, error) {
  const lines = source.split("\n"), out = [];
  let active = null, braceDepth = 0;
  const synthetic = /* @__PURE__ */ __name((value, at, kind = "op") => ({ kind, value, start: at.start, end: at.start, line: at.line, col: at.col }), "synthetic");
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i], first = t.kind !== "nl" && (i === 0 || tokens[i - 1].kind === "nl");
    if (active && first) {
      if (t.kind === "eof" || t.col <= active.col && braceDepth === 0) {
        out.push(synthetic("}", t), synthetic("\n", t, "nl"));
        active = null;
      } else {
        const lead = lines[t.line - 1]?.match(/^[ \t]*/)?.[0] || "";
        if (lead.includes("	") || t.col < active.base || (t.col - 1) % 4 !== 0 || braceDepth === 0 && t.col !== active.base) error("INDENT", "Use 4-space function indentation; tabs/misaligned blocks are forbidden", t);
      }
    }
    out.push(t);
    if (active && t.kind === "op") {
      if (t.value === "{") braceDepth++;
      if (t.value === "}") braceDepth--;
    }
    if (t.kind === "op" && t.value === "=>" && tokens[i + 1]?.kind === "nl") {
      if (active) error("FUNCTION", "Nested function declarations are forbidden", t);
      let j = i + 1;
      while (tokens[j]?.kind === "nl") j++;
      const next = tokens[j], lineStart = tokens.slice(0, i + 1).findLastIndex((n) => n.kind === "nl") + 1, col = tokens[lineStart].col;
      const lead = lines[next?.line - 1]?.match(/^[ \t]*/)?.[0] || "";
      if (!next || next.kind === "eof" || next.col !== col + 4 || lead.includes("	")) error("INDENT", "Expected a function body indented by 4 spaces", next || t);
      out.push(synthetic("{", t));
      active = { col, base: col + 4 };
      braceDepth = 0;
    }
  }
  if (active) {
    const t = tokens.at(-1);
    out.splice(out.length - 1, 0, synthetic("}", t), synthetic("\n", t, "nl"));
  }
  return out;
}
__name(functionIndent, "functionIndent");

// src/script-language.mjs
var LIMITS = Object.freeze({ source: 16384, lines: 600, string: 256, tokens: 6e3, nodes: 2e3, nesting: 48, functions: 32, inputs: 32, variables: 128, historySeries: 128, plots: 16, taCalls: 32, bars: 5e3, lookback: 2e3, opsPerBar: 2e4, totalOps: 2e6, ms: 250, scripts: 4, loopIterations: 1e3, iterationsPerBar: 5e3, loopDepth: 8, marks: 2e3, markCalls: 16, securityContexts: 2 });
var ScriptError = class extends Error {
  static {
    __name(this, "ScriptError");
  }
  constructor(code, message, at = { line: 1, col: 1 }) {
    super(message);
    this.name = "LumenScriptError";
    this.code = code;
    this.line = at.line;
    this.col = at.col;
  }
  diagnostic() {
    return { code: this.code, message: this.message, line: this.line, col: this.col };
  }
};
var forbidden = new Set("constructor prototype __proto__ this globalThis window document self parent top fetch import export eval Function Object Reflect Proxy WebAssembly Worker setTimeout setInterval toString valueOf arguments caller callee new class do".split(" "));
var MATH = "abs min max pow sqrt log exp round floor ceil sign avg sum".split(" ");
var TA = "sma ema rma wma vwma hma rsi macd stoch atr tr cci mfi obv bb stdev highest lowest change roc mom crossover crossunder cross rising falling barssince valuewhen pivothigh pivotlow vwap supertrend".split(" ");
var SOURCES = "open high low close volume hl2 hlc3 ohlc4 time bar_index".split(" ");
var COLORS = { red: "#f23645", green: "#089981", blue: "#2962ff", orange: "#ff9800", yellow: "#fdd835", purple: "#ab47bc", white: "#ffffff", gray: "#8b97a3", black: "#101319", aqua: "#26c6da" };
var STYLES = ["line", "histogram", "columns", "circles", "area", "stepline"];
var simpleCalls = /* @__PURE__ */ new Set(["indicator", "na", "nz", "plot", "hline", "fill", "bgcolor", "plotshape", "plotchar", "alert", "alertcondition", ...MATH.map((n) => "math." + n), ...TA.map((n) => "ta." + n), ...["int", "float", "bool", "string", "source"].map((n) => "input." + n), "color.new", "request.security", "strategy", "strategy.entry", "strategy.close", "strategy.close_all", "strategy.exit"]);
var strategyValues = ["strategy.position_size", "strategy.equity", "strategy.netprofit"];
var constants = new Map([["strategy.long", 1], ["strategy.short", -1], ...["fixed", "percent_of_equity", "cash"].map((k) => ["strategy." + k, k]), ...["percent", "cash_per_order"].map((k) => ["strategy.commission." + k, k]), ["syminfo.tickerid", "@chart"], ...["lookahead_off", "lookahead_on", "gaps_off", "gaps_on"].map((k) => ["barmerge." + k, k]), ...Object.entries(COLORS).map(([k, v]) => ["color." + k, v]), ...["triangleup", "triangledown", "circle", "square", "diamond", "xcross", "cross", "arrowup", "arrowdown", "labelup", "labeldown"].map((k) => ["shape." + k, k]), ...["abovebar", "belowbar", "top", "bottom", "absolute"].map((k) => ["location." + k, k]), ...["tiny", "small", "normal", "large"].map((k) => ["size." + k, k]), ...["once_per_bar_close", "once_per_bar", "once"].map((k) => ["alert.freq_" + k, k]), ...STYLES.map((k) => ["plot.style_" + k, k]), ...["solid", "dashed", "dotted"].map((k) => ["hline.style_" + k, k])]);
function tokenize(source, extensions = {}) {
  if (typeof source !== "string") throw new ScriptError("SOURCE", "Source must be text");
  if (source.length > LIMITS.source) throw new ScriptError("LIMIT_SOURCE", "Source exceeds " + LIMITS.source + " characters");
  const header = source.split("\n", 1)[0].trim();
  if (header.startsWith("//@version=") && header !== "//@version=lumen1") throw new ScriptError("VERSION", "Use //@version=lumen1, not Pine version headers");
  const out = [];
  let i = 0, line = 1, col = 1;
  const peek = /* @__PURE__ */ __name(() => source[i], "peek"), step = /* @__PURE__ */ __name(() => {
    const c = source[i++];
    if (c === "\n") {
      line++;
      col = 1;
      if (line > LIMITS.lines) throw new ScriptError("LIMIT_LINES", "Too many lines", { line, col });
    } else col++;
    return c;
  }, "step"), push = /* @__PURE__ */ __name((kind, value, start, at) => {
    out.push({ kind, value, start, end: i, ...at });
    if (out.length > LIMITS.tokens) throw new ScriptError("LIMIT_TOKENS", "Too many tokens", at);
  }, "push");
  while (i < source.length) {
    const c = peek(), start = i, at = { line, col };
    if (c === " " || c === "	" || c === "\r") {
      step();
      continue;
    }
    if (c === "\n") {
      step();
      push("nl", "\n", start, at);
      continue;
    }
    if (c === "/" && source[i + 1] === "/") {
      while (i < source.length && peek() !== "\n") step();
      continue;
    }
    if (c === '"' || c === "'") {
      const quote = step();
      let value = "";
      while (i < source.length && peek() !== quote) {
        let x = step();
        if (x === "\n") throw new ScriptError("STRING", "Unterminated string", at);
        if (x === "\\") {
          const e = step(), esc = { n: "\n", t: "	", "\\": "\\", '"': '"', "'": "'" };
          if (!Object.hasOwn(esc, e)) throw new ScriptError("STRING", "Unsupported escape", at);
          x = esc[e];
        }
        value += x;
        if (value.length > LIMITS.string) throw new ScriptError("LIMIT_STRING", "String too long", at);
      }
      if (step() !== quote) throw new ScriptError("STRING", "Unterminated string", at);
      push("str", value, start, at);
      continue;
    }
    if (/[0-9]/.test(c) || c === "." && /[0-9]/.test(source[i + 1] || "")) {
      let value = "";
      while (i < source.length && /[0-9.]/.test(peek())) value += step();
      if (/[eE]/.test(peek() || "")) {
        value += step();
        if (/[+-]/.test(peek() || "")) value += step();
        while (/[0-9]/.test(peek() || "")) value += step();
      }
      const n = Number(value);
      if (!Number.isFinite(n)) throw new ScriptError("NUMBER", "Invalid finite number", at);
      push("num", n, start, at);
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      let value = "";
      while (i < source.length && /[A-Za-z0-9_]/.test(peek())) value += step();
      if (forbidden.has(value) && !(value === "top" && ["(", ","].includes(out.at(-1)?.value) && /^\s*=/.test(source.slice(i)) || (value === "new" && (extensions.references || ["color", "array", "label", "line", "box", "table"].includes(out.at(-2)?.value)) || value === "top" && ["location", "box"].includes(out.at(-2)?.value)) && out.at(-1)?.value === ".")) throw new ScriptError("FORBIDDEN", "Forbidden identifier: " + value, at);
      push("id", value, start, at);
      continue;
    }
    const two = source.slice(i, i + 2);
    if (["=>", ":=", "==", "!=", "<=", ">=", "&&", "||"].includes(two)) {
      step();
      step();
      push("op", two, start, at);
      continue;
    }
    if ("+-*/%<>=!?:,;(){}[].".includes(c)) {
      step();
      push("op", c, start, at);
      continue;
    }
    throw new ScriptError("TOKEN", "Unsupported character", at);
  }
  out.push({ kind: "eof", value: "", start: i, end: i, line, col });
  return out;
}
__name(tokenize, "tokenize");
var baseCalls = simpleCalls;
var baseConstants = constants;
var programs = /* @__PURE__ */ new WeakSet();
function compileScript(source, extensions = {}) {
  const simpleCalls2 = /* @__PURE__ */ new Set([...baseCalls, ...extensions.calls || []]), constants2 = new Map([...baseConstants, ...extensions.constants || []]);
  const tokens = functionIndent(tokenize(source, extensions), source, (code, message, at) => {
    throw new ScriptError(code, message, at);
  });
  let pos = 0, nodes = 0, depth = 0, statementDepth = 0, loopDepth = 0;
  const types = /* @__PURE__ */ new Map(), functions = /* @__PURE__ */ new Map(), variables = /* @__PURE__ */ new Set(), plots = [], inputs = [], alerts = [], marks = [], loopNames = [], functionScopes = [];
  let declaration;
  for (const name of extensions.types || []) simpleCalls2.add(name + ".new");
  const t = /* @__PURE__ */ __name(() => tokens[pos], "t"), is = /* @__PURE__ */ __name((v) => t().value === v, "is"), eat = /* @__PURE__ */ __name((v) => {
    if (is(v)) {
      pos++;
      return true;
    }
    return false;
  }, "eat"), expect = /* @__PURE__ */ __name((v) => {
    const a = t();
    if (!eat(v)) throw new ScriptError("SYNTAX", "Expected " + v, a);
    return a;
  }, "expect"), id = /* @__PURE__ */ __name(() => {
    const a = t();
    if (a.kind !== "id") throw new ScriptError("SYNTAX", "Expected identifier", a);
    pos++;
    return a;
  }, "id"), node = /* @__PURE__ */ __name((type, fields, at) => {
    if (++nodes > LIMITS.nodes) throw new ScriptError("LIMIT_AST", "Too many syntax nodes", at);
    return { type, ...fields, id: nodes, line: at.line, col: at.col };
  }, "node"), skip = /* @__PURE__ */ __name(() => {
    while (t().kind === "nl" || is(";")) pos++;
  }, "skip");
  const precedence = { "or": 1, "||": 1, "and": 2, "&&": 2, "==": 3, "!=": 3, "<": 4, ">": 4, "<=": 4, ">=": 4, "+": 5, "-": 5, "*": 6, "/": 6, "%": 6 };
  function argumentsAtCall() {
    const args = [], named = /* @__PURE__ */ Object.create(null);
    while (!is(")")) {
      if (t().kind === "nl") {
        pos++;
        continue;
      }
      if (t().kind === "id" && tokens[pos + 1]?.value === "=") {
        const key = id().value;
        expect("=");
        if (Object.hasOwn(named, key)) throw new ScriptError("ARGUMENT", "Duplicate argument " + key, t());
        named[key] = expression();
      } else {
        if (Object.keys(named).length) throw new ScriptError("ARGUMENT", "Positional after named argument", t());
        args.push(expression());
      }
      if (!eat(",")) break;
    }
    expect(")");
    return { args, named };
  }
  __name(argumentsAtCall, "argumentsAtCall");
  function typeName() {
    let name = id().value;
    if (eat("<")) {
      name += "<" + typeName();
      if (eat(",")) name += "," + typeName();
      expect(">");
      name += ">";
    }
    return name;
  }
  __name(typeName, "typeName");
  function expression(min = 0) {
    if (++depth > LIMITS.nesting) throw new ScriptError("LIMIT_DEPTH", "Expression nesting exceeded", t());
    let a = t(), left;
    if (eat("[")) {
      const items = [];
      do {
        items.push(expression());
        if (items.length > 16) throw new ScriptError("TUPLE", "At most16 tuple values", a);
      } while (eat(","));
      expect("]");
      left = node("tuple", { items }, a);
    } else if (eat("(")) {
      left = expression();
      expect(")");
    } else if (["-", "+", "!", "not"].includes(a.value)) {
      pos++;
      left = node("unary", { op: a.value, value: expression(7) }, a);
    } else if (a.kind === "num" || a.kind === "str") {
      pos++;
      left = node("literal", { value: a.value }, a);
    } else if (a.kind === "id") {
      pos++;
      let name = a.value;
      while (eat(".")) name += "." + id().value;
      const member = extensions.references && name.includes(".") && !simpleCalls2.has(name) && !constants2.has(name) && !strategyValues.includes(name);
      if (member) {
        const parts = name.split(".");
        left = node("ref", { name: parts.shift() }, a);
        while (parts.length > 1) left = node("field", { target: left, field: parts.shift() }, a);
        const field = parts[0];
        if (eat("(")) left = node("method", { target: left, name: field, ...argumentsAtCall() }, a);
        else left = node("field", { target: left, field }, a);
      } else {
        if (eat("(")) {
          const args = [], named = /* @__PURE__ */ Object.create(null);
          while (!is(")")) {
            if (t().kind === "nl") {
              pos++;
              continue;
            }
            if (t().kind === "id" && tokens[pos + 1]?.value === "=") {
              const k = id().value;
              expect("=");
              if (Object.hasOwn(named, k)) throw new ScriptError("ARGUMENT", "Duplicate argument " + k, t());
              named[k] = expression();
            } else {
              if (Object.keys(named).length) throw new ScriptError("ARGUMENT", "Positional argument after named argument", t());
              args.push(expression());
            }
            if (!eat(",")) break;
          }
          expect(")");
          left = node("call", { name, args, named }, a);
          if (name === "plot" || name === "hline") {
            if (plots.length >= LIMITS.plots) throw new ScriptError("LIMIT_PLOTS", "Too many plots", a);
            left.plot = plots.length;
            plots.push(left);
          }
          if (name.startsWith("input.")) {
            if (inputs.length >= LIMITS.inputs) throw new ScriptError("LIMIT_INPUTS", "Too many inputs", a);
            left.input = inputs.length;
            inputs.push(left);
          }
          if (name === "alertcondition" || name === "alert") alerts.push(left);
          if (name === "plotshape" || name === "plotchar") {
            if (marks.length >= LIMITS.markCalls) throw new ScriptError("LIMIT_MARKS", "Too many mark calls", a);
            left.mark = marks.length;
            marks.push(left);
          }
        } else if (constants2.has(name)) left = node("literal", { value: constants2.get(name) }, a);
        else if (strategyValues.includes(name)) left = node("ref", { name }, a);
        else if (name.includes(".")) throw new ScriptError("FORBIDDEN", "Namespace is not a value", a);
        else left = node("ref", { name }, a);
      }
    } else throw new ScriptError("SYNTAX", "Expected expression", a);
    while (true) {
      if (extensions.references && eat(".")) {
        const field = id();
        if (eat("(")) left = node("method", { target: left, name: field.value, ...argumentsAtCall() }, field);
        else left = node("field", { target: left, field: field.value }, field);
        continue;
      }
      if (eat("[")) {
        const offset = expression();
        expect("]");
        left = node("history", { value: left, offset }, a);
        continue;
      }
      const op = t().value, p = precedence[op];
      if (p === void 0 || p < min) break;
      pos++;
      left = node("binary", { op, left, right: expression(p + 1) }, a);
    }
    if (min === 0 && eat("?")) {
      const yes = expression();
      expect(":");
      left = node("ternary", { test: left, yes, no: expression() }, a);
    }
    depth--;
    return left;
  }
  __name(expression, "expression");
  function tupleBinding() {
    let i = pos + 1;
    if (tokens[i]?.kind !== "id") return false;
    i++;
    while (tokens[i]?.value === ",") {
      i++;
      if (tokens[i++]?.kind !== "id") return false;
    }
    return tokens[i]?.value === "]" && tokens[i + 1]?.value === "=";
  }
  __name(tupleBinding, "tupleBinding");
  function statement() {
    if (++statementDepth > LIMITS.nesting) throw new ScriptError("LIMIT_DEPTH", "Block nesting exceeded", t());
    const at = t();
    let result;
    if (extensions.references && eat("type")) {
      const name = id().value;
      if (types.has(name) || types.size >= 32) throw new ScriptError("TYPE", "Duplicate/too many types", at);
      expect("{");
      const fields = [];
      skip();
      while (!eat("}")) {
        const type = typeName(), field = id();
        if (fields.some((f) => f.name === field.value) || fields.length >= 32) throw new ScriptError("TYPE", "Duplicate/too many fields", field);
        const value = eat("=") ? expression() : node("ref", { name: "na" }, field);
        fields.push({ name: field.value, fieldType: type, value, line: field.line, col: field.col });
        if (t().kind === "eof") throw new ScriptError("TYPE", "Expected }", t());
        skip();
      }
      types.set(name, { name, fields, line: at.line, col: at.col });
      result = node("typeDeclaration", { name }, at);
    } else if (is("for") || is("while")) {
      const kind = t().value;
      pos++;
      let fields;
      if (kind === "for") {
        const names = eat("[") ? (() => {
          const a = [id().value];
          expect(",");
          a.push(id().value);
          expect("]");
          return a;
        })() : [id().value], name = names.at(-1);
        if (new Set(names).size !== names.length || names.some((name2) => SOURCES.includes(name2) || ["na", "true", "false", "break", "continue"].includes(name2) || simpleCalls2.has(name2))) throw new ScriptError("BINDING", "Reserved/duplicate loop binding", at);
        if (eat("in")) fields = { name, names, iterable: expression() };
        else {
          if (names.length !== 1) throw new ScriptError("SYNTAX", "Tuple loop requires in", at);
          expect("=");
          const from = expression();
          expect("to");
          const to = expression(), step = eat("by") ? expression() : null;
          fields = { name, from, to, step };
        }
      } else fields = { test: expression() };
      skip();
      expect("{");
      if (++loopDepth > LIMITS.loopDepth) throw new ScriptError("LIMIT_LOOP_DEPTH", "Loop nesting exceeded", at);
      if (kind === "for") loopNames.push(...fields.names || [fields.name]);
      const body2 = block();
      if (kind === "for") loopNames.splice(-(fields.names || [fields.name]).length);
      loopDepth--;
      result = node(kind, { ...fields, body: body2 }, at);
    } else if (is("break") || is("continue")) {
      if (!loopDepth) throw new ScriptError("SCOPE", "Loop control outside a loop", at);
      const kind = t().value;
      pos++;
      result = node(kind, {}, at);
    } else if (eat("if")) {
      const test = expression();
      skip();
      expect("{");
      const yes = block(), after = pos;
      skip();
      let no = [];
      if (eat("else")) {
        skip();
        expect("{");
        no = block();
      } else pos = after;
      result = node("if", { test, yes, no }, at);
    } else {
      const intrabar = eat("varip");
      let persistent = intrabar || eat("var"), names;
      if (is("[") && tupleBinding()) {
        expect("[");
        names = [id().value];
        while (eat(",")) names.push(id().value);
        expect("]");
        expect("=");
        result = node("assign", { names, value: expression(), persistent: false, reassign: false }, at);
      } else if (t().kind === "id" && tokens[pos + 1]?.value === "(") {
        const saved = pos;
        const name = id().value;
        pos++;
        const params = [];
        while (t().kind === "id") {
          params.push(id().value);
          if (!eat(",")) break;
        }
        if (eat(")") && eat("=>")) {
          if (persistent || functions.has(name) || simpleCalls2.has(name) || functions.size >= LIMITS.functions || new Set(params).size !== params.length || params.length > 16 || params.some((p) => SOURCES.includes(p) || ["na", "true", "false"].includes(p))) throw new ScriptError("FUNCTION", "Invalid function declaration", at);
          if (functionScopes.length || loopDepth) throw new ScriptError("FUNCTION", "Functions must be global declarations", at);
          const local = /* @__PURE__ */ new Set();
          functionScopes.push(local);
          let fnBody, blockBody = false;
          if (eat("{")) {
            fnBody = block();
            blockBody = true;
            if (extensions.references && ["assign", "fieldAssign"].includes(fnBody.at(-1)?.type)) {
              const last = fnBody.at(-1);
              fnBody.push(node("expression", { value: last.type === "fieldAssign" ? node("field", { target: last.target, field: last.field }, last) : node("ref", { name: last.names[0] }, last) }, last));
            }
            if (fnBody.at(-1)?.type !== "expression") throw new ScriptError("FUNCTION_RETURN", "A function block must end with an expression or tuple", at);
          } else fnBody = expression();
          functionScopes.pop();
          const fn = node("function", { name, params, body: fnBody, block: blockBody, locals: [...local] }, at);
          functions.set(name, fn);
          result = fn;
        } else {
          pos = saved;
          const expr = expression();
          if (extensions.references && expr.type === "field" && eat(":=")) result = node("fieldAssign", { target: expr.target, field: expr.field, value: expression() }, at);
          else result = node("expression", { value: expr }, at);
        }
      } else if (t().kind === "id" && ["=", ":="].includes(tokens[pos + 1]?.value)) {
        const name = id().value, op = t().value;
        pos++;
        result = node("assign", { names: [name], value: expression(), persistent, intrabar, reassign: op === ":=" }, at);
      } else {
        if (persistent) throw new ScriptError("SYNTAX", "var requires a binding", at);
        const expr = expression();
        if (extensions.references && expr.type === "field" && eat(":=")) result = node("fieldAssign", { target: expr.target, field: expr.field, value: expression() }, at);
        else result = node("expression", { value: expr }, at);
      }
    }
    if (result.type === "assign") for (const name of result.names) {
      if (SOURCES.includes(name) || ["true", "false", "na"].includes(name) || simpleCalls2.has(name)) throw new ScriptError("BINDING", "Reserved binding " + name, at);
      if (!loopNames.includes(name)) (functionScopes.at(-1) || variables).add(name);
      if (variables.size > LIMITS.variables) throw new ScriptError("LIMIT_VARIABLES", "Too many variables", at);
    }
    statementDepth--;
    return result;
  }
  __name(statement, "statement");
  function block() {
    const body2 = [];
    skip();
    while (!eat("}")) {
      if (t().kind === "eof") throw new ScriptError("SYNTAX", "Expected }", t());
      body2.push(statement());
      if (!["nl", "eof"].includes(t().kind) && !is(";") && !is("}")) throw new ScriptError("SYNTAX", "Expected newline or semicolon", t());
      skip();
    }
    return body2;
  }
  __name(block, "block");
  const body = [];
  skip();
  while (t().kind !== "eof") {
    body.push(statement());
    if (!["nl", "eof"].includes(t().kind) && !is(";")) throw new ScriptError("SYNTAX", "Expected newline or semicolon", t());
    skip();
  }
  const walk = /* @__PURE__ */ __name((n, fn, d = 0) => {
    if (!n || typeof n !== "object") return;
    if (d > LIMITS.nesting) throw new ScriptError("LIMIT_DEPTH", "Syntax nesting exceeded", n);
    if (Array.isArray(n)) {
      n.forEach((v) => walk(v, fn, d + 1));
      return;
    }
    if (n.type) fn(n);
    for (const [k, v] of Object.entries(n)) if (k !== "type") walk(v, fn, d + 1);
  }, "walk");
  const defaults = [...types.values()].flatMap((t2) => t2.fields.map((f) => f.value));
  walk(defaults, (n) => {
    if (n.type === "call" && (!simpleCalls2.has(n.name) && !functions.has(n.name))) throw new ScriptError("CALL", "Unknown default function " + n.name, n);
    if (n.type === "call" && ["indicator", "strategy", "plot", "hline", "fill", "bgcolor", "plotshape", "plotchar", "alert", "alertcondition", "request.security", "strategy.entry", "strategy.exit", "strategy.close", "strategy.close_all"].includes(n.name)) throw new ScriptError("TYPE_DEFAULT", "Field defaults cannot declare outputs, requests or orders", n);
  });
  let taCount = 0, securityCalls = 0, objectCalls = 0;
  walk([...body, ...defaults], (n) => {
    if (n.type === "call") {
      if (extensions.references && functions.has(n.name) && Object.keys(n.named).length) {
        const fn = functions.get(n.name);
        if (n.args.length > fn.params.length || Object.keys(n.named).some((k) => !fn.params.includes(k))) throw new ScriptError("ARGUMENT", "Unknown function argument", n);
        const args = fn.params.map((name, k) => {
          if (n.args[k] && n.named[name]) throw new ScriptError("ARGUMENT", "Duplicate function argument " + name, n);
          const arg = n.args[k] || n.named[name];
          if (!arg) throw new ScriptError("ARGUMENT", "Missing function argument " + name, n);
          return arg;
        });
        n.args = args;
        n.named = /* @__PURE__ */ Object.create(null);
      }
      if (extensions.objectCalls && /^(label|line|box|table)\./.test(n.name)) objectCalls++;
      if (!simpleCalls2.has(n.name) && !functions.has(n.name)) throw new ScriptError("CALL", "Unknown function " + n.name, n);
      if ((n.name.startsWith("ta.") || extensions.taCalls?.includes(n.name)) && ++taCount > LIMITS.taCalls) throw new ScriptError("LIMIT_TA", "Too many ta calls", n);
      if (n.name === "request.security") securityCalls++;
      if (n.name === "request.security" && Object.keys(n.named).some((k) => !["symbol", "timeframe", "expression", "lookahead", "gaps"].includes(k))) throw new ScriptError("ARGUMENT", "Unknown security argument", n);
      if (n.name === "indicator" || n.name === "strategy") {
        if (declaration) throw new ScriptError("DECLARATION", "Only one indicator declaration", n);
        declaration = n;
      }
    }
  });
  function hasLoopBinding(body2, ref) {
    let found = false;
    const scan = /* @__PURE__ */ __name((n, names = /* @__PURE__ */ new Set()) => {
      if (!n || typeof n !== "object") return;
      if (n === ref && names.has(ref.name)) found = true;
      if (Array.isArray(n)) {
        n.forEach((v) => scan(v, names));
        return;
      }
      if (n.type === "for") {
        scan([n.from, n.to, n.step, n.iterable], names);
        scan(n.body, /* @__PURE__ */ new Set([...names, ...n.names || [n.name]]));
        return;
      }
      for (const v of Object.values(n)) scan(v, names);
    }, "scan");
    scan(body2);
    return found;
  }
  __name(hasLoopBinding, "hasLoopBinding");
  const done = /* @__PURE__ */ new Set(), visiting = /* @__PURE__ */ new Set();
  const visit = /* @__PURE__ */ __name((f) => {
    if (visiting.has(f.name)) throw new ScriptError("RECURSION", "Recursive functions are forbidden", f);
    if (done.has(f.name)) return;
    visiting.add(f.name);
    walk(f.body, (n) => {
      if (n.type === "ref" && !f.params.includes(n.name) && !f.locals.includes(n.name) && !variables.has(n.name) && !hasLoopBinding(f.body, n) && !SOURCES.includes(n.name) && !["true", "false", "na", ...strategyValues].includes(n.name)) throw new ScriptError("IDENTIFIER", "Unknown function variable " + n.name, n);
      if (n.type === "call" && functions.has(n.name)) visit(functions.get(n.name));
      if (n.type === "method") {
        for (const m of extensions.methods || []) if (m.name === n.name) visit(functions.get(m.fn));
      }
      if (n.type === "call" && ["plot", "hline", "fill", "bgcolor", "plotshape", "plotchar", "alert", "alertcondition", "indicator", "strategy"].includes(n.name)) throw new ScriptError("FUNCTION", "Output/declaration calls must be top-level", n);
    });
    visiting.delete(f.name);
    done.add(f.name);
  }, "visit");
  for (const fn of functions.values()) visit(fn);
  function scoped(n, names = /* @__PURE__ */ new Set()) {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) {
      n.forEach((v) => scoped(v, names));
      return;
    }
    if (n.type === "function") return;
    if (n.type === "ref" && !names.has(n.name) && !variables.has(n.name) && !SOURCES.includes(n.name) && !["true", "false", "na", ...strategyValues].includes(n.name)) throw new ScriptError("IDENTIFIER", "Unknown variable " + n.name, n);
    if (n.type === "for") {
      scoped([n.from, n.to, n.step, n.iterable], names);
      scoped(n.body, /* @__PURE__ */ new Set([...names, ...n.names || [n.name]]));
      return;
    }
    for (const v of Object.values(n)) scoped(v, names);
  }
  __name(scoped, "scoped");
  scoped(body);
  scoped(defaults);
  let fills = 0, backgrounds = 0;
  walk(body, (n) => {
    if (n.type === "call" && n.name === "fill" && ++fills > 16) throw new ScriptError("LIMIT_FILLS", "At most16 fills", n);
    if (n.type === "call" && n.name === "bgcolor" && ++backgrounds > 1) throw new ScriptError("LIMIT_BACKGROUND", "At most one bgcolor call", n);
  });
  if (alerts.length > 16) throw new ScriptError("LIMIT_ALERTS", "At most16 conditions");
  if (!declaration || declaration.name !== "strategy" && !(plots.length || marks.length || extensions.objectCalls && objectCalls)) throw new ScriptError("DECLARATION", "indicator() and at least one plot()/hline()/plotshape()/plotchar() are required");
  if (declaration.args[0]?.type !== "literal" || typeof declaration.args[0].value !== "string") throw new ScriptError("DECLARATION", "Indicator name must be literal text", declaration);
  const overlay = declaration.named.overlay;
  if (overlay && !(overlay.type === "ref" && ["true", "false"].includes(overlay.name))) throw new ScriptError("DECLARATION", "overlay must be true/false", overlay);
  for (const statement2 of body) {
    walk(statement2, (n) => {
      if (n.type !== "call") return;
      if (["plot", "hline", "fill", "bgcolor", "plotshape", "plotchar", "alertcondition", "indicator", "strategy"].includes(n.name) || n.name.startsWith("input.")) {
        if (statement2.value !== n) throw new ScriptError("SCOPE", "Declarations, inputs and outputs must be direct top-level calls/bindings", n);
      }
      const arities = { strategy: [1, 2], "strategy.entry": [2, 5], "strategy.close": [1, 1], "strategy.close_all": [0, 0], "strategy.exit": [1, 6], indicator: [1, 1], na: [1, 1], nz: [1, 2], plot: [1, 5], hline: [1, 4], fill: [2, 3], bgcolor: [1, 1], alertcondition: [1, 3], alert: [1, 2], plotshape: [1, 1], plotchar: [1, 1], "color.new": [2, 2], "request.security": [0, 3] };
      if (n.name.startsWith("ta.")) {
        const k = n.name.slice(3);
        arities[n.name] = k === "macd" ? [4, 4] : k === "stoch" ? [3, 4] : k === "tr" || k === "obv" ? [0, 0] : k === "atr" ? [1, 1] : k === "vwap" ? [0, 1] : k === "bb" ? [2, 3] : k === "change" ? [1, 2] : k === "barssince" ? [1, 1] : k === "valuewhen" ? [2, 3] : k === "pivothigh" || k === "pivotlow" ? [3, 3] : [2, 2];
      }
      if (n.name.startsWith("math.")) {
        const k = n.name.slice(5);
        arities[n.name] = k === "pow" ? [2, 2] : ["min", "max"].includes(k) ? [2, 16] : ["avg", "sum"].includes(k) ? [1, 16] : [1, 1];
      }
      if (n.name.startsWith("input.")) arities[n.name] = [0, 2];
      const bounds = extensions.arities?.[n.name] || arities[n.name];
      if (bounds && (n.args.length < bounds[0] || n.args.length > bounds[1])) throw new ScriptError("ARGUMENT", "Incorrect argument count for " + n.name, n);
      if (n.name.startsWith("ta.") && Object.keys(n.named).length) throw new ScriptError("ARGUMENT", "ta functions use positional arguments", n);
      if (n.name === "plot" || n.name === "hline") {
        if (!n.args.length) throw new ScriptError("ARGUMENT", "Plot requires a series/price", n);
      }
      const allowed = types.has(n.name.slice(0, -4)) && n.name.endsWith(".new") ? types.get(n.name.slice(0, -4)).fields.map((f) => f.name) : extensions.arguments?.[n.name] || (n.name === "strategy" ? ["overlay", "initial_capital", "default_qty_type", "default_qty_value", "commission_type", "commission_value", "pyramiding"] : n.name === "strategy.entry" ? ["qty", "limit", "stop"] : n.name === "strategy.exit" ? ["from_entry", "limit", "stop", "profit", "loss"] : n.name === "request.security" ? ["symbol", "timeframe", "expression", "lookahead", "gaps"] : n.name === "indicator" ? ["overlay"] : n.name.startsWith("input.") ? ["title", "defval", "minval", "maxval", "step", "options"] : n.name === "plot" ? ["title", "color", "linewidth", "style"] : n.name === "hline" ? ["title", "color", "linestyle"] : n.name === "fill" ? ["color"] : n.name === "alertcondition" ? ["title", "message"] : n.name === "alert" ? ["freq"] : n.name === "plotshape" || n.name === "plotchar" ? ["title", "style", "location", "color", "size", "text", "char"] : []);
      for (const key of Object.keys(n.named)) if (!allowed.includes(key)) throw new ScriptError("ARGUMENT", "Unknown named argument " + key, n);
    });
  }
  const program = { source, body, functions, types, methods: extensions.methods || [], variables, plots, inputs, alerts, marks, hasSecurity: !!securityCalls, hasObjects: !!objectCalls, name: declaration.args[0].value, strategy: declaration.name === "strategy" ? declaration : null, overlay: overlay ? overlay.name === "true" : declaration.name === "strategy" };
  programs.add(program);
  return program;
}
__name(compileScript, "compileScript");
var isProgram = /* @__PURE__ */ __name((p) => programs.has(p), "isProgram");
function diagnostics(source) {
  try {
    const p = compileScript(source);
    return { ok: true, diagnostics: [], name: p.name, overlay: p.overlay, plots: p.plots.length };
  } catch (e) {
    return { ok: false, diagnostics: [e instanceof ScriptError ? e.diagnostic() : { code: "COMPILE", message: "Invalid script", line: 1, col: 1 }] };
  }
}
__name(diagnostics, "diagnostics");
function securityProgram(program, expression) {
  if (!isProgram(program)) throw new ScriptError("PROGRAM", "Invalid security program");
  const walk = /* @__PURE__ */ __name((n, f) => {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) {
      n.forEach((v) => walk(v, f));
      return;
    }
    if (n.type) f(n);
    for (const v of Object.values(n)) walk(v, f);
  }, "walk");
  const bad = /* @__PURE__ */ __name((n) => n.type === "call" && ["request.security", "indicator", "plot", "hline", "fill", "bgcolor", "plotshape", "plotchar", "alert", "alertcondition", "strategy", "strategy.entry", "strategy.exit", "strategy.close", "strategy.close_all"].includes(n.name), "bad");
  const selected = /* @__PURE__ */ new Set(), needed = /* @__PURE__ */ new Set(), seen = /* @__PURE__ */ new Set();
  function dependencies(n, local = /* @__PURE__ */ new Set()) {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) {
      n.forEach((v) => dependencies(v, local));
      return;
    }
    if (bad(n) || n.type === "call" && /^(array|label|line|box|table)\./.test(n.name)) throw new ScriptError("SECURITY_EXPRESSION", "Nested security/output/alert calls are forbidden in an HTF expression", n);
    if (n.type === "ref" && !local.has(n.name) && !SOURCES.includes(n.name) && !["na", "true", "false"].includes(n.name)) {
      if (!program.variables.has(n.name)) throw new ScriptError("SECURITY_EXPRESSION", "HTF expression needs an independent global binding: " + n.name, n);
      needed.add(n.name);
    }
    if (n.type === "for") {
      dependencies([n.from, n.to, n.step], local);
      dependencies(n.body, /* @__PURE__ */ new Set([...local, n.name]));
      return;
    }
    if (n.type === "call" && program.functions.has(n.name) && !seen.has(n.name)) {
      seen.add(n.name);
      const fn = program.functions.get(n.name);
      dependencies(fn.body, /* @__PURE__ */ new Set([...fn.params, ...fn.locals]));
    }
    for (const v of Object.values(n)) dependencies(v, local);
  }
  __name(dependencies, "dependencies");
  dependencies(expression);
  for (const row of program.body) {
    let input = false;
    walk(row, (n) => {
      if (n.type === "call" && n.name.startsWith("input.")) input = true;
    });
    if (input) selected.add(row);
  }
  for (const name of needed) {
    let found = false;
    for (const row of program.body) {
      if (row.type === "function") continue;
      let assigns = false;
      walk(row, (n) => {
        if (n.type === "assign" && n.names.includes(name)) assigns = true;
      });
      if (assigns) {
        found = true;
        if (!selected.has(row)) {
          selected.add(row);
          dependencies(row);
        }
      }
    }
    if (!found) throw new ScriptError("SECURITY_EXPRESSION", "No independent HTF binding for " + name, expression);
  }
  const derived = { ...program, body: program.body.filter((row) => selected.has(row)), plots: [], marks: [], alerts: [], strategy: null, securityExpression: expression };
  programs.add(derived);
  return derived;
}
__name(securityProgram, "securityProgram");

export {
  LIMITS,
  ScriptError,
  MATH,
  TA,
  SOURCES,
  COLORS,
  tokenize,
  compileScript,
  isProgram,
  diagnostics,
  securityProgram
};
