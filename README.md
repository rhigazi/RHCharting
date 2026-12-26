# RHCharting — Lumen × OpenPineScript

Interaktive Chart- und Backtest-Arbeitsfläche für US-Aktien: **Lumen 0.10.1** als Chart-UI,
**OpenPineScript** für Pine-v5-Strategie/Indikator-Berechnung, **Alpaca IEX** als Datenquelle.

- **42 Datensätze:** GOOG, AAPL, AMZN, JPM, SPCX, NVDA, MSFT × 5m, 15m, 1h, 4h, 1d, 1w
- **Indikatoren:** SMA 38, SMA 80 (Overlay) + RSI 21 (eigenes Pane)
- **Pine-Strategie:** SMA-38/80-Crossover (`pine/sma_cross.pine`), Backtest via `openpinescript`
- **Range Volume Profile:** eigenes Lumen-Plugin (`site/volume-profile.mjs`)
- **Fib-Retracement-Klarheit:** Overlay (`site/fib-enhance.mjs`) mit kräftigen, kontrastreichen Level-Linien (die originalen Lumen-Labels bleiben unverändert)
- **Vollflächiges Layout:** Chart nutzt die volle Browserbreite und die sichtbare Viewport-Höhe unter dem Header
- **Persistenter Workspace-State** pro Datensatz in `state/<dataset-id>.json`, automatisch nach GitHub gepusht

## Daten & Ticker (inkrementeller Abruf, UI-verwaltet)

Button **⬇ Daten** oben öffnet den Daten-Manager:

- **Ticker-Liste verwalten:** konfigurierte Symbole werden als Chips angezeigt (× entfernt), neue Ticker
  über das Eingabefeld + „Hinzufügen“ (Großbuchstaben/Zahlen/`.`/`-`, z. B. `AAPL`, `BRK.B`, max. 50).
  Änderungen werden automatisch in `config/data.json` gespeichert und nach GitHub gepusht.
- **Timeframes:** Checkboxen (`5m, 15m, 1h, 4h, 1d, 1w`) bestimmen, welche Datasets beim Abruf gebaut werden.
- **⬇ Fehlende Daten abrufen:** startet einen Hintergrundjob (`POST /api/data/fetch`):
  - liest pro Symbol `cache/<SYM>_5Min_<start>.csv` und `cache/<SYM>_1Day_<start>.csv`
  - ruft bei Alpaca **nur Bars ab dem letzten gecachten Zeitstempel** ab (bzw. komplett ab Start, wenn
    die Cache-Datei fehlt) und merged/dedupliziert sie
  - baut anschließend die Datasets über `batch_stocks.py` (nur konfigurierte Symbole/Timeframes) neu
  - committet/pusht die Datenpfade (`cache/`, `config/data.json`, `site/datasets/`, `site/data.js`,
    `data/`, `results/`) automatisch nach GitHub (`chore(data): …`), damit die Rohdaten nicht erneut
    geladen werden müssen.
- Fortschritt, Log und Ergebnis werden live im Dialog angezeigt (`GET /api/data/status`); während des
  Laufs ist der Button gesperrt. Der Pill `Daten: N Ticker` zeigt die konfigurierte Anzahl.
- **Voraussetzung:** Alpaca-Keys `APCA_API_KEY_ID` / `APCA_API_SECRET_KEY` in ENV, `.env`
  (z. B. `/tmp/opencode/alpaca.env` oder `/content/prepareTraining/.env`; das Daily-Notebook schreibt
  sie aus Colab-Secrets nach `/tmp/opencode/alpaca.env`).
- Die Rohdaten-Caches unter `cache/` sind jetzt **im Git getrackt** (nicht mehr in `.gitignore`).

## Tagesstart – beide Repos

`Daily_Start_Colab.ipynb` (auch als Kopie unter `/content/Daily_Start_Colab.ipynb`) ist das
Tages-Notebook für die getrennte Zusammenarbeit mit **prepareTraining**:

1. holt/aktualisiert `rhigazi/RHCharting` (`/content/RHCharting`) und `rhigazi/prepareTraining`
   (`/content/prepareTraining`) per `git pull --rebase --autostash`
2. zeigt die letzten Commits, vorhandene `state/`-Dateien und die zuletzt geänderten
   prepareTraining-Experimente
3. startet den RHCharting-Server (Port 8765, oder nächster freier Port) inkl. Colab-Link
4. startet die prepareTraining-PM-App über deren `app/start_colab.py`

