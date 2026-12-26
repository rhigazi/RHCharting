# Aufgaben-Lebenszyklus

Zweck: Schlanker Weg einer Aufgabe von der Idee bis zum Abschluss — Kennung, Freigabe-Gate,
Statuswerte und Verifikation. RHCharting nutzt den **schlanken Modus**: Der Projektmanager
setzt direkt um; Subagenten sind gezielt einsetzbare Helfer, keine Pflichtstationen.

## Ablauf

1. **Wahrnehmen/Anlegen:** Neue Aufgabe unter `wissen/aufgaben/` anlegen oder übernehmen:
   Kennung `A<N>` im Titel, Datei `a<N>-<slug>.md`, Index in `wissen/aufgaben/index.md`.
   Kurz festhalten: Ziel, Akzeptanzkriterien, Prüfplan, Kontext, betroffene Dateien.
   `freigabe: false`, sofern die Projektleitung nicht bereits freigegeben hat.
2. **Freigabe:** Die Projektleitung setzt `freigabe: true` (App `POST /api/freigabe` oder
   ausdrücklich im Chat; dann trägt der Projektmanager es ein und protokolliert es im
   Entscheidungslog). Ohne exakt `freigabe: true` wird nicht umgesetzt (fail-closed).
3. **Umsetzung:** Der Projektmanager implementiert direkt im Chat in kleinen Schritten.
   Optional: `planner` für große/unklare Aufgaben, `reviewer` für sicherheits-/state-kritische
   Änderungen oder vor Meilensteinen, `tester` für aufwendige UI-/E2E-Szenarien.
   `coder`/`documenter` sind in der Regel nicht nötig.
4. **Verifikation:** Fokussierte Tests der betroffenen Logik plus ein Live-/Smoke-Check
   (z. B. `curl`, Screenshot, `chartctl`, Browser). Tests, wo sie zählen — kein TDD-Dogma.
   Volle PM-Suite (`python3 -m pytest app/tests/ tools/tests/ -q`) nur bei Änderungen an
   `app/`/`tools/` oder bei Bedarf/Meilenstein.
5. **Abschluss:** Ergebnis kurz in `# Ergebnisse` der Aufgaben-Datei notieren, OKF bei Bedarf
   aktualisieren (`wissen/features.md`, `wissen/log.md`), Status auf `zur Abnahme`, eigene
   Dateien committen. Nach Abnahme durch die Projektleitung: `abgeschlossen`.

## Kennung, Titel, Dateiname

- Hauptaufgabe: `A<N>` im Titel, Datei `a<N>-<slug>.md`.
- Unter-Aufgabe: `A{xxx}.{uuu}` im Titel mit drei Ziffern `001`–`999`, Datei
  `a{xxx}.{uuu}-<slug>.md`; genau eine Ebene. Die Unter-Kennung vergibt die App beim Anlegen.

## Statuswerte

`offen` → `in Umsetzung` → `zur Abnahme` → `abgeschlossen` (Ausnahme: `pausiert`)

`phase` und `aktuell: "<Rolle>: <Text>"` sind optionale Hilfsfelder und werden nur gepflegt,
wenn sie Übersicht bringen. Gültige Rollen: `planner`, `coder`, `reviewer`, `tester`,
`documenter`, `PM` (mit Aliassen `planer`, `review`, `doku`, `projektmanager`,
`projektleitung`).

## Freigabe & Wellen

- `freigabe` ist ein Menschen-Recht; die KI setzt es nie aus eigenem Antrieb (KI-Weg
  `POST /api/meta` → `403`).
- Wellen sind in RHCharting nicht angelegt. Werden später welche genutzt, muss zusätzlich die
  zugehörige Welle freigegeben sein (Aufgabe UND Welle).
- Ein Entzug bricht keine laufende Umsetzung ab, sperrt aber weitere Beauftragungen.

## Qualitäts- & Git-Regeln beim Abschluss

- Nur beauftragte Änderungen; keine unnötigen Refactorings, keine neuen Abhängigkeiten ohne
  Ansage.
- Eigene Dateien explizit stagen und committen; keine fremden/unfertigen Änderungen mitnehmen.
- **Kein Push/Merge nach `main`** ohne ausdrücklichen Auftrag der Projektleitung; die
  automatischen `chore(state)`-Commits von `serve.py` bleiben davon unberührt.
- Bei sicherheitsrelevanten oder state-kritischen Änderungen gezielt den `reviewer` holen.

## Sessions & Tagesplan (optional)

`tools/session.py`, `tools/tagesstart.py`, `tools/tagesplan.py` und Telegram sind verfügbar,
aber nicht verpflichtend. Details bei Bedarf in
[tagesstart-sessions.md](tagesstart-sessions.md).

Kurzregeln stehen in der Root-`AGENTS.md`; Formatfragen in [okf-pflege.md](okf-pflege.md).
