#!/usr/bin/env python3
"""chartctl – CLI für die RHCharting Agent-Bridge.

Sendet validierte Befehle an den laufenden Chart-Browser (über serve.py) und
gibt das Ergebnis als JSON aus. Token kommt aus RH_AGENT_TOKEN oder der Datei
.rhcharting/agent_token (von serve.py automatisch erzeugt).

Beispiele:
  python3 tools/chartctl.py status
  python3 tools/chartctl.py state
  python3 tools/chartctl.py shot --out /tmp/opencode/chart-last.png
  python3 tools/chartctl.py range --bars 120
  python3 tools/chartctl.py draw horizontal --point 1766700000000:212.5
  python3 tools/chartctl.py indicator add PINE_RSI21
  python3 tools/chartctl.py plugin plugins.list
  python3 tools/chartctl.py plugin volumeProfile.add --args '{"profile":{"t1":1766700000000,"t2":1766790000000}}'
  python3 tools/chartctl.py plugin rsiLines.setLevels --args '{"high":70,"low":30}'
"""

from __future__ import annotations

import argparse
import json
import math
import os
import shutil
import sys
import urllib.error
import urllib.parse
import urllib.request

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOKEN_FILE_DEFAULT = os.path.join(BASE_DIR, ".rhcharting", "agent_token")


class CliError(Exception):
    pass


def default_url():
    env = os.environ.get("RH_AGENT_URL", "").strip()
    if env:
        return env.rstrip("/")
    port = os.environ.get("LUMEN_PINE_PORT", "8765")
    return f"http://127.0.0.1:{port}"


def read_token(args):
    if args.token:
        return args.token.strip()
    env_token = os.environ.get("RH_AGENT_TOKEN", "").strip()
    if env_token:
        return env_token
    path = args.token_file or os.environ.get("RH_AGENT_TOKEN_FILE") or TOKEN_FILE_DEFAULT
    try:
        with open(path, encoding="utf-8") as f:
            return f.read().strip()
    except OSError as exc:
        raise CliError(f"Token-Datei nicht lesbar: {path} ({exc})") from exc


def request_json(args, method, path, payload=None, timeout=None):
    url = args.url.rstrip("/") + path
    headers = {"Accept": "application/json"}
    token = read_token(args) if not args.no_auth else ""
    if token:
        headers["X-Agent-Token"] = token
    data = None
    if payload is not None:
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    wait = (timeout if timeout is not None else args.timeout) + 10.0
    try:
        with urllib.request.urlopen(req, timeout=wait) as resp:
            raw = resp.read()
            return resp.status, json.loads(raw.decode("utf-8") or "{}")
    except urllib.error.HTTPError as exc:
        raw = exc.read()
        try:
            body = json.loads(raw.decode("utf-8"))
        except Exception:
            body = {"ok": False, "error": {"code": "HTTP_ERROR", "message": raw.decode("utf-8", "replace")[:500]}}
        return exc.code, body
    except urllib.error.URLError as exc:
        raise CliError(f"Verbindung zu {args.url} fehlgeschlagen: {exc.reason}") from exc
    except TimeoutError as exc:
        raise CliError("Zeitüberschreitung bei der HTTP-Anfrage") from exc


def request_raw(args, method, path, timeout=None):
    """Wie request_json, liefert aber (status, bytes, content_type)."""
    url = args.url.rstrip("/") + path
    headers = {"Accept": "application/json, text/markdown"}
    token = read_token(args) if not args.no_auth else ""
    if token:
        headers["X-Agent-Token"] = token
    req = urllib.request.Request(url, headers=headers, method=method)
    wait = (timeout if timeout is not None else args.timeout) + 10.0
    try:
        with urllib.request.urlopen(req, timeout=wait) as resp:
            return resp.status, resp.read(), resp.headers.get("Content-Type", "")
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read(), exc.headers.get("Content-Type", "")
    except urllib.error.URLError as exc:
        raise CliError(f"Verbindung zu {args.url} fehlgeschlagen: {exc.reason}") from exc
    except TimeoutError as exc:
        raise CliError("Zeitüberschreitung bei der HTTP-Anfrage") from exc


