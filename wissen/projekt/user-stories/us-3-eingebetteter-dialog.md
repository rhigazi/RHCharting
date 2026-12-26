---
type: User Story
title: "US-3: Eingebetteter Dialog im Chart-Tool"
description: Der Chat mit dem Agenten ist direkt im Chart-Tool möglich, inklusive Kontext und Berechtigungen.
story_status: offen
priority: mittel
---

# Story

Als Projektleitung möchte ich den Agenten später direkt im Chart-Tool ansprechen können, damit
ich für den Dialog nicht zwischen zwei Fenstern wechseln muss.

# Akzeptanzkriterien

- Im Tool gibt es ein Chat-Panel mit persistenter Agent-Session.
- Antworten, Tool-Aufrufe und Rückfragen werden live gestreamt.
- Der aktuelle Chart-Zustand und Screenshot werden als Kontext mitgeschickt.
- Berechtigungen (lesen/schreiben/ausführen) sind sichtbar und steuerbar.
- Die Entscheidung zwischen OpenCode-Server-SDK und `acpx` ist dokumentiert und gekapselt.

# Technische Hinweise

- Kandidaten: OpenCode-Server-SDK, `acpx` (ACP, Node ≥ 22.13, Flows/Permissions).
- Aufgabe: [A4: Eingebetteter Dialog](/aufgaben/a4-eingebetteter-dialog.md)
