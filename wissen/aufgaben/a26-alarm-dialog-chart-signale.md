---
type: Task
title: "A26: Alarm-Dialog, Live-Signale und Chart-Marker"
description: UI-Dialog zum Definieren und Verwalten des Alarm-Regelwerks, Live-Signale per Toast/Ton/Historie sowie Schwellenlinien und Signal-Marker im bestehenden Chart.
task_status: zur Abnahme
phase: Abnahme
priority: hoch
assigned_to: ai
user_story: /projekt/user-stories/us-8-kursalarme-regelwerk.md
feature: /features/kursalarme.md
freigabe: true
---

# Ziel

Das aus A25 stammende Regelwerk wird in der Chart-Oberfläche bedienbar: Ein Dialog „Alarme“
ermöglicht das Anlegen, Bearbeiten, Pausieren, Re-Armen und Löschen von Regeln; ausgelöste
Signale erscheinen live als Toast mit Ton und in einer Historie; relevante Schwellen und
Auslösungen werden im bestehenden Chart als Linie bzw. Marker dargestellt, ohne das Dataset
oder vorhandene Zeichnungen zu verändern.

# Akzeptanzkriterien

- **Dialog „🔔 Alarme“:**
  - Header-Button öffnet einen `<dialog>` im bestehenden Stil (Vanilla JS, ohne neue
    Abhängigkeiten); schließt per Schließen-Button/Escape.
  - Regel-Liste zeigt Name, Symbol, Timeframe, Bedingungs-Kurzfassung, Status
    (aktiv/pausiert/ausgelöst/Fehler), letzte Prüfung und letzten Fehlergrund; Aktionen:
    Bearbeiten, Aktivieren/Deaktivieren, Re-Armen, Löschen (mit Bestätigung).
  - Regel-Editor („Regelwerk festlegen“): Symbol (aus `config/data.json` oder gültiges eigenes
    Symbol), Timeframe (`5m`, `15m`, `1h`, `4h`, `1d`, `1w`), Prüfintervall, UND/ODER-Auswahl,
    beliebig viele Bedingungszeilen (Kursgrenze über/unter, Prozentänderung, RSI,
    SMA-Crossover, Volumen-Ausbruch) mit typspezifischen Feldern, Cooldown, Re-Arm
    (`auto`/`manual`), Kanäle (`ui`, `chart`, `log`, `telegram`) und Aktiv-Schalter.
  - Validierungsfehler der API werden feldbezogen und auf Deutsch angezeigt; erfolgreiches
    Speichern aktualisiert die Liste ohne Seitenwechsel. Im Read-only-Modus sind
    Schreibaktionen deaktiviert bzw. werden mit Hinweis abgelehnt.
  - Ein „Regel prüfen“-Button sendet die Regel an die Validierung/Testauswertung der API und
    zeigt Bedingungen, aktuellen Wert und ob die Regel aktuell (nicht) ausgelöst würde;
    Fehler (z. B. fehlende Alpaca-Keys) werden verständlich dargestellt.
  - Engine-/Statusanzeige im Dialog: läuft/läuft nicht, letzte/nächste Prüfung, Fehler; ohne
    Alpaca-Keys klarer Hinweis statt Endlos-Spinner.
- **Live-Signale & Historie:**
  - Die UI pollt die Ereignis-API (`GET /api/alerts/events?after=<letzteId>`) in kurzem
    Intervall (ca. 2–5 s) oder per Server-Sent-Event; jedes Ereignis wird genau einmal
    verarbeitet (Cursor/IDs, keine Doppel-Toasts nach Reload).
  - Bei neuem Ereignis: Toast mit Symbol, Regelname, Preis, Uhrzeit und Richtung; kurzer Ton
    über WebAudio mit Stummschalt-Schalter (Autoplay-Blockade des Browsers wird sauber
    behandelt, kein Fehler in der Konsole). Toast verschwindet automatisch oder per Klick;
    Signal bleibt in der Historie/Liste sichtbar.
  - Historie im Dialog mit Datum/Zeit, Regel, Symbol, Preis und Kanalstatus; Einträge können
    quittiert und Regeln von dort neu geschärft werden.
- **Chart-Darstellung:**
  - Für Regeln mit Kursgrenze (`price`) des aktiven Symbols erscheinen horizontale
    Schwellenlinien im Preis-Chart, beschriftet mit Regelname/Schwelle; mehrere Linien sind
    unterscheidbar. Regeln anderer Symbole werden nicht eingeblendet.
  - Ausgelöste Signale erscheinen als Marker (Zeit, Preis, Regelname, Richtung) im Chart,
    auch wenn der auslösende Zeitpunkt außerhalb der geladenen Bars liegt (sichtbarer Hinweis
    am Rand bzw. in der Historie); vorhandene Zeichnungen, Indikatoren, Modell-Overlays und
    Datasets bleiben unverändert.
  - Die Anzeige wird im Workspace-State oder über die Alarm-API wiederhergestellt
    (Reload, Dataset-Wechsel, mehrere Regeln) und beim Löschen/Deaktivieren einer Regel
    sauber entfernt.
- **Tests & Qualität:**
  - DOM-/HTTP-Tests (bestehendes Muster, z. B. `tests/dom_helfer.py`): Dialog öffnen,
    Regel anlegen/bearbeiten/löschen, Validierungsfehler, Deaktivieren, Re-Arm, Read-only,
    Ereignis-Polling ohne Doppelverarbeitung, Toast/Ton mit gemocktem Audio, Historie.
  - Overlay-Tests (Node-Harness): Schwellenlinien nur für passendes Symbol, Marker für
    Ereignisse, Entfernen/Deaktivieren räumt Overlay auf, bestehende Zeichnungen bleiben
    erhalten.
  - Browser-Smoke (z. B. `moli`/Headless): Dialog öffnen, Regel anlegen, simuliertes Ereignis
    per Test-Endpunkt/Fixture auslösen, Toast + Chart-Marker sichtbar.
  - Bestehende `tests/`, `app/tests/`, `tools/tests/` bleiben grün.

