---
type: Task
title: "A17: Agenten-Chat: Timeout und Prozessabbruch sauber behandeln"
description: "Langlaufende Agenten-Aufträge überschreiten das feste 120-s-Timeout; nach TIMEOUT liefen Kindprozesse weiter und führten Chart-/Pine-Aktionen aus. Timeout angemessen/konfigurierbar machen, gesamte Prozessgruppe beenden, Status/Teilantwort sauber behandeln."
task_status: zur Abnahme
phase: Abnahme
priority: hoch
assigned_to: ai
user_story: /projekt/user-stories/us-3-eingebetteter-dialog.md
feature: /features/agent-chat-dialog.md
freigabe: true
---

# Ziel

Im Praxisbericht vom 2026-12-27 lief ein Agenten-Auftrag (Pine-Strategie bauen, mehrere
Runs/Sweeps) über das im `OpenCodeCliAdapter` fest eingebaute 120-s-Timeout hinaus. Der Chat
brach mit `TIMEOUT`/`chat.done status: error` ab, obwohl der Auftrag fast fertig war. Danach
kamen weiterhin erfolgreiche `pine`-/`screen`-Aktionen im Log an: `proc.kill()` beendet offenbar
nur den OpenCode-Hauptprozess, nicht die gesamte Prozessgruppe. Das Timeout soll langlaufende
Chart-/Pine-Aufträge sinnvoll zulassen und bei echten Timeouts/Abbruch zuverlässig alles stoppen.

# Akzeptanzkriterien

- **Timeout konfigurierbar und angemessen:** Das Agent-Chat-Timeout ist nicht mehr starr auf
  120 s begrenzt, sondern konfigurierbar (z. B. Umgebungsvariable/Config, sinnvoller Default
  für mehrstufige Pine-/Sweep-Aufträge) und im Chat/Log nachvollziehbar.
- **Prozessgruppe sauber beenden:** Startet der CLI-Adapter den Prozess in einer eigenen
  Prozessgruppe/Session und beendet bei Timeout bzw. Abbruch die **gesamte Gruppe** (erst
  TERM, kurze Frist, dann KILL). Nach dem Abbruch laufen keine verwaisten Kindprozesse weiter;
  es erscheinen keine weiteren `command`-/`pine`-/`screen`-Einträge desselben Laufs im
  `.rhcharting/agent_log.jsonl`.
- **Sauberer Job-/Session-Status:** Timeout/Abbruch beendet den Job eindeutig als Fehler/Timeout
  (nicht `ok`), späte Events eines alten Laufs/Generation werden verworfen, die Session bleibt
  für Folgenachrichten nutzbar. Eine bereits gestreamte Teilantwort bleibt sichtbar und wird
  klar als unvollständig/Timeout markiert.
- Tests: Adapter-Test mit Fake-CLI, die einen schlafenden Kindprozess startet → nach Timeout
  ist kein Kindprozess mehr aktiv und es kommen keine späten Events an; `ChatService`-Test für
  Status/Teilantwort/Folgenachricht; bestehende Chat-Tests bleiben grün.
- Live-/Smoke-Check: längerer Auftrag über den Chat bzw. Fake-Stream nahe der Timeout-Grenze,
  Log zeigt keinen Nachlauf nach dem Abbruch.

- **Praxis-Nachtrag 2026-12-27 (Langläufe):** Ein realer Pine-Auftrag (Strategie bauen +
  mehrere Sweeps) lief trotz A17-Fix nach 600 s erneut in `TIMEOUT`, obwohl der Agent mitten in
  der Arbeit war (viele ähnliche Sweep-Aufrufe). Ergänzend gilt:
  - **Realistischer Default:** Standard-Timeout mindestens 1800 s (30 min), per ENV
    (`RH_CHAT_TIMEOUT`) weiterhin übersteuerbar; `ChatService.info()` und UI zeigen das Limit.
  - **Manuelles Abbrechen:** Ein „Abbrechen“-Button im Chat beendet die laufende Prozessgruppe
    sofort (wie Timeout, Teilantwort bleibt, Status „abgebrochen“) – der Mensch entscheidet bei
    Langläufen, nicht ein stiller 10-min-Abbruch.
  - **Fortschritt/Transparenz:** Laufzeit + letzter Tool-Schritt bleiben sichtbar; nähert sich
    der Job dem Timeout (z. B. 80 %), gibt es einen klaren Hinweis („läuft noch X s, Abbrechen
    möglich“), bevor abgebrochen wird.
  - **Effiziente Sweeps:** Agentenprofil/Prompt rät zu gebündelten Parameter-Grids (ein
    Sweep-Aufruf mit mehreren Varianten statt vieler Einzel-Sweeps mit gleichem Namen) und
    zur Prüfung vorhandener Ergebnisse; der Agent soll keine identischen Läufe wiederholen.
  - Tests: Default/ENV (1800 s), manueller Abbruch beendet Kindprozessgruppe, Timeout-Hinweis
    in der UI, Prompt-/Profilregel zu gebündelten Sweeps.

