#!/usr/bin/env python3
"""Eingebetteter Agent-Dialog (A4).

Gekapselter Backend-Adapter für persistente Chat-Sessions im Repo-Kontext.
Als Transport dient die OpenCode-CLI (`opencode run --format json --session …`),
deren JSON-Events normalisiert und über eine Job-/Event-Queue an das
Frontend gestreamt werden. SDK/acpx oder andere Backends lassen sich durch
einen austauschbaren Adapter mit derselben `stream(request)`-Schnittstelle
ergänzen. Secrets bleiben ausschließlich in der Server-Umgebung.
"""

from __future__ import annotations

import json
import math
import os
import queue
import re
import signal
import subprocess
import threading
import time
import uuid
from datetime import datetime, timezone

import agent_config
import agent_policy

SESSION_RE = re.compile(r"^ses_[A-Za-z0-9]{6,80}$")
MAX_MESSAGE_CHARS = 8000
MAX_PROMPT_CHARS = 48000
MAX_HISTORY = 300
DEFAULT_PERMISSIONS = {"read": True, "write": False, "execute": False}
DEFAULT_CHAT_TIMEOUT = agent_config.DEFAULT_CHAT_TIMEOUT
CHAT_TIMEOUT_ENV = agent_config.CHAT_TIMEOUT_ENV
ACPX_SESSION_PREFIX = "ses_acpx"
CHAT_TERM_GRACE = 2.0
IMAGE_EXTENSIONS = (".png", ".jpg", ".jpeg", ".webp")
TEXT_ONLY_MODEL_PATTERNS = (
    "deepseek-chat", "deepseek-reasoner", "deepseek-r1", "gpt-3.5", "o1-mini",
)
ATTACHMENT_LABELS = {"focus": "Fokus-Ausschnitt", "full": "Vollchart"}
CHAT_ARTIFACT_FILES = ("chart-last.png", "chart-last.jpg", "chart-last.jpeg", "chart-last.webp", "chart-focus.png")


class ChatError(Exception):
    def __init__(self, code, message, status=400):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status


class ChatPermissionDenied(Exception):
    """Adapter signalisiert eine abgelehnte/benötigte Berechtigung."""

    def __init__(self, action="tool", message="Berechtigung erforderlich"):
        super().__init__(message)
        self.action = action
        self.message = message


def _now_iso():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def normalize_permissions(raw):
    if raw is None:
        return dict(DEFAULT_PERMISSIONS)
    if not isinstance(raw, dict):
        raise ChatError("VALIDATION", "permissions muss ein JSON-Objekt sein", 400)
    for forbidden in ("code", "codeWrite", "code_write", "software", "filesystem"):
        if raw.get(forbidden):
            raise ChatError(
                "VALIDATION",
                f"permissions.{forbidden} ist im Agentenmodus nicht erlaubt (nur Chart/Pine)",
                400,
            )
    out = dict(DEFAULT_PERMISSIONS)
    for key in ("read", "write", "execute"):
        if key in raw:
            if not isinstance(raw[key], bool):
                raise ChatError("VALIDATION", f"permissions.{key} muss true/false sein", 400)
            out[key] = raw[key]
    return out


def _iso_from_mtime(path):
    try:
        dt = datetime.fromtimestamp(os.path.getmtime(path), tz=timezone.utc)
        return dt.strftime("%Y-%m-%dT%H:%M:%S.000Z")
    except OSError:
        return _now_iso()


def _image_file_meta(path):
    """Prüft, ob eine Bilddatei existiert/lesbar ist, und liefert UI-/Prompt-Metadaten."""
    if not isinstance(path, str) or not path.strip():
        return None
    abs_path = os.path.abspath(path.strip())
    if not os.path.isfile(abs_path):
        return None
    ext = os.path.splitext(abs_path)[1].lower()
    mime = {
        ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp",
    }.get(ext)
    if mime is None:
        return None
    width = height = None
    try:
        from PIL import Image
        with Image.open(abs_path) as img:
            width, height = img.size
    except Exception:
        return None
    if not width or not height:
        return None
    try:
        size_bytes = os.path.getsize(abs_path)
    except OSError:
        return None
    return {
        "path": abs_path,
        "mimeType": mime,
        "width": int(width),
        "height": int(height),
        "bytes": size_bytes,
        "capturedAt": _iso_from_mtime(abs_path),
    }


def adapter_image_support(adapter):
    """Prüft, ob Adapter/Modell Bildanhänge unterstützt -> (bool, reason)."""
    fn = getattr(adapter, "image_support", None)
    if callable(fn):
        try:
            res = fn()
        except Exception as exc:
            return False, f"Bildunterstützung nicht prüfbar: {exc}"
        if isinstance(res, tuple):
            ok = bool(res[0]) if res else False
            return ok, (res[1] if len(res) > 1 else None)
        return bool(res), None if res else "Adapter unterstützt keine Bildanhänge"
    value = getattr(adapter, "supports_images", None)
    if isinstance(value, bool):
        return value, None if value else "Adapter unterstützt keine Bildanhänge"
    return True, None


def prepare_attachment(context, screenshot_path, adapter):
    """Ermittelt den Bildanhang (Fokus/Vollchart), prüft Pfad und Modellfähigkeit."""
    ctx = context if isinstance(context, dict) else {}
    info = ctx.get("screenshotInfo") if isinstance(ctx.get("screenshotInfo"), dict) else {}
    focus = ctx.get("focus") if isinstance(ctx.get("focus"), dict) else {}
    path = screenshot_path or ctx.get("screenshotPath") or info.get("path")
    kind = info.get("kind") or ("focus" if focus.get("active") else "full")
    fallback = bool(info.get("fallback"))
    result = {
        "sent": False,
        "status": "missing",
        "kind": None,
        "fallback": fallback,
        "path": None,
        "requestedPath": os.path.abspath(str(path)) if isinstance(path, str) and path.strip() else None,
        "mimeType": None,
        "width": None,
        "height": None,
        "bytes": None,
        "capturedAt": None,
        "reason": None,
    }
    if not isinstance(path, str) or not path.strip():
        result["reason"] = "Kein Screenshot verfügbar"
        return result
    meta = _image_file_meta(path)
    if meta is None:
        result["reason"] = f"Bildpfad fehlt oder ist kein lesbares Bild: {path}"
        return result
    result.update({
        "path": meta["path"], "mimeType": meta["mimeType"], "width": meta["width"],
        "height": meta["height"], "bytes": meta["bytes"], "capturedAt": meta["capturedAt"],
    })
    supported, reason = adapter_image_support(adapter)
    if not supported:
        result["status"] = "unsupported"
        result["reason"] = reason or "Modell/Adapter ohne Bildunterstützung"
        return result
    result["sent"] = True
    result["status"] = "ok"
    result["kind"] = kind if kind in ATTACHMENT_LABELS else "full"
    result["attachment"] = {
        "path": meta["path"],
        "kind": result["kind"],
        "mimeType": meta["mimeType"],
        "width": meta["width"],
        "height": meta["height"],
        "bytes": meta["bytes"],
        "capturedAt": meta["capturedAt"],
    }
    return result


def _brief(value, limit=240):
    if not isinstance(value, str):
        try:
            value = json.dumps(value, ensure_ascii=False)
        except Exception:
            value = str(value)
    value = value.strip()
    return value[:limit] + (" …" if len(value) > limit else "")


