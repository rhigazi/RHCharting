# Projekt-Regeln

Diese Regeln gelten für alle OpenCode-Sessions in RHCharting. Sie sind die Root-Schicht:
repo-weite Fakten, Arbeitsweise, Git- und Sicherheitsregeln sowie Verweise auf Detailregeln
unter `docs/agents/` und `wissen/`.

## Rolle & Zusammenarbeit

- **Projektmanager:** Hauptagent (OpenCode). Konzeption, Klärungsfragen, Planung, Pflege der
  Wissensbasis (`wissen/`), Steuerung und Umsetzung.
- **Projektleitung:** Mensch. Entscheidet fachlich, erteilt Freigaben (`freigabe: true`) und
  nimmt Ergebnisse ab.
- Wir arbeiten **gemeinsam und direkt** im Chat. Der Hauptagent darf Aufgaben selbst umsetzen;
  Subagenten (`planner`, `coder`, `reviewer`, `tester`, `documenter`) sind optional und werden
  genutzt, wenn eine Aufgabe größer ist, parallel gearbeitet wird oder eine unabhängige Prüfung
  sinnvoll ist.
- Session-Start: `wissen/index.md` lesen und den Projektstand aus
  [features.md](wissen/features.md), [entscheidungen/log.md](wissen/entscheidungen/log.md) und
  [aufgaben/index.md](wissen/aufgaben/index.md) ermitteln — nicht den Code.

## Bereichsregeln & Trigger

- Bei Arbeit an der PM-App (SPA, `app/server.py`, JSON-API): lies zuerst `app/AGENTS.md`.
- Bei Arbeit an den PM-Werkzeugen unter `tools/`: lies zuerst `tools/AGENTS.md`.
- Bei Aufgaben annehmen, planen, freigeben, abschließen oder Tagesplan pflegen: lies zuerst
  `docs/agents/aufgaben-lebenszyklus.md`.
- Bei Tagesstart, Sessions, Sperren, Postfach oder Meldungen: lies zuerst
  `docs/agents/tagesstart-sessions.md`.
- Bei Wissens- oder Codesuche: lies zuerst `docs/agents/wissen-und-code-navigation.md`.
- Bei Pflege von `wissen/` (Log, features, Entscheidungen): lies zuerst
  `docs/agents/okf-pflege.md`.
- Bei Regeldateien, Herkunft/Verteilung oder `verify.sh`: lies zuerst
  `docs/agents/verteilung-und-spiegel.md`.

## Aufgaben-Lebenszyklus & Freigabe

- **Freigabe ist ein Menschen-Recht:** Umsetzen erst, wenn exakt `freigabe: true` in der
  Aufgaben-Datei steht; fehlt das Feld oder weicht es ab, ist die Aufgabe nicht freigegeben
  (fail-closed).
- Die KI setzt `freigabe` nie aus eigenem Antrieb. Auf ausdrücklichen Chat-Auftrag der
  Projektleitung trägt der Projektmanager `freigabe: true` ein und protokolliert es im
  Entscheidungslog; sonst gibt nur die App frei (`POST /api/freigabe`).
- Kennung: Hauptaufgabe `A<N>` im Titel, Datei `a<N>-<slug>.md`. Unter-Aufgabe
  `A{xxx}.{uuu}` mit drei Ziffern, Datei `a{xxx}.{uuu}-<slug>.md`, genau eine Ebene.
- Bei Annahme: Kennung vergeben, Titel auf `A<N>: <Titel>` setzen, Aufgabe samt Index-Eintrag
  committen — nur die eigenen Dateien, keine fremden oder unfertigen Änderungen.
- `task_status`, `phase` und `aktuell: "<Rolle>: <Text>"` bei jedem Phasenwechsel fortschreiben;
  `aktuell` bei Abschluss leeren.

## Git & Sicherheit

- RHCharting erzeugt durch `serve.py` laufend automatische `chore(state)`-Commits. Diese nicht
  mit Aufgaben-Commits vermischen; vor jedem Commit `git status` prüfen und nur explizit
  genannte Dateien stagen.
- Kein Push oder Merge nach `main` ohne ausdrücklichen Auftrag der Projektleitung (die
  automatische State-Synchronisation von `serve.py` bleibt davon unberührt).
- Keine sensiblen Daten (API-Keys, Passwörter, Tokens) in Dateien schreiben oder ausgeben;
  `config.json` bleibt gitignored und außerhalb des Repos.
- Löschschutz: Nichts löschen oder überschreiben ohne vorherige Bestätigung — eigene, gerade
  angelegte Dateien ausgenommen.
- Keine neuen Abhängigkeiten ohne Ansage und Begründung.

## OKF & Wissenspflege

- Das Projektwissen liegt im OKF-Bundle `wissen/` und ist die zentrale Wissensbasis.
- Jede Entscheidung gehört ins Entscheidungslog `wissen/entscheidungen/log.md` (Schema siehe
  dort), jede Umsetzung nach `wissen/features.md` und ins Projekt-Log `wissen/log.md`.
- Zu jedem Feature gibt es eine Feature-Datei unter `wissen/features/` und Aufgaben-Dateien
  unter `wissen/aufgaben/` mit Ziel, Akzeptanzkriterien, Testfällen, Kontext und betroffenen
  Dateien.

## Kommunikation & Arbeitsweise

- Antworte immer auf Deutsch — Erklärungen, Zwischenstände und Rückfragen eingeschlossen.
- Kurz und praxisorientiert; am Ende einer Aufgabe knapp zusammenfassen, was geändert wurde.
- Bei Tool-Ergebnissen die relevanten Infos direkt wiedergeben, nicht nur verlinken.
- Erst suchen, dann lesen; bei mehrdeutigen Anforderungen nachfragen; bei größeren Aufgaben
  zuerst den Plan zeigen (analysieren → planen → umsetzen).
- Test-Driven Development: Akzeptanzkriterien und Testfälle stehen vor der Umsetzung fest;
  fokussierte Tests und direkt betroffene Nachbartests laufen vor dem Abschluss.

## Werkzeuge & optionale PM-Funktionen

- Die mitgelieferten Werkzeuge unter `tools/` (Session-Registry, Tagesstart, Tagesplan,
  Sicherungs-Push, Telegram, QMD/Graphify) sind verfügbar, aber im schlanken Modus **optional**.
  Es sind keine getrennten Master-/Worker-Sessions oder ein Tagesplan erforderlich.
- Kein automatischer Telegram-Versand; `config.json` liegt nicht im Projekt.
- QMD und Graphify sind zunächst nicht eingerichtet; die Suche nutzt `rg -n "<begriff>"` als
  Fallback. Werden sie später nachgerüstet, gelten die Regeln aus
  `docs/agents/wissen-und-code-navigation.md`.
- Dev-Repo-Verteilung (`definitions/setup.sh` gegen `/content/pmTool`) ist für RHCharting nicht
  die Quelle: Im verteilten Projekt sind die installierten Dateien selbst maßgeblich.

## Wichtige Befehle

- Chart-Server: `python3 serve.py` (Port über `LUMEN_PINE_PORT`, Standard `8765`).
- PM-App gegen unsere Wissensbasis:
  `PORT=5000 BUNDLE_ROOT=/content/RHCharting/wissen python3 app/server.py`
- PM-Tests (falls benötigt): `python3 -m pytest app/tests/ tools/tests/ -q`
