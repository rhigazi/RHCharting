# RHCharting Alerts v1 — Regelwerk und Polling-Engine (A25)

Dieses Dokument beschreibt das Regel-Schema `rhcharting.alerts` v1, die
Auswertungs-/Durchbruchsemantik, Persistenz, HTTP-API, CLI und Kanäle. Die
fachliche Grundlage ist US-8 (`wissen/projekt/user-stories/us-8-kursalarme-regelwerk.md`).

## Regelmodell

Eine Regel ist ein JSON-Objekt:

```json
{
  "id": "rule-1",
  "name": "AAPL über 200",
  "enabled": true,
  "symbol": "AAPL",
  "feed": "iex",
  "timeframe": "5m",
  "pollSeconds": 30,
  "logic": "all",
  "conditions": [
    {"id": "c1", "type": "price", "op": ">", "value": 200}
  ],
  "trigger": {
    "cooldownSeconds": 300,
    "rearm": "auto",
    "maxStalenessSeconds": 300
  },
  "channels": ["ui", "chart", "log"]
}
```

| Feld | Bedeutung |
|---|---|
| `id` | Optional bei Anlage; sonst `rule-1`, `rule-2`, … Muster `^[a-z0-9][a-z0-9_-]{1,63}$` |
| `name` | Pflicht, 1–120 Zeichen |
| `enabled` | Bool, Standard `true`; deaktivierte Regeln werden nicht geprüft |
| `symbol` | US-Ticker, 1–10 Zeichen `A–Z 0–9 . -` (wird großgeschrieben) |
| `feed` | `iex` (Standard) oder `sip`; fehlt er, gilt der Wert aus `config/data.json` |
| `timeframe` | `5m`, `15m`, `1h`, `4h`, `1d`, `1w` |
| `pollSeconds` | Prüfintervall in Sekunden, ganze Zahl 1–86400 (Standard 60) |
| `logic` | `all` = UND (Standard), `any` = ODER |
| `conditions` | 1–20 Bedingungen, siehe unten |
| `trigger.cooldownSeconds` | 0–604800; verhindert Mehrfachsignale im Fenster |
| `trigger.rearm` | `auto` (Standard) oder `manual` |
| `trigger.maxStalenessSeconds` | 1–86400 (Standard 300); Staleness-Grenze |
| `channels` | Liste (oder Bool-Objekt) aus `ui`, `chart`, `log`, `telegram`; Standard `["ui","chart","log"]` |

### Bedingungen

Jede Bedingung hat `id` (optional, sonst `c1`, `c2`, …; eindeutig, max. 40 Zeichen),
`type` und typspezifische Felder. `op` akzeptiert `>`, `>=`, `<`, `<=` sowie als
Alias `above`/`below`. Preise sind US-Aktienkurse in USD.

| Typ | Felder | Erfüllt, wenn … |
|---|---|---|
| `price` | `op`, `value` (> 0) | aktueller Kurs `value`-Vergleich erfüllt |
| `pct_change` | `bars` (1–5000), `value` (Prozent), `op` | Veränderung des letzten abgeschlossenen Close gegenüber dem Close vor `bars` Bars |
| `rsi` | `period` (2–500), `value` (0–100), `op` | RSI(period) des letzten abgeschlossenen Bars |
| `sma_cross` | `fast` (1–1000), `slow` (2–2000, `slow > fast`), `direction` (`bullish`/`bearish`/`any`) | Crossover zwischen vorletztem und letztem abgeschlossenen Bar |
| `volume_breakout` | `bars` (1–5000), `multiplier` (> 0) | Volumen des letzten Bars ≥ `multiplier` × Durchschnitt der vorherigen `bars` Bars |

`price` nutzt den aktuellen Snapshot (`latestTrade`, Hilfsweise `latestBar`/`dailyBar`)
aus Alpaca v2 mit dem Regel-`feed`. Indikatoren (`pct_change`, `rsi`, `sma_cross`,
`volume_breakout`) nutzen ausschließlich **abgeschlossene Bars** des konfigurierten
Timeframes — der noch laufende Bar wird verworfen (kein Lookahead). Gemischte Regeln
werten Preis und Bars im selben Poll aus; alle/any Bedingungen müssen gemeinsam
erfüllt sein.

### Gleichheit und Durchbruch

- Vergleiche sind exakt (IEEE-Gleitkomma, **kein Epsilon**): `price > 100` ist bei
  Kurs `100` falsch, `price >= 100` wahr.
