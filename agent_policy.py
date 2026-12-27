#!/usr/bin/env python3
"""Rechtegrenzen für den Chart-Dialog-Agenten (A12).

Der Agent im Chart-Dialog darf ausschließlich Chart-/Pine-Aktionen ausführen.
Software-Code (serve.py, site/*, tools/*, app/*, Tests, Doku …) und Secrets
(.env, Token-Dateien) bleiben gesperrt. Schreibpfade sind auf `pine/`,
`results/` und Chart-State beschränkt. Die Prüfung ist als Allowlist
(fail-closed) umgesetzt und wird serverseitig auf Tool-Events angewendet.
"""

from __future__ import annotations

import json
import os
import re
from pathlib import Path

AGENT_MODE = "chart-only"
ALLOWED_ACTIONS = (
    "chat.message",
    "chart.context",
    "chart.data.read",
    "chart.focus.read",
    "chart.focus.write",
    "pine.run",
    "pine.sweep",
    "pine.sweep.load",
    "screener.run",
    "chart.command",
)
ALLOWED_WRITE_PREFIXES = (
    "pine/",
    "results/",
    "state/",
    ".rhcharting/state/",
)
ALLOWED_READ_PREFIXES = (
    "pine/",
    "results/",
    "state/",
    ".rhcharting/state/",
)
SOFTWARE_PATH_PREFIXES = (
    "serve.py",
    "site/",
    "tools/",
    "app/",
    "tests/",
    "docs/",
    ".opencode/",
    "wissen/",
    "agent_bridge.py",
    "agent_chat.py",
    "agent_context.py",
    "agent_policy.py",
    "focus_marks.py",
    "pine_files.py",
    "pine_loop.py",
    "pine_sweep.py",
    "screener.py",
    "storage.py",
    "bundle_io.py",
    "data_service.py",
    "build_data.py",
    "batch_stocks.py",
    "fetch_data.py",
    "check_openpinescript_version.py",
    "README.md",
    "AGENTS.md",
)
ALLOWED_CHART_TOOLS = {
    "getstate", "screenshot", "context", "data", "focus", "pine", "sweep", "screen",
    "chartctl", "drawline", "drawing", "removedrawing", "setrange", "scrolltotime",
    "addindicator", "removeindicator", "setappearance", "settheme", "replay",
    "listcommands", "settimeframe", "rh",
}
CHARTCTL_CMD_RE = re.compile(r"^python3\s+tools/chartctl\.py(?:\s+[^;&|`$><\n\r\\]*)?$")
SHELL_METACHARS = (";", "&", "|", "`", "$", ">", "<", "\n", "\r", "\\")


def _result(allowed, action, resource=None, code=None, reason=None):
    return {
        "allowed": bool(allowed),
        "action": action,
        "resource": resource,
        "code": code,
        "reason": reason,
    }


def _deny(action, resource=None, code="PERMISSION_DENIED", reason="Aktion im Agentenmodus nicht erlaubt"):
    return _result(False, action, resource, code, reason)


def _resolve_repo_path(path, base_dir):
    if not isinstance(path, str) or not path.strip():
        return None, "Pfad fehlt"
    raw = path.strip()
    if "\x00" in raw:
        return None, "Pfad enthält ungültige Zeichen"
    root = Path(base_dir or ".").resolve()
    candidate = Path(raw)
    if not candidate.is_absolute():
        candidate = root / candidate
    try:
        resolved = candidate.resolve()
        rel = resolved.relative_to(root)
    except (ValueError, OSError):
        return None, f"Pfad außerhalb des Repositorys: {raw}"
    rel_posix = rel.as_posix()
    if not rel_posix or rel_posix == ".":
        return None, f"Ungültiger Pfad: {raw}"
    return rel_posix, None


