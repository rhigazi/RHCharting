---
type: Feature Overview
title: Features-Überblick
description: Zeigt für jedes Feature, ob es umgesetzt ist oder noch offen, mit Verweis auf die zugehörigen Aufgaben.
tags: [features, steuerung]
---

# Statuswerte

`offen` · `in Umsetzung` · `umgesetzt` · `pausiert`

# Regeln

* Jeder Eintrag verlinkt auf seine Feature-Datei unter `/features/` und auf die zugehörigen Aufgaben unter `/aufgaben/`.
* Jeder Feature-Eintrag trägt eine Priorität (`hoch`/`mittel`/`niedrig`); die Planung leitet daraus Reihenfolge und Meilensteine ab.
* Zu jedem offenen Punkt müssen die Aufgaben so dokumentiert sein, dass sie eigenständig abgearbeitet werden können (siehe [Phasenmodell](/projekt/phasen.md)).
* Jede Umsetzung wird hier eingetragen und ins [Projekt-Log](/log.md) protokolliert.

# Offene Features

- **hoch** — [Agent-Live-Bridge](/features/agent-live-bridge.md) (`offen`) — [A1: Live-Chart-Bridge und chartctl](/aufgaben/a1-live-chart-bridge.md)
- **hoch** — [Plugin-Befehle für Agenten](/features/plugin-commands.md) (`offen`) — [A2: Plugin-Befehle (rh.*)](/aufgaben/a2-plugin-befehle.md)
- **hoch** — [Pine-Strategie-Loop](/features/pine-strategie-loop.md) (`offen`) — [A3: Pine-Strategie-Loop für den aktiven Datensatz](/aufgaben/a3-pine-strategie-loop.md)
- **mittel** — [Eingebetteter Agent-Dialog](/features/agent-chat-dialog.md) (`offen`) — [A4: Eingebetteter Dialog](/aufgaben/a4-eingebetteter-dialog.md)
- **mittel** — [Agent-Aktionslog und Undo](/features/agent-aktionslog.md) (`offen`) — [A5: Agent-Aktionslog, Undo und Bestätigungen](/aufgaben/a5-agent-aktionslog.md)

# Umgesetzte Features

- **hoch** — [PM-Wissensbasis](/features/pm-wissensbasis.md) (`umgesetzt`) — OKF-Bundle, PM-App und Projektregeln integriert (keine Aufgabe, Projektleitung)
