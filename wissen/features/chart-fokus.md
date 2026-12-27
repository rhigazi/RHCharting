---
type: Feature
title: Chart-Fokus & Markierungen
description: Gemeinsame nummerierte Markierungen (Pin/Rechteck) im Chart und ein fokussierter Analyse-Kontext mit Ausschnitt-Screenshot, damit Mensch und Agent über denselben Spot sprechen.
status: in Umsetzung
priority: hoch
tags: [feature, agent, chart, fokus, markierungen]
---

# Ziel

Gezielt statt global: Markierungen im Chart werden zum gemeinsamen Bezugspunkt für Diskussionen
zwischen Mensch und Agent. Der Agent erhält auf Wunsch nur den markierten Ausschnitt statt des
gesamten Bildschirms.

# Aufgaben

- [A10: Chart-Fokus-Markierungen (Pin & Rechteck)](/aufgaben/a10-chart-fokus-markierungen.md)
- [A11: Fokus-Kontext und Ausschnitt-Screenshot](/aufgaben/a11-fokus-kontext-screenshot.md)
- [A13: Fokus-Referenzen & Kontextqualität](/aufgaben/a13-fokus-referenzen-kontext.md)
- [A14: Screenshot-Anhang & Live-Fokusbild im Agenten-Dialog](/aufgaben/a14-screenshot-agent-anhang.md)
- [A19: Tool-first Agentenkontext – Fokus-Metadaten statt Daten-Dumps, Daten per Tools abrufen](/aufgaben/a19-tool-first-kontext.md)

# Akzeptanz

- Nummerierte Pins/Rechtecke im Chart, persistiert pro Datensatz, für Mensch und Agent sichtbar.
- Agent-Kontext enthält Markierungen und die Bars im markierten Zeitraum.
- Fokusmodus liefert Ausschnitt-Screenshot und begrenzten Fokus-Kontext statt des ganzen Charts.
- Tests für State-Roundtrip, Kontext-Aggregation, Bildzuschnitt und UI-Helfer.

# Verwandt

- [US-1: Gemeinsam am Chart arbeiten](/projekt/user-stories/us-1-gemeinsam-am-chart.md)
- [US-4: KI-gestützte Chart-Analyse](/projekt/user-stories/us-4-ki-kontext-analyse.md)
- [KI-Kontext & Chart-Analyse](/features/ki-kontext-analyse.md)
- [Eingebetteter Agent-Dialog](/features/agent-chat-dialog.md)
