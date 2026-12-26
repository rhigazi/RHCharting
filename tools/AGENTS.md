# Werkzeug-Regeln (Scope: tools/)

Die Werkzeuge stammen aus `/content/pmTool` und sind hier die installierte Kopie (keine
Spiegelung). Sie sind **optionale PM-Werkzeuge**; Rollen, Freigabe-Gate und Projekt-Workflow
stehen in der Root-`AGENTS.md`, Abläufe in `docs/agents/`.

## Testbefehl

| Zweck | Befehl |
|---|---|
| PM-Werkzeugtests | `python3 -m pytest tools/tests/ -q` |

Fokussiert mit `-k "<muster>"`. Neue Test-Basisnamen müssen repo-weit eindeutig bleiben
(pytest importiert Testmodule über den Basisnamen).

## Werkzeuge

| Modul | Zweck |
|---|---|
| `session.py` | Session-Registry, Sperren, Postfach, Unter-Agenten, Übergabe, Arbeitsstatus (optional) |
| `session_abgleich.py` | Lebendigkeit (PID + Prozess-Startzeit + Boot-ID) und Aufräumen toter Sessions |
| `session_master_worker.py` | Master-Worker-Protokoll (nur für optionale parallele Sessions) |
| `pruefe_sperren.py` | Commit-Barriere: blockt Commits mit fremd gesperrten Dateien (Exit `4`) |
| `tagesstart.py` | Optionaler Tagesstart: Überblick, Log-Rotation, Startprompts |
| `tagesplan.py` | Optionaler Tagesplan unter `wissen/sessions/tagesplan.md` |
| `fragen.py` | Fragen-Kanal: Fragen/Antworten in Aufgaben-Dateien erkennen (reine Textfunktionen) |
| `telegram_send.py` | Optionaler Telegram-Versand (nur mit eigener Konfiguration; nicht automatisch aktiv) |
| `qmd_wissen.py` / `qmd_setup.sh` | Optionale QMD-Wissenssuche (derzeit nicht eingerichtet; `rg`-Fallback) |
| `graphify_setup.sh` | Optionaler Code-Graph (derzeit nicht eingerichtet; `rg`-Fallback) |
| `log_rotation.py` | Rotationskern der Wissens-Logs |
| `log_schema.py` | Schema-Prüfung des Entscheidungslogs |
| `neues_projekt.py` | **Nicht für RHCharting gedacht** — setzt `wissen/` auf die leere Vorlage zurück |
| `chartctl.py` | (geplant, A1) Agent-CLI für den Chart — siehe `wissen/aufgaben/a1-live-chart-bridge.md` |

## CLI-Kurzreferenz (optional)

| Aufruf | Zweck |
|---|---|
| `python3 tools/session.py claim AUFGABE` / `release AUFGABE` | Aufgabe sperren/freigeben |
| `python3 tools/session.py postfach lesen` | Postfach lesen |
| `python3 tools/pruefe_sperren.py [--force --vermerk TEXT]` | Commit-Barriere (pre-commit), Exit `4` = fremde Sperre |
| `python3 tools/tagesstart.py [--uebersicht] [--prompts]` | Startüberblick |
| `python3 tools/tagesplan.py pruefen` / `naechster` | Tagesplan prüfen / nächsten Schritt holen |
| `python3 tools/log_schema.py` (Import) | Entscheidungslog prüfen |
| `python3 tools/qmd_wissen.py {suche,frage,hole,update,info}` | Wissenssuche (falls QMD installiert) |
| `bash tools/graphify_setup.sh [PROJEKT] [--update]` | Code-Graph (falls Graphify installiert) |

Laufzeitdateien der Sessions (`wissen/sessions/*.json`, Sperren, Postfach) sind in
`.gitignore` ausgenommen. `config.json` (Telegram) liegt nicht im Projekt und ist gitignored.

Details zu Sessions: [docs/agents/tagesstart-sessions.md](../docs/agents/tagesstart-sessions.md).
