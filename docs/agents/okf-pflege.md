# OKF-Pflege

Zweck: Das OKF-Bundle `wissen/` bleibt auffindbar, ehrlich und für die PM-App lesbar —
Log-Formate, Feature-Liste, Dokumentationspflichten und Zuständigkeiten.

## Formate

- **Entscheidungslog** `wissen/entscheidungen/log.md`: je Eintrag die Überschrift
  `## YYYY-MM-DD: <Kernsatz>` und die Pflichtfelder `Aufgabe`, `Kontext`, `Entscheidung`,
  `Begründung`, `Auswirkung` (je Zeile `- **Feld:** Wert`). Maschinell prüfbar mit
  `tools/log_schema.py` (`pruefe_eintrag`). Jede getroffene Entscheidung kommt hinein, auch
  dokumentierte Standardannahmen.
- **Projekt-Log** `wissen/log.md`: jede Umsetzung als Eintrag unter dem Tagesdatum, neueste
  zuerst (`## YYYY-MM-DD`, darunter Stichpunkte).
- **Feature-Übersicht** `wissen/features.md`: Die PM-App parst die Abschnitte
  `# Offene Features` und `# Umgesetzte Features`. Jede Feature-Zeile ist ein Top-Level-Bullet,
  das **mit einem Markdown-Link auf die Feature-Datei beginnt**:
  `- [Titel](/features/<slug>.md) — Beschreibung · **offen** · Priorität **hoch**`.
  Statuswörter in Fettschrift: `offen`, `in Umsetzung`, `umgesetzt`, `pausiert`; Priorität:
  `hoch`, `mittel`, `niedrig`. Zugehörige Aufgaben stehen als eingerückte Unterpunkte mit
  Links auf `aufgaben/…md` darunter. Andere Top-Level-Bullets mit `.md`-Link am Zeilenende
  lassen die Feature-Ansicht fehlschlagen — Formatfehler vermeiden.
- **Feature-Dateien** `wissen/features/<slug>.md`: `type: Feature`, Ziel, Aufgaben, Akzeptanz.
- **Aufgaben** `wissen/aufgaben/a<N>-<slug>.md`: Frontmatter mit `type: Task`, `title`,
  `description`, `task_status`, `phase`, `priority`, `assigned_to`, `user_story`, `feature`,
  `freigabe`; Abschnitte Ziel, Akzeptanzkriterien, Testfälle (TDD), Kontext, Betroffene
  Dateien, Ergebnisse. Index in `wissen/aufgaben/index.md` pflegen.
- **User Stories** `wissen/projekt/user-stories/us-<n>-<slug>.md` mit `type: User Story`,
  `story_status`, `priority`; Index pflegen.

## Dokumentationspflicht (leichtgewichtig)

- Zu jedem Feature in `wissen/features.md` gehören Feature-Datei, Aufgaben-Dateien und
  User-Story-Verweis.
- Zu jeder Aufgabe gehören Ziel, Akzeptanzkriterien, kurzer Prüfplan, Kontext und betroffene
  Dateien — knapp, aber eigenständig abarbeitbar.
- Kein Pflicht-Eintrag für jede Kleinigkeit: Entscheidungslog nur bei echten Weichenstellungen,
  `log.md` und `features.md` bei Abschluss einer Aufgabe/Änderung. Links und Frontmatter
  gültig halten.
- QMD ist in RHCharting nicht eingerichtet; Suche über `rg -n "<begriff>" wissen/` (siehe
  [wissen-und-code-navigation.md](wissen-und-code-navigation.md)).

## Status und Phasen

Statusrecht und Sicherheitsgrenzen stehen in der Root-`AGENTS.md`; der Ablauf in
[aufgaben-lebenszyklus.md](aufgaben-lebenszyklus.md). Die PM-App setzt reservierte Dateien
(`index.md`, `log.md`, `features.md`) schreibgeschützt; Pflege dort erfolgt durch den
Projektmanager.
