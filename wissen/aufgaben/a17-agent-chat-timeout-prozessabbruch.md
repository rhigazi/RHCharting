---
type: Task
title: "A17: Agenten-Chat: Timeout und Prozessabbruch sauber behandeln"
description: "Langlaufende Agenten-Aufträge überschreiten das feste 120-s-Timeout; nach TIMEOUT liefen Kindprozesse weiter und führten Chart-/Pine-Aktionen aus. Timeout angemessen/konfigurierbar machen, gesamte Prozessgruppe beenden, Status/Teilantwort sauber behandeln."
task_status: offen
phase: 1 Konzept
priority: hoch
assigned_to: ai
user_story: /projekt/user-stories/us-3-eingebetteter-dialog.md
feature: /features/agent-chat-dialog.md
freigabe: false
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

*Noch keine.*
