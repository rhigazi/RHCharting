# Entscheidungslog

Alle Projektentscheidungen, neueste zuerst. `tools/log_schema.py` prüft dieses Schema maschinell (`pruefe_eintrag`, `pruefe_revision`); der Tagesstart ruft die Prüfung nicht auf.

**Überschrift:** exakt `## YYYY-MM-DD: <Kernsatz>` — ISO-Datum und ein nicht leerer Kernsatz, der die Entscheidung in einer Zeile benennt.

**Pflichtfelder** (in beliebiger Reihenfolge, je Zeile mit `- **Feld:** Wert`):

- **Aufgabe:** Link auf die Aufgabe, z. B. `[A58: Log-Archivierung](/aufgaben/a58-log-archivierung.md)` — oder exakt `keine Aufgabe (Projektleitung)`, wenn die Entscheidung keine Aufgabe betrifft.
- **Kontext:** Ausgangslage und Anlass der Entscheidung.
- **Entscheidung:** Was gilt.
- **Begründung:** Warum es so entschieden wurde (`Begruendung` wird ebenfalls akzeptiert).
- **Auswirkung:** Was sich ändert, welche Dateien und Aufgaben betroffen sind.

## 2026-12-29: Alarm-Regelwerk v1 nutzt exakte Vergleiche, abgeschlossene Bars und persistente Durchbruchsemantik

- **Aufgabe:** [A25: Alarm-Regelwerk und Polling-Engine (Alpaca v2/IEX)](/aufgaben/a25-alarm-regelwerk-engine.md)
- **Kontext:** Das Regelwerk braucht ein eindeutiges Verhalten für Grenzwerte, Neustarts, Cooldown/Re-Arm, Staleness und optionale Telegram-Zustellung, damit A26 und der Agent dieselbe Semantik nutzen.
- **Entscheidung:** Schema `rhcharting.alerts` v1 mit `logic` (`all`/`any`), Bedingungs-IDs, `trigger.cooldownSeconds`/`rearm`/`maxStalenessSeconds` und `channels`-Liste. Vergleiche sind exakt (kein Epsilon); Indikatoren nutzen nur abgeschlossene Bars, `price` den Alpaca-v2-Snapshot. Signale nur beim Übergang falsch→wahr; `lastTriggerKey` verhindert Doppeltrigger desselben Bars; `rearm: manual` wartet auf `arm`, `auto` schärft bei falscher Bedingung. Zustand/Ereignisse liegen atomar in `.rhcharting/alerts/state.json` (max. 1000 Ereignisse); Trigger-Zustand wird vor der Zustellung gespeichert (kein Doppelversand nach Neustart). Telegram bleibt ohne `config.json` inaktiv (`skipped`).
- **Begründung:** Deterministische, testbare Auswertung ohne Lookahead; Exklusiv-Lock verhindert Doppel-Worker zwischen `serve.py` und `alertctl watch`; persistenter Vorzustand macht Neustarts sicher und die Ereignis-API direkt für A26 nutzbar.
- **Auswirkung:** `alerts.py`, `alpaca_poll.py`, `docs/rhcharting-alerts-v1.md`, `/api/alerts*` in `serve.py`, `tools/alertctl.py`; Tests `tests/test_alerts_engine.py`, `tests/test_alerts_api.py`, `tests/test_alerts_cli.py`; A26 baut auf diesem Vertrag auf.

## 2026-12-29: Kursalarme als definierbares Regelwerk mit Alpaca-v2/IEX-Polling

