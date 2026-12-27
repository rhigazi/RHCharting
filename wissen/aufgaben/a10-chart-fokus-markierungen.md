---
type: Task
title: "A10: Chart-Fokus-Markierungen (Pin & Rechteck)"
description: Gemeinsame, nummerierte Markierungen im Chart (Pin/Rechteck) mit Persistenz, Agent-Kontext und CLI/API, damit Mensch und Agent über denselben Spot sprechen.
task_status: abgeschlossen
phase: Abnahme
priority: hoch
assigned_to: ai
user_story: /projekt/user-stories/us-1-gemeinsam-am-chart.md
feature: /features/chart-fokus.md
freigabe: true
---

# Ziel

Der Mensch kann im Chart präzise Stellen markieren (Pin per Klick, Bereich per Ziehen), die
nummeriert sichtbar bleiben und als gemeinsamer Bezug in jeden Agent-Kontext einfließen.
Der Agent kann Markierungen lesen/setzen, sodass beide über „#1“, „#2“ usw. sprechen.

# Akzeptanzkriterien

- Markieren-Modus im Chart: Klick setzt einen nummerierten Pin (`Zeit + Preis`), Ziehen zieht
  ein Rechteck (`Zeit-/Preisbereich`), optional mit Notiz; Markierungen sind sichtbar und
  einzeln löschbar.
- Markierungen werden pro Datensatz im Workspace-State (`state/<dataset>.json`) persistiert
  und beim Laden/Reload wiederhergestellt (sanitize_state bleibt rückwärtskompatibel).
- Agent-Kontext (`context`/Chat) enthält aktive Markierungen mit ID, Dataset, Zeit/Preis
  bzw. Bereich, Notiz sowie die Bars im markierten Zeitraum; keine Secrets.
- Agent kann Markierungen über API/CLI setzen, auflisten und löschen (`chartctl focus
  list|add|clear` bzw. `rh.focus.*`), Änderungen erscheinen live im Chart.
- Tests: State-Sanitize/Persistenz, Kontext-Aggregation (Pin/Rechteck/leer), UI-Helfer
  (DOM-Harness für Setzen/Löschen), API/CLI/Read-only/Validierung.

# Prüfplan

- Unit: Pin-/Rechteck-Validierung und State-Roundtrip pro Datensatz.
- Unit: Kontext enthält Markierungen + Bars des markierten Zeitraums, begrenzt und deterministisch.
- Integration: `chartctl focus add` erscheint im offenen Chart; Klick im Chart erscheint im Kontext.
- Manuell: Zwei Stellen markieren und im Agent-Dialog gezielt nach #1/#2 fragen.

# Kontext

- Baut auf [A1](/aufgaben/a1-live-chart-bridge.md), [A4](/aufgaben/a4-eingebetteter-dialog.md)
  und [A6](/aufgaben/a6-ki-kontext-analyse.md) auf.
- Bestehende Muster: Plugin-Overlays unter `site/*.mjs`, Workspace-State/`sanitize_state` in
  `serve.py`, Kontext-Builder in `agent_context.py`.

# Betroffene Dateien

- `site/index.html`
- `site/focus-marks.mjs` (neu)
- `serve.py` (State-Sanitize, API, ggf. Broadcast/Reload)
- `agent_context.py`
- `tools/chartctl.py`
- `tests/test_focus_marks.py` (neu)

# Ergebnisse

- **2026-12-27 (PM):** Umgesetzt: gemeinsame Validierung/Persistenz in `focus_marks.py`, Workspace-State um `focusMarks` erweitert (sanitize/load rückwärtskompatibel, bestehende States ohne Feld liefern `[]`), Agent-Kontext enthält Markierungen mit Nummer/ID/Dataset/Koordinaten/Notiz und den zugehörigen Bars (begrenzt, deterministisch, ohne Secrets), UI-Plugin `site/focus-marks.mjs` mit Markieren-Modus (Klick = Pin, Ziehen = Rechteck), Nummern-Badges, Notizfeld, Einzel-Löschen und Persistenz; `rh.focus.list|get|add|remove|clear` sowie `chartctl focus list|add|remove|clear` und `/api/agent/focus` (Auth, Read-only-Gate, Bestätigung für destruktive Befehle, Live-SSE-Event `focus`). Tests: `tests/test_focus_marks.py` (State-Sanitize/Roundtrip, Kontext-Aggregation Pin/Rechteck/leer, Node-DOM-Harness Setzen/Löschen/Overlay, API/CLI/Read-only/Validierung). Status: zur Abnahme.
- **2026-12-27 (PM, UX-Feedback):** Markieren ist jetzt Einmal-Modus: nach dem Loslassen (Pin oder Rechteck) endet der Markier-Modus automatisch und die neue Markierung bleibt ausgewählt. Im normalen Mausmodus zeigt die ausgewählte Markierung Anfasser (8 Punkte am Rechteck, Pin-Handle) zum Größenändern per Ziehen sowie Verschieben per Drag; Klicks daneben erzeugen keine neuen Markierungen. Hinweis-Texte in der UI angepasst; Tests um Einmal-Modus, Anfasser-Resize, Move und Nicht-Neuanlage erweitert (`tests/` 62 passed, 1 skipped).
