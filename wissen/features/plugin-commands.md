---
type: Feature
title: Plugin-Befehle für Agenten
description: Einheitliche Agent-Befehle für die RHCharting-eigenen Lumen-Plugins (Volume Profile, Global Lines, RSI Lines, 50%-Level, Fib, Bar-Count).
status: in Umsetzung
priority: hoch
tags: [feature, agent, plugins]
---

# Ziel

Der Agent erhält Zugriff auf **alle** Zeichen- und Analysefunktionen des Tools, auch auf die
eigenen Plugins, die nicht Teil des Lumen-Kerns sind.

# Aufgaben

- [A2: Plugin-Befehle (rh.*)](/aufgaben/a2-plugin-befehle.md)

# Akzeptanz

- Plugin-Zustände sind lesbar und über `rh.*`-Befehle änderbar.
- Befehle sind über `chartctl` erreichbar und im Aktivitätslog sichtbar.
- Tests decken Lesen/Schreiben je Plugin ab.

# Verwandt

- [US-1: Gemeinsam am Chart arbeiten](/projekt/user-stories/us-1-gemeinsam-am-chart.md)
- [Agent-Live-Bridge](/features/agent-live-bridge.md)
