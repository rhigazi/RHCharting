---
type: Task
title: "A16: Fehlalarm „Leerer oder ungültiger Shell-Befehl“ im Agentenmodus beheben"
description: "OpenCode-Tool-Events für Shell-Befehle werden falsch normalisiert und vom A12-Guard als Permission-Fehler abgelehnt, obwohl der Agent erlaubte chartctl-Befehle erfolgreich ausführt. Normalisierung/Guard korrigieren, echte Sperren erhalten."
task_status: zur Abnahme
phase: Abnahme
priority: hoch
assigned_to: ai
user_story: /projekt/user-stories/us-3-eingebetteter-dialog.md
feature: /features/agent-chat-dialog.md
freigabe: true
---

# Ziel

Im Agenten-Chat erscheinen bei erfolgreichen erlaubten Befehlen (z. B. `chartctl pine run`)
gelbe Permission-Fehler „Leerer oder ungültiger Shell-Befehl“, und der Verlauf/Job wird als
`permission_required` markiert. Ursache ist die Tool-Event-Normalisierung: Der Adapter liest
den Tool-Input nicht aus `part.state`, sodass der A12-Guard ein leeres `shell`-Event sieht.
Die Normalisierung und der Guard müssen den erlaubten Befehl erkennen; echte Verstöße gegen
die Rechtegrenzen (A12) bleiben fail-closed gesperrt.

# Akzeptanzkriterien

- **Korrekte Tool-Event-Normalisierung:** `parse_opencode_event` in `agent_chat.py` übernimmt bei
  Tool-Events den Input aus `part.state.input` (inkl. `command`/`cmd`/`path`) sowie
  `part.state.output`/`part.state.summary`; das UI-`detail` bleibt gekürzt, der Guard erhält
  aber strukturierte Felder (`command`, `cmd`, `path`, `input`) statt `None`.
- **Keine Fehlalarme:** Ein `shell`-Event für einen erlaubten Befehl
  `python3 tools/chartctl.py …` wird als `allowed: true` klassifiziert, erzeugt **keinen**
  Permission-Eintrag im Chat und keinen `permission_required`-Status; das Audit-Log enthält den
  Befehl mit `allowed: true`. Status-Updates/running/completed-Events desselben Tool-Calls
  führen nicht zu wiederholten Ablehnungen.
- **Echte Sperren bleiben:** Nicht-chartctl-Shell-Befehle (`rm`, `python3 -c …`, Metazeichen,
  Umleitungen), Code-Pfade (`serve.py`, `site/*`, `tools/*`, …), Secret-/Token-Dateien und
  generische Tools bleiben unverändert gesperrt (`SHELL_BLOCKED`/`CODE_PATH_BLOCKED`/…); ein
  wirklich leerer/ungültiger Shell-Befehl wird weiter abgelehnt.
- **Sauberer Verlauf/Status:** Der Chatverlauf zeigt bei erlaubten Läufen nur den normalen
  Tool-Status; die Abschlussantwort hat den Status `done` (nicht fälschlich
  `permission_required`), sofern kein echter Verstoß vorlag.
- Tests: Fixture-OpenCode-Events im realen Shape (`type: tool`, `part.state.input.command`)
  für `shell`/`bash`/`read`/`write`; erlaubter chartctl-Aufruf → allowed, kein
  Permission-Event; verbotene Befehle/Pfade → denied; End-to-End-Job mit Fake-Stream ohne
  `permission_required`; bestehende A12-Tests (`tests/test_agent_permissions.py`) bleiben grün.

# Prüfplan

- Unit: `parse_opencode_event` liefert für `part.state.input.command` ein Event mit erkennbarem
  `command`; `classify_tool_event` erlaubt `python3 tools/chartctl.py pine run …`.
- Unit: `rm -rf`, `python3 -c`, `chartctl` mit `;`/`>` → weiter `SHELL_BLOCKED`.
- Integration: Chat-Job mit Fake-Stream (erlaubtes `shell`-Event + Textantwort) → kein
  Permission-Event, Antwortstatus `done`, Audit `allowed: true` mit Befehl.
- Manuell: Im Chat „Führe pine run … aus“ → Erfolgsantwort ohne gelbe
  „Leerer oder ungültiger Shell-Befehl“-Meldung.

# Kontext

- Praxisbericht 2026-12-27: Nach A12/A14 zeigte der Chat nach einem erfolgreichen
  `pine run` mehrfach `BERECHTIGUNG Leerer oder ungültiger Shell-Befehl`; im
  `.rhcharting/agent_log.jsonl` stehen `chat.tool`-Einträge mit `tool: shell`,
  `toolStatus: completed`, `allowed: false`, `resource: ""`, obwohl `pine.run` durchlief.
- Ursache: `parse_opencode_event` liest `detail = part.get("input") or part.get("output") or
  part.get("summary")`; OpenCode legt den Tool-Input jedoch unter `part.state.input` ab.
  Dadurch erhält `classify_tool_event` ein leeres `shell`-Event → `check_shell_command("")`
  → `SHELL_BLOCKED`.
- Betrifft [A12](/aufgaben/a12-agentenmodus-rechte.md) (Guard/Allowlist) und
  [A4](/aufgaben/a4-eingebetteter-dialog.md) (Event-Normalisierung/Jobstatus); A15-Löschen ist
  davon unabhängig.

# Betroffene Dateien

- `agent_chat.py`
- `agent_policy.py`
- `tests/test_agent_permissions.py` / `tests/test_agent_chat.py` (erweitern)

# Ergebnisse

- `parse_opencode_event` liest Tool-Input/-Output/-Summary aus `part.state` (mit Fallback auf
  bisherige `part`-Felder) und reicht `callId`, `command`/`cmd`/`path` sowie `input` strukturiert
  an den Guard weiter; `detail` bleibt gekürzt.
- `agent_policy._extract_fields` übernimmt strukturierte `input`-Felder des Events; die
  Chartctl-Allowlist und alle echten Sperren (`SHELL_BLOCKED`, `CODE_PATH_BLOCKED`,
  `SECRET_BLOCKED`, `TOOL_BLOCKED`) bleiben unverändert fail-closed.
- `ChatService._run_job` cached Tool-Entscheidungen je `callId`, sodass running/completed-Events
  desselben Aufrufs keine wiederholten Permission-Fehler erzeugen.
- Tests erweitert (`tests/test_agent_permissions.py`): reale OpenCode-Shapes für
  `shell`/`bash`/`read`/`write`, erlaubte/verbotene Befehle und Pfade, End-to-End-Job ohne
  Fehlalarm mit `done`-Status und Audit `allowed: true`, Dedupe bei gesperrtem Call;
  `python3 -m pytest tests/ -q` → 89 passed.
- Live-/Smoke-Check: Integration über Fake-Stream im realen Event-Shape; kein echter
  OpenCode-CLI-Lauf im Test.
