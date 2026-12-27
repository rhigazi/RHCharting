# Update-Log Wissensdatenbank

<!-- Einträge neueste zuerst; Format: ## YYYY-MM-DD (ISO-Datum), darunter Stichpunkte mit **Update**/**Creation**/**Deprecation** -->

## 2026-12-27

- **Creation** A17 (Agenten-Chat: Timeout/Prozessabbruch) aus Praxis-Logbefund 06:07–06:10 UTC angelegt: 120-s-Timeout zu knapp, nach `TIMEOUT` liefen Kindprozesse weiter; `freigabe: false`.
- **Creation** A18 (Tests von Produktions-Auditlog/Chatdaten trennen) aus Logbefund angelegt: Testläufe schrieben 83 absichtliche Timeouts und weitere Einträge in `.rhcharting/agent_log.jsonl`; `freigabe: false`.
- **Update** A16 (Fehlalarm „Leerer oder ungültiger Shell-Befehl“ im Agentenmodus) umgesetzt: `parse_opencode_event` liest Tool-Input/-Output/-Summary aus `part.state` und reicht strukturierte Felder an den Guard weiter, `agent_policy._extract_fields` nutzt `input`, wiederholte Status-Events desselben Tool-Calls werden je `callId` dedupliziert; Tests `tests/test_agent_permissions.py` erweitert, `tests/` 89 passed; Aufgabe `zur Abnahme`.
- **Update** A15 (Agenten-Chat leeren / alles löschen) umgesetzt: `ChatService.clear` (Verlauf/Session/Artefakte, OpenCode-Session-Delete tolerant, laufende Jobs verworfen), `POST /api/chat/clear`, UI-Aktion „Chat leeren“ mit Bestätigungsdialog/Aktionslog-Option und Fenster-Sync; Tests `tests/test_chat_clear.py`, `tests/` 85 passed, 1 skipped; Aufgabe `zur Abnahme`.
- **Update** Projektleitung hat A1, A2, A4, A6 und A9–A14 abgenommen (`abgeschlossen`, Entscheidungslog); A3, A5, A7, A8 bleiben `zur Abnahme` (noch nicht getestet).
- **Update** Projektleitung hat A15 (Chat leeren / alles löschen) freigegeben (`freigabe: true`, Entscheidungslog); Umsetzung durch Worker-Session.
- **Update** Tagesplan an Worker-Stand angeglichen: Schritte 9–14 auf `erledigt` (umgesetzt, zur Abnahme), Rollen 12/14 auf `coder`; A12–A14-Ergebnisse gesichtet (`tests/` 78 passed, 1 skipped).
- **Creation** A15 (Agenten-Chat leeren / alles löschen: Verlauf + gespeicherte History + OpenCode-Session + chatbezogene Bild-/Kontextartefakte entfernen, laufende Anfragen verwerfen, Bestätigungsdialog, Aktionslog optional, Chart-Zustand/Secrets unberührt; `freigabe: false`).
- **Update** A12 (Agentenmodus-Rechtegrenzen) umgesetzt: neues Profil `chart-analyst`, `agent_policy.py`-Allowlist für Pfade/Secrets/Shell/Tool-Events, Code-Edit-Ablehnung mit Audit-Log, UI-Labels „Chart lesen/Chart anpassen/Pine ausführen“; Tests `tests/test_agent_permissions.py`, `tests/` 78 passed, 1 skipped; Aufgabe `zur Abnahme`.
- **Update** A14 (Screenshot-Anhang & Live-Fokusbild) umgesetzt: `--file`-Bildanhang im OpenCode-Adapter, Attachment-Event/Vorschau in Chat/Pop-out, Vollbild-Fallback bei Crop-Fehler, Prompt-Hinweis ohne Bild; Tests grün; Aufgabe `zur Abnahme`.
- **Update** A13 (Fokus-Referenzen & Kontextqualität) umgesetzt: `#N` nur für Fokus-Markierungen, Zeichnungen als `Z1…` mit lesbaren Typen, Schutz-Hinweis bei fehlender Markierung, `focusBars`-Default 500, UTC-ISO-Zeiten in JSON/Markdown; Tests grün; Aufgabe `zur Abnahme`.
- **Update** Projektleitung hat A12–A14 freigegeben (`freigabe: true`, Entscheidungslog); Umsetzung durch Worker-Session.
- **Creation** A13 (Fokus-Referenzen & Kontextqualität: #N eindeutig, fehlende Markierung melden/klären, ISO-Zeiten, `focusBars` ≥ 500) und A14 (Screenshot-Anhang & Live-Fokusbild: Bild als Anhang an den Agenten, Fallback, UI-Transparenz) aus der Praxis-Diskussion angelegt (`freigabe: false`).
- **Update** Praxis-Feedback nachgetragen: A1 um Polling-Transport (`/api/agent/register`/`poll`) für den Colab-Proxy, A4 um Fortschrittsanzeige/SSE-Abschluss, A10 um Einmal-Markieren/Anfasser, A11 um vollständigen Fokus-Kontext/Ausschnitt-Screenshot und Pin-Spannen erweitert; neu **Creation** A12 (Agentenmodus-Rechtegrenzen: kein Software-Code, Chart/Pine erlaubt, `freigabe: false`).
- **Update** A9 (Chat-Pop-out), A10 (Chart-Fokus-Markierungen) und A11 (Fokus-Kontext/Ausschnitt-Screenshot) umgesetzt: eigenständige `site/chat.html` mit Cookie-Auth und Popup-Blocker-Hinweis; `focusMarks` im Workspace-State, `site/focus-marks.mjs`, `/api/agent/focus`, `chartctl focus` und `rh.focus.*`; Fokus-Kontext mit PNG-Zuschnitt und Chat-Schalter „nur Fokus“; Tests `tests/test_chat_popout.py`, `tests/test_focus_marks.py`, `tests/test_focus_context.py`; alle drei Aufgaben `zur Abnahme`, Feature `chart-fokus` auf `in Umsetzung`.
- **Creation** A9 (Chat-Pop-out), A10 (Chart-Fokus-Markierungen Pin/Rechteck) und A11 (Fokus-Kontext + Ausschnitt-Screenshot) samt Feature `chart-fokus.md` angelegt (alle `offen`, `freigabe: false`); Tagesplan um Schritte 9–11 ergänzt.
- **Update** A6 (KI-Kontext/Chart-Analyse), A7 (Strategie-Vergleich/Sweep), A8 (KI-Screener/Watchlist) und A4 (Eingebetteter Dialog) umgesetzt: `agent_context.py`, `pine_sweep.py`, `screener.py`, `agent_chat.py`, neue API-Endpunkte/CLI-Befehle (`chartctl context|screen|pine sweep|pine load`) und UI (Watchlist-Panel, Chat-Dialog mit Berechtigungen); Entscheidung OpenCode-CLI-Adapter im Entscheidungslog; `tests/` 46 passed, 1 skipped; alle vier Aufgaben `zur Abnahme`.
- **Update** Tagesschritte 5–8 im Tagesplan auf erledigt gesetzt; Features A4/A6/A7/A8 auf `in Umsetzung` aktualisiert.

## 2026-12-26

- **Update** A3 (Pine-Strategie-Loop) und A5 (Agent-Aktionslog/Undo/Bestätigungen) umgesetzt: `pine_loop.py`, `/api/agent/pine`, `chartctl pine`, SSE-Reload + `extraPlots`, JSONL-Aktionslog, Confirm-Gate, Undo-Stack `rh.agent.undo`/`rh.agent.history`; Tests 25 passed; beide Aufgaben `zur Abnahme`.
- **Update** A1 (Live-Chart-Bridge/chartctl) und A2 (Plugin-Befehle `rh.*`) umgesetzt: Agent-Bridge-Server/SSE, Token/Cookie-Auth, Read-only-Gate, Screenshot-Ablage, CLI, Plugin-APIs + Dispatcher; Tests 13 passed; beide Aufgaben `zur Abnahme`.
- **Creation** Tagesplan `wissen/sessions/tagesplan.md` mit Schritten 1–8 angelegt (A1, A2, A3, A5, A6, A7, A8, A4; alle offen bis zur Freigabe).
- **Update** Entwicklungsprozess verschlankt: direkte Umsetzung durch den Projektmanager, Subagenten optional/gezielt, pragmatische Teststrategie statt TDD-Pflicht, schlanke Statuswerte; `AGENTS.md`, `phasen.md` und `docs/agents/aufgaben-lebenszyklus.md` angepasst.
- **Update** Wissensbasis bereinigt: `wissen/features.md` auf PM-App-Format umgestellt (Link am Zeilenanfang, Status/Priorität fett, Aufgaben als Unterpunkte); User-Story-Titel als YAML-Strings gequotet; Frontmatter, Links, Aufgabenfelder und Entscheidungslog-Schema geprüft.
- **Update** Projekt- und Agentenregeln an RHCharting angepasst: `AGENTS.md`, `docs/agents/*.md`, `app/AGENTS.md`, `tools/AGENTS.md`, `.opencode/agents/*.md` und `opencode.jsonc` (schlanker Modus, `rg`-Fallback, RHCharting-Pfade, keine Dev-Repo-/Spiegelpflicht).
- **Creation** PM-Wissensbasis integriert: OKF-Bundle `wissen/`, PM-App `app/`, Werkzeuge `tools/`, Regeln `AGENTS.md` + `docs/agents/` (schlanker Modus), siehe [Entscheidungslog](/entscheidungen/log.md).
- **Creation** Projektkonzept, Technische Spec, Phasenmodell und User Stories US-1 bis US-3 befüllt.
- **Creation** Features und Aufgaben A1–A5 für die Agent-Integration angelegt (Live-Bridge, Plugin-Befehle, Pine-Loop, Dialog, Aktionslog).
- **Creation** Weitere KI-Features und Aufgaben A6–A8 angelegt: KI-Kontext & Chart-Analyse, Strategie-Vergleich & Parameter-Sweep, KI-Screener & Watchlist (inkl. User Stories US-4 bis US-6).
