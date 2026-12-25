#!/usr/bin/env python3
"""Lädt OHLCV-Bars für die Lumen × OpenPineScript-Oberfläche.

Unterstützte Quellen:
  alpaca-stock  : Alpaca Markets Aktien/ETF (AAPL, MSFT, SPY ...), 1Min–1Day, IEX/SIP, API-Key nötig
  alpaca-crypto : Alpaca Markets Krypto (BTC/USD ...), 1Min–1Day, in dieser Colab-VM auch ohne Key erreichbar
  alphavantage  : kostenloser Demo-Endpunkt (IBM, 5min, apikey=demo) – gut zum Testen ohne Keys
  kraken        : Krypto-Tageskerzen (XBTUSD, interval=1440), kein Key nötig

Ausgabe: data/bars.csv (time,open,high,low,close,volume) + data/meta.json
"""
import argparse
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

import pandas as pd

ROOT = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(ROOT, "data")
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/122 Safari/537.36"}

TIMEFRAMES = {
    "1Min": 60_000, "5Min": 300_000, "15Min": 900_000, "30Min": 1_800_000,
    "1Hour": 3_600_000, "1Day": 86_400_000,
}


def load_env_files():
    """Liest APCA_* auch aus lokalen .env-Dateien (falls nicht schon in ENV/Colab-Secrets)."""
    candidates = [
        os.path.join(ROOT, ".env"),
        "/tmp/opencode/alpaca.env",
        os.path.expanduser("~/.vibe-trading/.env"),
        "/content/prepareTraining/.env",
    ]
    for path in candidates:
        if not os.path.exists(path):
            continue
        with open(path, encoding="utf-8", errors="replace") as f:
            for line in f:
                m = re.match(r"^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$", line)
                if m and m.group(1) not in os.environ:
                    os.environ[m.group(1)] = m.group(2).strip().strip('"').strip("'")


def get_alpaca_keys():
    """Keys aus ENV, lokalen .env-Dateien oder Colab-Secrets (🔑-Symbol links)."""
    load_env_files()
    key = os.environ.get("APCA_API_KEY_ID")
    secret = os.environ.get("APCA_API_SECRET_KEY")
    try:
        from google.colab import userdata
        key = key or userdata.get("APCA_API_KEY_ID")
        secret = secret or userdata.get("APCA_API_SECRET_KEY")
    except Exception:
        pass
    return key, secret


def _get_json(url, headers=None, timeout=30):
    req = urllib.request.Request(url, headers={**UA, **(headers or {})})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        body = e.read(400).decode("utf-8", "replace")
        raise RuntimeError(f"HTTP {e.code} für {url.split('?')[0]}: {body}") from e