def parse_opencode_event(obj):
    """Normalisiert ein OpenCode-JSON-Event zu 0..n Chat-Events (ohne sessionId)."""
    if not isinstance(obj, dict):
        return []
    typ = str(obj.get("type") or "")
    part = obj.get("part") if isinstance(obj.get("part"), dict) else {}
    out = []
    if typ == "text":
        text = part.get("text")
        if isinstance(text, str) and text:
            out.append({"type": "text", "text": text})
        return out
    if "tool" in typ.lower() or str(part.get("type") or "").startswith("tool"):
        name = part.get("tool") or part.get("name") or typ or "tool"
        state = part.get("state") if isinstance(part.get("state"), dict) else {}
        status = "running"
        if isinstance(state.get("status"), str):
            status = state["status"]
        elif isinstance(part.get("status"), str):
            status = part["status"]
        elif "result" in typ.lower() or "end" in typ.lower() or "finish" in typ.lower():
            status = "done"
        input_data = state.get("input")
        if input_data is None:
            input_data = part.get("input")
        output_data = state.get("output")
        if output_data is None:
            output_data = part.get("output")
        summary_data = state.get("summary")
        if summary_data is None:
            summary_data = part.get("summary")
        detail = input_data if input_data is not None else (
            output_data if output_data is not None else summary_data
        )
        ev = {"type": "tool", "name": str(name), "status": str(status)}
        call_id = part.get("callID") or part.get("callId") or part.get("call_id")
        if isinstance(call_id, str) and call_id.strip():
            ev["callId"] = call_id.strip()
        if input_data is not None:
            ev["input"] = input_data
            if isinstance(input_data, dict):
                for key in ("command", "cmd", "path", "filePath", "file_path", "file",
                            "target", "resource"):
                    if key in input_data and input_data[key] is not None:
                        ev[key] = input_data[key]
        if detail is not None:
            ev["detail"] = _brief(detail)
        out.append(ev)
        return out
    if typ == "permission" or str(part.get("type") or "") == "permission":
        message = part.get("message") or part.get("title") or obj.get("message") or "Berechtigung erforderlich"
        action = part.get("action") or part.get("permission") or part.get("tool") or "tool"
        out.append({
            "type": "permission",
            "permission": {"action": str(action), "message": _brief(str(message)), "decision": "required"},
            "message": _brief(str(message)),
        })
        return out
    if typ == "error":
        err = obj.get("error")
        if isinstance(err, dict):
            message = err.get("message") or err.get("type") or "Unbekannter Fehler"
        else:
            message = str(err or obj.get("message") or "Unbekannter Fehler")
        lowered = message.lower()
        if any(word in lowered for word in ("permission", "denied", "approval", "not allowed", "forbidden")):
            out.append({
                "type": "permission",
                "permission": {"action": "tool", "message": _brief(message), "decision": "denied"},
                "message": _brief(message),
            })
        else:
            out.append({"type": "error", "code": "AGENT_ERROR", "message": _brief(message, 800)})
        return out
    return out


def build_prompt(message, context=None, permissions=None, screenshot_path=None):
    permissions = normalize_permissions(permissions)
    context = context if isinstance(context, dict) else {}
    lines = [
        "Frage/Auftrag des Nutzers:",
        message.strip(),
        "",
        "Agentenmodus (Chart-Dialog): ausschließlich Chart- und Pine-Aktionen erlaubt.",
        "Software-Code (serve.py, site/*, tools/*, app/*, tests/, Doku) darf niemals geändert oder "
        "gelesen werden; bei Code-Änderungswunsch nur einen Vorschlag als Text liefern.",
        "Schreibpfade nur pine/, results/ und Chart-State; Secrets/.env/Token-Dateien sind gesperrt.",
        "Erlaubte Aktionen: Chart-Kontext/Fokus, Pine-Loop/Sweep, Screener/Fokus-Markierungen "
        "und gescopte rh.*/chartctl-Chart-Befehle.",
        "",
        "Berechtigungen (vom Menschen im Chart-Dialog gesetzt):",
        f"- lesen: {'ja' if permissions['read'] else 'nein'} (Chart lesen)",
        f"- schreiben: {'ja' if permissions['write'] else 'nein'} (Chart anpassen)",
        f"- ausführen: {'ja' if permissions['execute'] else 'nein'} (Pine ausführen)",
    ]
    if not permissions["write"] or not permissions["execute"]:
        lines.append(
            "Fehlende Rechte nicht umgehen: keine Dateien/State ändern bzw. keine Befehle ausführen, "
            "sondern Erklärung oder Rückfrage liefern."
        )
    lines.append(
        "Referenzregel: #1, #2, … bezeichnen ausschließlich Fokus-Markierungen. "
        "Zeichnungen sind Z1, Z2, … und werden niemals mit #N angesprochen."
    )
    dataset = context.get("datasetId")
    if dataset:
        lines.append(f"Aktiver Datensatz: {dataset}")
    lines.extend([
        "Daten-Tools (tool-first): Der Chart-Kontext enthält nur kompakte Metadaten und Fokus-Grenzen #N. "
        "Was du für die Analyse brauchst, holst du dir gezielt mit chartctl – nichts erfinden.",
        f"- Bars/OHLCV: `python3 tools/chartctl.py data bars --dataset {dataset or '<id>'} --mark 1 --limit 200` "
        "(oder `--from`/`--to` als UTC ms/ISO-8601)",
        f"- Indikatoren: `python3 tools/chartctl.py data indicators --dataset {dataset or '<id>'} --mark 1`",
        f"- Zeichnungen: `python3 tools/chartctl.py data drawings --dataset {dataset or '<id>'}` "
        "(einzeln `--ref Z1` oder `--id …`)",
        f"- Trades/Backtest: `python3 tools/chartctl.py data trades --dataset {dataset or '<id>'} --limit 50`",
        "- Pine-Ergebnisse/Sweeps: `python3 tools/chartctl.py data results [--name NAME]` / "
        "`python3 tools/chartctl.py data sweeps --name NAME`",
        "- Screener/Watchlist/Datasets: `python3 tools/chartctl.py screen …`, "
        "`chartctl data watchlist`, `chartctl data datasets`",
        "- Chart-State/Screenshot: `chartctl state`, `chartctl shot --out PATH`; "
        "Kontextdetails explizit mit `chartctl context --include bars,indicators,drawings,trades`",
        "Fokus-Markierungen #N (Zeitgrenzen, Preisbereich, Bar-Anzahl) sind der Einstiegspunkt für gezielte Abfragen. "
        "Lesender Datenzugriff auf alle Chart-/Analyse-Daten und Ergebnisse ist über chartctl erlaubt; "
        "Software-Code, Secrets und generischer Shell bleiben gesperrt.",
        "Effiziente Sweeps: Parameter-Grids bündeln (ein Sweep-Aufruf mit mehreren Varianten) statt vieler "
        "Einzel-Sweeps mit gleichem Namen; vorhandene Ergebnisse/Sweeps zuerst prüfen und identische Läufe "
        "nicht wiederholen.",
    ])
    focus = context.get("focus")
    if isinstance(focus, dict) and focus.get("requested"):
        if focus.get("active"):
            lines.append(
                f"Fokus-Kontext: aktiv (nur markierte Bereiche #{', #'.join(str(n) for n in focus.get('numbers') or [])}; "
                f"nur Metadaten, Vollchart-Daten nicht enthalten)"
            )
        else:
            lines.append(
                "Fokus-Kontext: angefordert, aber keine Markierungen gesetzt – normaler Kontext (nur Metadaten) wird verwendet."
            )
    available_numbers = []
    if isinstance(focus, dict) and focus.get("active"):
        available_numbers = [int(n) for n in focus.get("numbers") or [] if isinstance(n, (int, float))]
    elif isinstance(context.get("focusNumbers"), list):
        available_numbers = [int(n) for n in context["focusNumbers"] if isinstance(n, (int, float))]
    elif isinstance(context.get("focusMarks"), list):
        available_numbers = [
            int(m.get("number")) for m in context["focusMarks"]
            if isinstance(m, dict) and isinstance(m.get("number"), (int, float))
        ]
    if available_numbers:
        lines.append("Verfügbare Fokus-Markierungen: " + ", ".join(f"#{n}" for n in available_numbers))
    requested_numbers = []
    for match in re.findall(r"#(\d+)", message):
        number = int(match)
        if number not in requested_numbers:
            requested_numbers.append(number)
    for number in requested_numbers:
        if number not in available_numbers:
            lines.append(
                f"Keine Fokus-Markierung #{number} – nicht auf Zeichnung ausweichen. "
                f"Erkläre dem Nutzer, dass Fokus-Markierung #{number} fehlt, und frage nach, welche Markierung gemeint ist."
            )
    md = context.get("markdown")
    if isinstance(md, str) and md.strip():
        lines.extend(["", "Chart-Kontext:", md.strip()])
    shot = screenshot_path or context.get("screenshotPath")
    if isinstance(shot, str) and shot.strip():
        lines.extend(["", f"Screenshot des aktiven Charts: {shot.strip()}"])
    attachment = context.get("attachment") if isinstance(context.get("attachment"), dict) else None
    if attachment:
        if attachment.get("sent"):
            label = ATTACHMENT_LABELS.get(attachment.get("kind"), "Bild")
            lines.append(
                f"Bildanhang: {label} ({attachment.get('width')}x{attachment.get('height')} px, "
                f"{attachment.get('capturedAt')}) wird als Bilddatei mitgesendet: {attachment.get('path')}"
            )
            if attachment.get("fallback"):
                lines.append(
                    "Fokus-Zuschnitt fehlgeschlagen – Voll-Screenshot wird als Fallback angehängt."
                )
        elif attachment.get("status") == "unsupported":
            lines.append(
                "Hinweis: Kein Bildanhang – Modell/Adapter ohne Bildunterstützung "
                f"({attachment.get('reason') or 'unbekannt'}). Keine Bildanalyse behaupten; "
                "nur mit dem Chart-Kontext arbeiten."
            )
        else:
            lines.append(
                "Hinweis: Kein Bildanhang verfügbar "
                f"({attachment.get('reason') or 'kein Screenshot'}). Keine Bildanalyse behaupten; "
                "nur mit dem Chart-Kontext arbeiten."
            )
    notes = context.get("notes")
    if isinstance(notes, list) and notes:
        lines.extend(["", "Kontext-Hinweise: " + "; ".join(str(n) for n in notes[:10])])
    prompt = "\n".join(lines).strip()
    if len(prompt) > MAX_PROMPT_CHARS:
        prompt = prompt[:MAX_PROMPT_CHARS] + "\n… (Kontext gekürzt)"
    return prompt