def emit(obj):
    print(json.dumps(obj, ensure_ascii=False, indent=2))


def fail(message, code=1):
    print(json.dumps({"ok": False, "error": {"code": "CLI_ERROR", "message": message}}, ensure_ascii=False, indent=2))
    return code


def parse_json_object(text, what):
    try:
        value = json.loads(text)
    except Exception as exc:
        raise CliError(f"{what} ist kein gültiges JSON: {exc}") from exc
    if not isinstance(value, dict):
        raise CliError(f"{what} muss ein JSON-Objekt sein")
    return value


def parse_number(text, what):
    try:
        value = float(text)
    except ValueError as exc:
        raise CliError(f"{what} ist keine Zahl: {text}") from exc
    if not math.isfinite(value):
        raise CliError(f"{what} muss eine endliche Zahl sein")
    return value


def parse_point(text):
    sep = ":" if ":" in text else ","
    parts = text.split(sep)
    if len(parts) != 2:
        raise CliError(f"Punkt muss als TIME:PRICE angegeben werden: {text}")
    time_ms = parse_number(parts[0].strip(), "time")
    price = parse_number(parts[1].strip(), "price")
    if time_ms <= 0:
        raise CliError("time muss > 0 sein")
    return [time_ms, price]


def send_command(args, command):
    status, body = request_json(
        args,
        "POST",
        "/api/agent/command",
        {
            "command": command,
            "timeout": args.timeout,
            "dataset": args.dataset or None,
            "confirm": bool(getattr(args, "confirm", False)),
        },
    )
    if not isinstance(body, dict):
        return fail("Unerwartete Antwort vom Server", 1), None
    if body.get("ok") is True and isinstance(body.get("result"), dict):
        result = body["result"]
        if result.get("ok") is not True:
            emit(result)
            return 1, None
        return 0, result.get("data")
    emit(body)
    return 1, None


def cmd_status(args):
    if args.simple:
        status, body = request_json(args, "GET", "/api/agent/status")
    else:
        status, body = request_json(args, "GET", "/api/agent/status")
    emit(body)
    return 0 if status == 200 and body.get("ok") else 1


def cmd_config(args):
    status, body = request_json(args, "GET", "/api/agent/config")
    emit(body)
    return 0 if status == 200 and body.get("ok") else 1


def cmd_command(args):
    command = parse_json_object(args.json, "--json")
    rc, data = send_command(args, command)
    if rc == 0:
        emit(data)
    return rc


def cmd_state(args):
    rc, data = send_command(args, {"cmd": "getState"})
    if rc == 0:
        emit(data)
    return rc


def cmd_commands(args):
    rc, data = send_command(args, {"cmd": "listCommands"})
    if rc == 0:
        emit(data)
    return rc


def cmd_shot(args):
    shot_type = args.type
    if shot_type in ("png", "jpeg", "webp"):
        shot_type = "image/" + shot_type
    command = {"cmd": "screenshot", "type": shot_type}
    if args.quality is not None:
        command["quality"] = args.quality
    rc, data = send_command(args, command)
    if rc != 0:
        return rc
    if isinstance(data, dict) and data.get("path") and args.out:
        try:
            os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
            shutil.copyfile(data["path"], args.out)
        except OSError as exc:
            return fail(f"Screenshot konnte nicht nach {args.out} kopiert werden: {exc}", 1)
        data = {**data, "path": os.path.abspath(args.out)}
    emit(data)
    return 0


def cmd_range(args):
    has_bars = args.bars is not None
    has_from = args.from_ms is not None or args.to_ms is not None
    if has_bars == has_from:
        raise CliError("Entweder --bars [--end] oder --from-ms/--to-ms angeben")
    if has_bars:
        if args.bars < 1:
            raise CliError("--bars muss >= 1 sein")
        command = {"cmd": "setRange", "bars": args.bars}
        if args.end is not None:
            command["end"] = args.end
    else:
        if args.from_ms is None or args.to_ms is None:
            raise CliError("--from-ms und --to-ms müssen gemeinsam angegeben werden")
        command = {"cmd": "setRange", "from": args.from_ms, "to": args.to_ms}
    rc, data = send_command(args, command)
    if rc == 0:
        emit(data)
    return rc


