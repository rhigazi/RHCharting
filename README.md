# RHCharting — Lumen × OpenPineScript

Interactive charting and backtesting workspace for US stocks. RHCharting is a standalone project
built on third-party open-source software. Upstream projects remain independent: Lumen updates
refresh the chart foundation, while OpenPineScript is integrated as a package.

## What We Build On

| Component | Version | License | Source | Role in RHCharting |
|---|---|---|---|---|
| **Lumen** (`lumen-ohlcv`) | 0.10.1 | MIT | npm `lumen-ohlcv` · https://github.com/levyflux/lumen | Chart UI; `site/dist/` is a local copy of `node_modules/lumen-ohlcv/dist`, partially patched locally |
| **OpenPineScript** (`openpinescript`) | 0.2.2 | GPL-3.0-or-later | PyPI `openpinescript` · https://github.com/be-thomas/OpenPineScript | Pine v5/v6 engine for strategy backtests and indicators; invoked unmodified through Python/CLI |
| **Alpaca Market Data (IEX)** | – | Alpaca terms | https://alpaca.markets | Data source for US stock bars (API keys required) |
| **prepareTraining** (optional) | – | sibling project | https://github.com/rhigazi/prepareTraining | Provides visualization bundles (`rhcharting.bundle`); no code import |

### RHCharting-Specific Components

- **Server & data pipeline:** `serve.py`, `data_service.py`, `bundle_io.py`, `batch_stocks.py`, `build_data.py`, `fetch_data.py`, `check_openpinescript_version.py`
- **Lumen extensions:** plugins under `site/` (`volume-profile.mjs`, `fib-enhance.mjs`, `global-lines.mjs`, `rsi-lines.mjs`, `fifty-percent.mjs`, `knockout-label.mjs`, `bar-count.mjs`) plus the integration in `site/index.html` (direct mount, workspace state, UI extensions)
- **Pine scripts** in `pine/`, datasets/results, and the Colab notebooks

### Local Changes to Upstream

- `site/dist/` (from Lumen 0.10.1): the default Fibonacci levels (`fibLevels`/dialog fallback) are patched locally – see the *Fibonacci Retracement* section. After a Lumen update, the patch must be reapplied.
- Lumen itself is not modified; our extensions live in separate plugins under `site/*.mjs` and may break when the Lumen API changes (test after updating).
- OpenPineScript is used unmodified through `pip`; `python3 check_openpinescript_version.py [--install]` checks PyPI and updates when needed.

### Licenses & Notes for Other Users

- **Lumen (MIT):** copyright and license notices must be preserved when redistributing.
- **OpenPineScript (GPL-3.0-or-later):** invoked as a separate package; if the combined product is redistributed, GPL obligations apply to that component.
- This repository currently contains no separate `LICENSE` file. Without explicit permission from the rights holder, the RHCharting-specific components are not automatically licensed for free use or redistribution.
- Data storage is configurable per installation (default: local; see *Workspace State*). Bundled `state/` files are seed/example data only.

## Feature Overview

- **42 datasets:** GOOG, AAPL, AMZN, JPM, SPCX, NVDA, MSFT × 5m, 15m, 1h, 4h, 1d, 1w
- **Indicators:** SMA 38, SMA 80 (overlay) + RSI 21 (separate pane)
- **Pine strategy:** SMA 38/80 crossover (`pine/sma_cross.pine`), backtest via `openpinescript`
- **Range Volume Profile:** custom Lumen plugin (`site/volume-profile.mjs`)
- **Fibonacci retracement clarity:** overlay (`site/fib-enhance.mjs`) with strong, high-contrast level lines (original Lumen labels remain unchanged)
- **Full-width layout:** chart uses the full browser width and visible viewport height below the header
- **Persistent workspace state** per dataset in `state/<dataset-id>.json`, automatically pushed to GitHub

## Data & Tickers (Incremental Fetch, Managed in UI)

The **data button** in the top bar opens the data manager:

