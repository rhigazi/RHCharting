---
type: User Story
title: "US-2: Strategie im Dialog entwickeln und prüfen"
description: Strategie-Ideen werden im Chat besprochen und der Agent setzt sie sofort als Pine-Strategie mit Backtest im Chart um.
story_status: offen
priority: hoch
---

# Story

Als Projektleitung möchte ich eine Strategie im Dialog mit dem Agenten diskutieren und sofort
als Pine-Skript umsetzen und backtesten lassen, damit ich Ergebnisse direkt im Chart prüfen kann.

# Akzeptanzkriterien

- Der Agent kann Pine-Skripte für den aktiven Datensatz (Symbol + Timeframe) schreiben und mit
  `openpinescript` ausführen.
- Plots und Trades des Backtests erscheinen im laufenden Chart, ohne dass Zeichnungen oder
  Workspace-Zustand verloren gehen.
- Fehler aus Kompilierung/Backtest kommen strukturiert beim Agenten an, sodass er sie beheben
  und erneut testen kann.
- Die Ergebnisse (Summary/Trades) sind für den Agenten und im Chart abrufbar.

# Technische Hinweise

- Bestehende Pipeline: `pine/*.pine`, `results/<strategie>/`, `build_data.py`, `batch_stocks.py`.
- Aufgabe: [A3: Pine-Strategie-Loop](/aufgaben/a3-pine-strategie-loop.md)
