---
type: Task
title: "A5: Agent-Aktionslog, Undo und Bestätigungen"
description: Sichtbare Historie aller Agent-Aktionen, Undo für Zeichnungen/Indikatoren und Bestätigung destruktiver Schritte.
task_status: offen
phase: 1 Konzept
priority: mittel
assigned_to: ai
user_story: /projekt/user-stories/us-1-gemeinsam-am-chart.md
feature: /features/agent-aktionslog.md
freigabe: false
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

*Noch keine.*