def cmd_draw(args):
    kind = args.kind or "horizontal"
    points = [parse_point(p) for p in (args.point or [])]
    if kind == "horizontal":
        if len(points) != 1:
            raise CliError("horizontal braucht genau einen --point TIME:PRICE")
    elif len(points) != 2:
        raise CliError(f"{kind} braucht genau zwei --point TIME:PRICE")
    command = {"cmd": "drawLine", "kind": kind, "points": points}
    if args.color:
        command["color"] = args.color
    if args.style:
        command["style"] = args.style
    rc, data = send_command(args, command)
    if rc == 0:
        emit(data)
    return rc


def cmd_indicator(args):
    if args.action == "add":
        command = {"cmd": "addIndicator", "id": args.indicator_id}
        if args.params:
            command["params"] = parse_json_object(args.params, "--params")
        rc, data = send_command(args, command)
    elif args.action == "remove":
        rc, data = send_command(args, {"cmd": "removeIndicator", "key": args.key})
    elif args.action == "update":
        if not args.params:
            raise CliError("update braucht --params JSON")
        command = {"cmd": "updateIndicator", "key": args.key,
                   "params": parse_json_object(args.params, "--params")}
        rc, data = send_command(args, command)
    else:  # list
        rc, data = send_command(args, {"cmd": "getState"})
        if rc == 0 and isinstance(data, dict):
            data = data.get("indicators", data)
    if rc == 0:
        emit(data)
    return rc


def cmd_plugin(args):
    name = args.plugin_command.strip()
    if not name:
        raise CliError("Plugin-Befehl fehlt")
    cmd = name if name.startswith("rh.") else "rh." + name
    command = {"cmd": cmd}
    if args.args:
        command.update(parse_json_object(args.args, "--args"))
    command["cmd"] = cmd
    rc, data = send_command(args, command)
    if rc == 0:
        emit(data)
    return rc


def cmd_pine(args):
    source = None
    if args.source is not None:
        source = args.source
    elif args.file is not None:
        try:
            if args.file == "-":
                source = sys.stdin.read()
            else:
                source = open(args.file, encoding="utf-8").read()
        except OSError as exc:
            raise CliError(f"Pine-Datei nicht lesbar: {args.file} ({exc})") from exc
    else:
        raise CliError("Pine-Quelle angeben: --file PATH, --source TEXT oder --file -")
    payload = {"name": args.name, "source": source}
    if args.dataset:
        payload["dataset"] = args.dataset
    status, body = request_json(args, "POST", "/api/agent/pine", payload)
    emit(body)
    return 0 if status == 200 and isinstance(body, dict) and body.get("ok") else 1


def cmd_pine_sweep(args):
    source = None
    if args.source is not None:
        source = args.source
    elif args.file is not None:
        try:
            if args.file == "-":
                source = sys.stdin.read()
            else:
                source = open(args.file, encoding="utf-8").read()
        except OSError as exc:
            raise CliError(f"Pine-Datei nicht lesbar: {args.file} ({exc})") from exc
    else:
        raise CliError("Pine-Quelle angeben: --file PATH, --source TEXT oder --file -")
    grid = parse_json_object(args.grid, "--grid")
    payload = {"name": args.name, "source": source, "grid": grid, "maxRuns": args.max_runs}
    if args.sort_by:
        payload["sortBy"] = args.sort_by
    if args.dataset:
        payload["dataset"] = args.dataset
    status, body = request_json(args, "POST", "/api/agent/pine/sweep", payload, timeout=max(args.timeout, 120.0))
    if args.format == "md" and status == 200 and isinstance(body, dict) and body.get("ok"):
        print(str(body.get("markdown") or "").rstrip("\n"))
        return 0
    emit(body)
    return 0 if status == 200 and isinstance(body, dict) and body.get("ok") else 1


