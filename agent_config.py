#!/usr/bin/env python3
"""Sichere KI-Konfiguration für den Agenten-Chat (A20/A21).

Die Konfiguration liegt außerhalb des Repos (Standard:
``~/.config/rhcharting/chat_config.json``, überschreibbar per
``RH_CHAT_CONFIG``). Secrets werden nie an den Client zurückgegeben, nur
maskiert; gespeichert wird atomar mit restriktiven Dateirechten.
"""

from __future__ import annotations

import json
import math
import os
import re
import shutil
import subprocess
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

DEFAULT_CHAT_TIMEOUT = 1800.0
CHAT_TIMEOUT_ENV = "RH_CHAT_TIMEOUT"
CHAT_CONFIG_ENV = "RH_CHAT_CONFIG"
LOCAL_PROVIDER_ID = "rh-local"
LOCAL_PROVIDER_CONFIG_NAME = "opencode-local.json"
ADAPTERS = {
    "opencode": "OpenCode CLI",
    "acpx": "ACP (acpx)",
}
ACP_AGENTS = {
    "pi": {
        "label": "pi Coding Agent",
        "command": "pi",
        "package": "pi-acp",
        "requirements": "pi CLI/pi-acp installieren und anmelden",
    },
    "claude": {
        "label": "Claude Code",
        "command": "claude",
        "package": "@agentclientprotocol/claude-agent-acp",
        "requirements": "Claude Code CLI installieren/login (claude)",
    },
    "codex": {
        "label": "Codex CLI",
        "command": "codex",
        "package": "@agentclientprotocol/codex-acp",
        "requirements": "Codex CLI installieren/login (codex)",
    },
    "custom": {
        "label": "Weiterer ACP-Agent (eigener Befehl)",
        "command": "",
        "package": "",
        "requirements": "CLI-Pfad/Befehl eines ACP-fähigen Agenten angeben",
    },
}
MODEL_RE = re.compile(r"^[A-Za-z0-9_.:/@+-]{1,200}(?:#[A-Za-z0-9_.-]{1,80})?$")
PROVIDER_RE = re.compile(r"^[A-Za-z0-9_.-]{1,100}$")
TIMEOUT_MIN = 10.0
TIMEOUT_MAX = 86400.0
MAX_CONFIG_BYTES = 1024 * 1024


class ConfigError(Exception):
    def __init__(self, code, message, status=400):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status


def default_config():
    return {
        "version": 1,
        "adapter": "opencode",
        "provider": "",
        "model": "",
        "timeoutSeconds": DEFAULT_CHAT_TIMEOUT,
        "supportsImages": None,
        "local": {
            "baseUrl": "",
            "model": "",
            "apiKey": "",
        },
        "acpx": {
            "agent": "pi",
            "cliPath": "",
            "model": "",
            "baseUrl": "",
            "apiKey": "",
            "supportsImages": None,
        },
    }


def config_path(base_dir=".", explicit_path=None):
    """Pfad der KI-Konfiguration; liegt immer außerhalb des Repos."""
    raw = explicit_path or os.environ.get(CHAT_CONFIG_ENV, "").strip()
    if raw:
        path = Path(raw).expanduser()
    else:
        home = Path(os.environ.get("XDG_CONFIG_HOME", "") or (Path.home() / ".config"))
        path = home / "rhcharting" / "chat_config.json"
    _ensure_outside_repo(path, base_dir)
    return path


def _ensure_outside_repo(path, base_dir):
    try:
        root = Path(base_dir or ".").resolve()
        if not (root / ".git").exists():
            return
        resolved = path.expanduser().resolve()
        if resolved == root or root in resolved.parents:
            raise ConfigError(
                "CONFIG_PATH_IN_REPO",
                "KI-Konfiguration muss außerhalb des Repositories liegen (RH_CHAT_CONFIG setzen)",
                500,
            )
    except ConfigError:
        raise
    except OSError:
        pass


def mask_secret(value):
    if not isinstance(value, str) or not value:
        return None
    text = value.strip()
    if not text:
        return None
    if len(text) <= 4:
        return "••••"
    prefix = text[:3] if len(text) >= 8 else text[:1]
    suffix = text[-4:]
    return f"{prefix}…{suffix}"


