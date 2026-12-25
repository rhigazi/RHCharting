# RHCharting Bundle v1 — Schnittstellenvertrag

Dieser Vertrag hält **prepareTraining** (Erzeuger) und **RHCharting** (Visualisierer) entkoppelt.
prepareTraining braucht keinen Code aus RHCharting zu importieren; es erzeugt lediglich ein
versioniertes JSON-Bundle (optional als ZIP mit `bundle.json`) und übergibt es per Datei, CLI oder
HTTP an RHCharting.

## Schema

```json
{
  "schema": "rhcharting.bundle",
  "schema_version": 1,
  "id": "demo_preparetraining_rl_policy_1h",
  "title": "DEMO · 1h · RL Policy",
  "symbol": "DEMO",
  "timeframe": "1h",
  "interval_ms": 3600000,
  "provider": "prepareTraining",
  "source": "prepareTraining RL Policy v1",
  "strategy": "RL Policy v1 (Long/Short/Flat)",
  "created_at": "2026-12-25T08:00:00Z",
  "notes": "Freitext für das Info-Panel",
  "meta": {"engine": "prepareTraining Bundle Export v1"},
  "bars": [
    {"time": 1795132800000, "open": 100.0, "high": 101.2, "low": 99.4, "close": 100.8, "volume": 45210}
  ],
  "indicators": [
    {
      "id": "RL_POLICY",
      "name": "RL Policy v1",
      "shortName": "RL Policy",
      "pane": "separate",
      "precision": 3,
      "levels": [{"value": 0, "label": "Short"}, {"value": 0.5, "label": "0.5"}, {"value": 1, "label": "Long"}],
      "range": {"min": -1.1, "max": 1.1},
      "outputs": [
        {"key": "p_long", "label": "P(Long)", "style": "line", "color": "#4ade80", "values": [0.72, null, 0.61]},
        {"key": "p_short", "label": "P(Short)", "style": "line", "color": "#fb7185", "values": [0.18, null, 0.22]},
        {"key": "target_position", "label": "Target Position", "style": "histogram", "color": "#60a5fa", "values": [1, 0, 1]}
      ]
    }
  ],
  "trades": [
    {
      "id": 1,
      "side": "long",
      "entry_time": 1795132800000,
      "entry_price": 100.0,
      "exit_time": 1795219200000,
      "exit_price": 102.5,
      "qty": 10,
      "pnl": 25.0,
      "pnl_pct": 2.5
    }
  ],
  "metrics": [
    {"label": "Netto-PnL", "value": 25.0, "format": "usd", "tone": "up", "sub": "1 Trade · 1 Gewinner"},
    {"label": "Win-Rate", "value": 100.0, "format": "pct", "sub": "aus Trades"}
  ]
}
```

## Felder

### Pflicht
| Feld | Typ | Beschreibung |
|---|---|---|
| `schema` | string | exakt `"rhcharting.bundle"` |
| `schema_version` | int | `1` |
| `symbol` | string | Tickername, z. B. `NVDA`, `AAPL`, `DEMO` |
| `timeframe` | string | `1m, 3m, 5m, 15m, 30m, 1h, 2h, 4h, 1d, 1w` (oder `interval_ms` angeben) |
| `bars` | array | nichtleer, max. 200 000, aufsteigend sortiert (wird sortiert/dedupliziert) |

### Optional
| Feld | Beschreibung |
|---|---|
| `id` | Dataset-ID (`a-z0-9_-`, max. 100). Ohne `id`: `provider_symbol_timeframe` |
| `title` | Anzeigetitel; Default `symbol · timeframe · provider` |
| `interval_ms` | Intervall in ms; Default aus `timeframe` |
| `provider` | z. B. `prepareTraining`, `alpaca-stock`; Default `bundle` |
| `source`, `strategy`, `created_at`, `notes` | Metadaten für Header/Info-Panel |
| `meta` | optionales Objekt (`title`, `source`, `strategy`, `engine`, `generatedAt`, `notes` überschreiben Top-Level) |
| `indicators` | Liste von Datenreihen (siehe unten), max. 50 |
| `trades` | Roundtrip-Trades (Long/Short, offen oder geschlossen), max. 20 000 |
| `metrics` | Kennzahlen-Karten, max. 30 |

## Bars

- `time`: Unix-**Millisekunden**, Unix-Sekunden (`< 1e11`) oder ISO-8601-String (UTC assumed, `Z`/Offset erlaubt)
- `open`, `high`, `low`, `close` > 0 und konsistent (`high >= max(open, close)`, `low <= min(open, close)`)
- `volume` >= 0, Default 0
- Duplikate mit gleichem Zeitstempel: letzter gewinnt; Reihenfolge wird aufsteigend sortiert

## Indicators (Modell-Feeds, Signale, Indikatoren)

Jeder Eintrag wird als Lumen-Indikator registriert und im Chart angezeigt.