# Prüfplan

- DOM-/HTTP-Tests gegen die bestehende Test-Harness mit gefälschter Alarm-API (Regeln,
  Events, Status, Fehler-/Read-only-Fälle).
- Overlay-Test mit Beispiel-Bars und Ereignis-Fixtures (Linie, Marker, Symbolfilter, Cleanup).
- Browser-Smoke mit laufendem Server: Regel über den Dialog anlegen, Testauswertung, Ereignis
  einspielen, Toast/Ton/Marker prüfen.
- Sichtprüfung: Layout des Dialogs in normaler Breite und Pop-out/kleiner Breite.

# Kontext

- Setzt [A25: Alarm-Regelwerk und Polling-Engine (Alpaca v2/IEX)](/aufgaben/a25-alarm-regelwerk-engine.md)
  voraus (API, Events, Status); UI kann gegen den in `docs/rhcharting-alerts-v1.md`
  dokumentierten Vertrag und Fixtures entwickelt werden, Live-Test erst mit A25.
- Bestehende Dialog-/Overlay-Muster: `site/model-dialog.mjs`, `site/model-overlay.mjs`,
  `site/pine-studio.mjs`, `site/index.html` (Header-Buttons, Panels, Workspace-State);
  bestehende Linien-/Zeichnungs-APIs (z. B. `/api/global-lines`) können geprüft und
  wiederverwendet werden, dürfen aber die Workspace-Zeichnungen nicht überschreiben.
- Signalempfang laut Festlegung der Projektleitung (2026-12-29): In-App (Dialog, Toast, Ton),
  Chart-Marker/Linie, Ereignislog/Agent-Chat (Backend aus A25), Telegram optional (Backend aus
  A25).

# Betroffene Dateien

- `site/alert-dialog.mjs` (neu: Dialog, Regel-Editor, Liste, Historie, Ereignis-Polling)
- `site/alert-overlay.mjs` (neu: Schwellenlinien und Signal-Marker im Chart)
- `site/index.html` (Header-Button „🔔 Alarme“, Dialog-Markup/Styles, Modul-Einbindung)
- `tests/test_alert_ui.py`, `tests/test_alert_overlay.py` (neu)
- `README.md` (Bedienung Regelwerk/Alarme)
- `wissen/features/kursalarme.md`, `wissen/projekt/user-stories/us-8-kursalarme-regelwerk.md`

# Ergebnisse

- **2026-12-29 (PM):** Aufgabe angelegt; noch nicht freigegeben (`freigabe: false`), keine Umsetzung.
- **2026-12-29 (Umsetzung):** Alarm-UI umgesetzt: `site/alert-dialog.mjs` (Regel-Liste mit Status/
  letzter Prüfung/Fehler, Editor für alle fünf Bedingungstypen inkl. UND/ODER, Symbol-Datalist
  aus `/api/data/config` mit freier Eingabe, Timeframe, Intervall, Cooldown, Re-Arm, Kanäle,
  Aktiv-Schalter, feldbezogene deutsche Validierungsfehler, Read-only-Schutz, „Regel prüfen“
  gegen `POST /api/alerts/check` mit `{rule}` inkl. Details/aktuellem Wert/`wouldTrigger` und
  verständlichem `missing_keys`-Hinweis, Engine-Status aus Worker-/Regelstatus samt
  Alpaca-Key-Hinweis, Event-Polling mit ID-Cursor/Dedupe (auch über Reload) und `after`-Abfrage,
  Toast mit Symbol/Regel/Preis/Zeit/Richtung, WebAudio-Ton mit Stummschalter und sauberer
  Autoplay-Blockade-Behandlung, Historie mit Quittieren/Neu-Schärfen). `site/alert-overlay.mjs`
  zeichnet horizontale Preis-Schwellenlinien nur für aktive Regeln des aktiven Symbols,
  Signal-Marker inkl. Randhinweis bei Zeitpunkten außerhalb der geladenen Bars und räumt
  deaktivierte/gelöschte Regeln sauber auf, ohne Dataset/Zeichnungen/Indikatoren zu ändern.
  `site/index.html` ergänzt Header-Button „🔔 Alarme“, Dialog, Toast-Container, Styles und
  Modul-/Overlay-/Controller-Einbindung. Tests: `tests/test_alert_ui.py` (10 Node-DOM-Tests für
  Dialog, CRUD, Validierung, Read-only, Prüfung, Polling/Dedupe, Toast/Ton/Stummschaltung,
  Historie, Editorfelder, statische Einbindung) und `tests/test_alert_overlay.py` (4 Tests für
  Symbolfilter, Linien/Marker, Randhinweis, Deaktivieren/Löschen/Dispose, unveränderte
  Zeichnungen) — 14 passed. Live-HTTP-Smoke gegen `serve.py` mit A25-Endpunkten (Cookie-Auth,
  Regel anlegen/status/check/events/deaktivieren/arm/löschen, statische Module) erfolgreich;
  Headless-Browser ist in der Umgebung nicht installiert, der Toast-/Marker-Smoke wurde über die
  Node-DOM-Harness mit Ereignis-Fixture gefahren. README, Feature, User Story und Log gepflegt;
  A26 `zur Abnahme`.