def _clean_text(value, *, max_len=500, field="Wert"):
    if value is None:
        return ""
    if not isinstance(value, str):
        raise ConfigError("VALIDATION", f"{field} muss ein Text sein", 400)
    text = value.strip()
    if len(text) > max_len:
        raise ConfigError("VALIDATION", f"{field} ist zu lang (max. {max_len} Zeichen)", 400)
    if any(ch in text for ch in ("\x00", "\n", "\r")):
        raise ConfigError("VALIDATION", f"{field} enthält ungültige Zeichen", 400)
    return text


def validate_model(value, *, allow_empty=True):
    text = _clean_text(value, max_len=280, field="Modell")
    if not text:
        if allow_empty:
            return ""
        raise ConfigError("VALIDATION", "Modell fehlt", 400)
    if text.startswith("-") or not MODEL_RE.match(text):
        raise ConfigError(
            "VALIDATION",
            "Modell hat kein gültiges Format (erwartet provider/model, optional #variant)",
            400,
        )
    return text


def validate_provider(value):
    text = _clean_text(value, max_len=100, field="Provider")
    if not text:
        return ""
    if not PROVIDER_RE.match(text):
        raise ConfigError("VALIDATION", "Provider enthält ungültige Zeichen", 400)
    return text


def validate_url(value, *, allow_empty=True):
    text = _clean_text(value, max_len=500, field="Base-URL")
    if not text:
        if allow_empty:
            return ""
        raise ConfigError("VALIDATION", "Base-URL fehlt", 400)
    parsed = urllib.parse.urlsplit(text)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise ConfigError("VALIDATION", "Base-URL muss mit http:// oder https:// beginnen und einen Host haben", 400)
    if parsed.username or parsed.password:
        raise ConfigError("VALIDATION", "Zugangsdaten gehören nicht in die Base-URL", 400)
    if parsed.query or parsed.fragment:
        raise ConfigError("VALIDATION", "Base-URL darf keine Query/Parameter enthalten", 400)
    return text.rstrip("/")


def validate_timeout(value):
    if value is None or value == "":
        return DEFAULT_CHAT_TIMEOUT
    try:
        number = float(value)
    except (TypeError, ValueError):
        raise ConfigError("VALIDATION", "Timeout muss eine Zahl in Sekunden sein", 400)
    if not math.isfinite(number) or number < TIMEOUT_MIN or number > TIMEOUT_MAX:
        raise ConfigError(
            "VALIDATION",
            f"Timeout muss zwischen {int(TIMEOUT_MIN)} und {int(TIMEOUT_MAX)} Sekunden liegen",
            400,
        )
    return number


def validate_bool_or_none(value, field="Bildunterstützung"):
    if value in (None, ""):
        return None
    if value is True or value is False:
        return value
    if isinstance(value, str):
        lowered = value.strip().lower()
        if lowered in ("true", "ja", "1", "auto"):
            return True if lowered != "auto" else None
        if lowered in ("false", "nein", "0"):
            return False
    raise ConfigError("VALIDATION", f"{field} muss true, false oder null sein", 400)


def effective_timeout(config):
    """ENV hat Vorrang (A17), dann gespeicherte Konfiguration, dann Default."""
    raw = os.environ.get(CHAT_TIMEOUT_ENV, "").strip()
    if raw:
        try:
            value = float(raw)
        except ValueError:
            value = None
        if value is not None and math.isfinite(value) and value > 0:
            return float(value)
    if isinstance(config, dict):
        try:
            stored = validate_timeout(config.get("timeoutSeconds"))
        except ConfigError:
            stored = DEFAULT_CHAT_TIMEOUT
        return stored
    return DEFAULT_CHAT_TIMEOUT


