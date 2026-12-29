---
type: Task
title: "A24: Austauschbare Modell-Pakete – Registry, ZIP-Upload, Installation, Inferenz, Bewertung und erstes Turning-Point-Modell"
description: "RHCharting erhält eine generische, modellunabhängige Plattform für austauschbare Modellpakete (rhcharting.model v1): ZIP-Upload mit Prüfansicht, isolierte Installation mit Smoke-Test, Aktivieren/Entfernen, Chart-Darstellung, unabhängige Qualitätsbewertung und Vergleich. Erstes Paket ist das gelieferte Turning-Point-Modell (baseline_opt), inkl. Reproduzierbarkeit und Analyse."
task_status: in Umsetzung
phase: Umsetzung
priority: hoch
assigned_to: ai
user_story: /projekt/user-stories/us-7-austauschbare-modelle.md
feature: /features/modell-plattform.md
freigabe: true
---

# Ziel

Trainierte Modelle sollen als selbstbeschreibende **Modellpakete** nach
`docs/rhcharting-model-package-v1.md` in RHCharting geladen, getestet, im Chart genutzt,
bewertet und wieder entfernt werden können – ohne feste Integration und ohne Codeänderung
für jedes neue Modell. Der Modell-Erzeuger liefert ZIP + Definition + Adapter + Abhängigkeiten;
RHCharting installiert isoliert und prüft automatisch.

Als erstes Paket wird das gelieferte Turning-Point-Modell (`turning_point_indicator_delivery.zip`,
empfohlener Strang `baseline_opt`) konvertiert/eingebunden und unabhängig analysiert –
inklusive Prüfung der im Paket aufgefallenen Unstimmigkeiten (Run-ID `base_05` vs. `base_07`,
Architektur `hidden_dims`/Dropout in Config vs. Checkpoint, abweichende F1-/Signalwerte).

# Akzeptanzkriterien

- **Contract & Registry:**
  - `docs/rhcharting-model-package-v1.md` ist als Schema-/Validierungslogik umgesetzt
    (`schema: rhcharting.model`, Version 1): Pflichtfelder, ID/Version, Pfade innerhalb der
    Paketwurzel, Artefakt-Größen/SHA-256, Outputs, Evaluation, Verification.
  - Dynamische Registry scannt `.rhcharting/models/` (per `RHCHARTING_MODEL_DIR`
    überschreibbar); Modelle werden nur durch Ordner/ZIP hinzugefügt oder entfernt, keine
    fest verdrahtete Modell-ID im Code.
  - Status je Modell: `gestaged`/`installiert`/`bereit`/`fehler` mit Fehlergrund/Log;
    nur `bereit` ist ausführbar.
- **ZIP-Upload & Dialog „Modelle“:**
  - Header-Button **„Modelle“** öffnet einen `<dialog>` im bestehenden Stil mit
    Datei-Auswahl (`accept=".zip"`) und Drag-&-Drop.
  - Upload als **rohes ZIP** an `POST /api/models/import` (Größenlimit, Magic-Bytes,
    sicheres Entpacken ohne Pfad-Traversal/ZIP-Bomben); Antwort ist eine **Prüfansicht**
    (Metadaten, Abhängigkeiten, Systempakete, Warnungen), noch keine Installation.
  - Erst „Installieren & testen“ legt das Paket in `.rhcharting/models/<id>/` ab, erstellt
    eine isolierte `.venv`, installiert `requirements.txt` und führt den Smoke-Test
    (`smoke_request.json` vs. `smoke_expected.json` mit Toleranzen) aus; Fortschritt/Log
    asynchron abfragbar; Fehler werden klar angezeigt.
  - Installierte Modelle werden mit Version, Task, Timeframes, Status und Aktionen
    **Im Chart anwenden**, **Bewerten**, **Details**, **Entfernen** gelistet.
  - „Entfernen“ mit Bestätigung löscht Paket, `.venv` und abhängige Caches/Ergebnisse
    (optional inkl. erzeugter Datasets); kein Rest im Chart-Zustand.
  - Keine Setup-Skripte/Imports von Modellcode in den RHCharting-Prozess; Ausführung nur
    über den deklarierten Adapter-Subprozess mit Timeout; Systempakete werden nur als
    Installationshinweis gemeldet, nicht automatisch systemweit installiert.
- **CLI/API-Pendant:**
  - `tools/modelctl.py` mit `list`, `validate`, `add`, `install`, `remove`, `run`,
    `evaluate`, `compare`; nutzt dieselbe Registry/Logik wie die HTTP-Endpunkte.
  - HTTP: `GET /api/models`, `POST /api/models/import`, `POST /api/models/install/<stagedId>`,
    `GET /api/models/jobs/<jobId>`, `POST /api/models/<id>/run`,
    `POST /api/models/<id>/evaluate`, `DELETE /api/models/<id>` (mit Bestätigung).
- **Inferenz & Chart-Darstellung:**
  - `run` übergibt die Bars des aktiven Datasets (nur `t,o,h,l,c,v`, optional `vw`;
    sortiert/dedupliziert, nur abgeschlossene Bars) im `rhcharting.model-request` an den
    Adapter und validiert die `rhcharting.model-output`-Antwort (Länge, Wertebereiche,
    `null`-Regeln, Wahrscheinlichkeitssumme).
  - Ergebnisse werden im Chart sichtbar: Modell-Outputs (z. B. Wahrscheinlichkeiten als
    separates Pane, Signal/Histogramm, optional Overlay/Marker) plus Kennzahlen; vorhandene
    Zeichnungen/Workspace-State bleiben erhalten. Mehrere Modelle sind installierbar und
    auf demselben Dataset vergleichbar.
  - Modellwahl und Parameter (`threshold`, `cooldown_bars`) sind pro Lauf einstellbar und
    nicht global festgelegt.
