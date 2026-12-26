---
type: User Story
title: "US-5: Strategievergleich und Parameter-Sweep"
description: Der Agent vergleicht mehrere Strategie-Varianten oder Parameter und stellt die beste im Chart dar.
story_status: offen
priority: mittel
---

# Story

Als Projektleitung möchte ich mehrere Varianten einer Strategie im Dialog gegeneinander testen
lassen, damit ich schnell eine belastbare Parameterwahl treffen kann.

# Akzeptanzkriterien

- Der Agent kann ein Parameter-Grid definieren und einen begrenzten Sweep auf dem aktiven
  Datensatz ausführen.
- Ergebnisse werden mit Kennzahlen (u. a. Rendite, Drawdown, Trades, Winrate) verglichen.
- Die beste Variante kann direkt in den Chart geladen werden.
- Fehler einzelner Läufe blockieren den Gesamtvergleich nicht und werden gemeldet.

# Technische Hinweise

- Baut auf [A3: Pine-Strategie-Loop](/aufgaben/a3-pine-strategie-loop.md) auf.
- Aufgabe: [A7: Strategie-Vergleich und Parameter-Sweep](/aufgaben/a7-strategie-vergleich-sweep.md)
