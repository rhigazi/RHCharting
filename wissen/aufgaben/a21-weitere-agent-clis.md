---
type: Task
title: "A21: Weitere Coding-Agenten (pi, Claude Code, Codex) über ACP/acpx als gekapselte Adapter mit A12-Rechtegrenzen"
description: "Beliebige ACP-fähige Coding-Agenten wie pi Coding Agent, Claude Code oder Codex CLI über das ACP-Paket acpx einheitlich anbinden: AcpxAdapter hinter dem AgentAdapter-Vertrag, normalisierte Events für Server-Guard/Allowlist (A12), Konfiguration/Auswahl im KI-Dialog (A20), Timeout/Abbruch/Bild/Session/Clear kompatibel."
task_status: zur Abnahme
phase: Abnahme
priority: mittel
assigned_to: ai
user_story: /projekt/user-stories/us-3-eingebetteter-dialog.md
feature: /features/agent-chat-dialog.md
freigabe: true
---

# Ziel

Der Chat-Adapter ist seit A4 gekapselt, damit alternative Agenten austauschbar sind. In der
A4-Diskussion war dafür bereits **`acpx`** (Agent Client Protocol, ACP; Node ≥ 22.13) als
generischer Weg für beliebige Coding-Agenten vorgesehen – damals nicht installiert, deshalb
zunächst der `OpenCodeCliAdapter`. A21 bindet diesen ACP-Weg ein: **pi Coding Agent**,
**Claude Code**, **Codex CLI** und weitere ACP-fähige Coding-Agenten werden über einen
gemeinsamen `AcpxAdapter` gewählt und gestreamt. Andere Coding-Agenten sind eigene Agenten mit
eigenen Tool-/Dateizugriffsmechanismen; ihre Permission-Requests/Tool-Events müssen daher
serverseitig gegen die Chart-/Pine-Allowlist geprüft werden (A12), und die bestehenden
Chat-Funktionen (Session, Verlauf, Leeren, Timeout/Abbruch, Bildanhang, tool-first
Fokus-Kontext) müssen weiter funktionieren oder klar dokumentiert degradiert sein.

# Akzeptanzkriterien

- **acpx/ACP als Abhängigkeit:** `acpx` wird als npm-/npx-Paket eingebunden (Version pinnen,
  Installations-/Startweg dokumentieren; Node ≥ 22.13 ist vorhanden – derzeit v22.23.5). Ein
  Healthcheck/Verbindungstest meldet fehlendes `acpx` oder fehlende Agent-CLI klar („acpx
  nicht installiert“, „Claude Code nicht gefunden“), ohne den Server zu blockieren. A4 bleibt
  als Standard-Adapter erhalten (`OpenCodeCliAdapter`), ACP ist der zweite Transport.
- **AcpxAdapter (Adaptervertrag):** Implementiert `stream(request)` und mappt ACP-Events auf
  die normalisierten Chat-Events (`session`, `text`, `tool`, `permission`, `error`) inkl.
  Session-ID, Teilantworten und Fehlercodes. Pro ACP-Agent werden `timeout`/Abbruch (A17,
  Prozessgruppe beenden), `delete_session` (A15) und Bildanhang/Fähigkeiten (A14) umgesetzt
  oder als „nicht unterstützt“ transparent gemeldet; Kontext wird gemäß A19 tool-first
  übergeben (Metadaten + `chartctl`-Tool-Hinweise).
- **Rechtegrenzen (A12) bleiben hart:** Permission-Requests und Tool-Calls der ACP-Agenten
  werden serverseitig gegen die Allowlist geprüft (erlaubt nur Chart-/Pine-Aktionen,
  `python3 tools/chartctl.py …` ohne Metazeichen, Schreibpfade `pine/`, `results/`,
  Chart-State). Edit/Write auf Software-Code (`serve.py`, `site/*`, `tools/*`, Tests, Doku,
  `wissen/`), Secret-/Token-Dateien, generische Shell und beliebige andere Tools werden
  abgelehnt – kein pauschales Auto-Approve für Fremd-Agenten. Zusätzlich Prozess in eigenem
  Arbeitsverzeichnis/Umgebung ohne Secrets starten, soweit die CLI das erlaubt; die
  Allowlist-Prüfung bleibt Pflicht. Alle Tool-/Permission-Aktionen werden auditiert.
- **Auswahl & Konfiguration:** Der KI-Dialog aus A20 bietet Adapter-/Agent-Auswahl
  (OpenCode, ACP-Agenten wie pi Coding Agent, Claude Code, Codex CLI …) inkl. CLI-Pfad,
  Modell/Provider/API-Key und „Verbindung testen“; Auswahl wird erst nach Freigabe im Dialog
  aktiv. Secrets bleiben außerhalb Repo/Client (A20-Regeln), werden nie geloggt.
- **Chat-Funktionen:** Session/Verlauf/„Chat leeren“ (A15), Timeout/Abbruch (A17),
  tool-first Fokus-Kontext (A19) und Screenshot-Anhang (A14) funktionieren mit jedem
  ACP-Agenten; modell-/agentenspezifische Grenzen (keine Bilder, fehlende Tools) werden in
  der UI angezeigt.
- **Dokumentation & Tests:** README/Agenten-Doku beschreiben pro ACP-Agent Voraussetzungen
  (Installation/Login), Fähigkeiten und Grenzen; Fake-ACP-Tests (Streaming, Session,
  Permission-Ablehnung, Timeout/Abbruch, Clear) und Rechtegrenzen-Tests laufen in `tests/`;
  `python3 -m pytest tests/ -q` bleibt grün.

# Prüfplan

