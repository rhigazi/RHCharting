---
type: Task
title: "A3: Pine-Strategie-Loop für den aktiven Datensatz"
description: Pine schreiben, mit openpinescript für den aktiven Datensatz backtesten, Ergebnisse live in den Chart laden.
task_status: abgeschlossen
phase: Abnahme
priority: hoch
assigned_to: ai
user_story: /projekt/user-stories/us-2-strategie-im-dialog.md
feature: /features/pine-strategie-loop.md
freigabe: true
---

# Ziel

Der Agent kann eine Strategie im Gespräch entwerfen, als Pine-Datei anlegen, für den gerade
geöffneten Datensatz (Symbol + Timeframe) backtesten und Plots/Trades direkt im laufenden Chart
anzeigen, ohne Zeichnungen zu verlieren.

# Akzeptanzkriterien

- Endpunkt/CLI (`chartctl pine ...`) nimmt Pine-Quelle an, schreibt sie nach `pine/<name>.pine`
  und führt `openpinescript` für den aktiven Datensatz aus.
- Erzeugte Ergebnisse (`chart.csv`, `trades.csv`, `summary.json`) landen strukturiert unter
  `results/` und werden in das Dataset des aktiven Charts eingespielt.
- Browser lädt Bars/Plots/Trades neu; Workspace-State (Zeichnungen, Indikatoren, Appearance)
  bleibt erhalten.
- Kompilierungs-/Laufzeitfehler werden als klare Meldung an den Agenten zurückgegeben.
- Mehrere Strategien/Timeframes überschreiben sich nicht unkontrolliert (Namensräume).
- Tests: Pine-Ausführung (Mock oder Fixture), Dataset-Update, Fehlerpfad, Browser-Reload.

# Testfälle (TDD)

- Unit: ungültiger Pine-Code liefert Fehlerobjekt mit Meldung, kein Dataset-Update.
- Integration: gültige Mini-Strategie erzeugt `chart.csv`/`trades.csv`/`summary.json` und
  aktualisiert das Dataset-JS des aktiven Datensatzes.
- Integration: Reload-Event im Browser erhält bestehende Drawings (State-Roundtrip).
- Manuell: SMA-Cross-Beispiel aus `pine/sma_cross.pine` über den Loop erneut ausführen.

# Kontext

- Voraussetzung: [A1: Live-Chart-Bridge](/aufgaben/a1-live-chart-bridge.md) (für Reload/Kanal).
- Heutige Pipeline ist fest auf `sma_cross`/`rsi21` ausgelegt (`build_data.py`, `batch_stocks.py`);
  der Loop muss generischer werden und nur den aktiven Datensatz treffen.
- `results/sma_cross/`, `results/rsi21/`, `site/data.js`, `site/datasets/*.js`.

# Betroffene Dateien

- `serve.py`
- `build_data.py` / `batch_stocks.py` (Generalisierung)
- `tools/chartctl.py`
- `site/index.html`
- `tests/test_pine_loop.py` (neu)
- `README.md`

# Ergebnisse

- **2026-12-26 (PM):** Umgesetzt: `pine_loop.py` (validierter Name/Dataset, Pine-Datei nach `pine/<name>.pine`, `openpinescript`-Lauf in temporären Ordner, Ergebnisse namespaced unter `results/<name>/<datasetId>/`, Dataset-Update mit Plots/Trades/Performance inkl. `extraPlots`, Rollback bei Fehlern), Server-Endpunkt `POST /api/agent/pine` (Auth, Read-only-Schutz, Dataset-Auflösung über aktiven Tab, SSE-`reload`-Event an passenden Tab), CLI `chartctl pine run --name … --file/--source`, Browser: `extraPlots`-Indikator `PINE_EXTRA`, Reload-Listener mit Workspace-Save vor Navigation. Tests: `python3 -m pytest tests/ -q` → 25 passed, inkl. Fake-Runner-Tests (Update, Namespacing, Validierung, Fehlerpfad, Misalignment) und echtem `openpinescript`-Smoke-Test; Handler-Test prüft `POST /api/agent/pine` + `reload`-Event. Status: zur Abnahme.