- **Manage ticker list:** configured symbols are shown as chips (× removes them); add new tickers through the input field and the add button (uppercase letters/digits/`.`/`-`, e.g. `AAPL`, `BRK.B`, max 50). Changes are saved automatically to `config/data.json` and pushed to GitHub.
- **Timeframes:** checkboxes (`5m, 15m, 1h, 4h, 1d, 1w`) select which datasets are built during a fetch.
- **Fetch missing data:** starts a background job (`POST /api/data/fetch`):
  - reads `cache/<SYM>_5Min_<start>.csv` and `cache/<SYM>_1Day_<start>.csv` per symbol
  - requests **only bars after the last cached timestamp** from Alpaca (or everything from the start if the cache file is missing) and merges/deduplicates them
  - rebuilds the datasets through `batch_stocks.py` (configured symbols/timeframes only)
  - automatically commits/pushes the data paths (`cache/`, `config/data.json`, `site/datasets/`, `site/data.js`, `data/`, `results/`) to GitHub (`chore(data): …`) so raw data does not need to be fetched again
- Progress, log, and result are shown live in the dialog (`GET /api/data/status`); the button is locked while the job runs. The status pill shows the configured ticker count.
- **Requirements:** Alpaca keys `APCA_API_KEY_ID` / `APCA_API_SECRET_KEY` in ENV, `.env` (e.g. `/tmp/opencode/alpaca.env` or `/content/prepareTraining/.env`; the daily notebook writes them from Colab secrets to `/tmp/opencode/alpaca.env`).
- Raw data caches under `cache/` are now **tracked in Git** (no longer ignored by `.gitignore`).

## Daily Start – Both Repos

`Daily_Start_Colab.ipynb` (also copied to `/content/Daily_Start_Colab.ipynb`) is the daily notebook for working alongside **prepareTraining**:

1. fetches/updates `rhigazi/RHCharting` (`/content/RHCharting`) and `rhigazi/prepareTraining` (`/content/prepareTraining`) via `git pull --rebase --autostash`
2. shows recent commits, existing `state/` files, and the most recently modified prepareTraining experiments
3. checks/updates `openpinescript` to the latest PyPI version (`check_openpinescript_version.py --install`)
4. starts the RHCharting server (port 8765 or the next free port) including the Colab link
5. starts the prepareTraining PM app through its `app/start_colab.py`

Optionally, a Colab secret `GITHUB_TOKEN` is written to `/tmp/opencode/github_token` so automatic state pushes work from a fresh runtime.

## Quick Start

Requirements: Python 3 with `pandas` and `openpinescript` (`python3 check_openpinescript_version.py --install`), Node.js for `npm install` (`lumen-ohlcv`), and Alpaca keys for fetching new data.

In Colab: run `Lumen_x_OpenPineScript_Colab.ipynb` from top to bottom (writes the files, builds the 42 datasets, and starts `serve.py`).

Local or in an existing runtime (from the cloned repository folder, e.g. `/content/RHCharting`):

```bash
python3 check_openpinescript_version.py --install   # check/install openpinescript
npm install                                          # lumen-ohlcv 0.10.1
python3 batch_stocks.py          # cache data + build 42 datasets + backtests (from cache/ without --refresh)
python3 serve.py                 # http://127.0.0.1:8765  (port via LUMEN_PINE_PORT)
```

`serve.py` serves `site/` and provides the state API. At startup it checks whether `openpinescript` is importable and installs it automatically via `pip install openpinescript` if it is missing (disable with `RHCHARTING_AUTO_INSTALL=0`); `python3 check_openpinescript_version.py --install` remains the way to update to the latest PyPI version. Without Alpaca keys, startup works from the existing caches under `cache/`; the data button requires Alpaca keys.

## External Bundles (prepareTraining / Third-Party Strategies)

RHCharting can ingest arbitrary visualization bundles from outside without importing code from other repositories. Contract: [`docs/rhcharting-bundle-v1.md`](docs/rhcharting-bundle-v1.md).

```bash
python3 bundle_io.py validate examples/demo_bundle_v1.json
python3 bundle_io.py import   examples/demo_bundle_v1.json   # → /?set=demo_preparetraining_rl_policy_1h
# or via HTTP while serve.py is running:
curl -X POST http://127.0.0.1:8765/api/import/bundle -H 'Content-Type: application/json' \
  --data-binary @examples/demo_bundle_v1.json
```

A bundle contains OHLCV bars and optionally `indicators` (e.g. model/policy feeds such as `p_long`, `p_short`, `target_position`, regimes, custom indicators), `trades` (long/short round trips), `metrics` (metric cards), and `notes`. The importer validates the bundle, creates `site/datasets/<id>.js`, and updates `site/datasets/manifest.json`; the dataset then appears in the selector and can be analyzed like any other dataset with drawings, volume profiles, and workspace state.

