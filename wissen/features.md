---
type: Feature Overview
title: Features-Überblick
description: Zeigt für jedes Feature, ob es umgesetzt ist oder noch offen, mit Verweis auf die zugehörigen Aufgaben.
tags: [features, steuerung]
---

# Statuswerte

`offen` · `in Umsetzung` · `umgesetzt` · `pausiert`

# Regeln

* Jeder Eintrag verlinkt auf seine Feature-Datei unter `/features/` und auf die zugehörigen Aufgaben unter `/aufgaben/`.
* Jeder Feature-Eintrag trägt eine Priorität (`hoch`/`mittel`/`niedrig`); die Planung leitet daraus Reihenfolge und Meilensteine ab.
* Zu jedem offenen Punkt müssen die Aufgaben so dokumentiert sein, dass sie eigenständig abgearbeitet werden können (siehe [Phasenmodell](/projekt/phasen.md)).
* Jede Umsetzung wird hier eingetragen und ins [Projekt-Log](/log.md) protokolliert.

# Offene Features

- [Agent-Live-Bridge](/features/agent-live-bridge.md) — dauerhafter Kanal zwischen OpenCode, `serve.py` und Browser für State, Screenshots und Chart-Befehle · **in Umsetzung** · Priorität **hoch**
  - Aufgaben: [A1: Live-Chart-Bridge und chartctl](/aufgaben/a1-live-chart-bridge.md)
- [Plugin-Befehle für Agenten](/features/plugin-commands.md) — einheitliche `rh.*`-Befehle für die RHCharting-Plugins · **in Umsetzung** · Priorität **hoch**
  - Aufgaben: [A2: Plugin-Befehle (rh.*)](/aufgaben/a2-plugin-befehle.md)
- [Pine-Strategie-Loop](/features/pine-strategie-loop.md) — Pine schreiben, backtesten und Plots/Trades live in den Chart laden · **in Umsetzung** · Priorität **hoch**
  - Aufgaben: [A3: Pine-Strategie-Loop für den aktiven Datensatz](/aufgaben/a3-pine-strategie-loop.md), [A22: Pine-Studio-Dialog – Pine-Skripte auswählen, bearbeiten, testen und Sweep starten](/aufgaben/a22-pine-studio-dialog.md)
- [Eingebetteter Agent-Dialog](/features/agent-chat-dialog.md) — Chat-Panel mit persistenter Session, Kontext und Berechtigungen · **in Umsetzung** · Priorität **mittel**
  - Aufgaben: [A4: Eingebetteter Dialog (OpenCode-SDK oder acpx)](/aufgaben/a4-eingebetteter-dialog.md), [A12: Agentenmodus-Rechtegrenzen (kein Software-Code, Chart/Pine erlaubt)](/aufgaben/a12-agentenmodus-rechte.md), [A15: Agenten-Chat leeren / alles löschen (Verlauf, Session, Artefakte)](/aufgaben/a15-chat-leeren.md), [A16: Fehlalarm „Leerer oder ungültiger Shell-Befehl“ im Agentenmodus beheben](/aufgaben/a16-shell-permission-fehlalarm.md), [A17: Agenten-Chat: Timeout und Prozessabbruch sauber behandeln](/aufgaben/a17-agent-chat-timeout-prozessabbruch.md), [A18: Tests von Produktions-Auditlog und Chatdaten trennen](/aufgaben/a18-test-isolation-agent-log.md), [A20: KI-Konfiguration im UI – Provider, Modell und lokale KI einstellen](/aufgaben/a20-ki-konfiguration-ui.md), [A21: Weitere Coding-Agenten (pi, Claude Code, Codex) über ACP/acpx als gekapselte Adapter mit A12-Rechtegrenzen](/aufgaben/a21-weitere-agent-clis.md)
- [Agent-Aktionslog und Undo](/features/agent-aktionslog.md) — sichtbare Historie, Undo und Bestätigungen für Agent-Aktionen · **in Umsetzung** · Priorität **mittel**
  - Aufgaben: [A5: Agent-Aktionslog, Undo und Bestätigungen](/aufgaben/a5-agent-aktionslog.md)
