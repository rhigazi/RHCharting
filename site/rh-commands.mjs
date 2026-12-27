// RHCharting-Plugin-Befehle (rh.*) für die Agent-Bridge.
// Reine Dispatcher-Logik ohne DOM: validierte Befehle an die Plugin-Handles aus
// site/index.html weiterreichen. Lumen-Kernbefehle laufen über chart.exec().

export const RH_COMMANDS = Object.freeze([
  "rh.plugins.list",
  "rh.volumeProfile.get",
  "rh.volumeProfile.set",
  "rh.volumeProfile.add",
  "rh.volumeProfile.remove",
  "rh.volumeProfile.clear",
  "rh.globalLines.get",
  "rh.globalLines.set",
  "rh.globalLines.add",
  "rh.globalLines.remove",
  "rh.globalLines.clear",
  "rh.rsiLines.get",
  "rh.rsiLines.set",
  "rh.rsiLines.setLevels",
  "rh.rsiLines.reset",
  "rh.fib.get",
  "rh.fib.setEnabled",
  "rh.fiftyPercent.get",
  "rh.fiftyPercent.add",
  "rh.fiftyPercent.materialize",
  "rh.fiftyPercent.clear",
  "rh.knockoutLabel.get",
  "rh.knockoutLabel.reset",
  "rh.barCount.get",
  "rh.barCount.add",
  "rh.barCount.remove",
  "rh.barCount.clear",
  "rh.focus.list",
  "rh.focus.get",
  "rh.focus.add",
  "rh.focus.remove",
  "rh.focus.clear",
]);

export const RH_READ_ONLY_COMMANDS = Object.freeze(new Set([
  "rh.plugins.list",
  "rh.volumeProfile.get",
  "rh.globalLines.get",
  "rh.rsiLines.get",
  "rh.fib.get",
  "rh.fiftyPercent.get",
  "rh.knockoutLabel.get",
  "rh.barCount.get",
  "rh.focus.list",
  "rh.focus.get",
]));

class CommandError extends Error {
  constructor(code, message, path = "$") {
    super(message);
    this.code = code;
    this.path = path;
  }
}

function fail(code, message, path = "$") {
  return { ok: false, error: { code, message, path } };
}

function isObject(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function requireString(value, path) {
  if (typeof value !== "string" || !value.trim()) {
    throw new CommandError("VALIDATION", "Nicht-leerer String erwartet", path);
  }
  return value.trim();
}

function requireFinite(value, path, { positive = false, min = -Infinity, max = Infinity } = {}) {
  const n = Number(value);
  if (!Number.isFinite(n) || (positive && n <= 0) || n < min || n > max) {
    throw new CommandError("VALIDATION", "Gültige Zahl erwartet", path);
  }
  return n;
}

function requireInteger(value, path, { min = 0 } = {}) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min) {
    throw new CommandError("VALIDATION", `Ganze Zahl >= ${min} erwartet`, path);
  }
  return n;
}

function requirePlugin(plugins, name) {
  const plugin = plugins && plugins[name];
  if (!plugin) {
    throw new CommandError("PLUGIN_UNAVAILABLE", `Plugin '${name}' ist nicht geladen`, "$.cmd");
  }
  return plugin;
}

function normalizeProfileList(value) {
  if (!Array.isArray(value)) {
    throw new CommandError("VALIDATION", "profiles muss ein Array sein", "$.profiles");
  }
  if (value.length > 200) {
    throw new CommandError("VALIDATION", "Zu viele Profile (max. 200)", "$.profiles");
  }
  return value.map((p, i) => {
    if (!isObject(p)) throw new CommandError("VALIDATION", "Profil muss ein Objekt sein", `$.profiles[${i}]`);
    const out = {
      t1: requireFinite(p.t1, `$.profiles[${i}].t1`, { positive: true }),
      t2: requireFinite(p.t2, `$.profiles[${i}].t2`, { positive: true }),
    };
    if (p.id !== undefined) out.id = requireString(p.id, `$.profiles[${i}].id`);
    if (p.bins !== undefined) out.bins = requireInteger(p.bins, `$.profiles[${i}].bins`, { min: 4 });
    return out;
  });
}

