---
type: Task
title: "A25: Alarm-Regelwerk und Polling-Engine (Alpaca v2/IEX)"
description: Regelwerk für Kurs- und Indikatorbedingungen definieren, validieren und per Alpaca-v2/IEX-Polling auswerten; Signale zuverlässig auslösen, speichern, per API/CLI bereitstellen und zustellen.
task_status: zur Abnahme
phase: Abnahme
priority: hoch
assigned_to: ai
user_story: /projekt/user-stories/us-8-kursalarme-regelwerk.md
feature: /features/kursalarme.md
freigabe: true
---

# Ziel

Ein definierbares Regelwerk („Alarm-Tool“) schaffen, mit dem Bedingungen für Kurs- und
Indikatorsignale festgelegt werden können. Eine Engine prüft US-Aktien in konfigurierten
Intervallen über die Alpaca-Market-Data-API **v2** (Feed `iex`) und löst beim Durchbruch einer
Grenze ein Signal aus. Regeln, Zustand und Historie sind persistent; das Regelwerk ist über
HTTP-API und CLI `tools/alertctl.py` nutzbar, Signale werden an UI/Chart, Ereignis-/Agentenlog
und optional Telegram zugestellt.

# Akzeptanzkriterien

- **Regelmodell `rhcharting.alerts` v1:**
  - Eine Regel enthält mindestens `id`, `name`, `enabled`, `symbol`, `feed` (Standard `iex`
    bzw. Wert aus `config/data.json`), `timeframe` (`5m`, `15m`, `1h`, `4h`, `1d`, `1w`),
    `pollSeconds`, `conditions`, `trigger` (`cooldownSeconds`, `rearm`: `auto`/`manual`) und
    `channels` (`ui`, `chart`, `log`, `telegram`).
  - Bedingungstypen: `price` (Kursgrenze über/unter), `pct_change` (prozentuale Veränderung
    über N Bars), `rsi` (Periode, über/unter), `sma_cross` (fast/slow, Richtung) und
    `volume_breakout` (N Bars, Multiplikator).
  - Verknüpfung `all` (UND) oder `any` (ODER), max. 20 Bedingungen je Regel; Validierung mit
    klaren deutschen Fehlermeldungen (Wertebereiche, `slow > fast`, unbekannter Typ, doppelte
    IDs, ungültige Intervalle/Timeframes, Symbolformat).
  - Schema und Semantik sind in `docs/rhcharting-alerts-v1.md` dokumentiert
    (Beispiele, Grenzwert-/Durchbruchdefinition, Fehlercodes).
- **Auswertung & Auslösung (Kernlogik):**
  - **Durchbruchsemantik:** Ein Signal wird nur beim Übergang „Bedingung vorher nicht erfüllt →
    jetzt erfüllt“ ausgelöst; dauerhaftes Über- oder Unterschreiten löst nicht erneut aus.
    Exakte Gleichheit an der Schwelle ist deterministisch definiert und getestet.
  - `price` nutzt den aktuellen Kurs (Alpaca-Snapshot bzw. Latest Trade) je Poll; Indikatoren
    (`pct_change`, `rsi`, `sma_cross`, `volume_breakout`) nutzen ausschließlich abgeschlossene
    Bars des konfigurierten Timeframes (kein Lookahead). Gemischte Regeln lösen nur aus, wenn
    alle Bedingungen im selben Auswertelauf erfüllt sind.
  - **Re-Arm/Cooldown:** `rearm: auto` schärft erneut, sobald die kombinierte Bedingung wieder
    falsch ist; `rearm: manual` bleibt nach dem Auslösen stumm bis zum manuellen Re-Arm
    (API/CLI/UI); `cooldownSeconds` verhindert Mehrfachsignale innerhalb des Fensters.
  - **Robustheit:** Nur ein aktiver Worker pro State-Verzeichnis (Lock), keine überlappenden
    Polls; 429/Netzwerk-/API-Fehler führen zu Backoff und sichtbarem Fehlerstatus, ohne den
    Server abzustürzen. Fehlende Alpaca-Keys, Marktruhe/leere Daten, unbekannte Symbole und
    veraltete Kurse (`maxStalenessSeconds`) werden als klarer Zustand gemeldet und lösen kein
    falsches Signal aus.