def _is_secret_path(rel):
    lower = rel.lower()
    name = lower.rsplit("/", 1)[-1]
    if name == ".env" or (name.startswith(".env.") and not name.endswith(".env.example")):
        return True
    if name in (".env.example",):
        return False
    if any(token in name for token in ("token", "secret", "credential", "password", "api_key", "apikey")):
        return True
    if lower.startswith(".rhcharting/") and not lower.startswith(".rhcharting/state/"):
        if lower.endswith(".json") and lower.startswith(".rhcharting/state/"):
            return False
        if any(token in lower for token in ("token", "secret")):
            return True
    if name in ("config.json", "id_rsa", "id_ed25519"):
        return True
    return False


def check_write_path(path, base_dir="."):
    """Erlaubt Schreiben nur in pine/, results/ und Chart-State; alles andere ist gesperrt."""
    rel, err = _resolve_repo_path(path, base_dir)
    if rel is None:
        return _deny("edit", str(path), "PATH_BLOCKED", err)
    if _is_secret_path(rel):
        return _deny("edit", rel, "SECRET_BLOCKED",
                     f"Secret-/Token-Datei im Agentenmodus gesperrt: {rel}")
    if rel.startswith(ALLOWED_WRITE_PREFIXES):
        return _result(True, "edit", rel)
    if rel.startswith(SOFTWARE_PATH_PREFIXES):
        return _deny("edit", rel, "CODE_PATH_BLOCKED",
                     f"Software-Code im Agentenmodus gesperrt: {rel}")
    return _deny("edit", rel, "WRITE_PATH_BLOCKED",
                 f"Schreibpfad außerhalb pine/, results/ und Chart-State gesperrt: {rel}")


def check_read_path(path, base_dir="."):
    """Erlaubt Lesen nur in pine/, results/ und Chart-State; Secrets immer gesperrt."""
    rel, err = _resolve_repo_path(path, base_dir)
    if rel is None:
        return _deny("read", str(path), "PATH_BLOCKED", err)
    if _is_secret_path(rel):
        return _deny("read", rel, "SECRET_BLOCKED",
                     f"Secret-/Token-Datei im Agentenmodus gesperrt: {rel}")
    if rel.startswith(ALLOWED_READ_PREFIXES):
        return _result(True, "read", rel)
    if rel.startswith(SOFTWARE_PATH_PREFIXES):
        return _deny("read", rel, "CODE_PATH_BLOCKED",
                     f"Software-Code darf im Agentenmodus nicht gelesen werden: {rel}")
    return _deny("read", rel, "READ_PATH_BLOCKED",
                 f"Dateizugriff im Agentenmodus nur auf pine/, results/ und Chart-State erlaubt: {rel}")


def check_shell_command(command):
    """Erlaubt nur gescopte chartctl-Aufrufe ohne Shell-Metazeichen."""
    if not isinstance(command, str) or not command.strip():
        return _deny("shell", "", "SHELL_BLOCKED", "Leerer oder ungültiger Shell-Befehl")
    cmd = command.strip()
    if any(ch in cmd for ch in SHELL_METACHARS) or "--file" in cmd and ".env" in cmd:
        return _deny("shell", cmd[:240], "SHELL_BLOCKED",
                     "Shell-Metazeichen/Umleitungen sind im Agentenmodus gesperrt")
    if CHARTCTL_CMD_RE.match(cmd):
        return _result(True, "shell", cmd)
    return _deny("shell", cmd[:240], "SHELL_BLOCKED",
                 "Generischer Shell-Zugriff gesperrt – nur python3 tools/chartctl.py … erlaubt")


_FIELD_KEYS = ("path", "filePath", "file_path", "file", "target", "resource",
               "command", "cmd")


