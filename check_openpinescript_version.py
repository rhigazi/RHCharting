#!/usr/bin/env python3
"""Prüft, ob eine neue openpinescript-Version verfügbar ist (PyPI vs. installiert).

Nutzung:
  python3 check_openpinescript_version.py             # nur prüfen
  python3 check_openpinescript_version.py --install   # bei Bedarf auf latest aktualisieren
  python3 check_openpinescript_version.py --json      # maschinenlesbar

Exit-Codes: 0 = aktuell/installiert, 2 = Update verfügbar, 3 = nicht installiert.
"""
from __future__ import annotations

import argparse
import importlib.metadata
import json
import re
import subprocess
import sys
import urllib.request

PKG = "openpinescript"
PYPI_URL = f"https://pypi.org/pypi/{PKG}/json"


def parse_version(v: str) -> tuple[int, ...]:
    nums = re.findall(r"\d+", v.split("+")[0])
    return tuple(int(n) for n in nums[:4]) or (0,)


def installed_version() -> str | None:
    try:
        return importlib.metadata.version(PKG)
    except importlib.metadata.PackageNotFoundError:
        return None


def latest_version(timeout: float = 8.0) -> str | None:
    try:
        with urllib.request.urlopen(PYPI_URL, timeout=timeout) as r:
            return json.load(r)["info"]["version"]
    except Exception:
        return None


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--install", action="store_true", help="bei fehlendem/veraltetem Paket installieren")
    ap.add_argument("--json", action="store_true", help="JSON-Ausgabe")
    args = ap.parse_args()

    current = installed_version()
    latest = latest_version()
    if latest is None:
        print(f"{PKG}: PyPI nicht erreichbar – installiert: {current or 'nein'}")
        return 0 if current else 3

    outdated = current is None or parse_version(current) < parse_version(latest)
    status = "missing" if current is None else ("outdated" if outdated else "ok")

    if args.install and outdated:
        spec = f"{PKG}[pandas]>={latest}"
        print(f"{PKG}: installiere/aktualisiere auf {latest} (aktuell: {current or 'nicht installiert'}) …")
        subprocess.run([sys.executable, "-m", "pip", "install", "-q", "-U", spec], check=False)
        current = installed_version()
        outdated = current is None or parse_version(current) < parse_version(latest)
        status = "missing" if current is None else ("outdated" if outdated else "ok")

    info = {"package": PKG, "installed": current, "latest": latest, "status": status}
    if args.json:
        print(json.dumps(info, ensure_ascii=False))
    elif status == "ok":
        print(f"{PKG}: aktuell ({current}; PyPI latest {latest})")
    elif current is None:
        print(f"{PKG}: nicht installiert – PyPI latest {latest} (installieren: pip install '{PKG}[pandas]')")
    else:
        print(f"{PKG}: Update verfügbar {current} -> {latest} (installieren: pip install -U '{PKG}[pandas]')")

    return 0 if status == "ok" else (3 if status == "missing" else 2)


if __name__ == "__main__":
    raise SystemExit(main())
