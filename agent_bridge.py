"""Agent-Bridge: Live-Kanal zwischen OpenCode/CLI, serve.py und Chart-Browser.

Protokoll:
  - Browser hält GET /api/agent/events (SSE) offen und führt eingehende Befehle über
    Lumen (`chart.exec`) bzw. den RH-Plugin-Dispatcher aus.
  - CLI/Agent sendet POST /api/agent/command; die Anfrage wartet auf das Ergebnis aus
    dem Browser (POST /api/agent/result).
  - Screenshots (data:-URLs) werden serverseitig als Datei abgelegt.

Nur Standardbibliothek; AgentBridge ist ohne HTTP-Server testbar.
"""

from __future__ import annotations

import base64
import json
import os
import queue
import re
import secrets
import threading
import time
import uuid
from datetime import datetime, timezone

TOKEN_ENV = "RH_AGENT_TOKEN"
READONLY_ENV = "RH_AGENT_READONLY"
SCREENSHOT_DIR_ENV = "RH_AGENT_SCREENSHOT_DIR"
LOG_ENV = "RH_AGENT_LOG_FILE"
ALLOW_DESTRUCTIVE_ENV = "RH_AGENT_ALLOW_DESTRUCTIVE"
DEFAULT_TIMEOUT = 15.0
MAX_TIMEOUT = 120.0
MAX_COMMAND_BYTES = 64 * 1024
MAX_SCREENSHOT_BYTES = 12 * 1024 * 1024
CMD_PATTERN = re.compile(r"^[A-Za-z][A-Za-z0-9_.-]{0,63}$")

# Lumen-Befehle, die nur lesen (Spiegel von commandSchemas[...].readOnly in Lumen).
CORE_READ_ONLY_COMMANDS = frozenset({
    "getState",
    "listCommands",
    "screenshot",
    "script.analyze",
    "script.list",
    "script.alerts.list",
    "alerts.export",
    "layout.export",
    "watchlist.export",
    "paper.state",
})

# RHCharting-Plugin-Befehle (rh.*): lesende Befehle; alles andere ist mutierend.
RH_READ_ONLY_COMMANDS = frozenset({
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
    "rh.agent.history",
})

# Destruktive Befehle benötigen `confirm: true` (oder RH_AGENT_ALLOW_DESTRUCTIVE=1).
DESTRUCTIVE_COMMANDS = frozenset({
    "removeDrawing",
    "removeIndicator",
    "removeAlert",
    "alerts.import",
    "layout.import",
    "watchlist.import",
    "paper.reset",
    "paper.cancel",
    "rh.volumeProfile.remove",
    "rh.volumeProfile.clear",
    "rh.globalLines.remove",
    "rh.globalLines.clear",
    "rh.rsiLines.reset",
    "rh.fiftyPercent.clear",
    "rh.knockoutLabel.reset",
    "rh.barCount.remove",
    "rh.barCount.clear",
    "rh.focus.remove",
    "rh.focus.clear",
})


def is_destructive_command(command):
    return isinstance(command, dict) and command.get("cmd") in DESTRUCTIVE_COMMANDS


def _now_iso():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def error_payload(code, message, path="$"):
    return {"ok": False, "error": {"code": code, "message": message, "path": path}}


def is_read_only_command(command):
    if not isinstance(command, dict):
        return False
    cmd = command.get("cmd")
    if not isinstance(cmd, str):
        return False
    if cmd in CORE_READ_ONLY_COMMANDS:
        return True
    if cmd.startswith("rh."):
        return cmd in RH_READ_ONLY_COMMANDS
    return False


def validate_command_envelope(command):
    """Leichte Transport-Validierung; die fachliche Prüfung macht Lumen/rh-commands."""
    if not isinstance(command, dict):
        return error_payload("VALIDATION", "command muss ein JSON-Objekt sein", "$.command")
    cmd = command.get("cmd")
    if not isinstance(cmd, str) or not CMD_PATTERN.match(cmd):
        return error_payload("VALIDATION", "command.cmd fehlt oder ist ungültig", "$.command.cmd")
    try:
        size = len(json.dumps(command, ensure_ascii=False).encode("utf-8"))
    except (TypeError, ValueError):
        return error_payload("VALIDATION", "command ist nicht JSON-serialisierbar", "$.command")
    if size > MAX_COMMAND_BYTES:
        return error_payload("VALIDATION", "command ist zu groß", "$.command")
    return None