def _merge_secret(incoming, existing, field):
    """Leeres/fehlendes Feld behält das bestehende Secret; clearApiKey löscht."""
    if incoming.get("clearApiKey") is True:
        return ""
    if "apiKey" not in incoming:
        return existing if isinstance(existing, str) else ""
    value = incoming.get("apiKey")
    if value is None or value == "":
        return existing if isinstance(existing, str) else ""
    if not isinstance(value, str):
        raise ConfigError("VALIDATION", f"{field} muss ein Text sein", 400)
    secret = value.strip()
    if len(secret) > 4096:
        raise ConfigError("VALIDATION", f"{field} ist zu lang", 400)
    if any(ch in secret for ch in ("\x00", "\n", "\r")):
        raise ConfigError("VALIDATION", f"{field} enthält ungültige Zeichen", 400)
    return secret


def merge_config(current, payload, base_dir="."):
    """Validiert und mischt ein Config-Update mit der bestehenden Konfiguration."""
    if not isinstance(payload, dict):
        raise ConfigError("VALIDATION", "Konfiguration muss ein JSON-Objekt sein", 400)
    base = json.loads(json.dumps(default_config()))
    if isinstance(current, dict):
        for key in ("adapter", "provider", "model", "timeoutSeconds", "supportsImages"):
            if key in current:
                base[key] = current[key]
        for block in ("local", "acpx"):
            if isinstance(current.get(block), dict):
                base[block].update(current[block])
    if "adapter" in payload:
        adapter = _clean_text(payload.get("adapter"), max_len=20, field="Adapter").lower()
        if adapter not in ADAPTERS:
            raise ConfigError("VALIDATION", "Unbekannter Adapter (opencode oder acpx)", 400)
        base["adapter"] = adapter
    if "timeoutSeconds" in payload:
        base["timeoutSeconds"] = validate_timeout(payload.get("timeoutSeconds"))
    if "supportsImages" in payload:
        base["supportsImages"] = validate_bool_or_none(payload.get("supportsImages"))
    if "provider" in payload:
        base["provider"] = validate_provider(payload.get("provider"))
    if "model" in payload:
        base["model"] = validate_model(payload.get("model"))

    local_in = payload.get("local") if isinstance(payload.get("local"), dict) else {}
    local = base["local"]
    if "baseUrl" in local_in:
        local["baseUrl"] = validate_url(local_in.get("baseUrl"))
    if "model" in local_in:
        local["model"] = _clean_text(local_in.get("model"), max_len=200, field="Lokales Modell")
        if local["model"] and any(ch.isspace() for ch in local["model"]):
            raise ConfigError("VALIDATION", "Lokales Modell darf keine Leerzeichen enthalten", 400)
    local["apiKey"] = _merge_secret(local_in, local.get("apiKey"), "Lokaler API-Key")

    acpx_in = payload.get("acpx") if isinstance(payload.get("acpx"), dict) else {}
    acpx = base["acpx"]
    if "agent" in acpx_in:
        agent = _clean_text(acpx_in.get("agent"), max_len=40, field="ACP-Agent").lower()
        if not agent:
            agent = "pi"
        if agent not in ACP_AGENTS:
            raise ConfigError("VALIDATION", "Unbekannter ACP-Agent (pi, claude, codex oder custom)", 400)
        acpx["agent"] = agent
    if "cliPath" in acpx_in:
        cli_path = _clean_text(acpx_in.get("cliPath"), max_len=500, field="CLI-Pfad")
        if cli_path.startswith("-"):
            raise ConfigError("VALIDATION", "CLI-Pfad darf nicht mit '-' beginnen", 400)
        acpx["cliPath"] = cli_path
    if "model" in acpx_in:
        acpx["model"] = validate_model(acpx_in.get("model"))
    if "baseUrl" in acpx_in:
        acpx["baseUrl"] = validate_url(acpx_in.get("baseUrl"))
    if "supportsImages" in acpx_in:
        acpx["supportsImages"] = validate_bool_or_none(
            acpx_in.get("supportsImages"), "ACP-Bildunterstützung"
        )
    acpx["apiKey"] = _merge_secret(acpx_in, acpx.get("apiKey"), "ACP-API-Key")

    # Konsistenz für die lokale OpenAI-kompatible Auswahl
    if base["adapter"] == "opencode" and base["provider"] == LOCAL_PROVIDER_ID:
        if not local["baseUrl"]:
            raise ConfigError("VALIDATION", "Base-URL für die lokale KI fehlt", 400)
        if not local["model"]:
            raise ConfigError("VALIDATION", "Modellname für die lokale KI fehlt", 400)
        base["model"] = f"{LOCAL_PROVIDER_ID}/{local['model']}"
    # provider/model aus manueller Eingabe ableiten, falls nur model gesetzt wurde
    if base["model"] and "/" in base["model"] and not base["provider"]:
        base["provider"] = base["model"].split("/", 1)[0]
    return base


