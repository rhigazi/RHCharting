#!/usr/bin/env python3
"""Erzeugt site/data.js (und site/datasets/<id>.js) aus Bars + OpenPineScript-Ergebnissen.

Eingaben:
  data/bars.csv                  OHLCV (time, open, high, low, close, volume)
  data/meta.json                 Symbol, Timeframe, intervalMs, Quelle, Indikator-Parameter
  results/sma_cross/chart.csv    Pine-Strategie SMA 38/80 (OHLCV + plot()-Reihen)
  results/sma_cross/trades.csv   Pine-Trade-Log
  results/sma_cross/summary.json Performance
  results/rsi21/chart.csv        Pine-Indikator RSI 21 (OHLCV + plot()/hline()-Reihen)

Aufruf: python3 build_data.py
"""
import json
import os
import re
from datetime import datetime, timezone

import pandas as pd

ROOT = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.join(ROOT, "site")
DATASETS = os.path.join(SITE, "datasets")
OHLCV = {"time", "open", "high", "low", "close", "volume"}
LEVEL_HINTS = {"Overbought": 70, "Oversold": 30}
TF_ORDER = {"5m": 0, "15m": 1, "1h": 2, "4h": 3, "1d": 4, "1w": 5, "1Min": -1, "5Min": 0,
            "15Min": 1, "30Min": 2, "1Hour": 2, "4Hour": 3, "1Day": 4, "1Week": 5}


def ms(iso: str) -> int:
    s = str(iso).replace("Z", "+00:00")
    dt = datetime.fromisoformat(s)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return int(dt.timestamp() * 1000)


def col(df, name):
    return [None if pd.isna(v) else float(v) for v in df[name]]


def slugify(meta):
    s = f"{meta['provider']}_{meta['symbol']}_{meta['timeframe']}".lower()
    return re.sub(r"[^a-z0-9_-]+", "-", s).strip("-")