- Unit/Integration: Fake-ACP-Agent (oder `acpx`-Mock) mit Event-/Permission-Stream →
  normalisierte Chat-Events, Session-ID, Verlauf, `ChatService`-Job; Timeout/Abbruch beendet
  Prozessgruppe; Clear ruft `delete_session` bzw. meldet „nicht unterstützt“.
- Security: ACP-Agent versucht Edit an `serve.py`/`site/index.html`, Secret zu lesen oder
  beliebige Shell → Permission-Request serverseitig abgelehnt; erlaubter chartctl-Aufruf
  wird bestätigt und läuft durch; Audit enthält Entscheidung ohne Secrets.
- UI: Adapter-/Agent-Auswahl im KI-Dialog (A20), Teststatus, Fehlerfall fehlende CLI/acpx;
  kein Secret im Client.
- Manuell: pi Coding Agent mit lokaler KI bzw. Claude Code/Codex CLI im Dialog wählen,
  Chat-Nachricht senden, Antwort/Tool-Aufruf prüfen, Code-Änderungsversuch wird abgelehnt.

# Kontext

- Frage der Projektleitung 2026-12-27: andere KIs einstellen, „Ja pi coding Agent und weiter
  z. B. Claude Code – dafür hatten wir ja ein spezielles Paket eingebunden, das beliebige
  Coding-Agenten nutzen kann“ → gemeint ist **`acpx`** (ACP) aus der A4-Diskussion.
- A4-Aufgabe/Entscheidungslog: `acpx` (ACP, Node ≥ 22.13) war als Option vorgesehen, aber
  damals nicht installiert; Standard wurde der `OpenCodeCliAdapter`, Wechsel per
  Adaptertausch. Umgebung: Node v22.23.5, `acpx` aktuell nicht installiert (`command -v acpx`
  leer, global nur `@opencode/cli`, `@tobilu/qmd`).
- A12-Rechtegrenzen gelten für alle Agenten im Chart-Dialog (Chart/Pine erlaubt,
  Software-Code/Secrets gesperrt). A20 liefert den Dialog und die sichere Konfiguration.
- Offene Klärung in der Umsetzung: konkretes ACP-Profil/Aufruf für pi Coding Agent, Claude
  Code und Codex CLI (Login/Modell), sowie das genaue Event-/Permission-Schema von `acpx`;
  ggf. als erstes einen Agenten (z. B. pi) end-to-end umsetzen und weitere darüber hinaus.
- Baut auf [A20](/aufgaben/a20-ki-konfiguration-ui.md) auf; betrifft
  [A4](/aufgaben/a4-eingebetteter-dialog.md), [A12](/aufgaben/a12-agentenmodus-rechte.md),
  [A14](/aufgaben/a14-screenshot-agent-anhang.md), [A15](/aufgaben/a15-chat-leeren.md),
  [A17](/aufgaben/a17-agent-chat-timeout-prozessabbruch.md), [A19](/aufgaben/a19-tool-first-kontext.md).

# Betroffene Dateien

- `agent_chat.py` (AcpxAdapter + Adapterauswahl)
- `agent_policy.py` (Mapping/Prüfung fremder Tool-/Permission-Events)
- `serve.py` (Adapter-/Konfig-Endpunkte aus A20)
- `.opencode/agents/` bzw. neue Profil-/ACP-Konfigurationsdateien je Agent
- `site/agent-chat.mjs`, `site/index.html`, `site/chat.html` (Adapter-Auswahl aus A20)
- `tests/` (Fake-ACP-Tests, Rechtegrenzen-Tests)

# Ergebnisse

- **2026-12-27 umgesetzt:** `acpx` `0.27.4` als npm-Abhängigkeit gepinnt (`package.json`/
  `package-lock.json`, Node ≥ 22.13), Startweg `npm install`; `AcpxAdapter` in `agent_chat.py`
  und Node-Bridge `acpx_bridge.mjs` (nutzt `acpx/runtime`, persistente ACP-Sessions, Streaming,
  Timeout/Abbruch über Prozessgruppe, `delete_session`, Bildanhang optional/transparent).
- Serverseitiger A12-Permission-Guard: `acpx_policy.py` ruft `agent_policy.classify_acp_tool_call`
  für ACP-ToolCalls/Permission-Requests (Allowlist: Chart/Pine, `python3 tools/chartctl.py …`
  ohne Metazeichen, Schreibpfade `pine/`/`results/`/State; Code/Secrets/generische Shell/Tools
  gesperrt; Dialog-Berechtigungen beachtet); Bridge startet Agenten mit reduzierter Umgebung
  (`agentProcessEnvAllow`, keine Server-Secrets) und deny-all-Grundmodus. Tool-/Permission-
  Aktionen werden auditiert; Secrets bleiben in Audit/Antworten/Logs außen vor.
- KI-Dialog aus A20 bietet Adapter-/Agent-Auswahl (pi Coding Agent, Claude Code, Codex CLI,
  weiterer ACP-Befehl) inkl. CLI-Pfad, Modell/Provider/API-Key, Bildschalter und Healthmeldungen
  („acpx nicht installiert“, „Claude Code nicht gefunden“); Verbindungstest meldet Status ohne
  Serverblockade.
- Tests: `tests/test_acpx_adapter.py` (Fake-ACP-Bridge-Streaming, Session-Persistenz, Clear,
  Permission-Ablehnung mit Audit, Timeout/Abbruch-Prozessgruppe, Healthcheck, Policy-Skript);
  `tests/` grün; README um Voraussetzungen/Fähigkeiten/Grenzen je ACP-Agent ergänzt.