def public_config(config):
    """Client-sichere Sicht: keine Secrets, nur maskierte Hinweise."""
    cfg = config if isinstance(config, dict) else default_config()
    local = cfg.get("local") if isinstance(cfg.get("local"), dict) else {}
    acpx = cfg.get("acpx") if isinstance(cfg.get("acpx"), dict) else {}
    local_key = local.get("apiKey") if isinstance(local.get("apiKey"), str) else ""
    acpx_key = acpx.get("apiKey") if isinstance(acpx.get("apiKey"), str) else ""
    return {
        "version": 1,
        "adapter": cfg.get("adapter") or "opencode",
        "provider": cfg.get("provider") or "",
        "model": cfg.get("model") or "",
        "timeoutSeconds": effective_timeout(cfg),
        "timeoutFromEnv": bool(os.environ.get(CHAT_TIMEOUT_ENV, "").strip()),
        "supportsImages": cfg.get("supportsImages"),
        "local": {
            "baseUrl": local.get("baseUrl") or "",
            "model": local.get("model") or "",
            "hasApiKey": bool(local_key),
            "apiKeyMasked": mask_secret(local_key),
        },
        "acpx": {
            "agent": acpx.get("agent") or "pi",
            "cliPath": acpx.get("cliPath") or "",
            "model": acpx.get("model") or "",
            "baseUrl": acpx.get("baseUrl") or "",
            "supportsImages": acpx.get("supportsImages"),
            "hasApiKey": bool(acpx_key),
            "apiKeyMasked": mask_secret(acpx_key),
        },
    }


def adapter_public_info(config):
    cfg = config if isinstance(config, dict) else default_config()
    adapter = cfg.get("adapter") or "opencode"
    local = cfg.get("local") if isinstance(cfg.get("local"), dict) else {}
    acpx = cfg.get("acpx") if isinstance(cfg.get("acpx"), dict) else {}
    if adapter == "acpx":
        agent = acpx.get("agent") or "pi"
        agent_info = ACP_AGENTS.get(agent, ACP_AGENTS["custom"])
        return {
            "adapter": "acpx",
            "adapterLabel": ADAPTERS["acpx"],
            "agent": agent,
            "agentLabel": agent_info["label"],
            "provider": f"acpx/{agent}",
            "model": acpx.get("model") or "",
        }
    provider = cfg.get("provider") or (
        LOCAL_PROVIDER_ID if cfg.get("model", "").startswith(LOCAL_PROVIDER_ID + "/") else ""
    )
    model = cfg.get("model") or ""
    if provider == LOCAL_PROVIDER_ID:
        model = f"{LOCAL_PROVIDER_ID}/{local.get('model') or ''}".rstrip("/")
    elif not provider and "/" in model:
        provider = model.split("/", 1)[0]
    return {
        "adapter": "opencode",
        "adapterLabel": ADAPTERS["opencode"],
        "agent": "chart-analyst",
        "agentLabel": "chart-analyst",
        "provider": provider,
        "model": model,
    }


