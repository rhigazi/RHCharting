# Tagesstart & Sessions (optional)

Zweck: Die PM-Werkzeuge für Session-Registry, Tagesstart, Tagesplan und Meldungen sind in
RHCharting **optional**. Im schlanken Modus arbeitet der Projektmanager direkt mit der
Projektleitung; es gibt keine Pflicht zu Master-/Worker-Sessions, Tagesplan oder Meldungen.

## Wenn Sessions genutzt werden

- `python3 tools/session.py claim <aufgabe>` vor der Arbeit, `release` danach; das verhindert
  parallele Bearbeitung derselben Aufgabe.
- Lebendigkeit und Aufräumen toter Einträge übernimmt das eingebettete
  `session_abgleich.aufraeumen()` bei `start`/`claim` (eigener `aufraeumen.lock`, immer Exit 0).
- Postfach (`tools/session.py postfach`) bei Rundenstart/-ende lesen, wenn Nachrichten erwartet
  werden.
- `python3 tools/tagesstart.py` zeigt auf Wunsch Überblick, offene Aufgaben/Freigaben und
  Startprompts; `tools/tagesplan.py` steuert einen optionalen Tagesplan unter
  `wissen/sessions/tagesplan.md`.
- Der `pre-commit`-Hook (`tools/pruefe_sperren.py`) blockt Commits auf Dateien, die einer
  anderen lebenden Session gehören (Exit 4). Notfall nur über die Projektleitung.

## Meldungen

- Telegram ist nicht automatisch eingerichtet; `config.json` liegt nicht im Projekt und darf
  nicht eingecheckt werden. Ohne Konfiguration läuft die Kommunikation im Chat.
- Falls Telegram später bewusst eingerichtet wird (`tools/telegram_send.py`), gilt: nur bei
  Handlungsbedarf, einzelne fokussierte Nachrichten statt Sammel-Digests, keine Secrets in
  Ausgaben.

## Befehle

- Chart-Server: `python3 serve.py` (Port `LUMEN_PINE_PORT`, Standard `8765`).
- PM-App: `PORT=5000 BUNDLE_ROOT=/content/RHCharting/wissen python3 app/server.py`.
- Detail-Referenz der Werkzeug-CLI: [tools/AGENTS.md](../../tools/AGENTS.md).
