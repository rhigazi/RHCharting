---
type: Specification
title: Technische Spec
description: Architektur, Technologien, Datenmodell und Schnittstellen von RHCharting und der geplanten Agent-Integration.
tags: [projekt, spezifikation, architektur]
status: active
---

# Überblick

RHCharting ist eine Browser-Charting- und Backtesting-Umgebung für US-Aktien. Das Frontend ist ein
statischer Lumen-Mount (`site/index.html`, `site/dist/`, eigene Plugins `site/*.mjs`), der von
einem Python-HTTP-Server (`serve.py`) ausgeliefert wird. Der Server kümmert sich außerdem um
Workspace-State, Datenbeschaffung (Alpaca), den Data-Manager und optionale Speicher-Backends
(Lokal, GitHub, Google Drive). Strategie-Backtests laufen mit `openpinescript` in Python und
werden als Datasets (`site/data.js`, `site/datasets/*`) in den Chart geladen.

Die Agent-Integration ergänzt eine dritte Schicht: **OpenCode als Gehirn**, **`serve.py` als
Vermittler** und **den Browser als Hände** (Canvas, Chart-API, Plugins). Der Agent liest Zustand
und Screenshot und sendet Steuerbefehle, die im Browser über die Lumen-Befehlsausführung landen.

# Architektur

## Bestehend

- **Chart (Browser):** `site/index.html` mountet Lumen per `mountChart()` (`site/dist/direct.mjs`),
  `window.chart` ist global verfügbar. Plugins: `volume-profile.mjs`, `fib-enhance.mjs`,
  `global-lines.mjs`, `rsi-lines.mjs`, `fifty-percent.mjs`, `knockout-label.mjs`, `bar-count.mjs`.
- **Server:** `serve.py` (Python-Stdlib `ThreadingTCPServer`), Port aus `LUMEN_PINE_PORT`
  (Standard `8765`). Endpunkte u. a. `/api/state/<dataset>`, `/api/drawings/<dataset>`,
  `/api/global-lines`, `/api/rsi-lines`, `/api/data/*`, `/api/storage*`, `/api/sync*`,
  `/api/import/bundle`, `/api/export/workspace`.
- **State/Ablage:** Workspace-State pro Dataset in `state/<dataset>.json` (bzw.
  `.rhcharting/state/` je Backend), Speicher-Konfiguration in `.rhcharting/storage.json`.
  `serve.py` schreibt State-Änderungen automatisch als `chore(state)`-Commits.
- **Daten/Pine:** `fetch_data.py`/`data_service.py` holen Bars; `batch_stocks.py`, `build_data.py`
  erzeugen 42 Datasets und Pine-Ergebnisse (`results/sma_cross/`, `results/rsi21/`).
  `pine/*.pine` enthält die OpenPineScript-Quellen.
- **PM-Wissensbasis:** `wissen/` (OKF-Bundle) und PM-App unter `app/` (Flask, `BUNDLE_ROOT`,
  `PORT`, Default 5000).

## Geplant (Agent-Schicht)

```
OpenCode ──(chartctl CLI / MCP)──► serve.py ──(SSE oder WebSocket)──► Browser-Tab
   ▲                                  │                                   │
   │                                  └── Screenshot-Datei / JSON ◄───────┘
   │                                        Lumen agentBridge / window.chart
   └── Pine-Datei, Backtest-Ergebnis ◄── openpinescript (Python)
```

- **Lumen Agent-Bridge:** `mountChart(..., { agentBridge: { origin: [location.origin],
  readOnly: false, id } })`. Protokoll: `postMessage` mit `lumen:agent` /
  `lumen:agent:result`, validierte Kommando-Schemas und Executor aus `site/dist/`.
  Vorhandene Befehle u. a.: `getState`, `screenshot`, `setRange`, `scrollToTime`,
  `setTimeframe`, `addIndicator`, `removeIndicator`, `updateIndicator`, `drawLine`
  (`trendline`/`horizontal`/`ray`/`rectangle`), `removeDrawing`, `placePosition`,
  `setAppearance`, `setTheme`, Alerts, Replay, `script.*`, `backtest`, `sweep`.
- **Brücke (Phase 1):** Browser öffnet dauerhaften Ereignisstrom zu `serve.py` und empfängt
  `POST /api/agent/command`-Befehle; Ergebnisse gehen per `POST /api/agent/result` zurück.
  Der Befehl `screenshot` wird als Datei abgelegt (z. B. `/tmp/opencode/chart-last.png`), damit
  der Agent sie lesen kann. Schreibzugriffe sind nur bei aktivem Schreibmodus erlaubt
  (Read-only-Schalter, Token/Origin-Schutz).
- **chartctl:** CLI unter `tools/` mit Befehlen für `state`, `shot`, `range`, `draw`,
  `indicator`, `plugin` (`rh.*`-Befehle) und `pine` (Backtest/Loop).
- **Plugin-Befehle (Phase 2):** Eigene Befehle für die RHCharting-Plugins (Volume Profile,
  Global Lines, RSI Lines, 50%-Level, Fib, Bar-Count).
- **Pine-Loop (Phase 2):** Pine-Quelle nach `pine/` schreiben, `openpinescript` für den aktiven
  Datensatz ausführen, `results/` und Dataset-JS aktualisieren, Browser lädt neu, ohne
  Zeichnungen zu verlieren.