- **Aufgabe:** [A25: Alarm-Regelwerk und Polling-Engine (Alpaca v2/IEX)](/aufgaben/a25-alarm-regelwerk-engine.md)
- **Kontext:** Die Projektleitung möchte ein Tool, das in regelmäßigen Abständen Kurse prüft und ein Signal auslöst, sobald eine Grenze durchbrochen wird; das Regelwerk (wann ausgelöst wird) soll ausdrücklich definierbar sein. Alpaca bietet dafür u. a. Polling über v2/v3-Bars, Snapshots/Latest Trade oder WebSocket-Streams.
- **Entscheidung:** Erste Ausbaustufe nutzt US-Aktien über Alpaca Market Data v2 mit Feed `iex` (wie die bestehende Pipeline) und Polling in konfigurierten Intervallen. Der verlinkte v3-Bars-Endpoint (internationale Börsen, `TICKER:MIC`, Abo) ist nicht Teil der Aufgabe. Bedingungen: Kursgrenze über/unter, Prozentänderung, RSI, SMA-Crossover, Volumen-Ausbruch; UND/ODER verknüpfbar, Auslösung nur beim Grenzdurchbruch mit Cooldown und Re-Arm. Signale an In-App (Dialog, Toast, Ton), Chart (Linie/Marker), Ereignis-/Agentenlog und optional Telegram. Regelwerk über UI-Dialog, HTTP-API und CLI `tools/alertctl.py`.
- **Begründung:** Ausdrückliche Festlegungen der Projektleitung im Chat (2026-12-29) nach Rückfrage; Polling ist mit den vorhandenen Keys robust und ohne Dauer-WebSocket/Verbindungslimit umsetzbar, v2/IEX passt zur bestehenden Datenpipeline. Die Trennung in Backend (A25) und UI/Chart (A26) hält Engine und Auswertung unabhängig testbar.
- **Auswirkung:** Neue Dateien `wissen/projekt/user-stories/us-8-kursalarme-regelwerk.md`, `wissen/features/kursalarme.md`, `wissen/aufgaben/a25-alarm-regelwerk-engine.md`, `wissen/aufgaben/a26-alarm-dialog-chart-signale.md`; Index-/Feature-/Log-Einträge; `freigabe: false`, keine Umsetzung.

## 2026-12-29: Projektleitung gibt A24 (Austauschbare Modell-Plattform) frei

- **Aufgabe:** [A24: Austauschbare Modell-Pakete – Registry, ZIP-Upload, Installation, Inferenz, Bewertung und erstes Turning-Point-Modell](/aufgaben/a24-modellplattform.md)
- **Kontext:** Es sollen künftig mehrere trainierte Modelle (zunächst das gelieferte Turning-Point-Modell) testbar, vergleichbar und austauschbar in RHCharting genutzt werden – ohne feste Integration.
- **Entscheidung:** A24 ist umsetzbar (`freigabe: true`); Plattform, Dialog, Bewertung und erstes Modellpaket werden nach dem Vertrag `docs/rhcharting-model-package-v1.md` umgesetzt.
- **Begründung:** Ausdrücklicher Auftrag der Projektleitung im Chat („Jetzt die entsprechende Aufgabe anlegen, damit wir mit der Programmierung beginnen“) nach Freigabe des Definitionsdokuments und des Dialog-/Upload-Ablaufs.
- **Auswirkung:** `wissen/aufgaben/a24-modellplattform.md` auf `freigabe: true`/`in Umsetzung`, Aufgabenindex „Freigabe: ja“, Feature und User Story US-7 angelegt.

## 2026-12-29: Modellpakete als versionierter Vertrag mit isolierter Installation und Smoke-Test

- **Aufgabe:** [A24: Austauschbare Modell-Pakete – Registry, ZIP-Upload, Installation, Inferenz, Bewertung und erstes Turning-Point-Modell](/aufgaben/a24-modellplattform.md)
- **Kontext:** RHCharting soll beliebige trainierte Modelle aufnehmen, ohne Modellcode in den Server zu importieren oder pro Modell Code zu ändern. Das erste gelieferte Turning-Point-Paket braucht eigene Python-Abhängigkeiten (u. a. PyTorch/TA-Lib) und soll unabhängig überprüft werden.
- **Entscheidung:** Standard `rhcharting.model` v1 mit Manifest, Artefakt-Hashes, Adapter-Subprozess (`--request`/`--response`), isolierter `.venv` je Modell und Pflicht-Smoke-Test. Modelle liegen dynamisch unter `.rhcharting/models/` (ENV `RHCHARTING_MODEL_DIR`), Aufnahme per rohem ZIP-Upload mit Prüfansicht und erstem separatem Installationsschritt im „Modelle“-Dialog. Ausgaben werden über External Bundle v1 visualisiert, die Qualitätsbewertung (Ground-Truth-Labels `swing_high_low`, Metriken, Splits-Warnung, Vergleich) läuft modellunabhängig in RHCharting. CLI `tools/modelctl.py` und `/api/models/*` nutzen dieselbe Logik.
- **Begründung:** Hält RHCharting frei von modellspezifischem Code und Abhängigkeitskonflikten, macht Pakete wirklich austauschbar/entfernbar und macht Ergebnisse durch Smoke-Tests und unabhängige Labels reproduzierbar. Die zweistufige Aufnahme verhindert ungewollte Codeausführung/Installation durch bloßes Datei-Auswählen.
- **Auswirkung:** `docs/rhcharting-model-package-v1.md` ist verbindlicher Liefervertrag; Umsetzung in `model_packages.py`, `model_eval.py`, `serve.py`, `tools/modelctl.py`, `site/model-dialog.mjs` und Tests; Feature [Austauschbare Modell-Plattform](/features/modell-plattform.md) und [US-7](/projekt/user-stories/us-7-austauschbare-modelle.md) angelegt.