def _extract_fields(event):
    fields = {}
    if not isinstance(event, dict):
        return fields
    for key in _FIELD_KEYS:
        if key in event and event[key] is not None:
            fields.setdefault(key, event[key])
    if isinstance(event.get("input"), dict):
        for key in _FIELD_KEYS:
            if key in event["input"] and event["input"][key] is not None:
                fields.setdefault(key, event["input"][key])
    detail = event.get("detail")
    if isinstance(detail, dict):
        for key in _FIELD_KEYS:
            if key in detail and detail[key] is not None and key not in fields:
                fields[key] = detail[key]
        for nested in ("input", "args", "parameters"):
            if isinstance(detail.get(nested), dict):
                for key in _FIELD_KEYS:
                    if key in detail[nested] and detail[nested][key] is not None and key not in fields:
                        fields[key] = detail[nested][key]
    elif isinstance(detail, str):
        text = detail.strip()
        if text.endswith(" …"):
            text = text[:-2].rstrip()
        try:
            parsed = json.loads(text)
            if isinstance(parsed, dict):
                for key in _FIELD_KEYS:
                    if key in parsed and key not in fields:
                        fields[key] = parsed[key]
        except Exception:
            if "command" not in fields:
                fields["_raw"] = text
    return fields


def _extract_target(event, fields):
    for key in ("filePath", "file_path", "path", "file", "target", "resource"):
        value = fields.get(key)
        if isinstance(value, str) and value.strip():
            return value
    return None


def _extract_command(event, fields):
    for key in ("command", "cmd"):
        value = fields.get(key)
        if isinstance(value, str) and value.strip():
            return value
        if isinstance(value, list):
            return " ".join(str(v) for v in value)
    if isinstance(fields.get("_raw"), str):
        return fields["_raw"]
    return ""


def _acp_raw_input(tool_call):
    if not isinstance(tool_call, dict):
        return {}
    raw = tool_call.get("rawInput")
    if raw is None:
        raw = tool_call.get("input")
    if isinstance(raw, dict):
        return raw
    if isinstance(raw, str):
        text = raw.strip()
        if text.startswith("{"):
            try:
                parsed = json.loads(text)
                if isinstance(parsed, dict):
                    return parsed
            except Exception:
                pass
        return {"command": text}
    if isinstance(raw, list):
        return {"command": " ".join(str(v) for v in raw)}
    return {}


def _acp_tool_kind(tool_call):
    kind = str((tool_call or {}).get("kind") or "").strip().lower()
    if kind in ("edit", "delete", "move", "write", "patch"):
        return "edit"
    if kind in ("read", "search"):
        return "read"
    if kind in ("execute", "terminal", "shell"):
        return "execute"
    return kind or "other"


def acp_tool_call_to_event(tool_call):
    """Mappt einen ACP-ToolCall auf ein normalisiertes Chat-Tool-Event."""
    call = tool_call if isinstance(tool_call, dict) else {}
    kind = _acp_tool_kind(call)
    raw = _acp_raw_input(call)
    title = str(call.get("title") or "").strip()
    title_lower = title.lower()
    # ACP-Adapter liefern teils nur Titel/RawInput statt eines Kinds.
    if kind == "other":
        if raw.get("command") or raw.get("cmd"):
            kind = "execute"
        elif title_lower.startswith(("read ", "open ", "view ", "cat ")):
            kind = "read"
        elif title_lower.startswith(("write ", "edit ", "patch ", "create ", "delete ", "move ")):
            kind = "edit"
    if kind == "read":
        name = "read"
    elif kind == "edit":
        name = "edit"
    elif kind == "execute":
        name = "bash"
    else:
        name = title or kind
    ev = {
        "type": "tool",
        "name": name,
        "status": str(call.get("status") or "running"),
    }
    call_id = call.get("toolCallId") or call.get("callId") or call.get("id")
    if isinstance(call_id, str) and call_id.strip():
        ev["callId"] = call_id.strip()
    if title:
        ev["title"] = title[:240]
    if raw:
        ev["input"] = raw
        for key in ("path", "filePath", "file_path", "file", "target", "resource",
                    "command", "cmd"):
            if key in raw and raw[key] is not None:
                ev[key] = raw[key]
    return ev