- [Lokales Backup und Sync ohne Cloud](/features/lokales-backup.md) — lokales Sicherungsziel inkl. Restore, Export/Import und lokalem Data-Sync · **in Umsetzung** · Priorität **hoch**
  - Aufgaben: [A23: Lokal speichern ohne Cloud – lokales Backup/Sync für State, Pine, Ergebnisse und Daten](/aufgaben/a23-lokales-backup.md)
- [KI-Kontext & Chart-Analyse](/features/ki-kontext-analyse.md) — kompakter Chart-Kontext als Grundlage für Analyse und Dialog · **in Umsetzung** · Priorität **hoch**
  - Aufgaben: [A6: KI-Kontext und Chart-Analyse](/aufgaben/a6-ki-kontext-analyse.md)
- [Strategie-Vergleich & Parameter-Sweep](/features/strategie-vergleich-sweep.md) — mehrere Strategie-Varianten testen, vergleichen und die beste in den Chart laden · **in Umsetzung** · Priorität **mittel**
  - Aufgaben: [A7: Strategie-Vergleich und Parameter-Sweep](/aufgaben/a7-strategie-vergleich-sweep.md)
- [KI-Screener & Watchlist](/features/ki-screener-watchlist.md) — Datasets nach Kriterien scannen und Treffer als Watchlist mit Chart-Link anzeigen · **in Umsetzung** · Priorität **mittel**
  - Aufgaben: [A8: KI-Screener und Watchlist](/aufgaben/a8-ki-screener-watchlist.md)
- [Chart-Fokus & Markierungen](/features/chart-fokus.md) — gemeinsame nummerierte Pins/Rechtecke im Chart und fokussierter Analyse-Kontext mit Ausschnitt-Screenshot · **in Umsetzung** · Priorität **hoch**
  - Aufgaben: [A10: Chart-Fokus-Markierungen (Pin & Rechteck)](/aufgaben/a10-chart-fokus-markierungen.md), [A11: Fokus-Kontext und Ausschnitt-Screenshot](/aufgaben/a11-fokus-kontext-screenshot.md), [A13: Fokus-Referenzen & Kontextqualität](/aufgaben/a13-fokus-referenzen-kontext.md), [A14: Screenshot-Anhang & Live-Fokusbild im Agenten-Dialog](/aufgaben/a14-screenshot-agent-anhang.md), [A19: Tool-first Agentenkontext – Fokus-Metadaten statt Daten-Dumps, Daten per Tools abrufen](/aufgaben/a19-tool-first-kontext.md)
- [Austauschbare Modell-Plattform](/features/modell-plattform.md) — Modellpakete per ZIP laden, isoliert installieren, im Chart anwenden, unabhängig bewerten, vergleichen und entfernen · **in Umsetzung** · Priorität **hoch**
  - Aufgaben: [A24: Austauschbare Modell-Pakete – Registry, ZIP-Upload, Installation, Inferenz, Bewertung und erstes Turning-Point-Modell](/aufgaben/a24-modellplattform.md)
- [Kursalarme & Regelwerk](/features/kursalarme.md) — Regeln für Preis- und Indikatorgrenzen festlegen; bei Grenzdurchbruch Signale in App, Chart, Ereignislog und optional Telegram · **in Umsetzung** · Priorität **hoch**
  - Aufgaben: [A25: Alarm-Regelwerk und Polling-Engine (Alpaca v2/IEX)](/aufgaben/a25-alarm-regelwerk-engine.md), [A26: Alarm-Dialog, Live-Signale und Chart-Marker](/aufgaben/a26-alarm-dialog-chart-signale.md)

# Umgesetzte Features

- [PM-Wissensbasis](/features/pm-wissensbasis.md) — OKF-Bundle, PM-App und Projektregeln als zentrale Wissensbasis · **umgesetzt** · Priorität **hoch**
