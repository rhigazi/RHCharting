---
type: Feature
title: KI-Kontext & Chart-Analyse
description: Der Agent erhält einen kompakten, strukturierten Chart-Kontext (Ausschnitt, Indikatoren, Zeichnungen, Trades, Kennzahlen) als Grundlage für Analyse und Dialog.
status: in Umsetzung
priority: hoch
tags: [feature, agent, analyse, kontext]
---

# Ziel

Damit der Agent im Dialog fundiert über das sprechen kann, was der Mensch sieht, bekommt er
einen kompakten, deterministischen Kontext zum aktuellen Chart: sichtbarer Bereich, Bars- und
Indikator-Zusammenfassung, Zeichnungen/Level, Trades und Backtest-Kennzahlen sowie
Plugin-Zustände. Der Kontext ist als JSON und als kompakte Textfassung abrufbar.

# Aufgaben

- [A6: KI-Kontext und Chart-Analyse](/aufgaben/a6-ki-kontext-analyse.md)

# Akzeptanz

- `chartctl context [--format json|md]` bzw. ein API-Endpunkt liefert den Chart-Kontext.
- Der Kontext ist größenbegrenzt, deterministisch und enthält keine Secrets.
- Tests decken Aggregation, Begrenzung und fehlende Daten ab.
- Im Dialog kann der Agent den Kontext mit Screenshot/State kombinieren.

# Verwandt

- [US-4: KI-gestützte Chart-Analyse](/projekt/user-stories/us-4-ki-kontext-analyse.md)
- [Agent-Live-Bridge](/features/agent-live-bridge.md)
