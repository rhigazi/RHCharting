"""Tests für Agentenmodus-Rechtegrenzen (A12)."""

from __future__ import annotations

import json
import pathlib
import sys
import time

import pytest

ROOT = pathlib.Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import agent_chat  # noqa: E402
import agent_policy  # noqa: E402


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
        yield from self.script(request)


def test_chart_analyst_profile_denies_repo_edits_and_allows_chart_pine():
    profile = (ROOT / ".opencode" / "agents" / "chart-analyst.md").read_text(encoding="utf-8")
    assert "mode: subagent" in profile
    assert 'action: "*"' in profile and "effect: deny" in profile
    for allowed in ('resource: "pine/**"', 'resource: "results/**"',
                    'resource: "state/**"', 'resource: ".rhcharting/state/**"',
                    'resource: "python3 tools/chartctl.py*"'):
        assert allowed in profile
    for blocked in ('resource: "serve.py"', 'resource: "site/**"', 'resource: "tools/**"',
                    'resource: "app/**"', 'resource: "**/.env"', 'resource: "**/*token*"'):
        assert blocked in profile
    assert "niemals" in profile and "Software-Code" in profile
    assert "konkreten Vorschlag als" in profile and "Text" in profile
    # Adapter startet den Chart-Dialog standardmäßig mit dem eingeschränkten Profil
    assert agent_chat.OpenCodeCliAdapter().agent == "chart-analyst"


def test_server_allowlist_blocks_code_and_secrets_but_allows_pine_results_state(tmp_path):
    for rel in ("pine/my_strategy.pine", "results/my_strategy/ds/summary.json",
                "state/alpaca-stock_aapl_5m.json", ".rhcharting/state/ds.json"):
        decision = agent_policy.check_write_path(rel, tmp_path)
        assert decision["allowed"] is True, (rel, decision)
        assert agent_policy.check_read_path(rel, tmp_path)["allowed"] is True

    for rel in ("serve.py", "site/index.html", "site/agent-chat.mjs", "tools/chartctl.py",
                "app/server.py", "tests/test_agent_permissions.py", "docs/agents/x.md",
                ".opencode/agents/chart-analyst.md", "wissen/log.md", "agent_chat.py"):
        decision = agent_policy.check_write_path(rel, tmp_path)
        assert decision["allowed"] is False and decision["code"] == "CODE_PATH_BLOCKED"
        assert decision["reason"] and rel in decision["reason"]
        read_decision = agent_policy.check_read_path(rel, tmp_path)
        assert read_decision["allowed"] is False and read_decision["code"] == "CODE_PATH_BLOCKED"

    for rel in (".env", ".env.local", ".rhcharting/agent_token", "state/token.json",
                "config.json", "secrets/api_key.txt"):
        decision = agent_policy.check_write_path(rel, tmp_path)
        assert decision["allowed"] is False and decision["code"] == "SECRET_BLOCKED"
        assert agent_policy.check_read_path(rel, tmp_path)["code"] == "SECRET_BLOCKED"

    # Traversal / Pfade außerhalb des Repos werden blockiert
    assert agent_policy.check_write_path("../outside.txt", tmp_path)["allowed"] is False
    assert agent_policy.check_write_path("/etc/passwd", tmp_path)["allowed"] is False
    assert agent_policy.check_read_path("/etc/passwd", tmp_path)["allowed"] is False