## 2026-12-27: Projektleitung gibt A23 (Lokales Backup/Sync ohne Cloud) frei

- **Aufgabe:** [A23: Lokal speichern ohne Cloud – lokales Backup/Sync für State, Pine, Ergebnisse und Daten](/aufgaben/a23-lokales-backup.md)
- **Kontext:** Lokales Arbeiten war bisher nur für den Workspace-State vorgesehen (`.rhcharting/state`); Daten/Pine/Ergebnisse wurden nur per Git-Sync gesichert. Die Projektleitung möchte lokal ohne GitHub/Google Drive sichern und wiederherstellen können.
- **Entscheidung:** A23 ist umsetzbar (`freigabe: true`); die Worker-Session ergänzt ein lokales Backup-/Sync-Ziel, Restore, ZIP-Export/Import und einen lokalen Data-Sync-Modus (ohne Secrets).
- **Begründung:** Ausdrücklicher Freigabe-Auftrag der Projektleitung im Chat („A23 freigegeben“).
- **Auswirkung:** `wissen/aufgaben/a23-lokales-backup.md` auf `freigabe: true`, Aufgabenindex „Freigabe: ja“, Tagesplan-Schritt 23 startbar.

## 2026-12-27: Projektleitung gibt A22 (Pine-Studio-Dialog) frei

- **Aufgabe:** [A22: Pine-Studio-Dialog – Pine-Skripte auswählen, bearbeiten, testen und Sweep starten](/aufgaben/a22-pine-studio-dialog.md)
- **Kontext:** Es gab keinen UI-Dialog, um Pine-Skripte unter `pine/` auszuwählen, zu bearbeiten und zu testen; bisher nur Chat-Agent/CLI.
- **Entscheidung:** A22 ist umsetzbar (`freigabe: true`); die Worker-Session baut Dateiliste/Editor/Test/Sweep mit geschützter `pine/`-Datei-API, Audit und A3/A7-Anbindung.
- **Begründung:** Ausdrücklicher Freigabe-Auftrag der Projektleitung im Chat („A22 freigegeben“).
- **Auswirkung:** `wissen/aufgaben/a22-pine-studio-dialog.md` auf `freigabe: true`, Aufgabenindex „Freigabe: ja“, Tagesplan-Schritt 22 startbar.

## 2026-12-27: KI-Konfiguration außerhalb des Repos und ACP-Bridge mit serverseitigem Permission-Callback

- **Aufgabe:** [A20: KI-Konfiguration im UI – Provider, Modell und lokale KI einstellen](/aufgaben/a20-ki-konfiguration-ui.md), [A21: Weitere Coding-Agenten (pi, Claude Code, Codex) über ACP/acpx als gekapselte Adapter mit A12-Rechtegrenzen](/aufgaben/a21-weitere-agent-clis.md)
- **Kontext:** A20/A21 sollen Modell-/Provider-Auswahl und weitere Coding-Agenten ermöglichen, ohne Secrets im Repo/Client zu platzieren oder die A12-Allowlist zu umgehen.
- **Entscheidung:** Die KI-Konfiguration liegt außerhalb des Repos (`~/.config/rhcharting/chat_config.json`, ENV `RH_CHAT_CONFIG`, Rechte `0600`), Secrets werden nur maskiert ausgeliefert/auditiert; lokale OpenAI-kompatible KI wird über eine externe OpenCode-Provider-Datei (`opencode-local.json`) angebunden. ACP-Agenten laufen über die Node-Bridge `acpx_bridge.mjs` mit `acpx/runtime` (Version `0.27.4` gepinnt); Permission-Requests der Agenten werden nicht pauschal freigegeben, sondern über `acpx_policy.py` an `agent_policy.classify_acp_tool_call` (Server-Allowlist inkl. Dialog-Berechtigungen) delegiert, Agenten starten mit reduzierter Umgebung und die Bridge läuft in der Prozessgruppe des Python-Adapters (A17).
- **Begründung:** Externe, restriktive Datei verhindert Secret-Leaks ins Repo; der In-Process-Permission-Callback von `acpx/runtime` ist der einzige Weg, auch erlaubte Chart-/Pine-Aufrufe gezielt zuzulassen und alles andere fail-closed abzulehnen, statt pauschal `--approve-all` zu setzen.
- **Auswirkung:** Neue Dateien `agent_config.py`, `acpx_bridge.mjs`, `acpx_policy.py`; Änderungen an `agent_chat.py`, `agent_policy.py`, `serve.py`, `site/agent-chat.mjs`, `site/index.html`, `site/chat.html`, `package.json`/`package-lock.json`, README, Tests; A20/A21/A17 auf `zur Abnahme`.

