---
type: Tagesplan
title: Tagesplan RHCharting
stand: 2026-12-26
---

# Tagesplan

Reihenfolge, Abhängigkeiten und Gates für die KI-Erweiterung von RHCharting. Die Aufgaben-Dateien
unter `wissen/aufgaben/` bleiben die fachliche Quelle. Einzelne Schritte werden erst auf
`läuft` gesetzt, wenn die Aufgabe freigegeben ist (`freigabe: true`).

## 2026-12-26

| # | Schritt | Aufgabe | Rolle/Session | Abhängig von | Parallel mit | Gate | Status | Notiz |
|---|---|---|---|---|---|---|---|---|
| 1 | Live-Chart-Bridge und chartctl | [A1](/aufgaben/a1-live-chart-bridge.md) | PM | — | — | Aufgabe-Freigabe | offen | Fundament für alle Agent-Funktionen; wartet auf Freigabe |
| 2 | Plugin-Befehle (rh.*) | [A2](/aufgaben/a2-plugin-befehle.md) | PM | 1 | — | Aufgabe-Freigabe | offen | Alle Zeichen-/Plugin-Funktionen für den Agenten |
| 3 | Pine-Strategie-Loop | [A3](/aufgaben/a3-pine-strategie-loop.md) | PM | 1 | — | Aufgabe-Freigabe | offen | Strategie schreiben, backtesten, live in den Chart laden |
| 4 | Agent-Aktionslog, Undo und Bestätigungen | [A5](/aufgaben/a5-agent-aktionslog.md) | PM | 1, 2 | — | Aufgabe-Freigabe | offen | Transparenz und Sicherheit vor Dialog/Experimenten |
| 5 | KI-Kontext und Chart-Analyse | [A6](/aufgaben/a6-ki-kontext-analyse.md) | PM | 1, 2, 3 | — | Aufgabe-Freigabe | offen | Kompakter Chart-Kontext für Analyse und Dialog |
| 6 | Strategie-Vergleich und Parameter-Sweep | [A7](/aufgaben/a7-strategie-vergleich-sweep.md) | PM | 3 | — | Aufgabe-Freigabe | offen | Baut auf Pine-Loop auf; begrenzte Läufe |
| 7 | KI-Screener und Watchlist | [A8](/aufgaben/a8-ki-screener-watchlist.md) | PM | 1 | — | Aufgabe-Freigabe | offen | Datasets scannen, Watchlist mit Chart-Sprung |
| 8 | Eingebetteter Agent-Dialog | [A4](/aufgaben/a4-eingebetteter-dialog.md) | PM | 1, 4, 5 | — | Aufgabe-Freigabe | offen | OpenCode-SDK oder acpx; braucht Bridge, Sicherheit, Kontext |