## Model Packages (rhcharting.model v1)

RHCharting can load interchangeable trained models as self-describing ZIP packages (definition
`model.json`, model artifacts, ready-to-run adapter, pinned dependencies and smoke-test
reference vectors). Contract: [`docs/rhcharting-model-package-v1.md`](docs/rhcharting-model-package-v1.md).

- Open **🧠 Modelle** in the header: drag & drop or pick a model ZIP, review the staged package,
  then **Installieren & testen**. Installation creates an isolated `.venv` inside
  `.rhcharting/models/<id>/`, installs `requirements.txt` and runs the smoke test. Models stay
  local (`.rhcharting/models/`, override with `RHCHARTING_MODEL_DIR`).
- Installed models can be applied to the current chart (**Im Chart anwenden** — enriches the
  existing chart in place with model indicator panes and visible signal markers on the price
  chart, without creating a new dataset; **Aus Chart entfernen** removes them again). Models can
  be evaluated independently (**Bewerten** — own `swing_high_low` labels, metrics and report
  under `results/models/`), inspected and removed (with confirmation incl. generated
  datasets/caches). The API also keeps `POST /api/models/<id>/run` for an optional Bundle-v1
  dataset export.
- CLI: `python3 tools/modelctl.py list|validate|add|remove|run|evaluate|compare` (same
  registry/runner logic as `/api/models/*`).
- First example package: `model_examples/turning_point_baseline_opt/`; analysis report:
  `results/models/turning_point_baseline_opt/analyse-20261229.md`.

## Market Alerts & Rule Engine (rhcharting.alerts v1)

A25 provides a persistent, user-definable alert rule engine for US stocks using Alpaca Market
Data **v2** (default feed `iex`, value from `config/data.json`). Contract and semantics:
[`docs/rhcharting-alerts-v1.md`](docs/rhcharting-alerts-v1.md).

- **Conditions:** price threshold, percent change, RSI, SMA crossover and volume breakout;
  combinable with AND (`logic: all`) or OR (`logic: any`). Signals fire only on the
  false → true transition, with cooldown, `auto`/`manual` re-arm, staleness protection, backoff
  on 429/network errors and clear `missing_keys`/`no_data` states.
- **Persistence:** rules, evaluation state and bounded event history (`max. 1000`) are stored
  atomically in `.rhcharting/alerts/state.json` (override with `RHCHARTING_ALERTS_DIR`). The
  background worker starts with `serve.py` (disable with `RHCHARTING_ALERTS_WORKER=0`); only one
  worker per state directory is allowed (lock file).
- **HTTP API (agent token required):** `GET/POST /api/alerts`, `PUT/DELETE /api/alerts/<id>`,
  `POST /api/alerts/<id>/arm`, `GET /api/alerts/events?after=<id>`,
  `GET /api/alerts/status`, plus dry-run `POST /api/alerts/check` / `/api/alerts/<id>/check`.
  Read-only mode allows reads/checks and rejects writes with `403 READ_ONLY`.
- **CLI:** `python3 tools/alertctl.py list|validate|add|update|remove|enable|disable|arm|events|check|watch`.
- **Channels:** `ui`/`chart` via event API (basis for A26), `log` writes `alert.triggered` to
  `.rhcharting/agent_log.jsonl`, `telegram` is optional via `tools/telegram_send.py` and only
  active with a local `config.json` (`bot_token`, `chat_id`).

### Alarm Dialog, Live Signals & Chart Markers (A26)

- Open **🔔 Alarme** in the header: the dialog lists rules with name, symbol, timeframe,
  condition summary, status (`aktiv`/`pausiert`/`ausgelöst`/`Fehler`), last check and last error,
  with edit, enable/disable, re-arm and delete (confirmed) actions. The editor supports symbol
  selection from `config/data.json` or a custom ticker, timeframes `5m`–`1w`, poll interval,
  AND/OR logic, any number of conditions (`price`, `pct_change`, `rsi`, `sma_cross`,
  `volume_breakout`), cooldown, auto/manual re-arm, channels (`ui`, `chart`, `log`, `telegram`)
  and an active switch. Validation errors from the API are shown per field in German; in
  read-only mode write actions are disabled and rejected with a hint.