Optional wird ein Colab-Secret `GITHUB_TOKEN` nach `/tmp/opencode/github_token` geschrieben,
damit der automatische State-Push aus der frischen Runtime funktioniert.

## Schnellstart

In Colab: `Lumen_x_OpenPineScript_Colab.ipynb` von oben nach unten ausführen (schreibt die Dateien,
baut die 42 Datensätze und startet `serve.py`). Voraussetzungen: `pip install openpinescript pandas`,
`npm install` (für `lumen-ohlcv`).

Lokal / in einer bestehenden Runtime:

```bash
cd /content/lumen_pine
python3 batch_stocks.py          # Daten cachen + 42 Datasets + Backtests bauen (ohne --refresh aus cache/)
python3 serve.py                 # http://127.0.0.1:8765  (Port via LUMEN_PINE_PORT)
```

`serve.py` serviert `site/` und stellt die State-API bereit.

## externe Bundles (prepareTraining / fremde Strategien)

RHCharting kann beliebige Visualisierungs-Bundles von außen aufnehmen, ohne Code aus anderen Repos
zu importieren. Vertrag: [`docs/rhcharting-bundle-v1.md`](docs/rhcharting-bundle-v1.md).

```bash
python3 bundle_io.py validate examples/demo_bundle_v1.json
python3 bundle_io.py import   examples/demo_bundle_v1.json   # → /?set=demo_preparetraining_rl_policy_1h
# oder per HTTP, während serve.py läuft:
curl -X POST http://127.0.0.1:8765/api/import/bundle -H 'Content-Type: application/json' \
  --data-binary @examples/demo_bundle_v1.json
```

Ein Bundle enthält OHLCV-Bars und optional `indicators` (z. B. Modell-/Policy-Feeds wie `p_long`,
`p_short`, `target_position`, Regime, eigene Indikatoren), `trades` (Long/Short-Roundtrips),
`metrics` (Kennzahlen-Karten) und `notes`. Der Importer validiert das Bundle, erzeugt
`site/datasets/<id>.js` und ergänzt `site/datasets/manifest.json`; danach ist der Datensatz im
Umschalter verfügbar und kann wie jeder andere Datensatz mit Zeichnungen, Volume-Profilen und
Workspace-State analysiert werden.

## Workspace-State & konfigurierbarer Speicher

Beim Öffnen eines Datensatzes wird der Zustand vom Server geladen und nach jeder Änderung
(Zeichnung, Indikator hinzufügen/entfernen/Parametern, Chart-Einstellungen, Volume-Profile)
entprellt gespeichert:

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

### Speicher-Backends (pro Installation konfigurierbar)

In der App oben **⚙ Speicher** öffnen. Die Einstellungen landen nur lokal in
`.rhcharting/storage.json` (per `.gitignore` ausgeschlossen) und werden **nicht** ins Repo
committet. Andere Personen können das Repo klonen und unabhängig ihr eigenes Ziel wählen:

- **Lokal (Default):** speichert in `.rhcharting/state/` (gitignored). Ein frischer Klon pusht
  standardmäßig nirgendwohin; das mitgelieferte `state/` dient nur als Startdaten/Seed.
- **GitHub-Repo:** beliebiges `owner/repo`, Branch und Pfad (z. B. eigenes Daten-Repo) über die
  GitHub Contents-API. Token optional in der UI (wird lokal in `.rhcharting/github_token` mit
  Rechten `0600` gespeichert und nie zurückgesendet) oder über `GITHUB_TOKEN`/`GH_TOKEN`/Token-Datei.
  Unser Betrieb nutzt die lokale Konfiguration `.rhcharting/storage.json` mit
  `rhigazi/RHCharting@main` / `state`.
- **Google Drive:** entweder gemounteter Ordner (Colab: `/content/drive/MyDrive/…`) oder Drive-API
  mit Service-Account-JSON (Ordner mit dem Service-Account als Bearbeiter teilen). Benötigt für die
  API `google-api-python-client` + `google-auth` (in Colab vorhanden).

Weitere Hinweise:

- Der frühere automatische GitHub-Push von `state/` per lokalem Git ist durch die Storage-Schicht
  ersetzt; `/api/sync/status` und **☁ Sync** beziehen sich auf das konfigurierte Backend.
- **Datensync** (`cache/`, `site/datasets/`, `config/data.json`, `data/`, `results/` nach `origin/main`)
  ist standardmäßig **aus** und muss in den Speicher-Einstellungen explizit aktiviert werden
  (Opt-in nur für Repo-Besitzer). Unsere Instanz hat es lokal aktiviert.