## 2026-12-27: Projektleitung gibt A20 (KI-Konfiguration) und A21 (ACP/acpx-Agenten) frei

- **Aufgabe:** [A20: KI-Konfiguration im UI – Provider, Modell und lokale KI einstellen](/aufgaben/a20-ki-konfiguration-ui.md)
- **Kontext:** Es fehlte ein Konfigurationsdialog für andere KI-Modelle/Provider (OpenAI/Codex-Modelle, lokale OpenAI-kompatible KI). Für weitere Coding-Agenten (pi Coding Agent, Claude Code, Codex CLI) soll der in der A4-Diskussion vorgesehene ACP-Weg über `acpx` genutzt werden (`acpx` derzeit nicht installiert, Node v22.23.5 vorhanden).
- **Entscheidung:** A20 und A21 sind freigegeben (`freigabe: true`); A20 baut den KI-Dialog mit sicherem Secret-Speicher und Verbindungstest, A21 den `AcpxAdapter` für beliebige ACP-fähige Coding-Agenten mit serverseitigem A12-Tool-/Permission-Guard. `OpenCodeCliAdapter` bleibt Standard; `acpx` wird als gepinnte Abhängigkeit eingebunden.
- **Begründung:** Ausdrücklicher Freigabe-Auftrag der Projektleitung im Chat („freigegeben“).
- **Auswirkung:** `wissen/aufgaben/a20-ki-konfiguration-ui.md` und `a21-weitere-agent-clis.md` auf `freigabe: true`, Aufgabenindex „Freigabe: ja“, Tagesplan-Schritte 20/21 startbar.

## 2026-12-27: Tool-first Agentenkontext – Fokus-Metadaten statt Daten-Dumps

- **Aufgabe:** [A19: Tool-first Agentenkontext – Fokus-Metadaten statt Daten-Dumps, Daten per Tools abrufen](/aufgaben/a19-tool-first-kontext.md)
- **Kontext:** Der Fokus-Kontext übergab bisher bis zu 500 OHLCV-Bars, Indikatorreihen, Trade-Listen und Zeichnungen vollständig in den Agenten-Prompt. Die Projektleitung sieht darin keinen Sinn: Der Agent soll Anfang/Ende des Bereichs kennen und benötigte Informationen selbst per Tools aus dem System abrufen.
- **Entscheidung:** A19 ist freigegeben (`freigabe: true`) und wird tool-first umgesetzt: Prompt nur mit kompakten Metadaten (`#N`-Grenzen, Preisbereich, Bar-Anzahl), alle Detaildaten lesend per `chartctl`/Tools on demand; Software-Code, Secrets und generische Shell bleiben gemäß A12 gesperrt.
- **Begründung:** Ausdrücklicher Freigabe-Auftrag der Projektleitung im Chat („freigegeben“) nach fachlicher Festlegung der tool-first-Richtung.
- **Auswirkung:** `wissen/aufgaben/a19-tool-first-kontext.md` auf `freigabe: true`, Aufgabenindex „Freigabe: ja“, Tagesplan-Schritt 19 startbar; löst die Daten-Dump-Anteile aus A11/A13 ab, A12-Rechtegrenzen bleiben bestehen.

## 2026-12-27: Stehender Push-Auftrag nach jeder abgeschlossenen Umsetzung

- **Aufgabe:** keine Aufgabe (Projektleitung)
- **Kontext:** Die Projektleitung möchte bei jeder fertigen Umsetzung den Stand auf `origin/main` sichern („bitte nach jeder Umsetzung einmal pushen lassen, ich will nix verlieren“).
- **Entscheidung:** Nach jedem abgeschlossenen Aufgaben-Commit wird einmal `git push origin main` ausgeführt; fremde/unfertige Änderungen werden vorher nicht mitgenommen, kein Merge.
- **Begründung:** Ausdrücklicher Dauerauftrag der Projektleitung im Chat; ergänzt die Git-Regeln in `AGENTS.md`.
- **Auswirkung:** `AGENTS.md` (Git & Sicherheit) um den stehenden Push-Auftrag ergänzt; der aktuelle Stand wurde gepusht.

