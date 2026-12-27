---
type: Feature
title: Pine-Strategie-Loop
description: Agent schreibt Pine-Skripte, lässt sie mit openpinescript für den aktiven Datensatz backtesten und spielt Plots/Trades zurück in den laufenden Chart.
status: in Umsetzung
priority: hoch
tags: [feature, agent, pine, backtest]
---

# Ziel

Strategien entstehen im gemeinsamen Dialog: Pine-Code wird sofort testbar, Ergebnisse landen
ohne manuellen Umbau im Chart — ohne Verlust bestehender Zeichnungen.

# Aufgaben

- [A3: Pine-Strategie-Loop für den aktiven Datensatz](/aufgaben/a3-pine-strategie-loop.md)
- [A22: Pine-Studio-Dialog – Pine-Skripte auswählen, bearbeiten, testen und Sweep starten](/aufgaben/a22-pine-studio-dialog.md)

# Akzeptanz

- Pine-Quelle wird nach `pine/` geschrieben und für den aktiven Datensatz (Symbol + Timeframe)
  ausgeführt.
- `results/` und das passende Dataset werden aktualisiert; Fehler gehen strukturiert an den
  Agenten zurück.
- Der Browser lädt Bars/Plots/Trades neu, Zeichnungen und Workspace bleiben erhalten.

# Verwandt

- [US-2: Strategie im Dialog entwickeln und prüfen](/projekt/user-stories/us-2-strategie-im-dialog.md)
- [Agent-Live-Bridge](/features/agent-live-bridge.md)
