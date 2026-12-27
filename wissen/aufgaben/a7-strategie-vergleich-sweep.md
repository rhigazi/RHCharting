---
type: Task
title: "A7: Strategie-Vergleich und Parameter-Sweep"
description: Begrenzter Parameter-Sweep mit openpinescript, Vergleichstabelle und Laden der besten Variante in den Chart.
task_status: zur Abnahme
phase: Abnahme
priority: mittel
assigned_to: ai
user_story: /projekt/user-stories/us-5-strategie-vergleich-sweep.md
feature: /features/strategie-vergleich-sweep.md
freigabe: true
---

# Ziel

Der Agent testet mehrere Varianten/Parameter einer Pine-Strategie auf dem aktiven Datensatz,
erhält eine sortierbare Vergleichstabelle (Rendite, Drawdown, Trades, Winrate) und kann die
beste Variante direkt in den Chart laden.

# Akzeptanzkriterien

- Sweep-Konfiguration (Strategie/Pine-Quelle, Parameter-Grid, Obergrenze z. B. max. 30 Läufe)
  wird validiert; zu große Grids werden abgelehnt.
- Ein Lauf erzeugt Ergebnisordner je Variante bzw. saubere Namensräume; Metriken werden aus
  `summary.json`/`trades.csv` aggregiert.
- Vergleichstabelle als JSON und Text (Markdown) für Agent/UI verfügbar; Fehler einzelner
  Läufe werden gemeldet, ohne den Gesamtlauf abzubrechen.
- Beste Variante kann in den aktiven Chart geladen werden (Plots/Trades, Zeichnungen bleiben).
- Tests: Grid-Erzeugung/Limit, Metrik-Aggregation, Fehlerfall, State-Erhalt beim Laden.

# Prüfplan

- Unit: Grid-Erzeugung respektiert Obergrenze und lehnt leere/ungültige Params ab.
- Unit: Aggregation berechnet Kennzahlen aus Fixture-`summary.json`/`trades.csv`.
- Integration: Sweep mit 2–3 Varianten gegen Fixture-Pine-Strategie.
- Manuell: Agent vergleicht Varianten und lädt die beste in den Chart.

# Kontext

- Voraussetzung: [A3: Pine-Strategie-Loop](/aufgaben/a3-pine-strategie-loop.md).
- Baut auf `openpinescript` und der bestehenden `results/`-Struktur auf; für den aktiven
  Datensatz (Symbol + Timeframe).
- Vorsicht: Rechenzeit/Dateimenge begrenzen, keine ungefragten Massenläufe über alle 42
  Datasets.

# Betroffene Dateien

- `serve.py`
- `build_data.py` / `batch_stocks.py` (Wiederverwendung der Backtest-Logik)
- `tools/chartctl.py`
- `site/index.html`
- `tests/test_pine_sweep.py` (neu)

# Ergebnisse

- **2026-12-27 (PM):** Umgesetzt: `pine_sweep.py` (validiertes Parameter-Grid mit max. 30 Läufen, Platzhalter- und `input.*()`-Default-Ersetzung, namespaced Ergebnisse unter `results/sweeps/<name>/<datasetId>/<variante>/` inkl. `comparison.json`/`comparison.md`, Metrik-Aggregation aus `summary.json`/`trades.csv`, Sortierung, Fehler einzelner Varianten ohne Abbruch, Laden einer Variante ohne Workspace-State-Änderung), Endpunkte `POST /api/agent/pine/sweep` und `POST /api/agent/pine/sweep/load` (Auth, Read-only-Schutz, SSE-Reload, Aktionslog), CLI `chartctl pine sweep --grid …` / `chartctl pine load --variant …`. Tests: `tests/test_pine_sweep.py` (Grid/Limit/Validierung, Aggregation/Sortierung, Fehlerfall, State-Erhalt beim Laden, Endpoints/CLI/Read-only). Status: zur Abnahme.
