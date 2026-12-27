"""Tests für A15: Agenten-Chat vollständig leeren."""

from __future__ import annotations

import functools
import json
import pathlib
import re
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

TOKEN = "clear-test-token"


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

    def __init__(self, delete_result=None, delete_error=False):
        self.requests = []
        self.deleted_sessions = []
        self.delete_result = delete_result
        self.delete_error = delete_error

    def stream(self, request):
        self.requests.append(json.loads(json.dumps(request)))
        yield {"type": "session", "sessionId": request.get("sessionId") or "ses_clear00001"}
        yield {"type": "text", "text": "Antwort"}
        yield {"type": "done", "status": "ok"}

    def delete_session(self, session_id):
        self.deleted_sessions.append(session_id)
        if self.delete_error:
            raise RuntimeError("CLI kaputt")
        if self.delete_result is not None:
            return self.delete_result
        return {"ok": True, "message": "Agent-Session gelöscht"}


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


def test_clear_removes_history_session_artifacts_and_preserves_rest(tmp_path):
    adapter = ScriptedAdapter()
    shots = tmp_path / "shots"
    shots.mkdir()
    (shots / "chart-last.png").write_bytes(b"img")
    (shots / "chart-focus.png").write_bytes(b"focus")
    (shots / "unrelated.png").write_bytes(b"keep")
    service = agent_chat.ChatService(tmp_path, adapter=adapter, artifact_dir=shots)
    started = service.start_message("Hallo", dataset="alpaca-stock_test_5m")
    wait_job(service, started["jobId"])
    assert service.info()["sessionId"] == "ses_clear00001"
    assert service.history(20) and service.history_path and (tmp_path / ".rhcharting" / "chat_history.json").exists()
    secrets = tmp_path / ".rhcharting" / "agent_token"
    secrets.write_text("secret-token", encoding="utf-8")
    state_dir = tmp_path / ".rhcharting" / "state"
    state_dir.mkdir(parents=True)
    (state_dir / "alpaca-stock_test_5m.json").write_text('{"drawings": []}', encoding="utf-8")
    log_path = tmp_path / ".rhcharting" / "agent_log.jsonl"
    assert log_path.exists()

    result = service.clear()

    assert result["sessionId"] is None and result["ok"] is True
    assert result["sessionDeleted"] is True and result["warnings"] == []
    assert adapter.deleted_sessions == ["ses_clear00001"]
    assert service.history(20) == []
    assert not (tmp_path / ".rhcharting" / "chat_history.json").exists()
    assert not (tmp_path / ".rhcharting" / "chat_session.json").exists()
    assert not (shots / "chart-last.png").exists() and not (shots / "chart-focus.png").exists()
    assert (shots / "unrelated.png").exists()
    assert secrets.read_text(encoding="utf-8") == "secret-token"
    assert (state_dir / "alpaca-stock_test_5m.json").exists()
    assert log_path.exists()
    # Neuer Service liest keinen alten Verlauf und keine Session mehr
    fresh = agent_chat.ChatService(tmp_path, adapter=ScriptedAdapter(), artifact_dir=shots)
    assert fresh.history(20) == [] and fresh.info()["sessionId"] is None


def test_clear_with_include_log_deletes_action_log(tmp_path):
    adapter = ScriptedAdapter()
    service = agent_chat.ChatService(tmp_path, adapter=adapter, artifact_dir=tmp_path / "shots")
    started = service.start_message("Hallo", dataset="alpaca-stock_test_5m")
    wait_job(service, started["jobId"])
    log_path = tmp_path / ".rhcharting" / "agent_log.jsonl"
    assert log_path.exists()
    result = service.clear(include_log=True)
    assert result["cleared"]["log"] is True
    assert not log_path.exists()
    # Standard (erneut) lässt ein vorhandenes Log unberührt
    log_path.write_text('{"event":"keep"}\n', encoding="utf-8")
    service.clear(include_log=False)
    assert log_path.read_text(encoding="utf-8") == '{"event":"keep"}\n'


