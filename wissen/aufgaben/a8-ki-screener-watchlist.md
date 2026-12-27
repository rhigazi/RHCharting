---
type: Task
title: "A8: KI-Screener und Watchlist"
description: Kriterienbasierter Screener über die vorhandenen Datasets mit Watchlist-Ergebnissen und direktem Chart-Sprung.
task_status: zur Abnahme
phase: Abnahme
priority: mittel
assigned_to: ai
user_story: /projekt/user-stories/us-6-ki-screener-watchlist.md
feature: /features/ki-screener-watchlist.md
freigabe: true
---

# Ziel

Der Agent kann die vorhandenen Datasets (Ticker × Timeframe) nach technischen Kriterien
durchsuchen und eine Watchlist mit Treffern, Kennzahlen und Sprung in den passenden Chart
liefern — über `chartctl screen` bzw. API und ein Watchlist-Panel in der UI.

# Akzeptanzkriterien

- Kriterien-Schema mindestens: RSI-Schwelle (über/unter), SMA-Crossover (fast/slow),
  prozentuale Veränderung über N Bars, Volumen-Ausbruch (x-faches des Durchschnitts);
  ungültige Kriterien liefern klare Validierungsfehler.
- Auswertung nutzt die vorhandenen Datasets (`site/datasets/manifest.json`,
  `site/datasets/<id>.js`) und überspringt fehlende/kaputte Dateien mit Hinweis.
- Ergebnis als JSON und Markdown/Text; sortierbar nach Trefferstärke/Kennzahl.
- Watchlist in der UI sichtbar; Klick auf einen Treffer wechselt/öffnet den Datensatz.
- Leere Trefferliste und Randfälle (zu wenig Bars, NaN) werden sauber behandelt.
- Tests: Kriterien auf Fixture-Bars, mehrere Kriterien kombiniert, Grenzfälle, API/CLI.

# Prüfplan

- Unit: jedes Kriterium auf Fixture-Bars (Treffer/Nicht-Treffer/Grenzwert).
- Unit: Kombination mehrerer Kriterien und leere Ergebnisliste.
- Integration: `chartctl screen` liefert JSON für Datasets-Ausschnitt.
- UI: Watchlist rendert Treffer und öffnet Datensatz (DOM-Helfer/HTTP).

# Kontext

- Kann unabhängig von A1 serverseitig starten; `chartctl`-Anbindung und Dialog-Nutzung setzen
  [A1](/aufgaben/a1-live-chart-bridge.md)/[A4](/aufgaben/a4-eingebetteter-dialog.md) voraus.
- Vorhandene Datasets: 7 Ticker × 6 Timeframes (42), `config/data.json`,
  `site/datasets/manifest.json`; Indikatoren SMA/RSI existieren in den Datasets bzw. lassen
  sich aus Bars berechnen.

# Betroffene Dateien

- `serve.py`
- `tools/chartctl.py`
- `site/index.html` (Watchlist-Panel)
- `screener.py` (neu) bzw. `data_service.py`
- `tests/test_screener.py` (neu)

# Ergebnisse

- **2026-12-27 (PM):** Umgesetzt: `screener.py` (Kriterien RSI über/unter, SMA-Crossover mit Lookback/Richtung, prozentuale Veränderung über N Bars, Volumen-Ausbruch; Validierung, AND-Kombination, Score/Sortierung, JSON/Markdown, fehlende/kaputte Datasets werden mit Hinweis übersprungen, Randfälle zu wenig Bars/NaN), Endpunkt `POST /api/agent/screen` (Auth, lesend auch im Read-only-Modus, Aktionslog), CLI `chartctl screen --criteria … [--symbols …] [--timeframes …] [--sort …] [--format json|md]`, Watchlist-Panel in `site/index.html` mit `site/watchlist-ui.mjs` (Kriterienformular, Treffer-Tabelle, Klick/Enter öffnet Datensatz per `?set=`). Tests: `tests/test_screener.py` (jedes Kriterium, Grenzwerte, Kombination, Validierung, fehlende/kaputte Dateien, leere Treffer, API/CLI/Read-only, Node-UI-Harness). Status: zur Abnahme.
