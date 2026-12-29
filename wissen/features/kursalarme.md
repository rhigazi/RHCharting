---
type: Feature
title: Kursalarme & Regelwerk
description: Regeln für Preis- und Indikatorgrenzen festlegen; bei Grenzdurchbruch Signale in App, Chart, Ereignislog und optional Telegram erhalten.
status: in Umsetzung
priority: hoch
tags: [feature, alarme, signale, alpaca, chart]
---

# Ziel

RHCharting soll Kurse von US-Aktien in regelmäßigen Abständen über Alpaca v2/IEX prüfen und
ein Signal auslösen, sobald eine selbst definierte Regelgrenze durchbrochen wird. Das Regelwerk
wird über ein Tool (Dialog, CLI, API) gepflegt und ist nicht fest verdrahtet. Signale werden
sichtbar in der App, im Chart und im Ereignis-/Agentenlog bereitgestellt; Telegram ist optional.

# Aufgaben

- [A25: Alarm-Regelwerk und Polling-Engine (Alpaca v2/IEX)](/aufgaben/a25-alarm-regelwerk-engine.md)
- [A26: Alarm-Dialog, Live-Signale und Chart-Marker](/aufgaben/a26-alarm-dialog-chart-signale.md)

# Akzeptanz

- Regel-Schema `rhcharting.alerts` v1 mit Validierung für Preisgrenze, Prozentänderung, RSI,
  SMA-Crossover und Volumen-Ausbruch, UND/ODER-Verknüpfung, Timeframe, Poll-Intervall,
  Cooldown und Re-Arm-Verhalten.
- Polling-Worker mit Zustand und Historie unter `.rhcharting/alerts/`, robust gegen 429-,
  Netzwerk- und Konfigurationsfehler.
- Regel-Tool in UI, CLI (`tools/alertctl.py`) und HTTP-API (`/api/alerts/*`) mit denselben
  Regeln und derselben Validierung.
- Signale in App (Toast/Ton/Historie), als Linie/Marker im Chart, im Ereignis-/Agentenlog und
  optional per Telegram.

# Verwandt

- [US-8: Kursalarme mit Regelwerk](/projekt/user-stories/us-8-kursalarme-regelwerk.md)
- [KI-Screener & Watchlist](/features/ki-screener-watchlist.md) — ähnliche Kriterien (RSI,
  SMA-Crossover, Prozentänderung, Volumen-Ausbruch), die fachlich wiederverwendet werden können.
