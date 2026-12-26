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


def cmd_log(args):
    status, body = request_json(args, "GET", f"/api/agent/log?limit={int(args.limit)}")
    emit(body)
    return 0 if status == 200 and body.get("ok") else 1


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

    p_log = sub.add_parser("log", help="Agent-Aktionslog abrufen")
    p_log.add_argument("--limit", type=int, default=50, help="Maximale Anzahl Einträge (Default 50)")
    p_log.set_defaults(func=cmd_log)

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