def _norm_time(t):
    if isinstance(t, (int, float)):
        return datetime.fromtimestamp(t, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    s = str(t).replace("Z", "+00:00")
    dt = datetime.fromisoformat(s)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _bars_frame(rows):
    df = pd.DataFrame([{
        "time": _norm_time(r["t"]),
        "open": float(r["o"]), "high": float(r["h"]),
        "low": float(r["l"]), "close": float(r["c"]),
        "volume": float(r.get("v") or 0.0),
    } for r in rows])
    return df.drop_duplicates("time").sort_values("time").reset_index(drop=True)


def fetch_alpaca(symbol, timeframe="5Min", asset="stock", feed="iex",
                 start=None, end=None, max_bars=5000, keys=None, api_base=None):
    """Alpaca Market Data API v2 (Aktien) bzw. v1beta3 (Krypto) mit Pagination."""
    if timeframe not in TIMEFRAMES:
        raise ValueError(f"timeframe muss einer von {list(TIMEFRAMES)} sein")
    key, secret = keys if keys is not None else get_alpaca_keys()
    base = (api_base or "https://data.alpaca.markets").rstrip("/")
    headers = {}
    if key and secret:
        headers = {"APCA-API-KEY-ID": key, "APCA-API-SECRET-KEY": secret}
    elif asset == "stock":
        raise RuntimeError(
            "Für Alpaca-Aktien (AAPL usw.) fehlen die API-Keys. "
            "In Colab links auf 🔑 -> APCA_API_KEY_ID und APCA_API_SECRET_KEY anlegen "
            "(kostenloser Paper-Account auf app.alpaca.markets), dann Zelle neu ausführen."
        )

    is_crypto = asset == "crypto"
    limit = 1000 if is_crypto or timeframe != "1Day" else 10000
    if not start and not end:
        start = (datetime.now(timezone.utc) - timedelta(days=365)).strftime("%Y-%m-%d")
    params = {"timeframe": timeframe, "limit": limit, "sort": "asc"}
    if start:
        params["start"] = start if str(start).endswith("Z") else str(start) + "T00:00:00Z"
    if end:
        params["end"] = end if str(end).endswith("Z") else str(end) + "T00:00:00Z"
    if not is_crypto:
        params["feed"] = feed

    all_rows = []
    page_token = None
    pages = 0
    while pages < 80 and len(all_rows) < max_bars:
        q = {**params}
        if page_token:
            q["page_token"] = page_token
        if is_crypto:
            url = f"{base}/v1beta3/crypto/us/bars?symbols={urllib.parse.quote(symbol)}&" + urllib.parse.urlencode(q)
        else:
            url = f"{base}/v2/stocks/{urllib.parse.quote(symbol)}/bars?" + urllib.parse.urlencode(q)
        d = _get_json(url, headers)
        rows = d.get("bars", {})
        if is_crypto:
            rows = rows.get(symbol, rows[next(iter(rows))]) if rows else []
        if not rows:
            break
        all_rows.extend(rows)
        pages += 1
        page_token = d.get("next_page_token")
        if not page_token:
            break

    df = _bars_frame(all_rows[:max_bars])
    label = "Alpaca " + ("Crypto" if is_crypto else ("IEX" if feed == "iex" else feed.upper()))
    return df, {
        "provider": "alpaca-crypto" if is_crypto else "alpaca-stock",
        "source": f"{label} · {symbol} · {timeframe}",
        "display": f"{symbol} · {timeframe} · Alpaca" + (" Crypto" if is_crypto else f" {feed.upper()}"),
        "feed": None if is_crypto else feed,
        "pages": pages,
    }


def fetch_alphavantage(symbol="IBM", interval="5min", apikey="demo"):
    """Kostenloser Demo-Endpunkt (nur IBM 5min mit apikey=demo) –OHNEN Key testbar."""
    q = urllib.parse.urlencode({
        "function": "TIME_SERIES_INTRADAY", "symbol": symbol,
        "interval": interval, "apikey": apikey, "outputsize": "full",
    })
    d = _get_json("https://www.alphavantage.co/query?" + q)
    key = f"Time Series ({interval})"
    if key not in d:
        raise RuntimeError(f"Alpha Vantage Antwort ohne '{key}': {str(d)[:250]}")
    rows = [{"t": _norm_time(t), "o": v["1. open"], "h": v["2. high"],
             "l": v["3. low"], "c": v["4. close"], "v": v["5. volume"]}
            for t, v in d[key].items()]
    df = _bars_frame(rows)
    return df, {
        "provider": "alphavantage",
        "source": f"Alpha Vantage Intraday {interval} · {symbol}",
        "display": f"{symbol} · {interval} · Alpha Vantage",
        "feed": None, "pages": 1,
    }


def fetch_kraken(pair="XBTUSD", interval=1440):
    d = _get_json(f"https://api.kraken.com/0/public/OHLC?pair={pair}&interval={interval}")
    if d.get("error"):
        raise RuntimeError(f"Kraken Fehler: {d['error']}")
    res = d["result"]
    key = next(k for k in res if k != "last")
    today = datetime.now(timezone.utc).date()
    rows = [{"t": int(r[0]), "o": r[1], "h": r[2], "l": r[3], "c": r[4], "v": r[6]}
            for r in res[key] if datetime.fromtimestamp(int(r[0]), tz=timezone.utc).date() < today]
    df = _bars_frame(rows)
    return df, {
        "provider": "kraken",
        "source": f"Kraken public OHLC ({pair}, interval={interval}) · abgeschlossene Kerzen",
        "display": "BTC/USD · 1D · Kraken",
        "feed": None, "pages": 1,
    }


def save(df, info, timeframe, symbol, fast=9, slow=21, rsi=14):
    os.makedirs(DATA, exist_ok=True)
    interval_ms = TIMEFRAMES.get(timeframe, 86_400_000)
    df = df.dropna(subset=["open", "high", "low", "close"]).reset_index(drop=True)
    if df.empty:
        raise RuntimeError("Keine Bars geladen – Symbol/Zeitraum/Keys prüfen")
    df.to_csv(os.path.join(DATA, "bars.csv"), index=False)
    meta = {
        "provider": info["provider"], "symbol": symbol, "timeframe": timeframe,
        "intervalMs": interval_ms, "feed": info.get("feed"), "source": info["source"],
        "display": info["display"], "bars": int(len(df)),
        "from": df.time.iloc[0], "to": df.time.iloc[-1],
        "lastClose": float(df.close.iloc[-1]),
        "pages": info.get("pages", 1),
        "fast": int(fast), "slow": int(slow), "rsi": int(rsi),
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
    }
    with open(os.path.join(DATA, "meta.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2, ensure_ascii=False)
    print(f"{meta['display']}: {len(df)} Bars · {meta['from']} → {meta['to']} "
          f"| letzter Close {meta['lastClose']:,.2f} | {meta['source']}")
    return meta


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--provider", default="alpaca-stock",
                    choices=["alpaca-stock", "alpaca-crypto", "alphavantage", "kraken"])
    ap.add_argument("--symbol", default="AAPL")
    ap.add_argument("--timeframe", default="5Min", choices=list(TIMEFRAMES))
    ap.add_argument("--feed", default="iex", choices=["iex", "sip"])
    ap.add_argument("--start", default=None)
    ap.add_argument("--end", default=None)
    ap.add_argument("--max-bars", type=int, default=3000)
    ap.add_argument("--fast", type=int, default=9)
    ap.add_argument("--slow", type=int, default=21)
    ap.add_argument("--rsi", type=int, default=14)
    ap.add_argument("--api-base", default=None, help="nur für lokale Tests")
    a = ap.parse_args()

    if a.provider == "alpaca-stock":
        df, info = fetch_alpaca(a.symbol, a.timeframe, "stock", a.feed, a.start, a.end,
                                a.max_bars, api_base=a.api_base)
    elif a.provider == "alpaca-crypto":
        df, info = fetch_alpaca(a.symbol, a.timeframe, "crypto", None, a.start, a.end,
                                a.max_bars, api_base=a.api_base)
    elif a.provider == "alphavantage":
        df, info = fetch_alphavantage(a.symbol, a.timeframe.lower())
    else:
        df, info = fetch_kraken(a.symbol, int(a.timeframe) if a.timeframe.isdigit() else 1440)
    save(df, info, a.timeframe, a.symbol, a.fast, a.slow, a.rsi)


if __name__ == "__main__":
    main()
