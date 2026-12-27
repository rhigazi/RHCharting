---
type: Task
title: "A22: Pine-Studio-Dialog – Pine-Skripte auswählen, bearbeiten, testen und Sweep starten"
description: "UI-Dialog in der Chart-Oberfläche für Pine-Skripte: Dateien unter pine/ auswählen, im Editor bearbeiten/speichern, gegen das aktive Dataset testen (run), Fehler/Ergebnisse sehen und optional einen Parameter-Sweep mit Vergleichstabelle starten und laden."
task_status: zur Abnahme
phase: Abnahme
priority: hoch
assigned_to: ai
user_story: /projekt/user-stories/us-4-ki-kontext-analyse.md
feature: /features/chart-fokus.md
freigabe: true
---

# Ziel

Der Mensch soll Pine-Skripte direkt in der Chart-Oberfläche auswählen, ansehen, bearbeiten und
testen können – nicht nur über den Agenten-Chat oder die CLI. Aktuell gibt es dafür keinen
Dialog: `pine/*.pine` wird nirgends in der UI gelistet/bearbeitet, die vorhandenen Endpunkte
(`POST /api/agent/pine`, `/api/agent/pine/sweep`, `/api/agent/pine/sweep/load` aus A3/A7)
kennen nur Quelltext/Name, aber keine Datei-API. A22 liefert ein **Pine-Studio** mit
Dateiliste, Editor, Testlauf, klarer Fehleranzeige und optionalem Parameter-Sweep.

# Akzeptanzkriterien

- **UI-Dialog „Pine“/„Pine-Studio“:** In `site/index.html` über einen klar benannten Button
  (z. B. „ƒ Pine“/„Pine-Studio“) erreichbar, unabhängig davon ob der Chat offen ist; mit
  Token/Cookie-Auth wie die übrigen UI-Aufrufe. Enthält:
  - **Dateiliste** aller Skripte unter `pine/` (Name, geändert, Typ/Strategie-Hinweis soweit
    ableitbar), „Neues Skript“; Klick lädt das Skript in den Editor.
  - **Editor:** Monospace-Textarea (ohne neue schwere Abhängigkeit), Zeilenumbrüche/UTF-8;
    Name als Slug (`^[a-z0-9][a-z0-9_-]*$`, `.pine`), Speichern nach `pine/<name>.pine`,
    „Speichern & Testen“; Warnung bei ungespeicherten Änderungen (Schließen/Wechsel) und
    Bestätigung vor dem Überschreiben bestehender Inhalte.
  - **Testen/Ausführen:** Ziel-Dataset wählbar (Default: aktiver Chart-Datensatz) und Button
    „Testen/Ausführen“ → nutzt A3 (`pine run`): Quelltext wird gespeichert, Lauf gestartet,
    Lade-/Laufstatus sichtbar (Spinner/Status, mehrere Sekunden bis Minuten möglich), danach
    Ergebnis: Kennzahlen (Summary), Trades/Plots-Hinweis und Chart-Reload über den bestehenden
    SSE-Mechanismus (Workspace-State/Zeichnungen bleiben erhalten). Kompilierungs-/Laufzeit-
    fehler von `openpinescript` erscheinen als klare Meldung im Dialog (nicht nur als Alert).
  - **Sweep (optional, nutzt A7):** Parameter-Grid (JSON, max. 30 Läufe) + „Sweep starten“ →
    Vergleichstabelle im Dialog (Kennzahlen je Variante, Fehler einzelner Varianten sichtbar),
    „Variante laden“ übernimmt sie in den Chart.
- **Server-Endpunkte (Dateien):** Neue geschützte Endpunkte (z. B. `GET /api/pine/files`,
  `GET /api/pine/file?name=…`, `PUT/POST /api/pine/file`) für Liste/Lesen/Speichern:
  - ausschließlich Dateien direkt unter `pine/` mit gültigem `.pine`-Namen; Pfad-Traversal,
    Unterordner, Symlinks und andere Endungen werden abgelehnt;
  - Größenlimit (z. B. 256 KiB), UTF-8-Validierung, klare Fehler (400/404/413);
  - Schreib-/Leseaktionen werden mit Zeit/Name/Ergebnis im Aktionslog auditiert (ohne
    Secret-Inhalte); **Software-Code außerhalb `pine/` bleibt unberührt/gesperrt**, Secrets
    und Token-Dateien sind nicht erreichbar.
  - Die bestehenden A3/A7-Laufwege (`/api/agent/pine`, `/sweep`) bleiben kompatibel; der
    Dialog nutzt sie für Test/Sweep. Der Chat-Agent darf gemäß A12 weiterhin Pine schreiben
    und ausführen (unverändert).
- **Keine Regression:** A3/A7-Verhalten (Ergebnisse namespaced unter
  `results/<name>/<datasetId>/`, State-Erhalt, Sweep-Limit, Reload) bleibt erhalten; A12-
  Rechtegrenzen und A19-Kontext bleiben unberührt.
- Tests: API (Liste/Lesen/Speichern, Auth, Namensvalidierung/Traversal, Größenlimit, Audit),
  UI-DOM-Harness (Liste, Laden, Bearbeiten/Speichern, ungespeicherte Änderungen, Teststart,
  Fehleranzeige, Sweep-Tabelle/Laden), Fake-/Fixture-Lauf für `run`/`sweep`; manueller
  Live-Check mit `pine/sma_cross.pine` (laden → testen → Plots/Trades/Reload) und einem
  absichtlich kaputten Skript (Fehler sichtbar).

# Prüfplan

