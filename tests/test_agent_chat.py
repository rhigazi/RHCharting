"""Tests für den eingebetteten Agent-Dialog (A4)."""

from __future__ import annotations

import functools
import http.client
import json
import pathlib
import socketserver
import stat
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request

import pytest

ROOT = pathlib.Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import agent_bridge  # noqa: E402
import agent_chat  # noqa: E402
import serve  # noqa: E402

TOKEN = "chat-test-token"


def wait_job(service, job_id, timeout=3.0):
    events, after = [], 0
    deadline = time.time() + timeout
    while time.time() < deadline:
        new, done = service.wait_events(job_id, after=after, timeout=0.5)
        if new is None:
            break
        events.extend(new)
        after += len(new)
        if done:
            return events
    raise AssertionError(f"Job {job_id} nicht abgeschlossen: {events}")


class ScriptedAdapter:
    name = "scripted"

    def __init__(self, script):
        self.script = script
        self.requests = []

    def stream(self, request):
        self.requests.append(json.loads(json.dumps(request)))
        index = len(self.requests) - 1
        yield from self.script(request, index)


def test_parse_opencode_event_normalizes_types():
    assert agent_chat.parse_opencode_event({"type": "text", "part": {"type": "text", "text": "Hi"}}) == [
        {"type": "text", "text": "Hi"}
    ]
    tool = agent_chat.parse_opencode_event({
        "type": "tool_use", "part": {"type": "tool", "tool": "bash", "state": {"status": "completed"}, "input": {"cmd": "ls"}}
    })
    assert tool[0]["type"] == "tool" and tool[0]["name"] == "bash" and tool[0]["status"] == "completed"
    perm = agent_chat.parse_opencode_event({"type": "permission", "part": {"action": "write", "message": "Datei schreiben?"}})
    assert perm[0]["type"] == "permission" and perm[0]["permission"]["action"] == "write"
    denied = agent_chat.parse_opencode_event({"type": "error", "error": {"message": "Permission denied for tool"}})
    assert denied[0]["type"] == "permission" and denied[0]["permission"]["decision"] == "denied"
    err = agent_chat.parse_opencode_event({"type": "error", "error": {"message": "boom"}})
    assert err[0] == {"type": "error", "code": "AGENT_ERROR", "message": "boom"}
    assert agent_chat.parse_opencode_event({"type": "step_start", "part": {}}) == []
    assert agent_chat.parse_opencode_event("nope") == []


def test_adapter_streams_events_in_order_with_persistent_session(tmp_path):
    def script(request, index):
        if not request.get("sessionId"):
            yield {"type": "session", "sessionId": "ses_chat000001"}
        yield {"type": "text", "text": f"Antwort {index + 1}"}
        yield {"type": "tool", "name": "getState", "status": "running"}
        yield {"type": "tool", "name": "getState", "status": "done"}
        if index == 0:
            yield {"type": "text", "text": "!"}

    adapter = ScriptedAdapter(script)
    context = {
        "datasetId": "alpaca-stock_aapl_5m",
        "markdown": "# Chart-Kontext: AAPL\n- Sichtbarer Bereich: 1 – 2",
        "notes": ["Hinweis X"],
    }
    service = agent_chat.ChatService(
        tmp_path, adapter=adapter, context_provider=lambda ds: {**context, "datasetId": ds or context["datasetId"]},
    )
    started = service.start_message(
        "Wie ist der Chart?", dataset="alpaca-stock_aapl_5m",
        permissions={"read": True, "write": False, "execute": False},
        screenshot_path="/tmp/opencode/chart.png",
    )
    assert started["ok"] is True and started["jobId"].startswith("chat-")
    events = wait_job(service, started["jobId"])
    assert [e["type"] for e in events if e["type"] != "status"] == ["session", "text", "tool", "tool", "text", "done"]
    statuses = [e for e in events if e["type"] == "status"]
    assert statuses[0]["text"] == "Kontext wird gesammelt …"
    assert "Agent arbeitet" in statuses[1]["text"]
    session_event = next(e for e in events if e["type"] == "session")
    assert session_event["sessionId"] == "ses_chat000001"
    assert events[-2]["text"] == "!"
    assert events[-1]["status"] == "ok" and events[-1]["sessionId"] == "ses_chat000001"
    assert service.info()["sessionId"] == "ses_chat000001"
    req = adapter.requests[0]
    assert "Wie ist der Chart?" in req["prompt"]
    assert "# Chart-Kontext: AAPL" in req["prompt"]
    assert "/tmp/opencode/chart.png" in req["prompt"]
    assert "schreiben: nein" in req["prompt"] and "ausführen: nein" in req["prompt"]
    assert req["permissions"] == {"read": True, "write": False, "execute": False}

    # Zweite Nachricht nutzt dieselbe persistente Session
    started2 = service.start_message("Und jetzt?", dataset="alpaca-stock_aapl_5m")
    events2 = wait_job(service, started2["jobId"])
    assert adapter.requests[1]["sessionId"] == "ses_chat000001"
    assert events2[-1]["sessionId"] == "ses_chat000001"
    assert service.info()["sessionId"] == "ses_chat000001"

    history = service.history(50)
    assert [h["role"] for h in history].count("user") == 2
    assert any(h["role"] == "assistant" and "Antwort 1!" in h["text"] for h in history)
    assert any(h["role"] == "tool" and h["name"] == "getState" for h in history)
    # Persistenz: neuer Service liest Session + Verlauf wieder ein
    again = agent_chat.ChatService(tmp_path, adapter=ScriptedAdapter(script))
    assert again.info()["sessionId"] == "ses_chat000001"
    assert len(again.history(50)) == len(history)
    assert again.info()["permissions"]["write"] is False