def _chat_timeout_from_env(default=DEFAULT_CHAT_TIMEOUT):
    raw = os.environ.get(CHAT_TIMEOUT_ENV, "").strip()
    if not raw:
        return float(default)
    try:
        value = float(raw)
    except ValueError:
        return float(default)
    if not math.isfinite(value) or value <= 0:
        return float(default)
    return value


def _terminate_process_group(proc, grace=CHAT_TERM_GRACE):
    """Beendet den CLI-Prozess samt gesamter Prozessgruppe (TERM, dann KILL)."""
    if proc is None:
        return
    if os.name != "posix":
        if proc.poll() is None:
            try:
                proc.terminate()
                proc.wait(timeout=grace)
            except Exception:
                try:
                    proc.kill()
                    proc.wait(timeout=1.0)
                except Exception:
                    pass
        return
    group = proc.pid

    def group_alive():
        proc.poll()
        try:
            os.killpg(group, 0)
            return True
        except ProcessLookupError:
            return False
        except OSError:
            return False

    if group_alive():
        try:
            os.killpg(group, signal.SIGTERM)
        except OSError:
            pass
        deadline = time.time() + max(0.05, float(grace))
        while time.time() < deadline:
            if not group_alive():
                break
            time.sleep(0.05)
        if group_alive():
            try:
                os.killpg(group, signal.SIGKILL)
            except OSError:
                pass
            kill_deadline = time.time() + 1.0
            while time.time() < kill_deadline and group_alive():
                time.sleep(0.05)
    try:
        proc.wait(timeout=1.0)
    except Exception:
        pass


class OpenCodeCliAdapter:
    """Persistente Sessions über `opencode run --format json` (gekapselter Adapter)."""

    name = "opencode-cli"
    accepts_cancel_event = True

    def __init__(self, base_dir=".", executable=None, timeout=None, model=None, agent=None,
                 supports_images=None, delete_timeout=20.0, extra_env=None,
                 standalone=False, provider=None):
        self.base_dir = base_dir
        self.executable = executable or os.environ.get("RH_CHAT_OPENCODE_BIN", "opencode")
        if timeout is None:
            self.timeout = _chat_timeout_from_env()
        else:
            self.timeout = float(timeout)
            if not math.isfinite(self.timeout) or self.timeout <= 0:
                self.timeout = _chat_timeout_from_env()
        self.delete_timeout = float(delete_timeout)
        self.model = model or os.environ.get("RH_CHAT_MODEL") or None
        self.agent = agent or os.environ.get("RH_CHAT_AGENT") or "chart-analyst"
        self.provider = provider or (self.model.split("/", 1)[0] if self.model and "/" in self.model else None)
        self.extra_env = {str(k): str(v) for k, v in (extra_env or {}).items()}
        self.standalone = bool(standalone)
        self._supports_images = supports_images
        if self._supports_images is None and os.environ.get("RH_CHAT_IMAGES") in ("0", "false", "no"):
            self._supports_images = False

    def _env(self):
        return {**os.environ, **self.extra_env} if self.extra_env else None

    def image_support(self):
        if self._supports_images is not None:
            ok = bool(self._supports_images)
            return ok, None if ok else "Bildunterstützung per Konfiguration deaktiviert"
        model = (self.model or "").lower()
        for pattern in TEXT_ONLY_MODEL_PATTERNS:
            if pattern in model:
                return False, f"Modell {self.model} unterstützt keine Bildanhänge"
        return True, None

    def delete_session(self, session_id):
        """Löscht eine persistente OpenCode-Session samt Kind-Sessions."""
        if not isinstance(session_id, str) or not SESSION_RE.match(session_id):
            return {"ok": False, "message": "Ungültige Session-ID"}
        cmd = [self.executable, "session", "delete", session_id]
        try:
            proc = subprocess.run(
                cmd, cwd=self.base_dir, capture_output=True, text=True,
                stdin=subprocess.DEVNULL, timeout=self.delete_timeout,
                env=self._env(),
            )
        except subprocess.TimeoutExpired:
            return {"ok": False, "message": "Zeitüberschreitung beim Löschen der Agent-Session"}
        except OSError as exc:
            return {"ok": False, "message": f"OpenCode-CLI nicht startbar: {exc}"}
        detail = (proc.stderr or proc.stdout or "").strip()
        if proc.returncode == 0:
            return {"ok": True, "message": detail[:240] or "Agent-Session gelöscht"}
        return {
            "ok": False,
            "message": detail[:240] or f"OpenCode-CLI endete mit Code {proc.returncode}",
        }

    def stream(self, request):
        session_id = request.get("sessionId")
        permissions = normalize_permissions(request.get("permissions"))
        raw_attachments = request.get("attachments") if isinstance(request.get("attachments"), list) else []
        attachments = []
        for item in raw_attachments:
            path = item.get("path") if isinstance(item, dict) else item
            if not isinstance(path, str) or not path.strip():
                yield {"type": "error", "code": "ATTACHMENT_MISSING", "message": "Bildanhang ohne gültigen Pfad"}
                continue
            abs_path = os.path.abspath(path.strip())
            if not os.path.isfile(abs_path):
                yield {"type": "error", "code": "ATTACHMENT_MISSING", "message": f"Bildanhang fehlt: {abs_path}"}
                continue
            if os.path.splitext(abs_path)[1].lower() not in IMAGE_EXTENSIONS:
                yield {"type": "error", "code": "ATTACHMENT_MISSING", "message": f"Kein Bildformat: {abs_path}"}
                continue
            attachments.append(abs_path)
        if attachments:
            supported, reason = self.image_support()
            if not supported:
                yield {
                    "type": "error", "code": "IMAGE_UNSUPPORTED",
                    "message": f"Bildanhang nicht möglich: {reason or 'Modell ohne Bildunterstützung'}",
                }
                attachments = []
        cancel_event = request.get("cancelEvent")
        cmd = [self.executable, "run", "--format", "json"]
        if self.standalone:
            cmd.append("--standalone")
        if session_id:
            cmd.extend(["--session", session_id])
        if permissions.get("write") or permissions.get("execute"):
            cmd.append("--auto")
        if self.model:
            cmd.extend(["--model", self.model])
        if self.agent:
            cmd.extend(["--agent", self.agent])
        for path in attachments:
            cmd.extend(["--file", path])
        cmd.append(request.get("prompt") or "")
        popen_kwargs = {}
        if os.name == "posix":
            popen_kwargs["start_new_session"] = True
        try:
            proc = subprocess.Popen(
                cmd, cwd=self.base_dir, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                stdin=subprocess.DEVNULL, text=True, bufsize=1, env=self._env(),
                **popen_kwargs,
            )
        except OSError as exc:
            yield {"type": "error", "code": "ADAPTER_UNAVAILABLE", "message": f"OpenCode-CLI nicht startbar: {exc}"}
            return
        deadline = time.time() + self.timeout
        emitted_error = False
        timed_out = False
        cancelled = False
        rc = None
        session_seen = None
        lines = queue.Queue()

        def read_stdout():
            try:
                for raw_line in proc.stdout:
                    lines.put(raw_line)
            except Exception:
                pass
            finally:
                lines.put(None)

        reader = threading.Thread(target=read_stdout, daemon=True)
        reader.start()
        try:
            while True:
                if cancel_event is not None and cancel_event.is_set():
                    cancelled = True
                    _terminate_process_group(proc)
                    emitted_error = True
                    yield {"type": "error", "code": "CANCELLED", "message": "Vom Nutzer abgebrochen"}
                    break
                remaining = deadline - time.time()
                if remaining <= 0:
                    timed_out = True
                    _terminate_process_group(proc)
                    emitted_error = True
                    yield {"type": "error", "code": "TIMEOUT", "message": "Zeitüberschreitung der Agent-Antwort"}
                    break
                try:
                    line = lines.get(timeout=min(0.2, remaining))
                except queue.Empty:
                    if proc.poll() is not None:
                        try:
                            line = lines.get(timeout=0.05)
                        except queue.Empty:
                            break
                    else:
                        continue
                if line is None:
                    break
                line = line.strip()
                if not line:
                    continue
                try:
                    obj = json.loads(line)
                except Exception:
                    continue
                sid = obj.get("sessionID") if isinstance(obj, dict) else None
                if not sid and isinstance(obj, dict) and isinstance(obj.get("part"), dict):
                    sid = obj["part"].get("sessionID")
                if isinstance(sid, str) and sid and sid != session_seen:
                    session_seen = sid
                    yield {"type": "session", "sessionId": sid}
                for event in parse_opencode_event(obj):
                    if event.get("type") == "error":
                        emitted_error = True
                    yield event
            if not timed_out and not cancelled:
                try:
                    rc = proc.wait(timeout=2)
                except Exception:
                    rc = proc.poll()
                _terminate_process_group(proc)
            stderr = ""
            try:
                stderr = (proc.stderr.read() or "").strip()
            except Exception:
                pass
            if not emitted_error and rc not in (0, None):
                lowered = stderr.lower()
                if any(word in lowered for word in ("permission", "denied", "approval", "forbidden")):
                    yield {
                        "type": "permission",
                        "permission": {"action": "tool", "message": _brief(stderr or "Berechtigung erforderlich"),
                                       "decision": "required"},
                        "message": _brief(stderr or "Berechtigung erforderlich"),
                    }
                else:
                    yield {
                        "type": "error", "code": "ADAPTER_ERROR",
                        "message": _brief(stderr or f"OpenCode-CLI endete mit Code {rc}", 800),
                    }
        finally:
            _terminate_process_group(proc)
            try:
                reader.join(timeout=1.0)
            except Exception:
                pass
            try:
                proc.stdout.close()
            except Exception:
                pass
            try:
                proc.stderr.close()
            except Exception:
                pass


