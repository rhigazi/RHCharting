---
type: Task
title: "A6: KI-Kontext und Chart-Analyse"
description: Kompakter, strukturierter Chart-Kontext (JSON/Markdown) über API/chartctl für Analyse und Dialog.
task_status: abgeschlossen
phase: Abnahme
priority: hoch
assigned_to: ai
user_story: /projekt/user-stories/us-4-ki-kontext-analyse.md
feature: /features/ki-kontext-analyse.md
freigabe: true
---

# Ziel

Der Agent erhält über `chartctl context` bzw. einen Server-Endpunkt einen kompakten,
deterministischen Kontext zum aktiven Chart: sichtbarer Zeitraum, Bars- und
Indikator-Zusammenfassung, Zeichnungen/Level, Trades/Backtest-Kennzahlen, Plugin-Zustände —
als JSON und als kompakte Textfassung für Prompts.

# Akzeptanzkriterien

- API-Endpunkt und `chartctl context [--format json|md]` liefern den Kontext für den aktiven
  Datensatz/Chart; Ausgabe ist größenbegrenzt (z. B. Maximalanzahl Bars/Items).
- Enthalten: sichtbarer Range (aus Chart-State), letzte N Bars/Kennzahlen, Indikatoren mit
  aktuellen Werten, Zeichnungen (kompakte Übersicht), Trades/Backtest-Summary, Plugin-Zustände.
- Keine Secrets; fehlende Plugins/Daten ergeben Hinweise statt Exceptions.
- Tests: Aggregation aus Fixture-State, Größenbegrenzung, fehlende Daten, Format `md`.

# Prüfplan

- Unit: Aggregation liefert erwartete Schlüssel und ist deterministisch.
- Unit: viele Zeichnungen/Bars werden auf das Limit gekürzt.
- Integration: `chartctl context --format md` gegen laufenden Chart-Server (A1).
- Manuell: Agent fasst den sichtbaren Chart korrekt zusammen.

# Kontext

- Voraussetzung: [A1: Live-Chart-Bridge](/aufgaben/a1-live-chart-bridge.md).
- Liefert die Datenbasis für Analysefragen im Dialog ([A4](/aufgaben/a4-eingebetteter-dialog.md));
  nutzt bei Bedarf Plugin-States aus [A2](/aufgaben/a2-plugin-befehle.md) und Backtest-Summary
  aus [A3](/aufgaben/a3-pine-strategie-loop.md).
- Vorhandene Datenquellen: `state/<dataset>.json`, `site/data.js`/`site/datasets/<id>.js`,
  `results/*/summary.json`, `window.chart`.

# Betroffene Dateien

- `serve.py`
- `site/index.html` (State-/Range-Abfrage)
- `tools/chartctl.py`
- `tests/test_agent_context.py` (neu)

# Ergebnisse

- **2026-12-27 (PM):** Umgesetzt: `agent_context.py` (deterministischer, größenbegrenzter Kontext aus Dataset-Payload, Workspace-State, Live-Chart-State und Plugin-States mit Hinweisen statt Exceptions), Endpunkt `GET /api/agent/context?dataset=&format=json|md&bars=&drawings=&trades=&indicators=` (Auth, aktiver Tab als Fallback, Live-Range via `getState`), CLI `chartctl context [--format json|md] [--bars …]`. Enthalten: sichtbarer Range, letzte Bars + Preiszusammenfassung, Indikatoren mit aktuellen Werten, kompakte Zeichnungen, Trades/Backtest-Kennzahlen, Plugin-Zustände; keine Secrets. Tests: `tests/test_agent_context.py` (Aggregation, Determinismus, Limits, fehlende Daten/Plugins, Markdown, API/CLI/Auth inkl. Live-Range). Status: zur Abnahme.
