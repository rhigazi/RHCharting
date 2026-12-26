#!/usr/bin/env python3
"""Pine-Strategie-Loop (A3): Pine-Quelle für den aktiven Datensatz backtesten
und das Dataset des laufenden Charts aktualisieren.

Ablauf:
  1. Quelle nach ``pine/<name>.pine`` schreiben
  2. ``openpinescript`` für die Bars des Ziel-Datasets ausführen
     (Ergebnisse unter ``results/<name>/<datasetId>/``)
  3. ``site/datasets/<datasetId>.js`` mit Plots/Trades/Performance aktualisieren
  4. Browser über die Agent-Bridge neu laden (Zeichnungen/Workspace bleiben erhalten)
"""

from __future__ import annotations

import json
import os
import re
import shutil
import tempfile
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path

OHLCV = {"time", "open", "high", "low", "close", "volume"}
NAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$")
DATASET_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$")
MAX_SOURCE_BYTES = 1024 * 1024


class PineLoopError(Exception):
    def __init__(self, code, message, status=422):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status


def _now_iso():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _ms(iso):
    text = str(iso).replace("Z", "+00:00")
    dt = datetime.fromisoformat(text)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return int(dt.timestamp() * 1000)


def normalize_name(name):
    text = str(name or "").strip()
    if not NAME_RE.match(text):
        raise PineLoopError(
            "VALIDATION",
            "name muss mit Buchstabe/Zahl beginnen und darf nur Buchstaben, Zahlen, _ und - enthalten (max. 64)",
            400,
        )
    return text.lower()


def validate_dataset_id(dataset_id):
    text = str(dataset_id or "").strip()
    if not DATASET_RE.match(text):
        raise PineLoopError("VALIDATION", "Ungültige Dataset-ID", 400)
    return text


def _dataset_path(base_dir, dataset_id):
    return Path(base_dir) / "site" / "datasets" / f"{dataset_id}.js"


def read_dataset_payload(path):
    try:
        raw = Path(path).read_text(encoding="utf-8")
    except OSError:
        raise PineLoopError("DATASET_NOT_FOUND", "Dataset-Datei nicht gefunden", 404)
    marker = "window.LUMEN_PINE = "
    idx = raw.find(marker)
    if idx == -1:
        raise PineLoopError("DATASET_INVALID", "Dataset-Datei hat kein LUMEN_PINE-Payload", 422)
    text = raw[idx + len(marker):].strip()
    if text.endswith(";"):
        text = text[:-1]
    try:
        payload = json.loads(text)
    except Exception as exc:
        raise PineLoopError("DATASET_INVALID", f"Dataset-Payload nicht lesbar: {exc}", 422) from exc
    if not isinstance(payload, dict) or not isinstance(payload.get("bars"), list) or not isinstance(payload.get("meta"), dict):
        raise PineLoopError("DATASET_INVALID", "Dataset-Payload unvollständig (meta/bars fehlen)", 422)
    return payload


def _write_text_atomic(path, text, mode=None):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(f".{path.name}.{os.getpid()}.{uuid.uuid4().hex[:8]}.tmp")
    tmp.write_text(text, encoding="utf-8")
    if mode is not None:
        try:
            os.chmod(tmp, mode)
        except OSError:
            pass
    os.replace(tmp, path)


def write_dataset_payload(path, payload):
    blob = (
        "// Automatisch erzeugt von build_data.py – nicht von Hand editieren.\n"
        "window.LUMEN_PINE = "
        + json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
        + ";\n"
    )
    try:
        _write_text_atomic(path, blob)
    except OSError as exc:
        raise PineLoopError("DATASET_WRITE_ERROR", f"Dataset konnte nicht geschrieben werden: {exc}", 500) from exc


def _bars_dataframe(bars):
    import pandas as pd

    df = pd.DataFrame(bars)
    if not OHLCV.issubset(set(df.columns)):
        raise PineLoopError("DATASET_INVALID", "Bars haben nicht alle OHLCV-Spalten", 422)
    df = df[["time", "open", "high", "low", "close", "volume"]].copy()
    df["time"] = pd.to_datetime(df["time"], unit="ms", utc=True)
    return df