- **Regel prüfen** calls `POST /api/alerts/check` (dry run) and shows each condition with its
  current value and whether the rule would trigger now; missing Alpaca keys or stale data are
  shown as readable errors. The engine panel shows worker state, last/next check and errors.
- Live signals are polled via `GET /api/alerts/events?after=<lastId>` (persisted cursor/IDs, so
  events are processed once and reloads do not duplicate toasts). New events show a toast
  (symbol, rule, price, time, direction) and a short WebAudio tone with a mute toggle; the
  browser autoplay block is handled silently. The history lists time, rule, symbol, price and
  channel status with acknowledge and re-arm actions.
- The chart overlay draws labelled horizontal threshold lines for active `price` rules of the
  active symbol (other symbols are hidden) and markers for triggered signals, including an edge
  hint if the event time lies outside the loaded bars. Deleted/disabled rules are removed from
  the overlay; datasets, drawings, indicators and model overlays stay untouched.
- UI modules: `site/alert-dialog.mjs`, `site/alert-overlay.mjs`; tests:
  `tests/test_alert_ui.py`, `tests/test_alert_overlay.py`.

## Workspace State & Configurable Storage

When a dataset is opened, its state is loaded from the server and saved debounced after every change (drawing, adding/removing/configuring indicators, chart settings, volume profiles):

```
<state>/<dataset-id>.json
{
  "version": 1,
  "datasetId": "alpaca-stock_spcx_4h",
  "updatedAt": "2026-12-25T06:59:17Z",
  "drawings": { "version": 3, "drawings": [...] },
  "indicators": { "version": 1, "rows": [...] },
  "appearance": { "version": 2, "appearance": {...} },
  "effects": "on",
  "volumeProfiles": [ { "id": "vp-...", "t1": 1797957900000, "t2": 1798048500000, "bins": 24 } ]
}
```

### Storage Backends (Configurable per Installation)

Open **Storage** (gear button) in the app. Settings are stored only locally in `.rhcharting/storage.json` (excluded via `.gitignore`) and are **not** committed to the repository. Others can clone the repository and choose their own target independently:

- **Local (default):** stores in `.rhcharting/state/` (gitignored). A fresh clone pushes nowhere by default; the bundled `state/` only serves as seed data.
- **GitHub repository:** any `owner/repo`, branch, and path (e.g. a dedicated data repository) through the GitHub Contents API. Token optional in the UI (stored locally in `.rhcharting/github_token` with mode `0600`, never sent back) or via `GITHUB_TOKEN`/`GH_TOKEN`/token file. Our deployment uses local `.rhcharting/storage.json` configured for `rhigazi/RHCharting@main` / `state`.
- **Google Drive:** either a mounted folder (Colab: `/content/drive/MyDrive/…`) or the Drive API with a service account JSON (share the folder with the service account as editor). The API requires `google-api-python-client` + `google-auth` (available in Colab).

Additional notes:

- The former automatic GitHub push of `state/` through local Git is replaced by the storage layer; `/api/sync/status` and **Sync** refer to the configured backend.
- **Data sync** (`cache/`, `site/datasets/`, `config/data.json`, `data/`, `results/` to `origin/main`) is **off** by default and must be explicitly enabled in the storage settings (opt-in for repository owners only). Our instance has it enabled locally.
- Environment overrides: `RHCHARTING_STORAGE_BACKEND`, `RHCHARTING_LOCAL_DIR`, `RHCHARTING_AUTO_SYNC`, `RHCHARTING_GITHUB_REPO`, `RHCHARTING_GITHUB_BRANCH`, `RHCHARTING_GITHUB_PATH`, `RHCHARTING_GITHUB_TOKEN_FILE`, `RHCHARTING_GDRIVE_MODE`, `RHCHARTING_GDRIVE_PATH`, `RHCHARTING_GDRIVE_FOLDER_ID`, `RHCHARTING_GDRIVE_CREDENTIALS`, `RHCHARTING_DATA_SYNC`; alternative config file: `RHCHARTING_STORAGE_CONFIG`.
- Header buttons: **Save** (immediate), **Sync** (immediate sync to the configured target), **JSON export/import** (export/import the complete workspace as backup).
- Note: the repository is public — committed state files with drawings/profiles are visible to everyone.
- Legacy `annotations/<id>.json` files are migrated automatically into the state storage on first load.

## Volume Profile

