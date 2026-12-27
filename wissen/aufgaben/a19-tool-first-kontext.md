---
type: Task
title: "A19: Tool-first Agentenkontext – Fokus-Metadaten statt Daten-Dumps, Daten per Tools abrufen"
description: "Der Agent bekommt im Chat nur kompakte Metadaten (Dataset, Fokus-Bereich #N mit Anfang/Ende, Preisbereich, Bar-Anzahl) statt kompletter OHLCV-/Indikator-/Trade-/Zeichnungs-Tabellen. Benötigte Details holt er sich selbst per erlaubter Tools aus dem System (Bars, Indikatoren, Trades, Zeichnungen, Pine-Ergebnisse, Screener, Chart-State)."
task_status: zur Abnahme
phase: Abnahme
priority: hoch
assigned_to: ai
user_story: /projekt/user-stories/us-4-ki-kontext-analyse.md
feature: /features/chart-fokus.md
freigabe: true
---

# Ziel

Die Praxis hat gezeigt, dass der Fokus-Kontext den Chat mit großen Tabellen flutet (bis zu 500
OHLCV-Bars, Indikatorreihen, Trade-Listen, Zeichnungen), obwohl der Agent für die eigentliche
Frage meist nur den Bereich kennt und sich Details gezielt selbst holen kann. Künftig gilt
**tool-first**: Der Prompt enthält nur kompakte Metadaten (Dataset, Überblick, Fokus-Markierung
`#N` mit Anfang/Ende, Preisbereich, Bar-Anzahl, ggf. kompakte Summary). Alles Weitere – Bars,
Indikatoren, Trades, Zeichnungen, Pine-Ergebnisse, Screener-Treffer, Chart-State – ruft der
Agent bei Bedarf über erlaubte Tools/APIs ab. „Zugriff auf das gesamte System“ heißt dabei:
lesender Zugriff auf alle Chart- und Analyse-Daten/Ergebnisse, **nicht** auf Software-Code
(A12 bleibt unverändert).

# Akzeptanzkriterien

- **Schlanker Standard-Prompt:** Im Fokus- und Vollmodus werden keine großen Tabellen mehr
  automatisch mitgegeben:
  - keine OHLCV-/Bar-Tabellen, keine Indikator-Tabellen/-Reihen, keine Trade-Listen,
    keine vollständigen Zeichnungslisten, keine Backtest-Detailtabellen;
  - stattdessen kompakte Metadaten: Dataset (Symbol, Timeframe, Provider, Bar-Anzahl, letzter
    Stand), aktive Fokus-Markierungen `#N` mit Typ, Zeit von/bis (ISO UTC), Preisbereich,
    Bar-Anzahl und optional einer kompakten Zeile Summary (Open/Close/High/Low/Δ) sowie
    Hinweis auf verfügbare Tools. Richtwert: Fokus-Kontext-Markdown < ~2.000 Zeichen statt
    bisher vieler Tausend Zeilen; Tests prüfen, dass keine Tabellenzeilen enthalten sind.
- **Daten auf Abruf (Tool-first):** Der Agent kann sich gezielt Informationen holen, ohne den
  Prompt zu sprengen:
  - Bars/OHLCV eines Zeitraums (`from`/`to` bzw. Markierungsbereich, `limit`),
  - Indikatoren im Zeitraum,
  - Zeichnungen (Liste mit ID/Typ/Koordinaten, optional einzeln),
  - Trades und Backtest/Performance (Summary + Liste),
  - Pine-Ergebnisse und Sweep-Vergleiche, Screener/Watchlist, Dataset-Liste/Manifest,
  - Chart-State/sichtbarer Bereich und Screenshot.
  Dafür werden die bestehenden `chartctl context`/`focus`/`state`/`screenshot`/`pine`/`screen`/
  `log`/`command`-Wege genutzt und bei Bedarf um gezielte Zeitraum-/Selektor-Parameter bzw.
  ein `chartctl data`-Abrufkommando erweitert (JSON + optional Markdown, Limit/Paginierung,
  klare Fehler). Der Agent entscheidet selbst, was er abruft; jeder Abruf wird auditiert.
- **Agentenprofil/System-Prompt:** `.opencode/agents/chart-analyst.md` und der Chat-Prompt
  nennen die verfügbaren Daten-Tools mit kurzen Beispielen („Was du brauchst, holst du dir
  mit …“), damit der Agent nicht rät oder Daten erfindet. Das Profil beschreibt die
  Bereichsgrenzen `#N` als Einstiegspunkt für gezielte Abfragen.
- **Rechtegrenzen bleiben (A12):** Datenzugriff ist lesend auf alle Chart-/Analyse-Daten und
  -Ergebnisse erlaubt (via `chartctl`/API-Tools); Software-Code (`serve.py`, `site/*`,
  `tools/*`, Tests, Doku, `wissen/`), Secrets/Token-Dateien und generische Shell-Aufrufe
  bleiben gesperrt; Schreibpfade bleiben auf `pine/`, `results/`, Chart-State beschränkt.
- **Screenshot/Fokus-Schalter:** „nur Fokus“ bedeutet künftig „nur Fokus-Metadaten“ (kein
  Vollchart-Daten-Dump); der Screenshot-Anhang aus A14 bleibt erhalten bzw. nur für den
  Fokusbereich; Vollbild/Details nur on demand. UI-Hinweistexte werden entsprechend angepasst.