def token_path(base_dir):
    return os.path.join(base_dir, ".rhcharting", "agent_token")


def get_token(base_dir):
    """Token aus ENV oder .rhcharting/agent_token; wird bei Bedarf erzeugt."""
    env_token = os.environ.get(TOKEN_ENV, "").strip()
    if env_token:
        return env_token
    path = token_path(base_dir)
    try:
        if os.path.isfile(path):
            with open(path, encoding="utf-8") as f:
                existing = f.read().strip()
            if existing:
                return existing
    except OSError:
        pass
    directory = os.path.dirname(path)
    os.makedirs(directory, exist_ok=True)
    try:
        os.chmod(directory, 0o700)
    except OSError:
        pass
    token = secrets.token_urlsafe(32)
    tmp = f"{path}.{os.getpid()}.{threading.get_ident()}.tmp"
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        f.write(token + "\n")
    os.replace(tmp, path)
    try:
        os.chmod(path, 0o600)
    except OSError:
        pass
    return token


def read_only_from_env(override=None):
    if override is not None:
        return bool(override)
    return os.environ.get(READONLY_ENV, "").strip().lower() in ("1", "true", "yes", "on")


def allow_destructive_from_env(override=None):
    if override is not None:
        return bool(override)
    return os.environ.get(ALLOW_DESTRUCTIVE_ENV, "").strip().lower() in ("1", "true", "yes", "on")


def _brief(value, limit=600):
    try:
        text = json.dumps(value, ensure_ascii=False)
    except Exception:
        text = str(value)
    if len(text) > limit:
        text = text[:limit] + " …"
    return text


class AgentClient:
    """Ein verbundener Browser-Tab (SSE-Stream)."""

    def __init__(self, client_id, dataset="", label=""):
        self.id = client_id
        self.dataset = dataset
        self.label = label
        self.queue = queue.Queue()
        self.connected_at = time.time()
        self.last_seen = self.connected_at
        self.alive = True


