---
type: Task
title: "A18: Tests von Produktions-Auditlog und Chatdaten trennen"
description: "Testläufe schreiben über AgentBridge(ROOT)/serve.Handler Command-, Screen-, Pine- und Timeout-Einträge in das echte `.rhcharting/agent_log.jsonl` und verrauschen die Fehlerdiagnose. Tests müssen in temporäre Pfade loggen."
task_status: zur Abnahme
phase: Abnahme
priority: mittel
assigned_to: ai
user_story: /projekt/user-stories/us-3-eingebetteter-dialog.md
feature: /features/agent-chat-dialog.md
freigabe: true
---

# Ziel

Die Fehleranalyse des Agentenchats wurde durch Testeinträge im echten Auditlog verrauscht:
Viele Tests instanziieren `AgentBridge(ROOT, …)` bzw. nutzen `serve.Handler` mit
`serve.ROOT`, wodurch `command`-/`screen`-/`pine`-Einträge und absichtliche Timeouts aus
`pytest` in `.rhcharting/agent_log.jsonl` landen. Testläufe dürfen keine Produktions-Logs oder
Chatdateien im Repo verändern; die Diagnose soll nur echte Laufzeitereignisse enthalten.

# Akzeptanzkriterien

- **Keine Schreibzugriffe im Test:** `python3 -m pytest tests/ -q` verändert weder
  `.rhcharting/agent_log.jsonl` noch `.rhcharting/chat_history.json` /
  `.rhcharting/chat_session.json` (Größe/Inhalt bleiben unverändert).
- **Isolierte Bridge-/Handler-Tests:** Test-Hilfen (`RunningServer`, Fixtures) verwenden
  explizit temporäre Log-/Datenpfade (z. B. `AgentBridge(ROOT, log_path=tmp_path / ...)` bzw.
  `RH_AGENT_LOG_FILE` via `monkeypatch`) oder ein temporäres Basisverzeichnis, ohne die
  Produktionspfade zu berühren.
- **Produktionsverhalten unverändert:** Im normalen Betrieb schreibt `AgentBridge` weiterhin
  standardmäßig nach `.rhcharting/agent_log.jsonl` mit denselben Feldern; `ChatService` nutzt
  weiterhin seinen konfigurierbaren Audit-Pfad.
- **Regressionsschutz:** Ein Test oder Fixture-Guard stellt sicher, dass während der Tests
  nicht versehentlich in das Repo-`.rhcharting/` geschrieben wird.
- Bestehende Tests (`tests/`) bleiben grün.

# Prüfplan

- Vor/nach `python3 -m pytest tests/ -q` Hash/Größe der genannten `.rhcharting/`-Dateien
  vergleichen → unverändert.
- Gezielter Test: Bridge-Test mit Timeout schreibt seinen `TIMEOUT`-Eintrag in `tmp_path`,
  nicht in den Repo-Log.
- Produktions-Smoke: ein echter `chartctl`-Aufruf/log-Eintrag landet weiterhin im
  Standardpfad.

# Kontext

- Befund `.rhcharting/agent_log.jsonl` (Stand 06:11 UTC): 236 `command`-, 36 `screen`- und
  29 `pine`-Einträge; darunter 83 absichtliche Test-Timeouts (`getState`/`screenshot`) und
  Testaufrufe mit `/tmp/pytest-of-root/...`-Pfaden. Sie stammen aus Testläufen um 03:22–06:03
  UTC, nicht aus dem Nutzer-Chat.
- Ursache: `AgentBridge.__init__` akzeptiert bereits `log_path`, aber Tests übergeben
  `AgentBridge(ROOT, …)` ohne `log_path`; `_log_file()` fällt dann auf
  `<base_dir>/.rhcharting/agent_log.jsonl` zurück (bzw. `RH_AGENT_LOG_FILE`).
- Betroffen sind mehrere Tests mit `functools.partial(serve.Handler, directory=str(serve.ROOT))`
  und `AgentBridge(ROOT, …)`.

# Betroffene Dateien

- `tests/test_agent_bridge.py`
- `tests/test_agent_chat.py`
- `tests/test_agent_context.py`
- `tests/test_chat_popout.py`
- `tests/test_chat_clear.py`
- `tests/test_focus_context.py`
- `tests/test_focus_marks.py`
- `tests/test_pine_sweep.py`
- `tests/test_screener.py`
- ggf. `tests/conftest.py` (gemeinsamer Guard/Helper)

# Ergebnisse

- `tests/conftest.py` mit autouse-Fixture: setzt `RH_AGENT_LOG_FILE` pro Test auf einen
  temporären Pfad, sodass `AgentBridge`-Logs aus Tests nicht mehr im Repo landen.
- Tests in `tests/test_agent_bridge.py`: Bridge mit `ROOT` schreibt unter Testisolation in
  `tmp_path` und lässt `.rhcharting/agent_log.jsonl` unverändert; Default-Logpfad im normalen
  Basisverzeichnis bleibt `<base_dir>/.rhcharting/agent_log.jsonl`.
- Verifikation: Vor/nach `python3 -m pytest tests/ -q` (94 passed) hatten
  `.rhcharting/agent_log.jsonl`, `chat_history.json` und `chat_session.json` identische Größe
  und SHA-256-Summe.
