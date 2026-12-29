"""Tests für A24: HTTP-Endpunkte /api/models/* (Auth, Upload, Install, Run, Evaluate, Delete)."""
from __future__ import annotations

import functools
import hashlib
import io
import json
import pathlib
import socketserver
import sys
import threading
import time
import urllib.error
import urllib.request
import zipfile

import pytest

ROOT = pathlib.Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import agent_bridge  # noqa: E402
import model_packages  # noqa: E402
import serve  # noqa: E402

TOKEN = "model-api-test-token"


class RunningServer:
    def __init__(self, bridge, manager):
        self.bridge = bridge
        self.manager = manager

    def __enter__(self):
        self._old_agent = serve.AGENT
        self._old_models = serve.MODELS
        serve.AGENT = self.bridge
        serve.MODELS = self.manager
        socketserver.ThreadingTCPServer.allow_reuse_address = True
        self.server = socketserver.ThreadingTCPServer(
            ("127.0.0.1", 0), functools.partial(serve.Handler, directory=str(serve.ROOT))
        )
        self.server.daemon_threads = True
        self.port = self.server.server_address[1]
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        return self

    def __exit__(self, *exc):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=3)
        serve.AGENT = self._old_agent
        serve.MODELS = self._old_models


def http(port, method, path, *, payload=None, raw=None, headers=None):
    hdrs = {"X-Agent-Token": TOKEN, **(headers or {})}
    data = None
    if raw is not None:
        data = raw
    elif payload is not None:
        data = json.dumps(payload).encode("utf-8")
        hdrs.setdefault("Content-Type", "application/json")
    req = urllib.request.Request(f"http://127.0.0.1:{port}{path}", data=data,
                                 method=method, headers=hdrs)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8")
        try:
            return e.code, json.loads(body)
        except Exception:
            return e.code, {"raw": body}


def make_bars(n=25):
    return [
        {"t": 1766700000000 + i * 300000, "o": 100 + i * 0.1, "h": 101 + i * 0.1,
         "l": 99 + i * 0.1, "c": 100.2 + i * 0.1, "v": 1000 + i}
        for i in range(n)
    ]


