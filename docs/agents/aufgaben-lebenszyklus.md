# Aufgaben-Lebenszyklus

Zweck: Der Weg einer Aufgabe von der Wahrnehmung bis zum Abschluss — Kennung und Dateiname,
Freigabe-Gate, Arbeitsstatus `aktuell:` und Aufgaben-Gate. RHCharting nutzt den **schlanken
Modus**: Der Projektmanager arbeitet direkt mit der Projektleitung zusammen; Subagenten und
Session-Werkzeuge sind optional.

## Ablauf

1. **Wahrnehmen:** `git status` und `wissen/aufgaben/` prüfen (neue Aufgabe ohne `aNN-`-Präfix,
   `task_status: offen`, `owner: ai`) sowie Hinweise in der PM-App beachten.
2. **Annehmen:** Kennung `A<N>` vergeben, Titel auf `A<N>: <Titel>` setzen, Datei auf
   `a<N>-<slug>.md` umbenennen und im Index `wissen/aufgaben/index.md` eintragen. Die eigenen
   Dateien anschließend committen (nur diese Dateien stagen; fremde Änderungen nicht mitnehmen).
3. **Planen:** Ziel, Akzeptanzkriterien und Testfälle (TDD) in der Aufgaben-Datei festhalten;
   optional übernimmt der Subagent `planner` einen granularen Plan.
4. **Gate prüfen:** Umsetzung erst nach `freigabe: true` (siehe unten).
5. **Umsetzen und abschließen:** Der Projektmanager setzt direkt um oder beauftragt optional
   `coder` → `reviewer` → `tester` → `documenter`. Fokussierte Tests grün, OKF aktualisiert,
   Ergebnisprotokoll in `# Ergebnisse`, Status auf `zur Abnahme` (oder nach Abnahme
   `abgeschlossen`) und eigenen Stand committen.

## Kennung, Titel, Dateiname

- Hauptaufgabe: `A<N>` im Titel, Datei `a<N>-<slug>.md`.
- Unter-Aufgabe: `A{xxx}.{uuu}` im Titel mit drei Ziffern `001`–`999`, Datei
  `a{xxx}.{uuu}-<slug>.md`; genau eine Ebene.
- Die Unter-Kennung vergibt die App beim Anlegen; die KI ändert sie nicht.

## Freigabe-Gate

Freigabe setzt ausschließlich die Projektleitung — über die PM-App (`POST /api/freigabe`; der
KI-Weg `POST /api/meta` scheitert mit `403`) oder ausdrücklich im Chat. Im Chat-Fall trägt der
Projektmanager `freigabe: true` in die Aufgaben-Datei ein und protokolliert die Freigabe im
Entscheidungslog.

- Gültig ist nur der exakte Wert `freigabe: true`; fehlt das Feld oder weicht es ab, ist die
  Aufgabe **nicht freigegeben** (fail-closed).
- Die KI setzt `freigabe` nie aus eigenem Antrieb.
- Wellen sind in RHCharting nicht angelegt; falls später welche angelegt werden, gilt das
  Wellen-Gate zusätzlich (Aufgabe UND Welle müssen freigegeben sein).
- Ein Entzug bricht keine laufende Umsetzung ab, sperrt aber weitere Beauftragungen.

## Arbeitsstatus `aktuell:`

Bei jedem Phasenwechsel `task_status`, `phase` und ggf. `aktuell: "<Rolle>: <Text>"` in der
Aufgaben-Datei fortschreiben (z. B. `PM: Umsetzung A1`); bei Abschluss wird `aktuell` geleert.
Gültige Rollen: `planner`, `coder`, `reviewer`, `tester`, `documenter`, `PM` (mit Aliassen
`planer`, `review`, `doku`, `projektmanager`, `projektleitung`).

## Aufgaben-Gate

- Fokussierte TDD-Tests der Aufgabe und direkt betroffene Nachbartests laufen grün.
- Bei größeren oder riskanten Änderungen optional Review/Test durch Subagenten.
- Doku in der Aufgaben-Datei (`# Ergebnisse`) sowie in `wissen/features.md` und `wissen/log.md`
  ist aktualisiert; Entscheidungen stehen im Entscheidungslog.
- Der Stand ist in Git committed (nur explizit gestagte Dateien). **Kein Push nach `main`** ohne
  ausdrücklichen Auftrag der Projektleitung; automatische `chore(state)`-Commits von `serve.py`
  bleiben davon unberührt.
- Ein vollständiger Gesamtlauf (`python3 -m pytest app/tests/ tools/tests/ -q`,
  `bash definitions/verify.sh .`) ist kein Pflicht-Gate; er läuft bei Bedarf oder vor
  Meilensteinen.

## Tagesplan & Sessions (optional)

Die Werkzeuge `tools/session.py`, `tools/tagesstart.py` und `tools/tagesplan.py` sind vorhanden,
aber nicht verpflichtend. Ohne parallele Sessions genügt der normale Arbeitsablauf oben.
Werden mehrere Sessions parallel genutzt, gelten die Kurzregeln aus
[tagesstart-sessions.md](tagesstart-sessions.md).

Kurzregeln stehen in der Root-`AGENTS.md`; die Dokumentationspflichten in
[okf-pflege.md](okf-pflege.md).