## 2026-12-27: Projektleitung gibt A17 (Timeout/Prozessabbruch) und A18 (Test-Isolation) frei

- **Aufgabe:** [A17: Agenten-Chat: Timeout und Prozessabbruch sauber behandeln](/aufgaben/a17-agent-chat-timeout-prozessabbruch.md), [A18: Tests von Produktions-Auditlog und Chatdaten trennen](/aufgaben/a18-test-isolation-agent-log.md)
- **Kontext:** Die Logprüfung des Agentenchats fand zwei reale Fehler: einen 120-s-Timeout mit weiterlaufenden Kindprozessen (A17) und Testeinträge im Produktions-Auditlog `.rhcharting/agent_log.jsonl` (A18).
- **Entscheidung:** A17 und A18 sind umsetzbar (`freigabe: true`) und werden direkt umgesetzt.
- **Begründung:** Ausdrücklicher Freigabe-Auftrag der Projektleitung im Chat („Freigegeben“).
- **Auswirkung:** `wissen/aufgaben/a17-agent-chat-timeout-prozessabbruch.md` und `a18-test-isolation-agent-log.md` auf `freigabe: true`, Aufgabenindex „Freigabe: ja“.

## 2026-12-27: Projektleitung gibt A16 (Shell-Permission-Fehlalarm) frei

- **Aufgabe:** [A16: Fehlalarm „Leerer oder ungültiger Shell-Befehl“ im Agentenmodus beheben](/aufgaben/a16-shell-permission-fehlalarm.md)
- **Kontext:** Nach A12 zeigte der Chat bei erfolgreichen `chartctl`-Aufrufen (Pine-Lauf) fälschlich Permission-Fehler, weil `parse_opencode_event` den Tool-Input nicht aus `part.state.input` liest; zusätzlich fehlte dem laufenden Server nach A15 der Clear-Endpunkt (404, inzwischen durch Neustart behoben).
- **Entscheidung:** A16 ist umsetzbar (`freigabe: true`); die Worker-Session behebt Normalisierung/Guard, die A12-Rechtegrenzen bleiben unverändert fail-closed.
- **Begründung:** Ausdrücklicher Freigabe-Auftrag der Projektleitung im Chat („A16 freigegeben“).
- **Auswirkung:** `wissen/aufgaben/a16-shell-permission-fehlalarm.md` auf `freigabe: true`, Aufgabenindex „Freigabe: ja“, Tagesplan-Schritt 16 startbar.

## 2026-12-27: Projektleitung nimmt A3 (Pine-Strategie-Loop) ab

- **Aufgabe:** [A3: Pine-Strategie-Loop für den aktiven Datensatz](/aufgaben/a3-pine-strategie-loop.md)
- **Kontext:** Nach Installation von `openpinescript 0.2.2` lief `pine run --name test_sma --file pine/sma_cross.pine` erfolgreich durch (Plots „SMA fast“/„SMA slow“, 56 Trades, `reloaded: true`); die Projektleitung hat den Lauf im Chat bestätigt.
- **Entscheidung:** A3 ist abgenommen und auf `abgeschlossen` gesetzt.
- **Begründung:** Ausdrückliche Bestätigung der Projektleitung im Chat („Ja – läuft, abnehmen“).
- **Auswirkung:** `wissen/aufgaben/a3-pine-strategie-loop.md` und Aufgabenindex aktualisiert.

## 2026-12-27: Projektleitung nimmt A1, A2, A4, A6 und A9-A14 ab

- **Aufgabe:** [A1: Live-Chart-Bridge und chartctl](/aufgaben/a1-live-chart-bridge.md)
- **Kontext:** Die Projektleitung hat den Stand der umgesetzten Aufgaben im Chat einzeln mit „Läuft es?“ abgefragt und für A1, A2, A4, A6, A9, A10, A11, A12, A13 und A14 mit „Ja – läuft“ bestätigt; A3, A5, A7 und A8 wurden noch nicht getestet und bleiben zur Abnahme.
- **Entscheidung:** A1, A2, A4, A6, A9, A10, A11, A12, A13 und A14 sind abgenommen und auf `abgeschlossen` gesetzt; A3, A5, A7 und A8 bleiben `zur Abnahme`.
- **Begründung:** Ausdrückliche Bestätigung der Projektleitung im Chat („Ja“ = freigegeben/abgenommen).
- **Auswirkung:** Aufgaben-Dateien und Aufgabenindex (Abschnitt „Abgeschlossene Aufgaben“) aktualisiert; A3, A5, A7, A8 warten auf Test durch die Projektleitung.