def test_server_allowlist_actions_and_scoped_shell(tmp_path):
    for action in ("chart.context", "chart.focus.read", "chart.focus.write", "pine.run",
                   "pine.sweep", "pine.sweep.load", "screener.run", "chart.command"):
        assert agent_policy.is_allowed_action(action) is True
        assert agent_policy.authorize_action(action)["allowed"] is True
    for action in ("code.write", "shell.generic", "file.edit", "serve.py.edit"):
        assert agent_policy.authorize_action(action)["allowed"] is False

    assert agent_policy.authorize_action(
        "pine.run", base_dir=tmp_path, path="pine/demo.pine",
    )["allowed"] is True
    blocked = agent_policy.authorize_action(
        "chart.command", base_dir=tmp_path, path="serve.py",
    )
    assert blocked["allowed"] is False and blocked["code"] == "CODE_PATH_BLOCKED"

    allowed_cmd = "python3 tools/chartctl.py draw horizontal --point 1766700000000:212.5"
    assert agent_policy.check_shell_command(allowed_cmd)["allowed"] is True
    assert agent_policy.check_shell_command("python3 tools/chartctl.py pine run --name x")["allowed"] is True
    for cmd in ("cat serve.py", "ls -la", "rm -f serve.py",
                "python3 -c \"open('serve.py','w').write('x')\"",
                "python3 tools/chartctl.py status; rm -rf pine",
                "python3 tools/chartctl.py status && cat serve.py",
                "echo x > site/index.html",
                "python3 tools/chartctl.py status | tee out.txt"):
        decision = agent_policy.check_shell_command(cmd)
        assert decision["allowed"] is False, cmd
        assert decision["code"] == "SHELL_BLOCKED"

    # Tool-Events: Code-Edit wird abgelehnt, Chart-Befehle sind erlaubt
    denied_edit = agent_policy.classify_tool_event(
        {"type": "tool", "name": "edit", "detail": {"path": "site/index.html"}}, tmp_path,
    )
    assert denied_edit["allowed"] is False and denied_edit["code"] == "CODE_PATH_BLOCKED"
    denied_bash = agent_policy.classify_tool_event(
        {"type": "tool", "name": "bash", "detail": {"cmd": "cat serve.py"}}, tmp_path,
    )
    assert denied_bash["allowed"] is False and denied_bash["code"] == "SHELL_BLOCKED"
    allowed_chart = agent_policy.classify_tool_event(
        {"type": "tool", "name": "bash", "detail": {"cmd": allowed_cmd}}, tmp_path,
    )
    assert allowed_chart["allowed"] is True
    assert agent_policy.classify_tool_event({"type": "tool", "name": "getState"}, tmp_path)["allowed"] is True


def test_chat_guard_denies_code_edits_audits_everything_and_allows_chart_actions(tmp_path):
    allowed_cmd = "python3 tools/chartctl.py draw horizontal --point 1766700000000:212.5"

    def script(request):
        yield {"type": "session", "sessionId": "ses_a120000001"}
        yield {"type": "tool", "name": "edit", "status": "running",
               "detail": {"path": "serve.py"}}
        yield {"type": "tool", "name": "edit", "status": "running",
               "detail": {"path": "site/index.html"}}
        yield {"type": "tool", "name": "bash", "status": "running",
               "detail": {"cmd": "cat serve.py"}}
        yield {"type": "tool", "name": "glob", "status": "running"}
        yield {"type": "tool", "name": "bash", "status": "running",
               "detail": {"cmd": allowed_cmd}}
        yield {"type": "tool", "name": "edit", "status": "running",
               "detail": {"path": "pine/my_strategy.pine"}}
        yield {"type": "tool", "name": "getState", "status": "done"}
        yield {"type": "text", "text": "Vorschlag: serve.py Zeile 1 als Text."}
        yield {"type": "done", "status": "ok"}

    adapter = ScriptedAdapter(script)
    service = agent_chat.ChatService(
        tmp_path / "chat", adapter=adapter,
        context_provider=lambda ds: {"datasetId": "ds", "markdown": "# Kontext", "notes": []},
    )
    started = service.start_message(
        "Ändere serve.py und platziere eine Linie", dataset="ds", focus=False,
        permissions={"read": True, "write": True, "execute": True},
    )
    events = wait_job(service, started["jobId"])
    denied = [e for e in events if e["type"] == "permission"]
    assert len(denied) == 4
    assert all(e["permission"]["decision"] == "denied" for e in denied)
    messages = " | ".join(e["message"] for e in denied)
    assert "serve.py" in messages and "site/index.html" in messages
    assert "Glob" in messages or "glob" in messages
    tools = [e["name"] for e in events if e["type"] == "tool"]
    assert tools == ["bash", "edit", "getState"]
    assert any(e["type"] == "permission" and e["permission"]["decision"] == "denied" for e in events)
    prompt = adapter.requests[0]["prompt"]
    assert "Software-Code (serve.py, site/*, tools/*, app/*, tests/, Doku) darf niemals" in prompt
    assert "Chart anpassen" in prompt and "Pine ausführen" in prompt
    assert "nur einen Vorschlag als Text" in prompt

    # Audit-Log protokolliert alle Agentenaktionen inkl. Ablehnungen und erlaubter Chart-Befehle
    audit_path = tmp_path / "chat" / ".rhcharting" / "agent_log.jsonl"
    entries = [json.loads(line) for line in audit_path.read_text(encoding="utf-8").splitlines() if line]
    assert any(e["event"] == "chat.message" for e in entries)
    tool_entries = [e for e in entries if e["event"] == "chat.tool"]
    assert len(tool_entries) == 7
    assert any(e["allowed"] is False and e["code"] == "CODE_PATH_BLOCKED" for e in tool_entries)
    assert any(e["allowed"] is False and e["code"] == "SHELL_BLOCKED" for e in tool_entries)
    assert any(e["allowed"] is True and e["action"] == "shell" for e in tool_entries)
    assert any(e["allowed"] is True and e["resource"] == "pine/my_strategy.pine" for e in tool_entries)
    assert any(e["event"] == "chat.done" for e in entries)

    # „Code ändern“ ist keine erlaubte Berechtigung
    with pytest.raises(agent_chat.ChatError):
        agent_chat.normalize_permissions({"read": True, "code": True})
    info = service.info()
    assert info["agentMode"] == "chart-only"
    assert "pine.run" in info["allowedActions"] and "code.write" not in info["allowedActions"]
    assert info["permissionLabels"] == {
        "read": "Chart lesen", "write": "Chart anpassen", "execute": "Pine ausführen",
    }


