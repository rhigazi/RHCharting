"""Regressionstest: batch_stocks meldet fehlendes openpinescript verständlich."""

from __future__ import annotations

import pathlib
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]


def test_batch_stocks_missing_openpinescript_message():
    code = (
        "import sys; sys.modules['openpinescript'] = None; "
        "import runpy; runpy.run_path('batch_stocks.py', run_name='__main__')"
    )
    r = subprocess.run([sys.executable, "-c", code], cwd=ROOT, capture_output=True, text=True, timeout=30)
    assert r.returncode == 1
    assert "openpinescript ist nicht installiert" in (r.stderr or "")
    assert "Traceback" not in (r.stderr or "")