## 2026-12-27: Projektleitung gibt A15 (Chat leeren / alles löschen) frei

- **Aufgabe:** [A15: Agenten-Chat leeren / alles löschen (Verlauf, Session, Artefakte)](/aufgaben/a15-chat-leeren.md)
- **Kontext:** Der Agenten-Chat soll vollständig geleert werden können (Verlauf, persistente Session, chatbezogene Artefakte), statt nur eine neue Session zu starten; „Neu“ zurzeit setzt nur die Session-ID zurück.
- **Entscheidung:** A15 ist umsetzbar (`freigabe: true`); die Umsetzung erfolgt in der Worker-Session, die Master-Session bleibt für Konzeption/Diskussion zuständig.
- **Begründung:** Ausdrücklicher Freigabe-Auftrag der Projektleitung im Chat („A15 freigegen“).
- **Auswirkung:** `wissen/aufgaben/a15-chat-leeren.md` auf `freigabe: true`, Aufgabenindex „Freigabe: ja“, Tagesplan-Schritt 15 startbar; Löschdialog mit Bestätigung, optionales Aktionslog-Löschen, Chart-Zustand/Secrets bleiben unberührt.

## 2026-12-27: Chat-Pop-out als eigenständige Seite mit bestehendem Auth-Cookie

- **Aufgabe:** [A9: Agent-Dialog als eigenes Chat-Fenster (Pop-out)](/aufgaben/a9-chat-popout.md)
- **Kontext:** Der Chat soll den Chart nicht verdecken und auf einen zweiten Bildschirm ausgelagert werden können, ohne Session, Verlauf oder Kontext zu duplizieren.
- **Entscheidung:** Eigenständige Seite `site/chat.html` (Route `/chat.html`, `/chat` leitet um), die denselben `createChatPanel` und dieselben `/api/chat/*`-Endpunkte nutzt; Auth läuft über das vorhandene `rh_agent_token`-Cookie (Set-Cookie auch auf `/chat.html`), Popups werden mit sichtbarem Fallback-Hinweis geöffnet.
- **Begründung:** Keine zweite Session-/Transportlogik, keine Secrets im Client oder in URLs; der bestehende token-/cookie-geschützte API-Pfad bleibt unverändert.
- **Auswirkung:** `site/chat.html` neu, `site/agent-chat.mjs` (`openChatPopout`, Fehlerhinweise), `site/index.html` (Button), `serve.py` (Cookie/Redirect), Tests `tests/test_chat_popout.py`.

## 2026-12-27: Fokus-Markierungen im Workspace-State mit serverseitigem Fokus-Kontext

- **Aufgabe:** [A10: Chart-Fokus-Markierungen (Pin & Rechteck)](/aufgaben/a10-chart-fokus-markierungen.md)
- **Kontext:** Mensch und Agent sollen über nummerierte Pins/Rechtecke am selben Chart-Spot sprechen; der Agent braucht Markierungen samt Bars und auf Wunsch einen Ausschnitt-Screenshot.
- **Entscheidung:** Markierungen liegen als `focusMarks` im per-Dataset-Workspace-State (sanitize/load rückwärtskompatibel, Validierung in `focus_marks.py`); Zugriff über `/api/agent/focus` und `chartctl focus` sowie `rh.focus.*` im Browser-Plugin `site/focus-marks.mjs` mit SSE-Live-Update; Fokus-Kontext (`focus=True`, `chartctl context --focus`) filtert Bars auf den markierten Zeitraum und schneidet die gespeicherte PNG serverseitig per Pillow zu (Größenlimit, Fehler als Hinweis, Fallback auf Vollkontext ohne Markierungen).
- **Begründung:** Persistenz gehört zum Datensatz und bleibt ohne Browser-Zustand testbar; serverseitiger Zuschnitt funktioniert auch mit vorhandenen Screenshots und ohne neue Abhängigkeit (Pillow ist installiert), Markierungen bleiben für Agent-API/CLI und UI dieselbe Wahrheit.
- **Auswirkung:** `focus_marks.py` neu, `serve.py` (State/API/Route), `agent_context.py` (Markierungen/Fokus/Zuschnitt), `agent_chat.py` (`focus`-Flag/Prompt), `tools/chartctl.py`, `site/focus-marks.mjs`, `site/rh-commands.mjs`, `site/index.html`, `site/agent-chat.mjs`; Tests `tests/test_focus_marks.py`, `tests/test_focus_context.py`.