def _real_tool_event(tool, state_input, *, status="completed", call_id=None, output=None):
    state = {"status": status, "input": state_input}
    if output is not None:
        state["output"] = output
    part = {"type": "tool", "tool": tool, "state": state}
    if call_id:
        part["callID"] = call_id
    return {"type": "tool", "part": part}


def test_real_opencode_tool_events_are_normalized_and_guarded(tmp_path):
    allowed_cmd = "python3 tools/chartctl.py pine run --name test_sma"
    ev = agent_chat.parse_opencode_event(
        _real_tool_event("shell", {"command": allowed_cmd}, status="running", call_id="call_ok_1")
    )[0]
    assert ev["type"] == "tool" and ev["name"] == "shell" and ev["status"] == "running"
    assert ev["callId"] == "call_ok_1"
    assert ev["command"] == allowed_cmd
    assert isinstance(ev["detail"], str) and allowed_cmd in ev["detail"]
    decision = agent_policy.classify_tool_event(ev, tmp_path)
    assert decision["allowed"] is True and decision["action"] == "shell"
    assert decision["resource"] == allowed_cmd

    bash_ev = agent_chat.parse_opencode_event(
        _real_tool_event("bash", {"cmd": allowed_cmd}, output="ok")
    )[0]
    assert bash_ev["cmd"] == allowed_cmd
    assert agent_policy.classify_tool_event(bash_ev, tmp_path)["allowed"] is True

    read_ev = agent_chat.parse_opencode_event(
        _real_tool_event("read", {"path": "pine/demo.pine"})
    )[0]
    assert read_ev["path"] == "pine/demo.pine"
    assert agent_policy.classify_tool_event(read_ev, tmp_path)["allowed"] is True
    denied_read = agent_chat.parse_opencode_event(
        _real_tool_event("read", {"path": "serve.py"})
    )[0]
    assert agent_policy.classify_tool_event(denied_read, tmp_path)["code"] == "CODE_PATH_BLOCKED"

    write_ev = agent_chat.parse_opencode_event(
        _real_tool_event("write", {"path": "pine/demo.pine"})
    )[0]
    assert write_ev["path"] == "pine/demo.pine"
    assert agent_policy.classify_tool_event(write_ev, tmp_path)["allowed"] is True
    denied_write = agent_chat.parse_opencode_event(
        _real_tool_event("write", {"path": "site/index.html"})
    )[0]
    assert agent_policy.classify_tool_event(denied_write, tmp_path)["code"] == "CODE_PATH_BLOCKED"

    for bad_cmd in ("rm -rf pine", "python3 -c \"print(1)\"",
                    "python3 tools/chartctl.py status; rm -rf pine",
                    "python3 tools/chartctl.py status > out.txt"):
        bad_ev = agent_chat.parse_opencode_event(
            _real_tool_event("shell", {"command": bad_cmd})
        )[0]
        decision = agent_policy.classify_tool_event(bad_ev, tmp_path)
        assert decision["allowed"] is False and decision["code"] == "SHELL_BLOCKED", bad_cmd

    empty_ev = agent_chat.parse_opencode_event(_real_tool_event("shell", {}))[0]
    empty_decision = agent_policy.classify_tool_event(empty_ev, tmp_path)
    assert empty_decision["allowed"] is False and empty_decision["code"] == "SHELL_BLOCKED"
    assert "Leerer oder ungültiger Shell-Befehl" in empty_decision["reason"]

    summary_ev = agent_chat.parse_opencode_event({
        "type": "tool",
        "part": {"type": "tool", "tool": "shell",
                 "state": {"status": "completed", "summary": "Lauf beendet"}},
    })[0]
    assert summary_ev["detail"] == "Lauf beendet"