class ConfigStore:
    def __init__(self, base_dir=".", path=None):
        self.base_dir = base_dir
        self._explicit_path = path
        self.path = config_path(base_dir, path)

    def load(self):
        cfg = default_config()
        try:
            self.path = config_path(self.base_dir, self._explicit_path)
        except ConfigError:
            return cfg
        try:
            if self.path.stat().st_size > MAX_CONFIG_BYTES:
                return cfg
            with open(self.path, encoding="utf-8") as f:
                data = json.load(f)
        except (OSError, ValueError):
            return cfg
        if not isinstance(data, dict):
            return cfg
        try:
            merged = merge_config(data, {}, self.base_dir)
        except ConfigError:
            merged = cfg
        # Secrets unverändert aus Datei übernehmen (merge_config({}, ...) behält current)
        local = data.get("local") if isinstance(data.get("local"), dict) else {}
        acpx = data.get("acpx") if isinstance(data.get("acpx"), dict) else {}
        if isinstance(local.get("apiKey"), str):
            merged["local"]["apiKey"] = local["apiKey"]
        if isinstance(acpx.get("apiKey"), str):
            merged["acpx"]["apiKey"] = acpx["apiKey"]
        return merged

    def save(self, config):
        path = config_path(self.base_dir, self._explicit_path)
        self.path = path
        directory = path.parent
        try:
            directory.mkdir(parents=True, exist_ok=True)
            try:
                os.chmod(directory, 0o700)
            except OSError:
                pass
            fd, tmp = tempfile.mkstemp(prefix=".chat_config.", suffix=".tmp", dir=str(directory))
            try:
                os.fchmod(fd, 0o600)
                with os.fdopen(fd, "w", encoding="utf-8") as f:
                    json.dump(config, f, ensure_ascii=False, indent=2)
                    f.write("\n")
                os.replace(tmp, path)
                os.chmod(path, 0o600)
            except Exception:
                try:
                    os.unlink(tmp)
                except OSError:
                    pass
                raise
        except ConfigError:
            raise
        except OSError:
            raise ConfigError("CONFIG_IO", "KI-Konfiguration konnte nicht gespeichert werden", 500)
        return config

    def write_opencode_provider_config(self, config, opencode_bin=None):
        """Schreibt die externe OpenCode-Provider-Datei (0600) für lokale KI."""
        cfg = config if isinstance(config, dict) else {}
        local = cfg.get("local") if isinstance(cfg.get("local"), dict) else {}
        base_url = local.get("baseUrl") or ""
        model = local.get("model") or ""
        api_key = local.get("apiKey") or ""
        if not base_url or not model:
            raise ConfigError("VALIDATION", "Base-URL und Modell für die lokale KI fehlen", 400)
        provider = {
            "name": "Lokale KI (RHCharting)",
            "package": "@opencode/ai/providers/openai-compatible",
            "settings": {"baseURL": base_url},
            "models": {model: {}},
        }
        headers = {}
        if api_key:
            headers["Authorization"] = f"Bearer {api_key}"
        if headers:
            provider["headers"] = headers
        payload = {
            "$schema": "https://opencode.ai/config.json",
            "policies": [
                {"action": "provider.use", "resource": LOCAL_PROVIDER_ID, "effect": "allow"},
            ],
            "providers": {LOCAL_PROVIDER_ID: provider},
        }
        directory = config_path(self.base_dir, self._explicit_path).parent
        target = directory / LOCAL_PROVIDER_CONFIG_NAME
        try:
            directory.mkdir(parents=True, exist_ok=True)
            try:
                os.chmod(directory, 0o700)
            except OSError:
                pass
            fd, tmp = tempfile.mkstemp(prefix=".opencode-local.", suffix=".tmp", dir=str(directory))
            try:
                os.fchmod(fd, 0o600)
                with os.fdopen(fd, "w", encoding="utf-8") as f:
                    json.dump(payload, f, ensure_ascii=False, indent=2)
                    f.write("\n")
                os.replace(tmp, target)
                os.chmod(target, 0o600)
            except Exception:
                try:
                    os.unlink(tmp)
                except OSError:
                    pass
                raise
        except OSError:
            raise ConfigError("CONFIG_IO", "OpenCode-Provider-Konfiguration konnte nicht geschrieben werden", 500)
        return target


def opencode_bin(executable=None):
    return executable or os.environ.get("RH_CHAT_OPENCODE_BIN", "opencode")