- Ein Signal wird nur beim Übergang **vorher nicht erfüllt → jetzt erfüllt** ausgelöst.
  Der erste Poll startet mit `wasTrue = false`; ein bereits erfüllter Zustand löst
  daher beim ersten Poll aus.
- Dauerhaftes Erfüllen löst nicht erneut aus. `rearm: auto` schärft automatisch,
  sobald die kombinierte Bedingung wieder falsch ist. `rearm: manual` bleibt nach
  dem Auslösen stumm bis `POST /api/alerts/<id>/arm` bzw. `alertctl arm <id>`.
- `cooldownSeconds` unterdrückt neue Trigger innerhalb des Fensters nach dem letzten
  Trigger; danach ist wieder ein frischer Übergang nötig.
- Derselbe abgeschlossene Bar (`lastTriggerKey = bar:<ts>`) löst nicht doppelt aus,
  auch nicht nach manuellem Re-Arm.

### Staleness, Marktruhe, Fehler

- Ist der Snapshot-Kurs älter als `maxStalenessSeconds`, wird die Regel nicht
  ausgewertet (`status: stale`) und löst kein Signal aus.
- Für Bar-Regeln gilt eine Grenze von `max(maxStalenessSeconds, 3 × Timeframe)`;
  ältere Bars führen zu `status: stale` (z. B. Marktruhe am Wochenende).
- Leere Daten/keine abgeschlossenen Bars → `status: no_data`; unbekanntes Symbol →
  `status: error` mit `lastErrorCode: UNKNOWN_SYMBOL`; fehlende Alpaca-Keys →
  `status: missing_keys` mit klarer Meldung, kein Absturz.
- HTTP 429 und Netzwerk-/Serverfehler sind `retryable`: exponentieller Backoff
  (2 s, 4 s, 8 s … max. 300 s), sichtbar in `nextCheckAt`/`consecutiveFailures`.
  Andere Fehler warten ein normales Poll-Intervall.
- Nur ein Worker pro Zustandsverzeichnis (Lock `worker.lock`), keine überlappenden
  Polls im Worker-Thread.

## Persistenz

Alles liegt atomar (Lock-Datei + `os.replace`) in `.rhcharting/alerts/state.json`;
das Verzeichnis ist per ENV `RHCHARTING_ALERTS_DIR` überschreibbar. Enthalten sind
Regeln, Auswertungszustand je Regel (Vorwert, Re-Arm, Cooldown, Fehler, letzter
Bar/Preis) und die Ereignishistorie (maximal 1000 Einträge, älteste werden rotiert;
IDs bleiben monoton). Ein Neustart stellt Regeln, Trigger-Zustand und Ereignisse
wieder her. Der Hintergrund-Worker in `serve.py` lässt sich per
`RHCHARTING_ALERTS_WORKER=0` abschalten.

## Ereignisformat

```json
{
  "id": 7,
  "at": "2026-12-29T15:00:00Z",
  "ts": 1798556400.0,
  "ruleId": "rule-1",
  "ruleName": "AAPL über 200",
  "symbol": "AAPL",
  "feed": "iex",
  "timeframe": "5m",
  "price": 201.25,
  "direction": "above",
  "condition": "price > 200",
  "conditions": [
    {"id": "c1", "type": "price", "matched": true, "op": ">", "threshold": 200, "value": 201.25}
  ],
  "details": [],
  "channels": {
    "ui": "ok",
    "chart": "ok",
    "log": "ok",
    "telegram": "skipped"
  }
}
```

Kanalstatus: `ok`, `skipped` (nicht gewählt oder Telegram nicht konfiguriert),
`pending` (kurzzeitig vor Zustellung) oder `error: …`. `ui`/`chart` gelten als
zugestellt, sobald das Ereignis über die Ereignis-API abrufbar ist. `log` schreibt
`alert.triggered` in `.rhcharting/agent_log.jsonl` (ohne Secrets). `telegram` nutzt
`tools/telegram_send.py` nur bei vorhandener `config.json` mit `bot_token`/`chat_id`;
Fehler werden im Kanalstatus protokolliert und blockieren andere Kanäle nicht. Der
Trigger-Zustand wird vor der Zustellung gespeichert, sodass es nach einem Neustart
keinen Doppelversand gibt.

## HTTP-API

