# Wissen & Code-Navigation

Zweck: Gezielt suchen statt ganze Bäume lesen — getrennte Wege für Projektwissen (`wissen/`)
und Programmiercode. QMD und Graphify sind in RHCharting derzeit **nicht installiert**; `rg`
ist der Standard-Fallback.

## Wissen: `wissen/`

- Zuerst die Übersicht [wissen/index.md](../../wissen/index.md) lesen und den Links zu
  Features, Aufgaben, Entscheidungen und Projektkonzept folgen.
- Gezielt suchen: `rg -n "<begriff>" wissen/`; nur Treffer öffnen, nicht alle Dateien lesen.
- Für die PM-App relevante Struktur: `wissen/features.md` (Format siehe
  [okf-pflege.md](okf-pflege.md)), `wissen/aufgaben/index.md`,
  `wissen/entscheidungen/log.md`.
- Optional (später nachrüstbar): QMD über `bash tools/qmd_setup.sh .` und Skill
  `qmd-wissenssuche` (`python3 tools/qmd_wissen.py suche|frage|hole|…`).

## Code

- Gezielt suchen mit `rg` (`rg -n "<begriff>" serve.py site app tools`), danach die Treffer
  lesen. Einstiegspunkte für RHCharting: `serve.py` (Server), `site/index.html` (Chart-Mount),
  `site/*.mjs` (Plugins), `build_data.py`/`batch_stocks.py` (Pine/Datasets),
  `pine/*.pine` (Strategien).
- Wichtige Befehle: Chart-Server `python3 serve.py`; PM-App
  `PORT=5000 BUNDLE_ROOT=/content/RHCharting/wissen python3 app/server.py`; PM-Tests
  `python3 -m pytest app/tests/ tools/tests/ -q`; neue Agent-Tests unter `tests/`.
- Optional (später nachrüstbar): Graphify (`graphify-out/graph.json`, `graphify query`,
  `graphify def`, `graphify callers`, `graphify outline`, `graphify update .`) über
  `bash tools/graphify_setup.sh .`; Skill `.opencode/skills/graphify/`. Fehlt der Graph, gilt
  der `rg`-Fallback.

## Abgrenzung

`rg` auf `wissen/` für Projektwissen, `rg` auf den Code für Implementierungsfragen. QMD und
Graphify sind optionale Beschleuniger, keine Pflicht.
