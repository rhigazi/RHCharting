---
type: Concept
title: Projektkonzept
description: Ziel, Vision und Rahmenbedingungen der RHCharting-Agent-Integration.
tags: [projekt, konzept]
status: active
---

# Ziel

RHCharting soll so erweitert werden, dass Projektleitung (Mensch) und OpenCode-Agent **gemeinsam
und live** an Charts und Strategien arbeiten können:

- Der Agent sieht den aktuellen Chart-Zustand (Bars, Zeichnungen, Indikatoren, Ausschnitt) und
  kann Screenshots ansehen.
- Der Agent kann alle Zeichenwerkzeuge und Funktionen des Tools steuern, während der Mensch die
  Änderungen sofort auf dem laufenden Chart sieht.
- Strategien werden im Dialog entwickelt: Der Agent schreibt Pine-Skripte, startet Backtests für
  den aktiven Datensatz und spielt Ergebnisse wieder direkt in den Chart.
- Ein Dialog-Kanal (zunächst über OpenCode neben dem Chart, später optional eingebettet im
  Chart-Tool) verbindet beide Seiten.

# Nicht-Ziele

- Ersetzung von Lumen oder Umbau des Chart-Renderers.
- Automatisches Traden oder Orderausführung; Backtests bleiben Simulation.
- Vollständig autonome Agenten ohne Freigabe der Projektleitung.
- Umstellung der bestehenden Datenpipeline (Alpaca-Fetch, 42 Datasets) über das für den
  Strategie-Loop Nötige hinaus.

# Offene Fragen

- Transport für den Live-Kanal: SSE (empfohlen, simple) vs. WebSocket.
- Eingebetteter Chat: OpenCode-Server-SDK direkt vs. `acpx` (ACP) als Abstraktion.
- Umfang der Agent-Schreibrechte: immer nur nach Bestätigung destruktiver Aktionen?
- Soll der Strategie-Loop auch mehrere Timeframes / Symbole gleichzeitig vergleichen können?

# Rahmenbedingungen

- Projektmanager ist der Hauptagent (OpenCode): führt die Konzeption, stellt Klärungsfragen und
  steuert die Umsetzung; darf im schlanken Modus direkt umsetzen.
- Projektleitung ist der Mensch: entscheidet, erteilt Freigaben (`freigabe: true`) und nimmt ab.
- Subagenten (`planner`, `coder`, `reviewer`, `tester`, `documenter`) sind optional.
- Gesamtes Projektwissen wird im OKF-Bundle `wissen/` gepflegt.
- Vorhandene Basis: Lumen 0.10.1 mit eingebautem Agent-Bridge-Protokoll, `serve.py` als
  Python-HTTP-Server, `openpinescript` für Backtests, eigene Lumen-Plugins unter `site/*.mjs`.