def cmd_pine_load(args):
    payload = {"name": args.name, "variantId": args.variant}
    if args.dataset:
        payload["dataset"] = args.dataset
    status, body = request_json(args, "POST", "/api/agent/pine/sweep/load", payload)
    emit(body)
    return 0 if status == 200 and isinstance(body, dict) and body.get("ok") else 1


def parse_criteria(args):
    text = args.criteria
    if text is None and args.criteria_file:
        try:
            if args.criteria_file == "-":
                text = sys.stdin.read()
            else:
                text = open(args.criteria_file, encoding="utf-8").read()
        except OSError as exc:
            raise CliError(f"Kriterien-Datei nicht lesbar: {args.criteria_file} ({exc})") from exc
    if text is None:
        raise CliError("Kriterien angeben: --criteria JSON oder --criteria-file PATH")
    try:
        value = json.loads(text)
    except Exception as exc:
        raise CliError(f"Kriterien sind kein gültiges JSON: {exc}") from exc
    if not isinstance(value, (dict, list)):
        raise CliError("Kriterien müssen ein JSON-Objekt oder eine Liste sein")
    return value


def split_filter(text):
    if not text:
        return None
    parts = [p.strip() for p in text.split(",") if p.strip()]
    return parts or None


def cmd_screen(args):
    payload = {"criteria": parse_criteria(args)}
    symbols = split_filter(getattr(args, "symbols", None))
    timeframes = split_filter(getattr(args, "timeframes", None))
    if symbols:
        payload["symbols"] = symbols
    if timeframes:
        payload["timeframes"] = timeframes
    if args.sort:
        payload["sort"] = args.sort
    if args.limit is not None:
        payload["limit"] = args.limit
    status, body = request_json(args, "POST", "/api/agent/screen", payload)
    if args.format == "md" and status == 200 and isinstance(body, dict) and body.get("ok"):
        print(str(body.get("markdown") or "").rstrip("\n"))
        return 0
    emit(body)
    return 0 if status == 200 and isinstance(body, dict) and body.get("ok") else 1


def cmd_log(args):
    status, body = request_json(args, "GET", f"/api/agent/log?limit={int(args.limit)}")
    emit(body)
    return 0 if status == 200 and body.get("ok") else 1


def cmd_focus(args):
    action = args.focus_action
    headers_payload = {}
    if args.dataset:
        headers_payload["dataset"] = args.dataset
    if action == "list":
        params = {}
        if args.dataset:
            params["dataset"] = args.dataset
        path = "/api/agent/focus" + (("?" + urllib.parse.urlencode(params)) if params else "")
        status, body = request_json(args, "GET", path)
        emit(body)
        return 0 if status == 200 and isinstance(body, dict) and body.get("ok") else 1
    payload = {"action": action, **headers_payload}
    if args.confirm:
        payload["confirm"] = True
    if action == "add":
        mark = {"kind": args.kind}
        if args.kind == "pin":
            if args.time_ms is None or args.price is None:
                raise CliError("focus add --kind pin braucht --time-ms und --price")
            mark["time"] = parse_number(args.time_ms, "time")
            mark["price"] = parse_number(args.price, "price")
            if mark["time"] <= 0:
                raise CliError("--time-ms muss > 0 sein")
        else:
            for name, value in (("--from-ms", args.from_ms), ("--to-ms", args.to_ms),
                                ("--p1", args.p1), ("--p2", args.p2)):
                if value is None:
                    raise CliError(f"focus add --kind rect braucht {name}")
            mark["t1"] = parse_number(args.from_ms, "from-ms")
            mark["t2"] = parse_number(args.to_ms, "to-ms")
            mark["p1"] = parse_number(args.p1, "p1")
            mark["p2"] = parse_number(args.p2, "p2")
            if mark["t1"] <= 0 or mark["t2"] <= 0:
                raise CliError("--from-ms/--to-ms müssen > 0 sein")
        if args.note:
            mark["note"] = args.note
        if args.id:
            mark["id"] = args.id
        payload["mark"] = mark
    elif action == "remove":
        if not args.id:
            raise CliError("focus remove braucht --id")
        payload["id"] = args.id
    status, body = request_json(args, "POST", "/api/agent/focus", payload)
    emit(body)
    return 0 if status == 200 and isinstance(body, dict) and body.get("ok") else 1


