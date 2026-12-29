---
type: User Story
title: "US-8: Kursalarme mit Regelwerk"
description: Regeln für Kurs- und Indikatorbedingungen festlegen und bei Grenzdurchbruch Signale in App, Chart, log und optional Telegram erhalten.
story_status: in Umsetzung
priority: hoch
---

# Story

Als Projektleitung möchte ich ein Regelwerk festlegen können, wann ein Kurs- oder
Indikatorsignal ausgelöst wird, damit ich Grenzüberschreitungen bei US-Aktien nicht ständig
selbst beobachten muss und Signale zuverlässig im Chart-Tool und auf Wunsch per Telegram
erhalte.

# Akzeptanzkriterien

- Regeln (Symbol, Timeframe, Bedingungen, Prüfintervall, Auslösemodus, Kanäle) lassen sich über
  UI, CLI und API anlegen, ändern, pausieren, neu schärfen und löschen; ungültige Regeln werden
  mit klarer Meldung abgelehnt.
- Die Engine prüft die Kurse in regelmäßigen Abständen über Alpaca v2/IEX und löst ein Signal
  nur beim Grenzdurchbruch aus (Übergang „Bedingung nicht erfüllt → erfüllt“), inklusive
  Cooldown und Wieder-Schärfung.
- Bedingungen: Kursgrenze über/unter, prozentuale Veränderung, RSI, SMA-Crossover und
  Volumen-Ausbruch; kombinierbar mit UND/ODER.
- Signale erscheinen in-App (Dialog, Toast, Ton), als Linie/Marker im Chart, im
  Ereignis-/Agentenlog und optional per Telegram.
- Regeln, Historie und Status überstehen einen Server-Neustart; fehlende Alpaca-Keys,
  Marktruhe oder API-Fehler werden verständlich angezeigt statt ein falsches Signal zu erzeugen.

# Technische Hinweise

- Aufgaben: [A25: Alarm-Regelwerk und Polling-Engine (Alpaca v2/IEX)](/aufgaben/a25-alarm-regelwerk-engine.md),
  [A26: Alarm-Dialog, Live-Signale und Chart-Marker](/aufgaben/a26-alarm-dialog-chart-signale.md)
- Feature: [Kursalarme & Regelwerk](/features/kursalarme.md)
- Datenquelle: Alpaca Market Data **v2** (US-Aktien, Feed `iex`) – nicht der v3-Endpoint für
  internationale Börsen.