def read_and_check(bars):
    strat = pd.read_csv(os.path.join(ROOT, "results", "sma_cross", "chart.csv"))
    rsi = pd.read_csv(os.path.join(ROOT, "results", "rsi21", "chart.csv"))
    if not (len(strat) == len(rsi) == len(bars)):
        raise SystemExit(f"Zeilen zählen nicht überein: bars={len(bars)} strat={len(strat)} rsi={len(rsi)}")
    for i in (0, len(bars) // 2, len(bars) - 1):
        if abs(ms(strat["time"][i]) - bars[i]["time"]) > 1000:
            raise SystemExit(f"Zeit-Misalignment bei Bar {i}")
    sma_cols = [c for c in strat.columns if c not in OHLCV][:2]
    rsi_cols = [c for c in rsi.columns if c not in OHLCV]
    if len(sma_cols) != 2 or not rsi_cols:
        raise SystemExit(f"plot()-Reihen fehlen: strat={list(strat.columns)} rsi={list(rsi.columns)}")
    return strat, rsi, sma_cols, rsi_cols[0]


def main():
    with open(os.path.join(ROOT, "data", "meta.json"), encoding="utf-8") as f:
        meta = json.load(f)
    bars_df = pd.read_csv(os.path.join(ROOT, "data", "bars.csv"))
    bars = [{
        "time": ms(r.time), "open": float(r.open), "high": float(r.high),
        "low": float(r.low), "close": float(r.close), "volume": float(r.volume),
    } for r in bars_df.itertuples(index=False)]

    strat, rsi, sma_cols, rsi_col = read_and_check(bars)
    pine_sma = {"fast": col(strat, sma_cols[0]), "slow": col(strat, sma_cols[1])}
    pine_rsi = {"rsi": col(rsi, rsi_col)}
    levels = [{"value": v, "label": str(v)} for name, v in LEVEL_HINTS.items()
              if any(name.lower() in c.lower() for c in rsi.columns)]
    if not levels:
        levels = [{"value": 70, "label": "70"}, {"value": 30, "label": "30"}]

    try:
        tr = pd.read_csv(os.path.join(ROOT, "results", "sma_cross", "trades.csv"))
    except pd.errors.EmptyDataError:
        tr = pd.DataFrame(columns=["Trade #", "Type", "Signal", "Date/Time", "Price",
                                   "Contracts", "Profit", "Profit %", "Cum. Profit"])
    trades, wallet_trades = [], []
    intraday = meta["intervalMs"] < 86_400_000
    for row in tr.to_dict("records"):
        typ = str(row["Type"])
        tno = int(row["Trade #"])
        tms = ms(str(row["Date/Time"]))
        price, qty, profit = float(row["Price"]), float(row["Contracts"]), float(row["Profit"])
        is_entry = typ.lower().startswith("entry")
        wallet_trades.append({
            "time": tms, "side": "buy" if is_entry else "sell",
            "wallet": f"Pine #{tno} {'Entry' if is_entry else 'Exit'}",
            "walletId": f"pine-{tno}-{'in' if is_entry else 'out'}",
            "price": price, "amount": qty,
        })
        trades.append({
            "no": tno, "kind": "entry" if is_entry else "exit", "type": typ, "time": tms,
            "timeLabel": datetime.fromtimestamp(tms / 1000, tz=timezone.utc).strftime(
                "%Y-%m-%d %H:%M" if intraday else "%Y-%m-%d"),
            "price": price, "qty": qty, "profit": profit,
            "profitPct": float(row["Profit %"]), "cumProfit": float(row["Cum. Profit"]),
        })

    with open(os.path.join(ROOT, "results", "sma_cross", "summary.json"), encoding="utf-8") as f:
        perf = json.load(f)
    perf["buyAndHoldPercent"] = round((bars[-1]["close"] / bars[0]["open"] - 1.0) * 100.0, 2)

    payload = {
        "meta": {
            "title": "Lumen × OpenPineScript",
            "symbol": meta["display"],
            "short": meta["symbol"],
            "timeframe": meta["timeframe"],
            "intervalMs": int(meta["intervalMs"]),
            "provider": meta["provider"],
            "bars": len(bars),
            "from": bars[0]["time"], "to": bars[-1]["time"],
            "strategy": f"SMA {meta['fast']}/{meta['slow']} Cross (Pine Script v5, strategy())",
            "fast": meta["fast"], "slow": meta["slow"], "rsi": meta["rsi"],
            "smaLabels": [f"SMA {meta['fast']}", f"SMA {meta['slow']}"],
            "rsiLabel": f"RSI {meta['rsi']}", "levels": levels,
            "source": meta["source"],
            "engine": "OpenPineScript 0.2.2 (GPL-3.0) · Lumen 0.10.1 (MIT)",
            "generatedAt": meta["generatedAt"],
        },
        "bars": bars, "pineSma": pine_sma, "pineRsi": pine_rsi,
        "trades": trades, "walletTrades": wallet_trades, "performance": perf,
    }
    os.makedirs(DATASETS, exist_ok=True)
    ident = slugify(meta)
    blob = ("// Automatisch erzeugt von build_data.py – nicht von Hand editieren.\n"
            "window.LUMEN_PINE = " + json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + ";\n")
    for path in (os.path.join(SITE, "data.js"), os.path.join(DATASETS, ident + ".js")):
        with open(path, "w", encoding="utf-8") as f:
            f.write(blob)

    manifest_path = os.path.join(DATASETS, "manifest.json")
    manifest = json.load(open(manifest_path, encoding="utf-8")) if os.path.exists(manifest_path) else []
    entry = {
        "id": ident, "symbol": meta["symbol"], "timeframe": meta["timeframe"],
        "provider": meta["provider"], "label": meta["display"], "source": meta["source"],
        "bars": len(bars), "from": meta["from"], "to": meta["to"],
        "generatedAt": meta["generatedAt"],
    }
    manifest = [m for m in manifest if m.get("id") != ident] + [entry]
    manifest.sort(key=lambda e: (e.get("symbol", ""), TF_ORDER.get(e.get("timeframe", ""), 99), e.get("provider", "")))
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)
    print(f"geschrieben: site/data.js + site/datasets/{ident}.js "
          f"({len(blob) / 1024:.0f} KB) · {len(bars)} Bars, {len(trades)} Trade-Zeilen "
          f"· {len(manifest)} Datensätze im Umschalter")


if __name__ == "__main__":
    main()
