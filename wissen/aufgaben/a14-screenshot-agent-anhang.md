---
type: Task
title: "A14: Screenshot-Anhang & Live-Fokusbild im Agenten-Dialog"
description: Der Agent muss das Chart-/Fokusbild tatsächlich als Bild erhalten (nicht nur als Pfadtext), Live-State und Screenshot müssen zuverlässig ankommen, und die UI zeigt, welches Bild mitgesendet wurde.
task_status: abgeschlossen
phase: Abnahme
priority: hoch
assigned_to: ai
user_story: /projekt/user-stories/us-4-ki-kontext-analyse.md
feature: /features/chart-fokus.md
freigabe: true
---

# Ziel

Der Agent antwortete „Ich sehe hier nur den Chart-Kontext, nicht das gerenderte Bild selbst“
und „Fokus-Screenshot ist nicht verfügbar“. Im Chat soll das Bild (Vollchart bzw. der
zugeschnittene Fokusbereich) wirklich beim Agenten ankommen und für den Menschen sichtbar
sein, was gesendet wurde.

# Akzeptanzkriterien

- **Bildanhang:** Der Chat-Adapter übergibt Screenshot-/Fokusbild-Dateien tatsächlich als
  Bildanhang an die Agenten-Session (z. B. `opencode run --file <pfad>` oder gleichwertiger
  Adapterweg) statt nur den Pfad im Prompt-Text zu nennen; das verwendete Modell/der Adapter
  wird auf Bildunterstützung geprüft und ein fehlender Bildpfad klar gemeldet.
- **Fallback:** Scheitert der Fokus-Zuschnitt, wird – falls vorhanden – der Voll-Screenshot
  angehängt und im Kontext vermerkt; fehlt beides, enthält der Prompt einen klaren Hinweis,
  damit der Agent keine Bildanalyse behauptet.
- **Live-State zuverlässig:** Mit dem Polling-Transport aus A1 kommen sichtbarer Bereich und
  Screenshot im Colab-Proxy reproduzierbar an (auch nach Seiten-Reload); der Fokus-Zuschnitt
  nutzt den echten sichtbaren Bereich und schneidet den markierten Bereich korrekt zu.
- **Transparenz in der UI:** Chat-/Pop-out-Fenster zeigt an, ob ein Bild (Vollchart oder
  Fokus-Ausschnitt, mit Abmessungen/Zeitpunkt) mitgesendet wurde – optional als kleine
  Vorschau/Thumbnail, damit Mensch und Agent über dasselbe Bild sprechen.
- Tests: Adapter-Kommando enthält Bildanhang (`--file`), Fallback Vollbild/kein Bild,
  HTTP-/Kontextpfad mit Live-State/Screenshot, DOM-Test für Bildstatus/Vorschau, Secrets
  bleiben außen vor.

# Prüfplan

- Unit: `OpenCodeCliAdapter` hängt Screenshot-/Fokusbildpfad als Bildanhang an; Mock-Adapter
  erhält Attachment-Referenz im Request.
- Unit: Crop-Fehler -> Voll-Screenshot-Fallback; kein Screenshot -> Hinweis im Prompt.
- Integration: Browser/Chart liefert per Polling `getState` + `screenshot`; Fokus-Kontext
  erzeugt `chart-focus.png` mit plausiblen Abmessungen.
- Manuell: Markierung setzen, „nur Fokus“ aktiv lassen, fragen „was siehst du in #1“; Agent
  beschreibt den markierten Wendepunkt, UI zeigt das gesendete Bild.

# Kontext

- Praxis-Transkript vom 2026-12-27: Agent sah „nur den Chart-Kontext, nicht das gerenderte
  Bild selbst“ und meldete „Fokus-Screenshot ist nicht verfügbar“ sowie fehlenden sichtbaren
  Bereich. Ursachen: Screenshot wurde nur als Pfadtext in den Prompt geschrieben, der Adapter
  hängte die Bilddatei nicht an; zusätzlich blockierte der Colab-Proxy die langlebige
  SSE-Bridge (Polling-Nachtrag in A1).
- Baut auf [A1](/aufgaben/a1-live-chart-bridge.md), [A4](/aufgaben/a4-eingebetteter-dialog.md),
  [A10](/aufgaben/a10-chart-fokus-markierungen.md) und [A11](/aufgaben/a11-fokus-kontext-screenshot.md) auf.

# Betroffene Dateien

- `agent_chat.py`
- `serve.py`
- `agent_context.py`
- `site/agent-chat.mjs`
- `site/index.html`
- `site/chat.html`
- `tests/test_agent_chat.py` / `tests/test_focus_context.py` (erweitern)

# Ergebnisse

- Umgesetzt in `agent_chat.py`, `agent_context.py`, `serve.py`, `site/agent-chat.mjs`,
  `site/index.html`, `site/chat.html`:
  - `OpenCodeCliAdapter` hängt Screenshot-/Fokusbilder per `--file <pfad>` an; fehlende oder
    unlesbare Bildpfade werden als `ATTACHMENT_MISSING` gemeldet. Modell-/Adapterprüfung
    (`image_support`, u. a. Text-only-Modelle, `RH_CHAT_IMAGES=0`) verhindert Anhänge ohne
    Bildunterstützung und nennt den Grund im Prompt.
  - `ChatService` ermittelt Bildanhang (`attachments` im Request für alle Adapter), sendet ein
    `attachment`-Event mit Art (Fokus/Vollchart), Abmessungen, Zeitpunkt und Vorschau-URL;
    `attachment_for_job` + `/api/chat/attachment` liefern das Bild authentifiziert an die UI.
  - Fallback: Bei Crop-Fehler wird der Voll-Screenshot als Fallback angehängt und im Kontext/
    Prompt vermerkt; ohne Screenshot enthält der Prompt den klaren Hinweis „Keine Bildanalyse
    behaupten“.
  - Chat-/Pop-out-UI zeigt Bildstatus, Abmessungen, Zeitpunkt und optionale Vorschau
    (`renderChatItems` + CSS in `chat.html`/`index.html`, gemeinsames Panel).
- Tests: `tests/test_agent_chat.py` (+4 A14-Tests: CLI `--file`/Fehler/Text-only, Mock-Attachment
  + Event + UI-Harness, Prompt-Hinweise), `tests/test_focus_context.py` (+2: Crop-Fallback,
  Polling-Live-State/Screenshot → Fokus-Crop). `python3 -m pytest tests/test_agent_chat.py
  tests/test_focus_context.py -q` → 22 passed.
- Live-/Smoke-Check: noch offen (kein Chart-Tab aktiv); Polling-Pfad per Integrationstest
  abgedeckt.
