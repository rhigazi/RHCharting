---
type: Task
title: "A20: KI-Konfiguration im UI – Provider, Modell und lokale KI einstellen"
description: "Konfigurationsdialog für den Agenten-Chat: Provider/Modell wählen (OpenAI/Codex-Modelle über OpenCode-Provider, lokale OpenAI-kompatible KI wie Ollama/LM Studio), Base-URL/Key sicher speichern, Verbindung testen, aktive Auswahl anzeigen – ohne Secrets im Client/Repo und ohne Lockerung der A12-Rechtegrenzen."
task_status: zur Abnahme
phase: Abnahme
priority: hoch
assigned_to: ai
user_story: /projekt/user-stories/us-3-eingebetteter-dialog.md
feature: /features/agent-chat-dialog.md
freigabe: true
---

# Ziel

Andere KI-Modelle/Provider sollen ohne Server-Handarbeit einstellbar sein. Aktuell ist das
Modell fest im Agentenprofil (`.opencode/agents/chart-analyst.md`,
`model: opencode-go/deepseek-v4.1-flash`) hinterlegt und nur über ENV (`RH_CHAT_MODEL`,
`RH_CHAT_AGENT`, `RH_CHAT_OPENCODE_BIN`, …) beim Serverstart überschreibbar; es gibt keinen
Dialog. A20 schafft einen sichtbaren **KI-Konfigurationsbereich** im Agenten-Chat, über den
OpenCode-Provider/Modelle (z. B. OpenAI/Codex-Modelle, andere OpenCode-Provider) und lokale
OpenAI-kompatible Endpunkte (z. B. Ollama/LM Studio) ausgewählt, getestet und sicher gespeichert
werden. Der bestehende gekapselte OpenCode-CLI-Adapter bleibt der Transport; weitere Agent-CLIs
(Codex CLI, pi) folgen gesondert in A21.

# Akzeptanzkriterien

- **UI-Dialog „KI-Konfiguration“:** (Adapter-/Agent-Auswahl ist so aufgebaut, dass neben
  OpenCode auch die ACP-Agenten aus A21 – pi Coding Agent, Claude Code, Codex CLI via acpx –
  eingehängt werden können; die eigentliche ACP-Anbindung kommt mit A21.) Erreichbar über einen klar benannten Button (z. B. „⚙ KI“)
  im Agent-Dialog (`site/index.html`) und Pop-out (`site/chat.html`); zeigt aktiven Adapter,
  Provider, Modell, Timeout und Bildunterstützung. Enthält:
  - Auswahl der verfügbaren Modelle (aus `opencode models`, gruppiert nach Provider) plus
    manuelle Eingabe `provider/model` (optional `#variant`);
  - Provider-/Verbindungsfelder für OpenAI-kompatible lokale KIs (Base-URL, Modellname,
    optional API-Key) bzw. Provider-Konfiguration für OpenCode;
  - API-Key als Passwortfeld – **nie im Klartext an den Client zurück**, nur maskiert
    (`sk-…abcd`) und nie in Logs/Verlauf/Antworten;
  - „Verbindung testen“ (Modelle auflisten bzw. Mini-Ping an den konfigurierten Provider;
    klare Fehlermeldung bei falschem Key/URL/fehlendem Modell) und „Speichern“/„Abbrechen“.
- **Server-Endpunkte & Speicherung:**
  - `GET /api/chat/providers` (oder `/api/chat/config` erweitert) liefert Modelle/Provider,
    aktive Auswahl, Timeout und maskierte Konfiguration – nie Secrets;
  - `POST /api/chat/config` (Token/Cookie-Auth wie die übrigen Chat-Endpunkte) validiert und
    speichert Adapter/Provider/Modell/Base-URL/Key; Secrets/Keys liegen **außerhalb des Repos**
    in einer gitignorierten Konfiguration (z. B. `config.json` gemäß Root-Regel), nicht in
    `wissen/`, nicht in `.rhcharting/chat_*` und nicht im Agent-Log; Dateirechte restriktiv;
  - Änderungen werden auditiert (ohne Secret-Werte); nur Menschen/authentifizierte Aufrufe
    dürfen ändern, **der Agent selbst darf die KI-Konfiguration nicht ändern** (A12).
- **Wirksamkeit zur Laufzeit:** Gespeicherte Auswahl wird für neue Chat-Jobs genutzt
  (`OpenCodeCliAdapter` nutzt `--model`/Provider-Konfiguration, Neuerstellung des Adapters oder
  Neustart-Hinweis, laufende Jobs bleiben unberührt). Fehlt der konfigurierte Provider/Key,
  kommt eine klare Meldung statt eines stillen Fehlschlags.
- **Lokale KI & Kompatibilität:** Lokale OpenAI-kompatible Modelle (Ollama/LM Studio/vLLM)
  funktionieren über Base-URL + Modellname; die UI weist darauf hin, dass der Agent für
  Chart-/Pine-Aktionen Tool-Calling unterstützen muss (sonst nur Chat ohne Aktionen) und
  Bildanhang von der Modellfähigkeit abhängt (A14). Timeout/Abbruch (A17) und Chat leeren
  (A15) funktionieren mit dem gewählten Modell.