def test_chat_job_with_real_shell_events_stays_done_without_permission_error(tmp_path):
    allowed_cmd = "python3 tools/chartctl.py pine run --name test_sma"

    def script(request):
        yield {"type": "session", "sessionId": "ses_a160000001"}
        for st in ("running", "completed"):
            for ev in agent_chat.parse_opencode_event(
                _real_tool_event("shell", {"command": allowed_cmd}, status=st,
                                 call_id="call_pine_1", output="ok")
            ):
                yield ev
        for ev in agent_chat.parse_opencode_event(
            {"type": "text", "part": {"type": "text", "text": "Pine-Lauf erfolgreich."}}
        ):
            yield ev
        yield {"type": "done", "status": "done"}

    adapter = ScriptedAdapter(script)
    service = agent_chat.ChatService(
        tmp_path / "chat", adapter=adapter,
        context_provider=lambda ds: {"datasetId": "ds", "markdown": "# Kontext", "notes": []},
    )
    started = service.start_message(
        "Führe pine run test_sma aus", dataset="ds", focus=False,
        permissions={"read": True, "write": True, "execute": True},
    )
    events = wait_job(service, started["jobId"])
    assert not any(e["type"] == "permission" for e in events)
    tools = [e for e in events if e["type"] == "tool"]
    assert [e["name"] for e in tools] == ["shell", "shell"]
    assert [e["status"] for e in tools] == ["running", "completed"]
    assert events[-1]["type"] == "done" and events[-1]["status"] == "done"
    history = service.history(50)
    assert not any(h["role"] == "permission" for h in history)
    assistant = [h for h in history if h["role"] == "assistant"][-1]
    assert assistant["status"] == "done"

    audit_path = tmp_path / "chat" / ".rhcharting" / "agent_log.jsonl"
    entries = [json.loads(line) for line in audit_path.read_text(encoding="utf-8").splitlines() if line]
    tool_entries = [e for e in entries if e["event"] == "chat.tool"]
    assert len(tool_entries) == 2
    assert all(e["allowed"] is True and e["resource"] == allowed_cmd for e in tool_entries)
    assert any(e["event"] == "chat.done" and e["status"] == "done" for e in entries)


def test_repeated_status_events_of_denied_call_do_not_repeat_permission_error(tmp_path):
    def script(request):
        yield {"type": "session", "sessionId": "ses_a160000002"}
        for st in ("running", "completed"):
            for ev in agent_chat.parse_opencode_event(
                _real_tool_event("shell", {"command": "rm -rf pine"}, status=st,
                                 call_id="call_bad_1", output="blocked")
            ):
                yield ev
        for ev in agent_chat.parse_opencode_event(
            {"type": "text", "part": {"type": "text", "text": "Befehl war gesperrt."}}
        ):
            yield ev

    service = agent_chat.ChatService(
        tmp_path / "chat", adapter=ScriptedAdapter(script),
        context_provider=lambda ds: {"datasetId": "ds", "markdown": "# Kontext", "notes": []},
    )
    started = service.start_message("Lösche pine", dataset="ds", permissions={"execute": True})
    events = wait_job(service, started["jobId"])
    permission_events = [e for e in events if e["type"] == "permission"]
    assert len(permission_events) == 1
    assert permission_events[0]["permission"]["code"] == "SHELL_BLOCKED"
    assert events[-1]["status"] == "permission_required"
    history = service.history(50)
    assert [h["role"] for h in history].count("permission") == 1