def test_clear_tolerates_adapter_delete_failure(tmp_path):
    adapter = ScriptedAdapter(delete_result={"ok": False, "message": "Session nicht gefunden"})
    service = agent_chat.ChatService(tmp_path, adapter=adapter, artifact_dir=tmp_path / "shots")
    started = service.start_message("Hallo", dataset="alpaca-stock_test_5m")
    wait_job(service, started["jobId"])
    result = service.clear()
    assert result["sessionId"] is None and result["sessionDeleted"] is False
    assert any("Session nicht gefunden" in w for w in result["warnings"])
    assert service.history(20) == []
    assert not (tmp_path / ".rhcharting" / "chat_history.json").exists()

    adapter2 = ScriptedAdapter(delete_error=True)
    service2 = agent_chat.ChatService(tmp_path / "two", adapter=adapter2, artifact_dir=tmp_path / "shots")
    started2 = service2.start_message("Hallo", dataset="alpaca-stock_test_5m")
    wait_job(service2, started2["jobId"])
    result2 = service2.clear()
    assert result2["warnings"] and service2.history(20) == []


class BlockingAdapter:
    name = "blocking"

    def __init__(self):
        self.requests = []
        self.deleted_sessions = []
        self.started = threading.Event()
        self.release = threading.Event()
        self.first_done = threading.Event()
        self.block_first = True

    def stream(self, request):
        self.requests.append(request)
        if self.block_first:
            try:
                self.started.set()
                self.release.wait(timeout=3)
                yield {"type": "session", "sessionId": "ses_stale00001"}
                yield {"type": "text", "text": "späte Antwort"}
            finally:
                self.first_done.set()
            return
        yield {"type": "session", "sessionId": "ses_fresh00001"}
        yield {"type": "text", "text": "frische Antwort"}
        yield {"type": "done", "status": "ok"}

    def delete_session(self, session_id):
        self.deleted_sessions.append(session_id)
        return {"ok": True}


def test_clear_during_running_job_discards_late_result_and_starts_fresh(tmp_path):
    adapter = BlockingAdapter()
    service = agent_chat.ChatService(tmp_path, adapter=adapter, artifact_dir=tmp_path / "shots")
    first = service.start_message("Erste Frage", dataset="alpaca-stock_test_5m")
    assert adapter.started.wait(timeout=2)
    result = service.clear()
    assert result["sessionId"] is None
    assert service.get_job(first["jobId"]) is None
    assert adapter.deleted_sessions == []
    adapter.release.set()
    assert adapter.first_done.wait(timeout=2)
    time.sleep(0.15)
    assert service.history(20) == []
    assert service.info()["sessionId"] is None
    assert not (tmp_path / ".rhcharting" / "chat_history.json").exists()
    assert not (tmp_path / ".rhcharting" / "chat_session.json").exists()

    adapter.block_first = False
    second = service.start_message("Zweite Frage", dataset="alpaca-stock_test_5m")
    events = wait_job(service, second["jobId"])
    assert adapter.requests[-1]["sessionId"] is None
    assert events[-1]["sessionId"] == "ses_fresh00001" and events[-1]["status"] == "ok"
    history = service.history(20)
    assert [h["role"] for h in history] == ["user", "assistant"]
    assert all("Erste Frage" not in str(h) and "späte Antwort" not in str(h) for h in history)
    assert service.info()["sessionId"] == "ses_fresh00001"


def test_opencode_cli_delete_session_uses_cli_and_reports_errors(tmp_path):
    args_file = tmp_path / "delete_args.json"
    script = tmp_path / "fake_opencode.py"
    script.write_text(
        "#!/usr/bin/env python3\n"
        "import json, os, sys\n"
        "open(os.environ['ARGS_FILE'], 'w').write(json.dumps(sys.argv[1:]))\n"
        "if len(sys.argv) > 3 and sys.argv[3] == 'ses_missing001':\n"
        "    print('Session not found', file=sys.stderr)\n"
        "    sys.exit(1)\n"
        "print('deleted')\n",
        encoding="utf-8",
    )
    script.chmod(script.stat().st_mode | 0o111)
    import os
    os.environ["ARGS_FILE"] = str(args_file)
    try:
        adapter = agent_chat.OpenCodeCliAdapter(tmp_path, executable=str(script), timeout=5, delete_timeout=5)
        ok = adapter.delete_session("ses_cli000001")
        assert ok["ok"] is True
        assert json.loads(args_file.read_text()) == ["session", "delete", "ses_cli000001"]
        missing = adapter.delete_session("ses_missing001")
        assert missing["ok"] is False and "not found" in missing["message"].lower()
        assert adapter.delete_session("bad id")["ok"] is False
    finally:
        os.environ.pop("ARGS_FILE", None)


