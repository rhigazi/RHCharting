#!/usr/bin/env python3
"""Server-seitige A12-Allowlist für ACP-Permission-Requests (A21).

Liest einen JSON-Request von stdin und gibt eine Entscheidung als JSON aus.
Wird vom Node-Bridge-Prozess (`acpx_bridge.mjs`) aufgerufen, damit die
Rechteprüfung zentral in `agent_policy.py` bleibt.
"""

from __future__ import annotations

import json
import os
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

import agent_policy  # noqa: E402


def main():
    try:
        raw = sys.stdin.read()
        data = json.loads(raw) if raw.strip() else {}
        if not isinstance(data, dict):
            data = {}
        base_dir = data.get("baseDir") or ROOT
        permissions = data.get("permissions") if isinstance(data.get("permissions"), dict) else None
        tool_call = data.get("toolCall") if isinstance(data.get("toolCall"), dict) else {}
        decision = agent_policy.classify_acp_tool_call(tool_call, base_dir, permissions=permissions)
        print(json.dumps(decision, ensure_ascii=False))
        return 0
    except Exception:
        fallback = {
            "allowed": False,
            "action": "tool",
            "resource": None,
            "code": "PERMISSION_DENIED",
            "reason": "Permission-Prüfung fehlgeschlagen (fail-closed)",
        }
        print(json.dumps(fallback, ensure_ascii=False))
        return 0


if __name__ == "__main__":
    raise SystemExit(main())
