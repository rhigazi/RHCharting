"""Tests für A24: Modellpaket-Vertrag, Registry, ZIP-Staging, Installation, Inferenz, Entfernen."""
from __future__ import annotations

import hashlib
import io
import json
import pathlib
import sys
import time
import zipfile

import pytest

ROOT = pathlib.Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import model_packages  # noqa: E402


def _sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


ADAPTER = """#!/usr/bin/env python3
import argparse, json
from pathlib import Path
ap = argparse.ArgumentParser()
ap.add_argument('--request', required=True)
ap.add_argument('--response', required=True)
args = ap.parse_args()
req = json.loads(Path(args.request).read_text(encoding='utf-8'))
bars = req['bars']
n = len(bars)
mode = (req.get('params') or {}).get('mode', 'ok')
score_val = 0.25 if mode == 'ok' else 0.75
outputs = {
    'score': [score_val] * n,
    'signal': [0] * n,
}
resp = {
    'schema': 'rhcharting.model-output', 'schema_version': 1,
    'model_id': 'demo_model', 'model_version': '1.0.0', 'bars': n,
    'outputs': outputs, 'warnings': [], 'meta': {},
}
Path(args.response).write_text(json.dumps(resp), encoding='utf-8')
"""

EXPECTED = {
    "schema": "rhcharting.model-output",
    "schema_version": 1,
    "model_id": "demo_model",
    "model_version": "1.0.0",
    "bars": 3,
    "outputs": {"score": [0.25, 0.25, 0.25], "signal": [0, 0, 0]},
    "warnings": [],
    "meta": {},
}


def make_package(
    tmp_path,
    *,
    model_id="demo_model",
    bad_hash=False,
    traversal=False,
    adapter=ADAPTER,
    expected=None,
    timeout_s=30,
    min_bars=1,
    smoke_fail=False,
):
    pkg = tmp_path / f"pkg-{model_id}"
    (pkg / "runtime").mkdir(parents=True)
    (pkg / "artifacts").mkdir()
    (pkg / "reference").mkdir()
    model_bytes = b"fake-model-weights"
    (pkg / "artifacts" / "model.bin").write_bytes(model_bytes)
    (pkg / "runtime" / "adapter.py").write_text(adapter.replace("demo_model", model_id),
                                                encoding="utf-8")
    (pkg / "runtime" / "requirements.txt").write_text("", encoding="utf-8")
    bars = [
        {"t": 1766700000000 + i * 300000, "o": 100 + i, "h": 102 + i,
         "l": 99 + i, "c": 101 + i, "v": 1000 + i, "vw": 100.5 + i}
        for i in range(3)
    ]
    request = {
        "schema": "rhcharting.model-request", "schema_version": 1,
        "model_id": model_id, "model_version": "1.0.0",
        "symbol": "TEST", "timeframe": "5m", "bars": bars,
        "params": {}, "meta": {"request_id": "smoke"},
    }
    (pkg / "reference" / "smoke_request.json").write_text(json.dumps(request), encoding="utf-8")
    exp = dict(expected or EXPECTED)
    if smoke_fail:
        exp = {**exp, "outputs": {"score": [0.9, 0.9, 0.9], "signal": [0, 0, 0]}}
    (pkg / "reference" / "smoke_expected.json").write_text(
        json.dumps(exp).replace("demo_model", model_id), encoding="utf-8")
    sha = _sha(model_bytes)
    if bad_hash:
        sha = "0" * 64
    manifest = {
        "schema": "rhcharting.model", "schema_version": 1,
        "id": model_id, "name": "Demo Model", "version": "1.0.0",
        "provider": "test", "task": "generic",
        "runtime": {
            "kind": "python", "python": f"{sys.version_info.major}.{sys.version_info.minor}",
            "requirements": "runtime/requirements.txt", "entrypoint": "runtime/adapter.py",
            "timeout_s": timeout_s,
        },
        "inputs": {
            "columns": ["t", "o", "h", "l", "c", "v"], "optional_columns": ["vw"],
            "warmup_bars": 0, "min_bars": min_bars, "timeframes": ["5m"],
        },
        "outputs": [
            {"key": "score", "label": "Score", "kind": "value",
             "semantic": "score", "range": [0, 1], "nullable": False},
            {"key": "signal", "label": "Signal", "kind": "signal",
             "semantic": "signal", "values": [-1, 0, 1], "nullable": False},
        ],
        "verification": {
            "smoke_request": "reference/smoke_request.json",
            "smoke_expected": "reference/smoke_expected.json",
            "tolerance": {"probability_abs": 1e-4, "value_abs": 1e-6, "signal_exact": True},
        },
        "artifacts": [
            {"path": "artifacts/model.bin", "role": "model", "sha256": sha,
             "bytes": len(model_bytes)},
        ],
    }
    (pkg / "model.json").write_text(json.dumps(manifest), encoding="utf-8")
    return pkg, request