def test_clear_http_endpoint_auth_cleanup_and_config(tmp_path, monkeypatch):
    adapter = ScriptedAdapter()
    shots = tmp_path / "shots"
    shots.mkdir()
    (shots / "chart-last.png").write_bytes(b"img")
    service = agent_chat.ChatService(tmp_path, adapter=adapter, artifact_dir=shots)
    monkeypatch.setattr(serve, "CHAT", service)
    bridge = agent_bridge.AgentBridge(ROOT, screenshot_dir=str(shots), log_path=str(tmp_path / "bridge_log.jsonl"))
    with RunningServer(bridge) as srv:
        status, body = http_json(srv.port, "POST", "/api/chat/clear", {})
        assert status == 401 and body["error"]["code"] == "UNAUTHORIZED"
        headers = {"X-Agent-Token": TOKEN}
        # Chat füllen
        status, body = http_json(srv.port, "POST", "/api/chat/message", {
            "message": "Hallo", "dataset": "alpaca-stock_test_5m",
        }, headers)
        assert status == 200 and body["ok"] is True
        wait_job(service, body["jobId"])
        token_path = tmp_path / ".rhcharting" / "agent_token"
        token_path.write_text("tok", encoding="utf-8")
        state_dir = tmp_path / ".rhcharting" / "state"
        state_dir.mkdir(parents=True)
        (state_dir / "keep.json").write_text("{}", encoding="utf-8")
        log_path = tmp_path / ".rhcharting" / "agent_log.jsonl"
        assert log_path.exists()
        assert (tmp_path / ".rhcharting" / "chat_session.json").exists()

        status, body = http_json(srv.port, "POST", "/api/chat/clear", {"includeLog": "ja"}, headers)
        assert status == 400 and body["error"]["code"] == "VALIDATION"
        status, body = http_json(srv.port, "POST", "/api/chat/clear", {}, headers)
        assert status == 200 and body["ok"] is True and body["sessionId"] is None
        assert body["sessionDeleted"] is True and body["warnings"] == []
        status, hist = http_json(srv.port, "GET", "/api/chat/history?limit=20", headers=headers)
        assert status == 200 and hist["entries"] == []
        status, cfg = http_json(srv.port, "GET", "/api/chat/config", headers=headers)
        assert status == 200 and cfg["sessionId"] is None and cfg["ok"] is True
        assert log_path.exists()
        assert token_path.read_text(encoding="utf-8") == "tok"
        assert (state_dir / "keep.json").exists()
        assert not (shots / "chart-last.png").exists()

        status, body = http_json(srv.port, "POST", "/api/chat/clear", {"includeLog": True}, headers)
        assert status == 200 and body["cleared"]["log"] is True
        assert not log_path.exists()
        assert token_path.exists()


