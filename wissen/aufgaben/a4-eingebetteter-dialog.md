---
type: Task
title: "A4: Eingebetteter Dialog (OpenCode-SDK oder acpx)"
description: Chat-Panel im Chart-Tool mit persistenter Agent-Session, Streaming, Kontext und Berechtigungen; Entscheidung SDK vs. acpx.
task_status: abgeschlossen
phase: Abnahme
priority: mittel
assigned_to: ai
user_story: /projekt/user-stories/us-3-eingebetteter-dialog.md
feature: /features/agent-chat-dialog.md
freigabe: true
---

# Ziel

Der Dialog mit dem Agenten wird direkt im Chart-Tool möglich — optional zusätzlich zum
OpenCode-Fenster. Der Adapter ist gekapselt, damit SDK- und acpx-Variante austauschbar sind.

# Akzeptanzkriterien

- Chat-Panel im Frontend: Nachricht senden, Antwort/Tool-Calls live streamen, Verlauf anzeigen.
- Backend-Adapter `/api/chat/*` startet/verbindet eine persistente Session im Repo-Kontext;
  Chart-State und Screenshot werden als Kontext mitgeschickt.
- Berechtigungen (lesen/schreiben/ausführen) sind sichtbar und steuerbar; Secrets bleiben
  serverseitig.
- Entscheidung OpenCode-Server-SDK vs. `acpx` ist im Entscheidungslog dokumentiert; Wechsel
  erfordert nur Austausch des Adapters.
- Tests: Adapter-Vertrag (Mock-Session), Streaming im Frontend (DOM-Harness), Fehlerfälle.

# Testfälle (TDD)

- Unit: Adapter sendet Prompt + Kontext und streamt Events in stabiler Reihenfolge.
- Unit: abgelehnte Permission führt zu sichtbarer Rückfrage, nicht zum Abbruch der Session.
- Frontend: Chat-Panel rendert gestreamte Nachrichten und Tool-Status (DOM-Harness).
- Security: Token/Secrets erscheinen nie in Client-Antworten.

# Kontext

- Voraussetzung: [A1: Live-Chart-Bridge](/aufgaben/a1-live-chart-bridge.md).
- Diskutierte Optionen: OpenCode-Server-API/SDK direkt oder `acpx` (ACP, Node ≥ 22.13,
  Sessions/Permissions/Flows; Umgebung erfüllt Voraussetzungen).
- `acpx` ist Pre-1.0 → Adapter kapseln.

# Betroffene Dateien

- `serve.py` (oder Node-Sidecar)
- `site/index.html` (+ ggf. `site/agent-chat.mjs`)
- `tools/` (Adapter)
- `tests/test_agent_chat.py` (neu)

# Ergebnisse

- **2026-12-27 (PM):** Umgesetzt: `agent_chat.py` (gekapselter Adapter-Vertrag `stream(request)`, `OpenCodeCliAdapter` über `opencode run --format json --session …` mit Event-Normalisierung, persistente Session/Verlauf unter `.rhcharting/chat_session.json`/`chat_history.json`, Job-/SSE-Streaming, sichtbare Permission-Events ohne Session-Abbruch, Modell/Agent optional per ENV), Server-Endpunkte `GET /api/chat/config|history`, `POST /api/chat/session|message`, `GET /api/chat/events?job=…` (Token/Cookie-Auth, Chart-Kontext + Screenshot serverseitig, Read-only erzwingt Schreiben/Ausführen aus), Chat-Panel in `site/index.html` mit `site/agent-chat.mjs` (Nachricht senden, Streaming, Tool-Status, Verlauf, sichtbare Berechtigungs-Checkboxen, neue Session). Entscheidung OpenCode-CLI-Adapter im Entscheidungslog dokumentiert; Wechsel auf SDK/acpx nur Adaptertausch. Tests: `tests/test_agent_chat.py` (ADAPTER-Vertrag/Reihenfolge, persistente Session, abgelehnte Permission, Secrets, CLI-Flags, HTTP/SSE/Auth/Read-only, Node-DOM-Harness). Status: zur Abnahme.
- **2026-12-27 (PM, Praxis-Feedback):** Laufende Rückmeldung im Chat-Panel ergänzt (`site/agent-chat.mjs`, `site/index.html`, `site/chat.html`): sofortiger Spinner + Statuszeile + Laufzeitsekunden („Anfrage wird gesendet …“ → „Kontext wird gesammelt …“ → „Agent arbeitet … · Ns“; ab 20 s Zusatz „läuft noch“), Status-Events aktualisieren die Fortschrittszeile statt dauerhafte Status-Blöcke einzufügen, Abschluss/Fehler entfernt sie; SSE-Abschluss sendet `Connection: close`, damit der Colab-Proxy die Events sofort ausliefert. Zusätzlich serverseitige Status-Events beim Job-Start/Kontext/Agentenstart. Tests: Node-DOM-Harness um sofortigen Spinner, Laufzeit, Status-Update und Aufräumen erweitert (`tests/test_agent_chat.py`); `tests/` 64 passed, 1 skipped.