Activate the **Volume Profile** button, then click two time anchors on the chart. The profile shows the volume distribution across price buckets between the anchors (each bar's volume is distributed evenly across its high-low range, a bar-level estimate similar to Lumen's VPVR):

- **POC** (Point of Control, highest-volume bucket) highlighted with a dashed line
- **Value Area (70%)** around the POC highlighted, VAH/VAL as subtle lines
- Anchor lines can be dragged; delete the selected profile with **Delete/Backspace**, **Esc** cancels placement; multiple profiles per chart are supported
- Metric: number of bars in the range + POC price shown in the label

## VerticalLineAllChart — Global Time Marker

The drawing menu (group **Lines**) includes **VerticalLineAllChart**, which places a vertical time marker visible **across all datasets/charts**:

- Select the menu item → click the chart → the line is placed at the nearest bar timestamp.
- Drag the line to move it; **Delete/Backspace** removes the selected line, **←/→** moves it bar by bar. **Esc** cancels placement; multiple lines are supported.
- Markers are stored centrally in `state/_global_lines.json` (`GET/POST /api/global-lines`), automatically pushed to GitHub, and reprojected for the UTC timestamp when switching symbol/timeframe — the line appears at the same point in time in every chart.
- Display: violet line with halo across the full price range, UTC time label at the top (`YYYY-MM-DD HH:mm`; date only on daily/weekly charts), and handles when selected.

## RSI Lines (Global, Draggable)

The RSI pane (`PINE RSI21`) shows two horizontal, freely draggable lines — defaults **56.38** and **40.33** (readable as red value labels on the right edge):

- Grab a line in the RSI area and drag vertically; the value updates live (0–100, 2 decimals) and the labels on the right show the current value.
- Values are global across all datasets/charts and stored centrally in `state/_rsi_lines.json` (`GET/POST /api/rsi-lines`), automatically pushed to GitHub, and restored in the RSI pane when switching charts (including localStorage fallback).
- The overlay uses its own canvas above the chart and blocks no other drawing/chart interactions.

## Fibonacci Retracement

**Default levels:** `0, 0.382, 0.5, 0.618, 1, 1.382, 1.5, 1.618, 2` — preset in the Lumen drawing setting (dialog "Fibonacci levels") and in the overlay. Levels remain freely adjustable per drawing in the dialog. The Lumen bundles under `site/dist/` (`direct-chunk-NGREFIZB.mjs`, `direct-chunk-BRZQ6UJD.mjs`) are patched accordingly (after a Lumen update, reapply: default array in `fibLevels`/dialog fallback and `DEFAULT_LEVELS` in `site/fib-enhance.mjs`).

Lumen's default Fibonacci lines are 1 px thin and visually subdued. The plugin `site/fib-enhance.mjs` draws clearly visible horizontal lines (1.75 px, dark halo + bright line) over every Fibonacci retracement (Lumen's drawing label `斐波那契`). Level labels still come exclusively from Lumen (left side) to avoid duplicate labels. The original drawing remains fully editable; anchors/levels are read live, and custom `levels` in the style are respected.

**Extra tool "FiboRH":** The drawing menu (Fibonacci & Channels group) includes a separate **FiboRH** item next to "Fibonacci retracement". It uses the same Fibonacci rendering, but the second handle sits at the **38.2% level** instead of 100%: `0% = anchor A`, `38.2% = anchor B` (handle), from which `100% = A + (B − A) / 0.382` is calculated; 0.5, 0.618, 1, 1.382, 1.5, 1.618, and 2 are projected automatically. So you can drag from a swing low to the 38.2% retracement and get the 100% mark and extensions without a second large drag. Levels remain editable in the dialog.

**Click the max label:** Clicking (or double-clicking) the yellow label `Max … % · Price` automatically places a Lumen **text drawing** with the percentage (e.g. `130` for 130.0%) at the extreme point — at the bar time and price of the reached maximum. Repeated clicks do not create duplicates; the text drawing can be edited, moved, and deleted normally.

**Max retracement line:** The overlay also calculates the maximum retracement reached (high/low of bars) within the time range between the two anchors and draws a dashed yellow line with a label there, e.g. `Max 95.0% · 454.71` (on the left near the level labels, with vertical collision avoidance) — directly showing how far the market actually retraced within the Fibonacci range (0% = anchor A, 100% = anchor B; values > 100% mean overshoot).

