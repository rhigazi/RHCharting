---
type: Playbook
title: Phasenmodell & Zuständigkeiten
description: Schlanker Arbeitsablauf für RHCharting — Rollen, Statuswerte, Teststrategie und Aufgabenformat.
tags: [prozess, phasen, aufgaben, teststrategie]
---

# Rollen

| Rolle | Wer | Verantwortung |
|---|---|---|
| Projektmanager | Hauptagent (OpenCode) | Konzeption, kurze Klärung, Umsetzung, Verifikation, OKF-Pflege, Commits |
| Projektleitung | human | Fachliche Entscheidungen, Freigaben (`freigabe: true`), Abnahme |
| Reviewer | Subagent `reviewer` (optional) | Frischer Blick bei sicherheits-/state-kritischen Änderungen oder vor Meilensteinen (rein lesend) |
| Tester | Subagent `tester` (optional) | Aufwendige UI-/E2E-Szenarien |
| Planer | Subagent `planner` (optional) | Große oder unklare Features zerlegen |

`coder` und `documenter` sind verfügbar, aber im Regelfall nicht nötig: Der Projektmanager
setzt direkt um und pflegt die Wissensbasis selbst. Es gibt **keine Delegationspflicht**.

# Ablauf

1. **Aufgabe:** Ziel, Akzeptanzkriterien, kurzer Prüfplan und betroffene Dateien in
   `wissen/aufgaben/a<N>-<slug>.md` festhalten; Index-Eintrag pflegen.
2. **Freigabe:** Projektleitung setzt `freigabe: true` (in der App oder ausdrücklich im Chat —
   dann trägt der Projektmanager es ein und protokolliert es im Entscheidungslog).
3. **Umsetzung:** direkt durch den Projektmanager in kleinen Schritten; bei Bedarf
   `planner`/`reviewer`/`tester` gezielt einsetzen.
4. **Verifikation:** fokussierte Tests + Live-/Smoke-Check; volle PM-Suite nur bei
   Änderungen an `app/`/`tools/` oder bei Bedarf.
5. **Abschluss:** OKF aktualisieren, Ergebnis kurz in `# Ergebnisse` notieren, Status auf
   `zur Abnahme` (nach Abnahme `abgeschlossen`), eigene Dateien committen.

# Statuswerte & Arbeitsstatus

`offen` → `in Umsetzung` → `zur Abnahme` → `abgeschlossen` (Ausnahme: `pausiert`)

`phase` und `aktuell: "<Rolle>: <Text>"` sind optionale Hilfsfelder. Rollen für `aktuell`:
`planner`, `coder`, `reviewer`, `tester`, `documenter`, `PM` (mit Aliassen `planer`, `review`,
`doku`, `projektmanager`, `projektleitung`).

# Teststrategie (pragmatisch)

- **Tests begleitend oder test-first** bei klaren Logik-Verträgen: Server-Logik (`serve.py`),
  Bridge-Protokoll/`chartctl`, Pine-Loop, State-Roundtrips, Änderungen an PM-App/Werkzeugen.
- **Pragmatisch bei UI/Canvas/Explorativem:** kurzer Spike, Live-Check (Screenshot, HTTP,
  `chartctl`, Browser-Smoke); danach für stabiles Verhalten einen schlanken Regressionstest
  ergänzen. Kein Test-first-Zwang.
- **Verifikation:** fokussierte Tests der betroffenen Teile + ein Smoke-Check.
  `python3 -m pytest app/tests/ tools/tests/ -q` nur bei Berührung von `app/`/`tools/` oder
  bei Bedarf/Meilenstein.
- **Bugs:** wenn sinnvoll mit Regressionstest absichern.

# Definition of Done (DoD)

- Akzeptanzkriterien erfüllt, Ergebnis im Abschnitt `# Ergebnisse` kurz belegt.
- Passende Tests/Checks grün (fokussiert + Smoke).
- OKF bei Bedarf aktualisiert (`features.md`, `log.md`, Entscheidungslog bei echten
  Weichenstellungen).
- Stand in Git committed (nur gewünschte Dateien; kein Push nach `main` ohne Auftrag).

# Abnahme & Meilensteine

- Nach abgeschlossenen Features stellt der Projektmanager der Projektleitung knapp vor, was
  umgesetzt und wie es geprüft wurde.
- Änderungswünsche werden als neue Aufgaben aufgenommen.

# Format einer User Story

```markdown
---
type: User Story
title: "US-x: <Kurztitel>"
description: <Ein Satz>
story_status: offen
priority: hoch
---

# Story
Als <Rolle> möchte ich <Ziel>, damit <Nutzen>.

# Akzeptanzkriterien
- <Kriterium 1>
```

# Format einer Aufgaben-Datei

```markdown
---
type: Task
title: "A<N>: <Kurztitel>"
description: <Ein Satz>
task_status: offen
phase: 1 Konzept          # optional
priority: hoch
assigned_to: ai
user_story: /projekt/user-stories/us-<x>.md
feature: /features/<feature>.md
freigabe: false
---

# Ziel
<WAS erreicht werden soll.>

# Akzeptanzkriterien
- <messbare Bedingung>

# Prüfplan
- <Test/Check: Ausführung, erwartetes Ergebnis>

# Kontext
<Relevanter Hintergrund, Verweise ins Bundle, betroffene Bereiche.>

# Betroffene Dateien
<Voraussichtlich geänderte Dateien.>

# Ergebnisse
<Datum, Ergebnis, Befunde, offene Punkte.>
```