def cmd_context(args):
    params = {"format": args.format}
    if args.dataset:
        params["dataset"] = args.dataset
    if getattr(args, "focus", False):
        params["focus"] = "true"
    if getattr(args, "include", None):
        params["include"] = args.include
    if getattr(args, "context_from", None):
        params["from"] = args.context_from
    if getattr(args, "context_to", None):
        params["to"] = args.context_to
    for key in ("bars", "drawings", "trades", "indicators"):
        value = getattr(args, f"context_{key}", None)
        if value is not None:
            params[key] = value
    if getattr(args, "context_focus_bars", None) is not None:
        params["focusBars"] = args.context_focus_bars
    path = "/api/agent/context?" + urllib.parse.urlencode(params)
    status, raw, content_type = request_raw(args, "GET", path)
    text = raw.decode("utf-8", "replace")
    if args.format == "md" and status == 200:
        print(text.rstrip("\n"))
        return 0
    try:
        body = json.loads(text or "{}")
    except Exception:
        body = {"ok": False, "error": {"code": "HTTP_ERROR", "message": text[:500]}}
    emit(body)
    return 0 if status == 200 and isinstance(body, dict) and body.get("ok") else 1


def cmd_data(args):
    params = {"resource": args.resource, "format": args.format}
    dataset = getattr(args, "data_dataset", None) or args.dataset
    if dataset:
        params["dataset"] = dataset
    mapping = {
        "from": args.from_value,
        "to": args.to_value,
        "mark": args.mark,
        "limit": args.limit,
        "offset": args.offset,
        "ref": args.ref,
        "id": args.id,
        "name": args.name,
        "symbol": args.symbol,
        "timeframe": args.timeframe,
        "kind": args.kind,
        "side": args.side,
    }
    for key, value in mapping.items():
        if value is not None and value != "":
            params[key] = value
    path = "/api/agent/data?" + urllib.parse.urlencode(params)
    status, raw, content_type = request_raw(args, "GET", path)
    text = raw.decode("utf-8", "replace")
    if args.format == "md" and status == 200:
        print(text.rstrip("\n"))
        return 0
    try:
        body = json.loads(text or "{}")
    except Exception:
        body = {"ok": False, "error": {"code": "HTTP_ERROR", "message": text[:500]}}
    emit(body)
    return 0 if status == 200 and isinstance(body, dict) and body.get("ok") else 1


