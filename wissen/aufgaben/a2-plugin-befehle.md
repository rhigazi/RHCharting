---
type: Task
title: "A2: Plugin-Befehle (rh.*)"
description: Agent-Befehle für die RHCharting-eigenen Lumen-Plugins (Volume Profile, Global Lines, RSI Lines, 50%-Level, Fib, Bar-Count).
task_status: abgeschlossen
phase: Abnahme
priority: hoch
assigned_to: ai
user_story: /projekt/user-stories/us-1-gemeinsam-am-chart.md
feature: /features/plugin-commands.md
freigabe: true
---

# Ziel

Der Agent kann auch die eigenen Plugins unter `site/*.mjs` lesen und steuern — nicht nur den
Lumen-Kern. Einheitliche `rh.*`-Befehle werden über denselben Kanal wie A1 ausgeführt.

# Akzeptanzkriterien

- Für jedes Plugin gibt es einen Lesezugriff (State/Liste) und mindestens die wesentlichen
  Schreibbefehle (z. B. Volume Profile setzen/entfernen, globale Linie setzen, RSI-Level setzen).
- Befehle sind über `chartctl` und die Agent-API erreichbar, laufen über die bestehende
  Befehlswarteschlange und werden im Aktivitätslog erfasst.
- Plugin-Logik bleibt Single Source in `site/*.mjs`; keine Duplikation der Berechnungen im Server.
- Tests decken Lesen/Schreiben je Plugin sowie ungültige Eingaben ab.

# Testfälle (TDD)

- Unit: `rh.globalLines.add`/`remove` validiert Zeit/Werte und liefert aktualisierten State.
- Unit: `rh.rsiLines.set` setzt High/Low und persistiert über `/api/rsi-lines`.
- Integration: `chartctl plugin ...` → sichtbare Änderung im Chart (Plugin-State geändert).
- Negativ: unbekanntes Plugin oder fehlende Parameter → `error.code = VALIDATION`.

# Kontext

- Voraussetzung: [A1: Live-Chart-Bridge](/aufgaben/a1-live-chart-bridge.md).
- Plugins: `site/volume-profile.mjs`, `global-lines.mjs`, `rsi-lines.mjs`,
  `fifty-percent.mjs`, `fib-enhance.mjs`, `knockout-label.mjs`, `bar-count.mjs`.
- Persistenz teils über Plugin-eigene Endpunkte (`/api/global-lines`, `/api/rsi-lines`) bzw.
  Workspace-State (`volumeProfiles`).

# Betroffene Dateien

- `site/*.mjs` (Plugin-Bridge-Schnittstellen)
- `site/index.html`
- `serve.py`
- `tools/chartctl.py`
- `tests/test_agent_plugins.py` (neu)

# Ergebnisse

- **2026-12-26 (PM):** Umgesetzt: `site/rh-commands.mjs` (validierter Dispatcher für 27 `rh.*`-Befehle, Read-only-Unterstützung, Fehlerformat), Plugin-APIs erweitert (`volume-profile.mjs` set/add/remove, `global-lines.mjs` set/add/remove/clear persistiert, `rsi-lines.mjs` set/setLevels/reset persistiert, `fib-enhance.mjs` getState/setEnabled, `fifty-percent.mjs` getRanges/addRange/materializeAt/clear, `knockout-label.mjs` getItems/resetOffsets, `bar-count.mjs` getItems/addRange/removeAt/clear), Registrierung in `site/index.html` über `window.rhPlugins`-Handles/Executor. Tests: `tests/test_agent_plugins.py` (Node-Dispatcher-Tests für Lesen/Schreiben je Plugin, Read-only, Validierung, unbekannte Befehle) → Teil der 13 passed in `python3 -m pytest tests/ -q`. CLI-Zugriff über `chartctl plugin …`; Doku in `README.md`. Status: zur Abnahme.
