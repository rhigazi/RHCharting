---
type: User Story
title: "US-6: KI-Screener und Watchlist"
description: Der Agent scannt die vorhandenen Datasets nach Kriterien und liefert eine Watchlist mit direkten Chart-Links.
story_status: offen
priority: mittel
---

# Story

Als Projektleitung möchte ich, dass der Agent die vorhandenen Ticker/Timeframes nach
technischen Kriterien durchsucht und mir eine Watchlist mit Treffern liefert, damit ich
schnell interessante Charts öffne.

# Akzeptanzkriterien

- Kriterien wie RSI-Schwelle, SMA-Crossover, prozentuale Veränderung und Volumen-Ausbruch
  werden validiert und auf den vorhandenen Datasets ausgewertet.
- Ergebnisse kommen als JSON und kompakte Textfassung; fehlende Datasets werden übersprungen.
- Die Watchlist ist in der UI sichtbar und öffnet per Klick den passenden Datensatz.
- Leere Trefferlisten und Randfälle werden sauber behandelt.

# Technische Hinweise

- Verwendet `site/datasets/manifest.json` und die vorhandenen Dataset-Dateien.
- Aufgabe: [A8: KI-Screener und Watchlist](/aufgaben/a8-ki-screener-watchlist.md)