class AgentBridge:
    """Verbindungs-Registry, Befehlswarteschlange und Screenshot-Ablage."""

    def __init__(self, base_dir=".", read_only=None, timeout=DEFAULT_TIMEOUT,
                 screenshot_dir=None, log_path=None, allow_destructive=None):
        self.base_dir = base_dir
        self._read_only_override = read_only
        self._allow_destructive_override = allow_destructive
        self.default_timeout = float(timeout)
        self.screenshot_dir = screenshot_dir
        self.log_path = log_path
        self._lock = threading.RLock()
        self._log_lock = threading.Lock()
        self._clients = {}
        self._pending = {}

    # -- Auth / Konfiguration -------------------------------------------------

    def token(self):
        return get_token(self.base_dir)

    def check_token(self, supplied):
        if not isinstance(supplied, str) or not supplied.strip():
            return False
        try:
            return secrets.compare_digest(supplied.strip(), self.token())
        except Exception:
            return False

    def is_read_only(self):
        return read_only_from_env(self._read_only_override)

    def allow_destructive(self):
        return allow_destructive_from_env(self._allow_destructive_override)

    def _log_file(self):
        return (
            self.log_path
            or os.environ.get(LOG_ENV, "").strip()
            or os.path.join(self.base_dir, ".rhcharting", "agent_log.jsonl")
        )

    def log_entry(self, event, **fields):
        """Hängt einen Eintrag an das Agent-Aktionslog (JSONL) an."""
        entry = {"at": _now_iso(), "event": event, **fields}
        path = self._log_file()
        try:
            os.makedirs(os.path.dirname(path), exist_ok=True)
            line = json.dumps(entry, ensure_ascii=False, default=str)
            with self._log_lock:
                with open(path, "a", encoding="utf-8") as f:
                    f.write(line + "\n")
        except OSError:
            pass
        return entry

    def read_log(self, limit=50):
        try:
            limit = max(1, min(int(limit), 500))
        except (TypeError, ValueError):
            limit = 50
        path = self._log_file()
        entries = []
        try:
            with open(path, encoding="utf-8") as f:
                for line in f:
                    line = line.strip()
                    if not line:
                        continue
                    try:
                        item = json.loads(line)
                    except Exception:
                        continue
                    if isinstance(item, dict):
                        entries.append(item)
        except OSError:
            return []
        return list(reversed(entries[-limit:]))

    # -- Clients (SSE) --------------------------------------------------------

    def register_client(self, dataset="", label=""):
        client_id = "c-" + uuid.uuid4().hex[:12]
        client = AgentClient(client_id, str(dataset or "")[:120], str(label or "")[:120])
        with self._lock:
            self._clients[client_id] = client
        return client

    def unregister_client(self, client):
        if client is None:
            return
        with self._lock:
            self._clients.pop(client.id, None)
        client.alive = False

    def client_count(self):
        with self._lock:
            return len(self._clients)

    def status(self):
        with self._lock:
            clients = [
                {
                    "id": c.id,
                    "dataset": c.dataset,
                    "label": c.label,
                    "connectedAt": datetime.fromtimestamp(
                        c.connected_at, tz=timezone.utc
                    ).strftime("%Y-%m-%dT%H:%M:%SZ"),
                }
                for c in sorted(self._clients.values(), key=lambda c: c.connected_at)
            ]
            pending = len(self._pending)
        return {"ok": True, "readOnly": self.is_read_only(), "clients": clients, "pending": pending}

    def get_client(self, client_id):
        with self._lock:
            return self._clients.get(str(client_id or ""))

    def next_event(self, client, timeout=10.0):
        try:
            msg = client.queue.get(timeout=timeout)
        except queue.Empty:
            return None
        client.last_seen = time.time()
        return msg

    def next_events(self, client, timeout=5.0):
        """Wartet kurz auf mindestens ein Event und gibt alle bereitliegenden zurück."""
        try:
            first = client.queue.get(timeout=timeout)
        except queue.Empty:
            client.last_seen = time.time()
            return []
        client.last_seen = time.time()
        events = [first]
        while True:
            try:
                events.append(client.queue.get_nowait())
            except queue.Empty:
                break
        return events

    def pick_client(self, dataset=None):
        with self._lock:
            return self._pick_client_locked(dataset)

    def active_dataset(self):
        client = self.pick_client()
        return client.dataset if client and client.dataset else None

    def notify_dataset(self, dataset, payload):
        """Sendet ein Ereignis (z. B. reload) an den Tab des passenden Datasets."""
        with self._lock:
            client = self._pick_client_locked(dataset) if dataset else self._pick_client_locked()
        if client is None:
            return False
        try:
            client.queue.put(dict(payload))
            return True
        except Exception:
            return False

    # -- Befehle --------------------------------------------------------------

    def _pick_client_locked(self, dataset=None):
        items = list(self._clients.values())
        if dataset:
            wanted = str(dataset).strip()
            if wanted:
                items = [c for c in items if c.dataset == wanted]
        if not items:
            return None
        return max(items, key=lambda c: max(c.last_seen or 0.0, c.connected_at or 0.0))

    def submit_command(self, command, timeout=None, dataset=None, confirm=False, broadcast=False):
        bad = validate_command_envelope(command)
        if bad is not None:
            return bad
        if self.is_read_only() and not is_read_only_command(command):
            return error_payload(
                "READ_ONLY",
                f"Befehl '{command.get('cmd')}' ist im Read-only-Modus nicht erlaubt",
                "$.command.cmd",
            )
        if is_destructive_command(command) and not confirm and not self.allow_destructive():
            return error_payload(
                "CONFIRMATION_REQUIRED",
                f"Destruktiver Befehl '{command.get('cmd')}' benötigt Bestätigung (confirm: true / --confirm)",
                "$.command.cmd",
            )
        if timeout is None:
            wait_sec = self.default_timeout
        else:
            try:
                wait_sec = float(timeout)
            except (TypeError, ValueError):
                return error_payload("VALIDATION", "timeout muss eine Zahl sein", "$.timeout")
            if not (0 < wait_sec <= MAX_TIMEOUT):
                return error_payload(
                    "VALIDATION",
                    f"timeout muss zwischen 0 und {MAX_TIMEOUT:g} Sekunden liegen",
                    "$.timeout",
                )
        with self._lock:
            client = self._pick_client_locked(dataset)
            if client is None:
                return error_payload(
                    "NO_CLIENT",
                    "Kein Chart-Browser verbunden (Chart-Seite im Browser geöffnet?)",
                    "$",
                )
            targets = [client]
            if broadcast and is_read_only_command(command):
                items = list(self._clients.values())
                if dataset:
                    items = [c for c in items if c.dataset == str(dataset).strip()]
                if items:
                    targets = sorted(items, key=lambda c: c.connected_at, reverse=True)
            cmd_id = "cmd-" + uuid.uuid4().hex[:12]
            pending = {
                "id": cmd_id,
                "command": command,
                "event": threading.Event(),
                "result": None,
                "client": client.id,
                "targets": [c.id for c in targets],
            }
            self._pending[cmd_id] = pending
        delivered = False
        for target in targets:
            try:
                target.queue.put({"type": "command", "id": cmd_id, "command": command})
                delivered = True
            except Exception:  # pragma: no cover - defensive
                continue
        if not delivered:
            with self._lock:
                self._pending.pop(cmd_id, None)
            return error_payload("NO_CLIENT", "Befehl konnte nicht zugestellt werden", "$")
        if not pending["event"].wait(wait_sec):
            with self._lock:
                self._pending.pop(cmd_id, None)
            self.log_entry(
                "command", id=cmd_id, command=command, client=client.id,
                dataset=client.dataset, result={"ok": False, "error": {"code": "TIMEOUT"}},
            )
            return error_payload(
                "TIMEOUT",
                f"Zeitüberschreitung nach {wait_sec:g}s – kein Ergebnis vom Browser",
                "$",
            )
        with self._lock:
            self._pending.pop(cmd_id, None)
        result = pending["result"]
        if not isinstance(result, dict) or not isinstance(result.get("ok"), bool):
            return error_payload("INVALID_RESULT", "Browser lieferte ein ungültiges Ergebnis", "$")
        response = {"ok": True, "id": cmd_id, "result": result}
        if command.get("cmd") == "screenshot" and result.get("ok"):
            saved = self._persist_screenshot(result.get("data"))
            if saved is not None:
                response["result"] = {"ok": True, "data": saved}
        final_result = response["result"]
        result_summary = {"ok": final_result.get("ok")}
        if final_result.get("ok"):
            if command.get("cmd") == "screenshot":
                result_summary["data"] = final_result.get("data")
            else:
                result_summary["dataBrief"] = _brief(final_result.get("data"))
        else:
            result_summary["error"] = final_result.get("error")
        self.log_entry(
            "command", id=cmd_id, command=command, client=client.id,
            dataset=client.dataset, result=result_summary,
        )
        return response

    def deliver_result(self, cmd_id, result):
        if not isinstance(cmd_id, str) or not isinstance(result, dict):
            return False
        with self._lock:
            pending = self._pending.get(cmd_id)
            if pending is None or pending["event"].is_set():
                return False
            pending["result"] = result
            pending["event"].set()
            return True

    def _persist_screenshot(self, data_url):
        if not isinstance(data_url, str) or not data_url.startswith("data:image/"):
            return None
        try:
            header, encoded = data_url.split(",", 1)
            mime = header[5:].split(";", 1)[0].strip().lower()
            if mime not in ("image/png", "image/jpeg", "image/webp"):
                return None
            raw = base64.b64decode(encoded, validate=True)
        except Exception:
            return None
        if not raw or len(raw) > MAX_SCREENSHOT_BYTES:
            return None
        ext = {"image/png": "png", "image/jpeg": "jpg", "image/webp": "webp"}[mime]
        directory = (
            self.screenshot_dir
            or os.environ.get(SCREENSHOT_DIR_ENV, "").strip()
            or "/tmp/opencode"
        )
        try:
            os.makedirs(directory, exist_ok=True)
            path = os.path.join(directory, f"chart-last.{ext}")
            tmp = f"{path}.{os.getpid()}.{threading.get_ident()}.tmp"
            with open(tmp, "wb") as f:
                f.write(raw)
            os.replace(tmp, path)
        except OSError:
            return None
        return {"path": os.path.abspath(path), "mimeType": mime, "bytes": len(raw)}
