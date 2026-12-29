#!/usr/bin/env python3
"""CLI für austauschbare Modellpakete (rhcharting.model v1).

Beispiele:
  python3 tools/modelctl.py list
  python3 tools/modelctl.py validate /pfad/modell.zip
  python3 tools/modelctl.py add /pfad/modell.zip
  python3 tools/modelctl.py remove turning_point_baseline_opt --confirm
  python3 tools/modelctl.py run turning_point_baseline_opt --dataset alpaca-stock_aapl_1h
  python3 tools/modelctl.py evaluate turning_point_baseline_opt --dataset alpaca-stock_aapl_1h
  python3 tools/modelctl.py compare --models m1,m2 --dataset alpaca-stock_aapl_1h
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

import model_eval  # noqa: E402
import model_packages  # noqa: E402


def _manager(args):
    base = Path(args.base).resolve() if getattr(args, "base", None) else ROOT
    site = Path(args.site).resolve() if getattr(args, "site", None) else base / "site"
    return model_packages.ModelManager(base, site_dir=site)


def _params(args):
    p = {}
    if getattr(args, "threshold", None) is not None:
        p["threshold"] = args.threshold
    if getattr(args, "cooldown_bars", None) is not None:
        p["cooldown_bars"] = args.cooldown_bars
    return p


def _wait_install(mgr, staged_id, timeout=900):
    job = mgr.start_install_job(staged_id)
    deadline = time.time() + timeout
    last_log = 0
    while time.time() < deadline:
        cur = mgr.get_job(job["id"])
        for line in cur.get("log", [])[last_log:]:
            print(line, file=sys.stderr)
        last_log = len(cur.get("log", []))
        if cur["status"] == "done":
            return cur["result"]
        if cur["status"] == "error":
            raise model_packages.ModelError(cur.get("error") or "Installation fehlgeschlagen")
        time.sleep(0.2)
    raise model_packages.ModelError("Installation-Timeout")


def main(argv=None):
    ap = argparse.ArgumentParser(description="RHCharting Modellpaket-CLI")
    ap.add_argument("--base", default=None, help="RHCharting-Wurzel (Default: Repo)")
    ap.add_argument("--site", default=None, help="site/-Verzeichnis (Default: <base>/site)")
    sub = ap.add_subparsers(dest="cmd", required=True)

    sub.add_parser("list", help="Installierte Modelle und Status auflisten")

    p_val = sub.add_parser("validate", help="ZIP/Ordner gegen den Vertrag prüfen (keine Installation)")
    p_val.add_argument("path")

    p_add = sub.add_parser("add", help="ZIP stagen, prüfen und installieren")
    p_add.add_argument("path")
    p_add.add_argument("--no-install", action="store_true", help="Nur stagen/prüfen")
    p_add.add_argument("--discard", action="store_true", help="Staging nach Prüfung verwerfen")
    p_add.add_argument("--format", choices=["text", "json"], default="text")

    p_disc = sub.add_parser("discard", help="Gestagtes Paket verwerfen")
    p_disc.add_argument("staged_id")

    p_rem = sub.add_parser("remove", help="Installiertes Modell entfernen")
    p_rem.add_argument("model_id")
    p_rem.add_argument("--confirm", action="store_true", required=True,
                       help="Entfernen ausdrücklich bestätigen")

    p_run = sub.add_parser("run", help="Modell auf Dataset anwenden und Bundle-Dataset erzeugen")
    p_run.add_argument("model_id")
    p_run.add_argument("--dataset", required=True)
    p_run.add_argument("--threshold", type=float, default=None)
    p_run.add_argument("--cooldown-bars", type=int, default=None)
    p_run.add_argument("--format", choices=["text", "json"], default="json")

    p_ev = sub.add_parser("evaluate", help="Modell unabhängig auf Dataset bewerten")
    p_ev.add_argument("model_id")
    p_ev.add_argument("--dataset", required=True)
    p_ev.add_argument("--threshold", type=float, default=None)
    p_ev.add_argument("--cooldown-bars", type=int, default=None)
    p_ev.add_argument("--format", choices=["md", "json"], default="md")

    p_cmp = sub.add_parser("compare", help="Mehrere Modelle auf demselben Dataset vergleichen")
    p_cmp.add_argument("--models", required=True, help="Komma-getrennte Modell-IDs")
    p_cmp.add_argument("--dataset", required=True)
    p_cmp.add_argument("--threshold", type=float, default=None)
    p_cmp.add_argument("--cooldown-bars", type=int, default=None)
    p_cmp.add_argument("--format", choices=["text", "json"], default="text")

    args = ap.parse_args(argv)
    mgr = _manager(args)
    try:
        if args.cmd == "list":
            print(json.dumps(mgr.list_models(), indent=2, ensure_ascii=False))
            return 0
        if args.cmd == "validate":
            p = Path(args.path)
            if p.is_dir():
                manifest = model_packages.validate_manifest(
                    json.loads((p / "model.json").read_text(encoding="utf-8")), package_dir=p)
                out = {"ok": True, "id": manifest["id"], "name": manifest["name"],
                       "version": manifest["version"], "task": manifest["task"]}
            else:
                raw = p.read_bytes()
                # stage + review + discard für volle ZIP-Prüfung
                review = mgr.stage_zip(raw, filename=p.name)
                out = {"ok": True, **review}
                mgr.discard_staged(review["stagedId"])
            print(json.dumps(out, indent=2, ensure_ascii=False))
            return 0
        if args.cmd == "add":
            p = Path(args.path)
            raw = p.read_bytes()
            review = mgr.stage_zip(raw, filename=p.name)
            if args.format == "json":
                print(json.dumps(review, indent=2, ensure_ascii=False))
            else:
                m = review["model"]
                print(f"Geprüft: {m['name']} ({m['id']} {m['version']})")
                deps = review["dependencies"]
                if deps.get("requirements"):
                    print("Python-Pakete: " + ", ".join(deps["requirements"]))
                if deps.get("systemPackages"):
                    print("Systempakete: " + ", ".join(p["name"] for p in deps["systemPackages"]))
                for w in review.get("warnings", []):
                    print("Warnung: " + w)
            if args.no_install or args.discard:
                if args.discard:
                    mgr.discard_staged(review["stagedId"])
                return 0
            res = _wait_install(mgr, review["stagedId"])
            print(f"Installiert und getestet: {res['modelId']} {res['version']} ({res['status']})")
            return 0
        if args.cmd == "discard":
            print(json.dumps(mgr.discard_staged(args.staged_id), ensure_ascii=False))
            return 0
        if args.cmd == "remove":
            print(json.dumps(mgr.remove_model(args.model_id, confirm=args.confirm),
                             ensure_ascii=False))
            return 0
        if args.cmd == "run":
            res = mgr.run_model(args.model_id, args.dataset, _params(args))
            if args.format == "json":
                print(json.dumps(res, indent=2, ensure_ascii=False))
            else:
                print(f"Dataset: {res['datasetId']} ({res['url']})")
                print(f"Signale: {res['summary']['signals']} / {res['summary']['bars']} Bars")
            return 0
        if args.cmd == "evaluate":
            rep = mgr.evaluate_model(args.model_id, args.dataset, _params(args))
            if args.format == "json":
                print(json.dumps(rep, indent=2, ensure_ascii=False))
            else:
                print(model_eval.render_markdown(rep))
            return 0
        if args.cmd == "compare":
            ids = [x.strip() for x in args.models.split(",") if x.strip()]
            res = model_eval.compare_models(mgr, ids, args.dataset, _params(args))
            if args.format == "json":
                print(json.dumps(res, indent=2, ensure_ascii=False))
            else:
                print("| Modell | Version | Turn-F1 | Event-F1 | Hit-Ø | Extra-Rate | Signale |")
                print("|---|---|---|---|---|---|---|")
                for row in res["rows"]:
                    print(f"| {row['modelId']} | {row['modelVersion']} | {row['turnF1']} | "
                          f"{row['event_f1']} | {row['hit_avg']} | {row['extra_rate']} | {row['signals']} |")
            return 0
    except model_packages.ModelError as e:
        print(f"Fehler: {e}", file=sys.stderr)
        return 2
    except FileNotFoundError as e:
        print(f"Fehler: Datei nicht gefunden ({e.filename or e})", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
