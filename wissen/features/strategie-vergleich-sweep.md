---
type: Feature
title: Strategie-Vergleich & Parameter-Sweep
description: Der Agent testet mehrere Pine-Varianten oder Parameterkombinationen auf dem aktiven Datensatz, vergleicht Kennzahlen und lädt die beste Variante in den Chart.
status: in Umsetzung
priority: mittel
tags: [feature, agent, backtest, pine, sweep]
---

# Ziel

Strategie-Ideen nicht nur einzeln backtesten, sondern systematisch vergleichen: Der Agent führt
einen begrenzten Parameter-Sweep aus, erhält eine Vergleichstabelle (Rendite, Drawdown, Trades,
Winrate) und kann die beste Variante direkt im Chart anzeigen.

# Aufgaben

- [A7: Strategie-Vergleich und Parameter-Sweep](/aufgaben/a7-strategie-vergleich-sweep.md)

# Akzeptanz

- Sweep-Konfiguration (Parameter-Grid, Obergrenze) wird validiert; Ergebnisse werden gespeichert.
- Vergleichstabelle als JSON und als Chart-/UI-Ansicht verfügbar.
- Beste Variante lässt sich in den aktiven Chart laden; Fehler einzelner Läufe werden gemeldet.
- Tests für Grid-Erzeugung, Limits, Metrik-Aggregation und Fehlerpfade.

# Verwandt

- [US-5: Strategievergleich und Parameter-Sweep](/projekt/user-stories/us-5-strategie-vergleich-sweep.md)
- [Pine-Strategie-Loop](/features/pine-strategie-loop.md)
