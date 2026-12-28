---
type: Task
title: "A23: Lokal speichern ohne Cloud – lokales Backup/Sync für State, Pine, Ergebnisse und Daten"
description: "Im Speicher-Dialog ein lokales Ziel einrichten, das unabhängig von GitHub/Google Drive auf der lokalen Platte sichert: Workspace-State, Pine-Skripte, Ergebnisse, Datasets/Daten und Konfiguration (ohne Secrets), inkl. 'Jetzt sichern', Automatik, Status und Wiederherstellen/Export-Import."
task_status: zur Abnahme
phase: Abnahme
priority: hoch
assigned_to: ai
user_story: /projekt/user-stories/us-1-gemeinsam-am-chart.md
feature: /features/lokales-backup.md
freigabe: true
---

# Ziel

Wenn RHCharting lokal (statt in der Cloud) betrieben wird, soll alles Wichtige **lokal**
gesichert und wiederherstellbar sein – nicht nur in GitHub oder Google Drive. Heute speichert
das Backend „Lokal“ nur den Workspace-State (Zeichnungen, Fokus-Markierungen, RSI-Linien …)
unter `.rhcharting/state/`; der „Datenabruf-Ergebnisse automatisch synchronisieren“-Schalter
schiebt Daten/Ergebnisse ausschließlich ins Git-Repo (`origin/main`). Es gibt kein lokales
Backup/Ziel für `pine/`, `results/`, `site/datasets/`, `config/data.json`, `data/`, `cache/`
und keine bequeme Wiederherstellung. A23 ergänzt ein **lokales Sicherungsziel** im
Speicher-Dialog.

# Akzeptanzkriterien

- **Lokales Ziel im Speicher-Dialog:** Unter „⚙ Speicher“ gibt es verständlich getrennt:
  - **Lokal (nur dieser Rechner):** Workspace-State wie bisher (`.rhcharting/state` bzw.
    wählbarer Ordner) – als Standard, wenn keine Cloud konfiguriert ist.
  - **Lokales Backup/Ziel:** frei wählbarer Ordnerpfad auf dem Rechner (z. B.
    `~/RHCharting-Backup` oder gemountetes Laufwerk), mit Umfang-Auswahl (Checkboxen):
    Workspace-State, `pine/`, `results/`, `site/datasets/`, `config/data.json`, `data/`,
    `cache/` (optional; ggf. groß). Klarer Hinweis, dass lokal = nur dieser Rechner und ein
    gemounteter Ordner auch auf ein externes Laufwerk zeigen kann.
  - Button **„Jetzt lokal sichern“**, Status (letzte Sicherung, Anzahl/Umfang, Fehler),
    Option „automatisch nach Änderungen/Intervall sichern“ und **„Wiederherstellen“** aus
    dem lokalen Ziel (mit Bestätigungsdialog und Sicherung des aktuellen Stands vor dem
    Überschreiben).
- **Data-Sync auch lokal:** Der bestehende Data-Sync (Datenabruf/Pine-Ergebnisse:
  `cache/`, `site/datasets/`, `config/data.json`, `data/`, `results/`) kann statt „ins
  Git-Repo pushen“ auch **in das lokale Ziel spiegeln** (Modus-Auswahl „Git-Repo“ vs.
  „Lokaler Ordner“); Standard bleibt aus (Opt-in), GitHub-Verhalten bleibt unverändert.
- **Sicher & vollständig:**
  - Kopieren/Sichern atomar/inkrementell ohne Datenverlust (temp + rename), klare Fehler bei
    fehlendem Pfad/Rechten/voller Platte; Pfade außerhalb des konfigurierten Ziels werden
    nicht beschrieben;
  - **Secrets bleiben außen vor:** `.rhcharting/storage.json`, `agent_token`,
    `github_token`, Google-Service-Account-Dateien, `.env`, Chat-/KI-Konfiguration/Keys
    werden **nie** mitgesichert oder in Exporten aufgenommen;
  - Authentifizierte Endpunkte (Token/Cookie) wie `/api/storage`; Änderungen/Backup-Läufe
    werden auditiert (ohne Secrets);
  - Wiederherstellen überschreibt nur die gewählten Bereiche nach Bestätigung; aktueller
    Stand wird vorher gesichert (Rollback möglich).
- **Export/Import (portabel):** Zusätzlich „Backup exportieren“ (ZIP-Download) und „Backup
  importieren“ (ZIP-Upload, mit Validierung/Übersicht vor dem Anwenden) für Sicherungen ohne
  Cloud – ohne obige Secrets.
- **Keine Regression:** GitHub-/Google-Drive-Backends funktionieren unverändert; lokales
  State-Backend und Auto-Sync bleiben kompatibel; bestehende Storage-/State-Tests bleiben grün.