- **Dialog (Phase 3):** Zunächst Chat in OpenCode neben dem Chart; optional eingebettetes
  Chat-Panel über OpenCode-Server-SDK oder `acpx` (ACP, persistent, Flows, Permissions).
- **KI-Kontext & Analyse (A6):** Kompakter Chart-Kontext (Ausschnitt, Bars-/Indikator-Summary,
  Zeichnungen, Trades/Backtest-Kennzahlen, Plugin-States) als JSON/Markdown über
  `chartctl context` und API; größenbegrenzt und deterministisch.
- **Strategie-Vergleich & Sweep (A7):** Begrenzter Parameter-Sweep auf dem aktiven Datensatz
  mit Vergleichstabelle und Laden der besten Variante in den Chart.
- **KI-Screener & Watchlist (A8):** Kriterienbasierter Scan über die vorhandenen Datasets
  (RSI, SMA-Crossover, Veränderung, Volumen-Ausbruch) mit Watchlist-Panel und Chart-Sprung.

# Technologien & Werkzeuge

- **Frontend:** Lumen 0.10.1 (`lumen-ohlcv`, lokal gepatchte Kopie in `site/dist/`), ES-Module,
  Vanilla JS/HTML/CSS.
- **Backend:** Python 3 (Stdlib-HTTP-Server), `pandas`, `openpinescript` (PyPI), optional
  Flask/pyyaml für die PM-App (`app/`).
- **Daten:** Alpaca Market Data (IEX), lokaler Cache in `cache/`, Datasets unter `site/datasets/`.
- **Agent:** OpenCode (Hauptsession + optionale Subagenten), `chartctl`; optional `acpx` für
  eingebetteten Dialog (Node ≥ 22.13).
- **PM-Tool:** OKF-Bundle `wissen/`, PM-App `app/`, Werkzeuge `tools/`.

# Build-, Start- & Test-Befehle

- Chart-Server starten: `python3 serve.py` (Port `LUMEN_PINE_PORT`, Standard `8765`).
- PM-App starten: `PORT=5000 BUNDLE_ROOT=/content/RHCharting/wissen python3 app/server.py`.
- Pine/Datasets bauen (lokal): `python3 batch_stocks.py` bzw. `python3 build_data.py`.
- PM-Tests: `python3 -m pytest app/tests/ tools/tests/ -q` (nur die PM-Werkzeuge).
- Agent-Bridge-Tests: neu anzulegen, z. B. `python3 -m pytest tests/ -q` (Phase 1, TDD).
- PM-Regelprüfung: `bash definitions/verify.sh .` (Verteilung/OKF-Gerüst).

# Datenmodell

- **Dataset-ID:** `alpaca-stock_<symbol>_<timeframe>` (z. B. `alpaca-stock_aapl_5m`).
- **Workspace-State** `state/<dataset>.json`: `version`, `datasetId`, `updatedAt`, `drawings`
  (`{version:3, drawings:[...]}`), `indicators`, `appearance`, `effects`, `volumeProfiles`.
- **Zeichnungen:** Lumen-Schema v3, Scope `lumen-pine-<datasetId>` im localStorage; Server-State
  ist beim Laden die Quelle der Wahrheit.
- **Globale Linien / RSI-Linien:** `state/_global_lines.json`, `state/_rsi_lines.json`.
- **Datasets:** `site/data.js` (Pine-Dataset) bzw. `site/datasets/<id>.js` mit `meta`, `bars`,
  `pineSma`, `pineRsi`, `walletTrades`, `tradeList`, bei Bundles `indicators`.
- **Agent-Aufträge (geplant):** Befehls-JSON mit `id`, `command` (`cmd`, Felder), Antwort mit
  `ok`, `data` oder `error` (`code`, `message`, `path`); Aktivitätslog aller Agent-Aktionen.

# Schnittstellen

- **Bestehend:** REST-Endpunkte in `serve.py` (GET/POST), statische Dateien aus dem Repo,
  synchroner `postMessage`-Bridge in Lumen (derzeit nicht aktiviert).
- **Geplant:**
  - `GET /api/agent/events` — Ereignisstrom (SSE) Browser ↔ Server,
  - `POST /api/agent/command` — Befehl einreihen,
  - `POST /api/agent/result` — Ergebnis/Freigabe aus dem Browser,
  - `POST /api/agent/screenshot` — Screenshot ablegen,
  - `POST /api/agent/pine` — Pine schreiben/backtesten/reloaden,
  - `rh.*`-Befehle für Plugin-Funktionen.
  - Auth: Token im Header/Query (nur lokal bzw. über Colab-Tunnel), exakte Origin-Prüfung,
    Read-only-Modus.

# Nicht-funktionale Anforderungen

- Keine Regression der bestehenden Chart-, State- und Data-Manager-Funktionen.
- Agent-Aktionen müssen nachvollziehbar sein (Aktivitätslog, optional Undo).
- Destruktive Aktionen (löschen, Daten neu bauen) nur mit Bestätigung bzw. Sonderfreigabe.
- Antwortzeiten: Chart-Steuerung soll sich „live“ anfühlen (Befehls-Roundtrip im
  Sekundenbereich, typische Steuerbefehle < 1 s).
- Sicherheit: keine Secrets im Repo, keine ungeschützten Schreib-Endpunkte, Origin-/Token-Schutz
  für die Agent-API.
