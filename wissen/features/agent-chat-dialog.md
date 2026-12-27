---
type: Feature
title: Eingebetteter Agent-Dialog
description: Chat-Panel im Chart-Tool (optional über OpenCode-Server-SDK oder acpx), das mit dem Agenten spricht und Chart-Kontext mitschickt.
status: in Umsetzung
priority: mittel
tags: [feature, agent, chat, acpx]
---

# Ziel

Der Dialog mit dem Agenten ist später direkt im Chart-Tool möglich — mit persistenter Session,
Kontext (State + Screenshot) und sichtbaren Berechtigungsabfragen.

# Aufgaben

- [A4: Eingebetteter Dialog (OpenCode-SDK oder acpx)](/aufgaben/a4-eingebetteter-dialog.md)
- [A9: Agent-Dialog als eigenes Chat-Fenster (Pop-out)](/aufgaben/a9-chat-popout.md)
- [A12: Agentenmodus-Rechtegrenzen (kein Software-Code, Chart/Pine erlaubt)](/aufgaben/a12-agentenmodus-rechte.md)
- [A15: Agenten-Chat leeren / alles löschen (Verlauf, Session, Artefakte)](/aufgaben/a15-chat-leeren.md)

# Akzeptanz

- Chat-Panel sendet Prompts an eine persistente Agent-Session und streamt Antworten/Tool-Calls.
- Aktueller Chart-State und Screenshot werden als Kontext mitgegeben.
- Schreibrechte sind steuerbar; die Entscheidung SDK vs. acpx ist dokumentiert.

# Verwandt

- [US-3: Eingebetteter Dialog im Chart-Tool](/projekt/user-stories/us-3-eingebetteter-dialog.md)
- [Agent-Live-Bridge](/features/agent-live-bridge.md)
