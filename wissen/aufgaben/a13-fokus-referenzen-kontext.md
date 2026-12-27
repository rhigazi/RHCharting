---
type: Task
title: "A13: Fokus-Referenzen & Kontextqualität (#N eindeutig, lesbare Zeiten, volle Fokus-Bars)"
description: "#N bezieht sich immer auf Fokus-Markierungen (nie auf Zeichnungen), fehlende Markierungen werden sauber gemeldet, Zeiten sind lesbar und markierte Bereiche werden nicht unnötig bei 200 Bars abgeschnitten."
task_status: abgeschlossen
phase: Abnahme
priority: hoch
assigned_to: ai
user_story: /projekt/user-stories/us-4-ki-kontext-analyse.md
feature: /features/chart-fokus.md
freigabe: true
---

# Ziel

Die Praxis-Diskussion hat gezeigt, dass der Agent bei „#1“ auf eine Zeichnung („Textmarke
257.5“) auswich und bei einem 208-Bar-Rechteck 8 Bars verlor. Referenzen müssen eindeutig
sein, Zeiten/Zeichnungen verständlich dargestellt und markierte Bereiche vollständig im
Kontext ankommen.

# Akzeptanzkriterien

- **Eindeutige Nummerierung:** Fokus-Markierungen bleiben `#1`, `#2`, …; Zeichnungen werden im
  Agent-Kontext nicht mehr als `#N`, sondern z. B. als `Z1`/„Zeichnung 1“ bezeichnet. Rohe
  Zeichnungstypen (`文字`, `趋势线`, `矩形`) erscheinen lesbar (z. B. Text, Trendlinie, Rechteck).
- **Prompt-Regel & Schutz:** Der System-/Prompt-Kontext stellt klar, dass „#N“ ausschließlich
  Fokus-Markierungen meint. Nennt der Nutzer `#N`, gibt es aber keine passende Markierung,
  wird ein expliziter Hinweis ergänzt („Keine Fokus-Markierung #N – nicht auf Zeichnung
  ausweichen“). Die Antwort fragt nach bzw. erklärt die fehlende Markierung.
- **Volle Fokus-Bars:** `focusBars`-Default steigt von 200 auf mindestens 500 (Max 1000), sodass
  208-Bar-Rechtecke vollständig geliefert werden; bei Überschreitung klarer Hinweis plus
  unveränderte Bereichs-Summary.
- **Lesbare Zeiten:** Fokus-Markierungen und Bereichsangaben enthalten UTC-ISO-Zeit (plus
  optional Millisekunden) statt nur roher Epoch-Millisekunden; Timeframe und Preisbereich
  sind eindeutig beschriftet.
- Tests: Referenz-Kollision mit Zeichnungen, fehlende `#N`-Markierung, 208-Bar-Rechteck ohne
  Kürzung, Kürzungs-Hinweis über Limit, lesbare Zeit-/Typformatierung im Markdown/JSON.

# Prüfplan

- Unit: Kontext mit Fokus-Rechteck + Zeichnungen enthält `#1` nur für die Markierung und `Z1…`
  für Zeichnungen; Markdown zeigt ISO-Zeit und klare Typen.
- Unit: `build_context` mit 208 Bars bei Default-Limit liefert 208 Bars; über 500 kürzt mit Hinweis.
- Integration: Chat-Prompt mit „was siehst du in #1“ ohne Fokus-Markierung enthält den Schutz-
  Hinweis statt einer Zeichnungsinterpretation.
- Manuell: Markierten Wendepunkt #1 fragen; keine Verwechslung mit Textmarken, alle Bars da.

# Kontext

- Praxis-Transkript vom 2026-12-27: erste Antwort interpretierte `#1` als Textmarke (473,37,
  „257.5“), weil Zeichnungen ebenfalls `#1`-Nummern hatten; zweite Antwort beklagte „8 der
  208 Fokus-Bars fehlen (nur letzte 200 geliefert)“ und zeigte rohe Epoch-Zeiten.
- Erweitert die bestehenden Fokus-Kontext-Aufgaben [A10](/aufgaben/a10-chart-fokus-markierungen.md)
  und [A11](/aufgaben/a11-fokus-kontext-screenshot.md).

# Betroffene Dateien

- `agent_context.py`
- `agent_chat.py`
- `serve.py`
- `tests/test_focus_context.py` / `tests/test_focus_marks.py` (erweitern)

# Ergebnisse

- Umgesetzt in `agent_context.py`, `agent_chat.py`, `serve.py`:
  - Fokus-Markierungen bleiben `#1`, `#2`, …; Zeichnungen werden als `Z1`, `Z2`, … mit lesbaren
    Typen (Text, Trendlinie, Rechteck …) in JSON (`ref`, `typeLabel`) und Markdown dargestellt.
  - Prompt-Regel „#N ausschließlich Fokus-Markierungen“; bei fehlender Markierung expliziter
    Schutz-Hinweis („Keine Fokus-Markierung #N – nicht auf Zeichnung ausweichen“).
  - `focusBars`-Default 500 (Max 1000); 208-Bar-Rechteck vollständig, über Limit klarer Hinweis
    bei unveränderter Bereichs-Summary.
  - UTC-ISO-Zeiten zusätzlich zu Epoch-Millisekunden in JSON (`timeIso`, `t1Iso`, `t2Iso`,
    `rangeIso`, `fromIso`/`toIso`) und Markdown-Tabellen; Timeframe/Preisbereich beschriftet.
- Tests: `tests/test_focus_context.py` um A13-Fälle erweitert (Zeichnungs-Kollision,
  fehlende `#N`-Markierung inkl. Chat-Integration, 208 Bars/Trunkierung >500, ISO-Zeit).
  `python3 -m pytest tests/test_focus_context.py tests/test_agent_context.py tests/test_agent_chat.py -q`
  → 22 passed (vor Ergänzung des Integrationstests; danach 11 in `test_focus_context.py`).
- Live-/Smoke-Check: noch offen (kein Chart-Tab aktiv).