## Agent Bridge & `chartctl` (A1/A2)

The running chart can be inspected and controlled live by an agent (OpenCode/CLI) while the chart page is open in a browser tab:

- **Transport:** the browser opens a Server-Sent-Events stream (`GET /api/agent/events?dataset=<id>`); commands are sent via `POST /api/agent/command` and executed in the page through Lumen's validated executor (`chart.exec`) or the `rh.*` plugin dispatcher, then returned via `POST /api/agent/result`. Lumen's `agentBridge` is enabled with the exact page origin and a read-only switch.
- **Security:** every `/api/agent/*` endpoint requires the agent token (header `X-Agent-Token`, query `token`, or the same-origin `rh_agent_token` cookie set when loading the chart page). The token lives in `.rhcharting/agent_token` (gitignored, auto-generated by `serve.py`; override with `RH_AGENT_TOKEN`). `RH_AGENT_READONLY=1` rejects all mutating commands with `READ_ONLY`. Only the newest connected tab (or the tab matching `--dataset`) receives commands.
- **CLI:** `python3 tools/chartctl.py` (uses `RH_AGENT_URL` or `http://127.0.0.1:$LUMEN_PINE_PORT` and the token file automatically):

```bash
python3 tools/chartctl.py status
python3 tools/chartctl.py state
python3 tools/chartctl.py shot --out /tmp/opencode/chart-last.png
python3 tools/chartctl.py range --bars 120          # or --from-ms A --to-ms B
python3 tools/chartctl.py draw horizontal --point 1766700000000:212.5 --color accent --style solid
python3 tools/chartctl.py draw trendline --point T1:P1 --point T2:P2
python3 tools/chartctl.py indicator add PINE_RSI21
python3 tools/chartctl.py indicator list
python3 tools/chartctl.py plugin plugins.list
python3 tools/chartctl.py plugin volumeProfile.add --args '{"profile":{"t1":1766700000000,"t2":1766790000000}}'
python3 tools/chartctl.py plugin rsiLines.setLevels --args '{"high":70,"low":30}'
python3 tools/chartctl.py plugin globalLines.add --args '{"time":1766700000000}'
python3 tools/chartctl.py command --json '{"cmd":"getState"}'
```

- **Screenshots** are saved server-side to `/tmp/opencode/chart-last.png` (or `RH_AGENT_SCREENSHOT_DIR`); `shot --out` also copies the file. The JSON result reports `path`, `mimeType`, and `bytes`.
- **Plugin commands (`rh.*`):**
  - `rh.plugins.list`, `rh.volumeProfile.{get,set,add,remove,clear}`
  - `rh.globalLines.{get,set,add,remove,clear}`, `rh.rsiLines.{get,set,setLevels,reset}`
  - `rh.fib.{get,setEnabled}`, `rh.fiftyPercent.{get,add,materialize,clear}`
  - `rh.knockoutLabel.{get,reset}`, `rh.barCount.{get,add,remove,clear}`
- **Pine-Strategie-Loop (A3):** `POST /api/agent/pine` (CLI `chartctl pine run`) schreibt die Quelle nach `pine/<name>.pine`, führt `openpinescript` für den aktiven Datensatz aus (Ergebnisse unter `results/<name>/<datasetId>/`, namespaced pro Strategie+Dataset) und aktualisiert `site/datasets/<datasetId>.js` mit Plots/Trades/Performance. Der Browser erhält ein SSE-`reload`-Event, lädt das Dataset neu und behält Zeichnungen/Indikatorzustand (Workspace-State). Fehler kommen als strukturierte Meldung zurück (`PINE_ERROR`, `DATASET_NOT_FOUND`, …).

```bash
python3 tools/chartctl.py pine run --name my_sma --file pine/my_sma.pine
python3 tools/chartctl.py pine run --name my_sma --source $'//@version=5\nstrategy("t")\nplot(ta.sma(close, 5), "SMA5")\n'
```

- **Aktionslog, Bestätigungen & Undo (A5):** Jeder ausgeführte Agent-Befehl wird mit Zeit, Dataset, Befehl und Ergebnis in `.rhcharting/agent_log.jsonl` protokolliert (`GET /api/agent/log`, `chartctl log`). Destruktive Befehle (`removeDrawing`, `removeIndicator`, `remove*`/`clear`/`reset`-Plugin-Befehle, …) benötigen `--confirm` bzw. `confirm: true` (oder `RH_AGENT_ALLOW_DESTRUCTIVE=1`). Der Undo-Stack (`chartctl command --json '{"cmd":"rh.agent.undo"}'`) macht die letzten Zeichnungs-/Indikatoränderungen des Agenten rückgängig; `rh.agent.history` listet den Stack (ohne Snapshots).

