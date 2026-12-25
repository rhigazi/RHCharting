/* Readable contributor build; production uses direct.mjs. */
import {
  __name
} from "./direct-dev-chunk-XDJNM3OZ.mjs";

// src/agent-bridge.mjs
function checkedAgentBridge(options) {
  if (options === void 0) return null;
  if (!options || typeof options !== "object" || Array.isArray(options) || Object.keys(options).some((k) => !["origin", "readOnly", "id"].includes(k))) throw TypeError("agentBridge requires origin/readOnly/id");
  if (options.readOnly !== void 0 && typeof options.readOnly !== "boolean") throw TypeError("agentBridge.readOnly must be boolean");
  if (options.id !== void 0 && (typeof options.id !== "string" || !options.id || options.id.length > 200)) throw TypeError("agentBridge.id must be a nonempty string");
  const origins = Object.hasOwn(options, "origin") ? options.origin : [];
  if (!Array.isArray(origins) || origins.some((origin) => {
    try {
      return typeof origin !== "string" || !/^https?:/.test(origin) || new URL(origin).origin !== origin;
    } catch {
      return true;
    }
  })) throw TypeError("agentBridge.origin requires exact http(s) origins; no wildcard");
  return { ...options, origin: [...new Set(origins)] };
}
__name(checkedAgentBridge, "checkedAgentBridge");
function attachAgentBridge({ window: win, options, id, exec, closed }) {
  if (!options?.origin.length) return () => {
  };
  const listener = /* @__PURE__ */ __name(async (event) => {
    const d = event.data;
    if (!options.origin.includes(event.origin) || !event.source || typeof event.source.postMessage !== "function" || d?.type !== "lumen:agent" || d.chart !== id || typeof d.id !== "string" || d.id.length > 128) return;
    const result = await exec(d.command);
    if (!closed()) event.source.postMessage({ type: "lumen:agent:result", chart: id, id: d.id, result }, event.origin);
  }, "listener");
  win.addEventListener("message", listener);
  return () => win.removeEventListener("message", listener);
}
__name(attachAgentBridge, "attachAgentBridge");
export {
  attachAgentBridge,
  checkedAgentBridge
};
