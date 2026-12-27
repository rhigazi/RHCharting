---
type: Task
title: "A1: Live-Chart-Bridge und chartctl"
description: Live-Kanal zwischen OpenCode, serve.py und Browser mit Lumen-Agent-Bridge und CLI für State, Screenshot, Range, Draw und Indicator.
task_status: abgeschlossen
phase: Abnahme
priority: hoch
assigned_to: ai
user_story: /projekt/user-stories/us-1-gemeinsam-am-chart.md
feature: /features/agent-live-bridge.md
freigabe: true
---

# Ziel

Der Agent kann den laufenden RHCharting-Chart lesen und steuern: Browser hält einen dauerhaften
Kanal zu `serve.py`, Lumen-`agentBridge` ist aktiv, und ein CLI (`chartctl`) erlaubt State- und
Screenshot-Abruf sowie Steuerbefehle.

# Akzeptanzkriterien

- `site/index.html` aktiviert Lumen `agentBridge` mit exakter Origin (`location.origin`) und
  einem Read-only-Schalter; Befehle laufen über den validierten Lumen-Executor.
- `serve.py` bietet einen Live-Kanal (SSE empfohlen) und Endpunkte für Befehl/Ergebnis/Screenshot;
  Zugriff ist per Token/local-only geschützt.
- `chartctl` (unter `tools/` oder `scripts/`) kann mindestens: `state`, `shot`, `range`, `draw`,
  `indicator`; Ergebnisse kommen als JSON, Screenshots werden als Datei abgelegt und sind für
  den Agenten lesbar.
- Befehle wirken live im offenen Browser-Tab; Timeouts/Fehlermeldungen sind sauber.
- Read-only-Modus lehnt schreibende Befehle ab; Origin-fremde Nachrichten werden ignoriert.
- Fokussierte Tests für Queue/Validierung/Handler sind grün; README/Betriebsdoku ergänzt.

# Testfälle (TDD)

- Unit: Befehl ohne gültiges Schema wird abgelehnt (`error.code` gesetzt).
- Unit: Read-only-Modus verweigert `drawLine`, erlaubt `getState`.
- Unit: Screenshot-Ablage schreibt Datei an vereinbarten Pfad und liefert Pfad zurück.
- Integration: SSE-Verbindung + `POST /api/agent/command` → Browser führt Befehl aus →
  `POST /api/agent/result` liefert `ok: true` (mit Testseite/Headless-Harness).
- Manuell: `chartctl draw horizontal --price ...` erscheint im offenen Chart.

# Kontext

- Lumen 0.10.1 enthält `mountChart(..., { agentBridge: { origin, readOnly, id } })`,
  Kommando-Schemas und Executor in `site/dist/` (`lumen:agent` / `lumen:agent:result`).
- `site/index.html` hält `window.chart` bereits global; `mountChart` wird ohne `agentBridge`
  aufgerufen.
- `serve.py` ist Python-Stdlib-HTTP-Server; kein WebSocket/SSE vorhanden.
- Risiken: Colab-Tunnel-Exposition → Token/Origin-Schutz; Browser-Tab muss offen sein.

# Betroffene Dateien

- `serve.py`
- `site/index.html`
- `tools/chartctl.py` (neu)
- `tests/test_agent_bridge.py` (neu)
- `README.md`

# Ergebnisse

- **2026-12-26 (PM):** Umgesetzt: `agent_bridge.py` (Token/Cookie-Auth, Read-only-Gate, SSE-Client-Registry, Befehlswarteschlange mit Timeout, Screenshot-Ablage), `serve.py`-Endpunkte `/api/agent/{config,status,events,command,result}`, Lumen-`agentBridge` im Chart-Mount (exakte Origin, Read-only aus Config), SSE-Client in `site/index.html` mit `chart.exec`-Ausführung, CLI `tools/chartctl.py` (status/config/state/commands/shot/range/draw/indicator/plugin/command). Tests: `python3 -m pytest tests/ -q` → 13 passed (Validierung, Read-only, Queue/Timeout, Screenshot-Datei, Auth/Cookie, SSE-Roundtrip). Live-Check: `chartctl status/state` gegen geöffnete Seite mit SSE + `chart.exec({cmd:'getState'})` verifiziert; vollständige Browser-Interaktion (Screenshot/Draw) in der moli-Umgebung wegen Layout-Limitierung nicht durchführbar. Doku in `README.md` ergänzt. Status: zur Abnahme.
- **2026-12-27 (PM, Praxis-Feedback/Colab-Proxy):** Zusätzlicher Polling-Transport ergänzt: `POST /api/agent/register` registriert einen Chart-Tab, `GET /api/agent/poll?client=<id>&timeout=5` liefert wartende Events (Befehl, Reload, Fokus) als kurzlebige JSON-Antwort; `site/index.html` nutzt Polling statt der langlebigen SSE-Verbindung, weil der Colab-Proxy offene SSE-Streams puffert und Befehle sonst in Timeouts liefen. `AgentBridge` erhielt `get_client`/`next_events` und bevorzugt aktive Clients nach `last_seen`; Read-only-Befehle werden an erreichbare Clients gebroadcastet (`broadcast=True`). SSE-Endpunkt bleibt für lokale/traditionelle Nutzung erhalten. Tests: Register/Poll/Roundtrip + Broadcast in `tests/test_agent_bridge.py`; `tests/` 64 passed, 1 skipped.
