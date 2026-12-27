"""Tests für den Agent-Dialog als eigenes Chat-Fenster (A9)."""

from __future__ import annotations

import functools
import http.client
import json
import pathlib
import socketserver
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

TOKEN = "popout-test-token"


class ScriptedAdapter:
    name = "scripted"

    def __init__(self):
        self.requests = []

    def stream(self, request):
        self.requests.append(json.loads(json.dumps(request)))
        yield {"type": "session", "sessionId": "ses_popout0001"}
        yield {"type": "tool", "name": "getState", "status": "running"}
        yield {"type": "tool", "name": "getState", "status": "done"}
        yield {"type": "text", "text": "Pop-out Antwort"}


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
def _env(monkeypatch):
    monkeypatch.setenv("RH_AGENT_TOKEN", TOKEN)
    monkeypatch.delenv("RH_AGENT_READONLY", raising=False)


def test_popout_frontend_node_dom_harness():
    chat_html = (ROOT / "site" / "chat.html").read_text(encoding="utf-8")
    index_html = (ROOT / "site" / "index.html").read_text(encoding="utf-8")
    assert "createChatPanel" in chat_html and "agent-chat.mjs" in chat_html
    for ident in ("chat-log", "chat-input", "chat-send", "chat-session", "chat-status",
                  "chat-reset", "chat-perm-read", "chat-perm-write", "chat-perm-execute", "chat-focus"):
        assert f'id="{ident}"' in chat_html
    assert 'id="chat-popout"' in index_html and "openChatPopout" in index_html
    assert "Eigenes Fenster" in index_html
    assert TOKEN not in chat_html

    code = r"""
import { chatPopoutUrl, openChatPopout, createChatPanel } from './site/agent-chat.mjs';
const urlWith = chatPopoutUrl({ datasetId: 'alpaca-stock_test_5m' });
const urlEmpty = chatPopoutUrl({ datasetId: '' });
let openedUrl = null, focused = false;
const winOk = { closed: false, focus() { focused = true; } };
const opened = openChatPopout({
  windowImpl: { open(url) { openedUrl = url; return winOk; } },
  datasetId: 'alpaca-stock_test_5m',
});
let blockedMsg = null;
const blocked = openChatPopout({
  windowImpl: { open() { return null; } },
  datasetId: 'ds',
  onBlocked: (msg) => { blockedMsg = msg; },
});
const closedWin = openChatPopout({
  windowImpl: { open() { return { closed: true }; } },
  datasetId: 'ds',
});
// Chat-Seite (Pop-out): Verlauf laden, senden, Streaming-Events verarbeiten
const elements = {
  log: { innerHTML: '', scrollTop: 0, scrollHeight: 200 },
  status: { textContent: '', classList: { add(){}, remove(){} } },
  session: { textContent: '' },
  input: { value: 'Frage aus dem Pop-out' },
  send: { disabled: false },
  permRead: { checked: true }, permWrite: { checked: false }, permExecute: { checked: false },
  focusMode: { checked: false },
};
const fetches = [];
const fetchImpl = async (url, opts) => {
  fetches.push({ url, opts });
  if (url.endsWith('/config')) return { ok: true, status: 200, json: async () => ({
    ok: true, adapter: 'scripted', sessionId: 'ses_popout0001',
    permissions: { read: true, write: false, execute: false },
  }) };
  if (url.includes('/history')) return { ok: true, status: 200, json: async () => ({ ok: true, entries: [
    { role: 'user', text: 'Gemeinsamer Verlauf' }, { role: 'assistant', text: 'Antwort im Chart' },
  ] }) };
  if (url.endsWith('/message')) return { ok: true, status: 200, json: async () => ({
    ok: true, jobId: 'chat-pop1', sessionId: 'ses_popout0001',
    permissions: { read: true, write: false, execute: false },
  }) };
  return { ok: false, status: 404, json: async () => ({}) };
};
let source = null;
class FakeEventSource {
  constructor(url) { this.url = url; this.listeners = {}; source = this; }
  addEventListener(type, fn) { this.listeners[type] = fn; }
  close() { this.closed = true; }
  emit(obj) { this.listeners.chat({ data: JSON.stringify(obj) }); }
}
const panel = createChatPanel({ fetchImpl, EventSourceCtor: FakeEventSource, elements, datasetId: 'alpaca-stock_test_5m' });
await panel.loadConfig();
await panel.loadHistory();
const historyHtml = elements.log.innerHTML;
await panel.send();
source.emit({ type: 'session', sessionId: 'ses_popout0001' });
source.emit({ type: 'status', text: 'Agent arbeitet …' });
source.emit({ type: 'tool', name: 'getState', status: 'running' });
source.emit({ type: 'text', text: 'Pop-out Antwort' });
source.emit({ type: 'done', status: 'ok', sessionId: 'ses_popout0001' });
const finalHtml = elements.log.innerHTML;
const finalStatus = elements.status.textContent;
const closed = source.closed;
const messageBody = JSON.parse(fetches.find((f) => f.url.endsWith('/message')).opts.body);
console.log(JSON.stringify({
  urlWith, urlEmpty, opened, openedUrl, focused, blocked, blockedMsg, closedWin,
  historyHtml, finalHtml, finalStatus, closed, messageBody,
  sessionText: elements.session.textContent,
}));
"""
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", code],
        cwd=ROOT, capture_output=True, text=True, timeout=20,
    )
    assert proc.returncode == 0, proc.stderr + proc.stdout
    out = json.loads(proc.stdout.strip().splitlines()[-1])
    assert out["urlWith"] == "/chat.html?dataset=alpaca-stock_test_5m"
    assert out["urlEmpty"] == "/chat.html"
    assert out["opened"]["ok"] is True and out["opened"]["url"] == out["urlWith"]
    assert out["openedUrl"] == out["urlWith"] and out["focused"] is True
    assert out["blocked"]["ok"] is False and out["blocked"]["blocked"] is True
    assert "blockiert" in out["blockedMsg"] and "Pop-ups" in out["blockedMsg"]
    assert out["closedWin"]["ok"] is False and out["closedWin"]["blocked"] is True
    assert "Gemeinsamer Verlauf" in out["historyHtml"] and "Antwort im Chart" in out["historyHtml"]
    assert "Pop-out Antwort" in out["finalHtml"] and 'data-role="tool"' in out["finalHtml"]
    assert out["finalStatus"] == "Bereit" and out["closed"] is True
    assert out["messageBody"]["message"] == "Frage aus dem Pop-out"
    assert out["messageBody"]["dataset"] == "alpaca-stock_test_5m"
    assert out["sessionText"].startswith("Session: ")


