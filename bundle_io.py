#!/usr/bin/env python3
"""RHCharting Bundle v1 – Import/Validierung für externe Visualisierungs-Bundles.

Vertrag: docs/rhcharting-bundle-v1.md
Ein Bundle ist eine JSON-Datei (oder ZIP mit bundle.json), die OHLCV-Bars und optional
Indikator-/Signalreihen, Trades, Metriken und Notizen enthält. Der Import erzeugt
site/datasets/<id>.js + aktualisiert site/datasets/manifest.json, sodass der Datensatz
im Datensatz-Umschalter erscheint (?set=<id>).

Nutzung:
    python3 bundle_io.py validate <bundle.json|.zip>
    python3 bundle_io.py import   <bundle.json|.zip> [--id ID] [--site site]
"""
from __future__ import annotations

import argparse
import json
import math
import os
import re
import sys
import tempfile
import zipfile
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.abspath(__file__))
DEFAULT_SITE = os.path.join(ROOT, "site")
BUNDLE_SCHEMA = "rhcharting.bundle"
BUNDLE_VERSION = 1
MAX_BARS = 200_000
MAX_INDICATORS = 50
MAX_OUTPUTS_PER_INDICATOR = 12
MAX_TRADES = 20_000
MAX_METRICS = 30

TIMEFRAME_MS = {
    "1m": 60_000, "3m": 180_000, "5m": 300_000, "15m": 900_000, "30m": 1_800_000,
    "1h": 3_600_000, "2h": 7_200_000, "4h": 14_400_000, "1d": 86_400_000, "1w": 604_800_000,
}
TF_ALIASES = {
    "1min": "1m", "3min": "3m", "5min": "5m", "15min": "15m", "30min": "30m",
    "1hour": "1h", "2hour": "2h", "4hour": "4h", "1day": "1d", "1week": "1w",
    "1d": "1d", "1w": "1w", "1h": "1h", "4h": "4h", "15m": "15m", "5m": "5m",
}
TF_ORDER = {"1m": -2, "3m": -1, "5m": 0, "15m": 1, "30m": 2, "1h": 3, "2h": 4, "4h": 5, "1d": 6, "1w": 7}
DEFAULT_COLORS = ["#60a5fa", "#f59e0b", "#34d399", "#f472b6", "#a78bfa", "#f87171", "#facc15", "#22d3ee"]
OUTPUT_STYLES = {"line", "histogram", "area", "band"}
ID_RE = re.compile(r"^[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}$")
IND_ID_RE = re.compile(r"^[A-Za-z][A-Za-z0-9_.-]{1,40}$")
KEY_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]{0,40}$")


def _err(msg):
    raise ValueError(msg)


def _num(value, field, allow_none=False):
    if value is None:
        if allow_none:
            return None
        _err(f"{field}: Zahl erforderlich")
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        _err(f"{field}: ungültige Zahl {value!r}")
    v = float(value)
    if not math.isfinite(v):
        _err(f"{field}: nicht endlich")
    return v


def parse_time(value, field="time"):
    """Akzeptiert Unix-Millisekunden, Unix-Sekunden (Zahl < 1e11), ISO-8601-Strings oder datetime."""
    if isinstance(value, datetime):
        dt = value if value.tzinfo else value.replace(tzinfo=timezone.utc)
        return int(dt.timestamp() * 1000)
    if isinstance(value, bool):
        _err(f"{field}: ungültiger Zeitwert {value!r}")
    if isinstance(value, (int, float)):
        v = float(value)
        if not math.isfinite(v) or v <= 0:
            _err(f"{field}: ungültiger Zeitwert {value!r}")
        if v >= 1e14:  # Mikrosekunden
            v = v / 1000.0
        elif v < 1e11:  # Sekunden
            v = v * 1000.0
        return int(round(v))
    if isinstance(value, str):
        s = value.strip()
        if not s:
            _err(f"{field}: leerer Zeitwert")
        if re.fullmatch(r"-?\d+(\.\d+)?", s):
            return parse_time(float(s), field)
        try:
            dt = datetime.fromisoformat(s.replace("Z", "+00:00"))
        except ValueError:
            _err(f"{field}: ungültiger ISO-Zeitwert {value!r}")
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return int(dt.timestamp() * 1000)
    _err(f"{field}: ungültiger Zeitwert {value!r}")