def opencode_models(base_dir=".", executable=None, timeout=12.0):
    """Listet `opencode models` (best effort, blockiert den Server nicht dauerhaft)."""
    cmd = [opencode_bin(executable), "models"]
    try:
        proc = subprocess.run(
            cmd, cwd=base_dir, capture_output=True, text=True,
            stdin=subprocess.DEVNULL, timeout=timeout,
        )
    except subprocess.TimeoutExpired:
        return [], "OpenCode-Modellliste nicht erreichbar (Zeitüberschreitung)"
    except OSError:
        return [], "OpenCode-CLI nicht gefunden oder nicht startbar"
    if proc.returncode != 0:
        detail = (proc.stderr or proc.stdout or "").strip().splitlines()
        message = detail[-1] if detail else f"OpenCode-CLI endete mit Code {proc.returncode}"
        return [], message[:240]
    models = []
    for line in (proc.stdout or "").splitlines():
        item = line.strip()
        if not item or any(ch.isspace() for ch in item) or item.startswith("#"):
            continue
        if "/" not in item:
            continue
        if MODEL_RE.match(item):
            models.append(item)
    # Duplikate erhalten ihre Reihenfolge
    unique = list(dict.fromkeys(models))
    return unique, None


def grouped_models(models):
    grouped = {}
    for item in models or []:
        provider, _, name = item.partition("/")
        if not provider or not name:
            continue
        grouped.setdefault(provider, []).append(item)
    return grouped


def _node_version_ok(minimum=(22, 13)):
    node = os.environ.get("RH_ACPX_NODE_BIN") or "node"
    try:
        proc = subprocess.run(
            [node, "--version"], capture_output=True, text=True,
            stdin=subprocess.DEVNULL, timeout=5,
        )
    except (OSError, subprocess.TimeoutExpired):
        return False, "Node.js nicht gefunden (Node ≥ 22.13 erforderlich)"
    raw = (proc.stdout or "").strip().lstrip("v")
    parts = raw.split(".")
    try:
        version = tuple(int(p) for p in parts[:3])
    except ValueError:
        return False, "Node.js-Version nicht erkennbar"
    if version < minimum:
        return False, f"Node.js {raw} ist zu alt (≥ 22.13 erforderlich)"
    return True, raw


def _acpx_module_available(base_dir="."):
    node = os.environ.get("RH_ACPX_NODE_BIN") or "node"
    script = "import('acpx/runtime').then(()=>process.exit(0)).catch(()=>process.exit(1))"
    try:
        proc = subprocess.run(
            [node, "--input-type=module", "-e", script],
            cwd=base_dir, capture_output=True, text=True,
            stdin=subprocess.DEVNULL, timeout=8,
            env={**os.environ, "NODE_PATH": os.path.join(base_dir, "node_modules")},
        )
    except (OSError, subprocess.TimeoutExpired):
        return False
    return proc.returncode == 0


def acpx_health(config, base_dir="."):
    acpx = config.get("acpx") if isinstance(config.get("acpx"), dict) else {}
    agent = _clean_text(acpx.get("agent") or "pi", max_len=40, field="ACP-Agent").lower() or "pi"
    if agent not in ACP_AGENTS:
        agent = "custom"
    cli_path = _clean_text(acpx.get("cliPath") or "", max_len=500, field="CLI-Pfad")
    node_ok, node_detail = _node_version_ok()
    acpx_ok = _acpx_module_available(base_dir)
    agent_info = ACP_AGENTS[agent]
    command = cli_path or agent_info["command"]
    if cli_path:
        resolved = shutil.which(cli_path) if not os.path.isabs(cli_path) else (cli_path if os.path.exists(cli_path) else None)
        if not resolved:
            first = cli_path.split()[0]
            resolved = shutil.which(first)
        cli_ok = bool(resolved) or os.path.exists(cli_path.split()[0])
    elif agent == "custom":
        cli_ok = False
    else:
        cli_ok = bool(shutil.which(command))
    if not node_ok:
        return {"ok": False, "adapter": "acpx", "agent": agent, "message": node_detail,
                "node": node_detail, "acpx": acpx_ok, "agentCli": cli_ok}
    if not acpx_ok:
        return {"ok": False, "adapter": "acpx", "agent": agent,
                "message": "acpx nicht installiert – im Projektordner `npm install` ausführen",
                "node": node_detail, "acpx": False, "agentCli": cli_ok}
    if not cli_ok:
        label = agent_info["label"]
        if agent == "custom":
            message = "Eigener ACP-Agent: CLI-Pfad/Befehl fehlt oder nicht ausführbar"
        else:
            message = f"{label} nicht gefunden ({agent_info['requirements']}; oder CLI-Pfad setzen)"
        return {"ok": False, "adapter": "acpx", "agent": agent, "message": message,
                "node": node_detail, "acpx": True, "agentCli": False}
    label = agent_info["label"]
    return {"ok": True, "adapter": "acpx", "agent": agent,
            "message": f"acpx bereit, {label} gefunden ({node_detail})",
            "node": node_detail, "acpx": True, "agentCli": True}