| Feld | Pflicht | Beschreibung |
|---|---|---|
| `id` | ja | `^[A-Za-z][A-Za-z0-9_.-]{1,40}$`, eindeutig (z. B. `RL_POLICY`) |
| `name` | empfohlen | Anzeigename |
| `shortName` | nein | Kurzname für Legende/Status |
| `pane` | nein | `overlay` (Preis-Pane, Default) oder `separate` (eigenes Pane) |
| `outputs` | ja | 1–12 Outputs; jeder mit `key` (Bezeichner), `label`, `style`, `color`, `values` |
| `outputs[].style` | nein | `line` (Default), `histogram`, `area`, `band` |
| `outputs[].color` | nein | Hex/rgb/hsl oder Lumen-Token (`accent`, `up`, `down`, …) |
| `outputs[].values` | ja | Liste mit **exakt `len(bars)`** Werten: Zahl oder `null` (= Lücke/NaN) |
| `precision` | nein | 0–12, Default 2 |
| `levels` | nein | `[{"value": 0, "label": "Short"}, …]` für separate Panes |
| `range` | nein | `{"min": -1, "max": 1}` für separate Panes |
| `description`, `category` | nein | UI-Metadaten |

Hinweise:
- `band` füllt zwischen diesem Output und dem **folgenden** Output (beide Arrays required).
- Für ein „Modell-Feed“ (Policy-Output) typischerweise: `pane: "separate"`, Outputs `p_long`, `p_short`, `confidence`, `target_position` (als `line`/`histogram`), plus `action` falls gewünscht.
- Signale/Trades können zusätzlich über `trades` als Marker erscheinen.

## Trades

- `side`: `"long"` oder `"short"` (Default `long`)
- `entry_time`/`entry_price` (oder `time`/`price`): Pflicht
- `exit_time`/`exit_price`: optional (offene Trades werden als Entry-Marker dargestellt)
- `qty`: > 0, Default 1
- `pnl`, `pnl_pct`: optional; fehlen sie und `exit_price` ist gesetzt, werden sie aus Entry/Exit/qty berechnet
- `id` optional (Trade-Nummer)
- Entry/Exit werden als Buy/Sell-Marker via `chart.setTrades()` dargestellt (Long Entry = Buy, Long Exit = Sell; Short umgekehrt) und in der Trades-Tabelle als Entry-/Exit-Zeilen gelistet.

## Metrics

Jede Karte: `{label, value?, display?, sub?, tone?, format?, unit?, key?}`
- `display` Vorrang (bereits formatierter String, z. B. `"$1.234,50"`)
- sonst `format`: `"usd"`, `"pct"`, `"number"`, `"raw"` (Default `number`); `unit` `"$"`/`"%"` als Alternative
- `tone`: `""`, `"up"`, `"down"`, `"muted"`

## Übergabe an RHCharting

**CLI (Datei oder ZIP):**

```bash
python3 bundle_io.py validate /pfad/zum/bundle.json
python3 bundle_io.py import   /pfad/zum/bundle.json        # → site/datasets/<id>.js + manifest.json
python3 bundle_io.py import   /pfad/zum/bundle.zip --id mein_name
```

**HTTP (laufender RHCharting-Server):**

```bash
curl -X POST http://127.0.0.1:8765/api/import/bundle \
  -H 'Content-Type: application/json' --data-binary @bundle.json
# Antwort: {"ok": true, "id": "...", "url": "/?set=..."}
```

- Max. Request-Größe: 64 MB (API), JSON-Datei/ZIP intern ebenfalls 64 MB.
- Fehlerantworten: `400` mit `{ok:false,error}` bei ungültigem Bundle, `413` bei zu großem Body.
- Nach dem Import erscheint das Dataset im Umschalter oben; Deep-Link `/?set=<id>`.
- `state/<id>.json` (Zeichnungen, Volume-Profile, Indikator-Auswahl) wird pro importiertem Dataset
  wie gewohnt gespeichert; der Auto-Push nach GitHub umfasst `state/`.
- Der Import schreibt `site/datasets/<id>.js` und `manifest.json` ins RHCharting-Repo. Wenn das
  Dataset dauerhaft verfügbar sein soll, diese Dateien mitcommitten; sonst jederzeit erneut importieren.

## Versionierung & Kompatibilität

- `schema_version` ist verpflichtend; RHCharting unterstützt aktuell nur `1` und lehnt andere
  Versionen mit klarer Fehlermeldung ab.
- Neue optionale Felder können innerhalb von v1 ergänzt werden, ohne bestehende Bundles zu brechen;
  RHCharting ignoriert unbekannte Felder.
- Beispiel: [`examples/demo_bundle_v1.json`](../examples/demo_bundle_v1.json) (synthetisch, 180 1h-Bars,
  2 Indikatoren, 4 Trades, 6 Metrik-Karten) — dient als Contract-Test.