def make_tp_package(tmp_path, model_id="api_tp_model", n=25):
    bars = make_bars(n)
    pkg = tmp_path / "pkg"
    (pkg / "runtime").mkdir(parents=True)
    (pkg / "artifacts").mkdir()
    (pkg / "reference").mkdir()
    adapter = """#!/usr/bin/env python3
import argparse, json
from pathlib import Path
ap = argparse.ArgumentParser()
ap.add_argument('--request', required=True)
ap.add_argument('--response', required=True)
args = ap.parse_args()
req = json.loads(Path(args.request).read_text(encoding='utf-8'))
n = len(req['bars'])
resp = {
  'schema': 'rhcharting.model-output', 'schema_version': 1,
  'model_id': 'api_tp_model', 'model_version': '1.0.0', 'bars': n,
  'outputs': {
    'prob_high': [0.0] * n, 'prob_neutral': [1.0] * n, 'prob_low': [0.0] * n,
    'signal': [0] * n, 'raw_signal': [0] * n, 'confidence': [1.0] * n,
    'valid_features': [True] * n,
  }, 'warnings': [], 'meta': {},
}
Path(args.response).write_text(json.dumps(resp), encoding='utf-8')
"""
    (pkg / "runtime" / "adapter.py").write_text(adapter, encoding="utf-8")
    (pkg / "runtime" / "requirements.txt").write_text("", encoding="utf-8")
    art = b"api-model-artifact"
    (pkg / "artifacts" / "model.bin").write_bytes(art)
    req = {
        "schema": "rhcharting.model-request", "schema_version": 1,
        "model_id": model_id, "model_version": "1.0.0", "symbol": "TEST",
        "timeframe": "5m", "bars": bars, "params": {}, "meta": {},
    }
    (pkg / "reference" / "smoke_request.json").write_text(json.dumps(req), encoding="utf-8")
    exp = {
        "schema": "rhcharting.model-output", "schema_version": 1,
        "model_id": model_id, "model_version": "1.0.0", "bars": n,
        "outputs": {
            "prob_high": [0.0] * n, "prob_neutral": [1.0] * n, "prob_low": [0.0] * n,
            "signal": [0] * n, "raw_signal": [0] * n, "confidence": [1.0] * n,
            "valid_features": [True] * n,
        }, "warnings": [], "meta": {},
    }
    (pkg / "reference" / "smoke_expected.json").write_text(json.dumps(exp), encoding="utf-8")
    manifest = {
        "schema": "rhcharting.model", "schema_version": 1,
        "id": model_id, "name": "API TP Model", "version": "1.0.0",
        "provider": "test", "task": "turning_point",
        "runtime": {
            "kind": "python",
            "python": f"{sys.version_info.major}.{sys.version_info.minor}",
            "requirements": "runtime/requirements.txt",
            "entrypoint": "runtime/adapter.py", "timeout_s": 30,
        },
        "inputs": {"columns": ["t", "o", "h", "l", "c", "v"], "optional_columns": ["vw"],
                   "warmup_bars": 0, "min_bars": 10, "timeframes": ["5m"]},
        "outputs": [
            {"key": "prob_high", "label": "P(Hoch)", "kind": "probability",
             "semantic": "high_probability", "range": [0, 1], "nullable": False},
            {"key": "prob_neutral", "label": "P(Neutral)", "kind": "probability",
             "semantic": "neutral_probability", "range": [0, 1], "nullable": False},
            {"key": "prob_low", "label": "P(Tief)", "kind": "probability",
             "semantic": "low_probability", "range": [0, 1], "nullable": False},
            {"key": "signal", "label": "Signal", "kind": "signal",
             "semantic": "signal", "values": [-1, 0, 1], "nullable": False},
            {"key": "raw_signal", "label": "Rohsignal", "kind": "signal",
             "semantic": "raw_signal", "values": [-1, 0, 1], "nullable": False},
            {"key": "confidence", "label": "Konfidenz", "kind": "value",
             "semantic": "confidence", "range": [0, 1], "nullable": False},
            {"key": "valid_features", "label": "Gültig", "kind": "boolean",
             "semantic": "valid", "nullable": False},
        ],
        "evaluation": {
            "type": "turning_point",
            "label_rule": {"type": "swing_high_low", "window_left": 2, "window_right": 2,
                           "min_move_atr": 0.5, "atr_period": 3, "future_horizon_bars": 2},
            "threshold": 0.5, "cooldown_bars": 5,
        },
        "verification": {
            "smoke_request": "reference/smoke_request.json",
            "smoke_expected": "reference/smoke_expected.json",
            "tolerance": {"probability_abs": 1e-4, "value_abs": 1e-6, "signal_exact": True},
        },
        "artifacts": [{"path": "artifacts/model.bin", "role": "model",
                       "sha256": hashlib.sha256(art).hexdigest(), "bytes": len(art)}],
    }
    (pkg / "model.json").write_text(json.dumps(manifest), encoding="utf-8")
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        for p in pkg.rglob("*"):
            if p.is_file():
                zf.write(p, f"{model_id}/" + p.relative_to(pkg).as_posix())
    return buf.getvalue()


def write_dataset(site: pathlib.Path, dataset_id="api_ds"):
    bars = [
        {"time": b["t"], "open": b["o"], "high": b["h"], "low": b["l"],
         "close": b["c"], "volume": b["v"]}
        for b in make_bars(25)
    ]
    payload = {"meta": {"title": "API Test", "short": "TEST", "timeframe": "5m",
                        "intervalMs": 300000, "provider": "test", "bars": len(bars)},
               "bars": bars}
    ds = site / "datasets"
    ds.mkdir(parents=True, exist_ok=True)
    (ds / f"{dataset_id}.js").write_text(
        "window.LUMEN_PINE = " + json.dumps(payload) + ";\n", encoding="utf-8")
    (ds / "manifest.json").write_text("[]", encoding="utf-8")
    return dataset_id


def _bridge(tmp_path, monkeypatch):
    monkeypatch.setenv("RH_AGENT_TOKEN", TOKEN)
    return agent_bridge.AgentBridge(ROOT, screenshot_dir=str(tmp_path),
                                    log_path=str(tmp_path / "agent.jsonl"))


def test_state_sanitizes_model_overlays():
    state = serve.sanitize_state({
        "modelOverlays": [
            {"modelId": "turning_point_baseline_opt",
             "params": {"threshold": 0.55, "cooldown_bars": 7}},
            {"modelId": "Bad ID!", "params": {}},
            {"modelId": "turning_point_baseline_opt", "params": {"threshold": 0.9}},
            {"modelId": "demo_model", "params": {"threshold": 2, "cooldown_bars": -1}},
        ],
    }, "ds1")
    assert state["modelOverlays"] == [
        {"modelId": "turning_point_baseline_opt",
         "params": {"threshold": 0.55, "cooldown_bars": 7}},
        {"modelId": "demo_model", "params": {}},
    ]