```bash
python3 tools/chartctl.py --confirm command --json '{"cmd":"removeDrawing","index":0}'
python3 tools/chartctl.py command --json '{"cmd":"rh.agent.undo"}'
python3 tools/chartctl.py log --limit 20
```

- **KI-Kontext & Chart-Analyse (A6):** `GET /api/agent/context?dataset=<id>&format=json|md` bzw. `chartctl context [--format json|md] [--bars N] [--drawings N] [--trades N] [--indicators N]` liefert einen kompakten, deterministischen Kontext (sichtbarer Range aus dem Live-Chart-State, letzte Bars/Preiszusammenfassung, Indikatorwerte, Zeichnungen, Trades/Backtest-Kennzahlen, Plugin-Zustände, Hinweise bei fehlenden Daten). Ausgabe ist größenbegrenzt und enthält keine Secrets.

```bash
python3 tools/chartctl.py context --format md --bars 20
python3 tools/chartctl.py --dataset alpaca-stock_aapl_5m context --format json
```

- **Strategie-Vergleich & Parameter-Sweep (A7):** `POST /api/agent/pine/sweep` (CLI `chartctl pine sweep`) testet ein validiertes Parameter-Grid (max. 30 Läufe; Parameter ersetzen `{{platzhalter}}` oder `input.*()`-Defaults) gegen den aktiven Datensatz. Ergebnisse liegen je Variante unter `results/sweeps/<name>/<datasetId>/<variante>/` inkl. `comparison.json`/`comparison.md`; einzelne Fehlschläge brechen den Lauf nicht ab. `POST /api/agent/pine/sweep/load` (CLI `chartctl pine load --variant <id>`) lädt die beste/gewählte Variante per SSE-Reload in den Chart, ohne den Workspace-State (Zeichnungen/Indikatoren) zu ändern.

```bash
python3 tools/chartctl.py pine sweep --name my_sweep --file pine/sma_cross.pine --grid '{"fast":[20,38,50],"slow":[80]}' --format md
python3 tools/chartctl.py pine load --name my_sweep --variant 01_fast-20_slow-80
```

- **KI-Screener & Watchlist (A8):** `POST /api/agent/screen` (CLI `chartctl screen`) wertet Kriterien wie RSI, SMA-Crossover, prozentuale Veränderung über N Bars und Volumen-Ausbruch über `site/datasets/manifest.json` aus (AND-Kombination, Score/Sortierung, JSON + Markdown, fehlende/kaputte Datasets werden mit Hinweis übersprungen). In der Chart-UI gibt es ein Watchlist-Panel; Klick auf einen Treffer öffnet den Datensatz per `?set=<id>`.

```bash
python3 tools/chartctl.py screen --criteria '{"all":[{"type":"rsi","op":"below","value":35},{"type":"pct_change","bars":5,"op":">=","value":-100}]}' --symbols AAPL --timeframes 5m --format md
```

- **Eingebetteter Agent-Dialog (A4):** Chat-Panel in der Chart-UI (`💬 Agent`) mit persistenter Session (`.rhcharting/chat_session.json`), Verlauf (`.rhcharting/chat_history.json`), gestreamten Antworten/Tool-Status über `POST /api/chat/message` + SSE `GET /api/chat/events?job=…` und sichtbaren Berechtigungen (lesen/schreiben/ausführen). Der gekapselte Adapter `agent_chat.py` nutzt standardmäßig `opencode run --format json --session …`; Chart-Kontext und Screenshot werden serverseitig mitgeschickt, Secrets bleiben serverseitig. Timeout für Agentenläufe ist `RH_CHAT_TIMEOUT` (Sekunden, Standard 1800); bei Timeout oder manuellem Abbruch (`POST /api/chat/cancel`) wird die gesamte Prozessgruppe beendet, die Teilantwort bleibt mit Status `timeout`/`cancelled` erhalten. Weitere Endpunkte: `GET /api/chat/config|history|providers`, `POST /api/chat/session` (optional `reset: true`), `POST /api/chat/config`, `POST /api/chat/config/test`.