export function createRhCommandExecutor({
  plugins = {},
  isReadOnly = () => false,
} = {}) {
  async function run(command) {
    if (!isObject(command) || typeof command.cmd !== "string") {
      return fail("VALIDATION", "command.cmd fehlt", "$.cmd");
    }
    const cmd = command.cmd;
    if (!RH_COMMANDS.includes(cmd)) {
      return fail("UNKNOWN_COMMAND", `Unbekannter rh-Befehl: ${cmd}`, "$.cmd");
    }
    if (isReadOnly() && !RH_READ_ONLY_COMMANDS.has(cmd)) {
      return fail("READ_ONLY", `Befehl '${cmd}' ist im Read-only-Modus nicht erlaubt`, "$.cmd");
    }

    let p;
    let result;
    switch (cmd) {
      case "rh.plugins.list":
        return {
          ok: true,
          data: {
            plugins: Object.keys(plugins).filter((k) => plugins[k]),
            commands: [...RH_COMMANDS],
          },
        };

      case "rh.volumeProfile.get":
        p = requirePlugin(plugins, "volumeProfile");
        return { ok: true, data: { profiles: await p.getProfiles() } };
      case "rh.volumeProfile.set": {
        p = requirePlugin(plugins, "volumeProfile");
        const profiles = normalizeProfileList(command.profiles);
        const out = await p.setProfiles(profiles);
        return { ok: true, data: { profiles: out || profiles } };
      }
      case "rh.volumeProfile.add": {
        p = requirePlugin(plugins, "volumeProfile");
        if (!isObject(command.profile)) {
          throw new CommandError("VALIDATION", "profile muss ein Objekt sein", "$.profile");
        }
        const [profile] = normalizeProfileList([command.profile]);
        const out = await p.addProfile(profile);
        return { ok: true, data: { profiles: out } };
      }
      case "rh.volumeProfile.remove": {
        p = requirePlugin(plugins, "volumeProfile");
        const id = requireString(command.id, "$.id");
        const out = await p.removeProfile(id);
        return { ok: true, data: { profiles: out } };
      }
      case "rh.volumeProfile.clear":
        p = requirePlugin(plugins, "volumeProfile");
        return { ok: true, data: { profiles: await p.setProfiles([]) } };

      case "rh.globalLines.get":
        p = requirePlugin(plugins, "globalLines");
        return { ok: true, data: { lines: await p.getLines() } };
      case "rh.globalLines.set": {
        p = requirePlugin(plugins, "globalLines");
        if (!Array.isArray(command.lines)) {
          throw new CommandError("VALIDATION", "lines muss ein Array sein", "$.lines");
        }
        if (command.lines.length > 200) {
          throw new CommandError("VALIDATION", "Zu viele Linien (max. 200)", "$.lines");
        }
        const lines = command.lines.map((line, i) => {
          if (!isObject(line)) throw new CommandError("VALIDATION", "Linie muss ein Objekt sein", `$.lines[${i}]`);
          const out = { time: requireFinite(line.time, `$.lines[${i}].time`, { positive: true }) };
          if (line.id !== undefined) out.id = requireString(line.id, `$.lines[${i}].id`);
          return out;
        });
        return { ok: true, data: { lines: await p.setLines(lines) } };
      }
      case "rh.globalLines.add": {
        p = requirePlugin(plugins, "globalLines");
        const line = { time: requireFinite(command.time, "$.time", { positive: true }) };
        if (command.id !== undefined) line.id = requireString(command.id, "$.id");
        return { ok: true, data: { lines: await p.addLine(line) } };
      }
      case "rh.globalLines.remove": {
        p = requirePlugin(plugins, "globalLines");
        const id = requireString(command.id, "$.id");
        return { ok: true, data: { lines: await p.removeLine(id) } };
      }
      case "rh.globalLines.clear":
        p = requirePlugin(plugins, "globalLines");
        return { ok: true, data: { lines: await p.clear() } };

      case "rh.rsiLines.get":
        p = requirePlugin(plugins, "rsiLines");
        return { ok: true, data: { lines: await p.getLines() } };
      case "rh.rsiLines.set": {
        p = requirePlugin(plugins, "rsiLines");
        if (!Array.isArray(command.lines)) {
          throw new CommandError("VALIDATION", "lines muss ein Array sein", "$.lines");
        }
        if (command.lines.length > 2) {
          throw new CommandError("VALIDATION", "Maximal 2 RSI-Linien", "$.lines");
        }
        const lines = command.lines.map((line, i) => {
          if (!isObject(line)) throw new CommandError("VALIDATION", "Linie muss ein Objekt sein", `$.lines[${i}]`);
          const out = { value: requireFinite(line.value, `$.lines[${i}].value`, { min: 0, max: 100 }) };
          if (line.id !== undefined) out.id = requireString(line.id, `$.lines[${i}].id`);
          return out;
        });
        return { ok: true, data: { lines: await p.setLines(lines) } };
      }
      case "rh.rsiLines.setLevels": {
        p = requirePlugin(plugins, "rsiLines");
        const high = requireFinite(command.high, "$.high", { min: 0, max: 100 });
        const low = requireFinite(command.low, "$.low", { min: 0, max: 100 });
        return { ok: true, data: { lines: await p.setLevels({ high, low }) } };
      }
      case "rh.rsiLines.reset":
        p = requirePlugin(plugins, "rsiLines");
        return { ok: true, data: { lines: await p.reset() } };

      case "rh.fib.get":
        p = requirePlugin(plugins, "fibEnhance");
        return { ok: true, data: await p.getState() };
      case "rh.fib.setEnabled": {
        p = requirePlugin(plugins, "fibEnhance");
        if (typeof command.enabled !== "boolean") {
          throw new CommandError("VALIDATION", "enabled muss ein Boolean sein", "$.enabled");
        }
        await p.setEnabled(command.enabled);
        return { ok: true, data: await p.getState() };
      }

      case "rh.fiftyPercent.get":
        p = requirePlugin(plugins, "fiftyPercent");
        return { ok: true, data: { ranges: await p.getRanges() } };
      case "rh.fiftyPercent.add": {
        p = requirePlugin(plugins, "fiftyPercent");
        const t1 = requireFinite(command.t1, "$.t1", { positive: true });
        const t2 = requireFinite(command.t2, "$.t2", { positive: true });
        return { ok: true, data: { ranges: await p.addRange(Math.min(t1, t2), Math.max(t1, t2)) } };
      }
      case "rh.fiftyPercent.materialize": {
        p = requirePlugin(plugins, "fiftyPercent");
        const index = command.index === undefined ? undefined : requireInteger(command.index, "$.index");
        return { ok: true, data: { result: await p.materializeAt(index), ranges: await p.getRanges() } };
      }
      case "rh.fiftyPercent.clear":
        p = requirePlugin(plugins, "fiftyPercent");
        return { ok: true, data: { ranges: await p.clear() } };

      case "rh.knockoutLabel.get":
        p = requirePlugin(plugins, "knockoutLabel");
        return { ok: true, data: { items: await p.getItems() } };
      case "rh.knockoutLabel.reset":
        p = requirePlugin(plugins, "knockoutLabel");
        return { ok: true, data: { items: await p.resetOffsets() } };

      case "rh.barCount.get":
        p = requirePlugin(plugins, "barCount");
        return { ok: true, data: { items: await p.getItems() } };
      case "rh.barCount.add": {
        p = requirePlugin(plugins, "barCount");
        const t1 = requireFinite(command.t1, "$.t1", { positive: true });
        const t2 = requireFinite(command.t2, "$.t2", { positive: true });
        const range = { t1: Math.min(t1, t2), t2: Math.max(t1, t2) };
        if (command.p1 !== undefined) range.p1 = requireFinite(command.p1, "$.p1");
        if (command.p2 !== undefined) range.p2 = requireFinite(command.p2, "$.p2");
        return { ok: true, data: { items: await p.addRange(range) } };
      }
      case "rh.barCount.remove": {
        p = requirePlugin(plugins, "barCount");
        const index = requireInteger(command.index, "$.index");
        return { ok: true, data: { items: await p.removeAt(index) } };
      }
      case "rh.barCount.clear":
        p = requirePlugin(plugins, "barCount");
        return { ok: true, data: { items: await p.clear() } };

      case "rh.focus.list":
      case "rh.focus.get":
        p = requirePlugin(plugins, "focusMarks");
        return { ok: true, data: { marks: await p.getMarks() } };
      case "rh.focus.add": {
        p = requirePlugin(plugins, "focusMarks");
        const raw = isObject(command.mark) ? command.mark : command;
        const kind = raw.kind === undefined ? "pin" : String(raw.kind).trim().toLowerCase();
        if (kind !== "pin" && kind !== "rect") {
          throw new CommandError("VALIDATION", "kind muss pin oder rect sein", "$.kind");
        }
        const mark = { kind };
        if (kind === "pin") {
          mark.time = requireFinite(raw.time, "$.time", { positive: true });
          mark.price = requireFinite(raw.price, "$.price");
        } else {
          mark.t1 = requireFinite(raw.t1, "$.t1", { positive: true });
          mark.t2 = requireFinite(raw.t2, "$.t2", { positive: true });
          mark.p1 = requireFinite(raw.p1, "$.p1");
          mark.p2 = requireFinite(raw.p2, "$.p2");
        }
        if (raw.note !== undefined) {
          if (typeof raw.note !== "string") throw new CommandError("VALIDATION", "note muss ein String sein", "$.note");
          mark.note = raw.note.slice(0, 500);
        }
        if (raw.id !== undefined) mark.id = requireString(raw.id, "$.id");
        const created = await p.addMark(mark);
        return { ok: true, data: { marks: await p.getMarks(), mark: created } };
      }
      case "rh.focus.remove": {
        p = requirePlugin(plugins, "focusMarks");
        const id = requireString(command.id, "$.id");
        await p.removeMark(id);
        return { ok: true, data: { marks: await p.getMarks() } };
      }
      case "rh.focus.clear": {
        p = requirePlugin(plugins, "focusMarks");
        await p.clear();
        return { ok: true, data: { marks: await p.getMarks() } };
      }
      default:
        throw new CommandError("UNKNOWN_COMMAND", `Unbekannter rh-Befehl: ${cmd}`, "$.cmd");
    }
  }

  return async function execute(command) {
    try {
      return await run(command);
    } catch (error) {
      if (error instanceof CommandError) {
        return fail(error.code, error.message, error.path);
      }
      return fail("OPERATION_FAILED", error && error.message ? error.message : String(error), "$");
    }
  };
}