- Environment-Overrides: `RHCHARTING_STORAGE_BACKEND`, `RHCHARTING_LOCAL_DIR`,
  `RHCHARTING_AUTO_SYNC`, `RHCHARTING_GITHUB_REPO`, `RHCHARTING_GITHUB_BRANCH`,
  `RHCHARTING_GITHUB_PATH`, `RHCHARTING_GITHUB_TOKEN_FILE`, `RHCHARTING_GDRIVE_MODE`,
  `RHCHARTING_GDRIVE_PATH`, `RHCHARTING_GDRIVE_FOLDER_ID`, `RHCHARTING_GDRIVE_CREDENTIALS`,
  `RHCHARTING_DATA_SYNC`; abweichende Konfigurationsdatei: `RHCHARTING_STORAGE_CONFIG`.
- Buttons im Header: **💾 Speichern** (sofort), **☁ Sync** (sofortiger Sync ins konfigurierte Ziel),
  **↗ JSON / ↙ JSON** (kompletter Workspace als Sicherung exportieren/importieren).
- Hinweis: Das Repo ist öffentlich — committete State-Dateien mit Zeichnungen/Profilen sind sichtbar.
- Alte `annotations/<id>.json`-Dateien werden beim ersten Laden automatisch in den State-Speicher migriert.

## Volume Profile

Button **📊 Volume Profile** aktivieren, dann zwei Zeit-Anker im Chart anklicken. Das Profil zeigt
die Volumenverteilung nach Preis-Buckets zwischen den Ankern (Volumen jeder Kerze gleichmäßig über
ihre High-Low-Spanne verteilt, Bar-Level-Schätzung analog zu Lumens VPVR):

- **POC** (Point of Control, höchstes Volumen-Bucket) heller hervorgehoben + gestrichelte Linie
- **Value Area (70 %)** um das POC hervorgehoben, VAH/VAL als dezente Linien
- Ankerlinien lassen sich per Drag verschieben; ausgewähltes Profil mit **Entf/Backspace** löschen,
  **Esc** bricht das Setzen ab; mehrere Profile pro Chart möglich
- Metrik: Anzahl Bars im Zeitraum + POC-Preis im Label

## VerticalLineAllChart — globale Zeitmarkierung

Im Zeichenmenü (Gruppe **Lines**) gibt es den Eintrag **VerticalLineAllChart**. Damit setzt man eine
vertikale Zeitmarkierung, die **in allen Datensätzen/Charts** sichtbar ist:

- Menüpunkt wählen → in den Chart klicken → Linie wird am nächstgelegenen Bar-Zeitpunkt gesetzt.
- Linie ziehen verschiebt sie; **Entf/Backspace** löscht die ausgewählte Linie, **←/→** verschiebt
  sie bar-weise. **Esc** bricht das Setzen ab; mehrere Linien möglich.
- Die Markierungen werden zentral in `state/_global_lines.json` gespeichert (`GET/POST /api/global-lines`),
  automatisch nach GitHub gepusht und beim Wechsel von Symbol/Timeframe anhand des UTC-Zeitstempels
  neu projiziert — die Linie steht also in jedem Chart an derselben zeitlichen Stelle.
- Anzeige: violette Linie mit Halo über die gesamte Preisspanne, UTC-Zeitlabel oben
  (`YYYY-MM-DD HH:mm`, bei Tages-/Wochencharts nur Datum) und Anfasser bei Auswahl.

## RSI-Linien (global, verschiebbar)

Im RSI-Pane (`PINE RSI21`) werden zwei horizontale, frei verschiebbare Linien angezeigt — Standardwerte
**56.38** und **40.33** (an der rechten Kante als rote Wert-Labels ablesbar):

- Linie im RSI-Bereich mit der Maus anfassen und vertikal ziehen; der Wert aktualisiert sich live
  (0–100, 2 Nachkommastellen) und die Labels rechts zeigen den aktuellen Stand.
- Die Werte gelten global über alle Datensätze/Charts und werden zentral in `state/_rsi_lines.json`
  gespeichert (`GET/POST /api/rsi-lines`), automatisch nach GitHub gepusht und beim Chartwechsel
  wieder im RSI-Pane angezeigt (inkl. localStorage-Fallback).
- Overlay liegt als eigenes Canvas über dem Chart und blockiert keine anderen Zeichen-/Chart-Interaktionen.