- Tests: lokaler Backup-Lauf kopiert die gewählten Dateien korrekt und lässt Secrets/Token-
  Dateien aus; Restore mit Bestätigung/Backup-vor-Restore; Data-Sync lokal spiegelt
  Ergebnisse/Datasets; Export/Import-Roundtrip; Fehlerfälle (fehlender Ordner, keine Rechte,
  ungültiges ZIP, Pfad-Traversal); Auth/Audit; UI-DOM-Harness für Dialog, Checkboxen,
  „Jetzt sichern“/„Wiederherstellen“/Status.

# Prüfplan

- Unit: lokales Backup schreibt in Zielordner (Testverzeichnis), prüft Umfang und
  Secret-Ausschluss; atomare Schreibweise; Restore/Export/Import-Roundtrip.
- Integration: Data-Sync-Modus „Lokal“ spiegelt `results/`/`site/datasets/`/`config/data.json`
  in den Zielordner, Git-Modus bleibt unverändert; Storage-API-Auth/Status/Test.
- Security: Token-/Secret-Dateien werden weder kopiert noch exportiert/verlinkt; Pfad-
  Traversal wird abgelehnt; Audit-Einträge ohne Secret-Inhalte.
- UI-Harness: Dialog zeigt lokales Ziel + Umfang + Status; sichern/wiederherstellen/exportieren
  inkl. Bestätigung; Fehleranzeige.
- Manuell: Lokal ohne GitHub/Google Drive konfigurieren, Zeichnung/Pine-Lauf erzeugen,
  „Jetzt lokal sichern“, Zielordner prüfen, Dateien an einen anderen Platz kopieren und
  „Wiederherstellen“ testen.

# Kontext

- Wunsch der Projektleitung 2026-12-27: „Wir brauchen noch die Möglichkeit lokal zu speichern,
  falls wir lokal statt in der Cloud arbeiten – nicht nur in GitHub, Google Drive.“
- Bestand: `storage.py` (`LocalBackend`/`GitHubBackend`/`GDriveBackend`, State-Dateien in
  `state/*.json`), `⚙ Speicher`-Dialog (`site/index.html`), Data-Sync in `serve.py`
  (`RHCHARTING_DATA_SYNC`/Push nach `origin/main`, nur GitHub). Kein lokales Backup für
  `pine/`, `results/`, `site/datasets/`, `config/data.json`, `data/`, `cache/`; kein
  Export/Import.
- Betrifft `storage.py`, `serve.py`, Speicher-Dialog/UI, Tests; keine Änderung an A12-Rechten
  des Chat-Agenten (Agent darf weiterhin nur `pine/`/`results/`/Chart-State schreiben).

# Betroffene Dateien

- `storage.py`
- `serve.py` (Backup-/Restore-/Export-/Import-Endpunkte, Data-Sync-Modus)
- `site/index.html` (Speicher-Dialog)
- `tests/` (`test_storage*.py` bzw. `tests/test_local_backup.py` neu)

# Ergebnisse

- Umgesetzt: `storage.py` um lokales Backup-Ziel (`localBackup.path/scopes/auto/intervalMinutes`) und
  `dataSync.mode` (`git`/`local`) erweitert; atomare, inkrementelle Kopien mit Manifest,
  Secret-Ausschluss, Rollback vor Restore/Import, ZIP-Export/Import mit Validierung gegen
  Pfad-Traversal/Symlinks/Secrets, lokalem Data-Sync-Spiegeln und Auto-Sicherung.
- Endpunkte in `serve.py`: `GET /api/storage` (um Backup-/Sync-Status erweitert),
  `POST /api/storage` (Audit), `POST /api/storage/backup`, `POST /api/storage/restore`,
  `GET /api/storage/backup/export`, `POST /api/storage/backup/import` – alle Token/Cookie-
  authentifiziert und auditiert; GitHub-/Drive-Backends unverändert.
- UI: Speicher-Dialog um Abschnitt „Lokales Backup/Ziel“ (Pfad, Umfang-Checkboxen, Auto/Intervall,
  „Jetzt lokal sichern“, „Wiederherstellen“, „Backup exportieren/importieren“, Status) und
  Data-Sync-Modus-Auswahl erweitert; Controller in `site/storage-backup.mjs`.
- Tests: `tests/test_local_backup.py` (7 Tests: Backup/Secret-Ausschluss/inkrementell,
  Restore+Rollback, Fehlerfälle, Export/Import-Roundtrip+Traversal, Data-Sync lokal vs. Git,
  HTTP-Auth/Audit, UI-DOM-Harness); `python3 -m pytest tests/ -q` → 128 passed.