- Unit/API: `GET /api/pine/files` listet `pine/*.pine`; Lesen/Speichern nur mit Slug-Name;
  `../serve.py`, `sub/dir.pine`, Symlinks, `.env` → abgelehnt; Größenlimit; Audit-Eintrag.
- Integration: „Testen“ speichert Datei und startet `pine run` gegen das gewählte Dataset;
  Ergebnisdateien/Kennzahlen kommen zurück; kaputtes Pine liefert `PINE_ERROR` mit Meldung.
- Integration Sweep: Grid erzeugt Vergleichstabelle, „Variante laden“ setzt die Variante ohne
  State-Verlust.
- UI-Harness: Dialog öffnen, Datei wählen, ändern, speichern, testen, Fehler anzeigen,
  ungespeicherte Änderungen bestätigen/abbrechen; Auth/Fehlerstatus.
- Manuell: `pine/sma_cross.pine` im Dialog laden, testen, Chart lädt neu; neues Skript
  anlegen, speichern, ausführen; kaputte Quelle → klare Fehlermeldung im Dialog.

# Kontext

- Frage der Projektleitung 2026-12-27: „Ich finde keinen Dialog, um Pine-Skripte auszuwählen
  und zu testen oder zu bearbeiten.“
- Bestand: `pine/` enthält `sma_cross.pine`, `rsi21.pine`, `long30_chain*.pine`,
  `test_sma.pine`; die UI zeigt nur Plots/Trades/Indikatoren, aber keine Skriptliste/Editor.
  A3 liefert `pine_loop.py` + `POST /api/agent/pine` (schreibt `pine/<name>.pine`, führt
  `openpinescript` aus, namespaced `results/`, SSE-Reload), A7 `pine_sweep.py` +
  `/api/agent/pine/sweep[/load]`, CLI `chartctl pine run|sweep|load`. Eine Datei-API für
  Liste/Lesen/Speichern fehlt.
- Betrifft [A3](/aufgaben/a3-pine-strategie-loop.md), [A7](/aufgaben/a7-strategie-vergleich-sweep.md),
  [A12](/aufgaben/a12-agentenmodus-rechte.md), [A19](/aufgaben/a19-tool-first-kontext.md)
  (Agent-Kontext unberührt).

# Betroffene Dateien

- `serve.py` (Datei-Endpunkte, Rechte/Audit)
- `pine_loop.py` bzw. neues `pine_files.py` (validierte Liste/Lesen/Speichern)
- `site/index.html`, `site/pine-studio.mjs` (neu), ggf. `site/agent-chat.mjs` (nur falls
  geteilte Helfer)
- `tests/test_pine_studio.py` (neu) bzw. `tests/test_pine_loop.py`/`test_pine_sweep.py`

# Ergebnisse

- **2026-12-27 umgesetzt:** Neues `pine_files.py` validiert Liste/Lesen/Speichern ausschließlich
  für reguläre `pine/<slug>.pine`-Dateien (Slug `^[a-z0-9][a-z0-9_-]*$`, max. 64 Zeichen),
  lehnt Pfad-Traversal, Unterordner, Symlinks und andere Endungen ab, prüft UTF-8 und
  256-KiB-Limit und liefert `modified`/`kind`/`title`-Hinweise.
- Geschützte Endpunkte in `serve.py`: `GET /api/pine/files`, `GET /api/pine/file?name=…`,
  `POST`/`PUT /api/pine/file` (Token/Cookie-Auth wie Agent-Bridge, Read-only blockiert
  Schreiben mit `403 READ_ONLY`); Lese-/Schreibaktionen inklusive Fehlern werden im
  Agent-Aktionslog mit Zeit/Name/Ergebnis/Werten ohne Quelltext-Inhalt auditiert.
  `agent_policy.py` führt `pine_files.py` als gesperrten Software-Code.
- Neues `site/pine-studio.mjs` + Dialog `ƒ Pine` / „Pine-Studio“ in `site/index.html`
  (unabhängig vom Chat): Dateiliste mit „Neues Skript“, Monospace-Editor, Slug-Namensfeld,
  Ziel-Dataset-Auswahl (Default aktiver Chart-Datensatz), Speichern, „Speichern & Testen“ /
  „Testen/Ausführen“, sichtbarer Laufstatus, Kennzahlen-/Plots-/Trades-Zusammenfassung,
  klare Fehlerbox (auch `PINE_ERROR`), Warnung bei ungespeicherten Änderungen (Wechsel,
  Schließen, Neues Skript) und Überschreib-Bestätigung; Test/Sweep nutzen unverändert
  `/api/agent/pine` bzw. `/api/agent/pine/sweep[/load]` samt SSE-Reload.
- Parameter-Sweep im Dialog: JSON-Grid mit Client-Prüfung auf max. 30 Läufe,
  Vergleichstabelle mit Kennzahlen je Variante, sichtbaren Fehlern einzelner Varianten und
  „Variante laden“.
- Tests: `tests/test_pine_studio.py` (API-Liste/Lesen/Speichern/Auth/Traversal/Symlink/
  Größenlimit/UTF-8/Read-only/Audit, Fake-Runner-Integration für `run`/`sweep`/`load`,
  Node-DOM-Harness für Liste/Laden/Bearbeiten/ungespeicherte Änderungen/Überschreiben/
  Teststart/Fehleranzeige/Sweep-Tabelle/Variante laden); `tests/` 121 passed; manueller
  HTTP-Live-Check mit `pine/sma_cross.pine` (Liste → Laden → echter `openpinescript`-Lauf
  mit Plots/Trades-Ergebnis) und kaputtem Skript (`PINE_ERROR` mit Meldung) erfolgreich.
