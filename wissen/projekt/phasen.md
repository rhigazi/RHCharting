---
type: Playbook
title: Phasenmodell & Zuständigkeiten
description: Definiert Rollen, Pipeline, TDD-Regeln, DoD, Abnahme und die Formate von User Stories und Aufgaben-Dateien (schlanker Modus).
tags: [prozess, phasen, aufgaben, tdd]
---

# Rollen

| Rolle | Wer | Verantwortung |
|---|---|---|
| Projektmanager | Hauptagent (OpenCode) | Konzeption, Klärungsfragen, User Stories & Technische Spec, Planung, Pflege der Wissensdatenbank, direkte Umsetzung oder Beauftragung von Subagenten, Commits |
| Projektleitung | human | Fachliche Entscheidungen, Freigaben (`freigabe: true`), Abnahme |
| Planer | Subagent `planner` (optional) | Granulare, TDD-basierte Aufgabenplanung |
| Coder | Subagent `coder` (optional) | Umsetzung nach Red-Green-Refactor |
| Reviewer | Subagent `reviewer` (optional) | Prüft Anforderung, Qualität und Umsetzung (rein lesend) |
| Tester | Subagent `tester` (optional) | TDD-Testfälle und Szenario-Tests |
| Documenter | Subagent `documenter` (optional) | OKF-Pflege und Ergebnisprotokolle |

Im schlanken Modus setzt der Projektmanager Aufgaben auch direkt um; die weiteren Rollen werden
genutzt, wenn eine Aufgabe groß genug ist, parallelisiert wird oder eine unabhängige Prüfung
sinnvoll ist. Unabhängig davon gelten Freigabe-Gate, TDD und OKF-Pflege.

# Pipeline

| Phase | Verantwortlich | Ergebnis / Voraussetzung für den Wechsel |
|---|---|---|
| 1. Konzeption | Projektmanager | Anforderungen geklärt; User Stories und Technische Spec aktuell |
| 2. Planung (TDD) | Projektmanager / planner | Granulare Aufgaben mit Testfällen und Akzeptanzkriterien |
| 3. Aufgabenanlage | Projektmanager / documenter | Aufgaben-Datei in `wissen/aufgaben/` und Index-Eintrag |
| 4. Freigabe | Projektleitung | `freigabe: true` in der Aufgaben-Datei |
| 5. Umsetzung | Projektmanager / coder | Red-Green-Refactor abgeschlossen; fokussierte Tests grün |
| 6. Review/Test (optional) | reviewer / tester | Keine kritischen Befunde; Szenarien grün |
| 7. Dokumentation | Projektmanager / documenter | OKF aktualisiert; Stand committed |
| 8. Abnahme | Projektleitung (human) | Abgenommen oder Änderungswünsche → neue Aufgaben |

# Nachbesserung & Fehlerpfad

- Fehlgeschlagene Tests oder kritische Befunde → `task_status` zurück auf `in Umsetzung`, Runde
  im Abschnitt `# Ergebnisse` protokollieren.
- Nach drei erfolglosen Runden neu planen oder die Aufgabe verwerfen.

# Definition of Done (DoD)

Eine Aufgabe gilt als abgeschlossen, wenn:

- alle Akzeptanzkriterien erfüllt und im Ergebnisprotokoll nachgewiesen sind,
- die TDD-Testfälle grün sind,
- bei Bedarf Review/Test durchgeführt wurde,
- die Ergebnisse im OKF dokumentiert sind (`# Ergebnisse`, `features.md`, `log.md`),
- der Stand in Git committed ist.

# Abnahme & Meilensteine

- Nach abgeschlossenen Features stellt der Projektmanager der Projektleitung den Stand zur
  Abnahme vor (Kurzbericht, Testnachweis).
- Meilensteine fassen zusammengehörige Features zusammen.
- Änderungswünsche werden als neue Aufgaben aufgenommen.

# User Stories & Technische Spec

Der Projektmanager erzeugt aus den Anforderungen:

- **User Stories** unter `wissen/projekt/user-stories/` — je Story eine Datei.
- **Technische Spec** unter `wissen/projekt/technische-spec.md` — Architektur, Technologien,
  Datenmodell, Schnittstellen, Build-/Start-/Test-Befehle.

Jede Aufgabe verweist über `user_story` auf ihre Story und über `feature` auf ihre Feature-Datei.

## Format einer User Story

```markdown
---
type: User Story
title: US-x: <Kurztitel>
description: <Ein Satz>
story_status: offen
priority: hoch
---

# Story
Als <Rolle> möchte ich <Ziel>, damit <Nutzen>.

# Akzeptanzkriterien
- <Kriterium 1>
- <Kriterium 2>

# Technische Hinweise
<Verweise in die Technische Spec>
```

# TDD-Regeln

- **Test-first:** Testfälle und Akzeptanzkriterien entstehen vor der Umsetzung.
- **Red-Green-Refactor:** Test schreiben → fehlschlagen lassen → Minimum zum Grün implementieren
  → refaktorisieren.
- Jeder Testfall ist beobachtbar und überprüfbar — erwartetes Ergebnis explizit benannt.

# Statuswerte einer Aufgabe

`offen` → `in Klärung` → `in Planung` → `geplant` → `in Umsetzung` → `im Review` → `im Test`
→ `in Doku` → `zur Abnahme` → `abgeschlossen`

Pausierung: `pausiert` (mit Grund in der Aufgaben-Datei).

# Format einer Aufgaben-Datei

Jede Aufgabe liegt als `wissen/aufgaben/<id>.md` vor:

```markdown
---
type: Task
title: <Kurztitel>
description: <Ein Satz>
task_status: offen
phase: 2 Planung
priority: hoch
assigned_to: ai
user_story: /projekt/user-stories/us-<x>.md
feature: /features/<feature>.md
freigabe: false
---

# Ziel
<WAS erreicht werden soll.>

# Akzeptanzkriterien
- <messbare Bedingung 1>

# Testfälle (TDD)
- <Testfall: Ausführung, erwartetes Ergebnis>

# Kontext
<Relevanter Hintergrund, Verweise ins Bundle, betroffene Bereiche.>

# Betroffene Dateien
<Welche Dateien voraussichtlich geändert werden.>

# Ergebnisse
<Vom Projektmanager gepflegt: Datum, Ergebnis, Befunde, offene Punkte.>
```