def zip_pkg(pkg: pathlib.Path, *, nested=True, traversal=False) -> bytes:
    buf = io.BytesIO()
    prefix = f"{pkg.name}/" if nested else ""
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        for p in pkg.rglob("*"):
            if p.is_file():
                zf.write(p, prefix + p.relative_to(pkg).as_posix())
        if traversal:
            zf.writestr("../evil.txt", "bad")
    return buf.getvalue()


def write_dataset(site: pathlib.Path, dataset_id="test_ds", bars=None):
    bars = bars or [
        {"time": 1766700000000 + i * 300000, "open": 100 + i, "high": 102 + i,
         "low": 99 + i, "close": 101 + i, "volume": 1000 + i}
        for i in range(3)
    ]
    payload = {
        "meta": {
            "title": "Test", "symbol": "TEST · 5m", "short": "TEST", "timeframe": "5m",
            "intervalMs": 300000, "provider": "test", "bars": len(bars),
        },
        "bars": bars,
    }
    ds = site / "datasets"
    ds.mkdir(parents=True, exist_ok=True)
    (ds / f"{dataset_id}.js").write_text(
        "window.LUMEN_PINE = " + json.dumps(payload) + ";\n", encoding="utf-8")
    (ds / "manifest.json").write_text("[]", encoding="utf-8")
    return dataset_id


def make_manager(tmp_path):
    site = tmp_path / "site"
    site.mkdir()
    return model_packages.ModelManager(tmp_path, site_dir=site,
                                       models_dir=tmp_path / ".rhcharting" / "models")


def wait_job(mgr, job_id, timeout=60):
    deadline = time.time() + timeout
    while time.time() < deadline:
        job = mgr.get_job(job_id)
        if job["status"] != "running":
            return job
        time.sleep(0.05)
    raise AssertionError("Installationsjob nicht beendet")


def test_validate_manifest_and_artifact_integrity(tmp_path):
    pkg, _ = make_package(tmp_path)
    data = json.loads((pkg / "model.json").read_text(encoding="utf-8"))
    norm = model_packages.validate_manifest(data, package_dir=pkg)
    assert norm["id"] == "demo_model"
    assert norm["runtime"]["kind"] == "python"
    # falscher Hash
    pkg2, _ = make_package(tmp_path, model_id="bad_hash_model", bad_hash=True)
    data2 = json.loads((pkg2 / "model.json").read_text(encoding="utf-8"))
    with pytest.raises(model_packages.ModelError) as exc:
        model_packages.validate_manifest(data2, package_dir=pkg2)
    assert "Hash" in str(exc.value)
    # ungültiges Schema
    with pytest.raises(model_packages.ModelError):
        model_packages.validate_manifest({"schema": "wrong"})
    # Pfad-Traversal im Manifest
    data["artifacts"][0]["path"] = "../evil.bin"
    with pytest.raises(model_packages.ModelError):
        model_packages.validate_manifest(data, package_dir=pkg)


def test_stage_zip_rejects_invalid_and_traversal(tmp_path):
    mgr = make_manager(tmp_path)
    pkg, _ = make_package(tmp_path)
    with pytest.raises(model_packages.ModelError) as exc:
        mgr.stage_zip(b"not a zip", "x.zip")
    assert "ZIP" in str(exc.value)
    raw = zip_pkg(pkg, traversal=True)
    with pytest.raises(model_packages.ModelError) as exc:
        mgr.stage_zip(raw, "evil.zip")
    assert "Pfade" in str(exc.value)
    # gültiges ZIP (mit Top-Level-Ordner) wird gestaged, aber nicht installiert
    review = mgr.stage_zip(zip_pkg(pkg), "demo.zip")
    assert review["stagedId"]
    assert review["model"]["id"] == "demo_model"
    assert mgr.list_models() == []
    staged = mgr.staged_review(review["stagedId"])
    assert staged["model"]["version"] == "1.0.0"
    mgr.discard_staged(review["stagedId"])
    with pytest.raises(model_packages.ModelError):
        mgr.staged_review(review["stagedId"])


