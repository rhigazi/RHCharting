# Entscheidungslog

Alle Projektentscheidungen, neueste zuerst. `tools/log_schema.py` prüft dieses Schema maschinell (`pruefe_eintrag`, `pruefe_revision`); der Tagesstart ruft die Prüfung nicht auf.

**Überschrift:** exakt `## YYYY-MM-DD: <Kernsatz>` — ISO-Datum und ein nicht leerer Kernsatz, der die Entscheidung in einer Zeile benennt.

**Pflichtfelder** (in beliebiger Reihenfolge, je Zeile mit `- **Feld:** Wert`):

- **Aufgabe:** Link auf die Aufgabe, z. B. `[A58: Log-Archivierung](/aufgaben/a58-log-archivierung.md)` — oder exakt `keine Aufgabe (Projektleitung)`, wenn die Entscheidung keine Aufgabe betrifft.
- **Kontext:** Ausgangslage und Anlass der Entscheidung.
- **Entscheidung:** Was gilt.
- **Begründung:** Warum es so entschieden wurde (`Begruendung` wird ebenfalls akzeptiert).
- **Auswirkung:** Was sich ändert, welche Dateien und Aufgaben betroffen sind.

## 2026-12-26: Architektur der Agent-Integration festgelegt

- **Aufgabe:** [A1: Live-Chart-Bridge und chartctl](/aufgaben/a1-live-chart-bridge.md)
- **Kontext:** RHCharting soll gemeinsam mit OpenCode live steuerbar werden; Lumen 0.10.1 bringt eine Agent-Bridge mit, `serve.py` ist reiner HTTP-Server, `openpinescript` läuft in Python.
- **Entscheidung:** Der Browser ist die ausführende Seite (Canvas, Chart-API, Plugins), `serve.py` vermittelt Befehle und Screenshots, OpenCode ist der Agent. Phase 1 nutzt SSE plus die Lumen-Agent-Bridge und ein `chartctl`-CLI. Eigene Plugins werden über `rh.*`-Befehle angebunden; Strategien laufen über einen Python-Pine-Loop. `acpx`/eingebetteter Chat kommt erst in Phase 3.
- **Begründung:** Der Großteil der Chart-Kommandos existiert bereits in Lumen; der eigentliche Bauaufwand liegt im Live-Kanal und der Pine-Pipeline. SSE ist mit Python-Stdlib einfach umzusetzen; acpx löst nur den Dialog-Layer und ist Pre-1.0.
- **Auswirkung:** Aufgaben A1–A5 strukturieren die Umsetzung; Sicherheitsvorgaben: exakte Origin, Token-Schutz, Read-only-Schalter, Bestätigung destruktiver Aktionen.

## 2026-12-26: PM-Wissensbasis im schlanken Modus integriert

- **Aufgabe:** keine Aufgabe (Projektleitung)
- **Kontext:** Die Projektleitung möchte die geplanten Erweiterungen strukturiert und gemeinsam mit dem Agenten bearbeiten.
- **Entscheidung:** Das OKF-Bundle `wissen/`, die PM-App unter `app/`, Werkzeuge unter `tools/` und die Projektregeln aus `/content/pmTool` werden in RHCharting installiert. Es gilt ein schlanker Workflow: OKF-Pflege, Aufgaben mit Freigabe-Gate und TDD bleiben verbindlich; Subagenten, Session-Registry, Tagesplan und Telegram sind optional.
- **Begründung:** Die Standardregeln des PM-Tools sind für parallele Master-/Worker-Sessions ausgelegt; für die direkte Zusammenarbeit mit der Projektleitung reicht die schlanke Variante, ohne auf Nachvollziehbarkeit zu verzichten.
- **Auswirkung:** `AGENTS.md` ist an RHCharting angepasst; `wissen/` enthält Konzept, Technische Spec, User Stories, Features und Aufgaben A1–A5. QMD/Graphify sind zunächst nicht eingerichtet, `rg` dient als Fallback.