def build_parser():
    parser = argparse.ArgumentParser(prog="chartctl", description="RHCharting Agent-Bridge CLI")
    parser.add_argument("--url", default=default_url(), help="Server-URL (Default: RH_AGENT_URL oder http://127.0.0.1:$LUMEN_PINE_PORT)")
    parser.add_argument("--token", help="Agent-Token (Default: RH_AGENT_TOKEN oder .rhcharting/agent_token)")
    parser.add_argument("--token-file", help="Pfad zur Token-Datei")
    parser.add_argument("--timeout", type=float, default=15.0, help="Wartezeit auf Browser-Ergebnis in Sekunden (Default 15)")
    parser.add_argument("--dataset", help="Ziel-Dataset (mehrere Tabs; Default: neuester Tab)")
    parser.add_argument("--confirm", action="store_true", help="Destruktive Befehle ausdrücklich bestätigen")
    parser.add_argument("--no-auth", action="store_true", help=argparse.SUPPRESS)
    sub = parser.add_subparsers(dest="command", required=True)

    p_status = sub.add_parser("status", help="Agent-Bridge-Status (Verbindungen, Read-only)")
    p_status.add_argument("--simple", action="store_true", help=argparse.SUPPRESS)
    p_status.set_defaults(func=cmd_status)

    p_config = sub.add_parser("config", help="Agent-Konfiguration")
    p_config.set_defaults(func=cmd_config)

    p_state = sub.add_parser("state", help="Chart-Zustand abrufen (getState)")
    p_state.set_defaults(func=cmd_state)

    p_commands = sub.add_parser("commands", help="Verfügbare Lumen-Befehle auflisten")
    p_commands.set_defaults(func=cmd_commands)

    p_shot = sub.add_parser("shot", aliases=["screenshot"], help="Screenshot anfordern und als Datei speichern")
    p_shot.add_argument("--type", choices=["png", "jpeg", "webp", "image/png", "image/jpeg", "image/webp"], default="png")
    p_shot.add_argument("--quality", type=float, help="Qualität 0..1 (jpeg/webp)")
    p_shot.add_argument("--out", help="Datei, in die der Screenshot kopiert wird")
    p_shot.set_defaults(func=cmd_shot)

    p_range = sub.add_parser("range", help="Sichtbaren Bereich setzen")
    p_range.add_argument("--bars", type=int, help="Anzahl Bars")
    p_range.add_argument("--end", type=int, help="End-Index (mit --bars)")
    p_range.add_argument("--from-ms", dest="from_ms", type=int, help="Startzeit (UTC ms)")
    p_range.add_argument("--to-ms", dest="to_ms", type=int, help="Endzeit (UTC ms)")
    p_range.set_defaults(func=cmd_range)

    p_draw = sub.add_parser("draw", help="Linie/Rechteck zeichnen (drawLine)")
    p_draw.add_argument("kind", nargs="?", choices=["trendline", "horizontal", "ray", "rectangle"], default="horizontal",
                        help="Zeichnungstyp (Default: horizontal)")
    p_draw.add_argument("--point", action="append", metavar="TIME:PRICE", help="Punkt, mehrfach: horizontal 1x, sonst 2x")
    p_draw.add_argument("--color", help="Lumen-Farbtoken (z. B. accent, up, down)")
    p_draw.add_argument("--style", choices=["solid", "dashed"], help="Linienstil")
    p_draw.set_defaults(func=cmd_draw)

    p_ind = sub.add_parser("indicator", help="Indikatoren hinzufügen/ändern/entfernen/auflisten")
    ind_sub = p_ind.add_subparsers(dest="action", required=True)
    i_add = ind_sub.add_parser("add")
    i_add.add_argument("indicator_id", help="Indikator-ID (z. B. PINE_SMA)")
    i_add.add_argument("--params", help="Parameter als JSON-Objekt")
    i_remove = ind_sub.add_parser("remove")
    i_remove.add_argument("key", help="Indikator-Key aus der Liste")
    i_update = ind_sub.add_parser("update")
    i_update.add_argument("key", help="Indikator-Key")
    i_update.add_argument("--params", required=True, help="Parameter als JSON-Objekt")
    ind_sub.add_parser("list")
    p_ind.set_defaults(func=cmd_indicator, params=None)

    p_plugin = sub.add_parser("plugin", help="RH-Plugin-Befehl ausführen (rh.*)")
    p_plugin.add_argument("plugin_command", help="z. B. plugins.list, volumeProfile.get, rsiLines.setLevels")
    p_plugin.add_argument("--args", help="Argumente als JSON-Objekt")
    p_plugin.set_defaults(func=cmd_plugin)

    p_cmd = sub.add_parser("command", help="Beliebigen Lumen-Befehl als JSON senden")
    p_cmd.add_argument("--json", required=True, help="Befehls-JSON, z. B. '{\"cmd\":\"getState\"}'")
    p_cmd.set_defaults(func=cmd_command)

    p_pine = sub.add_parser("pine", help="Pine-Strategie-Loop (schreiben, backtesten, Chart aktualisieren)")
    pine_sub = p_pine.add_subparsers(dest="pine_action", required=True)
    p_pine_run = pine_sub.add_parser("run", help="Pine-Quelle für den aktiven Datensatz ausführen")
    p_pine_run.add_argument("--name", required=True, help="Strategiename (sluggish: Buchstaben/Zahlen/_/-)")
    p_pine_run.add_argument("--file", help="Pine-Datei (oder - für stdin)")
    p_pine_run.add_argument("--source", help="Pine-Quelltext direkt")
    p_pine_run.set_defaults(func=cmd_pine)

    p_pine_sweep = pine_sub.add_parser("sweep", help="Parameter-Grid begrenzt backtesten und vergleichen")
    p_pine_sweep.add_argument("--name", required=True, help="Strategiename")
    p_pine_sweep.add_argument("--file", help="Pine-Datei (oder - für stdin)")
    p_pine_sweep.add_argument("--source", help="Pine-Quelltext direkt")
    p_pine_sweep.add_argument("--grid", required=True, help="Parameter-Grid als JSON, z. B. '{\"fast\":[10,20]}'")
    p_pine_sweep.add_argument("--max-runs", type=int, default=30, help="Maximale Anzahl Läufe (Default 30)")
    p_pine_sweep.add_argument("--sort-by", help="Sortier-Kennzahl (Default netProfitPercent)")
    p_pine_sweep.add_argument("--format", choices=["json", "md"], default="json", help="Ausgabeformat")
    p_pine_sweep.set_defaults(func=cmd_pine_sweep)

    p_pine_load = pine_sub.add_parser("load", help="Beste/gewählte Sweep-Variante in den Chart laden")
    p_pine_load.add_argument("--name", required=True, help="Strategiename")
    p_pine_load.add_argument("--variant", required=True, help="Variant-ID aus dem Sweep")
    p_pine_load.set_defaults(func=cmd_pine_load)

    p_log = sub.add_parser("log", help="Agent-Aktionslog abrufen")
    p_log.add_argument("--limit", type=int, default=50, help="Maximale Anzahl Einträge (Default 50)")
    p_log.set_defaults(func=cmd_log)

    p_screen = sub.add_parser("screen", help="Datasets nach technischen Kriterien scannen")
    p_screen.add_argument("--criteria", help="Kriterien als JSON (Liste oder {all:[...]})")
    p_screen.add_argument("--criteria-file", help="Kriterien aus JSON-Datei (oder - für stdin)")
    p_screen.add_argument("--symbols", help="Komma-getrennte Ticker, z. B. AAPL,MSFT")
    p_screen.add_argument("--timeframes", help="Komma-getrennte Timeframes, z. B. 5m,1h")
    p_screen.add_argument("--sort", help="Sortierung: score, rsi, pctChange, volumeRatio, close, …")
    p_screen.add_argument("--limit", type=int, help="Maximale Trefferzahl (Default 100)")
    p_screen.add_argument("--format", choices=["json", "md"], default="json", help="Ausgabeformat")
    p_screen.set_defaults(func=cmd_screen)

    p_focus = sub.add_parser("focus", help="Chart-Fokus-Markierungen verwalten (Pins/Rechtecke)")
    focus_sub = p_focus.add_subparsers(dest="focus_action", required=True)
    f_list = focus_sub.add_parser("list", help="Markierungen des Datensatzes auflisten")
    f_list.set_defaults(func=cmd_focus)
    f_add = focus_sub.add_parser("add", help="Pin oder Rechteck hinzufügen")
    f_add.add_argument("--kind", choices=["pin", "rect"], default="pin", help="Markierungstyp (Default: pin)")
    f_add.add_argument("--time-ms", help="Pin: Zeitstempel (UTC ms)")
    f_add.add_argument("--price", help="Pin: Preis")
    f_add.add_argument("--from-ms", help="Rechteck: Startzeit (UTC ms)")
    f_add.add_argument("--to-ms", help="Rechteck: Endzeit (UTC ms)")
    f_add.add_argument("--p1", help="Rechteck: Preis 1")
    f_add.add_argument("--p2", help="Rechteck: Preis 2")
    f_add.add_argument("--note", help="Optionale Notiz")
    f_add.add_argument("--id", help="Optionale Markierungs-ID")
    f_add.set_defaults(func=cmd_focus)
    f_remove = focus_sub.add_parser("remove", help="Markierung per ID löschen (--confirm)")
    f_remove.add_argument("--id", required=True, help="Markierungs-ID")
    f_remove.set_defaults(func=cmd_focus)
    f_clear = focus_sub.add_parser("clear", help="Alle Markierungen löschen (--confirm)")
    f_clear.set_defaults(func=cmd_focus)

    p_context = sub.add_parser("context", help="Kompakten Chart-Kontext abrufen")
    p_context.add_argument("--format", choices=["json", "md"], default="json", help="Ausgabeformat (Default: json)")
    p_context.add_argument("--focus", action="store_true", help="Nur Fokus-Metadaten (#N) + Ausschnitt-Screenshot senden")
    p_context.add_argument("--include", help="Details explizit: bars,indicators,focusIndicators,drawings,trades,plugins,all")
    p_context.add_argument("--from", dest="context_from", help="Startzeit für Bars (UTC ms oder ISO)")
    p_context.add_argument("--to", dest="context_to", help="Endzeit für Bars (UTC ms oder ISO)")
    p_context.add_argument("--bars", dest="context_bars", type=int, help="Maximale Anzahl letzte Bars (Default 20); impliziert include bars")
    p_context.add_argument("--focus-bars", dest="context_focus_bars", type=int, help="Maximale Anzahl Fokus-Bars (Default 200)")
    p_context.add_argument("--drawings", dest="context_drawings", type=int, help="Maximale Anzahl Zeichnungen (Default 20); impliziert include drawings")
    p_context.add_argument("--trades", dest="context_trades", type=int, help="Maximale Anzahl Trades (Default 10); impliziert include trades")
    p_context.add_argument("--indicators", dest="context_indicators", type=int, help="Maximale Anzahl Indikatoren (Default 20); impliziert include indicators")
    p_context.set_defaults(func=cmd_context)

    p_data = sub.add_parser("data", help="Gezielte Chart-/Analysedaten abrufen (Tool-first)")
    p_data.add_argument("resource", choices=[
        "bars", "indicators", "drawings", "trades", "pine", "results", "sweeps",
        "datasets", "watchlist",
    ], help="Datenressource")
    p_data.add_argument("--dataset", dest="data_dataset", help="Ziel-Dataset (alternativ global vor dem Befehl)")
    p_data.add_argument("--from", dest="from_value", help="Startzeit (UTC ms oder ISO-8601)")
    p_data.add_argument("--to", dest="to_value", help="Endzeit (UTC ms oder ISO-8601)")
    p_data.add_argument("--mark", help="Fokus-Markierung #N als Zeitraum-Selektor (z. B. 1 oder #1)")
    p_data.add_argument("--limit", type=int, help="Maximale Trefferzahl")
    p_data.add_argument("--offset", type=int, help="Offset/Paginierung")
    p_data.add_argument("--ref", help="Zeichnung einzeln per Referenz (z. B. Z1)")
    p_data.add_argument("--id", help="Zeichnung einzeln per ID")
    p_data.add_argument("--name", help="Ergebnis-/Sweep-Name")
    p_data.add_argument("--symbol", help="Symbol-Filter (Datasets)")
    p_data.add_argument("--timeframe", help="Timeframe-Filter (Datasets)")
    p_data.add_argument("--kind", help="Trade-Typ-Filter (z. B. entry/exit)")
    p_data.add_argument("--side", help="Trade-Seiten-Filter (z. B. long/short)")
    p_data.add_argument("--format", choices=["json", "md"], default="json", help="Ausgabeformat (Default: json)")
    p_data.set_defaults(func=cmd_data)

    return parser


def main(argv=None):
    parser = build_parser()
    args = parser.parse_args(argv)
    try:
        return int(args.func(args) or 0)
    except CliError as exc:
        return fail(str(exc), 2)


if __name__ == "__main__":
    sys.exit(main())