def test_clear_frontend_confirmation_sync_and_empty_state():
    code = r"""
import { createChatPanel } from './site/agent-chat.mjs';
const mkElements = (extra = {}) => ({
  log: { innerHTML: '', scrollTop: 0, scrollHeight: 100 },
  status: { textContent: 'Bereit', classList: { add(){}, remove(){} } },
  session: { textContent: '' },
  input: { value: '' }, send: { disabled: false },
  permRead: { checked: true }, permWrite: { checked: false }, permExecute: { checked: false },
  focusMode: { checked: false },
  ...extra,
});
const makeDialog = () => ({
  open: false, shown: 0, closed: 0,
  showModal() { this.open = true; this.shown += 1; },
  close() { this.open = false; this.closed += 1; },
});
const bus = { listeners: new Set() };
const mkChannel = () => ({
  addEventListener(type, fn) { if (type === 'message') bus.listeners.add(fn); },
  removeEventListener(type, fn) { if (type === 'message') bus.listeners.delete(fn); },
  postMessage(msg) { for (const fn of Array.from(bus.listeners)) fn({ data: msg }); },
});
const fetches = [];
const fetchImpl = async (url, opts) => {
  fetches.push({ url, opts });
  if (url.endsWith('/config')) return { ok: true, status: 200, json: async () => ({
    ok: true, adapter: 'scripted', sessionId: 'ses_alt000001',
    permissions: { read: true, write: false, execute: false },
  }) };
  if (url.includes('/history')) return { ok: true, status: 200, json: async () => ({ ok: true, entries: [
    { role: 'user', text: 'Alte Frage' },
    { role: 'assistant', text: 'Alte Antwort' },
    { role: 'tool', name: 'getState', status: 'done' },
    { role: 'attachment', attachment: { sent: true, kind: 'focus', width: 100, height: 60,
      previewUrl: '/api/chat/attachment?job=chat-old' } },
  ] }) };
  if (url.endsWith('/clear')) return { ok: true, status: 200, json: async () => ({
    ok: true, sessionId: null, warnings: [], sessionDeleted: true,
    permissions: { read: true, write: false, execute: false },
  }) };
  return { ok: false, status: 404, json: async () => ({}) };
};
const dlg1 = makeDialog(), dlg2 = makeDialog();
const els1 = mkElements({ clearDialog: dlg1, clearIncludeLog: { checked: false } });
const els2 = mkElements({ clearDialog: dlg2, clearIncludeLog: { checked: false } });
const p1 = createChatPanel({ fetchImpl, EventSourceCtor: null, elements: els1, datasetId: 'ds', syncChannel: mkChannel() });
const p2 = createChatPanel({ fetchImpl, EventSourceCtor: null, elements: els2, datasetId: 'ds', syncChannel: mkChannel() });
await p1.loadConfig(); await p1.loadHistory();
await p2.loadConfig(); await p2.loadHistory();
const before1 = els1.log.innerHTML, before2 = els2.log.innerHTML;
const opened = p1.openClearDialog();
const afterOpen1 = els1.log.innerHTML;
p1.cancelClear();
const afterCancel = { open: dlg1.open, html: els1.log.innerHTML, status: els1.status.textContent,
  session: els1.session.textContent };
els1.clearIncludeLog.checked = true;
await p1.confirmClear();
const cleared = {
  open: dlg1.open, html1: els1.log.innerHTML, status1: els1.status.textContent,
  session1: els1.session.textContent, html2: els2.log.innerHTML, status2: els2.status.textContent,
  session2: els2.session.textContent,
};
const clearCall = fetches.filter((f) => f.url.endsWith('/clear')).at(-1);
p1.dispose(); p2.dispose();
console.log(JSON.stringify({ opened, before1, before2, afterOpen1, afterCancel, cleared,
  clearUrl: clearCall && clearCall.url, clearBody: clearCall && JSON.parse(clearCall.opts.body) }));
"""
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", code],
        cwd=ROOT, capture_output=True, text=True, timeout=20,
    )
    assert proc.returncode == 0, proc.stderr + proc.stdout
    out = json.loads(proc.stdout.strip().splitlines()[-1])
    assert out["opened"] is True
    assert "Alte Frage" in out["before1"] and "Alte Frage" in out["before2"]
    assert out["afterOpen1"] == out["before1"]
    assert out["afterCancel"]["open"] is False
    assert out["afterCancel"]["html"] == out["before1"]
    assert out["afterCancel"]["status"] == "Bereit"
    assert out["cleared"]["open"] is False
    assert out["cleared"]["status1"] == "Chat geleert – Session gelöscht"
    assert out["cleared"]["session1"] == "Neue Session"
    assert "Alte Frage" not in out["cleared"]["html1"]
    assert "chat-attachment" not in out["cleared"]["html1"]
    assert out["cleared"]["status2"] == "Chat geleert – Session gelöscht"
    assert out["cleared"]["session2"] == "Neue Session"
    assert "Alte Frage" not in out["cleared"]["html2"]
    assert out["clearUrl"] == "/api/chat/clear"
    assert out["clearBody"] == {"includeLog": True}

    for page in ("index.html", "chat.html"):
        html = (ROOT / "site" / page).read_text(encoding="utf-8")
        assert 'id="chat-clear"' in html and "Chat leeren" in html
        assert 'id="chat-clear-dialog"' in html and 'id="chat-clear-log"' in html
        assert 'id="chat-clear-cancel"' in html and 'id="chat-clear-confirm"' in html
        assert "Auch Aktionslog löschen" in html
        assert "chat.openClearDialog()" in html and "chat.cancelClear()" in html
        assert "chat.confirmClear()" in html
    index_html = (ROOT / "site" / "index.html").read_text(encoding="utf-8")
    chat_html = (ROOT / "site" / "chat.html").read_text(encoding="utf-8")
    assert 'id="chat-reset"' in index_html and "↺ Neu" in index_html
    assert 'id="chat-reset"' in chat_html and "↺ Neue Session" in chat_html


