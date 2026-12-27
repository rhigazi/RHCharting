---
type: Task
title: "A15: Agenten-Chat leeren / alles löschen (Verlauf, Session, Artefakte)"
description: "Agenten-Chat im Chart und Pop-out vollständig leeren: sichtbaren und gespeicherten Verlauf löschen, persistente Agent-/OpenCode-Session entfernen, chatbezogene Bild-/Kontextartefakte aufräumen und laufende Anfragen verwerfen – Chart-Zustand und Secrets bleiben unberührt."
task_status: zur Abnahme
phase: Abnahme
priority: mittel
assigned_to: ai
user_story: /projekt/user-stories/us-3-eingebetteter-dialog.md
feature: /features/agent-chat-dialog.md
freigabe: true
---

# Ziel

Im Agenten-Chat soll es eine klare Möglichkeit geben, den Chat **zu leeren beziehungsweise
alles zu löschen**, statt unnötige Daten aufzuheben. Bisher setzt „Neu“/„Neue Session“ nur die
Session-ID zurück: Der sichtbare Verlauf, `.rhcharting/chat_history.json`, die OpenCode-Session
und erzeugte Chat-Bilder bleiben bestehen. Die neue Aktion muss Chatdaten restlos entfernen und
danach sauber mit einer leeren, neuen Session starten.

# Akzeptanzkriterien

- **Eigene, klar benannte UI-Aktion:** Im eingebetteten Chat-Panel (`site/index.html`) und im
  Pop-out (`site/chat.html`) gibt es einen deutlich getrennten Button „Chat leeren“/„Chat
  löschen“ (z. B. Papierkorb-Symbol) mit **Bestätigungsdialog** (Abbrechen ändert nichts).
  „Neue Session“ bleibt als reiner Gesprächs-Neustart erhalten; die beiden Aktionen sind
  eindeutig unterscheidbar.
- **Serverseitiges Löschen:** Ein neuer geschützter Endpunkt (z. B. `POST /api/chat/clear`
  oder `DELETE /api/chat`, Token-/Cookie-Auth wie die übrigen Chat-Endpunkte) entfernt
  vollständig:
  - den sichtbaren Verlauf, den In-Memory-Verlauf und `.rhcharting/chat_history.json`,
  - die gespeicherte Session-ID (`.rhcharting/chat_session.json`) und löscht die zugehörige
    OpenCode-Session über den Adapter/CLI (`opencode session delete <id>`, inkl. Kind-Sessions,
    mit Timeout; Fehler wie „Session bereits weg“ blockieren die lokale Löschung nicht und
    werden transparent gemeldet),
  - chatbezogene temporäre Artefakte (erzeugte Screenshots/Fokusbilder/Kontextdateien des
    Chats; vorher prüfen, wo sie abgelegt werden). Chart-Zustand, Zeichnungen,
    Fokus-Markierungen, gespeicherte Marktdaten, Pine-Ergebnisse sowie `.rhcharting/agent_token`
    und Secrets werden **nicht** gelöscht.
- **Aktionslog optional:** Der Agent-Aktionslog (`.rhcharting/agent_log.jsonl` aus A5) ist kein
  Chatverlauf und bleibt standardmäßig erhalten; im Bestätigungsdialog gibt es die Option
  „Auch Aktionslog löschen“ für das vollständige Aufräumen. Beide Wege sind getestet.
- **Laufende Anfragen:** Wird während einer laufenden Antwort geleert, werden aktive Chat-Jobs
  abgebrochen bzw. ihre Events und Ergebnisse verworfen; ein später eintreffendes
  Agent-Ergebnis darf den geleerten Verlauf nicht wieder befüllen und keinen alten Session-Bezug
  wiederherstellen. Danach startet die nächste Nachricht in einer frischen Session.
- **Konsistenter Zustand:** Nach dem Löschen liefern `GET /api/chat/history` eine leere Liste und
  `GET /api/chat/config` keine `sessionId`; die UI zeigt keinen alten Verlauf, keine alte
  Tool-/Statuszeile, keine Bildvorschau (A14) und meldet kurz „Chat geleert – Session gelöscht“.
  Ein zweites gleichzeitig offenes Chat-Fenster (Panel und Pop-out) leert sich ebenfalls ohne
  manuellen Reload (z. B. `storage`-Event/BroadcastChannel).
