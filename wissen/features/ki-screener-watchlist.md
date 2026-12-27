---
type: Feature
title: KI-Screener & Watchlist
description: Der Agent scannt die vorhandenen Datasets nach Kriterien (z. B. RSI-Extreme, Crossover, Breakout) und liefert eine Watchlist mit Treffern und direkten Links zum Datensatz.
status: in Umsetzung
priority: mittel
tags: [feature, agent, screener, watchlist]
---

# Ziel

Aus den 42 vorhandenen Datasets schnell Kandidaten finden: Der Agent formuliert Kriterien
(parametrisch oder im Dialog), der Server wertet die Bars aus und liefert eine sortierbare
Watchlist mit Treffern, Kennzahlen und Sprung in den entsprechenden Chart.

# Aufgaben

- [A8: KI-Screener und Watchlist](/aufgaben/a8-ki-screener-watchlist.md)

# Akzeptanz

- Kriterien (z. B. RSI-Schwelle, SMA-Crossover, prozentuale Veränderung, Volumen-Ausbruch)
  sind validiert und auf Fixture-Bars testbar.
- `chartctl screen` bzw. API liefert JSON + kompakte Textfassung; fehlende Datasets werden
  sauber übersprungen.
- Watchlist-Ergebnisse sind in der UI sichtbar und öffnen per Klick den passenden Datensatz.
- Tests für Kriterien, Grenzfälle und leere Trefferlisten.

# Verwandt

- [US-6: KI-Screener und Watchlist](/projekt/user-stories/us-6-ki-screener-watchlist.md)
- [KI-Kontext & Chart-Analyse](/features/ki-kontext-analyse.md)