def _safe_http_error(exc):
    if isinstance(exc, urllib.error.HTTPError):
        if exc.code in (401, 403):
            return "API-Key ungültig oder fehlt (Zugriff verweigert)"
        return f"Provider antwortete mit HTTP {exc.code}"
    if isinstance(exc, urllib.error.URLError):
        reason = getattr(exc, "reason", None)
        if isinstance(reason, TimeoutError) or "timed out" in str(reason).lower():
            return "Zeitüberschreitung beim Verbindungstest"
        return "Verbindung zum Provider fehlgeschlagen (URL/Server prüfen)"
    if isinstance(exc, TimeoutError):
        return "Zeitüberschreitung beim Verbindungstest"
    return "Verbindungstest fehlgeschlagen"


def _http_json(url, *, headers=None, payload=None, timeout=8.0):
    data = None
    request_headers = {"Accept": "application/json"}
    if headers:
        request_headers.update(headers)
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        request_headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=request_headers,
                                 method="POST" if payload is not None else "GET")
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read(1024 * 1024)
        try:
            body = json.loads(raw.decode("utf-8"))
        except Exception:
            body = None
        return resp.status, body


def test_local_connection(config, timeout=8.0):
    local = config.get("local") if isinstance(config.get("local"), dict) else {}
    base_url = validate_url(local.get("baseUrl"), allow_empty=False)
    model = _clean_text(local.get("model"), max_len=200, field="Lokales Modell")
    if not model:
        return {"ok": False, "message": "Modellname für die lokale KI fehlt"}
    api_key = local.get("apiKey") if isinstance(local.get("apiKey"), str) else ""
    headers = {}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"
    started = time.time()
    try:
        status, body = _http_json(base_url + "/models", headers=headers, timeout=timeout)
    except Exception as exc:
        # Manche OpenAI-kompatiblen Server bieten /models nicht an: Mini-Ping.
        error = _safe_http_error(exc)
        if isinstance(exc, urllib.error.HTTPError) and exc.code in (404, 405):
            try:
                status, body = _http_json(
                    base_url + "/chat/completions",
                    headers=headers,
                    payload={
                        "model": model,
                        "messages": [{"role": "user", "content": "ping"}],
                        "max_tokens": 1,
                    },
                    timeout=timeout,
                )
                return {
                    "ok": True,
                    "message": f"Lokale KI erreichbar, Modell '{model}' antwortet",
                    "latencyMs": int((time.time() - started) * 1000),
                }
            except Exception as inner:
                return {"ok": False, "message": _safe_http_error(inner)}
        return {"ok": False, "message": error}
    ids = []
    if isinstance(body, dict) and isinstance(body.get("data"), list):
        for item in body["data"]:
            if isinstance(item, dict) and isinstance(item.get("id"), str):
                ids.append(item["id"])
    if ids and model not in ids:
        return {
            "ok": False,
            "message": f"Modell '{model}' nicht gefunden (verfügbar: {', '.join(ids[:8])})",
            "models": ids[:50],
            "latencyMs": int((time.time() - started) * 1000),
        }
    return {
        "ok": True,
        "message": f"Lokale KI erreichbar, Modell '{model}' verfügbar",
        "models": ids[:50],
        "latencyMs": int((time.time() - started) * 1000),
    }