## Fibonacci-Retracement

**Standard-Level:** `0, 0.382, 0.5, 0.618, 1, 1.382, 1.5, 1.618, 2` — voreingestellt in der
Lumen-Zeichnungs-Einstellung (Dialog „Fibonacci levels“) und im Overlay. Die Level können pro
Zeichnung im Dialog weiterhin frei angepasst werden. Die Lumen-Bundles unter `site/dist/`
(`direct-chunk-NGREFIZB.mjs`, `direct-chunk-BRZQ6UJD.mjs`) sind dafür entsprechend gepatcht
(bei einem Lumen-Update erneut setzen: Default-Array in `fibLevels`/Dialog-Fallback und
`DEFAULT_LEVELS` in `site/fib-enhance.mjs`).

Lumens Standard-Fib-Linien sind 1 px dünn und farblich zurückhaltend. Das Plugin `site/fib-enhance.mjs`
zeichnet über jedes Fibonacci-Retracement (`斐波那契`) klar sichtbare horizontale Linien (1,75 px,
dunkler Halo + helle Linie). Die Level-Labels kommen weiterhin ausschließlich von Lumen (links),
damit nichts doppelt beschriftet wird. Die Original-Zeichnung bleibt voll editierbar; Anker/Level
werden live gelesen, eigene `levels` im Stil werden berücksichtigt.

**Zusatz-Tool „FiboRH“:** Im Zeichenmenü (Gruppe Fibonacci & Kanäle) steht neben „Fibonacci retracement“
ein eigener Eintrag **FiboRH** bereit. Er nutzt dieselbe Fib-Darstellung, aber der zweite Anfasser
sitzt auf dem **38,2 %-Level** statt auf 100 %: `0 % = Anker A`, `38,2 % = Anker B` (Handle), daraus
wird `100 % = A + (B − A) / 0,382` berechnet; 0.5, 0.618, 1, 1.382, 1.5, 1.618 und 2 werden automatisch
mitprojiziert. So kann man z. B. vom Swing-Low bis zum 38,2-%-Retracement ziehen und erhält die
100-%-Marke und Extensions ohne zweiten großen Drag. Die Level bleiben im Dialog editierbar.

**Klick auf das Max-Label:** Ein Klick (oder Doppelklick) auf das gelbe Label `Max … % · Preis`
legt automatisch eine Lumen-**Textzeichnung** mit der Prozentzahl (z. B. `130` für 130,0 %) am
Extrempunkt an — also an der Bar-Zeit und dem Preis des erreichten Maximums. Mehrfaches Klicken
erzeugt kein Duplikat; die Textzeichnung ist normal editierbar/verschiebbar/löschbar.

**Max-Retracement-Linie:** Zusätzlich berechnet das Overlay im Zeitbereich zwischen den beiden Ankern
den maximal erreichten Retracement-Grad (High/Low der Bars) und zeichnet dort eine gestrichelte
gelbe Linie mit Label, z. B. `Max 95.0 % · 454,71` (links bei den Level-Beschriftungen, mit vertikaler Kollisionsvermeidung) — so ist direkt ablesbar, wie weit der Markt
innerhalb des Fib-Bereichs tatsächlich retraced ist (0 % = Anker A, 100 % = Anker B; Werte > 100 %
bedeuten ein Überschießen).

## Daten & Pipeline

- `fetch_data.py`: Alpaca Market Data (IEX), Keys aus ENV / `.env` / Colab-Secrets (`APCA_API_KEY_ID`, `APCA_API_SECRET_KEY`)
- `batch_stocks.py`: Resampling (Intraday session-relativ ab 09:30 ET, 1d/1w aus Tagesdaten), OpenPineScript-Runs, Aufruf von `build_data.py`; Konfiguration über `STOCKS_SYMBOLS`, `STOCKS_TIMEFRAMES`, `SMA_FAST`, `SMA_SLOW`, `RSI_PERIOD`
- `build_data.py`: erzeugt `site/data.js`, `site/datasets/<id>.js` und `manifest.json`
- `pine/`: `sma_cross.pine`, `rsi21.pine`
- `results/`: `sma_cross/` (`chart.csv`, `trades.csv`, `summary.json`), `rsi21/chart.csv`

Bekannte Limitation: Tages-/Wochendaten von Alpaca IEX sind nicht split-adjustiert; Backtests über
Splits (z. B. NVDA 2021, AAPL 2020, AMZN/GOOG 2022) können dadurch verzerrt sein.
