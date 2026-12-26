# App-Regeln (Scope: app/)

Die PM-App (OKF Projekt-Manager) stammt aus `/content/pmTool` und ist in RHCharting die
installierte Kopie; Änderungen erfolgen direkt hier (keine Spiegelung, kein Dev-Repo-Overlay).

## Aufbau

Flask-App ohne Build-Schritt: `server.py` liefert die SPA und die JSON-API, `static/` enthält
`index.html`, `style.css` und die Vanilla-JS-Module unter `static/js/`. Die Python-Module
liegen flach im App-Verzeichnis und importieren sich per Modulnamen (kein Package).

| Modul | Zweck |
|---|---|
| `server.py` | App-Factory `create_app(bundle_root)`, Routen, statische Auslieferung, einheitlicher JSON-Fehlerhandler |
| `okf_bundle.py` | Pfadschutz, Frontmatter-I/O (atomar), Bundle-Scan |
| `status.py` | `task_status`/`status` → UI-Status und owner-Default (reine Logik) |
| `overview.py` | Übersicht, Dateidetail und Nachträge (Lese-API) |
| `meta.py` | `owner`, erlaubte UI-Status und Wellen-Zuordnung setzen |
| `freigabe.py` | Menschen-Recht `freigabe` lesen und setzen (fail-closed) |
| `kennung.py` | Kennungsgrammatik `A12`/`A34.001` (einzige Quelle) |
| `slug.py` | Slug-Regel für Aufgaben- und Wellen-Dateinamen |
| `sessions_api.py` | Sessions-Lese-API, Lösch-Markierung, Sperr-Prüfung (nur lesend) |
| `tests/` | pytest-Suite mit `dom_helfer.py` (Node-Mini-DOM) und `fixtures/` |

Ergänzende Fachmodule: `arbeitsstand.py` (Feld `aktuell`), `nachtrag.py` (Blockquote anhängen),
`neu_aufgabe.py`/`neu_welle.py` (Anlegen), `desktop.py`/`start_colab.py` (Startwege).

## Start & Test

| Zweck | Befehl |
|---|---|
| Start gegen RHCharting-Wissensbasis | `PORT=5000 BUNDLE_ROOT=/content/RHCharting/wissen python3 app/server.py` |
| Tests | `python3 -m pytest app/tests/ -q` |

`BUNDLE_ROOT` ist Pflicht (sonst Exit mit Startfehler), `PORT` überschreibt den Standard 5000.
In Colab öffnet `%run /content/RHCharting/app/start_colab.py` die App im Browser-Tab.

## UI-Tests

- Regelfall sind DOM-Helfer (`tests/dom_helfer.py`, Mini-DOM über Node) und direkte
  HTTP-Aufrufe gegen `create_app`.
- `moli` (Browser) nur für Szenario- und Abnahmetests, wenn installiert; sonst HTTP-Checks oder
  ein verfügbarer Headless-Browser.
- Kein npm, kein Bundler: Die JS-Module werden unverändert aus `static/js/` geladen.

## Schreibschutz

- `403` für das Menschen-Recht `freigabe` (Aufgabe und Welle) und für jede Anfrage, die es
  mitgibt.
- `403` für reservierte Dateien (`index.md`, `log.md`, `features.md`) — auch als Ziel eines
  Nachtrags.
- Status setzt die App nur auf `Klarung`, `Geschlossen` oder `Offen`; Pipeline-Status bleibt
  der KI über die Datei vorbehalten.
- `owner` schaltet der Mensch um, die KI setzt es gemäß Pipeline; andere Werte als
  `mensch`/`ai` liefern `403`.
- Alle Prüfungen laufen fail-closed und vollständig vor dem ersten Schreibzugriff; geschrieben
  wird atomar.

## Konventionen

- UI-Texte und Fehlermeldungen auf Deutsch; Fehlerantworten nennen nie Dateipfade oder
  OS-Details.
- Status-Mapping ausschließlich in `status.py` (kein JS-Spiegel); das Frontmatter ist der
  API-Vertrag.
- Frontend ist Vanilla JS ohne Framework und ohne zusätzliche Abhängigkeiten.
- Tests isolieren sich: nie in `wissen/` schreiben, immer mit tmp-Bundles und eigener
  Bundle-Wurzel arbeiten.