def run_openpinescript(source, df, out_dir):
    try:
        import openpinescript as ops
    except Exception as exc:  # pragma: no cover - Umgebung ohne Paket
        raise PineLoopError(
            "OPENPINESCRIPT_MISSING",
            "openpinescript ist nicht installiert (python3 check_openpinescript_version.py --install)",
            500,
        ) from exc
    try:
        result = ops.run(source, df, out_dir=str(out_dir))
    except Exception as exc:
        message = str(exc).strip() or exc.__class__.__name__
        if len(message) > 800:
            message = message[:800] + " …"
        raise PineLoopError("PINE_ERROR", message, 422) from exc
    if not (Path(out_dir) / "chart.csv").is_file():
        raise PineLoopError("PINE_ERROR", "openpinescript lieferte keine chart.csv", 422)
    return result if isinstance(result, dict) else {}


def _read_trades(trades_csv, interval_ms):
    import pandas as pd

    path = Path(trades_csv)
    if not path.is_file():
        return [], []
    try:
        frame = pd.read_csv(path)
    except pd.errors.EmptyDataError:
        return [], []
    if frame.empty:
        return [], []
    trades, wallet_trades = [], []
    intraday = int(interval_ms) < 86_400_000
    for row in frame.to_dict("records"):
        try:
            typ = str(row["Type"])
            tno = int(row["Trade #"])
            tms = _ms(str(row["Date/Time"]))
            price, qty, profit = float(row["Price"]), float(row["Contracts"]), float(row["Profit"])
        except (KeyError, TypeError, ValueError):
            continue
        is_entry = typ.lower().startswith("entry")
        wallet_trades.append({
            "time": tms,
            "side": "buy" if is_entry else "sell",
            "wallet": f"Pine #{tno} {'Entry' if is_entry else 'Exit'}",
            "walletId": f"pine-{tno}-{'in' if is_entry else 'out'}",
            "price": price,
            "amount": qty,
        })
        trades.append({
            "no": tno,
            "kind": "entry" if is_entry else "exit",
            "type": typ,
            "time": tms,
            "timeLabel": datetime.fromtimestamp(tms / 1000, tz=timezone.utc).strftime(
                "%Y-%m-%d %H:%M" if intraday else "%Y-%m-%d"
            ),
            "price": price,
            "qty": qty,
            "profit": profit,
            "profitPct": float(row.get("Profit %", 0) or 0),
            "cumProfit": float(row.get("Cum. Profit", 0) or 0),
        })
    return trades, wallet_trades