def _redact_secrets(text, secrets):
    value = str(text or "")
    for secret in secrets or []:
        if isinstance(secret, str) and secret:
            value = value.replace(secret, "***")
    return value


def _acp_update_text(content):
    if isinstance(content, dict):
        if content.get("type") == "text" and isinstance(content.get("text"), str):
            return content["text"]
        if isinstance(content.get("content"), list):
            return "".join(_acp_update_text(part) for part in content["content"])
    if isinstance(content, list):
        return "".join(_acp_update_text(part) for part in content)
    return ""


def parse_acp_event(obj, permissions=None, base_dir="."):
    """Normalisiert ACP-/acpx-Bridge-Events zu Chat-Events (ohne sessionId)."""
    if not isinstance(obj, dict):
        return []
    if "jsonrpc" in obj or "method" in obj:
        method = str(obj.get("method") or "")
        params = obj.get("params") if isinstance(obj.get("params"), dict) else {}
        if method == "session/update":
            update = params.get("update") if isinstance(params.get("update"), dict) else {}
            kind = str(update.get("sessionUpdate") or "")
            if kind == "agent_message_chunk":
                text = _acp_update_text(update.get("content"))
                return [{"type": "text", "text": text}] if text else []
            if kind in ("tool_call", "tool_call_update"):
                return [agent_policy.acp_tool_call_to_event(update)]
            return []
        if method == "session/request_permission":
            tool_call = params.get("toolCall") if isinstance(params.get("toolCall"), dict) else {}
            decision = agent_policy.classify_acp_tool_call(tool_call, base_dir, permissions=permissions)
            allowed = bool(decision.get("allowed"))
            message = "ACP-Berechtigung serverseitig erlaubt" if allowed else (
                decision.get("reason") or "Aktion im Agentenmodus nicht erlaubt"
            )
            call_id = tool_call.get("toolCallId") or tool_call.get("callId")
            out = {
                "type": "permission",
                "permission": {
                    "action": decision.get("action") or "tool",
                    "message": message,
                    "decision": "allowed" if allowed else "denied",
                    "code": decision.get("code"),
                    "resource": decision.get("resource"),
                },
                "message": message,
            }
            if isinstance(call_id, str) and call_id.strip():
                out["callId"] = call_id.strip()
            return [out]
        if method == "session/prompt":
            return []
        return []
    typ = str(obj.get("type") or "")
    if typ == "text_delta":
        if obj.get("stream") == "thought":
            return []
        text = obj.get("text")
        return [{"type": "text", "text": text}] if isinstance(text, str) and text else []
    if typ in ("tool_call", "tool_call_update"):
        return [agent_policy.acp_tool_call_to_event(obj)]
    if typ in ("session", "text", "tool", "attachment"):
        return [obj]
    if typ == "permission":
        return [obj]
    if typ == "error":
        return [{
            "type": "error",
            "code": obj.get("code") or "ACP_ERROR",
            "message": _brief(str(obj.get("message") or "ACP-Fehler"), 800),
        }]
    if typ in ("status", "done"):
        return []
    return []


