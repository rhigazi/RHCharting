#!/usr/bin/env python3
"""Batch: 7 US-Aktien über Alpaca × 6 Zeitfenster → 42 Datensätze für Lumen × OpenPineScript.

Indikatoren/Backtest: ausschließlich SMA 38, SMA 80 (Overlay) + RSI 21 (eigenes Pane),
Pine-Strategie sma_cross.pine (SMA-38/80-Crossover). Keine EMA, kein RSI 14.

Datenbasis:
  - Intraday (5m/15m/1h/4h): Alpaca IEX 5Min-Bars, reguläre Handelszeit 09:30–16:00 ET,
    session-relativ aggregiert (4h = 09:30–13:30 + 13:30–16:00 ET).
  - 1d/1w: Alpaca IEX 1Day-Bars (seit 2020), Wochenbucket = ISO-Woche (Mo–Fr).
"""
import json
import os
import subprocess
import sys
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import pandas as pd

try:
    import openpinescript as ops
except ModuleNotFoundError as exc:
    if exc.name != "openpinescript":
        raise
    print("FEHLER: openpinescript ist nicht installiert. "
          "Bitte ausführen: python3 check_openpinescript_version.py --install",
          file=sys.stderr, flush=True)
    raise SystemExit(1)

from fetch_data import fetch_alpaca, save

ROOT = os.path.dirname(os.path.abspath(__file__))
ET = ZoneInfo("America/New_York")
SYMBOLS = os.environ.get("STOCKS_SYMBOLS", "GOOG,AAPL,AMZN,JPM,SPCX,NVDA,MSFT").split(",")
TIMEFRAMES = os.environ.get("STOCKS_TIMEFRAMES", "5m,15m,1h,4h,1d,1w").split(",")
INTERVAL_MS = {"5m": 300_000, "15m": 900_000, "1h": 3_600_000,
               "4h": 14_400_000, "1d": 86_400_000, "1w": 604_800_000}
CAPS = {"5m": 4000, "15m": 4000, "1h": 3000, "4h": 2000, "1d": 1600, "1w": 520}
BUCKET_MIN = {"5m": 5, "15m": 15, "1h": 60, "4h": 240}
FAST = int(os.environ.get("SMA_FAST", "38"))
SLOW = int(os.environ.get("SMA_SLOW", "80"))
RSI = int(os.environ.get("RSI_PERIOD", "21"))
INTRADAY_START = "2025-12-01"
DAILY_START = "2020-01-01"
CACHE = os.path.join(ROOT, "cache")
REFRESH = "--refresh" in sys.argv  # mit --refresh werden die Alpaca-Basisdaten neu geladen


def aggregate(df, key):
    out = df.assign(_key=key).groupby("_key", sort=True).agg(
        open=("open", "first"), high=("high", "max"), low=("low", "min"),
        close=("close", "last"), volume=("volume", "sum"),
    ).reset_index().rename(columns={"_key": "time"})
    return out[["time", "open", "high", "low", "close", "volume"]].reset_index(drop=True)


def regular_session(df):
    t = pd.to_datetime(df["time"], utc=True).dt.tz_convert(ET)
    mins = t.dt.hour * 60 + t.dt.minute
    mask = (t.dt.weekday < 5) & (mins >= 9 * 60 + 30) & (mins < 16 * 60)
    return df[mask].reset_index(drop=True)


