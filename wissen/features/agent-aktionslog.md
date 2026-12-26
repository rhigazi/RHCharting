---
type: Feature
title: Agent-Aktionslog und Undo
description: Sichtbare Historie aller Agent-Aktionen im Chart, mit Undo für Zeichnungen/Indikatoren und Bestätigung für destruktive Schritte.
status: in Umsetzung
priority: mittel
tags: [feature, agent, safety, ux]
---

# Ziel

Nachvollziehbarkeit und Kontrolle: Der Mensch sieht, was der Agent getan hat, kann Aktionen
rückgängig machen und destruktive Schritte bestätigen.

# Aufgaben

- [A5: Agent-Aktionslog, Undo und Bestätigungen](/aufgaben/a5-agent-aktionslog.md)

# Akzeptanz

- Jede Agent-Aktion wird mit Zeit, Befehl und Ergebnis protokolliert und in der UI sichtbar.
- Zeichnungs-/Indikator-Änderungen des Agenten sind per Undo rücknehmbar.
- Destruktive Aktionen erfordern eine Bestätigung oder einen explizit aktivierten Modus.

# Verwandt

- [Agent-Live-Bridge](/features/agent-live-bridge.md)
- [Technische Spec](/projekt/technische-spec.md)