class AcpxAdapter:
    """ACP-Agenten über das npm-Paket `acpx` (A21), mit A12-Permission-Guard."""

    name = "acpx"
    accepts_cancel_event = True

    def __init__(self, base_dir=".", node_bin=None, bridge_path=None, agent="pi",
                 cli_path="", model="", base_url="", api_key="", timeout=None,
                 supports_images=None, state_dir=None, delete_timeout=20.0,
                 policy_script=None):
        self.base_dir = base_dir
        self.node_bin = node_bin or os.environ.get("RH_ACPX_NODE_BIN") or "node"
        root = os.path.dirname(os.path.abspath(__file__))
        self.bridge_path = (
            bridge_path
            or os.environ.get("RH_ACPX_BRIDGE")
            or os.path.join(root, "acpx_bridge.mjs")
        )
        self.agent = agent or "pi"
        self.cli_path = cli_path or ""
        self.model = model or None
        self.base_url = base_url or ""
        self.api_key = api_key or ""
        self.state_dir = state_dir or os.environ.get("RH_ACPX_STATE_DIR") or None
        self.policy_script = policy_script or os.path.join(root, "acpx_policy.py")
        self.delete_timeout = float(delete_timeout)
        if timeout is None:
            self.timeout = _chat_timeout_from_env()
        else:
            self.timeout = float(timeout)
            if not math.isfinite(self.timeout) or self.timeout <= 0:
                self.timeout = _chat_timeout_from_env()
        self._supports_images = supports_images

    def image_support(self):
        if self._supports_images is True:
            return True, None
        if self._supports_images is False:
            return False, "Bildunterstützung für diesen ACP-Agenten deaktiviert"
        return False, "Bildunterstützung für ACP-Agenten nicht konfiguriert (im KI-Dialog aktivierbar)"

    def _bridge_request(self, **fields):
        state_dir = self.state_dir
        if not state_dir:
            try:
                state_dir = os.path.join(
                    str(agent_config.config_path(self.base_dir).parent), "acpx_state"
                )
            except Exception:
                state_dir = os.path.join(
                    os.path.expanduser("~"), ".config", "rhcharting", "acpx_state"
                )
        payload = {
            "baseDir": self.base_dir,
            "agent": self.agent,
            "cliPath": self.cli_path,
            "model": self.model or "",
            "baseUrl": self.base_url or "",
            "apiKey": self.api_key or "",
            "stateDir": state_dir,
            "policyScript": self.policy_script,
        }
        payload.update(fields)
        return payload

    def _run_bridge(self, payload, timeout):
        cmd = [self.node_bin, self.bridge_path]
        popen_kwargs = {}
        if os.name == "posix":
            popen_kwargs["start_new_session"] = True
        proc = subprocess.Popen(
            cmd, cwd=self.base_dir, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
            stderr=subprocess.PIPE, text=True, bufsize=1, **popen_kwargs,
        )
        try:
            proc.stdin.write(json.dumps(payload, ensure_ascii=False))
            proc.stdin.close()
        except Exception:
            pass
        try:
            out, err = proc.communicate(timeout=timeout)
        except subprocess.TimeoutExpired:
            _terminate_process_group(proc)
            try:
                out, err = proc.communicate(timeout=1)
            except Exception:
                out, err = "", ""
        return proc.returncode, out or "", err or "", proc

    def delete_session(self, session_id):
        if not isinstance(session_id, str) or not SESSION_RE.match(session_id):
            return {"ok": False, "message": "Ungültige Session-ID"}
        payload = self._bridge_request(op="delete", sessionId=session_id)
        try:
            rc, out, err, _proc = self._run_bridge(payload, self.delete_timeout)
        except OSError as exc:
            return {"ok": False, "message": f"acpx-Bridge nicht startbar: {_redact_secrets(exc, [self.api_key])}"}
        for line in reversed((out or "").splitlines()):
            line = line.strip()
            if not line:
                continue
            try:
                obj = json.loads(line)
            except Exception:
                continue
            if isinstance(obj, dict) and "ok" in obj:
                return {"ok": bool(obj.get("ok")),
                        "message": _brief(str(obj.get("message") or ""), 240) or "acpx-Session gelöscht"}
        detail = _redact_secrets((err or out or "").strip(), [self.api_key])
        return {"ok": rc == 0,
                "message": _brief(detail, 240) or f"acpx-Bridge endete mit Code {rc}"}

    def stream(self, request):
        session_id = request.get("sessionId")
        if not isinstance(session_id, str) or not SESSION_RE.match(session_id):
            session_id = ACPX_SESSION_PREFIX + uuid.uuid4().hex[:16]
        permissions = normalize_permissions(request.get("permissions"))
        raw_attachments = request.get("attachments") if isinstance(request.get("attachments"), list) else []
        attachments = []
        for item in raw_attachments:
            path = item.get("path") if isinstance(item, dict) else item
            if not isinstance(path, str) or not path.strip():
                yield {"type": "error", "code": "ATTACHMENT_MISSING", "message": "Bildanhang ohne gültigen Pfad"}
                continue
            abs_path = os.path.abspath(path.strip())
            if not os.path.isfile(abs_path):
                yield {"type": "error", "code": "ATTACHMENT_MISSING", "message": f"Bildanhang fehlt: {abs_path}"}
                continue
            if os.path.splitext(abs_path)[1].lower() not in IMAGE_EXTENSIONS:
                yield {"type": "error", "code": "ATTACHMENT_MISSING", "message": f"Kein Bildformat: {abs_path}"}
                continue
            attachments.append({"path": abs_path, "mimeType": _image_file_meta(abs_path)["mimeType"]})
        if attachments:
            supported, reason = self.image_support()
            if not supported:
                yield {
                    "type": "error", "code": "IMAGE_UNSUPPORTED",
                    "message": f"Bildanhang nicht möglich: {reason or 'Agent ohne Bildunterstützung'}",
                }
                attachments = []
        payload = self._bridge_request(
            op="prompt", sessionId=session_id,
            prompt=request.get("prompt") or "",
            permissions=permissions,
            attachments=attachments,
        )
        cancel_event = request.get("cancelEvent")
        cmd = [self.node_bin, self.bridge_path]
        popen_kwargs = {}
        if os.name == "posix":
            popen_kwargs["start_new_session"] = True
        try:
            proc = subprocess.Popen(
                cmd, cwd=self.base_dir, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                stderr=subprocess.PIPE, text=True, bufsize=1, **popen_kwargs,
            )
        except OSError as exc:
            yield {
                "type": "error", "code": "ADAPTER_UNAVAILABLE",
                "message": f"acpx-Bridge nicht startbar: {_redact_secrets(exc, [self.api_key])}",
            }
            return
        try:
            proc.stdin.write(json.dumps(payload, ensure_ascii=False))
            proc.stdin.close()
        except Exception:
            pass
        deadline = time.time() + self.timeout
        emitted_error = False
        timed_out = False
        cancelled = False
        session_emitted = False
        lines = queue.Queue()

        def read_stdout():
            try:
                for raw_line in proc.stdout:
                    lines.put(raw_line)
            except Exception:
                pass
            finally:
                lines.put(None)

        reader = threading.Thread(target=read_stdout, daemon=True)
        reader.start()
        try:
            yield {"type": "session", "sessionId": session_id}
            session_emitted = True
            while True:
                if cancel_event is not None and cancel_event.is_set():
                    cancelled = True
                    _terminate_process_group(proc)
                    emitted_error = True
                    yield {"type": "error", "code": "CANCELLED", "message": "Vom Nutzer abgebrochen"}
                    break
                remaining = deadline - time.time()
                if remaining <= 0:
                    timed_out = True
                    _terminate_process_group(proc)
                    emitted_error = True
                    yield {"type": "error", "code": "TIMEOUT", "message": "Zeitüberschreitung der Agent-Antwort"}
                    break
                try:
                    line = lines.get(timeout=min(0.2, remaining))
                except queue.Empty:
                    if proc.poll() is not None:
                        try:
                            line = lines.get(timeout=0.05)
                        except queue.Empty:
                            break
                    else:
                        continue
                if line is None:
                    break
                line = line.strip()
                if not line:
                    continue
                try:
                    obj = json.loads(line)
                except Exception:
                    continue
                if isinstance(obj, dict) and obj.get("type") == "session":
                    sid = obj.get("sessionId")
                    if isinstance(sid, str) and SESSION_RE.match(sid) and sid != session_id:
                        session_id = sid
                        yield {"type": "session", "sessionId": sid}
                    continue
                for event in parse_acp_event(obj, permissions=permissions, base_dir=self.base_dir):
                    ev = dict(event)
                    if ev.get("type") == "session" and ev.get("sessionId") == session_id and session_emitted:
                        continue
                    if ev.get("type") == "error":
                        emitted_error = True
                    ev["sessionId"] = session_id
                    yield ev
            if not timed_out and not cancelled:
                try:
                    proc.wait(timeout=2)
                except Exception:
                    pass
                _terminate_process_group(proc)
            stderr = ""
            try:
                stderr = (proc.stderr.read() or "").strip()
            except Exception:
                pass
            if not emitted_error and proc.returncode not in (0, None):
                safe_err = _redact_secrets(stderr, [self.api_key])
                lowered = safe_err.lower()
                if any(word in lowered for word in ("permission", "denied", "approval", "forbidden")):
                    yield {
                        "type": "permission",
                        "permission": {"action": "tool", "message": _brief(safe_err or "Berechtigung erforderlich"),
                                       "decision": "required"},
                        "message": _brief(safe_err or "Berechtigung erforderlich"),
                    }
                else:
                    yield {
                        "type": "error", "code": "ADAPTER_ERROR",
                        "message": _brief(safe_err or f"acpx-Bridge endete mit Code {proc.returncode}", 800),
                    }
        finally:
            _terminate_process_group(proc)
            try:
                reader.join(timeout=1.0)
            except Exception:
                pass
            try:
                proc.stdout.close()
            except Exception:
                pass
            try:
                proc.stderr.close()
            except Exception:
                pass


class MockChatAdapter:
    """Einfacher Mock-Adapter für Tests/Demos (kein externer Prozess)."""

    name = "mock"
    supports_images = True

    def __init__(self, responder=None):
        self.responder = responder
        self.requests = []
        self.deleted_sessions = []

    def delete_session(self, session_id):
        self.deleted_sessions.append(session_id)
        return {"ok": True, "message": "Agent-Session gelöscht"}

    def stream(self, request):
        self.requests.append(request)
        if self.responder:
            yield from self.responder(request)
            return
        yield {"type": "session", "sessionId": request.get("sessionId") or "ses_mock000001"}
        yield {"type": "text", "text": f"Mock-Antwort auf: {request.get('message', '')[:120]}"}


