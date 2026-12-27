#!/usr/bin/env python3
"""Strategie-Vergleich und Parameter-Sweep (A7).

Erzeugt aus einer Pine-Quelle und einem Parameter-Grid begrenzte Varianten,
führt sie über den bestehenden Pine-Loop (openpinescript) gegen den aktiven
Datensatz aus, aggregiert Kennzahlen aus summary.json/trades.csv und lädt
die beste Variante verlustfrei (Workspace-State bleibt unberührt) in den Chart.
"""

from __future__ import annotations

import itertools
import json
import math
import os
import re
import shutil
import tempfile
from datetime import datetime, timezone
from pathlib import Path

import pine_loop

MAX_RUNS = 30
PARAM_KEY_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]{0,63}$")
VARIANT_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$")
INPUT_RE = re.compile(
    r"^(?P<prefix>\s*(?P<var>[A-Za-z_][A-Za-z0-9_]*)\s*=\s*)"
    r"input\.(?P<kind>int|float|bool|string|source)\s*\((?P<args>.*)\)(?P<suffix>\s*(?://.*)?)$"
)
PLACEHOLDER_RE = re.compile(r"\{\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}\}")


class PineSweepError(Exception):
    def __init__(self, code, message, status=422):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status


def _validate_dataset(dataset_id):
    try:
        return pine_loop.validate_dataset_id(dataset_id)
    except pine_loop.PineLoopError as exc:
        raise PineSweepError(exc.code, exc.message, exc.status) from exc


def _validate_name(name):
    try:
        return pine_loop.normalize_name(name)
    except pine_loop.PineLoopError as exc:
        raise PineSweepError(exc.code, exc.message, exc.status) from exc


def _format_param_value(value, kind="auto"):
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, (int, float)):
        number = float(value)
        if not math.isfinite(number):
            raise PineSweepError("VALIDATION", "Parameter müssen endliche Zahlen sein", 400)
        if kind == "int" or (kind == "auto" and isinstance(value, int)):
            if not number.is_integer():
                raise PineSweepError("VALIDATION", "input.int erwartet ganzzahlige Werte", 400)
            return str(int(number))
        text = repr(float(number))
        return text[:-2] if text.endswith(".0") else text
    if isinstance(value, str):
        escaped = value.replace("\\", "\\\\").replace('"', '\\"').replace("\n", " ")
        return f'"{escaped[:200]}"'
    raise PineSweepError("VALIDATION", "Parameterwerte müssen Zahl, Wahrheitswert oder Text sein", 400)


def _validate_param_value(key, value):
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        if not math.isfinite(float(value)):
            raise PineSweepError("VALIDATION", f"Parameter '{key}' muss endlich sein", 400)
        return value
    if isinstance(value, str):
        if len(value) > 200:
            raise PineSweepError("VALIDATION", f"Parameter '{key}' ist zu lang (max. 200)", 400)
        return value
    raise PineSweepError("VALIDATION", f"Parameter '{key}' hat einen ungültigen Wert", 400)


def validate_grid(grid, max_runs=MAX_RUNS):
    if not isinstance(grid, dict) or not grid:
        raise PineSweepError("VALIDATION", "grid muss ein nicht leeres JSON-Objekt sein", 400)
    try:
        max_runs = int(max_runs)
    except (TypeError, ValueError):
        raise PineSweepError("VALIDATION", "max_runs muss eine ganze Zahl sein", 400)
    if max_runs < 1 or max_runs > MAX_RUNS:
        raise PineSweepError("VALIDATION", f"max_runs muss zwischen 1 und {MAX_RUNS} liegen", 400)
    clean = {}
    for key in sorted(grid):
        if not isinstance(key, str) or not PARAM_KEY_RE.match(key):
            raise PineSweepError("VALIDATION", f"ungültiger Parametername: {key!r}", 400)
        values = grid[key]
        if not isinstance(values, list) or not values:
            raise PineSweepError("VALIDATION", f"Parameter '{key}' braucht eine nicht leere Werteliste", 400)
        if len(values) > max_runs:
            raise PineSweepError("VALIDATION", f"Parameter '{key}' hat zu viele Werte (max. {max_runs})", 400)
        clean[key] = [_validate_param_value(key, v) for v in values]
    total = 1
    for values in clean.values():
        total *= len(values)
    if total == 0:
        raise PineSweepError("VALIDATION", "grid erzeugt keine Varianten", 400)
    if total > max_runs:
        raise PineSweepError(
            "VALIDATION",
            f"grid erzeugt {total} Varianten, erlaubt sind maximal {max_runs} Läufe",
            400,
        )
    return clean, total


