---
type: Tagesplan
title: Tagesplan RHCharting
stand: 2026-12-27
---

# Tagesplan

Reihenfolge, Abhängigkeiten und Gates für die KI-Erweiterung von RHCharting. Die Aufgaben-Dateien
unter `wissen/aufgaben/` bleiben die fachliche Quelle. Einzelne Schritte werden erst auf
`läuft` gesetzt, wenn die Aufgabe freigegeben ist (`freigabe: true`).

## 2026-12-26

| # | Schritt | Aufgabe | Rolle/Session | Abhängig von | Parallel mit | Gate | Status | Notiz |
|---|---|---|---|---|---|---|---|---|
| 1 | Live-Chart-Bridge und chartctl | [A1](/aufgaben/a1-live-chart-bridge.md) | PM | — | — | Aufgabe-Freigabe | erledigt | Umgesetzt, 13 Tests grün, zur Abnahme |
| 2 | Plugin-Befehle (rh.*) | [A2](/aufgaben/a2-plugin-befehle.md) | PM | 1 | — | Aufgabe-Freigabe | erledigt | Umgesetzt, Dispatcher-Tests grün, zur Abnahme |
| 3 | Pine-Strategie-Loop | [A3](/aufgaben/a3-pine-strategie-loop.md) | PM | 1 | — | Aufgabe-Freigabe | erledigt | Umgesetzt, 25 Tests grün, zur Abnahme |
| 4 | Agent-Aktionslog, Undo und Bestätigungen | [A5](/aufgaben/a5-agent-aktionslog.md) | PM | 1, 2 | — | Aufgabe-Freigabe | erledigt | Umgesetzt, 25 Tests grün, zur Abnahme |
| 5 | KI-Kontext und Chart-Analyse | [A6](/aufgaben/a6-ki-kontext-analyse.md) | PM | 1, 2, 3 | — | Aufgabe-Freigabe | erledigt | Umgesetzt, `agent_context.py`/API/CLI, Tests grün, zur Abnahme |
| 6 | Strategie-Vergleich und Parameter-Sweep | [A7](/aufgaben/a7-strategie-vergleich-sweep.md) | PM | 3 | — | Aufgabe-Freigabe | erledigt | Umgesetzt, `pine_sweep.py`/API/CLI, Tests grün, zur Abnahme |
| 7 | KI-Screener und Watchlist | [A8](/aufgaben/a8-ki-screener-watchlist.md) | PM | 1 | — | Aufgabe-Freigabe | erledigt | Umgesetzt, `screener.py`/API/CLI/UI-Panel, Tests grün, zur Abnahme |
| 8 | Eingebetteter Agent-Dialog | [A4](/aufgaben/a4-eingebetteter-dialog.md) | PM | 1, 4, 5 | — | Aufgabe-Freigabe | erledigt | Umgesetzt, OpenCode-CLI-Adapter/Chat-Panel, Tests grün, zur Abnahme |
| 9 | Agent-Dialog als eigenes Chat-Fenster (Pop-out) | [A9](/aufgaben/a9-chat-popout.md) | PM | 4 | — | Aufgabe-Freigabe | erledigt | Umgesetzt (Pop-out), Tests grün, zur Abnahme |
| 10 | Chart-Fokus-Markierungen (Pin & Rechteck) | [A10](/aufgaben/a10-chart-fokus-markierungen.md) | PM | 1, 4, 5 | — | Aufgabe-Freigabe | erledigt | Umgesetzt (Fokus-Markierungen), Tests grün, zur Abnahme |
| 11 | Fokus-Kontext und Ausschnitt-Screenshot | [A11](/aufgaben/a11-fokus-kontext-screenshot.md) | PM | 4, 5, 10 | — | Aufgabe-Freigabe | erledigt | Umgesetzt, Tests grün, zur Abnahme |
| 12 | Agentenmodus-Rechtegrenzen (kein Software-Code, Chart/Pine erlaubt) | [A12](/aufgaben/a12-agentenmodus-rechte.md) | coder | 4, 9 | — | Aufgabe-Freigabe | erledigt | Umgesetzt, Allowlist/Profil/Audit, Tests grün, zur Abnahme |
| 13 | Fokus-Referenzen & Kontextqualität (#N eindeutig, lesbare Zeiten, volle Fokus-Bars) | [A13](/aufgaben/a13-fokus-referenzen-kontext.md) | coder | 5, 10, 11 | — | Aufgabe-Freigabe | erledigt | Umgesetzt, Tests grün, zur Abnahme |
| 14 | Screenshot-Anhang & Live-Fokusbild im Agenten-Dialog | [A14](/aufgaben/a14-screenshot-agent-anhang.md) | coder | 1, 4, 10, 11 | — | Aufgabe-Freigabe | erledigt | Umgesetzt, Tests grün, zur Abnahme |
| 15 | Agenten-Chat leeren / alles löschen (Verlauf, Session, Artefakte) | [A15](/aufgaben/a15-chat-leeren.md) | coder | 4, 9, 14 | — | Aufgabe-Freigabe | erledigt | Vollständig löschen statt nur neue Session; Bestätigung, Artefakte weg, Chart bleibt |
| 16 | Fehlalarm „Leerer oder ungültiger Shell-Befehl“ im Agentenmodus beheben | [A16](/aufgaben/a16-shell-permission-fehlalarm.md) | coder | 4, 12 | — | Aufgabe-Freigabe | erledigt | Tool-Events aus part.state.input normalisieren; echte Sperren bleiben |
| 17 | Agenten-Chat: Timeout und Prozessabbruch sauber behandeln | [A17](/aufgaben/a17-agent-chat-timeout-prozessabbruch.md) | coder | 4, 12 | — | Aufgabe-Freigabe | erledigt | Timeout konfigurierbar, Kindprozesse beenden, Teilantwort erhalten |
| 18 | Tests von Produktions-Auditlog und Chatdaten trennen | [A18](/aufgaben/a18-test-isolation-agent-log.md) | coder | 4 | — | Aufgabe-Freigabe | erledigt | Tests loggen/chatten nur in temporäre Pfade |
| 19 | Tool-first Agentenkontext – Fokus-Metadaten statt Daten-Dumps, Daten per Tools abrufen | [A19](/aufgaben/a19-tool-first-kontext.md) | coder | 11, 12, 13 | — | Aufgabe-Freigabe | erledigt | Nur #N-Grenzen/Preis/Bars im Prompt; Details per chartctl-Tools |
| 20 | KI-Konfiguration im UI – Provider, Modell und lokale KI einstellen | [A20](/aufgaben/a20-ki-konfiguration-ui.md) | coder | 4, 12, 17 | — | Aufgabe-Freigabe | erledigt | Dialog für Modell/Provider/lokale KI, Secrets außerhalb Repo, Test |
| 21 | Weitere Coding-Agenten (pi, Claude Code, Codex) über ACP/acpx als gekapselte Adapter mit A12-Rechtegrenzen | [A21](/aufgaben/a21-weitere-agent-clis.md) | coder | 4, 12, 20 | — | Aufgabe-Freigabe | erledigt | acpx/ACP-Adapter, Tool-/Permission-Guard/Sandbox, Auswahl im KI-Dialog |
| 22 | Pine-Studio-Dialog – Skripte auswählen, bearbeiten, testen und Sweep starten | [A22](/aufgaben/a22-pine-studio-dialog.md) | coder | 3, 7, 12 | — | Aufgabe-Freigabe | offen | UI-Liste/Editor für pine/*.pine, Test/Sweep mit Fehleranzeige |
| 23 | Lokal speichern ohne Cloud – lokales Backup/Sync für State, Pine, Ergebnisse und Daten | [A23](/aufgaben/a23-lokales-backup.md) | coder | 1, 3, 17 | — | Aufgabe-Freigabe | offen | Lokales Ziel/Backup, Restore, Export/Import, Data-Sync lokal, Secrets raus |
