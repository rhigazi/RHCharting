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
import os
import re
import select
import subprocess
import threading
import time
import uuid
from datetime import datetime, timezone

SESSION_RE = re.compile(r"^ses_[A-Za-z0-9]{6,80}$")
MAX_MESSAGE_CHARS = 8000
MAX_PROMPT_CHARS = 48000
MAX_HISTORY = 300
DEFAULT_PERMISSIONS = {"read": True, "write": False, "execute": False}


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
    out = dict(DEFAULT_PERMISSIONS)
    for key in ("read", "write", "execute"):
        if key in raw:
            if not isinstance(raw[key], bool):
                raise ChatError("VALIDATION", f"permissions.{key} muss true/false sein", 400)
            out[key] = raw[key]
    return out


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
        state = part.get("state")
        status = "running"
        if isinstance(state, dict) and isinstance(state.get("status"), str):
            status = state["status"]
        elif isinstance(part.get("status"), str):
            status = part["status"]
        elif "result" in typ.lower() or "end" in typ.lower() or "finish" in typ.lower():
            status = "done"
        detail = part.get("input") or part.get("output") or part.get("summary")
        ev = {"type": "tool", "name": str(name), "status": str(status)}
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
        "Berechtigungen (vom Menschen im Chart-Dialog gesetzt):",
        f"- lesen: {'ja' if permissions['read'] else 'nein'}",
        f"- schreiben: {'ja' if permissions['write'] else 'nein'}",
        f"- ausführen: {'ja' if permissions['execute'] else 'nein'}",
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
    focus = context.get("focus")
    if isinstance(focus, dict) and focus.get("requested"):
        if focus.get("active"):
            lines.append(
                f"Fokus-Kontext: aktiv (nur markierte Bereiche #{', #'.join(str(n) for n in focus.get('numbers') or [])}; "
                f"Vollkontext nicht enthalten)"
            )
        else:
            lines.append(
                "Fokus-Kontext: angefordert, aber keine Markierungen gesetzt – Vollkontext wird verwendet."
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
    notes = context.get("notes")
    if isinstance(notes, list) and notes:
        lines.extend(["", "Kontext-Hinweise: " + "; ".join(str(n) for n in notes[:10])])
    prompt = "\n".join(lines).strip()
    if len(prompt) > MAX_PROMPT_CHARS:
        prompt = prompt[:MAX_PROMPT_CHARS] + "\n… (Kontext gekürzt)"
    return prompt


class OpenCodeCliAdapter:
    """Persistente Sessions über `opencode run --format json` (gekapselter Adapter)."""

    name = "opencode-cli"

    def __init__(self, base_dir=".", executable=None, timeout=120.0, model=None, agent=None):
        self.base_dir = base_dir
        self.executable = executable or os.environ.get("RH_CHAT_OPENCODE_BIN", "opencode")
        self.timeout = float(timeout)
        self.model = model or os.environ.get("RH_CHAT_MODEL") or None
        self.agent = agent or os.environ.get("RH_CHAT_AGENT") or None

    def stream(self, request):
        session_id = request.get("sessionId")
        permissions = normalize_permissions(request.get("permissions"))
        cmd = [self.executable, "run", "--format", "json"]
        if session_id:
            cmd.extend(["--session", session_id])
        if permissions.get("write") or permissions.get("execute"):
            cmd.append("--auto")
        if self.model:
            cmd.extend(["--model", self.model])
        if self.agent:
            cmd.extend(["--agent", self.agent])
        cmd.append(request.get("prompt") or "")
        try:
            proc = subprocess.Popen(
                cmd, cwd=self.base_dir, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                stdin=subprocess.DEVNULL, text=True, bufsize=1,
            )
        except OSError as exc:
            yield {"type": "error", "code": "ADAPTER_UNAVAILABLE", "message": f"OpenCode-CLI nicht startbar: {exc}"}
            return
        deadline = time.time() + self.timeout
        emitted_error = False
        session_seen = None
        try:
            while True:
                remaining = deadline - time.time()
                if remaining <= 0:
                    proc.kill()
                    emitted_error = True
                    yield {"type": "error", "code": "TIMEOUT", "message": "Zeitüberschreitung der Agent-Antwort"}
                    break
                ready, _, _ = select.select([proc.stdout], [], [], min(0.2, remaining))
                if ready:
                    line = proc.stdout.readline()
                    if not line:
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
                elif proc.poll() is not None:
                    break
            try:
                rc = proc.wait(timeout=2)
            except Exception:
                rc = proc.poll()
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
            if proc.poll() is None:
                proc.kill()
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

    def __init__(self, responder=None):
        self.responder = responder
        self.requests = []

    def stream(self, request):
        self.requests.append(request)
        if self.responder:
            yield from self.responder(request)
            return
        yield {"type": "session", "sessionId": request.get("sessionId") or "ses_mock000001"}
        yield {"type": "text", "text": f"Mock-Antwort auf: {request.get('message', '')[:120]}"}


class ChatService:
    """Persistente Session, Job-Queue, Streaming-Events und Verlauf."""

    def __init__(self, base_dir=".", adapter=None, context_provider=None, history_path=None):
        self.base_dir = base_dir
        self.adapter = adapter or OpenCodeCliAdapter(base_dir)
        self.context_provider = context_provider
        self._lock = threading.RLock()
        self._cond = threading.Condition(self._lock)
        self._jobs = {}
        self._session_id = None
        self._permissions = dict(DEFAULT_PERMISSIONS)
        self.history_path = history_path or os.path.join(base_dir, ".rhcharting", "chat_history.json")
        self.session_path = os.path.join(os.path.dirname(self.history_path), "chat_session.json")
        self._history = []
        self._load()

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

    def _append_history(self, entry):
        entry = {"at": _now_iso(), **entry}
        with self._lock:
            self._history.append(entry)
            self._history = self._history[-MAX_HISTORY:]
            self._save_history()
        return entry

    # -- Session / Konfiguration ---------------------------------------------

    def info(self):
        with self._lock:
            return {
                "ok": True,
                "adapter": getattr(self.adapter, "name", self.adapter.__class__.__name__),
                "sessionId": self._session_id,
                "permissions": dict(self._permissions),
                "historyPath": "chat_history.json",
            }

    def reset_session(self):
        with self._lock:
            self._session_id = None
            self._save_state()
        return self.info()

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
        with self._lock:
            self._permissions = perms
            self._save_state()
            job_id = "chat-" + uuid.uuid4().hex[:12]
            job = {
                "id": job_id, "events": [], "done": False, "status": "running",
                "sessionId": self._session_id, "createdAt": _now_iso(),
            }
            self._jobs[job_id] = job
            # alte Jobs begrenzen (nur Speicher)
            if len(self._jobs) > 40:
                for old in list(self._jobs)[:-40]:
                    if self._jobs[old]["done"]:
                        self._jobs.pop(old, None)
        thread = threading.Thread(
            target=self._run_job,
            args=(job_id, message, dataset, perms, context, screenshot_path, adapter or self.adapter, focus),
            daemon=True,
        )
        thread.start()
        return {"ok": True, "jobId": job_id, "sessionId": self._session_id, "permissions": perms,
                "status": "running"}

    def _emit(self, job_id, event):
        with self._cond:
            job = self._jobs.get(job_id)
            if job is None:
                return
            job["events"].append(event)
            self._cond.notify_all()

    def _run_job(self, job_id, message, dataset, permissions, context, screenshot_path, adapter, focus=False):
        status = "ok"
        final_text = []
        self._append_history({"role": "user", "text": message, "datasetId": dataset,
                              "focus": bool(focus)})
        try:
            self._emit(job_id, {"type": "status", "sessionId": self._session_id,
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
            ctx = ctx if isinstance(ctx, dict) else {}
            if dataset and not ctx.get("datasetId"):
                ctx["datasetId"] = dataset
            prompt = build_prompt(message, ctx, permissions, screenshot_path or ctx.get("screenshotPath"))
            request = {
                "sessionId": self._session_id,
                "prompt": prompt,
                "message": message,
                "context": ctx,
                "permissions": permissions,
                "focus": bool(focus),
            }
            self._emit(job_id, {"type": "status", "sessionId": self._session_id,
                                "text": "Agent arbeitet … (erste Antwort kann einige Sekunden dauern)"})
            emitted_session = self._session_id
            try:
                for raw in adapter.stream(request):
                    if not isinstance(raw, dict) or not isinstance(raw.get("type"), str):
                        continue
                    ev = dict(raw)
                    sid = ev.get("sessionId")
                    if isinstance(sid, str) and SESSION_RE.match(sid) and sid != self._session_id:
                        with self._lock:
                            self._session_id = sid
                            self._save_state()
                    if ev["type"] == "session":
                        sid = ev.get("sessionId")
                        if isinstance(sid, str) and SESSION_RE.match(sid) and sid != emitted_session:
                            emitted_session = sid
                            self._emit(job_id, {"type": "session", "sessionId": sid})
                        continue
                    ev["sessionId"] = self._session_id
                    if ev["type"] == "text":
                        final_text.append(ev.get("text") or "")
                        self._emit(job_id, ev)
                    elif ev["type"] == "tool":
                        self._append_history({"role": "tool", "name": ev.get("name"),
                                              "status": ev.get("status")})
                        self._emit(job_id, ev)
                    elif ev["type"] == "permission":
                        status = "permission_required"
                        self._append_history({
                            "role": "permission",
                            "message": ev.get("message") or (ev.get("permission") or {}).get("message"),
                            "decision": (ev.get("permission") or {}).get("decision", "required"),
                        })
                        self._emit(job_id, ev)
                    elif ev["type"] == "error":
                        status = "error"
                        self._append_history({"role": "error", "message": ev.get("message"),
                                              "code": ev.get("code")})
                        self._emit(job_id, ev)
                    elif ev["type"] == "done":
                        status = ev.get("status") or status
                    else:
                        self._emit(job_id, ev)
            except ChatPermissionDenied as exc:
                status = "permission_required"
                ev = {
                    "type": "permission",
                    "sessionId": self._session_id,
                    "permission": {"action": exc.action, "message": exc.message, "decision": "denied"},
                    "message": exc.message,
                }
                self._append_history({"role": "permission", "message": exc.message, "decision": "denied"})
                self._emit(job_id, ev)
            text = "".join(final_text)
            if text:
                self._append_history({"role": "assistant", "text": text, "status": status})
        except Exception as exc:  # Adapter-/unerwarteter Fehler -> sichtbares Event
            status = "error"
            message_text = str(exc) or exc.__class__.__name__
            self._append_history({"role": "error", "message": message_text[:800], "code": "CHAT_ERROR"})
            self._emit(job_id, {"type": "error", "code": "CHAT_ERROR", "message": message_text[:800]})
        finally:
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