def _css_rules(html):
    style = html.split("<style>", 1)[1].split("</style>", 1)[0]
    rules = {}
    for selectors, body in re.findall(r"([^{}]+)\{([^{}]*)\}", style):
        decls = {}
        for part in body.split(";"):
            if ":" in part:
                key, value = part.split(":", 1)
                decls[key.strip()] = value.strip()
        for selector in selectors.split(","):
            rules.setdefault(selector.strip(), {}).update(decls)
    return rules


def test_chat_layout_wraps_and_contains_overflow():
    index_html = (ROOT / "site" / "index.html").read_text(encoding="utf-8")
    chat_html = (ROOT / "site" / "chat.html").read_text(encoding="utf-8")

    # Eingebetteter Dialog: Kopfzeile umbricht, Dialog bleibt im Viewport,
    # Session-Pill kürzt und lange Chat-Inhalte sprengen den Dialog nicht.
    index = _css_rules(index_html)
    assert index[".data-dialog"]["overflow"] == "hidden"
    assert "max-width" in index[".data-dialog"] and "max-height" in index[".data-dialog"]
    assert index[".data-dialog .dhead"]["flex-wrap"] == "wrap"
    dialog = index[".chat-dialog"]
    assert "max-width" in dialog and "max-height" in dialog
    pill = index[".chat-dialog .dhead .pill"]
    assert pill["min-width"] == "0" and pill["overflow"] == "hidden"
    assert pill["text-overflow"] == "ellipsis" and pill["white-space"] == "nowrap"
    assert index[".chat-dialog .dhead .btn"]["flex"] == "0 0 auto"
    assert index[".chat-log"]["min-width"] == "0"
    assert index[".chat-log"]["overflow-x"] == "hidden"
    msg = index[".chat-msg"]
    assert msg["min-width"] == "0" and msg["max-width"] == "100%"
    assert msg["overflow-wrap"] == "anywhere"
    assert index[".chat-form textarea"]["min-width"] == "0"

    main_header = re.search(r'<dialog id="chat-dialog".*?<div class="dhead">(.*?)</div>', index_html, re.S)
    assert main_header
    for element_id in ("chat-session", "chat-popout", "chat-reset", "chat-clear", "chat-close"):
        assert f'id="{element_id}"' in main_header.group(1)

    # Pop-out: Topbar umbricht, Pill kürzt, Inhalte und Bestätigungsdialog bleiben im Viewport.
    popout = _css_rules(chat_html)
    assert popout["header.top"]["flex-wrap"] == "wrap"
    assert popout[".wrap"]["min-width"] == "0"
    assert popout[".pill"]["min-width"] == "0" and popout[".pill"]["overflow"] == "hidden"
    assert popout[".pill"]["text-overflow"] == "ellipsis"
    assert popout[".chat-log"]["min-width"] == "0" and popout[".chat-log"]["overflow-x"] == "hidden"
    assert popout[".chat-msg"]["min-width"] == "0" and popout[".chat-msg"]["overflow-wrap"] == "anywhere"
    assert popout[".chat-form textarea"]["min-width"] == "0"
    assert popout["html"]["overflow-x"] == "hidden" and popout["body"]["overflow-x"] == "hidden"
    assert "max-width" in popout["dialog.clear-dialog"]
    topbar = re.search(r'<header class="top">(.*?)</header>', chat_html, re.S)
    assert topbar
    for element_id in ("chat-session", "chat-reset", "chat-clear", "chat-chart-link"):
        assert f'id="{element_id}"' in topbar.group(1)
