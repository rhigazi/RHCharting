// Agent-Aktionen (A5): Undo-Stack für Zeichnungs-/Indikatoränderungen des Agenten.
// Snapshot/Undo sind als reine Controller-Logik ohne DOM testbar.

export const UNDOABLE_CORE_COMMANDS = Object.freeze(new Set([
  "drawLine",
  "removeDrawing",
  "placePosition",
  "addIndicator",
  "removeIndicator",
  "updateIndicator",
]));

export function createUndoController({ chart, maxEntries = 20 } = {}) {
  const stack = [];

  function shouldCapture(command) {
    return !!command && typeof command.cmd === "string"
      && UNDOABLE_CORE_COMMANDS.has(command.cmd);
  }

  async function capture() {
    let indicators = [];
    try {
      const state = await chart.exec({ cmd: "getState" });
      if (state && state.ok && state.data && Array.isArray(state.data.indicators)) {
        indicators = state.data.indicators;
      }
    } catch { /* ohne Indikatoren weiter */ }
    let drawings = { version: 3, drawings: [] };
    try {
      drawings = chart.drawings.export();
    } catch { /* leer */ }
    return {
      drawings: structuredClone(drawings),
      indicators: structuredClone(indicators),
    };
  }

  function record(command, id, snapshot) {
    if (!snapshot || !command) return null;
    const entry = {
      id: id || ("act-" + Date.now()),
      cmd: command.cmd,
      at: new Date().toISOString(),
      snapshot,
    };
    stack.push(entry);
    while (stack.length > maxEntries) stack.shift();
    return { id: entry.id, cmd: entry.cmd, at: entry.at };
  }

  async function restore(snapshot) {
    if (!snapshot) throw new Error("Kein Undo-Snapshot vorhanden");
    chart.drawings.import(snapshot.drawings || { version: 3, drawings: [] });
    const wanted = Array.isArray(snapshot.indicators) ? snapshot.indicators : [];
    const wantedKeys = new Set(wanted.map((item) => item.key));
    const current = chart.indicators.list();
    for (const item of current) {
      if (!wantedKeys.has(item.key)) chart.indicators.remove(item.key);
    }
    for (const item of wanted) {
      const existing = chart.indicators.list().find((x) => x.key === item.key);
      if (!existing) chart.indicators.add(item.id, item.params || {});
      else if (JSON.stringify(existing.params || {}) !== JSON.stringify(item.params || {})) {
        chart.indicators.update(item.key, item.params || {});
      }
    }
    if (chart.indicators && typeof chart.indicators.ready === "function") {
      try { await chart.indicators.ready(); } catch { /* ignore */ }
    }
  }

  async function undo() {
    if (!stack.length) {
      return {
        ok: false,
        error: { code: "NOTHING_TO_UNDO", message: "Keine Agent-Aktion zum Rückgängigmachen", path: "$" },
      };
    }
    const entry = stack[stack.length - 1];
    try {
      await restore(entry.snapshot);
    } catch (error) {
      return {
        ok: false,
        error: {
          code: "UNDO_FAILED",
          message: error && error.message ? error.message : String(error),
          path: "$",
        },
      };
    }
    stack.pop();
    return {
      ok: true,
      data: { undone: { id: entry.id, cmd: entry.cmd, at: entry.at }, remaining: stack.length },
    };
  }

  function history() {
    return stack.map(({ snapshot, ...rest }) => rest);
  }

  return { shouldCapture, capture, record, undo, history, restore };
}
