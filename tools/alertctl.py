#!/usr/bin/env python3
"""alertctl – CLI für das RHCharting-Alarm-Regelwerk (A25).

Nutzt dieselbe Regel-/Auswertungslogik wie die HTTP-API in ``serve.py``.
Zustand liegt unter ``.rhcharting/alerts/`` (ENV ``RHCHARTING_ALERTS_DIR``).

Beispiele:
  python3 tools/alertctl.py list
  python3 tools/alertctl.py validate regel.json
  python3 tools/alertctl.py add regel.json
  python3 tools/alertctl.py update rule-1 patch.json
  python3 tools/alertctl.py enable rule-1
  python3 tools/alertctl.py disable rule-1
  python3 tools/alertctl.py arm rule-1
  python3 tools/alertctl.py remove rule-1
  python3 tools/alertctl.py events --after 0 --limit 50
  python3 tools/alertctl.py check [rule-1] [--dry-run]
  python3 tools/alertctl.py watch
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import alerts  # noqa: E402


class CliError(Exception):
    def __init__(self, message, code="VALIDATION", status=400):
        super().__init__(message)
        self.message = message
        self.code = code
        self.status = status


def _base(args):
    return Path(args.base).resolve() if getattr(args, "base", None) else ROOT


def _store(args):
    return alerts.AlertStore(_base(args))


def _engine(args, *, tick_interval=0.5):
    base = _base(args)
    store = alerts.AlertStore(base)
    return alerts.AlertEngine(store, base_dir=base, tick_interval=tick_interval)


def _load_json_arg(value, *, allow_empty=False):
    if value is None or value == "-":
        if allow_empty and sys.stdin.isatty():
            return {}
        raw = sys.stdin.read()
    elif isinstance(value, str) and value.lstrip().startswith("{"):
        raw = value
    else:
        try:
            raw = Path(value).read_text(encoding="utf-8")
        except OSError as exc:
            raise CliError(f"Datei nicht lesbar: {value} ({exc.strerror or exc})") from exc
    if not raw.strip():
        raise CliError("Keine JSON-Eingabe erhalten (Datei, Argument oder stdin erwartet)")
    try:
        data = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise CliError(f"Ungültiges JSON: {exc.msg} (Zeile {exc.lineno})") from exc
    if not isinstance(data, dict):
        raise CliError("JSON-Objekt erwartet")
    return data


def _print(obj):
    print(json.dumps(obj, ensure_ascii=False, indent=2))


def cmd_list(args):
    store = _store(args)
    rules = store.list_rules()
    _print({"ok": True, "schema": alerts.SCHEMA,
            "schemaVersion": alerts.SCHEMA_VERSION, "rules": rules})
    return 0


def cmd_validate(args):
    raw = _load_json_arg(args.rule or args.file)
    feed = alerts.default_feed(str(_base(args)))
    normalized = alerts.validate_rule(raw, feed_default=feed)
    _print({"ok": True, "valid": True, "rule": normalized})
    return 0


def cmd_add(args):
    raw = _load_json_arg(args.rule or args.file)
    rule = _store(args).add_rule(raw)
    _print({"ok": True, "rule": rule})
    return 0


def cmd_update(args):
    patch = _load_json_arg(args.patch)
    rule = _store(args).update_rule(args.id, patch)
    _print({"ok": True, "rule": rule})
    return 0


def cmd_remove(args):
    removed = _store(args).remove_rule(args.id)
    _print({"ok": True, "removed": removed.get("id"), "rule": removed})
    return 0


def cmd_enable(args):
    rule = _store(args).set_enabled(args.id, True)
    _print({"ok": True, "rule": rule})
    return 0


def cmd_disable(args):
    rule = _store(args).set_enabled(args.id, False)
    _print({"ok": True, "rule": rule})
    return 0


def cmd_arm(args):
    rule, state = _store(args).arm_rule(args.id)
    _print({"ok": True, "rule": rule, "state": state})
    return 0


def cmd_events(args):
    out = _store(args).events(after=args.after, limit=args.limit,
                              rule_id=args.rule_id or None)
    _print({"ok": True, **out})
    return 0


def cmd_check(args):
    engine = _engine(args)
    if args.id and args.dry_run:
        result = engine.check_rule(args.id)
    elif args.id:
        result = engine.poll_rule(args.id)
    elif args.dry_run:
        rules = engine.store.list_rules()
        results = [engine.check_rule(rule["id"]) for rule in rules]
        result = {"ok": True, "results": results}
    else:
        result = engine.poll_due(force=True)
    _print(result)
    return 0


def cmd_watch(args):
    engine = _engine(args, tick_interval=args.interval)
    engine.start()
    _print({"ok": True, "watch": True, "alertsDir": engine.store.dir,
            "pid": __import__("os").getpid()})
    sys.stdout.flush()
    try:
        while engine.running:
            time.sleep(0.5)
    except KeyboardInterrupt:
        pass
    finally:
        engine.stop()
    return 0


def build_parser():
    parser = argparse.ArgumentParser(
        prog="alertctl.py",
        description="RHCharting-Alarm-Regelwerk verwalten und auswerten (A25).",
    )
    parser.add_argument("--base", default=None,
                        help="Projektbasis (Standard: Repo-Verzeichnis)")
    sub = parser.add_subparsers(dest="command", required=True)

    p = sub.add_parser("list", help="Regeln auflisten")
    p.set_defaults(func=cmd_list)

    for name, func in (("validate", cmd_validate), ("add", cmd_add)):
        p = sub.add_parser(name, help="Regel validieren" if name == "validate"
                           else "Regel anlegen")
        p.add_argument("rule", nargs="?", help="JSON-Text, Datei oder - (stdin)")
        p.add_argument("--file", default=None, help="JSON-Datei mit der Regel")
        p.set_defaults(func=func)

    p = sub.add_parser("update", help="Regel teilweise aktualisieren")
    p.add_argument("id", help="Regel-ID")
    p.add_argument("patch", nargs="?", help="JSON-Patch, Datei oder - (stdin)")
    p.add_argument("--file", default=None, help="JSON-Datei mit dem Patch")
    p.set_defaults(func=cmd_update)

    for name, func in (("remove", cmd_remove), ("enable", cmd_enable),
                       ("disable", cmd_disable), ("arm", cmd_arm)):
        p = sub.add_parser(name, help={
            "remove": "Regel löschen",
            "enable": "Regel aktivieren",
            "disable": "Regel pausieren",
            "arm": "Regel manuell neu schärfen",
        }[name])
        p.add_argument("id", help="Regel-ID")
        p.set_defaults(func=func)

    p = sub.add_parser("events", help="Ereignishistorie abrufen")
    p.add_argument("--after", type=int, default=0, help="Nur Ereignisse mit ID > after")
    p.add_argument("--limit", type=int, default=100, help="Maximale Anzahl (1–500)")
    p.add_argument("--rule-id", default=None, help="Auf Regel-ID filtern")
    p.set_defaults(func=cmd_events)

    p = sub.add_parser("check", help="Einmalige Auswertung (oder Trockenlauf)")
    p.add_argument("id", nargs="?", default=None, help="Optional: einzelne Regel-ID")
    p.add_argument("--dry-run", action="store_true",
                   help="Nur prüfen, keinen Zustand/Ereignis schreiben")
    p.set_defaults(func=cmd_check)

    p = sub.add_parser("watch", help="Eigener Polling-Loop mit Worker-Lock")
    p.add_argument("--interval", type=float, default=0.5,
                   help="Schlafintervall zwischen Poll-Zyklen in Sekunden")
    p.set_defaults(func=cmd_watch)
    return parser


def main(argv=None):
    parser = build_parser()
    args = parser.parse_args(argv)
    if getattr(args, "file", None):
        if getattr(args, "rule", None):
            parser.error("Bitte entweder Regel-Argument oder --file angeben")
        args.rule = args.file
    if args.command == "update" and getattr(args, "file", None):
        if args.patch:
            parser.error("Bitte entweder Patch-Argument oder --file angeben")
        args.patch = args.file
    try:
        return args.func(args)
    except alerts.AlertError as exc:
        print(json.dumps({
            "ok": False,
            "error": {"code": exc.code, "message": exc.message, "path": exc.path},
        }, ensure_ascii=False), file=sys.stderr)
        return 1
    except CliError as exc:
        print(json.dumps({
            "ok": False,
            "error": {"code": exc.code, "message": exc.message},
        }, ensure_ascii=False), file=sys.stderr)
        return 1
    except Exception as exc:
        print(json.dumps({
            "ok": False,
            "error": {"code": "OPERATION_FAILED",
                      "message": f"{type(exc).__name__}: {exc}"},
        }, ensure_ascii=False), file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