- **Persistenz:**
  - Regeln, Auswertungszustand (Vorwerte, Re-Arm-/Cooldown-Status) und Ereignis-Historie werden
    atomar unter `.rhcharting/alerts/` gespeichert (per ENV `RHCHARTING_ALERTS_DIR`
    überschreibbar, für Tests isolierbar). Ein Neustart stellt Regeln und Trigger-Zustand
    wieder her; die Historie ist begrenzt/rotierbar.
- **API & CLI:**
  - HTTP: `GET /api/alerts`, `POST /api/alerts`, `PUT /api/alerts/<id>`,
    `DELETE /api/alerts/<id>`, `POST /api/alerts/<id>/arm`, `GET /api/alerts/events?after=<id>`
    und `GET /api/alerts/status`. Bestehende Auth-, Read-only- und Audit-Muster des Servers
    werden eingehalten (GET im Read-only erlaubt, Schreibzugriffe blockiert; Secrets/API-Keys
    nie in Antworten oder Logs).
  - Der Worker läuft als Hintergrund-Thread in `serve.py` (sauberer Start/Stop, per ENV
    abschaltbar); `GET /api/alerts/status` zeigt Laufzustand, letzte/nächste Prüfung, Fehler und
    letzten Fehlergrund je Regel.
  - `tools/alertctl.py` mit `list`, `validate`, `add`, `update`, `remove`, `enable`, `disable`,
    `arm`, `events`, `check` (einmalige Auswertung) und `watch` (eigener Polling-Loop mit
    Lock); dieselbe Regel-/Auswertungslogik wie die HTTP-Endpunkte.
  - Regeln und Ereignisse sind für den Agenten lesend über `alertctl`/API abfragbar
    (Tool-first, keine Daten-Dumps im Prompt).
- **Signalzustellung:**
  - Jedes ausgelöste Signal erzeugt ein Ereignis mit `id`, Zeitstempel (UTC/ISO), Regel-ID und
    -Name, Symbol, Preis, auslösender Bedingung und Kanalstatus.
  - Kanäle: `ui`/`chart` über die Ereignis-API abrufbar (Grundlage für A26); `log` schreibt in
    das vorhandene Ereignis-/Aktionslog (`.rhcharting/agent_log.jsonl`, Event
    `alert.triggered`) ohne Secrets; `telegram` ist optional über `tools/telegram_send.py`, nur
    mit eigener Konfiguration aktiv, mit Fehlerprotokoll und ohne Blockade anderer Kanäle oder
    Doppelversand nach Neustart.
- **Tests:**
  - Unit: Regelvalidierung; jede Bedingung; UND/ODER; Grenzwerte; Durchbruchserkennung inkl.
    exakt gleicher Kurse; Cooldown; `auto`-/`manual`-Re-Arm; Staleness; gleicher Bar löst nicht
    doppelt aus.
  - Unit/Integration mit Mock-Alpaca und steuerbarer Uhr: Polling, 429/Netzwerkfehler/Backoff,
    fehlende Keys, Persistenz/Neustart, Lock gegen Doppel-Worker.
  - API/CLI: CRUD, Validierungsfehler, Auth/Read-only, Events-Pagination, Status; Telegram mit
    gemocktem Versand.
  - Live/Smoke (wenn Keys vorhanden): Snapshot-Abruf für ein Symbol aus `config/data.json`,
    Regel anlegen/prüfen/auslösen mit Fixture- oder Live-Daten und Ereignis im Log; ohne Keys
    klarer Hinweis.
  - Bestehende `tests/`, `app/tests/`, `tools/tests/` bleiben grün.

# Prüfplan

- Unit-Tests der reinen Regel-/Auswertungslogik mit Fixture-Bars und synthetischen Kursserien
  (Durchbruch nach oben/unten, Gleichstand, Oszillation mit Cooldown, Re-Arm).
- Integrationstests der Engine mit gemocktem Alpaca-Client (Erfolg, 429, Timeout, leere Daten,
  fehlende Keys) und temporärem State-Verzeichnis.
- API-/CLI-Tests gegen `create_app`/Testserver bzw. `alertctl` (CRUD, Validierung, Auth,
  Read-only, Events, Status).