class ChatService:
    """Persistente Session, Job-Queue, Streaming-Events und Verlauf."""

    def __init__(self, base_dir=".", adapter=None, context_provider=None, history_path=None,
                 audit_path=None, artifact_dir=None, config_path=None, adapter_factory=None):
        self.base_dir = base_dir
        self.config_store = agent_config.ConfigStore(base_dir, config_path)
        self.config = self.config_store.load()
        self._adapter_factory = adapter_factory
        self._fixed_adapter = adapter is not None and adapter_factory is None
        if adapter is not None:
            self.adapter = adapter
        elif adapter_factory is not None:
            self.adapter = adapter_factory(self.config)
        else:
            self.adapter = self._build_adapter(self.config)
        self.context_provider = context_provider
        self.artifact_dir = artifact_dir
        self._lock = threading.RLock()
        self._cond = threading.Condition(self._lock)
        self._jobs = {}
        self._cancel_events = {}
        self._generation = 0
        self._session_id = None
        self._permissions = dict(DEFAULT_PERMISSIONS)
        self.history_path = history_path or os.path.join(base_dir, ".rhcharting", "chat_history.json")
        self.session_path = os.path.join(os.path.dirname(self.history_path), "chat_session.json")
        self.audit_path = audit_path or os.path.join(
            os.path.dirname(self.history_path), "agent_log.jsonl",
        )
        self._audit_lock = threading.Lock()
        self._history = []
        self._load()

    def _acpx_state_dir(self):
        try:
            base = agent_config.config_path(self.base_dir, self.config_store._explicit_path).parent
        except agent_config.ConfigError:
            base = os.path.join(os.path.expanduser("~"), ".config", "rhcharting")
        return os.path.join(str(base), "acpx_state")

    def _build_adapter(self, config):
        cfg = config if isinstance(config, dict) else agent_config.default_config()
        timeout = agent_config.effective_timeout(cfg)
        adapter_id = cfg.get("adapter") or "opencode"
        if adapter_id == "acpx":
            acpx = cfg.get("acpx") if isinstance(cfg.get("acpx"), dict) else {}
            supports_images = acpx.get("supportsImages")
            if supports_images is None:
                supports_images = cfg.get("supportsImages")
            return AcpxAdapter(
                self.base_dir,
                agent=acpx.get("agent") or "pi",
                cli_path=acpx.get("cliPath") or "",
                model=acpx.get("model") or "",
                base_url=acpx.get("baseUrl") or "",
                api_key=acpx.get("apiKey") or "",
                timeout=timeout,
                supports_images=supports_images,
                state_dir=self._acpx_state_dir(),
            )
        local = cfg.get("local") if isinstance(cfg.get("local"), dict) else {}
        provider = cfg.get("provider") or ""
        model = cfg.get("model") or None
        extra_env = {}
        standalone = False
        if provider == agent_config.LOCAL_PROVIDER_ID or (
            isinstance(model, str) and model.startswith(agent_config.LOCAL_PROVIDER_ID + "/")
        ):
            provider = agent_config.LOCAL_PROVIDER_ID
            if local.get("baseUrl") and local.get("model"):
                provider_file = self.config_store.write_opencode_provider_config(cfg)
                extra_env["OPENCODE_CONFIG"] = str(provider_file)
                standalone = True
                model = f"{agent_config.LOCAL_PROVIDER_ID}/{local.get('model')}"
            else:
                model = model or None
        return OpenCodeCliAdapter(
            self.base_dir,
            timeout=timeout,
            model=model,
            supports_images=cfg.get("supportsImages"),
            extra_env=extra_env,
            standalone=standalone,
            provider=provider or None,
        )

    def _audit(self, event, **fields):
        entry = {"at": _now_iso(), "event": event, **fields}
        try:
            os.makedirs(os.path.dirname(self.audit_path), exist_ok=True)
            line = json.dumps(entry, ensure_ascii=False, default=str)
            with self._audit_lock:
                with open(self.audit_path, "a", encoding="utf-8") as f:
                    f.write(line + "\n")
        except OSError:
            pass
        return entry

    # -- Persistenz -----------------------------------------------------------

    def _load(self):
        try:
            with open(self.session_path, encoding="utf-8") as f:
                data = json.load(f)
            if isinstance(data, dict):
                sid = data.get("sessionId")
                if isinstance(sid, str) and SESSION_RE.match(sid):
                    self._session_id = sid
                if isinstance(data.get("permissions"), dict):
                    try:
                        self._permissions = normalize_permissions(data["permissions"])
                    except ChatError:
                        pass
        except (OSError, ValueError):
            pass
        try:
            with open(self.history_path, encoding="utf-8") as f:
                entries = json.load(f)
            if isinstance(entries, list):
                self._history = [e for e in entries if isinstance(e, dict)][-MAX_HISTORY:]
        except (OSError, ValueError):
            self._history = []

    def _write_json(self, path, obj):
        try:
            os.makedirs(os.path.dirname(path), exist_ok=True)
            tmp = f"{path}.{os.getpid()}.{threading.get_ident()}.tmp"
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(obj, f, ensure_ascii=False, indent=2)
                f.write("\n")
            os.replace(tmp, path)
        except OSError:
            pass

    def _save_state(self):
        self._write_json(self.session_path, {
            "version": 1, "sessionId": self._session_id,
            "permissions": self._permissions, "updatedAt": _now_iso(),
        })

    def _save_history(self):
        self._write_json(self.history_path, self._history[-MAX_HISTORY:])

    def _append_history(self, entry, generation=None):
        entry = {"at": _now_iso(), **entry}
        with self._lock:
            if generation is not None and generation != self._generation:
                return None
            self._history.append(entry)
            self._history = self._history[-MAX_HISTORY:]
            self._save_history()
        return entry

    # -- Session / Konfiguration ---------------------------------------------

    def info(self):
        with self._lock:
            cfg_info = agent_config.adapter_public_info(self.config)
            supports_images, images_reason = adapter_image_support(self.adapter)
            return {
                "ok": True,
                "adapter": getattr(self.adapter, "name", self.adapter.__class__.__name__),
                "adapterLabel": cfg_info.get("adapterLabel"),
                "provider": cfg_info.get("provider") or "",
                "model": getattr(self.adapter, "model", None) or cfg_info.get("model") or "",
                "agent": cfg_info.get("agent"),
                "supportsImages": bool(supports_images),
                "supportsImagesReason": images_reason,
                "sessionId": self._session_id,
                "permissions": dict(self._permissions),
                "agentMode": agent_policy.AGENT_MODE,
                "allowedActions": list(agent_policy.ALLOWED_ACTIONS),
                "permissionLabels": {
                    "read": "Chart lesen",
                    "write": "Chart anpassen",
                    "execute": "Pine ausführen",
                },
                "timeoutSeconds": (
                    float(self.adapter.timeout)
                    if isinstance(getattr(self.adapter, "timeout", None), (int, float))
                    else None
                ),
                "historyPath": "chat_history.json",
                "config": agent_config.public_config(self.config),
            }

    def providers_payload(self):
        payload = agent_config.providers_payload(self.config, self.base_dir)
        actual_adapter = getattr(self.adapter, "name", self.adapter.__class__.__name__)
        payload["active"]["adapter"] = actual_adapter
        if isinstance(getattr(self.adapter, "timeout", None), (int, float)):
            payload["active"]["timeoutSeconds"] = float(self.adapter.timeout)
        supports_images, images_reason = adapter_image_support(self.adapter)
        payload["active"]["supportsImages"] = bool(supports_images)
        payload["active"]["supportsImagesReason"] = images_reason
        return payload

    def test_config(self, payload):
        preview = agent_config.merge_config(self.config, payload, self.base_dir)
        result = agent_config.test_connection(preview, self.base_dir)
        cfg_info = agent_config.adapter_public_info(preview)
        self._audit(
            "chat.config.test", adapter=preview.get("adapter"), provider=cfg_info.get("provider"),
            model=cfg_info.get("model"), ok=bool(result.get("ok")),
        )
        return result

    def save_config(self, payload):
        old_cfg = self.config
        old_info = agent_config.adapter_public_info(old_cfg)
        new_cfg = agent_config.merge_config(old_cfg, payload, self.base_dir)
        self.config_store.save(new_cfg)
        new_info = agent_config.adapter_public_info(new_cfg)
        if not self._fixed_adapter:
            try:
                new_adapter = (
                    self._adapter_factory(new_cfg) if self._adapter_factory is not None
                    else self._build_adapter(new_cfg)
                )
            except Exception as exc:
                # Konfiguration wurde gespeichert; Fehler beim Adapterbau klar melden.
                raise ChatError("CONFIG_BUILD", f"Adapter konnte nicht erstellt werden: {exc}", 500)
        else:
            new_adapter = self.adapter
        with self._lock:
            self.config = new_cfg
            self.adapter = new_adapter
            if (
                old_info.get("adapter") != new_info.get("adapter")
                or old_info.get("agent") != new_info.get("agent")
            ):
                self._session_id = None
                self._save_state()
        old_local = old_cfg.get("local") if isinstance(old_cfg.get("local"), dict) else {}
        new_local = new_cfg.get("local") if isinstance(new_cfg.get("local"), dict) else {}
        old_acpx = old_cfg.get("acpx") if isinstance(old_cfg.get("acpx"), dict) else {}
        new_acpx = new_cfg.get("acpx") if isinstance(new_cfg.get("acpx"), dict) else {}
        self._audit(
            "chat.config", adapter=new_cfg.get("adapter"), provider=new_info.get("provider"),
            model=new_info.get("model"), timeoutSeconds=agent_config.effective_timeout(new_cfg),
            supportsImages=new_cfg.get("supportsImages"),
            localBaseUrl=new_local.get("baseUrl") or "",
            acpxAgent=new_acpx.get("agent") or "",
            acpxCliPath=new_acpx.get("cliPath") or "",
            localKeyChanged=bool(old_local.get("apiKey")) != bool(new_local.get("apiKey"))
            or old_local.get("apiKey") != new_local.get("apiKey"),
            acpxKeyChanged=bool(old_acpx.get("apiKey")) != bool(new_acpx.get("apiKey"))
            or old_acpx.get("apiKey") != new_acpx.get("apiKey"),
        )
        return self.info()

    def cancel_job(self, job_id):
        if not isinstance(job_id, str) or not job_id.strip():
            raise ChatError("VALIDATION", "jobId fehlt", 400)
        job_id = job_id.strip()
        with self._lock:
            job = self._jobs.get(job_id)
            if job is None:
                raise ChatError("JOB_NOT_FOUND", "Chat-Job nicht gefunden", 404)
            if job.get("done"):
                return {"ok": True, "jobId": job_id, "cancelled": False, "done": True,
                        "status": job.get("status")}
            event = self._cancel_events.get(job_id)
            if event is not None:
                event.set()
            job["cancelRequested"] = True
        self._audit("chat.cancel", jobId=job_id)
        return {"ok": True, "jobId": job_id, "cancelled": True, "done": False, "status": "running"}

    def reset_session(self):
        with self._lock:
            self._session_id = None
            self._save_state()
        return self.info()

    def _artifact_directory(self):
        directory = self.artifact_dir
        if callable(directory):
            try:
                directory = directory()
            except Exception:
                directory = None
        if not directory:
            directory = os.environ.get("RH_SCREENSHOT_DIR", "").strip() or "/tmp/opencode"
        return directory

    @staticmethod
    def _remove_file(path):
        try:
            os.remove(path)
            return True
        except FileNotFoundError:
            return False
        except OSError:
            return False

    def clear(self, include_log=False):
        """Entfernt Chatverlauf, Session-State, Artefakte und bricht laufende Jobs ab."""
        if not isinstance(include_log, bool):
            raise ChatError("VALIDATION", "includeLog muss true/false sein", 400)
        warnings = []
        with self._lock:
            old_session = self._session_id
            for cancel_event in list(self._cancel_events.values()):
                try:
                    cancel_event.set()
                except Exception:
                    pass
            self._cancel_events.clear()
            self._generation += 1
            self._session_id = None
            self._history = []
            self._jobs.clear()
            self._cond.notify_all()
            removed_history = self._remove_file(self.history_path)
            removed_state = self._remove_file(self.session_path)
        if removed_history is False and os.path.exists(self.history_path):
            warnings.append("Chat-Verlauf konnte nicht gelöscht werden")
        if removed_state is False and os.path.exists(self.session_path):
            warnings.append("Session-State konnte nicht gelöscht werden")
        session_deleted = False
        if old_session:
            delete_fn = getattr(self.adapter, "delete_session", None)
            if callable(delete_fn):
                try:
                    result = delete_fn(old_session)
                except Exception:
                    result = {"ok": False, "message": "Fehler beim Löschen der Agent-Session"}
                if isinstance(result, dict):
                    if result.get("ok"):
                        session_deleted = True
                    else:
                        warnings.append(str(result.get("message") or "Agent-Session konnte nicht gelöscht werden"))
                elif result:
                    session_deleted = True
                else:
                    warnings.append("Agent-Session konnte nicht gelöscht werden")
            else:
                warnings.append("Adapter unterstützt kein Löschen der Agent-Session")
        artifact_dir = self._artifact_directory()
        for name in CHAT_ARTIFACT_FILES:
            path = os.path.join(artifact_dir, name)
            if os.path.exists(path) and not self._remove_file(path):
                warnings.append("Chat-Artefakt konnte nicht gelöscht werden")
        log_removed = False
        if include_log:
            log_removed = self._remove_file(self.audit_path)
            if not log_removed and os.path.exists(self.audit_path):
                warnings.append("Aktionslog konnte nicht gelöscht werden")
        info = self.info()
        info["warnings"] = warnings
        info["sessionDeleted"] = session_deleted
        info["cleared"] = {
            "history": True,
            "session": True,
            "artifacts": True,
            "log": bool(include_log and not (not log_removed and os.path.exists(self.audit_path))),
        }
        return info

    def set_permissions(self, permissions):
        clean = normalize_permissions(permissions)
        with self._lock:
            self._permissions = clean
            self._save_state()
        return clean

    def history(self, limit=100):
        try:
            limit = max(1, min(int(limit), MAX_HISTORY))
        except (TypeError, ValueError):
            limit = 100
        with self._lock:
            return list(self._history[-limit:])

    # -- Nachrichten / Jobs ----------------------------------------------------

    def start_message(self, message, *, dataset=None, permissions=None, context=None,
                      screenshot_path=None, adapter=None, focus=False):
        if not isinstance(message, str) or not message.strip():
            raise ChatError("VALIDATION", "message fehlt oder ist leer", 400)
        message = message.strip()
        if len(message) > MAX_MESSAGE_CHARS:
            raise ChatError("VALIDATION", f"message ist zu lang (max. {MAX_MESSAGE_CHARS} Zeichen)", 400)
        if dataset is not None and not isinstance(dataset, str):
            raise ChatError("VALIDATION", "dataset muss ein Text sein", 400)
        if not isinstance(focus, bool):
            raise ChatError("VALIDATION", "focus muss true/false sein", 400)
        perms = normalize_permissions(permissions if permissions is not None else self._permissions)
        self._audit("chat.message", dataset=dataset, focus=bool(focus), permissions=perms,
                    messageLength=len(message))
        with self._lock:
            self._permissions = perms
            self._save_state()
            generation = self._generation
            job_id = "chat-" + uuid.uuid4().hex[:12]
            job = {
                "id": job_id, "events": [], "done": False, "status": "running",
                "sessionId": self._session_id, "createdAt": _now_iso(),
                "attachment": None, "generation": generation, "cancelRequested": False,
            }
            self._jobs[job_id] = job
            cancel_event = threading.Event()
            self._cancel_events[job_id] = cancel_event
            # alte Jobs begrenzen (nur Speicher)
            if len(self._jobs) > 40:
                for old in list(self._jobs)[:-40]:
                    if self._jobs[old]["done"]:
                        self._jobs.pop(old, None)
        thread = threading.Thread(
            target=self._run_job,
            args=(job_id, message, dataset, perms, context, screenshot_path,
                  adapter or self.adapter, focus, generation, cancel_event),
            daemon=True,
        )
        thread.start()
        return {"ok": True, "jobId": job_id, "sessionId": self._session_id, "permissions": perms,
                "status": "running"}

    def _emit(self, job_id, event, generation=None):
        with self._cond:
            job = self._jobs.get(job_id)
            if job is None:
                return
            if generation is not None and generation != self._generation:
                return
            job["events"].append(event)
            self._cond.notify_all()

    def _run_job(self, job_id, message, dataset, permissions, context, screenshot_path, adapter,
                 focus=False, generation=None, cancel_event=None):
        status = "ok"
        final_text = []
        call_decisions = {}
        denied_calls = set()

        def stale():
            return generation is not None and generation != self._generation

        def emit(event):
            if not stale():
                self._emit(job_id, event, generation)

        def audit(event, **fields):
            if not stale():
                self._audit(event, **fields)

        self._append_history({"role": "user", "text": message, "datasetId": dataset,
                              "focus": bool(focus)}, generation)
        try:
            if stale():
                return
            emit({"type": "status", "sessionId": self._session_id,
                                "text": "Kontext wird gesammelt …"})
            ctx = context
            if ctx is None and self.context_provider is not None:
                try:
                    try:
                        ctx = self.context_provider(dataset, focus=bool(focus))
                    except TypeError as exc:
                        if "focus" not in str(exc):
                            raise
                        ctx = self.context_provider(dataset)
                except Exception as exc:
                    ctx = {"notes": [f"Kontext nicht verfügbar: {exc}"]}
            ctx = dict(ctx) if isinstance(ctx, dict) else {}
            if dataset and not ctx.get("datasetId"):
                ctx["datasetId"] = dataset
            attachment = prepare_attachment(ctx, screenshot_path, adapter)
            ctx["attachment"] = attachment
            prompt = build_prompt(message, ctx, permissions, screenshot_path or ctx.get("screenshotPath"))
            attachments = [attachment["attachment"]] if attachment.get("sent") else []
            request = {
                "sessionId": self._session_id,
                "prompt": prompt,
                "message": message,
                "context": ctx,
                "permissions": permissions,
                "focus": bool(focus),
                "attachments": attachments,
                "attachment": attachment,
                "timeoutSeconds": getattr(adapter, "timeout", None),
            }
            if getattr(adapter, "accepts_cancel_event", False):
                request["cancelEvent"] = cancel_event
            public_attachment = {k: v for k, v in attachment.items()
                                 if k not in ("attachment", "requestedPath")}
            if attachment.get("sent"):
                public_attachment["previewUrl"] = "/api/chat/attachment?job=" + job_id
            with self._lock:
                job_ref = self._jobs.get(job_id)
                if job_ref is not None:
                    job_ref["attachment"] = attachment if attachment.get("sent") else None
            emit({"type": "status", "sessionId": self._session_id,
                                "text": "Agent arbeitet … (erste Antwort kann einige Sekunden dauern)"})
            audit("chat.attachment", dataset=dataset, sent=bool(attachment.get("sent")),
                        status=attachment.get("status"), kind=attachment.get("kind"),
                        width=attachment.get("width"), height=attachment.get("height"),
                        reason=attachment.get("reason"))
            if attachment.get("sent"):
                emit({"type": "attachment", "sessionId": self._session_id,
                                    "attachment": public_attachment})
            emitted_session = self._session_id
            if stale():
                return
            stream = adapter.stream(request)
            try:
                for raw in stream:
                    if stale():
                        break
                    if not isinstance(raw, dict) or not isinstance(raw.get("type"), str):
                        continue
                    ev = dict(raw)
                    sid = ev.get("sessionId")
                    if stale():
                        break
                    if isinstance(sid, str) and SESSION_RE.match(sid) and sid != self._session_id:
                        with self._lock:
                            if not stale():
                                self._session_id = sid
                                self._save_state()
                    if ev["type"] == "session":
                        sid = ev.get("sessionId")
                        if isinstance(sid, str) and SESSION_RE.match(sid) and sid != emitted_session:
                            emitted_session = sid
                            emit({"type": "session", "sessionId": sid})
                        continue
                    ev["sessionId"] = self._session_id
                    if ev["type"] == "text":
                        final_text.append(ev.get("text") or "")
                        emit(ev)
                    elif ev["type"] == "tool":
                        call_id = ev.get("callId")
                        if not isinstance(call_id, str) or not call_id:
                            call_id = None
                        cached = call_decisions.get(call_id) if call_id else None
                        repeated_denial = bool(cached is not None and not cached["allowed"])
                        if cached is not None:
                            decision = cached
                        else:
                            decision = agent_policy.classify_tool_event(ev, self.base_dir)
                            if decision.get("allowed"):
                                action = decision.get("action")
                                if action == "edit" and not permissions.get("write", False):
                                    decision = {
                                        "allowed": False, "action": "edit", "resource": decision.get("resource"),
                                        "code": "PERMISSION_REQUIRED",
                                        "reason": "Schreiben/Ändern ist im Chart-Dialog nicht freigegeben",
                                    }
                                elif action == "read" and not permissions.get("read", True):
                                    decision = {
                                        "allowed": False, "action": "read", "resource": decision.get("resource"),
                                        "code": "PERMISSION_REQUIRED",
                                        "reason": "Lesen ist im Chart-Dialog nicht freigegeben",
                                    }
                            if call_id:
                                call_decisions[call_id] = decision
                        audit(
                            "chat.tool", tool=ev.get("name"), toolStatus=ev.get("status"),
                            allowed=decision["allowed"], action=decision.get("action"),
                            resource=decision.get("resource"), code=decision.get("code"),
                            reason=decision.get("reason"),
                        )
                        if not decision["allowed"]:
                            status = "permission_required"
                            if call_id and call_id in denied_calls:
                                continue
                            if call_id:
                                denied_calls.add(call_id)
                            if repeated_denial:
                                continue
                            msg = decision.get("reason") or "Aktion im Agentenmodus nicht erlaubt"
                            self._append_history({"role": "permission", "message": msg,
                                                  "decision": "denied"}, generation)
                            emit({
                                "type": "permission", "sessionId": self._session_id,
                                "callId": call_id,
                                "permission": {
                                    "action": decision.get("action") or "tool",
                                    "message": msg, "decision": "denied",
                                    "code": decision.get("code"),
                                },
                                "message": msg,
                            })
                            continue
                        self._append_history({"role": "tool", "name": ev.get("name"),
                                              "status": ev.get("status")}, generation)
                        emit(ev)
                    elif ev["type"] == "permission":
                        perm_msg = ev.get("message") or (ev.get("permission") or {}).get("message")
                        perm_decision = (ev.get("permission") or {}).get("decision", "required")
                        perm_call_id = ev.get("callId") or (ev.get("permission") or {}).get("callId")
                        audit("chat.permission", message=perm_msg, decision=perm_decision,
                              action=(ev.get("permission") or {}).get("action"),
                              resource=(ev.get("permission") or {}).get("resource"),
                              code=(ev.get("permission") or {}).get("code"))
                        if perm_decision == "allowed":
                            continue
                        if perm_call_id and perm_call_id in denied_calls:
                            continue
                        if perm_call_id:
                            denied_calls.add(perm_call_id)
                        status = "permission_required"
                        self._append_history({
                            "role": "permission",
                            "message": perm_msg,
                            "decision": perm_decision,
                        }, generation)
                        emit(ev)
                    elif ev["type"] == "error":
                        code = ev.get("code")
                        if code == "TIMEOUT":
                            status = "timeout"
                        elif code == "CANCELLED":
                            status = "cancelled"
                        else:
                            status = "error"
                        self._append_history({"role": "error", "message": ev.get("message"),
                                              "code": code}, generation)
                        emit(ev)
                        break
                    elif ev["type"] == "done":
                        status = ev.get("status") or status
                    else:
                        emit(ev)
            except ChatPermissionDenied as exc:
                status = "permission_required"
                ev = {
                    "type": "permission",
                    "sessionId": self._session_id,
                    "permission": {"action": exc.action, "message": exc.message, "decision": "denied"},
                    "message": exc.message,
                }
                self._append_history({"role": "permission", "message": exc.message, "decision": "denied"}, generation)
                emit(ev)
            finally:
                close = getattr(stream, "close", None)
                if callable(close):
                    try:
                        close()
                    except Exception:
                        pass
            if stale():
                return
            if cancel_event is not None and cancel_event.is_set() and status == "ok":
                status = "cancelled"
            text = "".join(final_text)
            if text:
                self._append_history({"role": "assistant", "text": text, "status": status}, generation)
            audit("chat.done", status=status, textLength=len(text))
        except Exception as exc:  # Adapter-/unerwarteter Fehler -> sichtbares Event
            if stale():
                return
            status = "error"
            message_text = str(exc) or exc.__class__.__name__
            audit("chat.error", code="CHAT_ERROR", message=message_text[:240])
            self._append_history({"role": "error", "message": message_text[:800], "code": "CHAT_ERROR"}, generation)
            emit({"type": "error", "code": "CHAT_ERROR", "message": message_text[:800]})
        finally:
            with self._lock:
                self._cancel_events.pop(job_id, None)
            if stale():
                with self._cond:
                    self._cond.notify_all()
                return
            done_event = {"type": "done", "sessionId": self._session_id, "status": status}
            with self._cond:
                job = self._jobs.get(job_id)
                if job is not None:
                    job["events"].append(done_event)
                    job["done"] = True
                    job["status"] = status
                    job["sessionId"] = self._session_id
                    self._cond.notify_all()

    def get_job(self, job_id):
        with self._lock:
            job = self._jobs.get(job_id)
            if job is None:
                return None
            return {"id": job["id"], "done": job["done"], "status": job["status"],
                    "sessionId": job["sessionId"], "events": list(job["events"])}

    def attachment_for_job(self, job_id):
        if not isinstance(job_id, str) or not job_id:
            return None
        with self._lock:
            job = self._jobs.get(job_id)
            attachment = job.get("attachment") if isinstance(job, dict) else None
        if not isinstance(attachment, dict):
            return None
        path = attachment.get("path")
        if not isinstance(path, str) or not os.path.isfile(path):
            return None
        return {
            "path": path,
            "mimeType": attachment.get("mimeType") or "image/png",
            "kind": attachment.get("kind"),
        }

    def wait_events(self, job_id, after=0, timeout=10.0):
        with self._cond:
            job = self._jobs.get(job_id)
            if job is None:
                return None, True
            if len(job["events"]) <= after and not job["done"]:
                self._cond.wait(timeout)
            events = job["events"][after:]
            done = job["done"] and after + len(events) >= len(job["events"])
            return events, done