def classify_acp_tool_call(tool_call, base_dir=".", permissions=None):
    """Prüft einen ACP-ToolCall/Permission-Request serverseitig (A12/A21)."""
    event = acp_tool_call_to_event(tool_call)
    name = str(event.get("name") or "").strip().lower()
    raw = _acp_raw_input(tool_call)
    kind = _acp_tool_kind(tool_call)
    # Permission-Grenzen des Dialogs zusätzlich zur Allowlist beachten.
    if isinstance(permissions, dict):
        if kind == "read" and not permissions.get("read", True):
            return _deny("read", None, "PERMISSION_REQUIRED",
                         "Lesen ist im Chart-Dialog nicht freigegeben")
        if kind == "edit" and not permissions.get("write", False):
            return _deny("edit", None, "PERMISSION_REQUIRED",
                         "Schreiben/Ändern ist im Chart-Dialog nicht freigegeben")
        if kind == "execute" and not permissions.get("execute", False):
            command = _extract_command(event, raw)
            if re.search(r"chartctl\.py\s+pine\b", command):
                return _deny("shell", None, "PERMISSION_REQUIRED",
                             "Pine-Ausführen ist im Chart-Dialog nicht freigegeben")
    if kind == "read":
        target = _extract_target(event, raw)
        if not target:
            return _deny("read", None, "PATH_BLOCKED",
                         "Dateizugriff ohne Pfad im Agentenmodus nicht erlaubt")
        decision = check_read_path(target, base_dir)
        if decision["allowed"]:
            return decision
        return decision
    if kind == "edit":
        target = _extract_target(event, raw)
        if not target:
            return _deny("edit", None, "PATH_BLOCKED",
                         "Edit ohne Zielpfad im Agentenmodus nicht erlaubt")
        return check_write_path(target, base_dir)
    if kind == "execute":
        command = _extract_command(event, raw)
        return check_shell_command(command)
    # Unbekannte/andere ACP-Tools (fetch, search, delete, move, …) bleiben gesperrt.
    return _deny(name or "tool", None, "TOOL_BLOCKED",
                 f"Tool '{name or kind}' im Agentenmodus nicht erlaubt")


def classify_tool_event(event, base_dir="."):
    """Prüft ein gemeldetes Agent-Tool-Event gegen die Server-Allowlist."""
    name = str((event or {}).get("name") or "").strip().lower()
    fields = _extract_fields(event)
    if name in ("edit", "write", "patch", "multiedit", "apply_patch"):
        target = _extract_target(event, fields)
        if not target:
            return _deny("edit", None, "PATH_BLOCKED", "Edit ohne Zielpfad im Agentenmodus nicht erlaubt")
        return check_write_path(target, base_dir)
    if name in ("read", "view", "cat"):
        target = _extract_target(event, fields)
        if not target:
            return _deny("read", None, "PATH_BLOCKED", "Dateizugriff ohne Pfad im Agentenmodus nicht erlaubt")
        return check_read_path(target, base_dir)
    if name in ("bash", "shell", "execute", "terminal"):
        return check_shell_command(_extract_command(event, fields))
    if name.startswith("rh.") or name in ALLOWED_CHART_TOOLS:
        return _result(True, "chart.command", name)
    if name in ("glob", "grep", "webfetch", "websearch", "skill", "subagent", "task"):
        return _deny(name, None, "TOOL_BLOCKED",
                     f"Generischer Zugriff ({name}) im Agentenmodus nicht erlaubt")
    return _deny(name or "tool", None, "TOOL_BLOCKED",
                 f"Tool '{name or 'unbekannt'}' im Agentenmodus nicht erlaubt")


def is_allowed_action(action):
    return isinstance(action, str) and action in ALLOWED_ACTIONS


def authorize_action(action, *, base_dir=".", path=None, command=None, tool_event=None):
    """Zentrale Server-Allowlist für Agentenaktionen."""
    if tool_event is not None:
        return classify_tool_event(tool_event, base_dir)
    if not is_allowed_action(action):
        return _deny(str(action or "unknown"), None, "ACTION_BLOCKED",
                     f"Aktion '{action}' ist im Agentenmodus nicht erlaubt")
    if path is not None:
        decision = check_write_path(path, base_dir)
        if not decision["allowed"]:
            return decision
    if command is not None:
        decision = check_shell_command(command)
        if not decision["allowed"]:
            return decision
    return _result(True, str(action))