- **Rechtegrenzen bleiben (A12):** Modell-/Providerwechsel lockert weder Allowlist noch
  Secret-Schutz; Software-Code, Secrets und generische Shell bleiben gesperrt; das
  Agentenprofil `chart-analyst` gilt weiterhin für jedes Modell (auch lokale).
- Tests: Server (Auth, Validierung, Secret-Maskierung, Speicherort/Dateirechte, keine Secrets
  in Logs/Antworten, Audit, Laufzeitwechsel), Adapter (`--model`/Provider-Optionen,
  Fehlerfall), UI-DOM-Harness (Dialog öffnen/speichern/testen/Fehler, maskierter Key),
  Fake-OpenAI-kompatibler Server für den Verbindungstest; A12-Tests bleiben grün.

# Prüfplan

- Unit: Konfigurationsdatei laden/speichern, Validierung (Provider/Modell/URL), Secret-
  Maskierung, Dateipfad außerhalb Repo, keine Secrets in Responses/Logs.
- Integration: `GET /api/chat/providers`/`POST /api/chat/config` mit Auth; Modellwechsel
  setzt den Adapter (`--model provider/model`) für den nächsten Job; Verbindungstest gegen
  Fake-Provider (Erfolg/Fehler).
- UI-Harness: Dialog in Panel und Pop-out, Modellliste, Teststatus, Speichern, Fehlermeldung,
  Key niemals im DOM-Klartext nach Reload.
- Manuell: Im Dialog OpenAI-Provider (z. B. Codex-/GPT-Modell) bzw. Ollama (`http://127.0.0.1:11434/v1`)
  einstellen, testen, speichern, neue Chat-Nachricht → Antwort kommt vom gewählten Modell;
  Agent bleibt chart-only (Code-Änderung wird abgelehnt).

# Kontext

- Frage der Projektleitung 2026-12-27: „Wir haben keinen Konfigurationsbereich, um andere KIs
  einzustellen … OpenAI mit Codex anbinden oder pi mit einer lokalen KI – wie kann man das
  machen, wo ist der Dialog dazu?“
- Bestand: `agent_chat.py` (`OpenCodeCliAdapter` mit `model`/`agent`/Executable per ENV,
  `--model` wird bereits unterstützt), `serve.py` `GET /api/chat/config` (nur Info), festes
  Modell in `.opencode/agents/chart-analyst.md`; `opencode models` listet aktuell `opencode-go/*`;
  OpenCode kann Provider/Modelle konfigurieren (inkl. OpenAI-kompatibler Base-URLs).
- Betrifft [A4](/aufgaben/a4-eingebetteter-dialog.md), [A12](/aufgaben/a12-agentenmodus-rechte.md),
  [A14](/aufgaben/a14-screenshot-agent-anhang.md), [A15](/aufgaben/a15-chat-leeren.md),
  [A17](/aufgaben/a17-agent-chat-timeout-prozessabbruch.md). Weitere Agent-CLIs (Codex CLI,
  pi) sind Thema von A21.

# Betroffene Dateien

- `agent_chat.py`
- `serve.py`
- `site/agent-chat.mjs`, `site/index.html`, `site/chat.html`
- Konfigurationsdatei außerhalb des Repos (z. B. gitignoriertes `config.json`)
- `tests/test_agent_chat.py`, `tests/test_chat_clear.py` bzw. `tests/test_ki_config.py` (neu)

# Ergebnisse

- **2026-12-27 umgesetzt:** Neues Modul `agent_config.py` mit validierter Konfiguration außerhalb
  des Repos (`~/.config/rhcharting/chat_config.json`, ENV `RH_CHAT_CONFIG`, Rechte `0600`),
  Secret-Maskierung/Keep-Clear-Logik und Datei-Schutz (kein Secret in Antworten/Logs/Audit).
- Endpunkte `GET /api/chat/providers` (Modelle gruppiert aus `opencode models`, aktive Auswahl,
  Health, maskierte Config), `POST /api/chat/config` (Runtime-Wechsel, Audit `chat.config`) und
  `POST /api/chat/config/test` (OpenCode-Modellcheck, lokaler Fake-OpenAI-kompatibler Test mit
  klaren Fehlermeldungen, acpx/Agent-CLI-Health); Chat-Panel `info()` liefert Adapter/Provider/
  Modell/Timeout/Bildstatus und maskierte Config.
- KI-Dialog `⚙ KI` in `site/index.html` und `site/chat.html` (`createKiConfigDialog` in
  `site/agent-chat.mjs`): Adapter-/Agent-Auswahl (A21 vorbereitet), Modellliste + manuelle
  Eingabe, lokale Base-URL/Modell/API-Key (Passwortfeld, nie Klartext im Client), Timeout,
  Bildunterstützung, Verbindungstest/Speichern/Abbrechen, maskierte Key-Anzeige.
- Lokale OpenAI-kompatible KI wird als externe OpenCode-Provider-Konfiguration
  (`opencode-local.json`, `0600`) über `OPENCODE_CONFIG`/`--standalone` angebunden; klare Fehler
  bei fehlendem Provider/Key/Modell; laufende Jobs bleiben unberührt.
- Tests: `tests/test_ki_config.py` (Validierung, Maskierung, Dateirechte, HTTP/Auth/Audit,
  Runtime-Wechsel, lokaler Fake-OpenAI-Server, OpenCode-Adapter-Flags, UI-DOM-Harness);
  `tests/` grün.
