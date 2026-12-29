"""Austauschbare Modellpakete (rhcharting.model v1).

Verwaltet Modell-Registry, ZIP-Staging, isolierte Installation (venv + Smoke-Test),
Adapter-Ausführung, Entfernen und die Übersetzung von Modell-Ausgaben in ein
RHCharting-Bundle v1. Siehe docs/rhcharting-model-package-v1.md.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import uuid
import venv
import zipfile
from datetime import datetime, timezone
from pathlib import Path

import bundle_io

MODEL_SCHEMA = "rhcharting.model"
REQUEST_SCHEMA = "rhcharting.model-request"
OUTPUT_SCHEMA = "rhcharting.model-output"
MODEL_ID_RE = re.compile(r"^[a-z][a-z0-9_-]{2,63}$")
VERSION_RE = re.compile(r"^\d+\.\d+\.\d+(?:[-+][A-Za-z0-9.-]+)?$")
OUT_KEY_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]{0,40}$")
STAGED_RE = re.compile(r"^[a-f0-9]{8,32}$")
JOB_RE = re.compile(r"^[a-f0-9]{8,32}$")
DATASET_RE = re.compile(r"^[a-zA-Z0-9_-]{1,120}$")
SAFE_PATH_RE = re.compile(r"^[A-Za-z0-9_. /-]+$")
OUTPUT_KINDS = ("probability", "signal", "value", "boolean")
MAX_ZIP_BYTES = 256 * 1024 * 1024
MAX_EXTRACTED_BYTES = 512 * 1024 * 1024
MAX_ZIP_FILES = 5000


class ModelError(ValueError):
    """Fachlicher Validierungs-/Installationsfehler (deutsch, ohne Pfade)."""


def _now_iso():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _read_json(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def _write_json(path, obj):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix=path.name + ".", suffix=".tmp", dir=str(path.parent))
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(obj, f, indent=2, ensure_ascii=False)
            f.write("\n")
        os.replace(tmp, path)
    finally:
        if os.path.exists(tmp):
            try:
                os.remove(tmp)
            except OSError:
                pass


def _sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def _safe_rel(path, field):
    if not isinstance(path, str) or not path.strip() or path.strip() != path:
        raise ModelError(f"{field}: relativer Pfad erforderlich")
    if path.startswith(("/", "\\")) or "\\" in path or re.match(r"^[A-Za-z]:", path):
        raise ModelError(f"{field}: absoluter oder ungültiger Pfad")
    parts = path.split("/")
    if any(p in ("", ".", "..") for p in parts):
        raise ModelError(f"{field}: ungültiger Pfad")
    return path


def _inside(base, rel):
    base = Path(base).resolve()
    target = (base / rel).resolve()
    try:
        target.relative_to(base)
    except ValueError:
        raise ModelError(f"Pfad außerhalb der Paketwurzel: {rel}")
    return target


def _is_number(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def _is_finite_number(v):
    return _is_number(v) and (v == v) and v not in (float("inf"), float("-inf"))


def _validate_outputs(outputs):
    if not isinstance(outputs, list) or not outputs:
        raise ModelError("outputs: nichtleere Liste erforderlich")
    seen = set()
    out = []
    for i, o in enumerate(outputs):
        if not isinstance(o, dict):
            raise ModelError(f"outputs[{i}]: Objekt erforderlich")
        key = o.get("key")
        if not isinstance(key, str) or not OUT_KEY_RE.fullmatch(key):
            raise ModelError(f"outputs[{i}].key: ungültig")
        if key in seen:
            raise ModelError(f"outputs[{i}].key: doppelt ({key!r})")
        seen.add(key)
        kind = o.get("kind")
        if kind not in OUTPUT_KINDS:
            raise ModelError(f"outputs[{i}].kind: einer von {', '.join(OUTPUT_KINDS)}")
        label = o.get("label")
        if not isinstance(label, str) or not label.strip():
            raise ModelError(f"outputs[{i}].label: erforderlich")
        entry = {
            "key": key,
            "label": label.strip(),
            "kind": kind,
            "nullable": bool(o.get("nullable", False)),
        }
        for opt in ("semantic", "pane", "style", "color"):
            if o.get(opt) is not None:
                entry[opt] = str(o[opt])
        if o.get("range") is not None:
            r = o["range"]
            if (not isinstance(r, list) or len(r) != 2
                    or not all(_is_number(x) for x in r) or r[0] >= r[1]):
                raise ModelError(f"outputs[{i}].range: [min,max] mit min<max erforderlich")
            entry["range"] = [r[0], r[1]]
        if o.get("values") is not None:
            vals = o["values"]
            if not isinstance(vals, list) or not vals or not all(_is_number(x) for x in vals):
                raise ModelError(f"outputs[{i}].values: nichtleere Zahlenliste erforderlich")
            entry["values"] = vals
        if kind in ("probability", "value") and "range" not in entry:
            entry["range"] = [0, 1] if kind == "probability" else None
            if entry["range"] is None:
                entry.pop("range")
        out.append(entry)
    return out


def _validate_runtime(runtime):
    if not isinstance(runtime, dict):
        raise ModelError("runtime: Objekt erforderlich")
    kind = runtime.get("kind")
    if kind not in ("python", "command"):
        raise ModelError("runtime.kind: 'python' oder 'command' erforderlich")
    entry = {"kind": kind, "timeout_s": runtime.get("timeout_s", 180),
             "system_site_packages": bool(runtime.get("system_site_packages", False))}
    try:
        entry["timeout_s"] = float(entry["timeout_s"])
    except Exception:
        raise ModelError("runtime.timeout_s: Zahl erforderlich")
    if not (1 <= entry["timeout_s"] <= 3600):
        raise ModelError("runtime.timeout_s: zwischen 1 und 3600 Sekunden")
    if kind == "python":
        py = runtime.get("python")
        if not isinstance(py, str) or not re.fullmatch(r"\d+\.\d+", py):
            raise ModelError("runtime.python: Minor-Version wie '3.13' erforderlich")
        if not isinstance(runtime.get("requirements"), str):
            raise ModelError("runtime.requirements: Pfad erforderlich")
        if not isinstance(runtime.get("entrypoint"), str):
            raise ModelError("runtime.entrypoint: Pfad erforderlich")
        entry["python"] = py
        entry["requirements"] = _safe_rel(runtime["requirements"], "runtime.requirements")
        entry["entrypoint"] = _safe_rel(runtime["entrypoint"], "runtime.entrypoint")
    else:
        cmd = runtime.get("command")
        if (not isinstance(cmd, list) or not cmd
                or not all(isinstance(x, str) and x for x in cmd)):
            raise ModelError("runtime.command: nichtleere Befehlsliste erforderlich")
        entry["command"] = list(cmd)
    sys_pkgs = runtime.get("system_packages") or []
    if not isinstance(sys_pkgs, list):
        raise ModelError("runtime.system_packages: Liste erforderlich")
    clean_sys = []
    for i, p in enumerate(sys_pkgs):
        if not isinstance(p, dict) or not isinstance(p.get("name"), str) or not p["name"].strip():
            raise ModelError(f"runtime.system_packages[{i}].name: erforderlich")
        item = {"name": p["name"].strip()}
        for opt in ("reason", "apt", "brew"):
            if p.get(opt) is not None:
                item[opt] = str(p[opt])
        clean_sys.append(item)
    entry["system_packages"] = clean_sys
    return entry


def validate_manifest(manifest, package_dir=None):
    """Prüft model.json (und optional Dateien/Hashes) und liefert normalisierte Daten."""
    if not isinstance(manifest, dict):
        raise ModelError("model.json: JSON-Objekt erforderlich")
    if manifest.get("schema") != MODEL_SCHEMA:
        raise ModelError(f"schema: exakt {MODEL_SCHEMA!r} erforderlich")
    if manifest.get("schema_version") != 1 or isinstance(manifest.get("schema_version"), bool):
        raise ModelError("schema_version: 1 erforderlich")
    mid = manifest.get("id")
    if not isinstance(mid, str) or not MODEL_ID_RE.fullmatch(mid):
        raise ModelError("id: ungültig (a-z, 0-9, _ und -, 3-64 Zeichen, Buchstabe am Anfang)")
    name = manifest.get("name")
    if not isinstance(name, str) or not name.strip():
        raise ModelError("name: erforderlich")
    version = manifest.get("version")
    if not isinstance(version, str) or not VERSION_RE.fullmatch(version):
        raise ModelError("version: SemVer wie '1.0.0' erforderlich")
    task = manifest.get("task")
    if not isinstance(task, str) or not task.strip():
        raise ModelError("task: erforderlich")
    runtime = _validate_runtime(manifest.get("runtime"))
    inputs = manifest.get("inputs")
    if not isinstance(inputs, dict):
        raise ModelError("inputs: Objekt erforderlich")
    cols = inputs.get("columns")
    if not isinstance(cols, list) or not cols or not all(isinstance(c, str) for c in cols):
        raise ModelError("inputs.columns: nichtleere Liste erforderlich")
    if not {"t", "o", "h", "l", "c", "v"}.issubset(set(cols)):
        raise ModelError("inputs.columns: t,o,h,l,c,v erforderlich")
    opt_cols = inputs.get("optional_columns") or []
    if not isinstance(opt_cols, list) or not all(isinstance(c, str) for c in opt_cols):
        raise ModelError("inputs.optional_columns: Liste von Strings erforderlich")
    try:
        warmup = int(inputs.get("warmup_bars", 0))
        min_bars = int(inputs.get("min_bars", 1))
    except Exception:
        raise ModelError("inputs.warmup_bars/min_bars: Ganzzahlen erforderlich")
    if warmup < 0 or min_bars < 1:
        raise ModelError("inputs.warmup_bars/min_bars: ungültig")
    tfs = inputs.get("timeframes") or []
    if not isinstance(tfs, list) or not all(isinstance(x, str) for x in tfs):
        raise ModelError("inputs.timeframes: Liste von Strings erforderlich")
    outputs = _validate_outputs(manifest.get("outputs"))
    norm_inputs = {
        "columns": list(cols),
        "optional_columns": list(opt_cols),
        "warmup_bars": warmup,
        "min_bars": min_bars,
        "timeframes": list(tfs),
    }
    if inputs.get("notes") is not None:
        norm_inputs["notes"] = str(inputs["notes"])

    evaluation = manifest.get("evaluation")
    if task == "turning_point":
        if not isinstance(evaluation, dict) or evaluation.get("type") != "turning_point":
            raise ModelError("evaluation: type 'turning_point' erforderlich")
        if not isinstance(evaluation.get("label_rule"), dict):
            raise ModelError("evaluation.label_rule: Objekt erforderlich")
        sem = {o.get("semantic") for o in outputs}
        for need in ("high_probability", "neutral_probability", "low_probability", "signal"):
            if need not in sem:
                raise ModelError(f"outputs: semantic {need!r} erforderlich")
    elif evaluation is not None and not isinstance(evaluation, dict):
        raise ModelError("evaluation: Objekt erforderlich")

    verification = manifest.get("verification")
    if not isinstance(verification, dict):
        raise ModelError("verification: Objekt erforderlich")
    smoke_req = _safe_rel(verification.get("smoke_request"), "verification.smoke_request")
    smoke_exp = _safe_rel(verification.get("smoke_expected"), "verification.smoke_expected")
    tol = verification.get("tolerance") or {}
    if not isinstance(tol, dict):
        raise ModelError("verification.tolerance: Objekt erforderlich")
    norm_tol = {
        "probability_abs": float(tol.get("probability_abs", 1e-4)),
        "value_abs": float(tol.get("value_abs", 1e-6)),
        "signal_exact": bool(tol.get("signal_exact", True)),
    }

    artifacts = manifest.get("artifacts")
    if not isinstance(artifacts, list) or not artifacts:
        raise ModelError("artifacts: nichtleere Liste erforderlich")
    norm_artifacts = []
    for i, a in enumerate(artifacts):
        if not isinstance(a, dict):
            raise ModelError(f"artifacts[{i}]: Objekt erforderlich")
        rel = _safe_rel(a.get("path"), f"artifacts[{i}].path")
        sha = a.get("sha256")
        if not isinstance(sha, str) or not re.fullmatch(r"[a-fA-F0-9]{64}", sha):
            raise ModelError(f"artifacts[{i}].sha256: 64 Hex-Zeichen erforderlich")
        size = a.get("bytes")
        if isinstance(size, bool) or not isinstance(size, int) or size < 0:
            raise ModelError(f"artifacts[{i}].bytes: nichtnegative Ganzzahl erforderlich")
        item = {"path": rel, "sha256": sha.lower(), "bytes": size}
        if a.get("role") is not None:
            item["role"] = str(a["role"])
        norm_artifacts.append(item)

    norm = {
        "schema": MODEL_SCHEMA,
        "schema_version": 1,
        "id": mid,
        "name": name.strip(),
        "version": version,
        "task": task.strip(),
        "runtime": runtime,
        "inputs": norm_inputs,
        "outputs": outputs,
        "verification": {
            "smoke_request": smoke_req,
            "smoke_expected": smoke_exp,
            "tolerance": norm_tol,
        },
        "artifacts": norm_artifacts,
    }
    for opt in ("provider", "description", "created_at"):
        if manifest.get(opt) is not None:
            norm[opt] = manifest[opt]
    if evaluation is not None:
        norm["evaluation"] = evaluation
    if manifest.get("training") is not None:
        if not isinstance(manifest["training"], dict):
            raise ModelError("training: Objekt erforderlich")
        norm["training"] = manifest["training"]
    if manifest.get("reference_metrics") is not None:
        if not isinstance(manifest["reference_metrics"], dict):
            raise ModelError("reference_metrics: Objekt erforderlich")
        norm["reference_metrics"] = manifest["reference_metrics"]

    if package_dir is not None:
        _verify_package_files(Path(package_dir), norm)
    return norm


def _verify_package_files(package_dir, norm):
    package_dir = Path(package_dir).resolve()
    if not (package_dir / "model.json").is_file():
        raise ModelError("model.json fehlt in der Paketwurzel")
    seen_paths = set()
    for a in norm["artifacts"]:
        target = _inside(package_dir, a["path"])
        if not target.is_file():
            raise ModelError(f"Artefakt fehlt: {a['path']}")
        if target.stat().st_size != a["bytes"]:
            raise ModelError(f"Artefakt-Größe stimmt nicht: {a['path']}")
        if _sha256(target) != a["sha256"]:
            raise ModelError(f"Artefakt-Hash stimmt nicht: {a['path']}")
        seen_paths.add(str(target))
    if norm["runtime"]["kind"] == "python":
        req = _inside(package_dir, norm["runtime"]["requirements"])
        entry = _inside(package_dir, norm["runtime"]["entrypoint"])
        for rel, path in ((norm["runtime"]["requirements"], req),
                          (norm["runtime"]["entrypoint"], entry)):
            if not path.is_file():
                raise ModelError(f"Runtime-Datei fehlt: {rel}")
    smoke_req = _inside(package_dir, norm["verification"]["smoke_request"])
    smoke_exp = _inside(package_dir, norm["verification"]["smoke_expected"])
    for rel, path in ((norm["verification"]["smoke_request"], smoke_req),
                      (norm["verification"]["smoke_expected"], smoke_exp)):
        if not path.is_file():
            raise ModelError(f"Verification-Datei fehlt: {rel}")
    return seen_paths


def _python_version():
    return f"{os.sys.version_info.major}.{os.sys.version_info.minor}"


def _requirements_lines(req_path):
    lines = []
    for raw in Path(req_path).read_text(encoding="utf-8").splitlines():
        line = raw.split("#", 1)[0].strip()
        if line:
            lines.append(line)
    return lines


def _read_json_safe(path):
    try:
        return _read_json(path)
    except Exception:
        return None


def _dataset_payload(site_dir, dataset_id):
    if not DATASET_RE.fullmatch(str(dataset_id or "")):
        raise ModelError("datasetId: ungültig")
    path = Path(site_dir) / "datasets" / f"{dataset_id}.js"
    if not path.is_file():
        raise ModelError(f"Dataset nicht gefunden: {dataset_id}")
    text = path.read_text(encoding="utf-8")
    m = re.search(r"window\.LUMEN_PINE\s*=\s*(\{.*\})\s*;?\s*$", text, re.S)
    if not m:
        raise ModelError("Dataset-Datei ist ungültig")
    try:
        payload = json.loads(m.group(1))
    except Exception as e:
        raise ModelError(f"Dataset konnte nicht gelesen werden: {e}")
    if not isinstance(payload, dict) or not isinstance(payload.get("bars"), list):
        raise ModelError("Dataset enthält keine Bars")
    return payload


def _bars_for_request(payload):
    bars = []
    for i, b in enumerate(payload.get("bars") or []):
        try:
            t = int(b["time"])
            o, h, l, c = float(b["open"]), float(b["high"]), float(b["low"]), float(b["close"])
            v = float(b.get("volume", 0.0) or 0.0)
        except Exception:
            raise ModelError(f"Bar {i} im Dataset ungültig")
        item = {"t": t, "o": o, "h": h, "l": l, "c": c, "v": v}
        if b.get("vw") is not None:
            item["vw"] = float(b["vw"])
        bars.append(item)
    return bars


def validate_output(manifest, response, n_bars):
    """Prüft rhcharting.model-output v1 gegen Manifest und Bar-Anzahl."""
    if not isinstance(response, dict):
        raise ModelError("Antwort: JSON-Objekt erforderlich")
    if response.get("schema") != OUTPUT_SCHEMA:
        raise ModelError(f"Antwort-schema: {OUTPUT_SCHEMA!r} erforderlich")
    if response.get("schema_version") != 1:
        raise ModelError("Antwort-schema_version: 1 erforderlich")
    if response.get("model_id") != manifest["id"]:
        raise ModelError("Antwort-model_id passt nicht zum Manifest")
    if response.get("model_version") is not None and response.get("model_version") != manifest["version"]:
        raise ModelError("Antwort-model_version passt nicht zum Manifest")
    if response.get("bars") != n_bars:
        raise ModelError(f"Antwort-bars ({response.get('bars')}) != Eingabe ({n_bars})")
    outputs = response.get("outputs")
    if not isinstance(outputs, dict):
        raise ModelError("outputs: Objekt erforderlich")
    declared = {o["key"]: o for o in manifest["outputs"]}
    extra = sorted(set(outputs) - set(declared))
    if extra:
        raise ModelError(f"unerwartete Ausgaben: {', '.join(extra)}")
    for key, spec in declared.items():
        if key not in outputs:
            raise ModelError(f"Ausgabe fehlt: {key}")
        vals = outputs[key]
        if not isinstance(vals, list) or len(vals) != n_bars:
            raise ModelError(f"Ausgabe {key}: Liste mit {n_bars} Werten erforderlich")
        kind = spec["kind"]
        nullable = spec.get("nullable", False)
        allowed = set(spec.get("values") or [])
        rng = spec.get("range")
        for i, v in enumerate(vals):
            if v is None:
                if not nullable:
                    raise ModelError(f"Ausgabe {key}[{i}]: null nicht erlaubt")
                continue
            if kind == "boolean":
                if not isinstance(v, bool):
                    raise ModelError(f"Ausgabe {key}[{i}]: boolean erforderlich")
                continue
            if not _is_finite_number(v):
                raise ModelError(f"Ausgabe {key}[{i}]: endliche Zahl oder null erforderlich")
            if allowed and v not in allowed:
                raise ModelError(f"Ausgabe {key}[{i}]: Wert {v!r} nicht erlaubt")
            if rng is not None and not (rng[0] - 1e-6 <= float(v) <= rng[1] + 1e-6):
                raise ModelError(f"Ausgabe {key}[{i}]: Wert {v!r} außerhalb {rng}")
            if kind == "probability" and not (0.0 <= float(v) <= 1.0 + 1e-6):
                raise ModelError(f"Ausgabe {key}[{i}]: Wahrscheinlichkeit außerhalb [0,1]")
    # Probability rows must sum to ~1 where all probability outputs are non-null.
    prob_specs = [o for o in manifest["outputs"] if o["kind"] == "probability"]
    if prob_specs:
        keys = [o["key"] for o in prob_specs]
        for i in range(n_bars):
            vals = [outputs[k][i] for k in keys]
            if all(v is not None for v in vals):
                if abs(sum(float(v) for v in vals) - 1.0) > 1e-4:
                    raise ModelError(f"Wahrscheinlichkeiten bei Bar {i} summieren nicht zu 1")
            elif any(v is not None for v in vals):
                raise ModelError(f"Wahrscheinlichkeiten bei Bar {i}: teilweise null")
    return response


def compare_output(expected, actual, manifest):
    """Vergleicht Smoke-Erwartung und tatsächliche Antwort. Liefert Liste von Fehlern."""
    tol = manifest["verification"]["tolerance"]
    errors = []
    try:
        validate_output(manifest, expected, expected.get("bars") if isinstance(expected, dict) else -1)
    except ModelError as e:
        return [f"smoke_expected ungültig: {e}"]
    if not isinstance(actual, dict) or actual.get("outputs") is None:
        return ["Antwort enthält keine outputs"]
    exp_out = expected["outputs"]
    act_out = actual.get("outputs") if isinstance(actual.get("outputs"), dict) else {}
    for spec in manifest["outputs"]:
        key, kind = spec["key"], spec["kind"]
        ev = exp_out.get(key)
        av = act_out.get(key)
        if not isinstance(av, list) or len(av) != len(ev):
            errors.append(f"{key}: Länge/Struktur weicht ab")
            continue
        for i, (e, a) in enumerate(zip(ev, av)):
            if (e is None) != (a is None):
                errors.append(f"{key}[{i}]: null-Muster weicht ab")
                break
            if e is None:
                continue
            if kind == "boolean":
                if bool(e) != bool(a):
                    errors.append(f"{key}[{i}]: boolean weicht ab")
                    break
            elif kind == "signal" and tol.get("signal_exact", True):
                if e != a:
                    errors.append(f"{key}[{i}]: Signal {a!r} != {e!r}")
                    break
            else:
                limit = tol.get("probability_abs", 1e-4) if kind == "probability" else tol.get("value_abs", 1e-6)
                if not _is_finite_number(a) or abs(float(a) - float(e)) > float(limit):
                    errors.append(f"{key}[{i}]: Abweichung {a!r} vs {e!r} (> {limit})")
                    break
    return errors[:10]


class ModelManager:
    def __init__(self, base_dir, site_dir=None, models_dir=None):
        self.base_dir = Path(base_dir).resolve()
        self.site_dir = Path(site_dir or (self.base_dir / "site")).resolve()
        env_dir = os.environ.get("RHCHARTING_MODEL_DIR")
        if models_dir is None and env_dir:
            models_dir = env_dir
        if models_dir is None:
            models_dir = self.base_dir / ".rhcharting" / "models"
        self.models_dir = Path(models_dir)
        if not self.models_dir.is_absolute():
            self.models_dir = self.base_dir / self.models_dir
        self.models_dir = self.models_dir.resolve()
        self.staging_dir = self.models_dir / ".staging"
        self.results_dir = self.base_dir / "results" / "models"
        self._lock = threading.RLock()
        self._jobs = {}
        self._jobs_lock = threading.Lock()

    # -- jobs ---------------------------------------------------------------
    def _new_job(self, kind, target=""):
        job_id = uuid.uuid4().hex[:16]
        job = {
            "id": job_id, "kind": kind, "target": target, "status": "running",
            "progress": "gestartet", "log": [], "result": None, "error": None,
            "createdAt": _now_iso(), "updatedAt": _now_iso(),
        }
        with self._jobs_lock:
            self._jobs[job_id] = job
        return job

    def _job_log(self, job, message):
        if job is None:
            return
        with self._jobs_lock:
            job["log"].append(f"{_now_iso()} {message}")
            job["log"] = job["log"][-200:]
            job["progress"] = message
            job["updatedAt"] = _now_iso()

    def _job_finish(self, job, status, result=None, error=None):
        if job is None:
            return
        with self._jobs_lock:
            job["status"] = status
            job["result"] = result
            job["error"] = error
            job["updatedAt"] = _now_iso()

    def get_job(self, job_id):
        if not isinstance(job_id, str) or not JOB_RE.fullmatch(job_id):
            raise ModelError("Job-ID ungültig")
        with self._jobs_lock:
            job = self._jobs.get(job_id)
            if not job:
                raise ModelError("Job nicht gefunden")
            return json.loads(json.dumps(job, ensure_ascii=False))

    # -- staging / upload ---------------------------------------------------
    def stage_zip(self, raw, filename=""):
        if not isinstance(raw, (bytes, bytearray)) or not raw:
            raise ModelError("ZIP-Datei ist leer")
        if len(raw) > MAX_ZIP_BYTES:
            raise ModelError(f"ZIP zu groß (max. {MAX_ZIP_BYTES // (1024 * 1024)} MB)")
        if bytes(raw[:4]) not in (b"PK\x03\x04", b"PK\x05\x06", b"PK\x07\x08"):
            raise ModelError("Datei ist kein gültiges ZIP-Archiv")
        try:
            zf = zipfile.ZipFile(io_bytes(raw))
        except Exception:
            raise ModelError("Datei ist kein gültiges ZIP-Archiv")
        with zf:
            infos = zf.infolist()
            if not infos:
                raise ModelError("ZIP ist leer")
            if len(infos) > MAX_ZIP_FILES:
                raise ModelError("ZIP enthält zu viele Dateien")
            total = 0
            for info in infos:
                if info.is_dir():
                    continue
                mode = (info.external_attr >> 16) & 0o170000
                if mode == 0o120000:
                    raise ModelError("ZIP enthält symbolische Links")
                name = info.filename.replace("\\", "/")
                if name.startswith("/") or re.match(r"^[A-Za-z]:", name):
                    raise ModelError("ZIP enthält absolute Pfade")
                parts = name.split("/")
                if any(p in ("", ".", "..") for p in parts):
                    raise ModelError("ZIP enthält ungültige Pfade")
                total += info.file_size
                if total > MAX_EXTRACTED_BYTES:
                    raise ModelError("ZIP entpackt zu groß")
            staged_id = uuid.uuid4().hex[:16]
            self.staging_dir.mkdir(parents=True, exist_ok=True)
            dest = self.staging_dir / staged_id
            dest.mkdir(parents=True)
            try:
                for info in infos:
                    if info.is_dir():
                        continue
                    name = info.filename.replace("\\", "/")
                    target = (dest / name).resolve()
                    try:
                        target.relative_to(dest.resolve())
                    except ValueError:
                        raise ModelError("ZIP enthält ungültige Pfade")
                    target.parent.mkdir(parents=True, exist_ok=True)
                    with zf.open(info) as src, open(target, "wb") as out:
                        shutil.copyfileobj(src, out)
                root = self._find_package_root(dest)
                manifest = _read_json(root / "model.json")
                norm = validate_manifest(manifest, package_dir=root)
                review = self._review(norm, filename=filename, root=root)
                _write_json(dest / "stage.json", {
                    "stagedId": staged_id, "root": str(root.relative_to(dest)),
                    "createdAt": _now_iso(), "filename": os.path.basename(str(filename or "")),
                    "review": review,
                })
                return {"stagedId": staged_id, **review}
            except Exception:
                shutil.rmtree(dest, ignore_errors=True)
                raise

    def _find_package_root(self, dest):
        if (dest / "model.json").is_file():
            return dest
        candidates = [p.parent for p in dest.rglob("model.json")]
        if len(candidates) == 1:
            root = candidates[0]
            if root.parent == dest:
                return root
        raise ModelError("model.json muss in der Paketwurzel (oder einem einzelnen Top-Level-Ordner) liegen")

    def _review(self, norm, filename="", root=None):
        warnings = []
        existing = self.models_dir / norm["id"]
        if existing.exists():
            old = self._install_status(norm["id"])
            if old.get("version") == norm["version"]:
                warnings.append(f"Modell {norm['id']} {norm['version']} ist bereits installiert")
            else:
                warnings.append(f"Modell {norm['id']} wird von Version {old.get('version', '?')} aktualisiert")
        deps = {"requirements": [], "systemPackages": norm["runtime"].get("system_packages", [])}
        if norm["runtime"]["kind"] == "python" and root is not None:
            req_path = Path(root) / norm["runtime"]["requirements"]
            if req_path.is_file():
                deps["requirements"] = _requirements_lines(req_path)
        return {
            "model": {
                "id": norm["id"], "name": norm["name"], "version": norm["version"],
                "provider": norm.get("provider", ""), "task": norm["task"],
                "description": norm.get("description", ""),
                "timeframes": norm["inputs"]["timeframes"],
                "warmup_bars": norm["inputs"]["warmup_bars"],
                "outputs": [{"key": o["key"], "label": o["label"], "kind": o["kind"]} for o in norm["outputs"]],
                "artifacts": [{"path": a["path"], "role": a.get("role", ""), "bytes": a["bytes"]} for a in norm["artifacts"]],
                "runtime": {"kind": norm["runtime"]["kind"],
                            "python": norm["runtime"].get("python", ""),
                            "timeout_s": norm["runtime"]["timeout_s"]},
                "evaluation": norm.get("evaluation"),
                "training": norm.get("training"),
                "reference_metrics": norm.get("reference_metrics"),
            },
            "dependencies": deps,
            "warnings": warnings,
            "filename": os.path.basename(str(filename or "")),
            "staged": True,
        }

    def _staged_file(self, staged_id, rel):
        return self.staging_dir / staged_id / rel if rel else self.staging_dir / staged_id

    def _read_staged(self, staged_id):
        if not isinstance(staged_id, str) or not STAGED_RE.fullmatch(staged_id):
            raise ModelError("Staged-ID ungültig")
        dest = self.staging_dir / staged_id
        meta = _read_json_safe(dest / "stage.json")
        if not meta:
            raise ModelError("Staging nicht gefunden")
        root = dest / str(meta.get("root") or ".")
        if not (root / "model.json").is_file():
            raise ModelError("Staging unvollständig")
        return dest, root, meta

    def staged_review(self, staged_id):
        dest, root, meta = self._read_staged(staged_id)
        manifest = validate_manifest(_read_json(root / "model.json"), package_dir=root)
        review = self._review(manifest, filename=meta.get("filename", ""), root=root)
        return {"stagedId": staged_id, **review}

    def discard_staged(self, staged_id):
        dest, _, _ = self._read_staged(staged_id)
        shutil.rmtree(dest, ignore_errors=True)
        return {"ok": True, "stagedId": staged_id}

    # -- install ------------------------------------------------------------
    def _install_status(self, model_id):
        path = self.models_dir / model_id / ".install.json"
        data = _read_json_safe(path)
        return data if isinstance(data, dict) else {"status": "gestaged"}

    def _set_install_status(self, model_id, **data):
        base = self._install_status(model_id)
        base.update(data)
        base["updatedAt"] = _now_iso()
        _write_json(self.models_dir / model_id / ".install.json", base)
        return base

    def start_install_job(self, staged_id):
        staged_id = str(staged_id or "")
        # Validate stage before background start so HTTP errors are immediate.
        root = self._read_staged(staged_id)[1]
        manifest = validate_manifest(_read_json(root / "model.json"), package_dir=root)
        job = self._new_job("install", manifest["id"])
        t = threading.Thread(target=self._install_worker, args=(staged_id, job), daemon=True)
        t.start()
        return job

    def _install_worker(self, staged_id, job):
        try:
            res = self._install_staged_sync(staged_id, job=job)
            self._job_finish(job, "done", result=res)
        except Exception as e:
            self._job_finish(job, "error", error=str(e))

    def _install_staged_sync(self, staged_id, job=None):
        dest, root, _meta = self._read_staged(staged_id)
        manifest = validate_manifest(_read_json(root / "model.json"), package_dir=root)
        mid = manifest["id"]
        self._job_log(job, f"Paket {mid} {manifest['version']} validiert")
        self.models_dir.mkdir(parents=True, exist_ok=True)
        target = self.models_dir / mid
        if target.exists():
            shutil.rmtree(target)
        shutil.copytree(root, target)
        self._set_install_status(mid, status="installiert", version=manifest["version"],
                                 name=manifest["name"], installedAt=_now_iso())
        try:
            if manifest["runtime"]["kind"] == "python":
                self._install_python_env(target, manifest, job)
            else:
                self._check_command_runtime(manifest)
            self._job_log(job, "Smoke-Test läuft")
            self._run_smoke_test(target, manifest, job)
            self._set_install_status(mid, status="bereit", version=manifest["version"],
                                     name=manifest["name"], smokeOk=True, error=None)
            self._job_log(job, "Smoke-Test erfolgreich")
            shutil.rmtree(dest, ignore_errors=True)
            return {"modelId": mid, "version": manifest["version"], "status": "bereit"}
        except Exception as e:
            self._set_install_status(mid, status="fehler", version=manifest["version"],
                                     name=manifest["name"], smokeOk=False, error=str(e))
            self._job_log(job, f"Fehler: {e}")
            raise

    def _venv_python(self, package_dir):
        if os.name == "nt":
            return Path(package_dir) / ".venv" / "Scripts" / "python.exe"
        return Path(package_dir) / ".venv" / "bin" / "python"

    def _install_python_env(self, package_dir, manifest, job=None):
        py_version = manifest["runtime"]["python"]
        if py_version != _python_version():
            raise ModelError(
                f"Python {py_version} benötigt, in RHCharting läuft {_python_version()}"
            )
        req_path = Path(package_dir) / manifest["runtime"]["requirements"]
        reqs = _requirements_lines(req_path)
        self._job_log(job, "Erstelle isolierte Python-Umgebung")
        builder = venv.EnvBuilder(
            with_pip=False,
            clear=False,
            system_site_packages=bool(manifest["runtime"].get("system_site_packages", False)),
        )
        try:
            builder.create(str(Path(package_dir) / ".venv"))
        except Exception as e:
            raise ModelError(f"venv konnte nicht erstellt werden: {e}")
        py = self._venv_python(package_dir)
        if not py.is_file():
            raise ModelError("venv-Python nicht gefunden")
        if reqs:
            self._job_log(job, f"Installiere {len(reqs)} Python-Paket(e)")
            # Bevorzugt globales pip mit --python (unabhängig von ensurepip im venv);
            # Fallback: pip innerhalb des venv (falls vorhanden).
            base = ["install", "--disable-pip-version-check", "-r", str(req_path)]
            attempts = []
            try:
                probe = subprocess.run([sys.executable, "-m", "pip", "--help"],
                                       capture_output=True, text=True, timeout=20)
                if "--python" in (probe.stdout + probe.stderr):
                    attempts.append([sys.executable, "-m", "pip", "--python", str(py)] + base)
            except Exception:
                pass
            attempts.append([str(py), "-m", "pip"] + base)
            proc = None
            for cmd in attempts:
                proc = subprocess.run(cmd, cwd=str(package_dir), capture_output=True, text=True,
                                      timeout=900)
                if proc.returncode == 0:
                    break
            tail = ((proc.stdout if proc else "") + "\n" + (proc.stderr if proc else "")).strip().splitlines()[-25:]
            for line in tail:
                self._job_log(job, "pip: " + line)
            if proc is None or proc.returncode != 0:
                code = proc.returncode if proc else "?"
                hints = manifest["runtime"].get("system_packages") or []
                hint = ""
                if hints:
                    hint = " | Systempakete prüfen: " + ", ".join(
                        f"{p['name']} (apt: {p.get('apt', '-')})" for p in hints)
                raise ModelError(f"pip install fehlgeschlagen (Exit {code}){hint}")

    def _check_command_runtime(self, manifest):
        cmd = manifest["runtime"]["command"]
        exe = cmd[0]
        if not (os.path.isabs(exe) or shutil.which(exe)):
            raise ModelError(f"Befehl nicht gefunden: {exe}")

    def _adapter_command(self, package_dir, manifest, request_path, response_path):
        rt = manifest["runtime"]
        if rt["kind"] == "python":
            py = self._venv_python(package_dir)
            if not py.is_file():
                raise ModelError("Modellumgebung fehlt (bitte neu installieren)")
            return [str(py), str(Path(package_dir) / rt["entrypoint"]),
                    "--request", str(request_path), "--response", str(response_path)]
        rep = {
            "{request}": str(request_path),
            "{response}": str(response_path),
            "{package}": str(Path(package_dir).resolve()),
        }
        out = []
        for part in rt["command"]:
            for k, v in rep.items():
                part = part.replace(k, v)
            out.append(part)
        return out

    def _execute_adapter(self, package_dir, manifest, request):
        cmd = self._adapter_command(package_dir, manifest, "REQ", "RESP")
        with tempfile.TemporaryDirectory(prefix="rh-model-") as td:
            req_path = Path(td) / "request.json"
            resp_path = Path(td) / "response.json"
            _write_json(req_path, request)
            cmd = [c.replace("REQ", str(req_path)).replace("RESP", str(resp_path)) for c in cmd]
            env = {k: v for k, v in os.environ.items()
                   if not k.startswith(("RH_AGENT", "GITHUB_TOKEN", "GH_TOKEN"))}
            env["PYTHONDONTWRITEBYTECODE"] = "1"
            try:
                proc = subprocess.run(cmd, cwd=str(package_dir), capture_output=True, text=True,
                                      timeout=manifest["runtime"]["timeout_s"], env=env)
            except subprocess.TimeoutExpired:
                raise ModelError("Adapter-Timeout")
            if proc.returncode != 0:
                msg = (proc.stderr or proc.stdout or "").strip().splitlines()
                raise ModelError("Adapter-Fehler: " + (msg[-1] if msg else f"Exit {proc.returncode}"))
            if not resp_path.is_file():
                raise ModelError("Adapter hat keine Response-Datei geschrieben")
            try:
                response = _read_json(resp_path)
            except Exception as e:
                raise ModelError(f"Adapter-Response ist kein gültiges JSON: {e}")
        n = len(request.get("bars") or [])
        return validate_output(manifest, response, n)

    def _run_smoke_test(self, package_dir, manifest, job=None):
        req_path = Path(package_dir) / manifest["verification"]["smoke_request"]
        exp_path = Path(package_dir) / manifest["verification"]["smoke_expected"]
        request = _read_json(req_path)
        expected = _read_json(exp_path)
        response = self._execute_adapter(package_dir, manifest, request)
        errors = compare_output(expected, response, manifest)
        if errors:
            raise ModelError("Smoke-Test fehlgeschlagen: " + "; ".join(errors[:3]))
        return True

    # -- registry -----------------------------------------------------------
    def list_models(self):
        out = []
        if not self.models_dir.is_dir():
            return out
        for d in sorted(self.models_dir.iterdir()):
            if not d.is_dir() or d.name.startswith("."):
                continue
            mf = d / "model.json"
            if not mf.is_file():
                continue
            try:
                manifest = validate_manifest(_read_json(mf), package_dir=d)
                status = self._install_status(d.name)
                entry = self._public_model(manifest, status)
                out.append(entry)
            except Exception as e:
                out.append({"id": d.name, "name": d.name, "status": "fehler",
                            "error": str(e), "installed": True})
        return out

    def _public_model(self, manifest, status):
        return {
            "id": manifest["id"],
            "name": manifest["name"],
            "version": manifest["version"],
            "provider": manifest.get("provider", ""),
            "description": manifest.get("description", ""),
            "task": manifest["task"],
            "timeframes": manifest["inputs"]["timeframes"],
            "warmup_bars": manifest["inputs"]["warmup_bars"],
            "outputs": [{"key": o["key"], "label": o["label"], "kind": o["kind"],
                         "semantic": o.get("semantic", "")} for o in manifest["outputs"]],
            "evaluation": manifest.get("evaluation"),
            "training": manifest.get("training"),
            "reference_metrics": manifest.get("reference_metrics"),
            "status": status.get("status", "installiert"),
            "error": status.get("error"),
            "installedAt": status.get("installedAt"),
            "updatedAt": status.get("updatedAt"),
            "smokeOk": status.get("smokeOk"),
            "dependencies": {
                "requirements": _requirements_lines(
                    Path(self.models_dir) / manifest["id"] / manifest["runtime"]["requirements"]
                ) if manifest["runtime"]["kind"] == "python"
                and (Path(self.models_dir) / manifest["id"] / manifest["runtime"]["requirements"]).is_file()
                else [],
                "systemPackages": manifest["runtime"].get("system_packages", []),
            },
        }

    def get_model(self, model_id):
        if not isinstance(model_id, str) or not MODEL_ID_RE.fullmatch(model_id):
            raise ModelError("Modell-ID ungültig")
        d = self.models_dir / model_id
        if not (d / "model.json").is_file():
            raise ModelError("Modell nicht installiert")
        manifest = validate_manifest(_read_json(d / "model.json"), package_dir=d)
        return manifest, d, self._install_status(model_id)

    def _require_ready(self, model_id):
        manifest, d, status = self.get_model(model_id)
        if status.get("status") != "bereit":
            raise ModelError(f"Modell ist nicht bereit (Status: {status.get('status', 'unbekannt')})")
        return manifest, d

    # -- inference / visualization -----------------------------------------
    def _request_for_dataset(self, manifest, dataset_id, params=None):
        payload = _dataset_payload(self.site_dir, dataset_id)
        bars = _bars_for_request(payload)
        if len(bars) < manifest["inputs"]["min_bars"]:
            raise ModelError(f"Dataset hat zu wenige Bars ({len(bars)} < {manifest['inputs']['min_bars']})")
        meta = payload.get("meta") or {}
        request = {
            "schema": REQUEST_SCHEMA,
            "schema_version": 1,
            "model_id": manifest["id"],
            "model_version": manifest["version"],
            "symbol": str(meta.get("short") or meta.get("symbol") or ""),
            "timeframe": str(meta.get("timeframe") or ""),
            "bars": bars,
            "params": dict(params or {}),
            "meta": {"request_id": "req-" + uuid.uuid4().hex[:12], "source": "rhcharting"},
        }
        return payload, request

    def run_adapter(self, model_id, dataset_id, params=None):
        manifest, d = self._require_ready(model_id)
        payload, request = self._request_for_dataset(manifest, dataset_id, params)
        response = self._execute_adapter(d, manifest, request)
        return manifest, d, payload, request, response

    def run_model(self, model_id, dataset_id, params=None):
        manifest, d, payload, request, response = self.run_adapter(model_id, dataset_id, params)
        bundle = self._build_bundle(manifest, payload, response, dataset_id)
        ident = _model_dataset_id(dataset_id, model_id)
        res = bundle_io.write_dataset(bundle, site_dir=self.site_dir, id_override=ident)
        gen_path = d / ".generated.json"
        gen = _read_json_safe(gen_path) or []
        if not isinstance(gen, list):
            gen = []
        if ident not in gen:
            gen.append(ident)
        _write_json(gen_path, gen)
        summary = self._output_summary(manifest, response)
        return {
            "ok": True,
            "modelId": manifest["id"],
            "modelVersion": manifest["version"],
            "sourceDatasetId": dataset_id,
            "datasetId": res["id"],
            "url": res["url"],
            "entry": res["entry"],
            "summary": summary,
        }

    def apply_model(self, model_id, dataset_id, params=None):
        """Führt das Modell auf dem Dataset aus und liefert Chart-Overlay-Daten.

        Anders als ``run_model`` wird kein neues Bundle-Dataset geschrieben und kein
        Eintrag in ``site/datasets/manifest.json`` angelegt. Der bestehende Chart wird
        im Frontend um Indikatoren und Signal-Marker ergänzt.
        """
        manifest, d, payload, request, response = self.run_adapter(model_id, dataset_id, params)
        indicators = self._outputs_to_indicators(manifest, response)
        signals = self._signal_markers(manifest, payload, response)
        summary = self._output_summary(manifest, response)
        return {
            "ok": True,
            "modelId": manifest["id"],
            "modelVersion": manifest["version"],
            "sourceDatasetId": dataset_id,
            "params": dict(params or {}),
            "summary": summary,
            "indicators": indicators,
            "signals": signals,
        }

    def _signal_markers(self, manifest, payload, response):
        outputs = response.get("outputs") or {}
        sig_spec = next((o for o in manifest["outputs"] if o.get("semantic") == "signal"), None)
        if not sig_spec:
            sig_spec = next((o for o in manifest["outputs"] if o.get("key") == "signal"), None)
        if not sig_spec:
            return []
        sig_vals = outputs.get(sig_spec["key"]) or []
        conf_spec = next((o for o in manifest["outputs"] if o.get("semantic") == "confidence"), None)
        conf_vals = outputs.get(conf_spec["key"]) if conf_spec else None
        bars = payload.get("bars") or []
        markers = []
        for i, raw in enumerate(sig_vals):
            if i >= len(bars):
                break
            if raw is None or isinstance(raw, bool):
                continue
            try:
                val = int(raw)
            except (TypeError, ValueError):
                continue
            if val not in (-1, 1):
                continue
            bar = bars[i]
            kind = "high" if val < 0 else "low"
            price = bar.get("high") if kind == "high" else bar.get("low")
            if price is None:
                price = bar.get("close")
            try:
                t = int(bar["time"])
                price_f = float(price)
            except (KeyError, TypeError, ValueError):
                continue
            marker = {"time": t, "price": price_f, "kind": kind, "signal": val}
            if conf_vals is not None and i < len(conf_vals) and conf_vals[i] is not None:
                try:
                    marker["confidence"] = round(float(conf_vals[i]), 4)
                except (TypeError, ValueError):
                    pass
            markers.append(marker)
        return markers

    def _build_bundle(self, manifest, payload, response, source_dataset_id):
        meta = payload.get("meta") or {}
        outputs = response["outputs"]
        indicators = self._outputs_to_indicators(manifest, outputs)
        summary = self._output_summary(manifest, response)
        metrics = [
            {"label": "Signale", "value": summary["signals"], "format": "number",
             "sub": f"{summary['signalRate']} % der gültigen Bars"},
            {"label": "Gültige Features", "value": summary["validRate"], "format": "pct",
             "sub": f"{summary['validBars']} / {summary['bars']} Bars"},
            {"label": "Max. Konfidenz", "value": summary["maxConfidence"], "format": "number",
             "sub": manifest["name"]},
        ]
        bars = []
        for b in payload.get("bars") or []:
            bars.append({
                "time": int(b["time"]), "open": float(b["open"]), "high": float(b["high"]),
                "low": float(b["low"]), "close": float(b["close"]),
                "volume": float(b.get("volume", 0.0) or 0.0),
            })
        symbol = str(meta.get("short") or meta.get("symbol") or "MODEL")
        tf = str(meta.get("timeframe") or "1h")
        title = f"{symbol} · {tf} · {manifest['name']} {manifest['version']}"
        return {
            "schema": "rhcharting.bundle",
            "schema_version": 1,
            "id": _model_dataset_id(source_dataset_id, manifest["id"]),
            "title": title,
            "symbol": symbol,
            "timeframe": tf,
            "interval_ms": int(meta.get("intervalMs") or 60000),
            "provider": "model-package",
            "source": f"Modellpaket {manifest['id']} {manifest['version']}",
            "strategy": f"Quelle: {source_dataset_id}",
            "notes": f"Modellausgabe {manifest['id']} {manifest['version']} auf Dataset {source_dataset_id}.",
            "meta": {
                "title": title, "source": f"Modellpaket {manifest['id']} {manifest['version']}",
                "strategy": manifest["name"], "engine": "RHCharting Model Package v1",
                "notes": f"Modell {manifest['id']} {manifest['version']} auf {source_dataset_id}",
            },
            "bars": bars,
            "indicators": indicators,
            "trades": [],
            "metrics": metrics,
        }

    def _outputs_to_indicators(self, manifest, outputs):
        palette = ["#60a5fa", "#4ade80", "#fb7185", "#f59e0b", "#a78bfa", "#22d3ee"]
        signal_palette = ["#fb7185", "#f59e0b", "#a78bfa"]
        # Separate Panes nach Bedeutung bündeln: Wahrscheinlichkeiten/Werte und Signale
        # getrennt, damit Signale im Chart klar sichtbar sind (eigene Skala -1..1).
        groups = []
        group_index = {}
        for spec in manifest["outputs"]:
            if spec["kind"] == "boolean":
                continue
            pane = "overlay" if spec.get("pane") == "overlay" else "separate"
            if pane == "overlay":
                kind = "overlay"
            else:
                kind = "signals" if spec["kind"] == "signal" else "values"
            key = (pane, kind)
            if key not in group_index:
                group_index[key] = len(groups)
                groups.append((pane, kind, []))
            groups[group_index[key]][2].append(spec)
        indicators = []
        base = re.sub(r"[^A-Za-z0-9]", "_", manifest["id"]).upper()
        for pane, kind, specs in groups:
            if pane == "overlay":
                suffix, label_suffix = "OVL", "Overlay"
            elif kind == "signals":
                suffix, label_suffix = "SIG", "Signale"
            elif all(s["kind"] == "probability" for s in specs):
                suffix, label_suffix = "PROB", "Wahrscheinlichkeiten"
            else:
                suffix, label_suffix = "VAL", "Werte"
            suffix_part = f"_{suffix}"
            max_base = max(1, 41 - len("MODEL_") - len(suffix_part))
            ind_id = f"MODEL_{base[:max_base]}{suffix_part}"
            colors = signal_palette if kind == "signals" else palette
            outs = []
            for oi, spec in enumerate(specs):
                vals = outputs.get(spec["key"], [])
                clean = []
                for v in vals:
                    if v is None:
                        clean.append(None)
                    elif isinstance(v, bool):
                        clean.append(1.0 if v else 0.0)
                    else:
                        clean.append(float(v))
                style = spec.get("style") or ("histogram" if spec["kind"] == "signal" else "line")
                if style not in ("line", "histogram", "area"):
                    style = "line"
                outs.append({
                    "key": spec["key"],
                    "label": spec["label"],
                    "style": style,
                    "color": spec.get("color") or colors[oi % len(colors)],
                    "values": clean,
                })
            ind = {
                "id": ind_id,
                "name": f"{manifest['name']} · {label_suffix}",
                "shortName": (manifest["name"][:18] + " " + suffix)[:24],
                "pane": pane,
                "precision": 4 if any(s["kind"] == "probability" for s in specs) else 2,
                "outputs": outs,
                "category": "Modell",
                "description": f"Ausgaben von {manifest['id']} {manifest['version']}",
            }
            if kind == "signals":
                ind["range"] = {"min": -1, "max": 1}
                ind["levels"] = [{"value": -1, "label": "Hoch"},
                                 {"value": 0, "label": "Neutral"},
                                 {"value": 1, "label": "Tief"}]
            else:
                ranges = [s.get("range") for s in specs if s.get("range")]
                if ranges:
                    ind["range"] = {
                        "min": min(r[0] for r in ranges),
                        "max": max(r[1] for r in ranges),
                    }
                if any(s["kind"] == "signal" for s in specs):
                    ind.setdefault("range", {"min": -1, "max": 1})
                    ind["levels"] = [{"value": -1, "label": "Hoch"},
                                     {"value": 0, "label": "Neutral"},
                                     {"value": 1, "label": "Tief"}]
            indicators.append(ind)
        if not indicators:
            # Fallback: at least one numeric output if manifest only declares booleans.
            for spec in manifest["outputs"][:1]:
                vals = outputs.get(spec["key"], [])
                suffix_part = "_OUT"
                max_base = max(1, 41 - len("MODEL_") - len(suffix_part))
                indicators.append({
                    "id": f"MODEL_{base[:max_base]}{suffix_part}",
                    "name": manifest["name"], "shortName": manifest["name"][:18],
                    "pane": "separate", "precision": 2,
                    "outputs": [{"key": spec["key"], "label": spec["label"], "style": "line",
                                 "color": palette[0],
                                 "values": [None if v is None else (1.0 if v is True else float(v))
                                            for v in vals]}],
                })
        return indicators

    def _output_summary(self, manifest, response):
        outputs = response["outputs"]
        n = int(response["bars"])
        valid = None
        for spec in manifest["outputs"]:
            if spec.get("semantic") == "valid" and spec["kind"] == "boolean":
                valid = outputs.get(spec["key"])
                break
        valid_bars = sum(1 for x in valid if x) if valid is not None else n
        sig_key = next((o["key"] for o in manifest["outputs"] if o.get("semantic") == "signal"), None)
        signals = 0
        if sig_key:
            signals = sum(1 for x in outputs.get(sig_key, []) if x not in (0, None, False))
        max_conf = 0.0
        for spec in manifest["outputs"]:
            if spec["kind"] == "probability":
                for v in outputs.get(spec["key"], []):
                    if v is not None:
                        max_conf = max(max_conf, float(v))
        return {
            "bars": n,
            "validBars": valid_bars,
            "validRate": round(100.0 * valid_bars / n, 1) if n else 0.0,
            "signals": signals,
            "signalRate": round(100.0 * signals / valid_bars, 1) if valid_bars else 0.0,
            "maxConfidence": round(max_conf, 4),
        }

    # -- remove -------------------------------------------------------------
    def remove_model(self, model_id, confirm=False):
        if confirm is not True:
            raise ModelError("Entfernen erfordert Bestätigung")
        manifest, d, _status = self.get_model(model_id)
        gen_path = d / ".generated.json"
        gen = _read_json_safe(gen_path) or []
        removed_datasets = []
        if isinstance(gen, list):
            for ds_id in gen:
                if not isinstance(ds_id, str) or not DATASET_RE.fullmatch(ds_id):
                    continue
                ds_file = self.site_dir / "datasets" / f"{ds_id}.js"
                if ds_file.is_file():
                    try:
                        ds_file.unlink()
                        removed_datasets.append(ds_id)
                    except OSError:
                        pass
        if removed_datasets:
            self._remove_manifest_entries(removed_datasets)
        shutil.rmtree(d, ignore_errors=True)
        return {"ok": True, "modelId": model_id, "removedDatasets": removed_datasets}

    def _remove_manifest_entries(self, ids):
        mp = self.site_dir / "datasets" / "manifest.json"
        if not mp.is_file():
            return
        try:
            items = _read_json(mp)
        except Exception:
            return
        if not isinstance(items, list):
            return
        idset = set(ids)
        kept = [x for x in items if not (isinstance(x, dict) and x.get("id") in idset)]
        _write_json(mp, kept)

    # -- evaluation helper --------------------------------------------------
    def evaluate_model(self, model_id, dataset_id, params=None, eval_id=None):
        import model_eval
        manifest, d, payload, request, response = self.run_adapter(model_id, dataset_id, params)
        report = model_eval.evaluate(manifest, payload, request["bars"], response, params or {})
        report.update({
            "modelId": manifest["id"], "modelVersion": manifest["version"],
            "datasetId": dataset_id, "evaluatedAt": _now_iso(),
        })
        stamp = eval_id or (datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S") + "-" +
                            re.sub(r"[^a-zA-Z0-9_-]", "_", dataset_id)[:40])
        out_dir = self.results_dir / manifest["id"] / stamp
        out_dir.mkdir(parents=True, exist_ok=True)
        _write_json(out_dir / "report.json", report)
        (out_dir / "report.md").write_text(model_eval.render_markdown(report), encoding="utf-8")
        report["reportDir"] = str(out_dir.relative_to(self.base_dir)) if out_dir.is_relative_to(self.base_dir) else str(out_dir)
        report["jsonPath"] = str((out_dir / "report.json").relative_to(self.base_dir))
        report["mdPath"] = str((out_dir / "report.md").relative_to(self.base_dir))
        return report


def io_bytes(raw):
    import io
    return io.BytesIO(raw)


def _model_dataset_id(dataset_id, model_id):
    base = re.sub(r"[^a-z0-9_-]", "_", f"{dataset_id}__{model_id}".lower())
    digest = hashlib.sha1(f"{dataset_id}|{model_id}".encode("utf-8")).hexdigest()[:6]
    max_len = 100 - 7
    if len(base) <= max_len:
        return f"{base}-m-{digest}"
    return f"{base[:max_len]}-m-{digest}"
