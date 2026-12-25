/* Readable contributor build; production uses direct.mjs. */
import {
  ScriptError,
  compileScript,
  diagnostics
} from "./direct-dev-chunk-X7KJZFVQ.mjs";
import {
  __name
} from "./direct-dev-chunk-XDJNM3OZ.mjs";

// src/script-compile.mjs
var isPineInput = /* @__PURE__ */ __name((source) => typeof source === "string" && !/^\s*\/\/@version=lumen1\b/.test(source) && (/\/\/@version\s*=\s*[456]\b/.test(source) || /^\s*(?:indicator|strategy|library|study)\s*\(/m.test(source)), "isPineInput");
async function compileUserScript(source, options) {
  return isPineInput(source) ? (await import("./direct-dev-pine-compat-AF6H5BPM.mjs")).compilePine(source, options) : compileScript(source);
}
__name(compileUserScript, "compileUserScript");
async function analyzeScript(source, options) {
  if (/^\s*import\s/m.test(source) && options?.libraryScope) {
    const { createLocalLibraries } = await import("./direct-dev-pine-libraries-RP544FLJ.mjs");
    options = { libraries: createLocalLibraries({ storage: options.libraryStorage, scope: /* @__PURE__ */ __name(() => options.libraryScope, "scope") }).list() };
  }
  if (isPineInput(source)) return (await import("./direct-dev-pine-compat-AF6H5BPM.mjs")).analyzePine(source, options);
  const result = diagnostics(source);
  return { mode: "lumen", supported: result.ok, partial: false, canRun: result.ok, unsupported: result.diagnostics.map((d) => ({ ...d, severity: "error", snippet: typeof source === "string" ? source.split("\n")[d.line - 1] || "" : "", suggestion: "Use the documented Lumen subset." })), infos: [] };
}
__name(analyzeScript, "analyzeScript");
async function compileUserDiagnostics(source, options) {
  try {
    const p = await compileUserScript(source, options);
    return { ok: true, diagnostics: [], name: p.name, overlay: p.overlay, plots: p.library ? 0 : p.plots.length, report: p.compatReport, library: p.library };
  } catch (e) {
    return { ok: false, diagnostics: [e instanceof ScriptError ? e.diagnostic() : { code: "COMPILE", message: "Invalid script", line: 1, col: 1 }], report: isPineInput(source) ? await analyzeScript(source, options) : void 0 };
  }
}
__name(compileUserDiagnostics, "compileUserDiagnostics");
function analyze(source, api, { storage, scope }) {
  return api ? api.analyze(source) : analyzeScript(source, { libraryStorage: storage, libraryScope: scope() });
}
__name(analyze, "analyze");

export {
  isPineInput,
  compileUserScript,
  analyzeScript,
  compileUserDiagnostics,
  analyze
};