- Smoke-Check: Server starten, Regel fiktiv anlegen, `GET /api/alerts/status` prüfen; mit
  vorhandenen Alpaca-Keys einen echten Snapshot-Abruf für ein Symbol aus `config/data.json`.

# Kontext

- Festlegung der Projektleitung im Chat (2026-12-29): US-Aktien via Alpaca v2/IEX, Polling in
  Intervallen, erste Ausbaustufe mit Kursgrenze, Prozentänderung und Indikatoren
  (RSI, SMA-Crossover, Volumen-Ausbruch), Signale in App, Chart, Ereignislog/Agent-Chat und
  optional Telegram; das Regelwerk soll ausdrücklich definierbar sein.
- Der verlinkte Endpoint `GET /v3/stocks/{feed}/bars` ist für internationale Börsen
  (`xetr`, `xlon`, `xhkg` … mit `TICKER:MIC`, abopflichtig). Die bestehende RHCharting-Pipeline
  nutzt für US-Aktien `GET /v2/stocks/{symbol}/bars` mit Feed `iex`
  (`fetch_data.fetch_alpaca`, `config/data.json`); `v3` ist nicht Teil dieser Aufgabe.
- Die Indikator-Kriterien können fachlich an `screener.py` angelehnt bzw. wiederverwendet
  werden; die Alarm-Semantik (Durchbruch, Re-Arm, Cooldown, Persistenz) kommt hinzu.
- `tools/telegram_send.py` ist optional und ohne eigene Konfiguration inaktiv; vor jedem
  Versand wird geprüft, ob ein Kanal aktiviert/konfiguriert ist.

# Betroffene Dateien

- `docs/rhcharting-alerts-v1.md` (neu: Regel-Schema und Semantik)
- `alerts.py` (neu: Regelmodell, Validierung, Auswertung, Zustand, Worker, Zustellung; ggf. in
  `alert_engine.py`/`alert_store.py` getrennt)
- `fetch_data.py` bzw. `alpaca_poll.py` (Snapshot/Latest-Preis und Bar-Abruf v2/IEX inkl.
  Fehlerbehandlung)
- `serve.py` (Alarm-Endpunkte, Worker-Start, Auth/Read-only/Audit)
- `tools/alertctl.py` (neu)
- `tests/test_alerts_engine.py`, `tests/test_alerts_api.py`, `tests/test_alerts_cli.py` (neu)
- `README.md` (Kurzbeschreibung Regelwerk/Alpaca)
- `wissen/features/kursalarme.md`, `wissen/projekt/user-stories/us-8-kursalarme-regelwerk.md`,
  `wissen/entscheidungen/log.md` (bei Umsetzung)

# Ergebnisse

- **2026-12-29 (PM):** Aufgabe angelegt; noch nicht freigegeben (`freigabe: false`), keine
  Umsetzung.
- **2026-12-29 (PM, Umsetzung):** A25 umgesetzt (Freigabe `freigabe: true` durch
  Projektleitung). Neu: `alerts.py` (Schema-/Regelvalidierung mit deutschen Fehlern und
  JSON-Pfaden, reine Auswertung aller fünf Bedingungstypen mit UND/ODER und exakter
  Durchbruchsemantik, Cooldown/Re-Arm/Staleness, atomarer Store mit Lock, Worker-Thread mit
  Doppel-Worker-Lock und Backoff, Kanäle ui/chart/log/optional Telegram ohne Secrets),
  `alpaca_poll.py` (Alpaca v2 Snapshot/abgeschlossene Bars, Feed `iex`/`sip`, Fehler- und
  Backoff-Mapping), `/api/alerts*` + Worker-Start/Stopp in `serve.py`,
  `tools/alertctl.py` (`list`, `validate`, `add`, `update`, `remove`, `enable`, `disable`,
  `arm`, `events`, `check`, `watch`), `docs/rhcharting-alerts-v1.md`, README-Abschnitt.
  Verifikation: `tests/test_alerts_engine.py` (57), `tests/test_alerts_api.py` (2),
  `tests/test_alerts_cli.py` (2) grün; Live-Smoke mit echtem Alpaca-v2/IEX-Snapshot (AAPL)
  und ausgelöstem `alert.triggered`-Logeintrag erfolgreich. Status: `zur Abnahme`.