def resample_intraday(df, tf):
    """Session-relative Buckets ab 09:30 ET (passt zu TradingView-Aktiencharts)."""
    t_et = pd.to_datetime(df["time"], utc=True).dt.tz_convert(ET)
    day = t_et.dt.date
    mins = (t_et.dt.hour * 60 + t_et.dt.minute) - (9 * 60 + 30)
    bucket = (mins // BUCKET_MIN[tf]) * BUCKET_MIN[tf]
    open_et = pd.to_datetime([f"{d} 09:30" for d in day]).tz_localize(ET)
    key = (open_et + pd.to_timedelta(bucket.values, unit="m")).tz_convert("UTC").strftime("%Y-%m-%dT%H:%M:%SZ")
    return aggregate(df, key)


def resample_weekly(df):
    t_et = pd.to_datetime(df["time"], utc=True).dt.tz_convert(ET)
    monday = [d - timedelta(days=d.weekday()) for d in t_et.dt.date]
    key = pd.to_datetime([f"{m} 00:00" for m in monday]).tz_localize(ET).tz_convert("UTC").strftime("%Y-%m-%dT%H:%M:%SZ")
    return aggregate(df, key)


def write_meta(df, symbol, tf, pages):
    os.makedirs(os.path.join(ROOT, "data"), exist_ok=True)
    df = df.dropna(subset=["open", "high", "low", "close"]).reset_index(drop=True)
    df.to_csv(os.path.join(ROOT, "data", "bars.csv"), index=False)
    suffix = " · reguläre Handelszeit" if tf in BUCKET_MIN else ""
    meta = {
        "provider": "alpaca-stock", "symbol": symbol, "timeframe": tf,
        "intervalMs": INTERVAL_MS[tf], "feed": "iex",
        "source": f"Alpaca IEX · {symbol} · {tf}{suffix}",
        "display": f"{symbol} · {tf} · Alpaca IEX", "bars": int(len(df)),
        "from": df.time.iloc[0], "to": df.time.iloc[-1],
        "lastClose": float(df.close.iloc[-1]), "pages": pages,
        "fast": FAST, "slow": SLOW, "rsi": RSI,
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
    }
    with open(os.path.join(ROOT, "data", "meta.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2, ensure_ascii=False)
    return meta


def build_dataset(df, symbol, tf, pages):
    meta = write_meta(df, symbol, tf, pages)
    pine_df = pd.read_csv(os.path.join(ROOT, "data", "bars.csv"))
    pine_df["time"] = pd.to_datetime(pine_df["time"], utc=True)
    os.makedirs(os.path.join(ROOT, "results", "sma_cross"), exist_ok=True)
    os.makedirs(os.path.join(ROOT, "results", "rsi21"), exist_ok=True)
    strat = (open(os.path.join(ROOT, "pine", "sma_cross.pine")).read()
             .replace("input.int(38,", f"input.int({FAST},")
             .replace("input.int(80,", f"input.int({SLOW},"))
    ind = open(os.path.join(ROOT, "pine", "rsi21.pine")).read().replace("ta.rsi(close, 21)", f"ta.rsi(close, {RSI})")
    r1 = ops.run(strat, pine_df, out_dir=os.path.join(ROOT, "results", "sma_cross"))
    r2 = ops.run(ind, pine_df, out_dir=os.path.join(ROOT, "results", "rsi21"))
    subprocess.run([sys.executable, os.path.join(ROOT, "build_data.py")], check=True,
                   stdout=subprocess.DEVNULL)
    p = r1.get("performance") or {}
    print(f"  {symbol:5s} {tf:4s}: {meta['bars']:5d} Bars · {p.get('total_closed_trades', 0):3d} Trades "
          f"· Netto {(p.get('net_profit') or 0):>10,.2f} ({(p.get('net_profit_percent') or 0):>7.2f} %)",
          flush=True)


def main():
    ds = os.path.join(ROOT, "site", "datasets")
    os.makedirs(ds, exist_ok=True)
    for f in os.listdir(ds):  # alte (EMA-)Datensätze entfernen
        if f.endswith((".js", ".json")):
            os.remove(os.path.join(ds, f))
    # alte results-Ordner aufräumen
    for d in ("ema_cross", "rsi", "sma_cross", "rsi21"):
        p = os.path.join(ROOT, "results", d)
        if os.path.isdir(p):
            for f in os.listdir(p):
                os.remove(os.path.join(p, f))

    os.makedirs(CACHE, exist_ok=True)
    default_intra = None
    default_symbol = None
    for symbol in SYMBOLS:
        print(f"== {symbol} ==", flush=True)
        ci = os.path.join(CACHE, f"{symbol}_5Min_{INTRADAY_START}.csv")
        cd = os.path.join(CACHE, f"{symbol}_1Day_{DAILY_START}.csv")
        if not REFRESH and os.path.exists(ci):
            intra = pd.read_csv(ci)
            info_i = {"pages": 0}
        else:
            intra, info_i = fetch_alpaca(symbol, "5Min", "stock", "iex", start=INTRADAY_START, max_bars=40_000)
            intra.to_csv(ci, index=False)
        intra = regular_session(intra)
        if not REFRESH and os.path.exists(cd):
            daily = pd.read_csv(cd)
            info_d = {"pages": 0}
        else:
            daily, info_d = fetch_alpaca(symbol, "1Day", "stock", "iex", start=DAILY_START, max_bars=5_000)
            daily.to_csv(cd, index=False)
        frames = {tf: resample_intraday(intra, tf).tail(CAPS[tf]).reset_index(drop=True) for tf in BUCKET_MIN}
        frames["1d"] = daily.tail(CAPS["1d"]).reset_index(drop=True)
        frames["1w"] = resample_weekly(daily).tail(CAPS["1w"]).reset_index(drop=True)
        if default_intra is None:
            default_intra = intra
            default_symbol = symbol
        for tf in TIMEFRAMES:
            build_dataset(frames[tf], symbol, tf, info_i["pages"] if tf in BUCKET_MIN else info_d["pages"])
    if default_intra is not None:
        # Standardansicht beim Öffnen der Seite: erstes konfiguriertes Symbol · 5m
        build_dataset(resample_intraday(default_intra, "5m").tail(CAPS["5m"]).reset_index(drop=True),
                      default_symbol, "5m", 0)
    print(f"FERTIG: {len(SYMBOLS) * len(TIMEFRAMES)} Datensätze in site/datasets/", flush=True)


if __name__ == "__main__":
    main()