## 2026-12-27: Projektleitung gibt A12-A14 frei

- **Aufgabe:** [A12: Agentenmodus-Rechtegrenzen (kein Software-Code, Chart/Pine erlaubt)](/aufgaben/a12-agentenmodus-rechte.md)
- **Kontext:** Die Projektleitung hat im Chat ausdrücklich alle offenen Aufgaben freigegeben: A12 (Rechtegrenzen), A13 (Fokus-Referenzen & Kontextqualität) und A14 (Screenshot-Anhang & Live-Fokusbild).
- **Entscheidung:** A12, A13 und A14 sind umsetzbar (`freigabe: true`); die Umsetzung erfolgt in der Worker-Session, die Master-Session bleibt für Konzeption/Diskussion zuständig.
- **Begründung:** Ausdrücklicher Freigabe-Auftrag der Projektleitung im Chat („alle Aufgaben sind hiermit freigegeben“).
- **Auswirkung:** `wissen/aufgaben/a12-agentenmodus-rechte.md`, `a13-fokus-referenzen-kontext.md`, `a14-screenshot-agent-anhang.md` auf `freigabe: true`; Tagesplan-Schritte 12-14 sind startbar.

## 2026-12-27: Projektleitung gibt A9-A11 frei

- **Aufgabe:** [A9: Agent-Dialog als eigenes Chat-Fenster (Pop-out)](/aufgaben/a9-chat-popout.md)
- **Kontext:** Die Projektleitung hat A9 (Chat-Pop-out), A10 (Chart-Fokus-Markierungen) und A11 (Fokus-Kontext und Ausschnitt-Screenshot) gemeinsam im Chat freigegeben.
- **Entscheidung:** A9, A10 und A11 sind umgesetzt werden dürfen (`freigabe: true` in den jeweiligen Aufgaben-Dateien); Umsetzung erfolgt in einer zweiten Session, während hier weiter diskutiert wird.
- **Begründung:** Ausdrücklicher Freigabe-Auftrag der Projektleitung im Chat.
- **Auswirkung:** `wissen/aufgaben/a9-chat-popout.md`, `a10-chart-fokus-markierungen.md`, `a11-fokus-kontext-screenshot.md` auf `freigabe: true`; Tagesplan-Schritte 9-11 können auf `läuft` gesetzt werden.

## 2026-12-27: Eingebetteter Agent-Dialog über gekapselten OpenCode-CLI-Adapter

- **Aufgabe:** [A4: Eingebetteter Dialog (OpenCode-SDK oder acpx)](/aufgaben/a4-eingebetteter-dialog.md)
- **Kontext:** Der Chat-Dialog soll im Chart-Tool eine persistente Agent-Session mit Streaming, Chart-Kontext, Screenshot und steuerbaren Berechtigungen nutzen. Diskutiert waren OpenCode-Server-API/SDK direkt sowie `acpx`; `acpx` ist nicht installiert/Pre-1.0, die OpenCode-CLI (`opencode run --format json --session …`) ist in der Umgebung vorhanden.
- **Entscheidung:** Der Backend-Adapter `agent_chat.py` kapselt den Transport hinter `stream(request)`. Standard ist der `OpenCodeCliAdapter` (persistente Session-ID, JSON-Event-Streaming, `--auto` nur wenn Schreiben/Ausführen erlaubt ist); ein Wechsel auf OpenCode-SDK oder `acpx` erfordert nur einen austauschbaren Adapter.
- **Begründung:** Die CLI liefert bereits persistente Sessions und strukturierte JSON-Events ohne neue Abhängigkeit; die Kapselung hält den instabilen Pre-1.0-Pfad (acpx) und die Transportdetails aus Server, UI und Tests heraus.
- **Auswirkung:** Neue Dateien `agent_chat.py`, `site/agent-chat.mjs`, `tests/test_agent_chat.py`; Endpunkte `/api/chat/{config,history,session,message,events}`, Chat-Panel in `site/index.html`; Secrets bleiben in der Server-Umgebung und erscheinen nie in Client-Antworten.