- **Atomar/robust bei Fehlern:** Scheitert das Löschen der OpenCode-Session oder einer Datei,
  wird der Fehler gemeldet, der lokale Verlauf ist trotzdem leer und die UI hängt nicht.
- Tests: `ChatService.clear` (Verlauf/Dateien/Session/Adapter-Delete/Artefakt-Löscher,
  Adapter-Fehler tolerant, laufender Job wird verworfen, `includeLog`), HTTP-Endpunkt
  (Auth, leerer Verlauf/config, Secrets/Chart-State unberührt), Node-DOM-Harness (Button,
  Bestätigung/Abbrechen, leerer Zustand, Bildstatus weg, zweites Fenster synchronisiert).

- **Praxis-Nachtrag 2026-12-27 (Layout):** Die erweiterte Kopfzeile des Agent-Dialogs
  (Session-Pill + „Eigenes Fenster“ + „Neu“ + „Chat leeren“ + „Schließen“) passt bei schmalem
  Dialog/Fenster nicht mehr auf eine Zeile: „Schließen“ wird rechts abgeschnitten, unten
  erscheint eine horizontale Scrollbar. Ergänzend gilt:
  - Kopfzeile (`.dhead`/Topbar) in eingebettetem Dialog (`site/index.html`) und Pop-out
    (`site/chat.html`) bricht bei schmalen Viewports sauber um (`flex-wrap`, Schließen bleibt
    sichtbar/klickbar), Session-Pill darf kürzen (Ellipsis), keine horizontale Scrollbar im
    Dialog, Dialog bleibt innerhalb des Viewports (Breite/Höhe begrenzt).
  - Lange Inhalte (Tool-Zeilen, Nachrichten, URLs) brechen um (`min-width: 0`,
    `overflow-wrap: anywhere`), statt den Dialog horizontal zu sprengen.
  - Tests: CSS-/DOM-Harness prüft Umbruch/Overflow-Regeln; manueller Check bei ~380–620 px
    Breite (Dialog-Breite und Pop-out) – alle Buttons sichtbar, kein horizontaler Scroll.

# Prüfplan

- Unit: `clear()` mit Mock-Adapter löscht Verlauf, Session-State und ruft `delete_session` mit
  der bisherigen Session-ID; `chat_history.json`/`chat_session.json` sind leer/entfernt;
  Fehler im Adapter-Delete wird als Warnung geliefert, Verlauf bleibt leer.
- Unit: Clear während eines laufenden Jobs – späte Events/Antworten werden ignoriert, kein
  Eintrag in Verlauf/Datei.
- API: `POST /api/chat/clear` ohne Token → 401; mit Token → ok, danach History leer,
  `sessionId: null`; Standard lässt `agent_log.jsonl` stehen, Option `includeLog` löscht es;
  `agent_token` und `.rhcharting/state/` bleiben unverändert.
- DOM-Harness: Button in Panel und Pop-out; Bestätigung nötig; Abbrechen ohne Wirkung; nach
  Bestätigen leerer Chat, Statusmeldung, kein Bild mehr; zweites Fenster wird geleert;
  „Neue Session“ funktioniert weiter.
- Manuell: Chat mit Frage + Fokusbild füllen, „Chat leeren“ bestätigen; im Browser leerer Chat,
  `opencode session list` zeigt die alte Session nicht mehr, `.rhcharting/` enthält keinen
  Chatverlauf/Chat-Session/Chat-Bilder mehr; neue Frage startet frische Session.

# Kontext

- Praxis-Wunsch vom 2026-12-27 (Screenshot Agent-Dialog): „Wir brauchen eine Möglichkeit den
  Agenten-Chat zu leeren beziehungsweise alles zu löschen – wir wollen ja nichts aufheben,
  was nicht nötig ist.“
- Bestand: `ChatService.reset_session()` (`agent_chat.py`) setzt nur `_session_id = None` und
  speichert den State neu; `_history` und `.rhcharting/chat_history.json` bleiben, die
  OpenCode-Session bleibt bestehen. UI „↺ Neu“/„Neue Session“ ruft nur `POST /api/chat/session`
  mit `{reset: true}` und hängt „Neue Agent-Session gestartet.“ an den sichtbaren Verlauf an.