# Prüfplan

- Unit: `OpenCodeCliAdapter` mit Fake-Skript (Elternprozess + Kindprozess) und kleinem Timeout
  → Kindprozess endet mit, Timeout-Event wird geliefert.
- Integration: Job-Timeout im `ChatService` → `done`-Status Timeout/Error, History/Teilantwort
  korrekt, späte Events verworfen, nächste Nachricht funktioniert.
- Manuell: Mehrschritt-Auftrag „baue Strategie + Sweep“ im Chat mit passendem Timeout
  durchlaufen lassen; Log auf Nachlauf prüfen.

# Kontext

- Befund `.rhcharting/agent_log.jsonl`: Chat 06:07:14–06:09:16 UTC endete mit
  `chat.done status: error` (TIMEOUT nach ~120 s), danach folgten bis 06:10:11 UTC noch
  erfolgreiche `pine.run`-/`pine.sweep`-/`screen`-Aktionen; Teilantwort in
  `.rhcharting/chat_history.json` hat `status: error`.
- Code: `OpenCodeCliAdapter.__init__(..., timeout=120.0)` in `agent_chat.py`; Timeout-Zweig ruft
  nur `proc.kill()` auf, `subprocess.Popen` startet ohne eigene Prozessgruppe.
- Betrifft A4 (Eingebetteter Dialog), A6–A8 (Pine/Sweep/Screener), A15 (Verwerfen laufender
  Jobs beim Leeren).
- A16 (Shell-Permission-Fehlalarm) ist davon unabhängig.

# Betroffene Dateien

- `agent_chat.py`
- `serve.py` (falls Timeout konfigurierbar durchgereicht wird)
- `tests/test_agent_chat.py`

# Ergebnisse

- `OpenCodeCliAdapter`: Timeout konfigurierbar über `RH_CHAT_TIMEOUT` (Sekunden, Standard
  600 s; ungültige Werte fallen auf den Default zurück), `ChatService.info()` liefert
  `timeoutSeconds`.
- CLI-Läufe starten in eigener Prozessgruppe (`start_new_session`); bei Timeout, Fehler oder
  Generator-Abbruch beendet `_terminate_process_group` die gesamte Gruppe (TERM, Frist, KILL).
- Stdout wird über einen Reader-Thread mit Queue gelesen, damit gepufferte JSON-Zeilen nicht
  verloren gehen; Timeout/Fehler beenden den Stream, späte Events werden verworfen.
- `ChatService` setzt bei `TIMEOUT` den Status `timeout` statt `error`, bewahrt die Teilantwort
  mit `status: timeout`, loggt `chat.done status: timeout` und hält die Session für
  Folgenachrichten offen; UI zeigt „Zeitüberschreitung – Antwort unvollständig“.
- Tests (`tests/test_agent_chat.py`): Env-Konfiguration/Default, Fake-CLI mit Kindprozess
  (Kindprozess beendet, kein später Schreibzugriff), `ChatService`-Timeout mit Teilantwort,
  verworfenen Spät-Events und funktionierender Folgenachricht.
- `python3 -m pytest tests/ -q` → 94 passed; README um `RH_CHAT_TIMEOUT` ergänzt.
- **2026-12-27 (Praxis-Nachtrag, PM):** Erneuter Abbruch trotz A17-Fix: Chat-Auftrag
  `chat.message` 06:53:42 UTC → `chat.done status: timeout` 07:03:43 UTC (600-s-Default);
  der Agent war mitten in einer langen `pine.sweep`-Kette (viele 4–12-Lauf-Sweeps mit
  gleichem Namen). Der A17-Schutz griff (Prozessgruppe beendet, Teilantwort/Session erhalten,
  kein `chat.done status: error`), aber der Default-Timeout ist für reale Pine-Aufträge zu
  knapp. Sofortmaßnahme: Chart-Server mit `RH_CHAT_TIMEOUT=1800` neu gestartet. Aufgabe um
  realistischen Default (≥ 1800 s), manuellen Abbrechen-Button, Timeout-Warnung und
  effiziente Sweep-Nutzung im Agentenprofil erweitert; Status wieder `in Umsetzung`.

- **2026-12-27 (Praxis-Nachtrag umgesetzt):** Standard-Timeout auf 1800 s erhöht (ENV
  `RH_CHAT_TIMEOUT` bleibt vorrangig), `POST /api/chat/cancel` + „Abbrechen“-Button beenden die
  laufende Prozessgruppe sofort (TERM/KILL), Teilantwort bleibt mit Status `cancelled` erhalten;
  UI zeigt Laufzeit, letzten Tool-Schritt und ab 80 % des Timeouts „läuft noch … – Abbrechen
  möglich“; Agentenprofil/Prompt raten zu gebündelten Parameter-Grids und vorhandenen Ergebnissen.
  Tests in `tests/test_ki_config.py` (`test_a17_*`), `tests/` grün.
