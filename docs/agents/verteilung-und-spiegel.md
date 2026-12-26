# Herkunft & Pflege der Projektregeln

Zweck: Klären, woher die Projektregeln und die PM-Werkzeuge in RHCharting stammen und wo sie
gepflegt werden.

## Herkunft

- Regeln, Subagenten, Skills, Werkzeuge und die PM-App stammen aus dem Projekt
  `/content/pmTool` (OKF Projekt-Manager) und wurden mit dessen `definitions/setup.sh` in
  RHCharting verteilt (`--wissen --no-qmd --no-graphify`).
- Im Unterschied zum pmTool-Dev-Repo gibt es in RHCharting **keine Spiegelstruktur** unter
  `definitions/` und kein `definitions/setup.sh`. `definitions/` enthält hier nur
  `verify.sh` und die Vorlage `wissen-vorlage/`.
- **Maßgeblich sind die installierten Dateien in RHCharting**:
  - Wurzel: `AGENTS.md` (schlanker Modus, an RHCharting angepasst)
  - Scopes: `app/AGENTS.md` (PM-App) und `tools/AGENTS.md` (PM-Werkzeuge)
  - Detailregeln: `docs/agents/*.md`
  - Subagenten: `.opencode/agents/*.md`
  - Konfiguration: `opencode.jsonc`

## Pflege

- RHCharting-Regeln werden direkt in RHCharting geändert; eine Rück-Spiegelung nach
  `/content/pmTool` findet nicht statt (dort ist die Quelle für neue Projekte).
- Ein erneutes Ausführen von `/content/pmTool/definitions/setup.sh /content/RHCharting` ohne
  `--force` lässt vorhandene Dateien unangetastet; `--force` würde die angepassten Regeln und
  die Wissensbasis überschreiben — nicht ohne ausdrücklichen Auftrag verwenden.
- Werkzeuge der PM-App nur ändern, wenn eine Aufgabe es vorsieht; ihre Tests laufen mit
  `python3 -m pytest app/tests/ tools/tests/ -q`.
- `bash definitions/verify.sh .` prüft das installierte Grundgerüst (Dateien, App-Tests,
  OKF-Pflichtdateien). QMD/Graphify/moli-Meldungen sind optionale Hinweise.

## Neue Regeldateien

- Neue Detailregeln unter `docs/agents/` anlegen und in der Root-`AGENTS.md` per
  `- Bei …: lies zuerst docs/agents/<datei>.md` verlinken.
- Änderungen an Regeln im Projekt-Log (und bei grundsätzlichen Weichenstellungen im
  Entscheidungslog) dokumentieren.