def test_rejected_permission_is_visible_and_session_stays_alive(tmp_path):
    def script(request, index):
        yield {"type": "session", "sessionId": "ses_chatperm01"}
        if index == 0:
            raise agent_chat.ChatPermissionDenied("write", "Schreibrechte fehlen – bitte freigeben")
        yield {"type": "text", "text": "Weiter geht's"}

    adapter = ScriptedAdapter(script)
    service = agent_chat.ChatService(tmp_path, adapter=adapter)
    first = service.start_message("Ändere die Datei", permissions={"read": True, "write": False, "execute": False})
    events = wait_job(service, first["jobId"])
    assert any(e["type"] == "permission" and e["permission"]["decision"] == "denied" for e in events)
    assert events[-1]["type"] == "done" and events[-1]["status"] == "permission_required"
    assert service.info()["sessionId"] == "ses_chatperm01"
    assert service.history(10)[-1]["role"] == "permission"
    # Session bleibt nutzbar; nächste Nachricht läuft mit derselben Session
    second = service.start_message("Nur erklären bitte", permissions={"read": True, "write": False, "execute": False})
    events2 = wait_job(service, second["jobId"])
    assert adapter.requests[1]["sessionId"] == "ses_chatperm01"
    assert any(e["type"] == "text" and e["text"] == "Weiter geht's" for e in events2)
    assert events2[-1]["status"] == "ok"


def test_secrets_never_reach_prompt_events_or_history(tmp_path, monkeypatch):
    monkeypatch.setenv("OPENCODE_API_KEY", "oc_sk_SUPERSECRET_test_value")
    monkeypatch.setenv("RH_AGENT_TOKEN", "agent-token-SUPERSECRET")

    def script(request, index):
        yield {"type": "session", "sessionId": "ses_chatsec001"}
        yield {"type": "text", "text": "sicher"}

    adapter = ScriptedAdapter(script)
    context = {"datasetId": "ds", "markdown": "# Kontext\nnur Chart-Daten", "notes": []}
    service = agent_chat.ChatService(tmp_path, adapter=adapter, context_provider=lambda ds: context)
    job = service.start_message("Frage", dataset="ds")
    events = wait_job(service, job["jobId"])
    blob = json.dumps([adapter.requests, events, service.history(50), service.info()], ensure_ascii=False)
    assert "SUPERSECRET" not in blob
    # Validierung: leere/zu lange Nachricht und ungültige Permissions
    with pytest.raises(agent_chat.ChatError):
        service.start_message("   ")
    with pytest.raises(agent_chat.ChatError):
        service.start_message("x" * (agent_chat.MAX_MESSAGE_CHARS + 1))
    with pytest.raises(agent_chat.ChatError):
        agent_chat.normalize_permissions({"write": "ja"})
    with pytest.raises(agent_chat.ChatError):
        agent_chat.normalize_permissions({"read": True, "other": 1} if False else "nein")