## 2026-12-26: Entwicklungsprozess auf schlank und pragmatisch umgestellt

- **Aufgabe:** keine Aufgabe (Projektleitung)
- **Kontext:** Die Projektleitung möchte den Entwicklungsprozess so schlank wie möglich halten, ohne Qualität zu verlieren: Subagenten-Pflichten und striktes TDD kosten bei der direkten Zusammenarbeit mehr, als sie bringen.
- **Entscheidung:** Der Projektmanager setzt direkt um und pflegt die Wissensbasis; Subagenten sind gezielt einsetzbare Helfer (Reviewer bei Sicherheits-/State-kritischen Änderungen oder vor Meilensteinen, Tester für aufwendige UI-/E2E-Szenarien, Planner bei großen/unklaren Features; Coder/Documenter meist entbehrlich). Teststrategie ist pragmatisch: Tests begleitend/test-first bei klaren Logik-Verträgen (Server-Logik, Bridge-Protokoll, Pine-Loop, PM-App/Tools), bei UI/Canvas/Explorativem kurzer Spike + Live-/Smoke-Check und danach Regressionstest für stabiles Verhalten. Verifikation = fokussierte Tests + Smoke-Check; volle PM-Suite nur bei Berührung von `app/`/`tools/` oder bei Bedarf. Statuswerte schlank (`offen` → `in Umsetzung` → `zur Abnahme` → `abgeschlossen`), `phase`/`aktuell` optional. Freigabe-Gate und OKF-Kernregeln bleiben.
- **Begründung:** Weniger Zeremonie, kürzere Wege, Tests dort wo Fehler teuer oder wahrscheinlich sind; Qualität bleibt durch fokussierte Tests, Live-Checks, gezieltes Review und Freigabe-Gate erhalten.
- **Auswirkung:** Angepasste Dateien: `AGENTS.md`, `wissen/projekt/phasen.md`, `docs/agents/aufgaben-lebenszyklus.md`, `docs/agents/okf-pflege.md`. Subagenten-Definitionen bleiben als Werkzeugkasten bestehen.

## 2026-12-26: Wissensbasis bereinigt und Regeln an RHCharting angepasst

- **Aufgabe:** keine Aufgabe (Projektleitung)
- **Kontext:** Nach der PM-Integration war die Feature-Ansicht der App wegen eines Formatfehlers in `wissen/features.md` nicht lesbar (Top-Level-Bullet muss mit Feature-Link beginnen, Status/ Priorität in Fettschrift, Aufgaben als Unterpunkte). Außerdem stammten die Regeldateien unverändert aus `/content/pmTool` und verwiesen auf das Dev-Repo, Master-/Worker-Sessions, QMD/Graphify, Telegram und eine nicht vorhandene Spiegelstruktur.
- **Entscheidung:** `features.md` wurde auf das von der PM-App erwartete Format umgestellt; die Wissensbasis wurde per Skript auf Frontmatter, Links, Aufgabenfelder und Entscheidungslog-Schema geprüft. Die Regeldateien (`AGENTS.md`, `docs/agents/*.md`, `app/AGENTS.md`, `tools/AGENTS.md`, `.opencode/agents/*.md`) wurden auf den schlanken RHCharting-Modus angepasst: installierte Dateien sind maßgeblich, keine Spiegelpflicht, QMD/Graphify/Telegram/Sessions optional, `rg` als Such-Fallback, RHCharting-spezifische Pfade und Befehle ergänzt.
- **Begründung:** Die Wissensbasis muss für Mensch und App eindeutig lesbar sein; Regeln, die auf nicht vorhandene Strukturen oder Pflichtprozesse verweisen, erzeugen nur Reibung. Freigabe-Gate, OKF-Pflege und TDD bleiben erhalten.
- **Auswirkung:** Betroffene Dateien: `wissen/features.md`, `AGENTS.md`, `docs/agents/aufgaben-lebenszyklus.md`, `docs/agents/tagesstart-sessions.md`, `docs/agents/okf-pflege.md`, `docs/agents/verteilung-und-spiegel.md`, `docs/agents/wissen-und-code-navigation.md`, `app/AGENTS.md`, `tools/AGENTS.md`, `.opencode/agents/*.md`, `opencode.jsonc`. Die PM-App-Ansichten (Übersicht, Aufgaben, Features) funktionieren mit der Wissensbasis.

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