- **KI-Konfiguration (A20):** Über `⚙ KI` im Chart-Dialog und im Pop-out (`chat.html`) lassen sich Adapter, Provider, Modell (`provider/model#variant`), Timeout und Bildunterstützung einstellen. Modellliste kommt aus `opencode models`, manuelle Eingabe ist möglich; lokale OpenAI-kompatible KIs (Ollama/LM Studio/vLLM) werden über Base-URL, Modellname und optionalen API-Key angebunden. Verbindungstest (`POST /api/chat/config/test`) prüft OpenCode-Modelle, einen lokalen `/models`-/Mini-Ping-Endpunkt bzw. acpx/Agent-CLI. Secrets liegen **außerhalb des Repos** in `~/.config/rhcharting/chat_config.json` (überschreibbar per `RH_CHAT_CONFIG`, Rechte `0600`; lokale OpenCode-Provider-Datei `opencode-local.json` daneben), werden nie im Klartext an den Client geloggt oder auditiert und nur maskiert angezeigt. Änderungen sind token-/cookie-geschützt und werden ohne Secrets auditiert (`chat.config`).

- **Weitere ACP-Agenten über acpx (A21):** `acpx` ist als npm-Abhängigkeit gepinnt (`0.27.4`, Node ≥ 22.13); einmalig `npm install` im Projektordner ausführen. Der `AcpxAdapter` startet die Node-Bridge `acpx_bridge.mjs`, die pi Coding Agent (`pi`), Claude Code (`claude`), Codex CLI (`codex`) oder einen eigenen ACP-Befehl über `acpx/runtime` nutzt. Voraussetzungen je Agent: CLI installiert und eingeloggt (siehe `ACP_AGENTS` in `agent_config.py`); `POST /api/chat/config/test` meldet fehlendes `acpx`, fehlende Node-Version oder fehlende Agent-CLI klar. Permission-Requests laufen über `acpx_policy.py` und dieselbe serverseitige A12-Allowlist wie OpenCode (nur Chart/Pine, `python3 tools/chartctl.py …` ohne Metazeichen, Schreibpfade `pine/`, `results/`, Chart-State; Software-Code/Secrets/generische Shell bleiben gesperrt). Sessions, Verlauf, Leeren (`delete_session`), Timeout/Abbruch und tool-first-Kontext funktionieren; Bildanhang ist pro ACP-Agent transparent deaktiviert, bis er im KI-Dialog aktiviert wird.

- **Tests:** `python3 -m pytest tests/ -q` covers validation, read-only, confirmations, action log, undo controller, pine loop (fake + real openpinescript smoke), queue/timeout, screenshot storage, auth/cookie, SSE roundtrip, pine endpoint reload, all `rh.*` plugin commands (Node dispatcher tests), chart context, parameter sweep/load, screener + watchlist UI, embedded chat adapter/HTTP/DOM streaming, KI-Konfiguration (Maskierung, Dateirechte, Verbindungstest, UI-Harness) und ACP-/acpx-Adapter (Fake-Bridge, Permission-Ablehnung, Timeout/Abbruch, Clear). Requires a browser tab on the chart for live use.

## Data & Pipeline

- `check_openpinescript_version.py`: compares the installed `openpinescript` version with PyPI (optional `--install`)
- `fetch_data.py`: Alpaca Market Data (IEX); keys from ENV / `.env` / Colab secrets (`APCA_API_KEY_ID`, `APCA_API_SECRET_KEY`)
- `batch_stocks.py`: resampling (intraday session-relative from 09:30 ET, 1d/1w from daily data), OpenPineScript runs, invokes `build_data.py`; configured via `STOCKS_SYMBOLS`, `STOCKS_TIMEFRAMES`, `SMA_FAST`, `SMA_SLOW`, `RSI_PERIOD`
- `build_data.py`: generates `site/data.js`, `site/datasets/<id>.js`, and `manifest.json`
- `pine/`: `sma_cross.pine`, `rsi21.pine`
- `results/`: `sma_cross/` (`chart.csv`, `trades.csv`, `summary.json`), `rsi21/chart.csv`

Known limitation: daily/weekly data from Alpaca IEX is not split-adjusted; backtests across splits (e.g. NVDA 2021, AAPL 2020, AMZN/GOOG 2022) can be distorted.