def test_opencode_cli_adapter_invokes_cli_and_maps_flags(tmp_path):
    args_file = tmp_path / "args.json"
    script = tmp_path / "fake_opencode.py"
    script.write_text(
        "#!/usr/bin/env python3\n"
        "import json, sys\n"
        "open(sys.argv[0] + '.args.json', 'w').write(json.dumps(sys.argv[1:]))\n"
        "print(json.dumps({'type':'step_start','sessionID':'ses_cli000001','part':{}}))\n"
        "print(json.dumps({'type':'text','sessionID':'ses_cli000001','part':{'type':'text','text':'Hallo'}}))\n"
        "print(json.dumps({'type':'step_finish','sessionID':'ses_cli000001','part':{}}))\n",
        encoding="utf-8",
    )
    script.chmod(script.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
    adapter = agent_chat.OpenCodeCliAdapter(str(tmp_path), executable=str(script), timeout=10)
    events = list(adapter.stream({
        "sessionId": "ses_cli000001", "prompt": "Test",
        "permissions": {"read": True, "write": False, "execute": False},
    }))
    assert [e["type"] for e in events] == ["session", "text"]
    assert events[0]["sessionId"] == "ses_cli000001" and events[1]["text"] == "Hallo"
    args = json.loads((tmp_path / "fake_opencode.py.args.json").read_text())
    assert args[:3] == ["run", "--format", "json"]
    assert "--session" in args and "ses_cli000001" in args
    assert "--auto" not in args

    list(adapter.stream({
        "sessionId": None, "prompt": "Test",
        "permissions": {"read": True, "write": True, "execute": False},
    }))
    args2 = json.loads((tmp_path / "fake_opencode.py.args.json").read_text())
    assert "--auto" in args2 and "--session" not in args2


def test_chat_timeout_configurable_via_env(tmp_path, monkeypatch):
    monkeypatch.delenv(agent_chat.CHAT_TIMEOUT_ENV, raising=False)
    assert agent_chat.OpenCodeCliAdapter(tmp_path).timeout == agent_chat.DEFAULT_CHAT_TIMEOUT
    monkeypatch.setenv(agent_chat.CHAT_TIMEOUT_ENV, "900")
    adapter = agent_chat.OpenCodeCliAdapter(tmp_path)
    assert adapter.timeout == 900.0
    service = agent_chat.ChatService(tmp_path / "chat", adapter=adapter)
    assert service.info()["timeoutSeconds"] == 900.0
    assert agent_chat.OpenCodeCliAdapter(tmp_path, timeout=12).timeout == 12.0
    for bad in ("0", "-5", "keine-zahl"):
        monkeypatch.setenv(agent_chat.CHAT_TIMEOUT_ENV, bad)
        assert agent_chat.OpenCodeCliAdapter(tmp_path).timeout == agent_chat.DEFAULT_CHAT_TIMEOUT


def _process_alive(pid):
    try:
        stat_text = pathlib.Path(f"/proc/{pid}/stat").read_text(encoding="utf-8")
    except OSError:
        return False
    try:
        state = stat_text.rsplit(")", 1)[1].split()[0]
    except (IndexError, ValueError):
        return True
    return state != "Z"


def test_opencode_cli_timeout_kills_process_group_and_late_events(tmp_path):
    pid_file = tmp_path / "child.pid"
    late_file = tmp_path / "late.txt"
    child_script = tmp_path / "child.py"
    child_script.write_text(
        "import pathlib, time\n"
        "time.sleep(1.2)\n"
        f"pathlib.Path({str(late_file)!r}).write_text('late')\n",
        encoding="utf-8",
    )
    script = tmp_path / "fake_opencode_timeout.py"
    script.write_text(
        "#!/usr/bin/env python3\n"
        "import json, subprocess, sys, time\n"
        f"child = subprocess.Popen([sys.executable, {str(child_script)!r}])\n"
        f"open({str(pid_file)!r}, 'w').write(str(child.pid))\n"
        "print(json.dumps({'type':'session','sessionID':'ses_timeout01'}), flush=True)\n"
        "print(json.dumps({'type':'text','sessionID':'ses_timeout01',"
        "'part':{'type':'text','text':'Teilantwort'}}), flush=True)\n"
        "time.sleep(60)\n",
        encoding="utf-8",
    )
    script.chmod(script.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
    adapter = agent_chat.OpenCodeCliAdapter(str(tmp_path), executable=str(script), timeout=0.8)
    events = list(adapter.stream({
        "sessionId": "ses_timeout01", "prompt": "Langlauf",
        "permissions": {"read": True, "write": False, "execute": True},
    }))
    assert [e["type"] for e in events] == ["session", "text", "error"]
    assert events[1]["text"] == "Teilantwort"
    assert events[2]["code"] == "TIMEOUT"
    child_pid = int(pid_file.read_text(encoding="utf-8").strip())
    deadline = time.time() + 2.0
    while time.time() < deadline and _process_alive(child_pid):
        time.sleep(0.05)
    assert not _process_alive(child_pid)
    time.sleep(0.8)
    assert not late_file.exists()


def test_chat_job_timeout_marks_partial_answer_and_ignores_late_events(tmp_path):
    class TimeoutAdapter:
        name = "timeout-test"
        timeout = 0.5

        def __init__(self):
            self.requests = []

        def stream(self, request):
            self.requests.append(request)
            if len(self.requests) == 1:
                yield {"type": "session", "sessionId": "ses_timeout02"}
                yield {"type": "text", "text": "Teilantwort"}
                yield {"type": "error", "code": "TIMEOUT",
                       "message": "Zeitüberschreitung der Agent-Antwort"}
                yield {"type": "text", "text": "SPÄT"}
                yield {"type": "tool", "name": "getState", "status": "done"}
            else:
                yield {"type": "text", "text": "Folgeantwort"}

    adapter = TimeoutAdapter()
    service = agent_chat.ChatService(
        tmp_path / "chat", adapter=adapter,
        context_provider=lambda ds: {"datasetId": "ds", "markdown": "# Kontext", "notes": []},
    )
    started = service.start_message("Langlauf", dataset="ds",
                                    permissions={"read": True, "write": False, "execute": True})
    events = wait_job(service, started["jobId"])
    visible = [e for e in events if e["type"] != "status"]
    assert [e["type"] for e in visible] == ["session", "text", "error", "done"]
    assert visible[-1]["status"] == "timeout"
    assert not any(e.get("text") == "SPÄT" for e in events)
    history = service.history(20)
    assert not any(h.get("role") == "tool" for h in history)
    assistant = [h for h in history if h["role"] == "assistant"][-1]
    assert assistant["text"] == "Teilantwort" and assistant["status"] == "timeout"
    assert any(h["role"] == "error" and h["code"] == "TIMEOUT" for h in history)

    second = service.start_message("Weiter", dataset="ds")
    events2 = wait_job(service, second["jobId"])
    assert any(e["type"] == "text" and e["text"] == "Folgeantwort" for e in events2)
    assert events2[-1]["status"] == "ok"
    assert adapter.requests[1]["sessionId"] == "ses_timeout02"


class RunningServer:
    def __init__(self, bridge):
        self.bridge = bridge

    def __enter__(self):
        self._old_agent = serve.AGENT
        serve.AGENT = self.bridge
        socketserver.ThreadingTCPServer.allow_reuse_address = True
        self.server = socketserver.ThreadingTCPServer(
            ("127.0.0.1", 0), functools.partial(serve.Handler, directory=str(serve.ROOT))
        )
        self.server.daemon_threads = True
        self.port = self.server.server_address[1]
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        return self

    def __exit__(self, *exc):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=3)
        serve.AGENT = self._old_agent


def http_json(port, method, path, payload=None, headers=None):
    hdrs = dict(headers or {})
    data = None
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        hdrs["Content-Type"] = "application/json"
    req = urllib.request.Request(f"http://127.0.0.1:{port}{path}", data=data, headers=hdrs, method=method)
    try:
        with urllib.request.urlopen(req, timeout=8) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        return exc.code, json.loads(exc.read().decode("utf-8"))


@pytest.fixture(autouse=True)
def _token_env(monkeypatch):
    monkeypatch.setenv("RH_AGENT_TOKEN", TOKEN)
    monkeypatch.delenv("RH_AGENT_READONLY", raising=False)


def test_chat_http_endpoints_stream_history_and_readonly(tmp_path, monkeypatch):
    def script(request, index):
        yield {"type": "session", "sessionId": "ses_http000001"}
        yield {"type": "text", "text": "Streaming-Antwort"}
        yield {"type": "tool", "name": "getState", "status": "done"}

    adapter = ScriptedAdapter(script)
    service = agent_chat.ChatService(
        tmp_path, adapter=adapter,
        context_provider=lambda ds: {"datasetId": "alpaca-stock_aapl_5m", "markdown": "# Kontext", "notes": []},
    )
    monkeypatch.setattr(serve, "CHAT", service)
    bridge = agent_bridge.AgentBridge(ROOT, screenshot_dir=str(tmp_path))
    with RunningServer(bridge) as srv:
        status, body = http_json(srv.port, "GET", "/api/chat/config")
        assert status == 401 and body["error"]["code"] == "UNAUTHORIZED"
        headers = {"X-Agent-Token": TOKEN}
        status, body = http_json(srv.port, "GET", "/api/chat/config", headers=headers)
        assert status == 200 and body["ok"] is True
        assert body["adapter"] == "scripted"
        assert body["permissions"] == {"read": True, "write": False, "execute": False}

        status, body = http_json(srv.port, "POST", "/api/chat/message", {"message": ""}, headers)
        assert status == 400 and body["error"]["code"] == "VALIDATION"
        status, body = http_json(
            srv.port, "POST", "/api/chat/message",
            {"message": "Hallo Agent", "permissions": {"read": True, "write": False, "execute": False}},
            headers,
        )
        assert status == 200 and body["ok"] is True
        job_id = body["jobId"]

        conn = http.client.HTTPConnection("127.0.0.1", srv.port, timeout=5)
        conn.request("GET", f"/api/chat/events?job={job_id}", headers=headers)
        resp = conn.getresponse()
        assert resp.status == 200
        events = []
        while True:
            line = resp.fp.readline().decode("utf-8").rstrip("\r\n")
            if line.startswith("data:"):
                events.append(json.loads(line.split(":", 1)[1].strip()))
            elif line == "" and resp.fp.closed:
                break
            elif line == "" and events and events[-1].get("type") == "done":
                break
        conn.close()
        assert [e["type"] for e in events if e["type"] != "status"] == ["session", "text", "tool", "done"]
        assert any(e["type"] == "status" and "Kontext wird gesammelt" in e["text"] for e in events)
        assert next(e for e in events if e["type"] == "text")["text"] == "Streaming-Antwort"

        status, body = http_json(srv.port, "GET", "/api/chat/history?limit=10", headers=headers)
        assert status == 200 and body["ok"] is True
        roles = [e["role"] for e in body["entries"]]
        assert "user" in roles and "assistant" in roles
        assert any(e.get("text") == "Streaming-Antwort" for e in body["entries"])

        status, body = http_json(srv.port, "POST", "/api/chat/session", {"reset": True}, headers)
        assert status == 200 and body["ok"] is True and body["sessionId"] is None
        status, body = http_json(srv.port, "GET", "/api/chat/events?job=missing", headers=headers)
        assert status == 404 and body["error"]["code"] == "JOB_NOT_FOUND"

    # Read-only-Modus erzwingt schreiben/ausführen = aus
    read_only_bridge = agent_bridge.AgentBridge(ROOT, read_only=True, screenshot_dir=str(tmp_path))
    service2 = agent_chat.ChatService(tmp_path / "ro", adapter=ScriptedAdapter(script))
    monkeypatch.setattr(serve, "CHAT", service2)
    with RunningServer(read_only_bridge) as srv:
        status, body = http_json(
            srv.port, "POST", "/api/chat/message",
            {"message": "Test", "permissions": {"read": True, "write": True, "execute": True}},
            {"X-Agent-Token": TOKEN},
        )
        assert status == 200 and body["permissions"] == {"read": True, "write": False, "execute": False}
        wait_job(service2, body["jobId"])


def test_chat_frontend_dom_harness_streams_and_keeps_session():
    code = r"""
import { createChatPanel } from './site/agent-chat.mjs';
const elements = {
  log: { innerHTML: '', scrollTop: 0, scrollHeight: 100 },
  status: { textContent: '', classList: { add(){}, remove(){} } },
  session: { textContent: '' },
  input: { value: 'Wie ist der Chart?' },
  send: { disabled: false },
  permRead: { checked: true }, permWrite: { checked: false }, permExecute: { checked: false },
};
const fetches = [];
const fetchImpl = async (url, opts) => {
  fetches.push({ url, opts });
  if (url.endsWith('/config')) return { ok: true, status: 200, json: async () => ({
    ok: true, adapter: 'scripted', sessionId: 'ses_dom0000001',
    permissions: { read: true, write: false, execute: false },
  }) };
  if (url.includes('/history')) return { ok: true, status: 200, json: async () => ({ ok: true, entries: [
    { role: 'user', text: 'Früher' }, { role: 'assistant', text: 'Alte Antwort' },
  ] }) };
  if (url.endsWith('/message')) return { ok: true, status: 200, json: async () => ({
    ok: true, jobId: 'chat-job1', sessionId: 'ses_dom0000001',
    permissions: { read: true, write: false, execute: false },
  }) };
  if (url.endsWith('/session')) return { ok: true, status: 200, json: async () => ({ ok: true, sessionId: null }) };
  return { ok: false, status: 404, json: async () => ({}) };
};
let lastSource = null;
class FakeEventSource {
  constructor(url) { this.url = url; this.listeners = {}; lastSource = this; }
  addEventListener(type, fn) { this.listeners[type] = fn; }
  close() { this.closed = true; }
  emit(obj) { this.listeners.chat({ data: JSON.stringify(obj) }); }
}
const panel = createChatPanel({ fetchImpl, EventSourceCtor: FakeEventSource, elements, datasetId: 'alpaca-stock_aapl_5m' });
await panel.loadConfig();
await panel.loadHistory();
const historyHtml = elements.log.innerHTML;
const sent = await panel.send();
const busyWhileWaiting = panel.busy;
const progressImmediately = elements.log.innerHTML;
const statusImmediately = elements.status.textContent;
const messageCall = fetches.find((f) => f.url.endsWith('/message'));
const body = JSON.parse(messageCall.opts.body);
lastSource.emit({ type: 'session', sessionId: 'ses_dom0000001' });
lastSource.emit({ type: 'status', text: 'Agent arbeitet …' });
const statusAfterEvent = elements.status.textContent;
lastSource.emit({ type: 'text', text: 'Hallo <b>Welt</b>' });
lastSource.emit({ type: 'tool', name: 'getState', status: 'running' });
lastSource.emit({ type: 'tool', name: 'getState', status: 'done' });
lastSource.emit({ type: 'text', text: '!' });
const midHtml = elements.log.innerHTML;
lastSource.emit({ type: 'done', status: 'ok', sessionId: 'ses_dom0000001' });
const doneStatus = elements.status.textContent;
const afterDoneHtml = elements.log.innerHTML;
const closed = lastSource.closed;
const busyAfter = panel.busy;
// Permission-Ereignis: sichtbar, Session bleibt nutzbar
elements.input.value = 'Datei ändern';
await panel.send();
lastSource.emit({ type: 'session', sessionId: 'ses_dom0000001' });
lastSource.emit({ type: 'permission', message: 'Schreibrechte fehlen', permission: { decision: 'denied' } });
lastSource.emit({ type: 'done', status: 'permission_required', sessionId: 'ses_dom0000001' });
const permHtml = elements.log.innerHTML;
const permStatus = elements.status.textContent;
const busyAfterPerm = panel.busy;
// Zweite Nachricht nutzt weiterhin dieselbe Session und ist nicht blockiert
elements.input.value = 'Nur erklären';
const second = await panel.send();
const secondBody = JSON.parse(fetches.filter((f) => f.url.endsWith('/message')).at(-1).opts.body);
panel.dispose();
console.log(JSON.stringify({ historyHtml, sent, busyWhileWaiting, progressImmediately, statusImmediately,
  body, messageUrl: messageCall.url, statusAfterEvent, midHtml, doneStatus, afterDoneHtml, closed,
  busyAfter, permHtml, permStatus, busyAfterPerm, secondBody }));
"""
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", code],
        cwd=ROOT, capture_output=True, text=True, timeout=20,
    )
    assert proc.returncode == 0, proc.stderr + proc.stdout
    out = json.loads(proc.stdout.strip().splitlines()[-1])
    assert "Früher" in out["historyHtml"] and "Alte Antwort" in out["historyHtml"]
    assert out["sent"]["ok"] is True and out["busyWhileWaiting"] is True
    assert out["messageUrl"] == "/api/chat/message"
    assert out["body"]["message"] == "Wie ist der Chart?"
    assert out["body"]["dataset"] == "alpaca-stock_aapl_5m"
    assert out["body"]["permissions"] == {"read": True, "write": False, "execute": False}
    assert out["statusAfterEvent"].startswith("Agent arbeitet")
    assert "chat-spinner" in out["progressImmediately"]
    assert "Anfrage wird an den Agenten gesendet" in out["progressImmediately"]
    assert "gesendet" in out["statusImmediately"]
    assert "Hallo &lt;b&gt;Welt&lt;/b&gt;" in out["midHtml"]
    assert '<span class="chat-text">!</span>' in out["midHtml"]
    assert "<b>Welt</b>" not in out["midHtml"]
    assert 'data-role="progress"' in out["midHtml"]
    assert "Agent arbeitet" in out["midHtml"]
    assert 'data-role="tool"' in out["midHtml"] and "getState" in out["midHtml"]
    assert out["doneStatus"] == "Bereit" and out["closed"] is True and out["busyAfter"] is False
    assert 'data-role="progress"' not in out["afterDoneHtml"]
    assert "Schreibrechte fehlen" in out["permHtml"]
    assert "Berechtigung erforderlich" in out["permStatus"]
    assert out["busyAfterPerm"] is False
    assert out["secondBody"]["message"] == "Nur erklären" and out["secondBody"]["dataset"] == "alpaca-stock_aapl_5m"
    html = (ROOT / "site" / "index.html").read_text(encoding="utf-8")
    assert 'id="chat-dialog"' in html and 'id="chat-log"' in html and "createChatPanel" in html
    assert 'id="chat-perm-read"' in html and 'id="chat-perm-write"' in html and 'id="chat-perm-execute"' in html