def test_models_api_end_to_end(tmp_path, monkeypatch):
    base = tmp_path / "ws"
    (base / "site").mkdir(parents=True)
    mgr = model_packages.ModelManager(base, site_dir=base / "site",
                                      models_dir=base / ".rhcharting" / "models")
    ds_id = write_dataset(mgr.site_dir)
    zip_raw = make_tp_package(tmp_path)
    bridge = _bridge(tmp_path, monkeypatch)
    with RunningServer(bridge, mgr) as srv:
        # ohne Token -> 401
        status, _ = http(srv.port, "GET", "/api/models",
                         headers={"X-Agent-Token": ""})
        assert status == 401
        status, out = http(srv.port, "GET", "/api/models")
        assert status == 200 and out["models"] == []
        # ungültiges ZIP -> 400
        status, err = http(srv.port, "POST", "/api/models/import", raw=b"nope",
                           headers={"Content-Type": "application/zip",
                                    "X-Agent-Token": TOKEN})
        assert status == 400 and "ZIP" in err["error"]
        # Import (rohes ZIP)
        status, staged = http(
            srv.port, "POST", "/api/models/import", raw=zip_raw,
            headers={"Content-Type": "application/zip", "X-Filename": "api.zip",
                     "X-Agent-Token": TOKEN})
        assert status == 200 and staged["model"]["id"] == "api_tp_model"
        staged_id = staged["stagedId"]
        # Installation starten und Job pollen
        status, job = http(srv.port, "POST", f"/api/models/install/{staged_id}",
                           payload={})
        assert status == 200 and job["jobId"]
        job_id = job["jobId"]
        deadline = time.time() + 60
        final = None
        while time.time() < deadline:
            status, poll = http(srv.port, "GET", f"/api/models/jobs/{job_id}")
            assert status == 200
            if poll["job"]["status"] != "running":
                final = poll["job"]
                break
            time.sleep(0.1)
        assert final and final["status"] == "done", final
        status, listed = http(srv.port, "GET", "/api/models")
        assert listed["models"][0]["status"] == "bereit"
        # Anwenden -> Bundle-Dataset (Export/CLI-Weg)
        status, run = http(srv.port, "POST", "/api/models/api_tp_model/run",
                           payload={"datasetId": ds_id, "params": {"threshold": 0.5}})
        assert status == 200 and run["datasetId"]
        assert (mgr.site_dir / "datasets" / (run["datasetId"] + ".js")).is_file()
        # Chart-Overlay -> kein neues Dataset, nur Indikatoren + Signal-Marker
        files_before = sorted(p.name for p in (mgr.site_dir / "datasets").iterdir())
        manifest_before = (mgr.site_dir / "datasets" / "manifest.json").read_text(encoding="utf-8")
        status, applied = http(srv.port, "POST", "/api/models/api_tp_model/apply",
                               payload={"datasetId": ds_id, "params": {"threshold": 0.5}})
        assert status == 200 and applied["modelId"] == "api_tp_model"
        assert applied["sourceDatasetId"] == ds_id
        assert isinstance(applied["indicators"], list) and applied["indicators"]
        assert isinstance(applied["signals"], list)
        assert sorted(p.name for p in (mgr.site_dir / "datasets").iterdir()) == files_before
        assert (mgr.site_dir / "datasets" / "manifest.json").read_text(encoding="utf-8") == manifest_before
        # Bewerten -> Report
        status, ev = http(srv.port, "POST", "/api/models/api_tp_model/evaluate",
                          payload={"datasetId": ds_id})
        assert status == 200
        rep = ev["report"]
        assert rep["metrics"]["bars"] == 25
        assert rep["jsonPath"].endswith("report.json")
        assert (mgr.base_dir / rep["jsonPath"]).is_file()
        # Entfernen ohne Bestätigung -> 400, mit Bestätigung -> 200
        status, err = http(srv.port, "DELETE", "/api/models/api_tp_model")
        assert status == 400 and "Bestätigung" in err["error"]
        status, rem = http(srv.port, "DELETE",
                           "/api/models/api_tp_model?confirm=1")
        assert status == 200 and run["datasetId"] in rem["removedDatasets"]
        status, listed = http(srv.port, "GET", "/api/models")
        assert listed["models"] == []
