---
type: User Story
title: "US-1: Gemeinsam am Chart arbeiten"
description: Projektleitung und Agent sehen denselben Chart-Zustand und können ihn gemeinsam live verändern.
story_status: offen
priority: hoch
---

# Story

Als Projektleitung möchte ich, dass der Agent den aktuellen Chart sehen und alle Zeichen- und
Analysefunktionen steuern kann, damit wir gemeinsam live am Chart arbeiten können.

# Akzeptanzkriterien

- Der Agent kann Chart-State (Daten, Zeichnungen, Indikatoren, Ausschnitt) abrufen und
  Screenshots ansehen.
- Der Agent kann Zeichnungen anlegen/entfernen, Indikatoren hinzufügen/ändern/entfernen,
  Zeitrahmen/Ausschnitt setzen und die Optik ändern; Aktionen erscheinen sofort beim Menschen.
- Auch die RHCharting-Plugins (Volume Profile, Global Lines, RSI Lines, 50%-Level, Fib,
  Bar-Count) sind über Agent-Befehle les- und schreibbar.
- Ein Schreibschutz-/Bestätigungsmodus schützt vor ungewollten Änderungen.
- Agent-Aktionen sind nachvollziehbar protokolliert.

# Technische Hinweise

- Architektur und Befehlsliste: [Technische Spec](/projekt/technische-spec.md)
- Aufgaben: [A1](/aufgaben/a1-live-chart-bridge.md), [A2](/aufgaben/a2-plugin-befehle.md),
  [A5](/aufgaben/a5-agent-aktionslog.md)