def _apply_input_source(source, key, value):
    """Ersetzt den Default eines passenden input.*()-Aufrufs (Variable oder Titel)."""
    lines = source.splitlines(keepends=True)
    applied = False
    changed = []
    for line in lines:
        raw = line.rstrip("\r\n")
        ending = line[len(raw):]
        m = INPUT_RE.match(raw)
        if not m or applied:
            changed.append(line)
            continue
        var = m.group("var")
        args = m.group("args")
        title_match = re.search(r'"([^"]*)"', args)
        title = title_match.group(1) if title_match else ""
        kw = key.lower()
        if not (
            kw == var.lower()
            or kw == title.lower()
            or re.search(r"(^|[^a-z0-9])" + re.escape(kw) + r"([^a-z0-9]|$)", title.lower())
        ):
            changed.append(line)
            continue
        kind = m.group("kind")
        if isinstance(value, bool) and kind != "bool":
            raise PineSweepError("VALIDATION", f"Parameter '{key}' braucht einen {kind}-Wert", 400)
        if not isinstance(value, bool) and kind == "bool":
            raise PineSweepError("VALIDATION", f"Parameter '{key}' braucht einen bool-Wert", 400)
        if kind in ("int", "float") and isinstance(value, (bool, str)):
            raise PineSweepError("VALIDATION", f"Parameter '{key}' braucht einen Zahlenwert", 400)
        if kind == "int" and isinstance(value, float) and not value.is_integer():
            raise PineSweepError("VALIDATION", f"Parameter '{key}' braucht einen ganzzahligen Wert", 400)
        formatted = _format_param_value(value, kind)
        # Erstes Argument (Default) ersetzen; Titel/übrige Args bleiben erhalten.
        first, sep, rest = args.partition(",")
        new_args = formatted + (sep + rest if sep else "")
        new_line = m.group("prefix") + f"input.{kind}({new_args})" + m.group("suffix") + ending
        changed.append(new_line)
        applied = True
    return "".join(changed), applied


def apply_params(source, params):
    """Wendet Parameter auf Pine-Code an: {{platzhalter}} oder input.*()-Defaults."""
    out = source
    remaining = dict(params)
    used_placeholders = set()

    def repl(match):
        key = match.group(1)
        if key in remaining:
            used_placeholders.add(key)
            return _format_param_value(remaining[key])
        return match.group(0)

    out = PLACEHOLDER_RE.sub(repl, out)
    for key in used_placeholders:
        remaining.pop(key, None)
    for key in sorted(remaining):
        out, applied = _apply_input_source(out, key, remaining[key])
        if not applied:
            raise PineSweepError(
                "VALIDATION",
                f"Parameter '{key}' passt zu keinem input-Default oder Platzhalter in der Pine-Quelle",
                400,
            )
    return out


def _slug(value):
    text = str(value)
    if isinstance(value, bool):
        text = "true" if value else "false"
    return re.sub(r"[^A-Za-z0-9_-]+", "_", text).strip("_")[:40] or "v"


def generate_variants(source, grid, max_runs=MAX_RUNS):
    if not isinstance(source, str) or not source.strip():
        raise PineSweepError("VALIDATION", "Pine-Quelle fehlt oder ist leer", 400)
    if len(source.encode("utf-8")) > pine_loop.MAX_SOURCE_BYTES:
        raise PineSweepError("VALIDATION", "Pine-Quelle ist zu groß (max. 1 MB)", 400)
    clean, _total = validate_grid(grid, max_runs)
    keys = list(clean.keys())
    variants = []
    for index, combo in enumerate(itertools.product(*(clean[k] for k in keys)), start=1):
        params = dict(zip(keys, combo))
        slug = "_".join(f"{k}-{_slug(params[k])}" for k in keys)
        variant_id = f"{index:02d}_{slug}"[:120]
        label = ", ".join(f"{k}={params[k]}" for k in keys)
        variants.append({
            "id": variant_id,
            "label": label,
            "params": params,
            "source": apply_params(source, params),
        })
    return variants