def test_connection(config, base_dir=".", opencode_executable=None):
    cfg = config if isinstance(config, dict) else default_config()
    adapter = cfg.get("adapter") or "opencode"
    started = time.time()
    if adapter == "acpx":
        health = acpx_health(cfg, base_dir)
        return {
            "ok": bool(health.get("ok")),
            "message": health.get("message") or "ACP-Verbindungstest fehlgeschlagen",
            "adapter": "acpx",
            "agent": health.get("agent"),
            "details": {
                "node": health.get("node"),
                "acpx": bool(health.get("acpx")),
                "agentCli": bool(health.get("agentCli")),
            },
            "latencyMs": int((time.time() - started) * 1000),
        }
    provider = cfg.get("provider") or ""
    model = cfg.get("model") or ""
    if provider == LOCAL_PROVIDER_ID or model.startswith(LOCAL_PROVIDER_ID + "/"):
        result = test_local_connection(cfg)
        result.update({"adapter": "opencode", "provider": LOCAL_PROVIDER_ID, "model": model})
        return result
    models, error = opencode_models(base_dir, executable=opencode_executable)
    if error:
        return {"ok": False, "message": error, "adapter": "opencode", "provider": provider, "model": model}
    if not models:
        return {"ok": False, "message": "OpenCode meldet keine verfügbaren Modelle",
                "adapter": "opencode", "provider": provider, "model": model}
    if model:
        base_model = model.split("#", 1)[0]
        if base_model not in models:
            return {
                "ok": False,
                "message": f"Modell '{model}' nicht verfügbar – Provider/API-Key prüfen oder Modell wählen",
                "adapter": "opencode", "provider": provider, "model": model,
                "models": models[:80],
            }
        return {
            "ok": True,
            "message": f"Modell '{model}' ist über OpenCode verfügbar ({len(models)} Modelle)",
            "adapter": "opencode", "provider": provider, "model": model,
            "models": models[:80],
            "latencyMs": int((time.time() - started) * 1000),
        }
    return {
        "ok": True,
        "message": f"OpenCode erreichbar ({len(models)} Modelle)",
        "adapter": "opencode", "provider": provider, "model": model,
        "models": models[:80],
        "latencyMs": int((time.time() - started) * 1000),
    }


def providers_payload(config, base_dir=".", opencode_executable=None, timeout_seconds=None):
    cfg = config if isinstance(config, dict) else default_config()
    info = adapter_public_info(cfg)
    models, error = opencode_models(base_dir, executable=opencode_executable)
    health = acpx_health(cfg, base_dir)
    acpx_cfg = cfg.get("acpx") if isinstance(cfg.get("acpx"), dict) else {}
    current_agent = acpx_cfg.get("agent") or "pi"
    # Für jeden ACP-Agenten eine schnelle Verfügbarkeitszeile (ohne Serverblockade)
    agents = []
    for agent_id, meta in ACP_AGENTS.items():
        probe_cfg = json.loads(json.dumps(cfg))
        probe_cfg.setdefault("acpx", {})["agent"] = agent_id
        probe = acpx_health(probe_cfg, base_dir)
        agents.append({
            "id": agent_id,
            "label": meta["label"],
            "command": meta["command"],
            "package": meta["package"],
            "requirements": meta["requirements"],
            "available": bool(probe.get("ok")),
            "message": probe.get("message"),
            "selected": agent_id == current_agent,
        })
    return {
        "ok": True,
        "active": {
            **info,
            "timeoutSeconds": timeout_seconds if timeout_seconds is not None else effective_timeout(cfg),
            "timeoutFromEnv": bool(os.environ.get(CHAT_TIMEOUT_ENV, "").strip()),
            "config": public_config(cfg),
        },
        "config": public_config(cfg),
        "adapters": [
            {"id": "opencode", "label": ADAPTERS["opencode"], "available": True,
             "message": error or "OpenCode-CLI verfügbar"},
            {"id": "acpx", "label": ADAPTERS["acpx"], "available": bool(health.get("ok")),
             "message": health.get("message"), "agents": agents},
        ],
        "providers": grouped_models(models),
        "opencodeModelsError": error,
        "health": {"acpx": health},
    }
