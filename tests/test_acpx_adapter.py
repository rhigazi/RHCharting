"""Tests für ACP-/acpx-Adapter und A12-Rechtegrenzen (A21)."""

from __future__ import annotations

import json
import os
import pathlib
import stat
import subprocess
import sys
import time

import pytest

ROOT = pathlib.Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import agent_chat  # noqa: E402
import agent_config  # noqa: E402
import agent_policy  # noqa: E402


def wait_job(service, job_id, timeout=4.0):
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


def _alive(pid):
    try:
        text = pathlib.Path(f"/proc/{pid}/stat").read_text(encoding="utf-8")
        return text.rsplit(")", 1)[1].split()[0] != "Z"
    except OSError:
        return False


def write_fake_bridge(tmp_path, name="fake_acpx_bridge.py", *, mode="normal"):
    log_file = tmp_path / f"{name}.requests.jsonl"
    pid_file = tmp_path / f"{name}.child.pid"
    late_file = tmp_path / f"{name}.late.txt"
    if mode == "normal":
        script = f"""#!/usr/bin/env python3
import json, sys
raw = sys.stdin.read()
data = json.loads(raw) if raw.strip() else {{}}
open({str(log_file)!r}, 'a', encoding='utf-8').write(json.dumps(data) + '\\n')
if data.get('op') == 'delete':
    print(json.dumps({{'ok': True, 'message': 'ACP-Session gelöscht'}}))
    raise SystemExit(0)
sid = data.get('sessionId')
print(json.dumps({{'type': 'session', 'sessionId': sid}}))
print(json.dumps({{'jsonrpc': '2.0', 'method': 'session/update', 'params': {{
    'sessionId': sid, 'update': {{'sessionUpdate': 'agent_message_chunk',
    'content': {{'type': 'text', 'text': 'ACP-Antwort ' + (data.get('prompt') or '')[:5]}}}}}}}}))
print(json.dumps({{'jsonrpc': '2.0', 'method': 'session/update', 'params': {{
    'sessionId': sid, 'update': {{'sessionUpdate': 'tool_call', 'toolCallId': 'c1',
    'title': 'Run chartctl', 'kind': 'execute', 'status': 'pending',
    'rawInput': {{'command': 'python3 tools/chartctl.py state'}}}}}}}}))
print(json.dumps({{'jsonrpc': '2.0', 'method': 'session/update', 'params': {{
    'sessionId': sid, 'update': {{'sessionUpdate': 'tool_call_update', 'toolCallId': 'c1',
    'status': 'completed'}}}}}}))
print(json.dumps({{'type': 'done', 'status': 'ok'}}))
"""
    elif mode == "deny":
        script = f"""#!/usr/bin/env python3
import json, sys
raw = sys.stdin.read()
data = json.loads(raw) if raw.strip() else {{}}
open({str(log_file)!r}, 'a', encoding='utf-8').write(json.dumps(data) + '\\n')
sid = data.get('sessionId')
print(json.dumps({{'type': 'session', 'sessionId': sid}}))
print(json.dumps({{'jsonrpc': '2.0', 'method': 'session/update', 'params': {{
    'sessionId': sid, 'update': {{'sessionUpdate': 'tool_call', 'toolCallId': 'c-bad',
    'title': 'Edit serve.py', 'kind': 'edit', 'status': 'pending',
    'rawInput': {{'file_path': 'serve.py'}}}}}}}}))
print(json.dumps({{'jsonrpc': '2.0', 'method': 'session/update', 'params': {{
    'sessionId': sid, 'update': {{'sessionUpdate': 'agent_message_chunk',
    'content': {{'type': 'text', 'text': 'Kann ich nicht.'}}}}}}}}))
"""
    elif mode == "slow":
        script = f"""#!/usr/bin/env python3
import json, pathlib, subprocess, sys, time
raw = sys.stdin.read()
data = json.loads(raw) if raw.strip() else {{}}
open({str(log_file)!r}, 'a', encoding='utf-8').write(json.dumps(data) + '\\n')
child = subprocess.Popen([sys.executable, '-c',
    "import pathlib, time; time.sleep(1.5); pathlib.Path({str(late_file)!r}).write_text('late')"])
open({str(pid_file)!r}, 'w').write(str(child.pid))
sid = data.get('sessionId')
print(json.dumps({{'type': 'session', 'sessionId': sid}}), flush=True)
print(json.dumps({{'jsonrpc': '2.0', 'method': 'session/update', 'params': {{
    'sessionId': sid, 'update': {{'sessionUpdate': 'agent_message_chunk',
    'content': {{'type': 'text', 'text': 'Teilantwort ACP'}}}}}}}}), flush=True)
time.sleep(60)
"""
    path = tmp_path / name
    path.write_text(script, encoding="utf-8")
    path.chmod(path.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
    return path, log_file, pid_file, late_file


@pytest.fixture(autouse=True)
def _iso(tmp_path, monkeypatch):
    monkeypatch.setenv("RH_CHAT_CONFIG", str(tmp_path / "chat_config.json"))
    monkeypatch.delenv("RH_CHAT_TIMEOUT", raising=False)


def test_acp_tool_call_classification_and_policy_script(tmp_path):
    allowed = agent_policy.classify_acp_tool_call(
        {"kind": "execute", "title": "Run chartctl", "rawInput": {"command": "python3 tools/chartctl.py state"}},
        str(tmp_path), permissions={"read": True, "write": True, "execute": True},
    )
    assert allowed["allowed"] is True and allowed["action"] == "shell"
    denied_code = agent_policy.classify_acp_tool_call(
        {"kind": "edit", "title": "Edit serve.py", "rawInput": {"file_path": "serve.py"}},
        str(tmp_path), permissions={"read": True, "write": True, "execute": True},
    )
    assert denied_code["allowed"] is False and denied_code["code"] == "CODE_PATH_BLOCKED"
    denied_secret = agent_policy.classify_acp_tool_call(
        {"kind": "read", "title": "Read .env", "rawInput": {"path": ".env"}},
        str(tmp_path), permissions={"read": True, "write": True, "execute": True},
    )
    assert denied_secret["allowed"] is False and denied_secret["code"] == "SECRET_BLOCKED"
    denied_shell = agent_policy.classify_acp_tool_call(
        {"kind": "execute", "title": "Run shell", "rawInput": {"command": "rm -rf /tmp/x"}},
        str(tmp_path), permissions={"read": True, "write": True, "execute": True},
    )
    assert denied_shell["allowed"] is False and denied_shell["code"] == "SHELL_BLOCKED"
    denied_meta = agent_policy.classify_acp_tool_call(
        {"kind": "execute", "title": "Run", "rawInput": {"command": "python3 tools/chartctl.py state; cat .env"}},
        str(tmp_path), permissions={"read": True, "write": True, "execute": True},
    )
    assert denied_meta["allowed"] is False
    denied_perm = agent_policy.classify_acp_tool_call(
        {"kind": "edit", "title": "Edit pine/x.pine", "rawInput": {"path": "pine/x.pine"}},
        str(tmp_path), permissions={"read": True, "write": False, "execute": False},
    )
    assert denied_perm["allowed"] is False and denied_perm["code"] == "PERMISSION_REQUIRED"
    allowed_pine = agent_policy.classify_acp_tool_call(
        {"kind": "edit", "title": "Edit pine/x.pine", "rawInput": {"path": "pine/x.pine"}},
        str(tmp_path), permissions={"read": True, "write": True, "execute": False},
    )
    assert allowed_pine["allowed"] is True
    blocked_tool = agent_policy.classify_acp_tool_call(
        {"kind": "fetch", "title": "Fetch URL", "rawInput": {"url": "http://example.com"}},
        str(tmp_path), permissions={"read": True, "write": True, "execute": True},
    )
    assert blocked_tool["allowed"] is False and blocked_tool["code"] == "TOOL_BLOCKED"

    # Policy-Skript (von der Node-Bridge aufgerufen) arbeitet fail-closed
    payload = json.dumps({
        "baseDir": str(tmp_path), "permissions": {"read": True, "write": True, "execute": True},
        "toolCall": {"kind": "edit", "title": "Edit serve.py", "rawInput": {"file_path": "serve.py"}},
    })
    proc = subprocess.run(
        [sys.executable, str(ROOT / "acpx_policy.py")], input=payload,
        capture_output=True, text=True, timeout=10,
    )
    assert proc.returncode == 0
    decision = json.loads(proc.stdout.strip())
    assert decision["allowed"] is False and decision["code"] == "CODE_PATH_BLOCKED"


def test_parse_acp_events_and_permission_requests():
    text_events = agent_chat.parse_acp_event({
        "jsonrpc": "2.0", "method": "session/update",
        "params": {"sessionId": "s1", "update": {
            "sessionUpdate": "agent_message_chunk", "content": {"type": "text", "text": "Hallo"},
        }},
    })
    assert text_events == [{"type": "text", "text": "Hallo"}]
    tool_events = agent_chat.parse_acp_event({
        "jsonrpc": "2.0", "method": "session/update",
        "params": {"sessionId": "s1", "update": {
            "sessionUpdate": "tool_call", "toolCallId": "tc1", "title": "Run chartctl",
            "kind": "execute", "status": "pending",
            "rawInput": {"command": "python3 tools/chartctl.py state"},
        }},
    })
    assert tool_events[0]["type"] == "tool" and tool_events[0]["name"] == "bash"
    assert tool_events[0]["callId"] == "tc1"
    denied = agent_chat.parse_acp_event({
        "jsonrpc": "2.0", "method": "session/request_permission",
        "params": {"sessionId": "s1", "toolCall": {
            "toolCallId": "p1", "kind": "edit", "title": "Edit serve.py",
            "rawInput": {"file_path": "serve.py"},
        }},
    }, permissions={"read": True, "write": True, "execute": True}, base_dir=str(ROOT))
    assert denied[0]["type"] == "permission"
    assert denied[0]["permission"]["decision"] == "denied"
    allowed = agent_chat.parse_acp_event({
        "jsonrpc": "2.0", "method": "session/request_permission",
        "params": {"sessionId": "s1", "toolCall": {
            "toolCallId": "p2", "kind": "execute", "title": "Run chartctl",
            "rawInput": {"command": "python3 tools/chartctl.py state"},
        }},
    }, permissions={"read": True, "write": True, "execute": True}, base_dir=str(ROOT))
    assert allowed[0]["permission"]["decision"] == "allowed"
    # Bridge-/Runtime-Formate
    thought = agent_chat.parse_acp_event({"type": "text_delta", "text": "denk", "stream": "thought"})
    assert thought == []
    delta = agent_chat.parse_acp_event({"type": "text_delta", "text": "sichtbar", "stream": "output"})
    assert delta == [{"type": "text", "text": "sichtbar"}]
    err = agent_chat.parse_acp_event({"type": "error", "code": "ACPX_MISSING", "message": "fehlt"})
    assert err[0]["code"] == "ACPX_MISSING"


def test_acpx_adapter_streams_normalizes_sessions_and_clear_deletes(tmp_path):
    bridge, log_file, _pid, _late = write_fake_bridge(tmp_path, mode="normal")
    adapter = agent_chat.AcpxAdapter(
        str(tmp_path), node_bin=sys.executable, bridge_path=str(bridge), agent="pi",
        timeout=10, supports_images=True,
    )
    service = agent_chat.ChatService(
        tmp_path / "chat", adapter=adapter,
        context_provider=lambda ds: {"datasetId": ds or "ds", "markdown": "# Kontext", "notes": []},
    )
    first = service.start_message("Erste Frage", dataset="ds", permissions={
        "read": True, "write": True, "execute": True,
    })
    events = wait_job(service, first["jobId"])
    assert events[0]["type"] == "status"
    types = [e["type"] for e in events if e["type"] not in ("status", "done")]
    assert "session" in types and "text" in types and "tool" in types
    assert any(e.get("text", "").startswith("ACP-Antwort") for e in events if e["type"] == "text")
    assert any(e.get("type") == "tool" and e.get("name") == "bash" for e in events)
    assert events[-1]["status"] == "ok"
    sid = service.info()["sessionId"]
    assert sid and sid.startswith("ses_acpx") and agent_chat.SESSION_RE.match(sid)
    reqs = [json.loads(line) for line in log_file.read_text(encoding="utf-8").splitlines()]
    assert reqs[0]["sessionId"] == sid and reqs[0]["agent"] == "pi"
    # Zweite Nachricht nutzt dieselbe ACP-Session
    second = service.start_message("Zweite Frage", dataset="ds")
    events2 = wait_job(service, second["jobId"])
    assert events2[-1]["status"] == "ok"
    reqs = [json.loads(line) for line in log_file.read_text(encoding="utf-8").splitlines()]
    assert len(reqs) == 2 and reqs[1]["sessionId"] == sid

    cleared = service.clear()
    assert cleared["sessionDeleted"] is True
    reqs = [json.loads(line) for line in log_file.read_text(encoding="utf-8").splitlines()]
    assert reqs[-1]["op"] == "delete" and reqs[-1]["sessionId"] == sid


def test_acpx_permission_denial_is_audited_and_secrets_stay_out(tmp_path, monkeypatch):
    monkeypatch.setenv("RH_AGENT_TOKEN", "token-SUPERSECRET-123")
    bridge, log_file, _pid, _late = write_fake_bridge(tmp_path, mode="deny")
    adapter = agent_chat.AcpxAdapter(
        str(tmp_path), node_bin=sys.executable, bridge_path=str(bridge), agent="claude",
        timeout=10, api_key="sk-ACP-SECRET-5555",
    )
    service = agent_chat.ChatService(
        tmp_path / "chat", adapter=adapter,
        context_provider=lambda ds: {"datasetId": "ds", "markdown": "# Kontext", "notes": []},
    )
    started = service.start_message("Ändere serve.py", dataset="ds", permissions={
        "read": True, "write": True, "execute": True,
    })
    events = wait_job(service, started["jobId"])
    perms = [e for e in events if e["type"] == "permission"]
    assert perms and perms[0]["permission"]["decision"] == "denied"
    assert perms[0]["permission"]["code"] == "CODE_PATH_BLOCKED"
    assert events[-1]["status"] == "permission_required"
    history = service.history(20)
    assert any(h["role"] == "permission" and h["decision"] == "denied" for h in history)
    audit = (tmp_path / "chat" / ".rhcharting" / "agent_log.jsonl").read_text(encoding="utf-8")
    assert "chat.tool" in audit and "allowed\": false" in audit
    assert "sk-ACP-SECRET-5555" not in audit
    assert "token-SUPERSECRET-123" not in audit
    assert "SUPERSECRET" not in json.dumps(events) + json.dumps(service.history(50))
    # Bridge bekommt Config, aber keine Antwort/Logdatei enthält das Secret
    reqs = [json.loads(line) for line in log_file.read_text(encoding="utf-8").splitlines()]
    assert reqs[0]["agent"] == "claude"


def test_acpx_adapter_timeout_and_cancel_kill_process_group_and_partial_answer(tmp_path):
    bridge, _log, pid_file, late_file = write_fake_bridge(tmp_path, "slow_timeout.py", mode="slow")
    adapter = agent_chat.AcpxAdapter(
        str(tmp_path), node_bin=sys.executable, bridge_path=str(bridge), timeout=0.7,
    )
    events = list(adapter.stream({
        "sessionId": None, "prompt": "Langlauf",
        "permissions": {"read": True, "write": False, "execute": False},
    }))
    assert any(e["type"] == "text" and e["text"] == "Teilantwort ACP" for e in events)
    assert any(e["type"] == "error" and e["code"] == "TIMEOUT" for e in events)
    end = time.time() + 2
    while time.time() < end and pid_file.exists() and _alive(int(pid_file.read_text().strip())):
        time.sleep(0.05)
    assert not _alive(int(pid_file.read_text().strip()))
    time.sleep(1.2)
    assert not late_file.exists()

    # Abbruch über ChatService (cancelEvent) beendet ebenfalls die Gruppe
    bridge2, _log2, pid_file2, late_file2 = write_fake_bridge(tmp_path, "slow_cancel.py", mode="slow")
    adapter2 = agent_chat.AcpxAdapter(
        str(tmp_path), node_bin=sys.executable, bridge_path=str(bridge2), timeout=30,
    )
    service = agent_chat.ChatService(
        tmp_path / "chat_cancel", adapter=adapter2,
        context_provider=lambda ds: {"datasetId": "ds", "markdown": "# Kontext", "notes": []},
    )
    started = service.start_message("Langlauf", dataset="ds")
    deadline = time.time() + 3
    while time.time() < deadline and not pid_file2.exists():
        time.sleep(0.05)
    assert pid_file2.exists()
    service.cancel_job(started["jobId"])
    events2 = wait_job(service, started["jobId"])
    assert events2[-1]["status"] == "cancelled"
    child_pid = int(pid_file2.read_text().strip())
    end = time.time() + 2
    while time.time() < end and _alive(child_pid):
        time.sleep(0.05)
    assert not _alive(child_pid)
    time.sleep(1.2)
    assert not late_file2.exists()


def test_acpx_healthcheck_reports_missing_package_and_agent_cli(tmp_path, monkeypatch):
    cfg = agent_config.default_config()
    cfg["adapter"] = "acpx"
    cfg["acpx"]["agent"] = "claude"
    monkeypatch.setattr(agent_config, "_node_version_ok", lambda minimum=(22, 13): (True, "22.23.5"))
    monkeypatch.setattr(agent_config, "_acpx_module_available", lambda base_dir=".": False)
    monkeypatch.setattr(agent_config.shutil, "which", lambda cmd: None)
    health = agent_config.acpx_health(cfg, str(tmp_path))
    assert health["ok"] is False and "acpx nicht installiert" in health["message"]
    monkeypatch.setattr(agent_config, "_acpx_module_available", lambda base_dir=".": True)
    health2 = agent_config.acpx_health(cfg, str(tmp_path))
    assert health2["ok"] is False and "Claude Code nicht gefunden" in health2["message"]
    monkeypatch.setattr(agent_config.shutil, "which", lambda cmd: "/usr/bin/" + str(cmd))
    health3 = agent_config.acpx_health(cfg, str(tmp_path))
    assert health3["ok"] is True and "acpx bereit" in health3["message"]
    # test_connection meldet denselben Status klar
    result = agent_config.test_connection(cfg, str(tmp_path))
    assert result["ok"] is True and "acpx" in result["message"]