def _metrics_from_payload(updated_payload, info):
    perf = updated_payload.get("performance") if isinstance(updated_payload.get("performance"), dict) else {}
    trades = updated_payload.get("trades") if isinstance(updated_payload.get("trades"), list) else []
    closed = sum(1 for t in trades if isinstance(t, dict) and t.get("kind") == "exit")

    def pick(*keys):
        for key in keys:
            if key in perf and isinstance(perf[key], (int, float)) and math.isfinite(float(perf[key])):
                return perf[key]
        return None

    return {
        "netProfit": pick("net_profit"),
        "netProfitPercent": pick("net_profit_percent"),
        "maxDrawdownPercent": pick("max_drawdown_percent"),
        "totalTrades": pick("total_closed_trades") if pick("total_closed_trades") is not None else closed,
        "winRate": pick("win_rate"),
        "profitFactor": pick("profit_factor"),
        "buyAndHoldPercent": pick("buyAndHoldPercent"),
        "trades": closed,
        "bars": info.get("bars", 0),
        "plots": info.get("plots", []),
    }


def _sort_value(row, key):
    value = (row.get("metrics") or {}).get(key)
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(float(value)):
        return float("-inf")
    return float(value)


def render_markdown(result):
    rows = result.get("rows") or []
    errors = result.get("errors") or []
    lines = [
        f"# Sweep: {result.get('name')} · {result.get('datasetId')}",
        "",
        f"- Läufe: {result.get('runs')} · erfolgreich: {result.get('succeeded')} · fehlgeschlagen: {result.get('failed')}",
        f"- Sortierung: {result.get('sortBy', 'netProfitPercent')} absteigend",
        "",
        "| # | Variante | Parameter | Netto % | Netto | Max DD % | Trades | Winrate % | PF |",
        "|---|---|---|---|---|---|---|---|---|",
    ]
    for i, row in enumerate(rows, start=1):
        m = row.get("metrics") or {}

        def f(key):
            v = m.get(key)
            if isinstance(v, (int, float)) and not isinstance(v, bool):
                return f"{v:.2f}"
            return "–"
        lines.append(
            f"| {i} | {row.get('variantId')} | {row.get('label')} | {f('netProfitPercent')} | "
            f"{f('netProfit')} | {f('maxDrawdownPercent')} | {f('totalTrades')} | "
            f"{f('winRate')} | {f('profitFactor')} |"
        )
    if not rows:
        lines.append("| – | keine erfolgreichen Läufe | – | – | – | – | – | – | – |")
    if errors:
        lines.append("")
        lines.append("## Fehler")
        for err in errors:
            lines.append(f"- {err.get('variantId')} ({err.get('label')}): {err.get('error', {}).get('code')} – "
                         f"{err.get('error', {}).get('message')}")
    best = result.get("best")
    if best:
        lines.append("")
        lines.append(f"**Beste Variante:** {best.get('variantId')} ({best.get('label')})")
    return "\n".join(lines) + "\n"