def build_updated_payload(base_payload, results_dir, name, dataset_id):
    """Erzeugt das neue Dataset-Payload aus Basis-Payload + Ergebnisordner."""
    import pandas as pd

    results_dir = Path(results_dir)
    bars = base_payload.get("bars") or []
    chart_path = results_dir / "chart.csv"
    try:
        chart = pd.read_csv(chart_path)
    except Exception as exc:
        raise PineLoopError("PINE_ERROR", f"chart.csv nicht lesbar: {exc}", 422) from exc
    if len(chart) != len(bars):
        raise PineLoopError(
            "PINE_ERROR",
            f"Zeilen zählen nicht überein: bars={len(bars)} chart={len(chart)}",
            422,
        )
    for i in (0, len(bars) // 2, len(bars) - 1):
        if len(bars) == 0:
            break
        try:
            if abs(_ms(chart["time"][i]) - int(bars[i]["time"])) > 1000:
                raise PineLoopError("PINE_ERROR", f"Zeit-Misalignment bei Bar {i}", 422)
        except (KeyError, TypeError, ValueError):
            continue

    plot_cols = [c for c in chart.columns if c not in OHLCV]
    plots = []
    for col_name in plot_cols:
        values = [None if pd.isna(v) else float(v) for v in chart[col_name]]
        plots.append({"label": str(col_name), "values": values})

    payload = json.loads(json.dumps(base_payload, ensure_ascii=False))
    meta = payload["meta"]
    meta["strategy"] = f"{name} (Pine Script v5)"
    meta["generatedAt"] = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    meta["agentStrategy"] = {"name": name, "plots": [p["label"] for p in plots], "datasetId": dataset_id}

    if plots:
        meta["smaLabels"] = [plots[0]["label"], plots[1]["label"] if len(plots) > 1 else plots[0]["label"]]
        payload["pineSma"] = {
            "fast": plots[0]["values"],
            "slow": plots[1]["values"] if len(plots) > 1 else [None] * len(bars),
        }
    if len(plots) > 2:
        payload["extraPlots"] = [
            {"key": f"plot{i + 3}", "label": p["label"], "values": p["values"]}
            for i, p in enumerate(plots[2:])
        ]
    else:
        payload.pop("extraPlots", None)

    interval_ms = int(meta.get("intervalMs", 0) or 0)
    trades, wallet_trades = _read_trades(results_dir / "trades.csv", interval_ms)
    payload["trades"] = trades
    payload["walletTrades"] = wallet_trades

    summary_path = results_dir / "summary.json"
    perf = {}
    if summary_path.is_file():
        try:
            perf = json.loads(summary_path.read_text(encoding="utf-8"))
        except Exception:
            perf = {}
    if not isinstance(perf, dict):
        perf = {}
    if bars:
        try:
            first_open = float(bars[0]["open"])
            last_close = float(bars[-1]["close"])
            if first_open:
                perf["buyAndHoldPercent"] = round((last_close / first_open - 1.0) * 100.0, 2)
        except (KeyError, TypeError, ValueError, ZeroDivisionError):
            pass
    payload["performance"] = perf
    return payload, {
        "plots": [p["label"] for p in plots],
        "trades": len(trades),
        "bars": len(bars),
        "performance": perf,
    }


def run_pine(base_dir, dataset_id, name, source, run_backtest=None):
    """Führt den Pine-Loop aus; ``run_backtest`` ist für Tests injizierbar."""
    base = Path(base_dir)
    dataset_id = validate_dataset_id(dataset_id)
    clean_name = normalize_name(name)
    if not isinstance(source, str) or not source.strip():
        raise PineLoopError("VALIDATION", "Pine-Quelle fehlt oder ist leer", 400)
    if len(source.encode("utf-8")) > MAX_SOURCE_BYTES:
        raise PineLoopError("VALIDATION", "Pine-Quelle ist zu groß (max. 1 MB)", 400)

    dataset_path = _dataset_path(base, dataset_id)
    if not dataset_path.is_file():
        raise PineLoopError("DATASET_NOT_FOUND", f"Dataset nicht gefunden: {dataset_id}", 404)
    base_payload = read_dataset_payload(dataset_path)
    bars = base_payload.get("bars") or []
    if not bars:
        raise PineLoopError("DATASET_INVALID", "Dataset enthält keine Bars", 422)
    df = _bars_dataframe(bars)

    pine_path = base / "pine" / f"{clean_name}.pine"
    _write_text_atomic(pine_path, source if source.endswith("\n") else source + "\n")

    results_root = base / "results" / clean_name / dataset_id
    results_root.parent.mkdir(parents=True, exist_ok=True)
    tmp_dir = Path(tempfile.mkdtemp(prefix=f".{dataset_id}.", dir=str(results_root.parent)))
    runner = run_backtest or run_openpinescript
    try:
        try:
            run_result = runner(source, df, tmp_dir)
        except PineLoopError:
            raise
        except Exception as exc:
            msg = str(exc).strip() or exc.__class__.__name__
            if len(msg) > 800:
                msg = msg[:800] + " …"
            raise PineLoopError("PINE_ERROR", msg, 422) from exc
        if not (tmp_dir / "chart.csv").is_file():
            raise PineLoopError("PINE_ERROR", "Backtest lieferte keine chart.csv", 422)
        updated_payload, info = build_updated_payload(base_payload, tmp_dir, clean_name, dataset_id)
        if results_root.exists():
            shutil.rmtree(results_root)
        os.replace(tmp_dir, results_root)
        tmp_dir = None
        # Metadaten aus run_result (falls summary fehlte) ergänzen
        if not info.get("performance") and isinstance(run_result, dict) and isinstance(run_result.get("performance"), dict):
            info["performance"] = run_result["performance"]
            updated_payload["performance"] = run_result["performance"]
        write_dataset_payload(dataset_path, updated_payload)
    finally:
        if tmp_dir is not None and tmp_dir.exists():
            shutil.rmtree(tmp_dir, ignore_errors=True)

    rel = lambda p: Path(p).relative_to(base).as_posix()
    return {
        "ok": True,
        "name": clean_name,
        "datasetId": dataset_id,
        "pinePath": rel(pine_path),
        "resultsDir": rel(results_root),
        "plots": info["plots"],
        "trades": info["trades"],
        "bars": info["bars"],
        "metrics": info["performance"],
    }