def test_install_smoke_run_visualize_and_remove(tmp_path):
    mgr = make_manager(tmp_path)
    pkg, _ = make_package(tmp_path)
    review = mgr.stage_zip(zip_pkg(pkg), "demo.zip")
    job = mgr.start_install_job(review["stagedId"])
    done = wait_job(mgr, job["id"])
    assert done["status"] == "done", done
    models = mgr.list_models()
    assert len(models) == 1
    assert models[0]["status"] == "bereit"
    assert models[0]["smokeOk"] is True
    # Dataset anlegen und Modell anwenden -> Bundle-Dataset
    ds_id = write_dataset(mgr.site_dir)
    res = mgr.run_model("demo_model", ds_id)
    assert res["datasetId"].startswith(ds_id)
    assert res["entry"]["bars"] == 3
    assert (mgr.site_dir / "datasets" / (res["datasetId"] + ".js")).is_file()
    manifest = json.loads((mgr.site_dir / "datasets" / "manifest.json").read_text(encoding="utf-8"))
    assert any(e["id"] == res["datasetId"] for e in manifest)
    # Entfernen erfordert Bestätigung und räumt Paket + erzeugtes Dataset auf
    with pytest.raises(model_packages.ModelError) as exc:
        mgr.remove_model("demo_model", confirm=False)
    assert "Bestätigung" in str(exc.value)
    removed = mgr.remove_model("demo_model", confirm=True)
    assert res["datasetId"] in removed["removedDatasets"]
    assert not (mgr.site_dir / "datasets" / (res["datasetId"] + ".js")).exists()
    assert mgr.list_models() == []
    assert not (mgr.models_dir / "demo_model").exists()


def test_apply_model_enriches_chart_without_new_dataset(tmp_path):
    mgr = make_manager(tmp_path)
    adapter = ADAPTER.replace("'signal': [0] * n,", "'signal': [0, -1, 1],")
    expected = dict(EXPECTED)
    expected["outputs"] = {"score": [0.25] * 3, "signal": [0, -1, 1]}
    pkg, _ = make_package(tmp_path, model_id="apply_model", adapter=adapter, expected=expected)
    review = mgr.stage_zip(zip_pkg(pkg), "apply.zip")
    done = wait_job(mgr, mgr.start_install_job(review["stagedId"])["id"])
    assert done["status"] == "done", done
    ds_id = write_dataset(mgr.site_dir)
    before_files = sorted(p.name for p in (mgr.site_dir / "datasets").iterdir())
    res = mgr.apply_model("apply_model", ds_id)
    after_files = sorted(p.name for p in (mgr.site_dir / "datasets").iterdir())
    assert before_files == after_files
    manifest = json.loads((mgr.site_dir / "datasets" / "manifest.json").read_text(encoding="utf-8"))
    assert manifest == []
    assert res["sourceDatasetId"] == ds_id
    assert res["summary"]["signals"] == 2
    # Werte und Signale liegen getrennt in eigenen Panes (Skala -1..1 für Signale).
    inds = {i["id"]: i for i in res["indicators"]}
    assert "MODEL_APPLY_MODEL_VAL" in inds and "MODEL_APPLY_MODEL_SIG" in inds
    sig_ind = inds["MODEL_APPLY_MODEL_SIG"]
    assert sig_ind["pane"] == "separate"
    assert sig_ind["range"] == {"min": -1, "max": 1}
    assert [l["label"] for l in sig_ind["levels"]] == ["Hoch", "Neutral", "Tief"]
    assert sig_ind["outputs"][0]["style"] == "histogram"
    # Signal-Marker für Preis-Chart: -1 -> Hoch am High, +1 -> Tief am Low.
    assert res["signals"] == [
        {"time": 1766700000000 + 1 * 300000, "price": 103.0, "kind": "high", "signal": -1},
        {"time": 1766700000000 + 2 * 300000, "price": 101.0, "kind": "low", "signal": 1},
    ]


