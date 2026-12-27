---
type: Task
title: "A12: Agentenmodus-Rechtegrenzen (kein Software-Code, Chart/Pine erlaubt)"
description: Harte Berechtigungsgrenze für den Agenten im Chart-Dialog: Software-Code und generischer Shell-/Dateizugriff verboten; erlaubt sind Chart-Ausschnitte, Pine schreiben/ausführen und gescopte Chart-Anpassungen.
task_status: offen
phase: 1 Konzept
priority: hoch
assigned_to: ai
user_story: /projekt/user-stories/us-3-eingebetteter-dialog.md
feature: /features/agent-chat-dialog.md
freigabe: false
---

# Ziel

Der Agent im Chart-Dialog darf **niemals** den Software-Code des Chart-Tools verändern
(`serve.py`, `site/*`, `tools/*`, `app/*`, Tests, Doku …). Das ist allein dem Entwickler im
normalen OpenCode-Fenster vorbehalten. Während der gemeinsamen Chartanalyse darf der Agent
nur gezielte Chart-Ausschnitte betrachten, Pine-Skripte schreiben/ausführen, gescopte
Chart-Anpassungen vornehmen und Änderungsvorschläge als Text liefern.

# Akzeptanzkriterien

- Ein eigenes Agentenprofil für den Chart-Dialog verweigert Bearbeitungsrechte auf das
  gesamte Repository; ein generischer Shell-/Dateizugriff außerhalb der Chart-/Pine-Aktionen
  ist nicht möglich.
- Serverseitige Allowlist: erlaubte Aktionen sind Chart-Kontext/Fokus, Pine-Loop/Sweep,
  Screener/Fokus-Markierungen und die gescopten `rh.*`/`chartctl`-Chart-Befehle; Schreibpfade
  bleiben auf `pine/`, `results/`, Chart-State beschränkt, Software-Code-Pfade sind gesperrt.
- UI-Berechtigungen sind klar benannt (z. B. „Chart anpassen“, „Pine ausführen“); eine Option
  „Code ändern“ existiert im Agentenmodus nicht. Secrets/`.env`/Token-Dateien bleiben gesperrt.
- Audit-Log protokolliert alle Agentenaktionen; Tests belegen, dass ein Änderungsversuch an
  `serve.py`/`site/` scheitert, während Fokus-Kontext, Pine-Lauf und Chart-Anpassung funktionieren.
- Weitere Berechtigungen (z. B. Datenabruf, Einstellungen) werden später als eigene Aufgaben
  ergänzt.

# Prüfplan

- Security-Test: Agentenprofil/Adapter versucht Edit an `site/index.html` bzw. `serve.py` → abgelehnt.
- Unit: Server-Allowlist blockiert Software-Code-Pfade und erlaubt Pine/Chart-Aktionen.
- Integration: Chat-Anfrage mit „Chart anpassen“/„Pine ausführen“ setzt Zeichnung/Pine-Lauf.
- Manuell: Agent fordert eine Code-Änderung nur als Vorschlag an, führt sie nicht aus.

# Kontext

- Ergebnis der Diskussion vom 2026-12-27: Code-Änderungen sind dem Entwickler mit dem Agenten
  vorbehalten, nicht dem Analyse-Agenten im Chart-Tool.
- Betrifft die bestehenden Chat-/Adapter-Endpunkte aus [A4](/aufgaben/a4-eingebetteter-dialog.md)
  und die Bridge aus [A1](/aufgaben/a1-live-chart-bridge.md); baut auf der Permission-/Session-
  Kapselung in `agent_chat.py` auf.

# Betroffene Dateien

- `agent_chat.py`
- `agent_bridge.py`
- `serve.py`
- `.opencode/agents/chart-analyst.md` (neu) bzw. Agentenprofil
- `site/agent-chat.mjs`, `site/index.html`, `site/chat.html`
- `tests/test_agent_chat.py` bzw. `tests/test_agent_permissions.py` (neu)

# Ergebnisse

*Noch keine.*