Alle Endpunkte unter `/api/alerts` benötigen das Agent-Token (`X-Agent-Token`,
`?token=`, Cookie oder bestehende Auth-Muster). Im Read-only-Modus sind GET- und
Trockenlauf-Checks erlaubt; Schreibzugriffe (POST/PUT/DELETE/arm) liefern
`403 READ_ONLY`. Schreibzugriffe und Checks werden im Agent-Log auditiert; Keys
erscheinen nie in Antworten oder Logs. Fehlerformat:
`{"ok": false, "error": {"code": "...", "message": "...", "path": "$..."}}`.

| Methode | Pfad | Beschreibung |
|---|---|---|
| GET | `/api/alerts` | Regeln auflisten (`{"ok":true,"rules":[…]}`) |
| POST | `/api/alerts` | Regel anlegen; 200 mit `rule` |
| PUT | `/api/alerts/<id>` | Regel teilweise aktualisieren (Merge; Definition ändert Zustand) |
| DELETE | `/api/alerts/<id>` | Regel löschen |
| POST | `/api/alerts/<id>/arm` | Manuell neu schärfen (`armed=true`, `wasTrue=false`) |
| GET | `/api/alerts/events?after=<id>&limit=<n>` | Ereignisse mit ID > `after` (limit 1–500, Standard 100; optional `ruleId`) |
| GET | `/api/alerts/status` | Worker-/Regelstatus: Laufzustand, letzte/nächste Prüfung, Fehler, Fehlergrund, Preise, Events-Zähler |
| POST | `/api/alerts/check` | Trockenlauf: `{"rule":{…}}` oder `{"id":"rule-1"}` |
| POST | `/api/alerts/<id>/check` | Trockenlauf für gespeicherte Regel |

Trockenlauf-Antworten enthalten `evaluated`, `matched`, `wouldTrigger`, `details`
sowie `error` (`MISSING_KEYS`, `STALE`, …) und verändern keinen Zustand.

### Fehlercodes der Validierung

`VALIDATION` (400) mit deutschem `message` und JSON-Pfad `path`, z. B.:
- `name fehlt oder ist leer`
- `Symbol muss ein US-Ticker sein …`
- `timeframe muss einer von 5m, 15m, 1h, 4h, 1d, 1w sein`
- `unbekannter Bedingungstyp: 'foo'`
- `doppelte Bedingungs-ID: c1`
- `slow muss größer als fast sein`
- `maximal 20 Bedingungen je Regel`
- `rearm muss auto oder manual sein`
- `Kanäle müssen aus ui, chart, log, telegram gewählt werden`

Weitere Codes: `NOT_FOUND` (404), `WORKER_LOCKED` (409), `READ_ONLY` (403),
`UNAUTHORIZED` (401), `OPERATION_FAILED` (500).

## CLI `tools/alertctl.py`

Verwendet dieselbe Validierung/Engine wie die HTTP-API und dasselbe
Zustandsverzeichnis:

```
python3 tools/alertctl.py list
python3 tools/alertctl.py validate regel.json
python3 tools/alertctl.py add regel.json
python3 tools/alertctl.py update rule-1 patch.json
python3 tools/alertctl.py enable rule-1
python3 tools/alertctl.py disable rule-1
python3 tools/alertctl.py arm rule-1
python3 tools/alertctl.py remove rule-1
python3 tools/alertctl.py events --after 0 --limit 50
python3 tools/alertctl.py check [rule-1] [--dry-run]
python3 tools/alertctl.py watch [--interval 0.5]
```

`check` wertet einmalig aus (ohne ID alle fälligen/erzwungen alle, mit ID nur diese
Regel) und schreibt Zustand/Ereignisse; `--dry-run` prüft ohne Seiteneffekte.
`watch` startet einen eigenen Polling-Loop mit demselben Worker-Lock; läuft bereits
ein Worker (z. B. in `serve.py`), endet `watch` mit `WORKER_LOCKED` (Exit 1).
Ausgaben sind JSON auf stdout, Fehler JSON auf stderr (Exit 1).

## Verwendete Dateien

- `alerts.py` — Regelmodell, Validierung, Auswertung, Store, Worker, Zustellung
- `alpaca_poll.py` — Alpaca-v2-Client (Snapshot/abgeschlossene Bars, Feed `iex`/`sip`)
- `serve.py` — Endpunkte `/api/alerts*`, Worker-Start im Hauptprozess
- `tools/alertctl.py` — CLI
- Tests: `tests/test_alerts_engine.py`, `tests/test_alerts_api.py`,
  `tests/test_alerts_cli.py`
