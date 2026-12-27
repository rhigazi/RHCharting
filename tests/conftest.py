"""Gemeinsame Test-Isolation (A18).

Tests dürfen keine Einträge in das Produktions-Auditlog im Repo schreiben.
"""

from __future__ import annotations

import pytest


@pytest.fixture(autouse=True)
def isolate_agent_log(tmp_path, monkeypatch):
    monkeypatch.setenv("RH_AGENT_LOG_FILE", str(tmp_path / "agent_log.jsonl"))
    monkeypatch.setenv("RH_CHAT_CONFIG", str(tmp_path / "chat_config.json"))
    monkeypatch.delenv("RH_CHAT_TIMEOUT", raising=False)
    return tmp_path / "agent_log.jsonl"