def test_smoke_failure_marks_error_and_blocks_run(tmp_path):
    mgr = make_manager(tmp_path)
    pkg, _ = make_package(tmp_path, smoke_fail=True)
    review = mgr.stage_zip(zip_pkg(pkg), "demo.zip")
    job = mgr.start_install_job(review["stagedId"])
    done = wait_job(mgr, job["id"])
    assert done["status"] == "error"
    assert "Smoke-Test" in (done["error"] or "")
    models = mgr.list_models()
    assert models[0]["status"] == "fehler"
    ds_id = write_dataset(mgr.site_dir)
    with pytest.raises(model_packages.ModelError) as exc:
        mgr.run_model("demo_model", ds_id)
    assert "nicht bereit" in str(exc.value)


def test_adapter_timeout_and_missing_response(tmp_path):
    mgr = make_manager(tmp_path)
    slow = ADAPTER.replace("import argparse, json", "import argparse, json, time\ntime.sleep(5)")
    pkg, _ = make_package(tmp_path, model_id="slow_model", adapter=slow, timeout_s=1)
    # Smoke-Erwartung passt, aber Timeout
    review = mgr.stage_zip(zip_pkg(pkg), "slow.zip")
    done = wait_job(mgr, mgr.start_install_job(review["stagedId"])["id"])
    assert done["status"] == "error"
    assert "Timeout" in (done["error"] or "")


def test_invalid_output_validation(tmp_path):
    mgr = make_manager(tmp_path)
    pkg, _ = make_package(tmp_path)
    manifest = model_packages.validate_manifest(
        json.loads((pkg / "model.json").read_text(encoding="utf-8")), package_dir=pkg)
    good = {
        "schema": "rhcharting.model-output", "schema_version": 1,
        "model_id": "demo_model", "model_version": "1.0.0", "bars": 2,
        "outputs": {"score": [0.1, 0.2], "signal": [0, 1]},
    }
    model_packages.validate_output(manifest, good, 2)
    bad_len = {**good, "outputs": {"score": [0.1], "signal": [0, 1]}}
    with pytest.raises(model_packages.ModelError):
        model_packages.validate_output(manifest, bad_len, 2)
    bad_val = {**good, "outputs": {"score": [0.1, 2.5], "signal": [0, 1]}}
    with pytest.raises(model_packages.ModelError):
        model_packages.validate_output(manifest, bad_val, 2)
    bad_sig = {**good, "outputs": {"score": [0.1, 0.2], "signal": [0, 5]}}
    with pytest.raises(model_packages.ModelError):
        model_packages.validate_output(manifest, bad_sig, 2)


def test_model_manifest_feature_list_for_turning_point_example():
    """Das mitgelieferte erste Modellpaket ist gültig und hat konsistente Hashes."""
    pkg = ROOT / "model_examples" / "turning_point_baseline_opt"
    if not (pkg / "model.json").is_file():
        pytest.skip("Beispielpaket nicht vorhanden")
    manifest = json.loads((pkg / "model.json").read_text(encoding="utf-8"))
    norm = model_packages.validate_manifest(manifest, package_dir=pkg)
    assert norm["task"] == "turning_point"
    assert len(norm["outputs"]) == 7


def test_modelctl_validate_add_list_and_remove(tmp_path):
    import subprocess
    pkg, _ = make_package(tmp_path, model_id="cli_model")
    zip_path = tmp_path / "cli_model.zip"
    zip_path.write_bytes(zip_pkg(pkg))
    base = tmp_path / "cli_ws"
    (base / "site").mkdir(parents=True)

    def run(*args):
        return subprocess.run(
            [sys.executable, str(ROOT / "tools" / "modelctl.py"),
             "--base", str(base), *args],
            cwd=ROOT, capture_output=True, text=True, timeout=120,
        )

    p = run("validate", str(zip_path))
    assert p.returncode == 0, p.stderr
    assert "demo" in p.stdout.lower() or "cli_model" in p.stdout
    p = run("add", str(zip_path))
    assert p.returncode == 0, p.stderr
    assert "Installiert und getestet" in p.stdout
    p = run("list")
    assert p.returncode == 0
    listed = json.loads(p.stdout)
    assert listed[0]["id"] == "cli_model" and listed[0]["status"] == "bereit"
    p = run("remove", "cli_model")
    assert p.returncode != 0  # --confirm fehlt
    p = run("remove", "cli_model", "--confirm")
    assert p.returncode == 0, p.stderr
    assert json.loads(p.stdout)["ok"] is True
