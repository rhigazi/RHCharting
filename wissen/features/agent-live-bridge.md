---
type: Feature
title: Agent-Live-Bridge
description: Dauerhafter Kanal zwischen OpenCode, serve.py und Browser, über den der Agent Chart-Zustand liest, Screenshots anfordert und Chart-Befehle sendet.
status: in Umsetzung
priority: hoch
tags: [feature, agent, bridge]
---

# Ziel

Der Agent kann den laufenden Chart lesen (State, Screenshot) und steuern (Zeichnungen,
Indikatoren, Ausschnitt, Zeitrahmen) — Änderungen erscheinen sofort beim Menschen.

# Aufgaben

- [A1: Live-Chart-Bridge und chartctl](/aufgaben/a1-live-chart-bridge.md)

# Akzeptanz

- Browser verbindet sich mit `serve.py` über einen dauerhaften Ereignisstrom.
- Lumen-`agentBridge` ist aktiv und Befehle laufen über den validierten Executor.
- `chartctl` bietet State, Screenshot, Range, Draw und Indicator; Schreibschutz vorhanden.
- Tests (Unit + Integration) und Doku sind aktualisiert.

# Verwandt

- [US-1: Gemeinsam am Chart arbeiten](/projekt/user-stories/us-1-gemeinsam-am-chart.md)
- [Technische Spec](/projekt/technische-spec.md)