- **Rückwärtskompatibilität:** Bestehende Kontext-Endpunkte/CLI-Aufrufe liefern weiter
  gültiges JSON; Detail-Daten sind explizit anforderbar (z. B. `--include`/`--bars`/
  `--from`/`--to`), Standard bleibt schlank.
- Tests: Prompt ohne Tabellen/Bulk-Daten aber mit `#N`-Metadaten (Fokus/Voll/keine
  Markierung); Tool-Abruf für Bars/Indikatoren/Trades/Zeichnungen im Zeitraum liefert
  korrekte Werte; Limit/Fehlerfälle; A12-Rechte (Code/Secrets weiter gesperrt, Datenabruf
  erlaubt); Audit-Eintrag für Abrufe; UI-Hinweis.

# Prüfplan

- Unit: `build_context`/`render_markdown` mit Fokus-Rechteck (208 Bars) liefert nur
  Metadaten/Summary, keine OHLCV-Zeilen/Indikator-/Trade-Tabellen; `#1`-Grenzen und ISO-Zeiten
  vorhanden.
- Integration: Chat-Prompt (Mock-Adapter) enthält kompakten Kontext und Tool-Hinweise;
  `chartctl context`/`data` liefert Bars für `from/to`, Indikatoren, Trades, Zeichnungen auf
  Anforderung; Agent-Aufruf mit Zeitraum funktioniert.
- Security: Datenabruf über Tools erlaubt; Code-/Secret-Pfade und Nicht-chartctl-Shell weiter
  `SHELL_BLOCKED`/`CODE_PATH_BLOCKED`; Audit enthält Abruf.
- Manuell: Markierung #1 setzen, „was siehst du in #1“ fragen → Agent kennt nur Bereichs-
  Metadaten, holt sich bei Bedarf Bars/Indikatoren selbst und beschreibt den Wendepunkt ohne
  Tabellen im Prompt.

# Kontext

- Praxis-Feedback der Projektleitung 2026-12-27: „Wenn ein Bereich markiert ist … werden die
  Daten aus dem Bereich komplett in den Chat übergeben … der Agent sollte viel mehr einfach
  nur Anfang und Ende kennen und kann dann mit entsprechenden Tools Analysen durchführen …
  er sollte Zugriff haben auf das gesamte System … ganze Tabellen mit Nummern [machen] keinen
  Sinn.“
- Bestand: `agent_context.build_context(focus=True)` liefert bis zu 500 Fokus-Bars als OHLCV-
  Tabelle, Fokus-Indikatoren, Markierungs-Summary, Zeichnungen/Trades; `agent_chat.py` bettet
  das Markdown vollständig in den Prompt ein. `chartctl` kann bereits `context --focus`,
  `focus list`, `state`, `screenshot`, `pine`, `screen`, `log`, `command`; Zeitraum-Selektoren
  fehlen teilweise.
- Überlagert/ersetzt die Daten-Dump-Anteile aus [A11](/aufgaben/a11-fokus-kontext-screenshot.md)
  und [A13](/aufgaben/a13-fokus-referenzen-kontext.md); Rechtegrenzen aus
  [A12](/aufgaben/a12-agentenmodus-rechte.md) bleiben bestehen.

# Betroffene Dateien

- `agent_context.py`
- `agent_chat.py`
- `serve.py`
- `tools/chartctl.py`
- `.opencode/agents/chart-analyst.md`
- `site/index.html`, `site/chat.html`, `site/agent-chat.mjs`
- `tests/test_focus_context.py`, `tests/test_agent_context.py`, `tests/test_agent_permissions.py`

# Ergebnisse

- `agent_context.build_context`/`render_markdown`: Standard jetzt lean (Dataset-/Fokus-Metadaten `#N` mit ISO-Grenzen, Preisbereich, Bar-Anzahl, Summary, Tool-Hinweise; keine OHLCV-/Indikator-/Trade-/Zeichnungs-Tabellen). Details nur explizit per `include` (`bars`, `indicators`, `focusIndicators`, `drawings`, `trades`, `plugins`, `all`) bzw. `from`/`to`.
- Tool-first-Datenabruf: neuer Endpoint `GET /api/agent/data` und `chartctl data <resource>` für `bars`, `indicators`, `drawings`, `trades`, `results`/`pine`, `sweeps`, `datasets`, `watchlist` (JSON + optional Markdown, Limit/Offset, klare Fehler); Markierungsselektor `--mark #N`; jeder Abruf wird im Agent-Log auditiert.
- Chat-Prompt und `.opencode/agents/chart-analyst.md`: Daten-Tools mit Beispielen, `#N`-Grenzen als Einstiegspunkt; A12-Grenzen bleiben (Code/Secrets/generischer Shell gesperrt, Datenzugriff lesend über chartctl erlaubt, `chart.data.read` in der Allowlist).
- UI: „nur Fokus“-Hinweis in `site/index.html`/`site/chat.html` auf Fokus-Metadaten + Tool-Abruf umgestellt; Fokus-Screenshot-Anhang aus A14 bleibt.
- Tests: `python3 -m pytest tests/ -q` → 103 passed; volle PM-Suite (`app/tests/ tools/tests/`) 2457 passed, 1 vorbestehender Fehler in `test_tagesplan_bestand.py` (Datum `2026-12-14` nicht vorhanden, unabhängig von A19).