- OpenCode-CLI bietet `opencode session delete` (löscht Session und Kind-Sessions).
- Baut auf [A4](/aufgaben/a4-eingebetteter-dialog.md) (Chat, Persistenz, Adapter),
  [A9](/aufgaben/a9-chat-popout.md) (Pop-out), [A14](/aufgaben/a14-screenshot-agent-anhang.md)
  (Bildvorschau) und [A5](/aufgaben/a5-agent-aktionslog.md) (Aktionslog) auf.

# Betroffene Dateien

- `agent_chat.py`
- `serve.py`
- `site/agent-chat.mjs`
- `site/index.html`
- `site/chat.html`
- `tests/test_agent_chat.py` (erweitern) bzw. `tests/test_chat_clear.py` (neu)

# Ergebnisse

- Umgesetzt in `agent_chat.py`, `serve.py`, `site/agent-chat.mjs`, `site/index.html`,
  `site/chat.html`, `tests/test_chat_clear.py`:
  - `ChatService.clear(include_log=False)` leert Verlauf (Memory + `chat_history.json`),
    entfernt Session-State (`chat_session.json`), löscht die OpenCode-Session über
    `delete_session` (`opencode session delete <id>`, inkl. Kind-Sessions, Timeout), räumt
    Chat-Artefakte (`chart-last.*`, `chart-focus.png`) auf und verwirft laufende Jobs per
    Generation-Gate (späte Events/Antworten werden ignoriert). Adapter-/Dateifehler werden als
    `warnings` gemeldet, lokale Löschung bleibt erfolgreich; Chart-State, `agent_token`,
    Secrets und Aktionslog (außer `includeLog: true`) bleiben unberührt.
  - Neuer geschützter Endpunkt `POST /api/chat/clear` (Token/Cookie-Auth wie Chat-Endpunkte,
    optional `{"includeLog": true}`).
  - UI in Panel und Pop-out: getrennte Aktion „🗑 Chat leeren“ mit Bestätigungsdialog,
    Option „Auch Aktionslog löschen“, Abbrechen ohne Wirkung; nach Bestätigung leerer Zustand
    mit Status „Chat geleert – Session gelöscht“, Bildvorschau/Toolzeilen weg; Synchronisierung
    offener Fenster über `BroadcastChannel`/`storage`; späte Antworten laufender Anfragen
    werden ignoriert.
- Tests: `tests/test_chat_clear.py` (Unit: Dateien/Session/Adapter/Artefakte/Warnungen,
  laufender Job + frische Folgesession, CLI-Delete; HTTP: Auth, leerer Verlauf/config, Secrets/
  State/Log-Option; Node-DOM-Harness: Dialog/Abbrechen/leerer Zustand/Bildstatus/2. Fenster).
  `python3 -m pytest tests/ -q` → 85 passed, 1 skipped.
- Live-/Smoke-Check: HTTP-Integrationstest gegen temporären `serve.py`-Handler (kein echter
  OpenCode-CLI-Lauf im Test); manueller Browser-Check mit aktivem Chart-Tab offen.
- **2026-12-27 (Praxis-Nachtrag, PM):** Screenshot-Befund Projektleitung: Kopfzeile im
  Agent-Dialog rechts abgeschnitten („Schließen“ halb sichtbar), horizontale Scrollbar. Aufgabe
  um responsives Kopfzeilen-/Overflow-Layout für Dialog und Pop-out erweitert; Status wieder
  `in Umsetzung`.
- **2026-12-27 (Layout-Nachtrag umgesetzt):** Kopfzeilen in eingebettetem Dialog und Pop-out
  umbrechen sauber (`flex-wrap`, Buttons `flex: 0 0 auto`), Session-Pill kürzt per Ellipsis
  (`min-width: 0`, `overflow: hidden`, `text-overflow: ellipsis`), Dialoge bleiben per
  `max-width`/`max-height` im Viewport und kappen Overflow (`overflow: hidden` bzw.
  `overflow-x: hidden`), lange Chat-Inhalte brechen mit `min-width: 0`/
  `overflow-wrap: anywhere` um. CSS-/DOM-Check `test_chat_layout_wraps_and_contains_overflow`
  in `tests/test_chat_clear.py` ergänzt; fokussierte Chat-Tests: 24 passed.

