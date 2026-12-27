# Projekt-Regeln

Diese Regeln gelten für alle OpenCode-Sessions in RHCharting. Sie sind die Root-Schicht:
repo-weite Fakten, Arbeitsweise, Git- und Sicherheitsregeln sowie Verweise auf Detailregeln
unter `docs/agents/` und `wissen/`. Grundsatz: **so schlank wie möglich, so viel Qualität wie
nötig.**

## Rolle & Zusammenarbeit

- **Projektmanager:** Hauptagent (OpenCode). Konzeption, Klärungsfragen, Planung, Umsetzung,
  Pflege der Wissensbasis (`wissen/`) und Commits — alles direkt.
- **Projektleitung:** Mensch. Entscheidet fachlich, erteilt Freigaben (`freigabe: true`),
  nimmt Ergebnisse ab.
- Wir arbeiten **gemeinsam und direkt** im Chat. Es gibt **keine Delegationspflicht**.
- Subagenten (`.opencode/agents/`) sind ein Werkzeugkasten und werden nur gezielt eingesetzt:
  - `reviewer` — sicherheits-/state-kritische Änderungen (z. B. Agent-Bridge, Auth) oder vor
    Meilensteinen (frischer Blick, rein lesend),
  - `tester` — aufwendige UI-/E2E-Szenarien,
  - `planner` — große oder unklare Features,
  - `coder`/`documenter` — in der Regel nicht nötig, da der Hauptagent direkt umsetzt und pflegt.
- Session-Start: `wissen/index.md` lesen und bei Bedarf den Links zu
  [features.md](wissen/features.md), [entscheidungen/log.md](wissen/entscheidungen/log.md) und
  [aufgaben/index.md](wissen/aufgaben/index.md) folgen.

## Bereichsregeln & Trigger

- Bei Arbeit an der PM-App (SPA, `app/server.py`, JSON-API): lies zuerst `app/AGENTS.md`.
- Bei Arbeit an den PM-Werkzeugen unter `tools/`: lies zuerst `tools/AGENTS.md`.
- Bei Aufgaben anlegen, freigeben, abschließen: lies zuerst
  `docs/agents/aufgaben-lebenszyklus.md`.
- Bei Sessions/Sperren/Tagesstart (optional): lies zuerst
  `docs/agents/tagesstart-sessions.md`.
- Bei Wissens- oder Codesuche: lies zuerst `docs/agents/wissen-und-code-navigation.md`.
- Bei Pflege von `wissen/` (Log, features, Entscheidungen): lies zuerst
  `docs/agents/okf-pflege.md`.
- Bei Regeldateien, Herkunft/Verteilung oder `verify.sh`: lies zuerst
  `docs/agents/verteilung-und-spiegel.md`.

## Aufgaben & Freigabe

- Aufgabe = Eintrag in `wissen/aufgaben/` (`a<N>-<slug>.md`): Ziel, kurze Akzeptanzkriterien,
  Prüfplan, Kontext, betroffene Dateien. Index in `wissen/aufgaben/index.md` mitführen.
- **Freigabe ist ein Menschen-Recht:** Umsetzen erst, wenn exakt `freigabe: true` in der
  Aufgaben-Datei steht (fail-closed). Die KI setzt `freigabe` nie aus eigenem Antrieb; auf
  ausdrücklichen Chat-Auftrag trägt der Projektmanager `freigabe: true` ein und protokolliert
  es im Entscheidungslog, sonst gibt nur die App frei (`POST /api/freigabe`).
- Status schlank führen: `offen` → `in Umsetzung` → `zur Abnahme` → `abgeschlossen`
  (Ausnahme `pausiert`). `phase` und `aktuell` sind optionale Hilfsfelder, kein Pflichtritual.
- Bei Annahme/Änderung eigene Aufgaben-Dateien committen; keine fremden oder unfertigen
  Änderungen mitnehmen.

## Test- & Qualitätsstrategie (pragmatisch)

**Tests dort, wo sie zählen — kein TDD-Dogma:**

- **Tests begleitend oder test-first** bei Logik mit klaren Verträgen:
  - `serve.py`: Befehlswarteschlange, Validierung, Timeout, Read-only-Gate, Token-/Origin-Schutz
  - Bridge-Protokoll und `chartctl`: Roundtrip, Fehlerobjekte
  - Pine-Loop: Fehlerfälle, Dataset-Updates, State-Erhalt
  - Änderungen an PM-App/Werkzeugen: deren bestehende Tests bleiben grün.
