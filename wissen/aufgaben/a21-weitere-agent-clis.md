---
type: Task
title: "A21: Weitere Agent-CLIs (Codex CLI, pi) als gekapselte Adapter mit A12-Rechtegrenzen"
description: "Neben OpenCode weitere Agent-CLIs wie OpenAI Codex CLI oder pi wählbar machen: eigener Adapter hinter dem AgentAdapter-Vertrag, normalisierte Events für Server-Guard/Allowlist (A12), Konfiguration im KI-Dialog (A20), Timeout/Abbruch/Bild/Session/Clear kompatibel."
task_status: offen
phase: 1 Konzept
priority: mittel
assigned_to: ai
user_story: /projekt/user-stories/us-3-eingebetteter-dialog.md
feature: /features/agent-chat-dialog.md
freigabe: false
---

# Ziel

Der Chat-Adapter ist seit A4 gekapselt, damit alternative Agenten austauschbar sind. A21
macht weitere Agent-CLIs wie **OpenAI Codex CLI** oder **pi** (mit lokaler KI) auswählbar –
ohne die Rechtegrenzen aus A12 zu verwässern. Andere CLIs sind nicht nur andere Modelle,
sondern eigene Agenten mit eigenen Tool-/Dateizugriffsmechanismen; sie müssen daher hinter
demselben Adaptervertrag laufen, ihre Tool-/Permission-Events müssen serverseitig gegen die
Chart-/Pine-Allowlist geprüft werden (bzw. härter isoliert sein), und die bestehenden
Chat-Funktionen (Session, Verlauf, Leeren, Timeout/Abbruch, Bildanhang, Fokus-Kontext) müssen
weiter funktionieren oder klar dokumentiert degradiert sein.

# Akzeptanzkriterien

- **Adaptervertrag:** Neue Adapter (z. B. `CodexCliAdapter`, `PiCliAdapter`) implementieren den
  bestehenden `stream(request)`-Vertrag und liefern normalisierte Events (`session`, `text`,
  `tool`, `permission`, `error`) inkl. Session-ID, Teilantworten und Fehlercodes; pro Adapter
  sind `timeout`/Abbruch (A17), `delete_session` (A15) und Bildanhang (A14) umgesetzt oder
  als „nicht unterstützt“ transparent gemeldet.
- **Rechtegrenzen (A12) bleiben hart:** Tool-/Shell-/Dateizugriffe der Fremd-CLI werden
  entweder (a) als Tool-Events an den Server-Guard gemeldet und gegen die Allowlist geprüft
  (erlaubt nur Chart-/Pine-Aktionen, `python3 tools/chartctl.py …` ohne Metazeichen, Pfade
  `pine/`, `results/`, Chart-State), oder (b) durch ein restriktives CLI-Profil/Sandbox so
  eingeschränkt, dass kein Software-Code-/Secret-Zugriff möglich ist. Tests belegen: Versuch,
  `serve.py`/`site/*`/`tools/*` zu ändern oder Secrets zu lesen, wird abgelehnt; erlaubte
  Chart-/Pine-Aktionen funktionieren.
- **Auswahl & Konfiguration:** Der KI-Dialog aus A20 bietet Adapter-Auswahl (OpenCode, Codex
  CLI, pi …) inkl. Modell/Provider/CLI-Pfad und „Verbindung testen“; fehlende CLI/Login/
  Provider liefern klare Fehlermeldungen (z. B. „Codex CLI nicht gefunden“). Secrets bleiben
  außerhalb Repo/Client (A20-Regeln).
- **Chat-Funktionen:** Session/Verlauf/„Chat leeren“ (A15), Timeout/Abbruch (A17),
  Fokus-Kontext/tool-first (A19) und Screenshot-Anhang (A14) funktionieren mit jedem Adapter;
  modellspezifische Grenzen (keine Bilder, keine Tool-Calls) werden in der UI angezeigt.
- **Dokumentation & Doku-Tests:** README/Agenten-Doku beschreiben pro Adapter Voraussetzungen,
  Fähigkeiten und Grenzen; Fake-CLI-Tests je Adapter (Streaming, Session, Timeout/Abbruch,
  Permission-Ablehnung, Clear) laufen in `tests/`.

# Prüfplan

- Unit/Integration: Fake-Codex-/Fake-pi-CLI mit Event-Stream → normalisierte Chat-Events,
  Session-ID, Verlauf, `ChatService`-Job; Timeout/Abbruch beendet Prozessgruppe; Clear ruft
  `delete_session` bzw. meldet „nicht unterstützt“.
- Security: Fremd-Adapter versucht Edit an `serve.py`/`site/index.html`, Secrets zu lesen oder
  beliebige Shell → serverseitig blockiert (Permission-Event) bzw. CLI-Profil verweigert;
  erlaubter chartctl-Aufruf läuft durch.
- UI: Adapter-Auswahl im KI-Dialog (A20), Teststatus, Fehlerfall fehlende CLI; kein Secret im
  Client.
- Manuell: Codex CLI (OpenAI) bzw. pi mit lokaler KI im Dialog wählen, Chat-Nachricht senden,
  Antwort/Tool-Aufruf prüfen, Rechtegrenze mit Code-Änderungsversuch testen.

# Kontext

- Frage der Projektleitung 2026-12-27: andere KIs einstellen, z. B. „OpenAI mit Codex
  anbinden oder pi mit einer lokalen KI“ – neben dem Provider-/Modell-Dialog (A20) braucht es
  für eigenständige Agent-CLIs jeweils einen Adapter.
- A4-Entscheidung: gekapselter Adapter, Wechsel per Adaptertausch; A12-Rechtegrenzen gelten
  für alle Agenten im Chart-Dialog (Chart/Pine erlaubt, Software-Code/Secrets gesperrt).
- Offene Klärung in der Umsetzung: genaue CLI/Version und Aufruf-/Tool-Event-Format von
  Codex CLI bzw. pi; ggf. als erstes nur ein Adapter (z. B. Codex) und der zweite als Folge.
- Baut auf [A20](/aufgaben/a20-ki-konfiguration-ui.md) auf.

# Betroffene Dateien

- `agent_chat.py` (Adapter + Auswahl)
- `agent_policy.py` (Mapping/Prüfung fremder Tool-Events, ggf. Sandbox-Regeln)
- `serve.py` (Adapter-/Konfig-Endpunkte aus A20)
- `.opencode/agents/` bzw. neue Profil-/Sandbox-Dateien je CLI
- `site/agent-chat.mjs`, `site/index.html`, `site/chat.html` (Adapter-Auswahl aus A20)
- `tests/` (Fake-CLI-Tests, Rechtegrenzen-Tests)

# Ergebnisse

*Noch keine.*
