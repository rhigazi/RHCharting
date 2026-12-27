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


def test_agent_mode_permission_labels_visible_without_code_option():
    for rel in ("site/index.html", "site/chat.html"):
        html = (ROOT / rel).read_text(encoding="utf-8")
        assert "Chart lesen" in html and "Chart anpassen" in html and "Pine ausführen" in html
        assert "Code ändern" not in html
        assert "kein Software-Code" in html