def test_chat_page_route_cookie_auth_and_shared_session_history(tmp_path, monkeypatch):
    adapter = ScriptedAdapter()
    service = agent_chat.ChatService(
        tmp_path, adapter=adapter,
        context_provider=lambda ds: {"datasetId": "alpaca-stock_aapl_5m", "markdown": "# Kontext", "notes": []},
    )
    monkeypatch.setattr(serve, "CHAT", service)
    bridge = agent_bridge.AgentBridge(ROOT, screenshot_dir=str(tmp_path), log_path=str(tmp_path / "log.jsonl"))
    with RunningServer(bridge) as srv:
        # /chat leitet auf die eigenständige Seite um
        conn = http.client.HTTPConnection("127.0.0.1", srv.port, timeout=5)
        conn.request("GET", "/chat?dataset=alpaca-stock_aapl_5m")
        resp = conn.getresponse()
        assert resp.status == 302
        assert resp.getheader("Location") == "/chat.html?dataset=alpaca-stock_aapl_5m"
        conn.close()

        # Chat-Seite setzt das Auth-Cookie (gleiches Token wie Chart)
        conn = http.client.HTTPConnection("127.0.0.1", srv.port, timeout=5)
        conn.request("GET", "/chat.html?dataset=alpaca-stock_aapl_5m")
        resp = conn.getresponse()
        html = resp.read().decode("utf-8")
        set_cookie = resp.getheader("Set-Cookie") or ""
        conn.close()
        assert resp.status == 200
        assert "chat-log" in html and "agent-chat.mjs" in html
        assert f"rh_agent_token={TOKEN}" in set_cookie and "SameSite=Strict" in set_cookie

        # API ohne Token/Cookie geschützt, mit Cookie nutzbar
        status, body = http_json(srv.port, "GET", "/api/chat/config")
        assert status == 401 and body["error"]["code"] == "UNAUTHORIZED"
        cookie_header = {"Cookie": f"rh_agent_token={TOKEN}"}
        status, body = http_json(srv.port, "GET", "/api/chat/config", headers=cookie_header)
        assert status == 200 and body["ok"] is True and body["sessionId"] is None

        # Eingebetteter Dialog und Pop-out teilen dieselbe Backend-Session und History
        status, body = http_json(srv.port, "POST", "/api/chat/message", {
            "message": "Eingebettet", "dataset": "alpaca-stock_aapl_5m",
        }, cookie_header)
        assert status == 200 and body["ok"] is True
        wait_job(service, body["jobId"])

        host_port = srv.port
        proc = subprocess.run(
            [sys.executable, "-c",
             "import json,sys,urllib.request\n"
             f"req=urllib.request.Request('http://127.0.0.1:{host_port}/api/chat/message',"
             "data=json.dumps({'message':'Pop-out','dataset':'alpaca-stock_aapl_5m'}).encode(),"
             "headers={'Content-Type':'application/json','Cookie':'rh_agent_token=" + TOKEN + "'},method='POST')\n"
             "print(urllib.request.urlopen(req).read().decode())\n"],
            capture_output=True, text=True, timeout=15,
        )
        assert proc.returncode == 0, proc.stderr
        second = json.loads(proc.stdout)
        assert second["ok"] is True
        wait_job(service, second["jobId"])
        assert adapter.requests[1]["sessionId"] == "ses_popout0001"

        status, body = http_json(srv.port, "GET", "/api/chat/history?limit=20", headers=cookie_header)
        assert status == 200
        texts = [e.get("text") for e in body["entries"] if e.get("role") == "user"]
        assert texts == ["Eingebettet", "Pop-out"]
        assert any(e.get("role") == "assistant" and e.get("text") == "Pop-out Antwort" for e in body["entries"])
        status, body = http_json(srv.port, "GET", "/api/chat/config", headers=cookie_header)
        assert status == 200 and body["sessionId"] == "ses_popout0001"

        # Stream-Endpunkt ist ebenfalls auth-geschützt
        status, body = http_json(srv.port, "GET", f"/api/chat/events?job={second['jobId']}")
        assert status == 401


def test_chat_config_error_is_visible_in_ui():
    code = r"""
import { createChatPanel } from './site/agent-chat.mjs';
const elements = {
  log: { innerHTML: '', scrollTop: 0, scrollHeight: 100 },
  status: { textContent: '', classList: { add(){}, remove(){} } },
  session: { textContent: '' },
  input: { value: '' }, send: { disabled: false },
};
const panel = createChatPanel({
  fetchImpl: async () => ({ ok: false, status: 401, json: async () => ({ ok: false, error: { code: 'UNAUTHORIZED' } }) }),
  EventSourceCtor: null, elements, datasetId: 'ds',
});
const cfg = await panel.loadConfig();
console.log(JSON.stringify({ cfg, status: elements.status.textContent }));
"""
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", code],
        cwd=ROOT, capture_output=True, text=True, timeout=20,
    )
    assert proc.returncode == 0, proc.stderr + proc.stdout
    out = json.loads(proc.stdout.strip().splitlines()[-1])
    assert out["cfg"] is None
    assert "nicht erreichbar" in out["status"] and "Anmeldung" in out["status"]
