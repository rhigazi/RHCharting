#!/usr/bin/env python3
"""Inkrementeller OHLCV-Datenabruf + Dataset-Rebuild für die RHCharting-Oberfläche.

- Konfiguration (Ticker-Liste, Timeframes, Feed, Startdaten) in config/data.json
- Rohdaten-Cache in cache/<SYMBOL>_5Min_<start>.csv und cache/<SYMBOL>_1Day_<start>.csv
  (wird von batch_stocks.py gelesen und nach GitHub synchronisiert)
- Abruf inkrementell: vorhandene Cache-Dateien werden gelesen, nur Bars ab dem letzten
  Zeitstempel (bzw. komplett ab Start, wenn die Datei fehlt) bei Alpaca geholt und gemerged.
- Nach dem Abruf werden die Datasets über batch_stocks.py für die konfigurierten
  Symbole/Timeframes neu gebaut.
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import threading
from datetime import datetime, timezone

import pandas as pd

from fetch_data import fetch_alpaca, get_alpaca_keys

ROOT = os.path.dirname(os.path.abspath(__file__))
CACHE_DIR = os.path.join(ROOT, "cache")
CONFIG_DIR = os.path.join(ROOT, "config")
CONFIG_PATH = os.path.join(CONFIG_DIR, "data.json")
ALLOWED_TIMEFRAMES = ["5m", "15m", "1h", "4h", "1d", "1w"]
DEFAULT_SYMBOLS = ["GOOG", "AAPL", "AMZN", "JPM", "SPCX", "NVDA", "MSFT"]
DEFAULT_CONFIG = {
    "symbols": list(DEFAULT_SYMBOLS),
    "timeframes": list(ALLOWED_TIMEFRAMES),
    "feed": "iex",
    "intraday_start": "2025-12-01",
    "daily_start": "2020-01-01",
}
SYMBOL_RE = re.compile(r"^[A-Z][A-Z0-9.\-]{0,9}$")
MAX_SYMBOLS = 50

JOB_LOCK = threading.RLock()
JOB = {
    "state": "idle",  # idle | running | success | error
    "message": "",
    "error": None,
    "startedAt": None,
    "finishedAt": None,
    "progress": [],
    "summary": None,
    "log": [],
}


def now_iso():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _log(line):
    stamp = datetime.now(timezone.utc).strftime("%H:%M:%S")
    with JOB_LOCK:
        JOB["log"].append(f"[{stamp}] {line}")
        if len(JOB["log"]) > 500:
            JOB["log"] = JOB["log"][-500:]


def _set_job(**kwargs):
    with JOB_LOCK:
        JOB.update(kwargs)


def job_snapshot():
    with JOB_LOCK:
        snap = json.loads(json.dumps(JOB))
    snap["log"] = snap["log"][-120:]
    return snap


def clean_symbol(value):
    s = str(value or "").strip().upper()
    return s if SYMBOL_RE.fullmatch(s) else None


def normalize_config(data, base=None):
    base = base if isinstance(base, dict) else {}
    if not isinstance(data, dict):
        data = {}
    raw_symbols = data.get("symbols", base.get("symbols", DEFAULT_CONFIG["symbols"]))
    symbols, seen = [], set()
    if isinstance(raw_symbols, list):
        for item in raw_symbols[:MAX_SYMBOLS * 2]:
            s = clean_symbol(item)
            if s and s not in seen:
                seen.add(s)
                symbols.append(s)
    raw_tfs = data.get("timeframes", base.get("timeframes", DEFAULT_CONFIG["timeframes"]))
    if isinstance(raw_tfs, str):
        raw_tfs = [x.strip() for x in raw_tfs.split(",")]
    tfs = [tf for tf in ALLOWED_TIMEFRAMES if isinstance(raw_tfs, list) and tf in raw_tfs]
    feed = str(data.get("feed", base.get("feed", "iex")) or "iex").lower()
    if feed not in ("iex", "sip"):
        feed = "iex"
    intraday_start = str(data.get("intraday_start", base.get("intraday_start", DEFAULT_CONFIG["intraday_start"])) or DEFAULT_CONFIG["intraday_start"])
    daily_start = str(data.get("daily_start", base.get("daily_start", DEFAULT_CONFIG["daily_start"])) or DEFAULT_CONFIG["daily_start"])
    return {
        "symbols": symbols,
        "timeframes": tfs,
        "feed": feed,
        "intraday_start": intraday_start,
        "daily_start": daily_start,
    }


def load_config():
    if os.path.exists(CONFIG_PATH):
        try:
            with open(CONFIG_PATH, encoding="utf-8") as f:
                return normalize_config(json.load(f), DEFAULT_CONFIG)
        except Exception:
            pass
    return normalize_config({}, DEFAULT_CONFIG)


def save_config(data):
    cur = load_config()
    cfg = normalize_config(data, cur)
    if not cfg["symbols"]:
        raise ValueError("Mindestens ein gültiges Ticker-Symbol erforderlich (z. B. AAPL, MSFT, NVDA).")
    if not cfg["timeframes"]:
        raise ValueError("Mindestens ein Timeframe erforderlich.")
    os.makedirs(CONFIG_DIR, exist_ok=True)
    tmp = CONFIG_PATH + f".{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(cfg, f, ensure_ascii=False, indent=2)
        f.write("\n")
    os.replace(tmp, CONFIG_PATH)
    return cfg


def intraday_cache_path(symbol, cfg):
    return os.path.join(CACHE_DIR, f"{symbol}_5Min_{cfg['intraday_start']}.csv")


def daily_cache_path(symbol, cfg):
    return os.path.join(CACHE_DIR, f"{symbol}_1Day_{cfg['daily_start']}.csv")


def _cache_stat(path):
    if not os.path.exists(path):
        return {"exists": False, "bars": 0, "last": None, "sizeBytes": 0}
    bars, last = 0, None
    try:
        size = os.path.getsize(path)
        with open(path, encoding="utf-8", errors="replace") as f:
            header = f.readline()
            for line in f:
                if line.strip():
                    bars += 1
                    last = line.split(",", 1)[0]
    except Exception:
        size = 0
    return {"exists": True, "bars": bars, "last": last, "sizeBytes": size}


def cache_summary(cfg=None):
    cfg = cfg or load_config()
    out = []
    for sym in cfg["symbols"]:
        out.append({
            "symbol": sym,
            "intraday": _cache_stat(intraday_cache_path(sym, cfg)),
            "daily": _cache_stat(daily_cache_path(sym, cfg)),
        })
    return out


def _update_cache(symbol, kind, cfg, keys, force=False):
    if kind == "intraday":
        path = intraday_cache_path(symbol, cfg)
        tf, start_cfg, max_bars = "5Min", cfg["intraday_start"], 40_000
    else:
        path = daily_cache_path(symbol, cfg)
        tf, start_cfg, max_bars = "1Day", cfg["daily_start"], 5_000
    old = None
    if os.path.exists(path) and not force:
        try:
            old = pd.read_csv(path)
        except Exception:
            old = None
    if old is None or old.empty:
        old = pd.DataFrame(columns=["time", "open", "high", "low", "close", "volume"])
    start_arg = start_cfg if (force or old.empty) else str(old["time"].max())
    new, info = fetch_alpaca(symbol, tf, "stock", cfg.get("feed", "iex"),
                             start=start_arg, max_bars=max_bars, keys=keys)
    new = new.dropna(subset=["open", "high", "low", "close"])
    before = len(old)
    if new is not None and not new.empty:
        merged = pd.concat([old, new], ignore_index=True)
        merged = merged.drop_duplicates("time", keep="last").sort_values("time").reset_index(drop=True)
    else:
        merged = old.sort_values("time").reset_index(drop=True)
    added = max(0, len(merged) - before)
    if before == 0 and len(merged) == 0:
        raise RuntimeError("keine Bars erhalten – Symbol/Zeitraum/Keys prüfen")
    changed = added > 0 or (len(new) > 0 and not merged.equals(old))
    if changed:
        os.makedirs(CACHE_DIR, exist_ok=True)
        tmp = path + f".{os.getpid()}.tmp"
        merged[["time", "open", "high", "low", "close", "volume"]].to_csv(tmp, index=False)
        os.replace(tmp, path)
    return {
        "path": path, "added": added, "total": len(merged), "changed": changed,
        "last": str(merged["time"].max()) if len(merged) else None, "pages": info.get("pages", 0),
    }


def start_fetch(symbols=None, timeframes=None, force=False, on_complete=None):
    with JOB_LOCK:
        if JOB["state"] == "running":
            return False, job_snapshot()
    cfg = load_config()
    if symbols is not None or timeframes is not None:
        cfg = normalize_config({"symbols": symbols if symbols is not None else cfg["symbols"],
                                "timeframes": timeframes if timeframes is not None else cfg["timeframes"]}, cfg)
    if not cfg["symbols"]:
        raise ValueError("Keine Ticker konfiguriert.")
    if not cfg["timeframes"]:
        raise ValueError("Keine Timeframes konfiguriert.")
    if symbols is not None or timeframes is not None:
        cfg = save_config(cfg)
    with JOB_LOCK:
        JOB.clear()
        JOB.update({
            "state": "running", "message": "Starte Datenabruf …", "error": None,
            "startedAt": now_iso(), "finishedAt": None,
            "progress": [{"symbol": s, "status": "pending", "detail": ""} for s in cfg["symbols"]],
            "summary": None, "log": [],
        })
    thread = threading.Thread(target=_run_job, args=(cfg, bool(force), on_complete), name="rhcharting-data-fetch", daemon=True)
    thread.start()
    return True, job_snapshot()


def _run_job(cfg, force, on_complete):
    symbols, timeframes = cfg["symbols"], cfg["timeframes"]
    try:
        _log(f"Starte inkrementellen Datenabruf: {len(symbols)} Symbole ({', '.join(symbols)}), Timeframes: {', '.join(timeframes)}")
        try:
            keys = get_alpaca_keys()
        except Exception as e:
            keys = (None, None)
            _log(f"Key-Abruf-Warnung: {e}")
        if not keys or not keys[0] or not keys[1]:
            raise RuntimeError("Alpaca API-Keys fehlen (APCA_API_KEY_ID / APCA_API_SECRET_KEY in ENV, .env oder Colab-Secrets).")
        progress, total_added, errors = [], 0, []
        for idx, sym in enumerate(symbols):
            entry = {"symbol": sym, "status": "running", "detail": "lade 5Min + 1Day …"}
            progress.append(entry)
            _set_job(progress=[dict(p) for p in progress], message=f"[{idx + 1}/{len(symbols)}] {sym}: lade Daten …")
            try:
                ires = _update_cache(sym, "intraday", cfg, keys, force=force)
                dres = _update_cache(sym, "daily", cfg, keys, force=force)
                detail = f"5Min +{ires['added']} Bars ({ires['total']} gesamt) · 1Day +{dres['added']} Bars ({dres['total']} gesamt)"
                entry.update(status="ok", detail=detail)
                total_added += ires["added"] + dres["added"]
                _log(f"{sym}: {detail}")
            except Exception as e:
                msg = str(e)[:240].replace("\n", " ")
                entry.update(status="error", detail=msg)
                errors.append(sym)
                _log(f"FEHLER {sym}: {msg}")
            _set_job(progress=[dict(p) for p in progress])
        if len(errors) == len(symbols):
            raise RuntimeError(f"Alle Symbole fehlgeschlagen: {progress[0]['detail'] if progress else 'unbekannter Fehler'}")
        ok_symbols = [s for s in symbols if s not in errors]
        _set_job(message="Baue Datasets & Backtests (batch_stocks.py) …")
        _log("Starte batch_stocks.py …")
        env = os.environ.copy()
        env["STOCKS_SYMBOLS"] = ",".join(ok_symbols)
        env["STOCKS_TIMEFRAMES"] = ",".join(timeframes)
        env.pop("STOCKS_REFRESH", None)
        r = subprocess.run([sys.executable, os.path.join(ROOT, "batch_stocks.py")], cwd=ROOT, env=env,
                           capture_output=True, text=True, timeout=1800)
        for line in (r.stdout or "").splitlines():
            if line.strip():
                _log(line.strip())
        if r.returncode != 0:
            tail = " | ".join((r.stderr or r.stdout or "").strip().splitlines()[-5:])
            raise RuntimeError("batch_stocks.py fehlgeschlagen: " + tail[:420])
        summary = {
            "symbols": symbols, "rebuiltSymbols": ok_symbols, "timeframes": timeframes,
            "addedBars": total_added, "errors": errors, "progress": progress, "gitSync": None,
        }
        _set_job(summary=summary, message="Synchronisiere Daten nach GitHub …")
        if callable(on_complete):
            try:
                sync_res = on_complete(summary)
            except Exception as e:
                sync_res = {"ok": False, "message": str(e)}
            summary["gitSync"] = sync_res
            _set_job(summary=summary)
            if sync_res.get("ok"):
                _log("Git-Sync: " + str(sync_res.get("message") or "ok"))
            else:
                _log("Git-Sync fehlgeschlagen: " + str(sync_res.get("message") or "unbekannt"))
        msg = f"Fertig: {total_added} neue Bars · {len(ok_symbols)}/{len(symbols)} Symbole · {len(timeframes)} Timeframes"
        _set_job(state="success", message=msg, finishedAt=now_iso())
        _log(msg)
    except Exception as e:
        msg = str(e)
        _log("ABBRUCH: " + msg)
        _set_job(state="error", error=msg, message="Datenabruf fehlgeschlagen", finishedAt=now_iso())
