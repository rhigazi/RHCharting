---
type: Task
title: "A9: Agent-Dialog als eigenes Chat-Fenster (Pop-out)"
description: Chat-Panel zusätzlich als eigenständiges Fenster/Tab öffnen können, damit der Chart frei bleibt und auf einem zweiten Bildschirm gearbeitet werden kann.
task_status: abgeschlossen
phase: Abnahme
priority: mittel
assigned_to: ai
user_story: /projekt/user-stories/us-3-eingebetteter-dialog.md
feature: /features/agent-chat-dialog.md
freigabe: true
---

# Ziel

Der Agent-Dialog soll den Chart nicht verdecken: Ein Button im Dialog öffnet den Chat in einem
eigenen Fenster/Tab (z. B. `/chat.html` oder `/?chat=1`), das auf einen zweiten Bildschirm
verschoben werden kann. Session, Verlauf, Berechtigungen und Chart-Kontext bleiben identisch.

# Akzeptanzkriterien

- Im Chat-Dialog gibt es „In eigenem Fenster öffnen“; öffnet ein separates Chat-Fenster
  (Popup/Tab) ohne den Chart zu blockieren, mit sichtbarem Hinweis bei blockiertem Popup.
- Eigenständige Chat-Seite mit Nachrichtenverlauf, Eingabe, Streaming, Tool-Status,
  Berechtigungen (lesen/schreiben/ausführen) und „Neue Session“.
- Gleiche persistente Backend-Session und gleicher Verlauf wie der eingebettete Dialog;
  Kontext kommt weiterhin vom aktiven Chart-Datensatz (Chart-Tab bleibt geöffnet).
- Authentifizierung über vorhandenes Token/Cookie; keine Secrets im Client; Fehlerfälle
  (Popup blockiert, Chart nicht erreichbar, Stream getrennt) werden verständlich angezeigt.
- Tests: Chat-Seite/Route erreichbar und auth-geschützt nutzbar, Node-DOM-Test für
  Öffnen/Verlauf/Streaming im Pop-out, kein Regressionsbruch im eingebetteten Dialog.

# Prüfplan

- Unit/Frontend: Button öffnet Pop-out-URL; Fallback-Hinweis bei blockiertem Popup.
- Integration: Nachricht im Pop-out-Fenster nutzt dieselbe Session/History wie der Chart-Dialog.
- Manuell: Chart-Tab und Chat-Fenster nebeneinander auf zwei Bildschirmen; Chat verdeckt den Chart nicht.

# Kontext

- Voraussetzung: [A4: Eingebetteter Dialog](/aufgaben/a4-eingebetteter-dialog.md).
- Bestehende Chat-Endpunkte `/api/chat/*` und `site/agent-chat.mjs` werden wiederverwendet;
  der aktive Datensatz wird serverseitig über die Agent-Bridge aufgelöst.

# Betroffene Dateien

- `site/chat.html` (neu) bzw. Route in `serve.py`
- `site/agent-chat.mjs`
- `site/index.html`
- `tests/test_agent_chat.py` (erweitern) bzw. `tests/test_chat_popout.py` (neu)

# Ergebnisse

- **2026-12-27 (PM):** Umgesetzt: eigenständige Chat-Seite `site/chat.html` (erreichbar unter `/chat.html`, `/chat` leitet um, setzt wie der Chart das Auth-Cookie; API bleibt token-/cookie-geschützt), Button „↗ Eigenes Fenster“ im eingebetteten Dialog mit `openChatPopout`/`chatPopoutUrl` und sichtbarem Hinweis bei blockiertem Popup (`site/agent-chat.mjs`, `site/index.html`), verständliche Statusmeldung bei nicht erreichbarer Chat-Konfiguration. Pop-out und eingebetteter Dialog teilen Session/History über `/api/chat/*`; Fokus-Schalter ist auf beiden Oberflächen vorhanden. Tests: `tests/test_chat_popout.py` (Node-DOM-Harness für Öffnen/Verlauf/Streaming, Route/Cookie/Auth, gemeinsame Session/History, Fehlerfall). Status: zur Abnahme.