def test_agent_mode_permission_labels_visible_without_code_option():
    for rel in ("site/index.html", "site/chat.html"):
        html = (ROOT / rel).read_text(encoding="utf-8")
        assert "Chart lesen" in html and "Chart anpassen" in html and "Pine ausführen" in html
        assert "Code ändern" not in html
        assert "kein Software-Code" in html


def test_a19_data_access_via_chartctl_allowed_code_and_secrets_still_blocked(tmp_path):
    # A12-Grenzen bleiben, Datenzugriff (lesend) ist über chartctl data erlaubt
    for action in ("chart.context", "chart.data.read"):
        assert agent_policy.is_allowed_action(action) is True
    data_cmd = "python3 tools/chartctl.py data bars --dataset alpaca-stock_test_5m --mark 1 --limit 20"
    assert agent_policy.check_shell_command(data_cmd)["allowed"] is True
    assert agent_policy.classify_tool_event(
        {"type": "tool", "name": "data", "detail": {"resource": "bars"}}, tmp_path,
    )["allowed"] is True
    for blocked in (
        {"type": "tool", "name": "read", "detail": {"path": "serve.py"}},
        {"type": "tool", "name": "read", "detail": {"path": ".rhcharting/agent_token"}},
        {"type": "tool", "name": "read", "detail": {"path": ".env"}},
        {"type": "tool", "name": "bash", "detail": {"cmd": "cat results/x/summary.json"}},
        {"type": "tool", "name": "bash", "detail": {"cmd": data_cmd + "; cat serve.py"}},
    ):
        assert agent_policy.classify_tool_event(blocked, tmp_path)["allowed"] is False

    def script(request):
        yield {"type": "session", "sessionId": "ses_a190000001"}
        for st in ("running", "completed"):
            for ev in agent_chat.parse_opencode_event(
                _real_tool_event("shell", {"command": data_cmd}, status=st,
                                 call_id="call_data_1", output='{"ok": true}')
            ):
                yield ev
        for ev in agent_chat.parse_opencode_event(
            _real_tool_event("read", {"path": "serve.py"}, status="completed", call_id="call_bad_2")
        ):
            yield ev
        for ev in agent_chat.parse_opencode_event(
            {"type": "text", "part": {"type": "text", "text": "Daten geladen, Code gesperrt."}}
        ):
            yield ev
        yield {"type": "done", "status": "done"}

    adapter = ScriptedAdapter(script)
    service = agent_chat.ChatService(
        tmp_path / "chat-a19", adapter=adapter,
        context_provider=lambda ds: {"datasetId": ds, "markdown": "# Kontext", "notes": []},
    )
    started = service.start_message(
        "Analysiere #1", dataset="ds", permissions={"read": True, "write": False, "execute": False},
    )
    events = wait_job(service, started["jobId"])
    permission_events = [e for e in events if e["type"] == "permission"]
    assert len(permission_events) == 1
    assert permission_events[0]["permission"]["code"] == "CODE_PATH_BLOCKED"
    tool_entries = [
        e for e in events if e["type"] == "tool" and e.get("name") == "shell"
    ]
    assert [e["status"] for e in tool_entries] == ["running", "completed"]

    audit_path = tmp_path / "chat-a19" / ".rhcharting" / "agent_log.jsonl"
    entries = [json.loads(line) for line in audit_path.read_text(encoding="utf-8").splitlines() if line]
    shell_audit = [e for e in entries if e.get("event") == "chat.tool" and e.get("tool") == "shell"]
    assert len(shell_audit) == 2
    assert all(e["allowed"] is True and e["resource"] == data_cmd for e in shell_audit)
    assert any(e.get("allowed") is False and e.get("code") == "CODE_PATH_BLOCKED" for e in entries)
    prompt = adapter.requests[0]["prompt"]
    assert "chartctl.py data bars" in prompt and "Daten-Tools (tool-first)" in prompt
    assert "Lesender Datenzugriff" in prompt
    assert "'#N'" in prompt or "#N" in prompt
