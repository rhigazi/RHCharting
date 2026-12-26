---
type: User Story
title: "US-4: KI-gestützte Chart-Analyse"
description: Der Agent kann den aktuellen Chart strukturiert erfassen und im Dialog fundiert analysieren.
story_status: offen
priority: hoch
---

# Story

Als Projektleitung möchte ich, dass der Agent den sichtbaren Chart mit seinen Indikatoren,
Zeichnungen und Kennzahlen strukturiert erfassen kann, damit ich mit ihm über das Gesehene
diskutieren und Hinweise ableiten kann.

# Akzeptanzkriterien

- Ein kompakter Chart-Kontext (Ausschnitt, Bars/Indikatoren, Zeichnungen, Trades/Kennzahlen,
  Plugins) ist als JSON und Text abrufbar.
- Der Kontext ist größenbegrenzt, deterministisch und enthält keine Secrets.
- Der Agent kann den Kontext mit Screenshot und `getState` kombinieren.
- Fehlende Daten/Plugins führen zu klaren Hinweisen statt Fehlern.

# Technische Hinweise

- Baut auf [A1](/aufgaben/a1-live-chart-bridge.md) auf; nutzt bei Bedarf A2/A3-Daten.
- Aufgabe: [A6: KI-Kontext und Chart-Analyse](/aufgaben/a6-ki-kontext-analyse.md)
