---
type: Task
title: "A11: Fokus-Kontext und Ausschnitt-Screenshot"
description: Agent erhält auf Wunsch nur den markierten Ausschnitt (Markierungen, Bars im Fokuszeitraum, zugeschnittener Screenshot) statt des gesamten Charts.
task_status: offen
phase: 1 Konzept
priority: mittel
assigned_to: ai
user_story: /projekt/user-stories/us-4-ki-kontext-analyse.md
feature: /features/chart-fokus.md
freigabe: false
---

# Ziel

Wenn Markierungen gesetzt sind, soll der Agent nicht den ganzen Bildschirm analysieren müssen:
Ein Fokus-Kontext enthält gezielt die markierten Bereiche, die zugehörigen Bars und einen
zugeschnittenen Screenshot. Der normale Vollkontext bleibt als Fallback erhalten.

# Akzeptanzkriterien

- Kontext-Auswahl „Fokus“ ist im Chat sichtbar steuerbar (z. B. Schalter „Nur markierten
  Bereich senden“) und über `chartctl context --focus` / API-Parameter erreichbar.
- Fokus-Kontext enthält Markierungen, Bars/Indikatoren im markierten Zeitraum (größenbegrenzt)
  und einen auf die Markierung zugeschnittenen Screenshot; ohne Markierungen klarer Hinweis
  bzw. Fallback auf den normalen Kontext.
- Screenshot-Zuschnitt funktioniert auch bei fehlendem/ungültigem Bild (Hinweis statt
  Exception) und überträgt keine Secrets; Dateigröße bleibt begrenzt.
- Tests: Fokus-Aggregation (Pin/Rechteck/mehrere/leer), Crop aus Fixture-Bild, Begrenzung,
  Chat-Prompt enthält Fokus statt Vollkontext, Fallback-Pfad.

# Prüfplan

- Unit: Fokus-Kontext liefert nur Bars im markierten Zeitfenster und respektiert Limits.
- Unit: Bildzuschnitt erzeugt erwartete Abmessungen aus Fixture-PNG; kaputtes Bild -> Hinweis.
- Integration: Chat mit Fokus-Schalter schickt Fokus-Kontext + Ausschnitt-Screenshot an den Mock-Adapter.
- Manuell: Bereich im Chart markieren, „Nur Fokus“ aktivieren, gezielt nach dem markierten Bereich fragen.

# Kontext

- Voraussetzung: [A6](/aufgaben/a6-ki-kontext-analyse.md),
  [A10: Chart-Fokus-Markierungen](/aufgaben/a10-chart-fokus-markierungen.md),
  [A4: Eingebetteter Dialog](/aufgaben/a4-eingebetteter-dialog.md).
- Screenshot-Ablage aus A1; Zuschnitt entweder clientseitig aus Canvas oder serverseitig aus
  der gespeicherten PNG-Datei (vorhandene Abhängigkeiten prüfen, keine unnötigen neuen Pakete).

# Betroffene Dateien

- `agent_context.py`
- `agent_chat.py`
- `serve.py`
- `site/index.html`
- `site/agent-chat.mjs`
- `tools/chartctl.py`
- `tests/test_agent_context.py` / `tests/test_agent_chat.py` (erweitern) bzw. `tests/test_focus_context.py` (neu)

# Ergebnisse

*Noch keine.*