def run_sweep(base_dir, dataset_id, name, source, grid, *, max_runs=MAX_RUNS,
              run_backtest=None, sort_by="netProfitPercent"):
    """Führt begrenzte Variantenläufe aus. Fehler einzelner Läufe brechen nicht ab."""
    base = Path(base_dir)
    dataset_id = _validate_dataset(dataset_id)
    clean_name = _validate_name(name)
    dataset_path = pine_loop._dataset_path(base, dataset_id)
    if not dataset_path.is_file():
        raise PineSweepError("DATASET_NOT_FOUND", f"Dataset nicht gefunden: {dataset_id}", 404)
    try:
        base_payload = pine_loop.read_dataset_payload(dataset_path)
    except pine_loop.PineLoopError as exc:
        raise PineSweepError(exc.code, exc.message, exc.status) from exc
    bars = base_payload.get("bars") or []
    if not bars:
        raise PineSweepError("DATASET_INVALID", "Dataset enthält keine Bars", 422)
    variants = generate_variants(source, grid, max_runs=max_runs)
    try:
        df = pine_loop._bars_dataframe(bars)
    except pine_loop.PineLoopError as exc:
        raise PineSweepError(exc.code, exc.message, exc.status) from exc

    base_source = source if source.endswith("\n") else source + "\n"
    pine_loop._write_text_atomic(base / "pine" / f"{clean_name}.pine", base_source)
    sweep_root = base / "results" / "sweeps" / clean_name / dataset_id
    sweep_root.mkdir(parents=True, exist_ok=True)
    runner = run_backtest or pine_loop.run_openpinescript
    rows, errors = [], []

    for variant in variants:
        tmp_dir = Path(tempfile.mkdtemp(prefix=f".{variant['id']}.", dir=str(sweep_root)))
        try:
            try:
                runner(variant["source"], df, tmp_dir)
            except pine_loop.PineLoopError:
                raise
            except Exception as exc:
                message = str(exc).strip() or exc.__class__.__name__
                raise pine_loop.PineLoopError("PINE_ERROR", message[:800], 422) from exc
            if not (tmp_dir / "chart.csv").is_file():
                raise pine_loop.PineLoopError("PINE_ERROR", "Backtest lieferte keine chart.csv", 422)
            updated_payload, info = pine_loop.build_updated_payload(
                base_payload, tmp_dir, clean_name, dataset_id
            )
            metrics = _metrics_from_payload(updated_payload, info)
            target = sweep_root / variant["id"]
            if target.exists():
                shutil.rmtree(target)
            (tmp_dir / "variant.json").write_text(
                json.dumps({"id": variant["id"], "label": variant["label"], "params": variant["params"]},
                           ensure_ascii=False, indent=2) + "\n",
                encoding="utf-8",
            )
            os.replace(tmp_dir, target)
            tmp_dir = None
            rows.append({
                "variantId": variant["id"],
                "label": variant["label"],
                "params": variant["params"],
                "ok": True,
                "metrics": metrics,
                "resultsDir": target.relative_to(base).as_posix(),
            })
        except Exception as exc:
            code = getattr(exc, "code", "PINE_ERROR")
            message = getattr(exc, "message", str(exc)) or exc.__class__.__name__
            errors.append({
                "variantId": variant["id"],
                "label": variant["label"],
                "params": variant["params"],
                "ok": False,
                "error": {"code": code, "message": message[:800]},
            })
        finally:
            if tmp_dir is not None and tmp_dir.exists():
                shutil.rmtree(tmp_dir, ignore_errors=True)

    rows.sort(key=lambda r: (-_sort_value(r, sort_by), r["variantId"]))
    result = {
        "ok": True,
        "name": clean_name,
        "datasetId": dataset_id,
        "resultDir": sweep_root.relative_to(base).as_posix(),
        "runs": len(variants),
        "succeeded": len(rows),
        "failed": len(errors),
        "sortBy": sort_by,
        "rows": rows,
        "errors": errors,
        "best": rows[0] if rows else None,
    }
    result["markdown"] = render_markdown(result)
    comparison = {k: v for k, v in result.items() if k != "markdown"}
    pine_loop._write_text_atomic(
        sweep_root / "comparison.json",
        json.dumps(comparison, ensure_ascii=False, indent=2) + "\n",
    )
    pine_loop._write_text_atomic(sweep_root / "comparison.md", result["markdown"])
    return result


def load_variant(base_dir, dataset_id, name, variant_id):
    """Spielt die Ergebnisse einer Sweep-Variante in das aktive Dataset ein."""
    base = Path(base_dir)
    dataset_id = _validate_dataset(dataset_id)
    clean_name = _validate_name(name)
    variant_id = str(variant_id or "").strip()
    if not VARIANT_RE.match(variant_id):
        raise PineSweepError("VALIDATION", "Ungültige Variant-ID", 400)
    dataset_path = pine_loop._dataset_path(base, dataset_id)
    if not dataset_path.is_file():
        raise PineSweepError("DATASET_NOT_FOUND", f"Dataset nicht gefunden: {dataset_id}", 404)
    results_dir = base / "results" / "sweeps" / clean_name / dataset_id / variant_id
    if not (results_dir / "chart.csv").is_file():
        raise PineSweepError("VARIANT_NOT_FOUND", f"Sweep-Variante nicht gefunden: {variant_id}", 404)
    try:
        base_payload = pine_loop.read_dataset_payload(dataset_path)
        updated_payload, info = pine_loop.build_updated_payload(
            base_payload, results_dir, clean_name, dataset_id
        )
    except pine_loop.PineLoopError as exc:
        raise PineSweepError(exc.code, exc.message, exc.status) from exc
    meta = updated_payload.setdefault("meta", {})
    meta["strategy"] = f"{clean_name} [{variant_id}] (Pine Script v5)"
    if isinstance(meta.get("agentStrategy"), dict):
        meta["agentStrategy"]["variantId"] = variant_id
        meta["agentStrategy"]["name"] = clean_name
    meta["generatedAt"] = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    try:
        pine_loop.write_dataset_payload(dataset_path, updated_payload)
    except pine_loop.PineLoopError as exc:
        raise PineSweepError(exc.code, exc.message, exc.status) from exc
    return {
        "ok": True,
        "name": clean_name,
        "variantId": variant_id,
        "datasetId": dataset_id,
        "resultsDir": results_dir.relative_to(base).as_posix(),
        "plots": info["plots"],
        "trades": info["trades"],
        "bars": info["bars"],
        "metrics": info["performance"],
    }
