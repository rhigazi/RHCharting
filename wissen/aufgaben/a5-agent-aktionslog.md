---
type: Task
title: "A5: Agent-Aktionslog, Undo und Bestätigungen"
description: Sichtbare Historie aller Agent-Aktionen, Undo für Zeichnungen/Indikatoren und Bestätigung destruktiver Schritte.
task_status: zur Abnahme
phase: Abnahme
priority: mittel
assigned_to: ai
user_story: /projekt/user-stories/us-1-gemeinsam-am-chart.md
feature: /features/agent-aktionslog.md
freigabe: true
---

# Ziel

Der Mensch behält die Kontrolle: Jede Agent-Aktion ist nachvollziehbar, rücknehmbar (wo
sinnvoll) und destruktive Schritte brauchen eine Bestätigung.

# Akzeptanzkriterien

- Agent-Befehle werden mit Zeit, Befehl, Ergebnis und betroffenen Objekten protokolliert
  (Datei und/oder UI-Panel).
- Zeichnungs- und Indikatoränderungen des Agenten lassen sich per Undo zurücknehmen.
- Destruktive Befehle (löschen, State zurücksetzen, Daten neu bauen) sind ohne Bestätigung oder
  explizit aktivierten Modus gesperrt.
- Tests für Log-Persistenz, Undo-Roundtrip und Sperrregeln.

# Testfälle (TDD)

- Unit: Befehl schlägt fehl → Log-Eintrag mit Fehler, kein Undo-Eintrag.
- Integration: `drawLine` → Undo entfernt genau die angelegte Zeichnung.
- Unit: destruktiver Befehl im Standardmodus wird mit `CONFIRMATION_REQUIRED` abgelehnt.

# Kontext

- Baut auf [A1](/aufgaben/a1-live-chart-bridge.md) auf; sinnvoll zusammen mit
  [A2](/aufgaben/a2-plugin-befehle.md) und [A3](/aufgaben/a3-pine-strategie-loop.md).
- Bestehende Persistenz: `state/<dataset>.json`, `/api/state/<dataset>`.

# Betroffene Dateien

- `serve.py`
- `site/index.html`
- `tools/chartctl.py`
- `tests/test_agent_audit.py` (neu)

# Ergebnisse

- **2026-12-26 (PM):** Umgesetzt: Agent-Aktionslog als JSONL unter `.rhcharting/agent_log.jsonl` (`AgentBridge.log_entry/read_log`, `GET /api/agent/log`, CLI `chartctl log --limit N`), destruktive Befehle benötigen `confirm: true` bzw. CLI `--confirm` (Bypass nur `RH_AGENT_ALLOW_DESTRUCTIVE=1`; Fehler `CONFIRMATION_REQUIRED`, HTTP 409), Undo-Controller `site/agent-actions.mjs` (Snapshots für `drawLine`/`removeDrawing`/`placePosition`/`addIndicator`/`removeIndicator`/`updateIndicator`, max. 20 Einträge) mit `rh.agent.undo`/`rh.agent.history` in `site/index.html`, Read-only- und Fehlerbehandlung. Tests: 25 passed inkl. Log-Persistenz, Bestätigungs-Gate, API-Endpunkt, Undo-Roundtrip und Stack-Limit; Doku in `README.md`. Status: zur Abnahme.