- **Unabhängige Bewertung:**
  - Evaluator berechnet Ground Truth für `swing_high_low` selbst aus den Bars gemäß
    `evaluation.label_rule` (6/6, `min_move_atr` 1.5, ATR 14; Konfliktregel) – nicht aus
    Modell-Ausgaben.
  - Kennzahlen: Signalrate, Precision/Recall/F1 Hoch/Tief (Macro), Event-Precision/Recall/F1,
    Hit-Rate Bull/Bear, Extra-Rate, mean ATR-Abstand, ATR-Qualität, `valid_features`-Quote,
    Anzahl Signale; Threshold-/Cooldown-Sweep optional; Warnung bei Überlappung mit
    `training.splits`.
  - Reports werden als JSON + Markdown unter `results/models/<id>/<eval-id>/` gespeichert;
    `compare` stellt mehrere Modelle auf identischen Datasets/Parametern gegenüber.
- **Erstes Modell (Turning Point `baseline_opt`):**
  - Geliefertes Modell wird als gültiges Paket nach `rhcharting.model v1` bereitgestellt
    (Adapter berechnet alle Features aus OHLCV, respektiert Warmup/ungültige Bars, liefert
    `prob_*`, `signal`, `raw_signal`, `confidence`, `valid_features`), inkl. Smoke-Test und
    Referenzmetriken.
  - Analysebericht dokumentiert: reproduzierte Referenzwerte auf den gelieferten Daten,
    unabhängige Bewertung auf RHCharting-Datasets, Leistung je Timeframe/Ticker/Split und
    die oben genannten Unstimmigkeiten des Delivery-Pakets.
- **Tests & Qualität:**
  - Tests für Contract-Validator (gültig/ungültig, Pfad-Traversal, Hash-Fehler), Registry,
    ZIP-Import/Staging, Installations-Job mit Fake-Adapter (Erfolg/Fehler/Timeout),
    Smoke-Test-Toleranzen, Entfernen, Inferenz-Validierung, Evaluator-Labels/Metriken,
    Splits-Warnung, API-Endpunkte, CLI und UI-Dialog (DOM/HTTP).
  - Bestehende `app/tests/`, `tools/tests/`, `tests/` bleiben grün; keine neuen
    Pflichtabhängigkeiten für RHCharting selbst (Modell-Deps nur in Paket-`.venv`).

# Prüfplan

- Unit: Manifest-/ZIP-Validierung inkl. bösartiger Pfade und falscher Hashes.
- Unit: Registry-Scan, Statusübergänge, Entfernen räumt Paket/`.venv`/Caches auf.
- Integration: Fake-Modellpaket mit kleinem Python-Adapter → Upload, Staging, Install,
  Smoke-Test, Run auf Fixture-Dataset, Remove.
- Integration: Evaluator mit synthetischen Bars und bekannten Swing-Punkten (Labels,
  Konfliktregel, Metriken).
- Live/Smoke: Modell-Dialog öffnen, ZIP laden, Prüfansicht, Installieren, im Chart
  anwenden, Bewerten, Entfernen (HTTP/DOM/Browser).
- Fachlich: Turning-Point-Paket gegen Referenzsignale prüfen und Metriken dokumentieren.

# Kontext

- Vertrag: `docs/rhcharting-model-package-v1.md` (inkl. Abschnitt 11 Upload/Dialog/Ablauf).
- Bestehende External-Bundles v1 (`docs/rhcharting-bundle-v1.md`, `bundle_io.py`) werden für
  die Chart-Darstellung wiederverwendet; Modell-Bundles müssen keine neue Renderer-Logik
  einführen.
- Bestehende Dialog-/Job-/Auth-Muster in `site/index.html`, `serve.py` und `storage.py`
  nutzen (rohes ZIP analog Backup-Import, asynchrone Jobs/SSE wie Chat/Pine).
- Delivery-Paket: `/content/turning_point_indicator_delivery.zip` (nur als Quelle für das
  erste Modell; kein fester Pfad im Code).

# Betroffene Dateien

- `model_packages.py` (neu: Contract, Registry, Staging/Install/Remove, Adapter-Runner)
- `model_eval.py` (neu: Labels, Metriken, Report, Vergleich)
- `serve.py` (Model-Endpunkte, Jobs, Auth/Read-only)
- `tools/modelctl.py` (neu)
- `site/model-dialog.mjs` (neu), `site/index.html` (Button/Dialog/Styles, Dataset-Anbindung)
- `tests/test_model_packages.py`, `tests/test_model_eval.py`, `tests/test_model_api.py` (neu)
- `README.md`, `docs/rhcharting-model-package-v1.md` (bei Bedarf präzisieren)
- `wissen/features/modell-plattform.md`, `wissen/projekt/user-stories/us-7-austauschbare-modelle.md`

# Ergebnisse

- **2026-12-29 (PM):** Aufgabe angelegt und durch die Projektleitung im Chat zur Umsetzung
  freigegeben; Umsetzung beginnt.