def _make_attachment_png(tmp_path, name="shot.png"):
    from PIL import Image
    path = tmp_path / name
    Image.new("RGB", (120, 80), (10, 40, 90)).save(path, format="PNG")
    return path


def test_a14_opencode_adapter_attaches_image_files_and_reports_problems(tmp_path):
    script = tmp_path / "fake_opencode.py"
    script.write_text(
        "#!/usr/bin/env python3\n"
        "import json, sys\n"
        "open(sys.argv[0] + '.args.json', 'w').write(json.dumps(sys.argv[1:]))\n"
        "print(json.dumps({'type':'step_start','sessionID':'ses_a140000001','part':{}}))\n"
        "print(json.dumps({'type':'text','sessionID':'ses_a140000001','part':{'type':'text','text':'Bild gesehen'}}))\n",
        encoding="utf-8",
    )
    script.chmod(script.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
    png = _make_attachment_png(tmp_path)
    adapter = agent_chat.OpenCodeCliAdapter(tmp_path, executable=str(script), timeout=10)
    events = list(adapter.stream({
        "sessionId": "ses_a140000001", "prompt": "Was siehst du?",
        "permissions": {"read": True, "write": False, "execute": False},
        "attachments": [{"path": str(png), "kind": "focus"}],
    }))
    assert [e["type"] for e in events] == ["session", "text"]
    args = json.loads((tmp_path / "fake_opencode.py.args.json").read_text())
    assert "--file" in args
    file_index = args.index("--file")
    assert args[file_index + 1] == str(png.resolve())

    # Fehlender Bildpfad wird klar gemeldet (und nicht still verschluckt)
    missing_events = list(adapter.stream({
        "sessionId": "ses_a140000001", "prompt": "Bild?", "permissions": {},
        "attachments": [str(tmp_path / "missing.png")],
    }))
    err = next(e for e in missing_events if e["type"] == "error")
    assert err["code"] == "ATTACHMENT_MISSING" and "missing.png" in err["message"]
    args2 = json.loads((tmp_path / "fake_opencode.py.args.json").read_text())
    assert "--file" not in args2

    # Text-only-Modell wird geprüft und Anhang abgelehnt
    text_only = agent_chat.OpenCodeCliAdapter(
        tmp_path, executable=str(script), timeout=10, model="deepseek-chat",
    )
    unsupported = list(text_only.stream({
        "sessionId": "ses_a140000001", "prompt": "Bild?", "permissions": {},
        "attachments": [{"path": str(png)}],
    }))
    assert any(e["type"] == "error" and e["code"] == "IMAGE_UNSUPPORTED" for e in unsupported)
    args3 = json.loads((tmp_path / "fake_opencode.py.args.json").read_text())
    assert "--file" not in args3


def test_a14_mock_adapter_receives_attachment_reference_and_event(tmp_path):
    png = _make_attachment_png(tmp_path)
    context = {
        "datasetId": "alpaca-stock_test_5m",
        "markdown": "# Kontext",
        "screenshotPath": str(png),
        "screenshotInfo": {"kind": "focus", "path": str(png), "width": 120, "height": 80,
                           "bytes": png.stat().st_size, "capturedAt": "2026-12-27T00:00:00.000Z"},
        "focus": {"requested": True, "active": True, "numbers": [1]},
        "notes": [],
    }
    adapter = agent_chat.MockChatAdapter()
    service = agent_chat.ChatService(
        tmp_path / "chat", adapter=adapter, context_provider=lambda ds: context,
    )
    started = service.start_message("Was siehst du in #1?", dataset=context["datasetId"], focus=True)
    events = wait_job(service, started["jobId"])
    req = adapter.requests[0]
    assert req["attachments"] and req["attachments"][0]["path"] == str(png.resolve())
    assert req["attachments"][0]["kind"] == "focus"
    assert req["attachments"][0]["width"] == 120 and req["attachments"][0]["height"] == 80
    assert "Bildanhang: Fokus-Ausschnitt (120x80 px" in req["prompt"]
    attach_events = [e for e in events if e["type"] == "attachment"]
    assert attach_events and attach_events[0]["attachment"]["sent"] is True
    assert attach_events[0]["attachment"]["previewUrl"].startswith("/api/chat/attachment?job=")
    found = service.attachment_for_job(started["jobId"])
    assert found and found["path"] == str(png.resolve()) and found["kind"] == "focus"

    # Adapter ohne Bildunterstützung: kein Anhang + klarer Prompt-Hinweis
    no_img = agent_chat.MockChatAdapter()
    no_img.supports_images = False
    service2 = agent_chat.ChatService(
        tmp_path / "chat2", adapter=no_img, context_provider=lambda ds: context,
    )
    started2 = service2.start_message("Was siehst du?", dataset=context["datasetId"], focus=True)
    events2 = wait_job(service2, started2["jobId"])
    assert no_img.requests[0]["attachments"] == []
    assert "ohne Bildunterstützung" in no_img.requests[0]["prompt"]
    assert "Keine Bildanalyse behaupten" in no_img.requests[0]["prompt"]
    assert not any(e["type"] == "attachment" for e in events2)

    # Fehlender Screenshot: klarer Hinweis im Prompt statt Bildanalyse-Behauptung
    ctx_missing = {"datasetId": "ds", "markdown": "# Kontext", "notes": [],
                   "screenshotPath": str(tmp_path / "nope.png")}
    att = agent_chat.prepare_attachment(ctx_missing, None, agent_chat.MockChatAdapter())
    assert att["sent"] is False and att["status"] == "missing"
    prompt = agent_chat.build_prompt("Was siehst du?", {**ctx_missing, "attachment": att})
    assert "Kein Bildanhang verfügbar" in prompt
    assert "Keine Bildanalyse behaupten" in prompt


def test_a14_frontend_renders_attachment_status_and_preview():
    code = r"""
import { renderChatItems } from './site/agent-chat.mjs';
const html = renderChatItems([
  { role: 'attachment', attachment: {
    sent: true, kind: 'focus', width: 320, height: 180,
    capturedAt: '2026-12-27T01:02:03.000Z', previewUrl: '/api/chat/attachment?job=chat-a14',
  } },
  { role: 'attachment', attachment: {
    sent: false, kind: null, reason: 'Kein Screenshot verfügbar',
  } },
]);
console.log(JSON.stringify({ html }));
"""
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", code],
        cwd=ROOT, capture_output=True, text=True, timeout=20,
    )
    assert proc.returncode == 0, proc.stderr + proc.stdout
    html = json.loads(proc.stdout.strip().splitlines()[-1])["html"]
    assert 'data-role="attachment"' in html
    assert 'data-sent="true"' in html and 'data-kind="focus"' in html
    assert "Bild gesendet: Fokus-Ausschnitt · 320×180 px" in html
    assert "2026-12-27T01:02:03.000Z" in html
    assert 'src="/api/chat/attachment?job=chat-a14"' in html
    assert 'data-sent="false"' in html and "Kein Bild gesendet" in html
    chat_html = (ROOT / "site" / "chat.html").read_text(encoding="utf-8")
    index_html = (ROOT / "site" / "index.html").read_text(encoding="utf-8")
    assert ".chat-attachment-thumb" in chat_html and ".chat-attachment-thumb" in index_html