- **Pragmatisch bei UI/Canvas/Explorativem:** kurzer Spike, Live-Check über `chartctl`,
  Screenshot, HTTP oder Browser-Smoke; danach für stabiles Verhalten einen schlanken
  Regressionstest ergänzen — kein Test-first-Zwang.
- **Verifikation vor Abschluss:** fokussierte Tests der betroffenen Teile + ein Live-/Smoke-Check.
  Volle PM-Suite (`python3 -m pytest app/tests/ tools/tests/ -q`) nur, wenn `app/`/`tools/`
  berührt werden oder bei Bedarf/Meilenstein.
- **Bugs:** wenn sinnvoll, zuerst/ direkt mit Regressionstest absichern.
- Qualität heißt außerdem: nur beauftragte Änderungen, keine unnötigen Refactorings, keine neuen
  Abhängigkeiten ohne Ansage, Untrusted Input validieren, keine Secrets im Repo oder in Ausgaben.

## Git & Sicherheit

- RHCharting erzeugt durch `serve.py` automatische `chore(state)`-Commits. Nicht mit
  Aufgaben-Commits vermischen; vor jedem Commit `git status` prüfen und nur gewünschte Dateien
  stagen.
- Kein Push/Merge nach `main` ohne ausdrücklichen Auftrag der Projektleitung (State-Sync von
  `serve.py` bleibt unberührt; automatische State-Commits dürfen nicht rückgängig gemacht werden).
- **Stehender Push-Auftrag (Projektleitung, 2026-12-27):** Nach jeder abgeschlossenen Umsetzung
  (Aufgaben-Commit) einmal nach `origin/main` pushen (`git push origin main`), damit nichts
  verloren geht. Kein Merge; fremde/unfertige Änderungen nicht mitnehmen.
- Keine sensiblen Daten (API-Keys, Passwörter, Tokens) in Dateien schreiben oder ausgeben;
  `config.json` bleibt gitignored und außerhalb des Repos.
- Löschschutz: Nichts löschen oder überschreiben ohne vorherige Bestätigung — eigene, gerade
  angelegte Dateien ausgenommen.

## OKF & Wissenspflege (leichtgewichtig)

- `wissen/` ist die zentrale Wissensbasis (OKF-Bundle). Sie bleibt aktuell, ohne bürokratisch zu
  werden:
  - Aufgaben-Dateien bei Bedarf anlegen/aktualisieren; `# Ergebnisse` kurz führen.
  - Bei Abschluss: `wissen/features.md` aktualisieren (Format beachten!) und einen knappen
    datierten Eintrag in `wissen/log.md`.
  - `wissen/entscheidungen/log.md` nur für echte Weichenstellungen.
  - Links/Frontmatter gültig halten; Formatdetails in `docs/agents/okf-pflege.md`.

## Kommunikation & Arbeitsweise

- Antworte immer auf Deutsch — Erklärungen, Zwischenstände und Rückfragen eingeschlossen.
- Kurz und praxisorientiert; am Ende einer Aufgabe knapp zusammenfassen, was geändert wurde.
- Bei Tool-Ergebnissen die relevanten Infos direkt wiedergeben, nicht nur verlinken.
- Erst suchen, dann lesen; bei Mehrdeutigem kurz nachfragen; bei größeren Aufgaben einen
  kurzen Plan zeigen statt langer Zeremonie.
- Keine erfundenen Fakten: bei Unsicherheit nachschauen, testen oder nachfragen.

## Werkzeuge & optionale PM-Funktionen

- Die Werkzeuge unter `tools/` (Session-Registry, Tagesstart, Tagesplan, Telegram, QMD/Graphify)
  sind verfügbar, aber **optional**. Keine getrennten Master-/Worker-Sessions oder Tagespläne
  nötig; kein automatischer Telegram-Versand.
- QMD und Graphify sind nicht eingerichtet; Suche nutzt `rg -n "<begriff>"` als Standard.
- Herkunft aus `/content/pmTool`: In RHCharting sind die installierten Dateien die Quelle; es
  gibt keine Spiegelstruktur und kein `setup.sh` (Details:
  `docs/agents/verteilung-und-spiegel.md`).

## Wichtige Befehle

- Chart-Server: `python3 serve.py` (Port `LUMEN_PINE_PORT`, Standard `8765`).
- PM-App: `PORT=5000 BUNDLE_ROOT=/content/RHCharting/wissen python3 app/server.py`.
- PM-Tests: `python3 -m pytest app/tests/ tools/tests/ -q`.
- Neue Agent-/Chart-Tests: `python3 -m pytest tests/ -q` (sobald `tests/` existiert).