def _iso(ms):
    return datetime.fromtimestamp(ms / 1000.0, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _normalize_timeframe(tf):
    if not isinstance(tf, str) or not tf.strip():
        return None
    key = tf.strip().lower().replace(" ", "")
    return TF_ALIASES.get(key, TF_ALIASES.get(key.replace("_", ""), key))


def _slug(text):
    s = re.sub(r"[^a-z0-9_-]+", "-", str(text).lower()).strip("-")
    return re.sub(r"-{2,}", "-", s)


def normalize_bars(raw):
    if not isinstance(raw, list) or not raw:
        _err("bars: nichtleere Liste erforderlich")
    if len(raw) > MAX_BARS:
        _err(f"bars: zu viele Bars ({len(raw)} > {MAX_BARS})")
    out = []
    for i, b in enumerate(raw):
        if not isinstance(b, dict):
            _err(f"bars[{i}]: Objekt erforderlich")
        t = parse_time(b.get("time", b.get("t")), f"bars[{i}].time")
        o = _num(b.get("open", b.get("o")), f"bars[{i}].open")
        h = _num(b.get("high", b.get("h")), f"bars[{i}].high")
        lo = _num(b.get("low", b.get("l")), f"bars[{i}].low")
        c = _num(b.get("close", b.get("c")), f"bars[{i}].close")
        v = _num(b.get("volume", b.get("v", 0)), f"bars[{i}].volume")
        if min(o, h, lo, c) <= 0:
            _err(f"bars[{i}]: Preise müssen > 0 sein")
        if v < 0:
            _err(f"bars[{i}]: Volumen darf nicht negativ sein")
        if h < lo or h < max(o, c) - 1e-9 or lo > min(o, c) + 1e-9:
            _err(f"bars[{i}]: inkonsistentes OHLC (high/low)")
        out.append({"time": t, "open": o, "high": h, "low": lo, "close": c, "volume": v})
    out.sort(key=lambda x: x["time"])
    dedup = []
    for b in out:
        if dedup and dedup[-1]["time"] == b["time"]:
            dedup[-1] = b
        else:
            dedup.append(b)
    return dedup


def normalize_indicators(raw, n_bars):
    if raw is None:
        return []
    if not isinstance(raw, list):
        _err("indicators: Liste erforderlich")
    if len(raw) > MAX_INDICATORS:
        _err(f"indicators: zu viele ({len(raw)} > {MAX_INDICATORS})")
    seen = set()
    out = []
    for i, ind in enumerate(raw):
        prefix = f"indicators[{i}]"
        if not isinstance(ind, dict):
            _err(f"{prefix}: Objekt erforderlich")
        ind_id = str(ind.get("id", "")).strip()
        if not IND_ID_RE.fullmatch(ind_id):
            _err(f"{prefix}.id: ungültig (erlaubt: Buchstabe, dann Buchstaben/Zahlen/_.-, 2–41 Zeichen)")
        if ind_id.lower() in seen:
            _err(f"{prefix}.id: doppelte ID {ind_id!r}")
        seen.add(ind_id.lower())
        name = str(ind.get("name") or ind_id).strip()
        pane = ind.get("pane", "overlay")
        if pane not in ("overlay", "separate"):
            _err(f"{prefix}.pane: 'overlay' oder 'separate' erforderlich")
        outputs_raw = ind.get("outputs")
        if not isinstance(outputs_raw, list) or not outputs_raw:
            _err(f"{prefix}.outputs: nichtleere Liste erforderlich")
        if len(outputs_raw) > MAX_OUTPUTS_PER_INDICATOR:
            _err(f"{prefix}.outputs: zu viele Outputs")
        outputs, keys = [], set()
        for j, o in enumerate(outputs_raw):
            op = f"{prefix}.outputs[{j}]"
            if not isinstance(o, dict):
                _err(f"{op}: Objekt erforderlich")
            key = str(o.get("key", "")).strip()
            if not KEY_RE.fullmatch(key):
                _err(f"{op}.key: ungültig (erlaubt: Buchstabe/_ , dann Buchstaben/Zahlen/_)")
            if key in keys:
                _err(f"{op}.key: doppelt ({key!r})")
            keys.add(key)
            values = o.get("values")
            if not isinstance(values, list):
                _err(f"{op}.values: Liste erforderlich")
            if len(values) != n_bars:
                _err(f"{op}.values: Länge {len(values)} != bars ({n_bars})")
            clean_vals = []
            for k, v in enumerate(values):
                if v is None:
                    clean_vals.append(None)
                    continue
                if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(float(v)):
                    _err(f"{op}.values[{k}]: Zahl oder null erforderlich")
                clean_vals.append(float(v))
            style = o.get("style", "line")
            if style not in OUTPUT_STYLES:
                _err(f"{op}.style: einer von {sorted(OUTPUT_STYLES)} erforderlich")
            color = o.get("color") or DEFAULT_COLORS[j % len(DEFAULT_COLORS)]
            if not isinstance(color, str):
                _err(f"{op}.color: String erforderlich")
            outputs.append({
                "key": key,
                "label": str(o.get("label") or key),
                "style": style,
                "color": color,
                "values": clean_vals,
            })
        precision = ind.get("precision", 2)
        if isinstance(precision, bool) or not isinstance(precision, int) or not (0 <= precision <= 12):
            _err(f"{prefix}.precision: Ganzzahl 0–12 erforderlich")
        entry = {
            "id": ind_id,
            "name": name,
            "shortName": str(ind.get("shortName") or ind.get("short_name") or name),
            "pane": pane,
            "precision": precision,
            "outputs": outputs,
        }
        if ind.get("category"):
            entry["category"] = str(ind["category"])
        if ind.get("description"):
            entry["description"] = str(ind["description"])
        if ind.get("levels") is not None:
            levels = []
            if not isinstance(ind["levels"], list):
                _err(f"{prefix}.levels: Liste erforderlich")
            for k, lv in enumerate(ind["levels"]):
                if not isinstance(lv, dict):
                    _err(f"{prefix}.levels[{k}]: Objekt erforderlich")
                levels.append({
                    "value": _num(lv.get("value"), f"{prefix}.levels[{k}].value"),
                    "label": str(lv.get("label", lv.get("value"))),
                })
            entry["levels"] = levels
        if ind.get("range") is not None:
            r = ind["range"]
            if not isinstance(r, dict):
                _err(f"{prefix}.range: {{min,max}} erforderlich")
            entry["range"] = {"min": _num(r.get("min"), f"{prefix}.range.min"),
                              "max": _num(r.get("max"), f"{prefix}.range.max")}
        out.append(entry)
    return out


def normalize_trades(raw):
    if raw is None:
        return []
    if not isinstance(raw, list):
        _err("trades: Liste erforderlich")
    if len(raw) > MAX_TRADES:
        _err(f"trades: zu viele ({len(raw)} > {MAX_TRADES})")
    out = []
    for i, t in enumerate(raw):
        prefix = f"trades[{i}]"
        if not isinstance(t, dict):
            _err(f"{prefix}: Objekt erforderlich")
        side_raw = str(t.get("side", "long")).strip().lower()
        if side_raw in ("long", "buy", "1", "+1"):
            side, direction = "long", 1.0
        elif side_raw in ("short", "sell", "-1"):
            side, direction = "short", -1.0
        else:
            _err(f"{prefix}.side: 'long' oder 'short' erforderlich")
        et_raw = t.get("entry_time", t.get("entryTime", t.get("time")))
        ep_raw = t.get("entry_price", t.get("entryPrice", t.get("price")))
        if et_raw is None or ep_raw is None:
            _err(f"{prefix}: entry_time und entry_price (oder time/price) erforderlich")
        et = parse_time(et_raw, f"{prefix}.entry_time")
        ep = _num(ep_raw, f"{prefix}.entry_price")
        if ep <= 0:
            _err(f"{prefix}.entry_price: muss > 0 sein")
        xt_raw = t.get("exit_time", t.get("exitTime"))
        xp_raw = t.get("exit_price", t.get("exitPrice"))
        xt = parse_time(xt_raw, f"{prefix}.exit_time") if xt_raw is not None else None
        xp = _num(xp_raw, f"{prefix}.exit_price") if xp_raw is not None else None
        if xp is not None and xp <= 0:
            _err(f"{prefix}.exit_price: muss > 0 sein")
        if xt is not None and xt < et:
            _err(f"{prefix}.exit_time darf nicht vor entry_time liegen")
        qty = _num(t.get("qty", t.get("quantity", 1.0)), f"{prefix}.qty")
        if qty <= 0:
            _err(f"{prefix}.qty: muss > 0 sein")
        pnl_raw = t.get("pnl", t.get("profit"))
        pnl = _num(pnl_raw, f"{prefix}.pnl") if pnl_raw is not None else None
        if pnl is None and xp is not None:
            pnl = (xp - ep) * qty * direction
        pct_raw = t.get("pnl_pct", t.get("pnlPct", t.get("profit_pct")))
        pnl_pct = _num(pct_raw, f"{prefix}.pnl_pct") if pct_raw is not None else None
        if pnl_pct is None and xp is not None:
            pnl_pct = (xp / ep - 1.0) * 100.0 * direction
        out.append({
            "no": str(t.get("id", t.get("no", i + 1))),
            "side": side,
            "entryTime": et,
            "entryPrice": ep,
            "exitTime": xt,
            "exitPrice": xp,
            "qty": qty,
            "pnl": pnl,
            "pnlPct": pnl_pct,
        })
    out.sort(key=lambda x: (x["entryTime"], x["no"]))
    return out


def normalize_metrics(raw):
    if raw is None:
        return []
    if not isinstance(raw, list):
        _err("metrics: Liste erforderlich")
    if len(raw) > MAX_METRICS:
        _err(f"metrics: zu viele ({len(raw)} > {MAX_METRICS})")
    out = []
    for i, m in enumerate(raw):
        if not isinstance(m, dict):
            _err(f"metrics[{i}]: Objekt erforderlich")
        label = m.get("label")
        if not label:
            _err(f"metrics[{i}].label: erforderlich")
        value = m.get("value")
        if value is not None and not isinstance(value, (int, float, str)):
            _err(f"metrics[{i}].value: Zahl oder String erforderlich")
        tone = str(m.get("tone", "") or "")
        if tone not in ("", "up", "down", "muted"):
            _err(f"metrics[{i}].tone: '', 'up', 'down' oder 'muted'")
        item = {"label": str(label), "value": value}
        if m.get("key"):
            item["key"] = str(m["key"])
        if m.get("display") is not None:
            item["display"] = str(m["display"])
        if (m.get("sub") is not None):
            item["sub"] = str(m["sub"])
        if m.get("format") is not None:
            fmt = str(m["format"]).lower()
            if fmt not in ("usd", "pct", "number", "raw"):
                _err(f"metrics[{i}].format: 'usd', 'pct', 'number' oder 'raw'")
            item["format"] = fmt
        if m.get("unit") is not None:
            item["unit"] = str(m["unit"])
        if tone:
            item["tone"] = tone
        out.append(item)
    return out


def normalize_bundle(bundle, id_override=None, default_provider="bundle"):
    if not isinstance(bundle, dict):
        _err("Bundle muss ein JSON-Objekt sein")
    schema = bundle.get("schema", BUNDLE_SCHEMA)
    if schema != BUNDLE_SCHEMA:
        _err(f"Unbekanntes Schema {schema!r} (erwartet {BUNDLE_SCHEMA!r})")
    version = bundle.get("schema_version", bundle.get("version"))
    if version != BUNDLE_VERSION:
        _err(f"Nicht unterstützte schema_version {version!r} (unterstützt: {BUNDLE_VERSION})")

    bars = normalize_bars(bundle.get("bars"))
    n_bars = len(bars)
    indicators = normalize_indicators(bundle.get("indicators"), n_bars)
    trades = normalize_trades(bundle.get("trades"))
    metrics = normalize_metrics(bundle.get("metrics"))

    symbol = str(bundle.get("symbol") or "").strip()
    if not symbol:
        _err("symbol: erforderlich")
    provider = str(bundle.get("provider") or default_provider or "bundle").strip()
    tf = _normalize_timeframe(bundle.get("timeframe"))
    interval_ms = bundle.get("interval_ms", bundle.get("intervalMs"))
    if interval_ms is not None:
        interval_ms = int(_num(interval_ms, "interval_ms"))
        if interval_ms <= 0:
            _err("interval_ms: muss > 0 sein")
    if not tf and interval_ms:
        tf = next((k for k, v in TIMEFRAME_MS.items() if v == interval_ms), None)
    if not tf:
        _err("timeframe: erforderlich (z. B. '1h', '15m', '1d') oder interval_ms angeben")
    if interval_ms is None:
        if tf not in TIMEFRAME_MS:
            _err(f"timeframe: unbekanntes Timeframe {tf!r}; bitte interval_ms angeben")
        interval_ms = TIMEFRAME_MS[tf]
    tf = _normalize_timeframe(tf) or tf

    extra = bundle.get("meta") if isinstance(bundle.get("meta"), dict) else {}
    title = str(extra.get("title") or bundle.get("title") or f"{symbol} · {tf} · {provider}")
    source = str(extra.get("source") or bundle.get("source") or provider)
    strategy = str(extra.get("strategy") or bundle.get("strategy") or title)
    engine = str(extra.get("engine") or bundle.get("engine") or "RHCharting Bundle Import v1")
    generated_at = str(extra.get("generatedAt") or bundle.get("created_at") or bundle.get("createdAt")
                       or datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"))
    notes = bundle.get("notes", extra.get("notes", ""))
    notes = "" if notes is None else str(notes)

    ident = id_override or bundle.get("id")
    if ident is not None:
        ident = _slug(ident)
        if not ID_RE.fullmatch(ident):
            _err("id: ungültig (erlaubt: a-z, 0-9, _, -; max. 100 Zeichen)")
    else:
        ident = _slug(f"{provider}_{symbol}_{tf}")
    if not ident:
        _err("id konnte nicht abgeleitet werden")

    payload = {
        "schema": "rhcharting.dataset.v1",
        "meta": {
            "title": title,
            "symbol": title,
            "short": symbol,
            "timeframe": tf,
            "intervalMs": int(interval_ms),
            "provider": provider,
            "bars": n_bars,
            "from": bars[0]["time"],
            "to": bars[-1]["time"],
            "strategy": strategy,
            "source": source,
            "engine": engine,
            "generatedAt": generated_at,
            "levels": [],
            "smaLabels": [],
            "rsiLabel": "",
            "bundleSchema": "rhcharting.bundle.v1",
        },
        "bars": bars,
        "indicators": indicators,
        "tradeList": trades,
        "metrics": metrics,
        "notes": notes,
        "pineSma": None,
        "pineRsi": None,
        "trades": [],
        "walletTrades": [],
        "performance": None,
    }
    entry = {
        "id": ident,
        "symbol": symbol,
        "timeframe": tf,
        "provider": provider,
        "label": title,
        "source": source,
        "bars": n_bars,
        "from": _iso(bars[0]["time"]),
        "to": _iso(bars[-1]["time"]),
        "generatedAt": generated_at,
        "kind": "bundle",
    }
    return payload, entry


def load_bundle_file(path):
    """Lädt Bundle aus .json oder .zip (bundle.json oder einzige JSON-Datei im Archiv)."""
    path = os.fspath(path)
    if path.lower().endswith(".zip"):
        with zipfile.ZipFile(path) as zf:
            names = [n for n in zf.namelist() if not n.endswith("/") and not os.path.basename(n).startswith(".")]
            target = None
            for candidate in ("bundle.json", "manifest.json"):
                match = next((n for n in names if n == candidate or n.endswith("/" + candidate)), None)
                if match:
                    target = match
                    break
            if target is None:
                jsons = [n for n in names if n.lower().endswith(".json")]
                if len(jsons) == 1:
                    target = jsons[0]
                else:
                    _err("ZIP: bundle.json oder genau eine JSON-Datei erforderlich")
            if zf.getinfo(target).file_size > 64 * 1024 * 1024:
                _err("Bundle in ZIP ist zu groß (>64 MB)")
            raw = zf.read(target).decode("utf-8")
    else:
        if os.path.getsize(path) > 64 * 1024 * 1024:
            _err("Bundle-Datei ist zu groß (>64 MB)")
        with open(path, encoding="utf-8") as f:
            raw = f.read()
    try:
        return json.loads(raw)
    except Exception as e:
        _err(f"Ungültiges JSON: {e}")


def write_dataset(bundle, site_dir=None, id_override=None):
    site_dir = os.fspath(site_dir or DEFAULT_SITE)
    payload, entry = normalize_bundle(bundle, id_override=id_override)
    ident = entry["id"]
    ds_dir = os.path.join(site_dir, "datasets")
    os.makedirs(ds_dir, exist_ok=True)
    blob = ("// Importiert via RHCharting Bundle v1 – automatisch erzeugt, nicht von Hand editieren.\n"
            "window.LUMEN_PINE = " + json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + ";\n")
    target = os.path.join(ds_dir, ident + ".js")
    fd, tmp = tempfile.mkstemp(prefix=ident + ".", suffix=".tmp", dir=ds_dir)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(blob)
        os.chmod(tmp, 0o644)
        os.replace(tmp, target)
    finally:
        if os.path.exists(tmp):
            try:
                os.remove(tmp)
            except OSError:
                pass
    manifest_path = os.path.join(ds_dir, "manifest.json")
    manifest = []
    if os.path.exists(manifest_path):
        try:
            with open(manifest_path, encoding="utf-8") as f:
                manifest = json.load(f)
            if not isinstance(manifest, list):
                manifest = []
        except Exception:
            manifest = []
    manifest = [m for m in manifest if isinstance(m, dict) and m.get("id") != ident]
    manifest.append(entry)
    manifest.sort(key=lambda e: (str(e.get("symbol", "")), TF_ORDER.get(_normalize_timeframe(e.get("timeframe", "")) or str(e.get("timeframe", "")), 99),
                                 str(e.get("provider", "")), str(e.get("id", ""))))
    fd, tmp = tempfile.mkstemp(prefix="manifest.", suffix=".tmp", dir=ds_dir)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(manifest, f, indent=2, ensure_ascii=False)
            f.write("\n")
        os.replace(tmp, manifest_path)
    finally:
        if os.path.exists(tmp):
            try:
                os.remove(tmp)
            except OSError:
                pass
    return {"id": ident, "entry": entry, "url": "/?set=" + ident, "bytes": len(blob.encode("utf-8"))}


def main(argv=None):
    ap = argparse.ArgumentParser(description="RHCharting Bundle v1 – Validierung/Import")
    sub = ap.add_subparsers(dest="cmd", required=True)
    for name in ("validate", "import"):
        p = sub.add_parser(name)
        p.add_argument("file", help="Bundle-JSON oder ZIP mit bundle.json")
        if name == "import":
            p.add_argument("--id", default=None, help="Dataset-ID überschreiben")
            p.add_argument("--site", default=None, help="site-Verzeichnis (Default: ./site)")
    args = ap.parse_args(argv)
    try:
        bundle = load_bundle_file(args.file)
        if args.cmd == "validate":
            payload, entry = normalize_bundle(bundle, id_override=getattr(args, "id", None))
            print(json.dumps({"ok": True, "id": entry["id"], "symbol": entry["symbol"], "timeframe": entry["timeframe"],
                              "bars": entry["bars"], "indicators": len(payload["indicators"]),
                              "trades": len(payload["tradeList"]), "metrics": len(payload["metrics"])}, ensure_ascii=False))
        else:
            res = write_dataset(bundle, site_dir=args.site, id_override=args.id)
            print(json.dumps({"ok": True, **res}, ensure_ascii=False))
    except Exception as e:
        print(json.dumps({"ok": False, "error": str(e)}, ensure_ascii=False), file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
