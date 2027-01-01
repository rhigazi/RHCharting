#!/usr/bin/env python3
"""Statischer Server für Lumen × OpenPineScript + persistenter Workspace-State.

Der komplette Chart-Zustand pro Datensatz (Zeichnungen, Indikatoren, Chart-Settings,
Volume-Profile) wird unter state/<dataset-id>.json im Repo gespeichert. Änderungen
werden entprellt automatisch nach GitHub gepusht (git commit + push), damit
Chart-Einstellungen und Analysen Browser-Refresh, Colab-Runtime-Neustarts und
Gerätewechsel überleben.

Endpoints:
  GET  /api/pine/files      Pine-Skripte unter pine/ listen (Token/Cookie-Auth)
  GET  /api/pine/file       Pine-Skript lesen (?name=slug)
  POST /api/pine/file       Pine-Skript speichern (auch PUT; Slug, max. 256 KiB)
  GET  /api/state/<id>      Workspace-State lesen (fällt auf alte annotations/ zurück)
  POST /api/state/<id>      Workspace-State schreiben
  GET  /api/drawings/<id>   Legacy: nur drawings lesen
  POST /api/drawings/<id>   Legacy: nur drawings schreiben (Rest bleibt erhalten)
  GET  /api/sync/status     GitHub-Sync-Status
  POST /api/sync            GitHub-Sync sofort ausführen

Der GitHub-Sync nutzt vorhandene git-Credentials (z. B. `gh auth setup-git`)
oder ein Token aus GITHUB_TOKEN/GH_TOKEN bzw. /tmp/opencode/github_token.
Mit LUMEN_AUTO_GITHUB_SYNC=0 lässt er sich deaktivieren.
"""
import functools
import http.server
import importlib
import json
import math
import os
import re
import socketserver
import subprocess
import sys
import threading
import time
import urllib.parse
from datetime import datetime, timezone

from bundle_io import write_dataset as write_bundle_dataset
import agent_bridge
import alerts
import agent_chat
import agent_config
import agent_context
import data_service
import focus_marks
import model_packages
import pine_files
import pine_loop
import pine_sweep
import screener
import storage

BASE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(BASE, "site")
STORAGE = storage.StorageManager(BASE)
STATE_DIR = STORAGE.local_dir
MODELS = model_packages.ModelManager(BASE, site_dir=ROOT)
PORT = int(os.environ.get("LUMEN_PINE_PORT", "8765"))
MAX_BODY = 8 * 1024 * 1024
MAX_BUNDLE_BODY = 64 * 1024 * 1024
MAX_BACKUP_BODY = 256 * 1024 * 1024
MAX_MODEL_BODY = model_packages.MAX_ZIP_BYTES
AUTO_SYNC = os.environ.get("LUMEN_AUTO_GITHUB_SYNC", "1").strip().lower() not in ("0", "false", "no", "off")
SYNC_DEBOUNCE = float(os.environ.get("LUMEN_SYNC_DEBOUNCE", "6"))
STATE_LOCK = threading.RLock()


def ensure_openpinescript(log=print):
    """Installiert openpinescript beim Serverstart automatisch, wenn es fehlt.

    Rückgabe True, wenn das Paket importierbar ist (ggf. nachinstalliert).
    Abschaltbar per RHCHARTING_AUTO_INSTALL=0 (z. B. offline/CI).
    """
    enabled = os.environ.get("RHCHARTING_AUTO_INSTALL", "1").strip().lower() not in ("0", "false", "no", "off")
    try:
        importlib.import_module("openpinescript")
        return True
    except Exception:
        pass
    if not enabled:
        return False
    log("openpinescript fehlt – installiere automatisch (pip install openpinescript) …")
    try:
        r = subprocess.run(
            [sys.executable, "-m", "pip", "install", "-q", "openpinescript"],
            capture_output=True, text=True, timeout=300,
        )
    except Exception as exc:
        log(f"Automatische openpinescript-Installation fehlgeschlagen: {exc}")
        return False
    if r.returncode != 0:
        lines = (r.stderr or r.stdout or "").strip().splitlines()
        tail = lines[-1] if lines else f"Exit-Code {r.returncode}"
        log(f"Automatische openpinescript-Installation fehlgeschlagen: {tail[:200]}")
        return False
    try:
        importlib.invalidate_caches()
        importlib.import_module("openpinescript")
    except Exception as exc:
        log(f"Automatische openpinescript-Installation fehlgeschlagen: {exc}")
        return False
    log("openpinescript automatisch installiert.")
    return True


def now_iso():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def state_file(ident):
    return STORAGE.local_path(ident + ".json")


def annotations_dir():
    """Legacy-Ablage (alte /api/drawings-Dateien), wird nur noch zur Migration gelesen."""
    if os.environ.get("ANNOTATIONS_DIR"):
        return os.environ["ANNOTATIONS_DIR"]
    drive = "/content/drive/MyDrive/lumen_pine/annotations"
    if os.path.isdir("/content/drive/MyDrive"):
        return drive
    return os.path.join(BASE, "annotations")


def global_lines_file():
    return STORAGE.local_path("_global_lines.json")


def clean_global_lines(data):
    raw = data.get("lines") if isinstance(data, dict) else data
    out, seen = [], set()
    if not isinstance(raw, list):
        return out
    for item in raw[:200]:
        if not isinstance(item, dict):
            continue
        try:
            t = float(item.get("time"))
        except (TypeError, ValueError):
            continue
        if not math.isfinite(t) or t <= 0:
            continue
        ident = str(item.get("id") or f"gl-{len(out) + 1}")[:64]
        if ident in seen:
            ident = f"{ident[:56]}-{len(out) + 1}"
        seen.add(ident)
        out.append({"id": ident, "time": int(round(t))})
    return out


def load_global_lines():
    with STATE_LOCK:
        data = STORAGE.read_json("_global_lines.json")
        if isinstance(data, dict):
            return {"version": 1, "updatedAt": data.get("updatedAt"), "lines": clean_global_lines(data)}
    return {"version": 1, "updatedAt": None, "lines": []}


def save_global_lines(data):
    out = {"version": 1, "updatedAt": now_iso(), "lines": clean_global_lines(data)}
    with STATE_LOCK:
        STORAGE.write_json("_global_lines.json", out)
    return out


def rsi_lines_file():
    return STORAGE.local_path("_rsi_lines.json")


RSI_LINE_DEFAULTS = [{"id": "rsi-high", "value": 56.38}, {"id": "rsi-low", "value": 40.33}]


def clean_rsi_lines(data):
    raw = data.get("lines") if isinstance(data, dict) else None
    out = []
    if isinstance(raw, list):
        for i, item in enumerate(raw[:2]):
            if not isinstance(item, dict):
                continue
            try:
                v = float(item.get("value"))
            except (TypeError, ValueError):
                continue
            if math.isfinite(v):
                out.append({"id": str(item.get("id") or RSI_LINE_DEFAULTS[i]["id"])[:32],
                            "value": round(max(0.0, min(100.0, v)), 2)})
    while len(out) < 2:
        out.append(dict(RSI_LINE_DEFAULTS[len(out)]))
    return out


def load_rsi_lines():
    with STATE_LOCK:
        data = STORAGE.read_json("_rsi_lines.json")
        if isinstance(data, dict):
            return {"version": 1, "updatedAt": data.get("updatedAt"), "lines": clean_rsi_lines(data)}
    return {"version": 1, "updatedAt": None, "lines": [dict(x) for x in RSI_LINE_DEFAULTS]}


def save_rsi_lines(data):
    out = {"version": 1, "updatedAt": now_iso(), "lines": clean_rsi_lines(data)}
    with STATE_LOCK:
        STORAGE.write_json("_rsi_lines.json", out)
    return out


def blank_state(ident):
    return {
        "version": 1,
        "datasetId": ident,
        "updatedAt": None,
        "drawings": {"version": 3, "drawings": []},
        "indicators": None,
        "appearance": None,
        "effects": None,
        "volumeProfiles": [],
        "focusMarks": [],
        "modelOverlays": [],
    }


def _clean_model_overlays(items):
    """Bereinigt im Workspace-State gespeicherte Modell-Anwendungen (A24)."""
    out = []
    if not isinstance(items, list):
        return out
    seen = set()
    for item in items[:16]:
        if not isinstance(item, dict):
            continue
        model_id = str(item.get("modelId") or "").strip()
        if not re.fullmatch(r"[a-z][a-z0-9_-]{2,63}", model_id) or model_id in seen:
            continue
        seen.add(model_id)
        params = {}
        raw_params = item.get("params") if isinstance(item.get("params"), dict) else {}
        threshold = raw_params.get("threshold")
        if (isinstance(threshold, (int, float)) and not isinstance(threshold, bool)
                and math.isfinite(float(threshold)) and 0.0 <= float(threshold) <= 1.0):
            params["threshold"] = float(threshold)
        cooldown = raw_params.get("cooldown_bars")
        if (isinstance(cooldown, int) and not isinstance(cooldown, bool)
                and 0 <= cooldown <= 1000):
            params["cooldown_bars"] = cooldown
        out.append({"modelId": model_id, "params": params})
    return out


def _clean_profiles(items):
    out = []
    if not isinstance(items, list):
        return out
    for p in items[:200]:
        if not isinstance(p, dict):
            continue
        try:
            t1, t2 = float(p["t1"]), float(p["t2"])
        except (KeyError, TypeError, ValueError):
            continue
        if not (t1 > 0 and t2 > 0):
            continue
        q = {"id": str(p.get("id") or f"vp-{len(out) + 1}")[:64], "t1": min(t1, t2), "t2": max(t1, t2)}
        bins = p.get("bins")
        if isinstance(bins, int) and 4 <= bins <= 100:
            q["bins"] = bins
        out.append(q)
    return out


def sanitize_state(data, ident):
    if not isinstance(data, dict):
        raise ValueError("expected a JSON object")
    out = blank_state(ident)
    out["updatedAt"] = now_iso()
    d = data.get("drawings")
    if isinstance(d, dict) and isinstance(d.get("drawings"), list):
        out["drawings"] = {"version": 3, "drawings": d["drawings"][:5000]}
    elif isinstance(d, list):
        out["drawings"] = {"version": 3, "drawings": d[:5000]}
    ind = data.get("indicators")
    out["indicators"] = ind if isinstance(ind, dict) else None
    app = data.get("appearance")
    out["appearance"] = app if isinstance(app, dict) else None
    eff = data.get("effects")
    out["effects"] = eff if isinstance(eff, str) else None
    out["volumeProfiles"] = _clean_profiles(data.get("volumeProfiles"))
    out["focusMarks"] = focus_marks.clean_focus_marks(data.get("focusMarks"))
    out["modelOverlays"] = _clean_model_overlays(data.get("modelOverlays"))
    return out


def _atomic_write(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = f"{path}.{os.getpid()}.{threading.get_ident()}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=2)
        f.write("\n")
    os.replace(tmp, path)


def load_state(ident):
    with STATE_LOCK:
        data = STORAGE.read_json(ident + ".json")
        if isinstance(data, dict):
            base = blank_state(ident)
            base.update(data)
            base["datasetId"] = ident
            base["focusMarks"] = focus_marks.clean_focus_marks(base.get("focusMarks"))
            base["modelOverlays"] = _clean_model_overlays(base.get("modelOverlays"))
            return base
        legacy = os.path.join(annotations_dir(), ident + ".json")
        if os.path.exists(legacy):
            try:
                with open(legacy, encoding="utf-8") as f:
                    data = json.load(f)
                drawings = data.get("drawings") if isinstance(data, dict) else None
                if isinstance(drawings, list) and drawings:
                    s = blank_state(ident)
                    s["drawings"] = {"version": 3, "drawings": drawings}
                    s["updatedAt"] = now_iso()
                    try:
                        STORAGE.write_json(ident + ".json", s)
                    except Exception:
                        pass
                    return s
            except Exception:
                pass
    return blank_state(ident)


class GithubSyncer:
    """Committe `state/` und pushe den Commit nach origin/main (entprellt)."""

    def __init__(self):
        self.run_lock = threading.Lock()
        self.timer_lock = threading.Lock()
        self.timer = None
        self.paths_timer = None
        self.paths_timer_lock = threading.Lock()
        self.git_dir = BASE
        self._enabled = None
        self.status = {"enabled": False, "state": "disabled", "lastSync": None,
                       "message": "Git-Sync nicht konfiguriert", "commit": None}

    def _run(self, args, env=None, timeout=60):
        return subprocess.run(["git", "-C", self.git_dir, *args], capture_output=True,
                              text=True, env=env, timeout=timeout)

    def _git_env(self):
        env = os.environ.copy()
        env["GIT_TERMINAL_PROMPT"] = "0"
        token = env.get("GITHUB_TOKEN") or env.get("GH_TOKEN")
        if not token:
            for p in ("/tmp/opencode/github_token", os.path.join(BASE, ".github_token")):
                try:
                    if os.path.isfile(p):
                        token = open(p, encoding="utf-8").read().strip()
                        if token:
                            break
                except Exception:
                    pass
        if token:
            ask = "/tmp/opencode/lumen_git_askpass.sh"
            try:
                os.makedirs(os.path.dirname(ask), exist_ok=True)
                with open(ask, "w", encoding="utf-8") as f:
                    f.write('#!/bin/sh\ncase "$1" in\n  Username*) printf "%s\\n" "x-access-token" ;;\n'
                            '  Password*) printf "%s\\n" "$LUMEN_GITHUB_TOKEN" ;;\nesac\n')
                os.chmod(ask, 0o700)
                env["GIT_ASKPASS"] = ask
                env["LUMEN_GITHUB_TOKEN"] = token
            except Exception:
                pass
        return env

    def enabled(self, refresh=False):
        if not AUTO_SYNC or not STORAGE.data_sync_enabled():
            return False
        if STORAGE.data_sync_mode() == "local":
            cfg = STORAGE.public_config().get("localBackup") or {}
            has_path = bool(str(cfg.get("path") or "").strip())
            self._enabled = has_path
            return has_path
        if self._enabled is not None and not refresh:
            return self._enabled
        ok = False
        try:
            if os.path.isdir(os.path.join(BASE, ".git")):
                r = self._run(["remote", "get-url", "origin"], timeout=10)
                ok = r.returncode == 0 and bool(r.stdout.strip())
        except Exception:
            ok = False
        self._enabled = ok
        return ok

    def info(self):
        local_mode = STORAGE.data_sync_mode() == "local"
        if self.enabled():
            if self.status.get("state") == "disabled":
                self.status.update({"enabled": True, "state": "idle",
                                    "message": "Lokaler Datensync bereit" if local_mode else "bereit"})
        else:
            if local_mode and STORAGE.data_sync_enabled():
                message = "Lokaler Datensync: Backup-Ziel fehlt"
            else:
                message = "Datensync deaktiviert (Opt-in in Speicher-Einstellungen)"
            self.status.update({"enabled": False, "state": "disabled", "message": message})
        st = dict(self.status)
        st["debounceSec"] = SYNC_DEBOUNCE
        st["mode"] = "local" if local_mode else "git"
        return st

    def schedule(self, ident=None):
        if not self.enabled():
            self.status.update({"enabled": False, "state": "disabled",
                                "message": "Datensync deaktiviert"})
            return
        with self.timer_lock:
            self.status.update({"enabled": True, "state": "pending",
                                "message": f"Änderung {ident or ''} – Sync in {SYNC_DEBOUNCE:g}s".strip()})
            if self.timer is not None:
                self.timer.cancel()
            self.timer = threading.Timer(SYNC_DEBOUNCE, self.sync_now)
            self.timer.daemon = True
            self.timer.start()

    def sync_now(self, *_args):
        if not self.enabled():
            return self.info()
        with self.run_lock:
            env = self._git_env()
            self.status.update({"enabled": True, "state": "syncing", "message": "Synchronisiere mit GitHub …"})
            try:
                self._run(["add", "-A", "--", "state"], env=env)
                diff = self._run(["diff", "--cached", "--quiet", "--", "state"], env=env)
                if diff.returncode == 0:
                    self.status.update({"state": "ok", "message": "Keine neuen State-Änderungen"})
                    return self.info()

                names = self._run(["diff", "--cached", "--name-only", "--", "state"], env=env).stdout.split()
                ids = ", ".join(os.path.splitext(os.path.basename(n))[0] for n in names[:4])
                if len(names) > 4:
                    ids += f" +{len(names) - 4}"
                stamp = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
                msg = f"chore(state): chart workspace {stamp}" + (f" [{ids}]" if ids else "")
                commit = self._run(["commit", "-m", msg, "--", "state"], env=env)
                if commit.returncode != 0:
                    raise RuntimeError((commit.stderr or commit.stdout).strip()[:300])
                commit_hash = self._run(["rev-parse", "--short", "HEAD"], env=env).stdout.strip()

                last_err = ""
                pushed = False
                for attempt in range(2):
                    fetch = self._run(["fetch", "origin", "main"], env=env, timeout=45)
                    if fetch.returncode != 0:
                        last_err = (fetch.stderr or fetch.stdout).strip()[:300]
                        break
                    origin_ok = self._run(["rev-parse", "--verify", "origin/main"], env=env).returncode == 0
                    if origin_ok:
                        anc = self._run(["merge-base", "--is-ancestor", "origin/main", "HEAD"], env=env)
                        if anc.returncode != 0:
                            rebase = self._run(["rebase", "--autostash", "origin/main"], env=env, timeout=60)
                            if rebase.returncode != 0:
                                self._run(["rebase", "--abort"], env=env)
                                last_err = (rebase.stderr or rebase.stdout).strip()[:300] or "Rebase fehlgeschlagen"
                                break
                    push = self._run(["push", "origin", "HEAD:main"], env=env, timeout=60)
                    if push.returncode == 0:
                        pushed = True
                        break
                    last_err = (push.stderr or push.stdout).strip()[:300]
                if not pushed:
                    self.status.update({"state": "error", "message": f"Push fehlgeschlagen: {last_err}"})
                    return self.info()
                self.status.update({
                    "state": "ok", "lastSync": now_iso(), "commit": commit_hash,
                    "message": f"{len(names)} State-Datei(en) nach GitHub gepusht · {commit_hash}",
                })
                return self.info()
            except Exception as e:
                self.status.update({"state": "error", "message": str(e)[:300]})
                return self.info()

    def schedule_paths(self, paths, message, delay=3.0):
        """Commit/Push bestimmter Pfade (z. B. config/data.json) entprellt im Hintergrund."""
        if not self.enabled():
            return
        with self.paths_timer_lock:
            if self.paths_timer is not None:
                self.paths_timer.cancel()
            self.paths_timer = threading.Timer(delay, lambda: self.sync_paths(paths, message))
            self.paths_timer.daemon = True
            self.paths_timer.start()

    def sync_paths(self, paths, message):
        """Spiegelt Pfade lokal oder addet/committet sie und pusht nach origin/main."""
        if not self.enabled():
            return {"ok": False, "message": "Datensync deaktiviert"}
        if STORAGE.data_sync_mode() == "local":
            with self.run_lock:
                self.status.update({"enabled": True, "state": "syncing",
                                    "message": "Spiegele Daten in das lokale Backup-Ziel …"})
                try:
                    res = STORAGE.data_sync_local(paths)
                    self.status.update({"state": "ok", "lastSync": now_iso(),
                                        "message": res.get("message") or "Lokal gespiegelt"})
                    return {"ok": True, "mode": "local",
                            "message": res.get("message") or "Lokal gespiegelt",
                            "path": res.get("path"), "files": res.get("files"),
                            "copied": res.get("copied"), "skipped": res.get("skipped")}
                except Exception as e:
                    self.status.update({"state": "error", "message": str(e)[:300]})
                    return {"ok": False, "mode": "local", "message": str(e)[:300]}
        paths = [p for p in paths if os.path.exists(os.path.join(self.git_dir, p))]
        if not paths:
            return {"ok": False, "message": "Keine zu synchronisierenden Pfade vorhanden"}
        with self.run_lock:
            env = self._git_env()
            try:
                self._run(["add", "-A", "--", *paths], env=env)
                diff = self._run(["diff", "--cached", "--quiet", "--", *paths], env=env)
                if diff.returncode == 0:
                    return {"ok": True, "message": "Keine neuen Datenänderungen", "commit": None}
                commit = self._run(["commit", "-m", message, "--", *paths], env=env)
                if commit.returncode != 0:
                    return {"ok": False, "message": (commit.stderr or commit.stdout).strip()[:300]}
                commit_hash = self._run(["rev-parse", "--short", "HEAD"], env=env).stdout.strip()
                last_err, pushed = "", False
                for attempt in range(2):
                    fetch = self._run(["fetch", "origin", "main"], env=env, timeout=60)
                    if fetch.returncode != 0:
                        last_err = (fetch.stderr or fetch.stdout).strip()[:300]
                        break
                    origin_ok = self._run(["rev-parse", "--verify", "origin/main"], env=env).returncode == 0
                    if origin_ok:
                        anc = self._run(["merge-base", "--is-ancestor", "origin/main", "HEAD"], env=env)
                        if anc.returncode != 0:
                            rebase = self._run(["rebase", "--autostash", "origin/main"], env=env, timeout=120)
                            if rebase.returncode != 0:
                                self._run(["rebase", "--abort"], env=env)
                                last_err = (rebase.stderr or rebase.stdout).strip()[:300] or "Rebase fehlgeschlagen"
                                break
                    push = self._run(["push", "origin", "HEAD:main"], env=env, timeout=180)
                    if push.returncode == 0:
                        pushed = True
                        break
                    last_err = (push.stderr or push.stdout).strip()[:300]
                if not pushed:
                    return {"ok": False, "message": f"Push fehlgeschlagen (Commit {commit_hash} lokal): {last_err}"}
                return {"ok": True, "commit": commit_hash,
                        "message": f"Daten nach GitHub gepusht · {commit_hash} · {message}"}
            except Exception as e:
                return {"ok": False, "message": str(e)[:300]}


def _data_sync_callback(summary):
    paths = ["cache", "config/data.json", "site/datasets", "site/data.js", "data", "results"]
    msg = f"chore(data): fetch OHLCV + rebuild datasets [{len(summary.get('symbols', []))} symbols, {len(summary.get('timeframes', []))} timeframes]"
    return SYNCER.sync_paths(paths, msg)


SYNCER = GithubSyncer()
AGENT = agent_bridge.AgentBridge(BASE)
ALERTS_ENGINE = None


def alerts_engine():
    """Liefert die Alarm-Engine für das aktuelle Zustandsverzeichnis (A25)."""
    global ALERTS_ENGINE
    current_dir = alerts.alerts_dir(BASE)
    if ALERTS_ENGINE is not None and getattr(ALERTS_ENGINE, "store", None) is not None:
        if ALERTS_ENGINE.store.dir == current_dir:
            return ALERTS_ENGINE
    ALERTS_ENGINE = alerts.AlertEngine(
        alerts.AlertStore(BASE), base_dir=BASE, log_fn=AGENT.log_entry
    )
    return ALERTS_ENGINE


def _chat_context_provider(dataset=None, focus=False):
    """Sammelt Chart-Kontext (und optional Screenshot) für den eingebetteten Dialog."""
    ds = dataset or AGENT.active_dataset()
    if not ds:
        return {"markdown": "", "screenshotPath": None, "notes": ["Kein aktiver Datensatz bekannt"],
                "focus": {"requested": bool(focus), "active": False}}
    chart_state = None
    screenshot_path = None
    if AGENT.client_count() > 0:
        live = AGENT.submit_command({"cmd": "getState"}, timeout=3.0, dataset=ds, broadcast=True)
        if live.get("ok") and isinstance(live.get("result"), dict) and live["result"].get("ok"):
            chart_state = live["result"].get("data")
            # Screenshot nur anfragen, wenn der Chart-Browser erreichbar ist (spart Timeouts).
            shot = AGENT.submit_command(
                {"cmd": "screenshot", "type": "image/png"}, timeout=8.0, dataset=ds, broadcast=True
            )
            if shot.get("ok") and isinstance(shot.get("result"), dict) and shot["result"].get("ok"):
                data = shot["result"].get("data")
                if isinstance(data, dict) and isinstance(data.get("path"), str):
                    screenshot_path = data["path"]
    state_exists = os.path.exists(state_file(ds))
    ctx = agent_context.build_context(
        BASE, ds,
        workspace_state=load_state(ds),
        state_exists=state_exists,
        chart_state=chart_state,
        plugin_state={"globalLines": load_global_lines(), "rsiLines": load_rsi_lines()},
        focus=bool(focus),
        screenshot_path=screenshot_path,
    )
    focus_info = ctx.get("focus") if isinstance(ctx.get("focus"), dict) else {}
    focus_shot = focus_info.get("screenshot") if isinstance(focus_info.get("screenshot"), dict) else {}
    notes = list(ctx.get("notes") or [])
    shot_info = ctx.get("screenshotInfo") if isinstance(ctx.get("screenshotInfo"), dict) else None
    out_screenshot = focus_shot.get("path") if focus_info.get("active") and focus_shot.get("ok") else screenshot_path
    if focus_info.get("active") and not (focus_shot.get("ok")):
        fallback = agent_context.screenshot_info(screenshot_path, kind="full", fallback=True) if screenshot_path else None
        if fallback is not None:
            out_screenshot = fallback["path"]
            shot_info = fallback
            msg = "Fokus-Zuschnitt fehlgeschlagen – Voll-Screenshot wird als Fallback angehängt"
            if msg not in notes:
                notes.append(msg)
        else:
            out_screenshot = None
            shot_info = None
            msg = "Kein Screenshot verfügbar – keine Bildanalyse möglich"
            if msg not in notes:
                notes.append(msg)
    elif shot_info is None and screenshot_path:
        shot_info = agent_context.screenshot_info(screenshot_path, kind="full")
    return {
        "datasetId": ds,
        "markdown": agent_context.render_markdown(ctx),
        "screenshotPath": out_screenshot,
        "screenshotInfo": shot_info,
        "focusMarks": ctx.get("focusMarks") or [],
        "focusNumbers": [m.get("number") for m in (ctx.get("focusMarks") or []) if isinstance(m, dict)],
        "focus": focus_info,
        "notes": notes,
    }


def _chat_artifact_dir():
    return (
        getattr(AGENT, "screenshot_dir", None)
        or os.environ.get(agent_bridge.SCREENSHOT_DIR_ENV, "").strip()
        or "/tmp/opencode"
    )


CHAT = agent_chat.ChatService(
    BASE, context_provider=_chat_context_provider, artifact_dir=_chat_artifact_dir,
)

AGENT_ERROR_HTTP = {
    "VALIDATION": 400,
    "READ_ONLY": 403,
    "CONFIRMATION_REQUIRED": 409,
    "NO_CLIENT": 503,
    "TIMEOUT": 504,
    "INVALID_RESULT": 502,
    "DATASET_NOT_FOUND": 404,
    "VARIANT_NOT_FOUND": 404,
    "DATASET_INVALID": 422,
    "PINE_ERROR": 422,
    "OPENPINESCRIPT_MISSING": 500,
    "DATASET_WRITE_ERROR": 500,
}


def agent_http_status(payload):
    if payload.get("ok"):
        return 200
    code = (payload.get("error") or {}).get("code")
    return AGENT_ERROR_HTTP.get(code, 400)


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".mjs": "text/javascript",
        ".js": "text/javascript",
        ".wasm": "application/wasm",
        ".json": "application/json",
    }

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        if getattr(self, "_agent_set_cookie", False):
            self._agent_set_cookie = False
            try:
                self.send_header(
                    "Set-Cookie",
                    f"rh_agent_token={AGENT.token()}; Path=/; SameSite=Strict",
                )
            except Exception:
                pass
        super().end_headers()

    def log_message(self, *args):
        pass

    def _json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _text(self, code, text, content_type="text/markdown; charset=utf-8"):
        body = text.encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _bytes(self, code, body, content_type, headers=None):
        self.send_response(code)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        for key, value in (headers or {}).items():
            self.send_header(key, value)
        self.end_headers()
        self.wfile.write(body)

    def _id(self, path, prefix):
        m = re.fullmatch(prefix + r"/([a-zA-Z0-9_-]{1,120})", path)
        return m.group(1) if m else None

    def _read_json(self, max_bytes=MAX_BODY):
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            raise ValueError("bad Content-Length")
        if length <= 0 or length > max_bytes:
            raise OverflowError(f"body empty or too large (>{max_bytes // (1024 * 1024)} MB)")
        raw = self.rfile.read(length)
        try:
            return json.loads(raw)
        except Exception as e:
            raise ValueError(f"invalid JSON: {e}")

    def _read_raw(self, max_bytes=MAX_BACKUP_BODY):
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            raise ValueError("bad Content-Length")
        if length <= 0 or length > max_bytes:
            raise OverflowError(f"body empty or too large (>{max_bytes // (1024 * 1024)} MB)")
        return self.rfile.read(length)

    # -- Agent-Bridge ---------------------------------------------------------

    def _agent_token(self):
        header = self.headers.get("X-Agent-Token")
        if header and header.strip():
            return header.strip()
        parsed = urllib.parse.urlsplit(self.path)
        qs = urllib.parse.parse_qs(parsed.query)
        if qs.get("token"):
            return qs["token"][0].strip()
        cookie = self.headers.get("Cookie", "")
        for part in cookie.split(";"):
            key, sep, value = part.strip().partition("=")
            if sep and key == "rh_agent_token":
                return value.strip()
        return ""

    def _agent_authorized(self):
        return AGENT.check_token(self._agent_token())

    def _require_agent_auth(self):
        if self._agent_authorized():
            return True
        self._json(401, agent_bridge.error_payload(
            "UNAUTHORIZED", "Agent-Token fehlt oder ist ungültig", "$"
        ))
        return False

    def _serve_agent_events(self, query):
        params = urllib.parse.parse_qs(query)
        dataset = (params.get("dataset") or params.get("datasetId") or [""])[0][:120]
        label = (params.get("label") or [""])[0][:120]
        client = AGENT.register_client(dataset=dataset, label=label)
        try:
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream; charset=utf-8")
            self.send_header("Cache-Control", "no-cache, no-store")
            self.send_header("Connection", "keep-alive")
            self.send_header("X-Accel-Buffering", "no")
            self.end_headers()
            ready = {
                "ok": True,
                "clientId": client.id,
                "datasetId": dataset,
                "readOnly": AGENT.is_read_only(),
            }
            self.wfile.write(f"event: ready\ndata: {json.dumps(ready)}\n\n".encode("utf-8"))
            self.wfile.flush()
            while True:
                msg = AGENT.next_event(client, timeout=10.0)
                if msg is None:
                    self.wfile.write(b": keepalive\n\n")
                else:
                    kind = msg.get("type") or "message"
                    data = json.dumps(msg, ensure_ascii=False)
                    self.wfile.write(f"event: {kind}\ndata: {data}\n\n".encode("utf-8"))
                self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError, OSError, ValueError):
            pass
        finally:
            AGENT.unregister_client(client)

    def do_GET(self):
        parsed = urllib.parse.urlsplit(self.path)
        path = parsed.path
        if path in ("/", "/index.html", "/chat.html"):
            self._agent_set_cookie = True
        if path == "/chat":
            location = "/chat.html" + (("?" + parsed.query) if parsed.query else "")
            self.send_response(302)
            self.send_header("Location", location)
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        if path in ("/api/alerts", "/api/alerts/events", "/api/alerts/status"):
            if not self._require_agent_auth():
                return
            try:
                engine = alerts_engine()
                if path == "/api/alerts":
                    rules = engine.store.list_rules()
                    return self._json(200, {
                        "ok": True, "schema": alerts.SCHEMA,
                        "schemaVersion": alerts.SCHEMA_VERSION, "rules": rules,
                    })
                if path == "/api/alerts/events":
                    qs = urllib.parse.parse_qs(parsed.query)
                    after = (qs.get("after") or ["0"])[0]
                    limit = (qs.get("limit") or ["100"])[0]
                    rule_id = (qs.get("ruleId") or qs.get("rule") or [None])[0]
                    out = engine.store.events(after=after, limit=limit, rule_id=rule_id or None)
                    return self._json(200, {"ok": True, **out})
                return self._json(200, engine.status())
            except alerts.AlertError as e:
                return self._json(e.status, agent_bridge.error_payload(e.code, e.message, e.path))
            except Exception as e:
                return self._json(500, agent_bridge.error_payload(
                    "OPERATION_FAILED", str(e), "$"
                ))
        if path == "/api/agent/config":
            if not self._require_agent_auth():
                return
            return self._json(200, {
                "ok": True,
                "readOnly": AGENT.is_read_only(),
                "clients": AGENT.client_count(),
            })
        if path == "/api/agent/status":
            if not self._require_agent_auth():
                return
            return self._json(200, AGENT.status())
        if path == "/api/agent/log":
            if not self._require_agent_auth():
                return
            qs = urllib.parse.parse_qs(parsed.query)
            try:
                limit = int((qs.get("limit") or ["50"])[0])
            except ValueError:
                limit = 50
            return self._json(200, {"ok": True, "entries": AGENT.read_log(limit)})
        if path == "/api/agent/context":
            if not self._require_agent_auth():
                return
            qs = urllib.parse.parse_qs(parsed.query)
            dataset = (qs.get("dataset") or qs.get("datasetId") or [""])[0].strip()[:120]
            if not dataset:
                dataset = AGENT.active_dataset() or ""
            if not dataset:
                return self._json(503, agent_bridge.error_payload(
                    "NO_CLIENT", "Kein aktiver Datensatz bekannt (Chart-Seite öffnen oder dataset angeben)", "$.dataset"
                ))
            fmt = (qs.get("format") or ["json"])[0].strip().lower()
            if fmt in ("markdown", "text"):
                fmt = "md"
            if fmt not in ("json", "md"):
                return self._json(400, agent_bridge.error_payload(
                    "VALIDATION", "format muss json oder md sein", "$.format"
                ))
            focus_raw = (qs.get("focus") or [""])[0].strip().lower()
            if focus_raw in ("", "0", "false", "no", "off"):
                focus_mode = False
            elif focus_raw in ("1", "true", "yes", "on"):
                focus_mode = True
            else:
                return self._json(400, agent_bridge.error_payload(
                    "VALIDATION", "focus muss true/false sein", "$.focus"
                ))
            try:
                limits = {
                    "bars": (qs.get("bars") or [None])[0],
                    "focusBars": (qs.get("focusBars") or qs.get("focus_bars") or [None])[0],
                    "drawings": (qs.get("drawings") or [None])[0],
                    "trades": (qs.get("trades") or [None])[0],
                    "indicators": (qs.get("indicators") or [None])[0],
                }
                include_raw = (qs.get("include") or [None])[0]
                if include_raw is None:
                    # Alt-Aufrufer mit expliziten Einzel-Limits bekommen genau diese Details.
                    include = []
                    if qs.get("bars") or qs.get("focusBars") or qs.get("focus_bars"):
                        include.append("bars")
                    if qs.get("drawings"):
                        include.append("drawings")
                    if qs.get("trades"):
                        include.append("trades")
                    if qs.get("indicators"):
                        include.append("indicators")
                else:
                    include = include_raw
                time_from = (qs.get("from") or qs.get("from_ms") or [None])[0]
                time_to = (qs.get("to") or qs.get("to_ms") or [None])[0]
                chart_state = None
                screenshot_path = None
                if AGENT.client_count() > 0:
                    live = AGENT.submit_command(
                        {"cmd": "getState"}, timeout=3.0, dataset=dataset or None, broadcast=True
                    )
                    if live.get("ok") and isinstance(live.get("result"), dict) and live["result"].get("ok"):
                        chart_state = live["result"].get("data")
                    if focus_mode:
                        shot = AGENT.submit_command(
                            {"cmd": "screenshot", "type": "image/png"}, timeout=8.0,
                            dataset=dataset or None, broadcast=True,
                        )
                        if shot.get("ok") and isinstance(shot.get("result"), dict) and shot["result"].get("ok"):
                            data = shot["result"].get("data")
                            if isinstance(data, dict) and isinstance(data.get("path"), str):
                                screenshot_path = data["path"]
                workspace = load_state(dataset)
                ctx = agent_context.build_context(
                    BASE, dataset,
                    workspace_state=workspace,
                    state_exists=os.path.exists(state_file(dataset)) or bool(workspace.get("updatedAt")),
                    chart_state=chart_state,
                    plugin_state={"globalLines": load_global_lines(), "rsiLines": load_rsi_lines()},
                    limits=limits,
                    focus=focus_mode,
                    screenshot_path=screenshot_path,
                    include=include,
                    time_from=time_from,
                    time_to=time_to,
                )
                AGENT.log_entry(
                    "context",
                    dataset=dataset,
                    command={"focus": focus_mode, "format": fmt, "include": ctx.get("included") or []},
                    result={"ok": True, "markdownChars": len(agent_context.render_markdown(ctx))
                            if fmt == "md" else None, "focusActive": bool((ctx.get("focus") or {}).get("active"))},
                )
                if fmt == "md":
                    return self._text(200, agent_context.render_markdown(ctx))
                return self._json(200, ctx)
            except agent_context.ContextError as exc:
                AGENT.log_entry(
                    "context", dataset=dataset,
                    result={"ok": False, "error": {"code": exc.code, "message": exc.message}},
                )
                return self._json(exc.status, agent_bridge.error_payload(exc.code, exc.message, "$"))
            except Exception as exc:
                return self._json(500, agent_bridge.error_payload("OPERATION_FAILED", str(exc), "$"))
        if path == "/api/agent/data":
            if not self._require_agent_auth():
                return
            qs = urllib.parse.parse_qs(parsed.query)
            flat = {key: values[0] for key, values in qs.items() if values}
            resource = (flat.get("resource") or "").strip().lower()
            dataset = (flat.get("dataset") or flat.get("datasetId") or "").strip()
            fmt = (flat.get("format") or "json").strip().lower()
            if fmt in ("markdown", "text"):
                fmt = "md"
            if fmt not in ("json", "md"):
                return self._json(400, agent_bridge.error_payload(
                    "VALIDATION", "format muss json oder md sein", "$.format"
                ))
            if not dataset and resource not in ("datasets", "watchlist", "results", "pine", "sweeps"):
                dataset = AGENT.active_dataset() or ""
            audit_params = {
                key: flat[key] for key in (
                    "resource", "dataset", "from", "to", "mark", "limit", "offset",
                    "ref", "id", "name", "symbol", "timeframe", "kind", "side",
                ) if key in flat
            }
            try:
                workspace = load_state(dataset) if dataset else None
                result = agent_context.fetch_data(
                    BASE, resource, dataset=dataset or None, params=flat,
                    workspace_state=workspace,
                )
                AGENT.log_entry(
                    "data", resource=resource, dataset=result.get("datasetId") or dataset or None,
                    command=audit_params,
                    result={
                        "ok": True,
                        "count": result.get("count", result.get("totalRows")),
                        "total": result.get("total"),
                    },
                )
                if fmt == "md":
                    return self._text(200, agent_context.render_data_markdown(result))
                return self._json(200, result)
            except agent_context.ContextError as exc:
                AGENT.log_entry(
                    "data", resource=resource, dataset=dataset or None, command=audit_params,
                    result={"ok": False, "error": {"code": exc.code, "message": exc.message}},
                )
                return self._json(exc.status, agent_bridge.error_payload(exc.code, exc.message, "$"))
            except Exception as exc:
                return self._json(500, agent_bridge.error_payload("OPERATION_FAILED", str(exc), "$"))
        if path == "/api/agent/poll":
            if not self._require_agent_auth():
                return
            self.close_connection = True
            qs = urllib.parse.parse_qs(parsed.query)
            client_id = (qs.get("client") or [""])[0].strip()[:80]
            client = AGENT.get_client(client_id)
            if client is None:
                return self._json(404, agent_bridge.error_payload(
                    "NO_CLIENT", "Unbekannter Poll-Client (Chart-Seite neu laden)", "$.client"
                ))
            try:
                timeout = float((qs.get("timeout") or ["5"])[0])
            except ValueError:
                timeout = 5.0
            timeout = max(0.1, min(timeout, 15.0))
            events = AGENT.next_events(client, timeout=timeout)
            return self._json(200, {"ok": True, "clientId": client.id, "events": events})
        if path == "/api/agent/events":
            if not self._require_agent_auth():
                return
            return self._serve_agent_events(parsed.query)
        if path == "/api/agent/focus":
            if not self._require_agent_auth():
                return
            qs = urllib.parse.parse_qs(parsed.query)
            dataset = (qs.get("dataset") or qs.get("datasetId") or [""])[0].strip()[:120]
            if not dataset:
                dataset = AGENT.active_dataset() or ""
            if not dataset:
                return self._json(503, agent_bridge.error_payload(
                    "NO_CLIENT", "Kein aktiver Datensatz bekannt (Chart-Seite öffnen oder dataset angeben)", "$.dataset"
                ))
            if not pine_loop.DATASET_RE.match(dataset):
                return self._json(400, agent_bridge.error_payload("VALIDATION", "Ungültige Dataset-ID", "$.dataset"))
            return self._json(200, {
                "ok": True, "datasetId": dataset,
                "marks": load_state(dataset).get("focusMarks") or [],
            })
        if path == "/api/pine/files":
            if not self._require_agent_auth():
                return
            try:
                files = pine_files.list_files(BASE)
                AGENT.log_entry(
                    "pine", command={"cmd": "pine.files.list"},
                    result={"ok": True, "count": len(files)},
                )
                return self._json(200, {"ok": True, "files": files})
            except pine_files.PineFileError as e:
                AGENT.log_entry(
                    "pine", command={"cmd": "pine.files.list"},
                    result={"ok": False, "error": {"code": e.code, "message": e.message}},
                )
                return self._json(e.status, agent_bridge.error_payload(e.code, e.message, "$"))
            except Exception as e:
                return self._json(500, agent_bridge.error_payload("OPERATION_FAILED", str(e), "$"))
        if path == "/api/pine/file":
            if not self._require_agent_auth():
                return
            qs = urllib.parse.parse_qs(parsed.query)
            raw_name = (qs.get("name") or [""])[0][:120]
            try:
                res = pine_files.read_file(BASE, raw_name)
                AGENT.log_entry(
                    "pine",
                    command={"cmd": "pine.file.read", "name": res["name"]},
                    result={"ok": True, "bytes": res["size"]},
                )
                return self._json(200, res)
            except pine_files.PineFileError as e:
                AGENT.log_entry(
                    "pine",
                    command={"cmd": "pine.file.read", "name": raw_name},
                    result={"ok": False, "error": {"code": e.code, "message": e.message}},
                )
                return self._json(e.status, agent_bridge.error_payload(e.code, e.message, "$.name"))
            except Exception as e:
                return self._json(500, agent_bridge.error_payload("OPERATION_FAILED", str(e), "$"))
        if path == "/api/chat/config":
            if not self._require_agent_auth():
                return
            return self._json(200, CHAT.info())
        if path == "/api/chat/providers":
            if not self._require_agent_auth():
                return
            try:
                return self._json(200, CHAT.providers_payload())
            except agent_config.ConfigError as e:
                return self._json(e.status, agent_bridge.error_payload(e.code, e.message, "$"))
            except agent_chat.ChatError as e:
                return self._json(e.status, agent_bridge.error_payload(e.code, e.message, "$"))
            except Exception as e:
                return self._json(500, agent_bridge.error_payload("OPERATION_FAILED", str(e), "$"))
        if path == "/api/chat/history":
            if not self._require_agent_auth():
                return
            qs = urllib.parse.parse_qs(parsed.query)
            try:
                limit = int((qs.get("limit") or ["100"])[0])
            except ValueError:
                limit = 100
            return self._json(200, {"ok": True, "entries": CHAT.history(limit)})
        if path == "/api/chat/attachment":
            if not self._require_agent_auth():
                return
            qs = urllib.parse.parse_qs(parsed.query)
            job_id = (qs.get("job") or [""])[0].strip()[:80]
            attachment = CHAT.attachment_for_job(job_id) if job_id else None
            if not attachment:
                return self._json(404, agent_bridge.error_payload(
                    "ATTACHMENT_NOT_FOUND", "Kein Bildanhang für diesen Chat-Job", "$.job"
                ))
            try:
                with open(attachment["path"], "rb") as f:
                    body = f.read()
            except OSError:
                return self._json(404, agent_bridge.error_payload(
                    "ATTACHMENT_NOT_FOUND", "Bildanhang nicht lesbar", "$.job"
                ))
            self.send_response(200)
            self.send_header("Content-Type", attachment.get("mimeType") or "image/png")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if path == "/api/chat/events":
            if not self._require_agent_auth():
                return
            qs = urllib.parse.parse_qs(parsed.query)
            job_id = (qs.get("job") or [""])[0].strip()[:80]
            if not job_id or CHAT.get_job(job_id) is None:
                return self._json(404, agent_bridge.error_payload(
                    "JOB_NOT_FOUND", "Chat-Job nicht gefunden", "$.job"
                ))
            self.close_connection = True
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream; charset=utf-8")
            self.send_header("Cache-Control", "no-cache, no-store")
            self.send_header("Connection", "close")
            self.send_header("X-Accel-Buffering", "no")
            self.end_headers()
            after = 0
            try:
                while True:
                    events, done = CHAT.wait_events(job_id, after=after, timeout=10.0)
                    if events is None:
                        break
                    for ev in events:
                        data = json.dumps(ev, ensure_ascii=False)
                        self.wfile.write(f"event: chat\ndata: {data}\n\n".encode("utf-8"))
                        after += 1
                    self.wfile.flush()
                    if done:
                        break
                    if not events:
                        self.wfile.write(b": keepalive\n\n")
                        self.wfile.flush()
            except (BrokenPipeError, ConnectionResetError, OSError, ValueError):
                pass
            return
        if path == "/api/global-lines":
            return self._json(200, load_global_lines())
        if path == "/api/rsi-lines":
            return self._json(200, load_rsi_lines())
        if path == "/api/data/config":
            try:
                cfg = data_service.load_config()
                return self._json(200, {"ok": True, "config": cfg, "cache": data_service.cache_summary(cfg),
                                        "allowedTimeframes": data_service.ALLOWED_TIMEFRAMES,
                                        "status": data_service.job_snapshot()})
            except Exception as e:
                return self._json(500, {"ok": False, "error": str(e)})
        if path == "/api/data/status":
            try:
                snap = data_service.job_snapshot()
                snap.update({"ok": True, "sync": STORAGE.info()})
                return self._json(200, snap)
            except Exception as e:
                return self._json(500, {"ok": False, "error": str(e)})
        if path == "/api/storage":
            if not self._require_agent_auth():
                return
            try:
                return self._json(200, {
                    "ok": True,
                    "config": STORAGE.public_config(),
                    "status": STORAGE.info(),
                    "backup": STORAGE.backup_status(),
                    "dataSyncStatus": SYNCER.info(),
                    "backends": list(storage.BACKENDS),
                    "labels": storage.BACKEND_LABELS,
                })
            except Exception as e:
                return self._json(500, {"ok": False, "error": str(e)})
        if path == "/api/models":
            if not self._require_agent_auth():
                return
            try:
                return self._json(200, {"ok": True, "models": MODELS.list_models()})
            except Exception as e:
                return self._json(500, {"ok": False, "error": str(e)})
        m = re.fullmatch(r"/api/models/jobs/([a-f0-9]{8,32})", path)
        if m:
            if not self._require_agent_auth():
                return
            try:
                return self._json(200, {"ok": True, "job": MODELS.get_job(m.group(1))})
            except model_packages.ModelError as e:
                return self._json(404, {"ok": False, "error": str(e)})
            except Exception as e:
                return self._json(500, {"ok": False, "error": str(e)})
        if path == "/api/storage/backup/export":
            if not self._require_agent_auth():
                return
            try:
                qs = urllib.parse.parse_qs(parsed.query)
                scopes = (qs.get("scopes") or [""])[0]
                scopes = [s.strip() for s in scopes.split(",") if s.strip()] or None
                data, manifest = STORAGE.export_backup(scopes=scopes)
                AGENT.log_entry("storage.export", scopes=manifest.get("scopes"),
                                files=manifest.get("fileCount"), bytes=manifest.get("totalBytes"))
                stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
                return self._bytes(200, data, "application/zip", {
                    "Content-Disposition": f'attachment; filename="rhcharting-backup-{stamp}.zip"',
                })
            except (storage.StorageError, ValueError) as e:
                return self._json(400, {"ok": False, "error": str(e)})
            except Exception as e:
                return self._json(500, {"ok": False, "error": str(e)})
        if path == "/api/sync/status":
            return self._json(200, STORAGE.info())
        if path == "/api/drawings":
            items = []
            for f in STORAGE.list_local_names():
                p = STORAGE.read_local_direct(f)
                if not p:
                    continue
                try:
                    data = json.load(open(p, encoding="utf-8"))
                    items.append({"id": f[:-5], "count": len(data.get("drawings", {}).get("drawings", [])),
                                  "savedAt": data.get("updatedAt") or datetime.fromtimestamp(
                                      os.path.getmtime(p), tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
                                  "dir": os.path.dirname(p)})
                except Exception:
                    pass
            return self._json(200, {"dir": STORAGE.local_dir, "items": items})
        ident = self._id(path, "/api/state")
        if ident:
            return self._json(200, load_state(ident))
        ident = self._id(path, "/api/drawings")
        if ident:
            return self._json(200, load_state(ident).get("drawings") or {"version": 3, "drawings": []})
        return super().do_GET()

    def _handle_pine_file_save(self):
        if not self._require_agent_auth():
            return
        if AGENT.is_read_only():
            AGENT.log_entry(
                "pine", command={"cmd": "pine.file.save"},
                result={"ok": False, "error": {"code": "READ_ONLY",
                                                "message": "Speichern ist im Read-only-Modus nicht erlaubt"}},
            )
            return self._json(403, agent_bridge.error_payload(
                "READ_ONLY", "Speichern ist im Read-only-Modus nicht erlaubt", "$"
            ))
        data = None
        try:
            data = self._read_json()
            if not isinstance(data, dict):
                raise ValueError("expected a JSON object")
            name = data.get("name")
            source = data.get("source")
            res = pine_files.save_file(BASE, name, source)
            AGENT.log_entry(
                "pine",
                command={"cmd": "pine.file.save", "name": res["name"]},
                result={"ok": True, "bytes": res["size"], "created": res["created"]},
            )
            STORAGE.schedule_backup("pine")
            return self._json(200, res)
        except pine_files.PineFileError as e:
            AGENT.log_entry(
                "pine",
                command={"cmd": "pine.file.save", "name": data.get("name") if isinstance(data, dict) else None},
                result={"ok": False, "error": {"code": e.code, "message": e.message}},
            )
            return self._json(e.status, agent_bridge.error_payload(e.code, e.message, "$"))
        except OverflowError as e:
            AGENT.log_entry(
                "pine", command={"cmd": "pine.file.save"},
                result={"ok": False, "error": {"code": "TOO_LARGE", "message": str(e)}},
            )
            return self._json(413, agent_bridge.error_payload("TOO_LARGE", str(e), "$"))
        except ValueError as e:
            AGENT.log_entry(
                "pine", command={"cmd": "pine.file.save"},
                result={"ok": False, "error": {"code": "VALIDATION", "message": str(e)}},
            )
            return self._json(400, agent_bridge.error_payload("VALIDATION", str(e), "$"))
        except Exception as e:
            return self._json(500, agent_bridge.error_payload("OPERATION_FAILED", str(e), "$"))

    def _alerts_write_denied(self, cmd, rule_id=None):
        AGENT.log_entry(
            "alerts", command={"cmd": cmd, "ruleId": rule_id},
            result={"ok": False, "error": {
                "code": "READ_ONLY",
                "message": "Alarm-Regeln sind im Read-only-Modus nicht änderbar",
            }},
        )
        self._json(403, agent_bridge.error_payload(
            "READ_ONLY", "Alarm-Regeln sind im Read-only-Modus nicht änderbar", "$"
        ))

    def _handle_alerts_put(self, rule_id):
        if not self._require_agent_auth():
            return
        if AGENT.is_read_only():
            return self._alerts_write_denied("alerts.update", rule_id)
        command = {"cmd": "alerts.update", "ruleId": rule_id}
        try:
            data = self._read_json()
            if not isinstance(data, dict):
                raise ValueError("expected a JSON object")
            rule = alerts_engine().store.update_rule(rule_id, data)
            AGENT.log_entry(
                "alerts", command=command,
                result={"ok": True, "ruleId": rule["id"], "symbol": rule["symbol"]},
            )
            return self._json(200, {"ok": True, "rule": rule})
        except OverflowError as e:
            return self._json(413, agent_bridge.error_payload("VALIDATION", str(e), "$"))
        except ValueError as e:
            return self._json(400, agent_bridge.error_payload("VALIDATION", str(e), "$"))
        except alerts.AlertError as e:
            AGENT.log_entry(
                "alerts", command=command,
                result={"ok": False, "error": {"code": e.code, "message": e.message}},
            )
            return self._json(e.status, agent_bridge.error_payload(e.code, e.message, e.path))
        except Exception as e:
            return self._json(500, agent_bridge.error_payload(
                "OPERATION_FAILED", str(e), "$"
            ))

    def do_PUT(self):
        path = urllib.parse.urlsplit(self.path).path
        if path == "/api/pine/file":
            return self._handle_pine_file_save()
        m = re.fullmatch(r"/api/alerts/([a-z0-9][a-z0-9_-]{1,63})", path)
        if m:
            return self._handle_alerts_put(m.group(1))
        return self._json(404, agent_bridge.error_payload("NOT_FOUND", "unknown endpoint", "$"))

    def do_DELETE(self):
        parsed = urllib.parse.urlsplit(self.path)
        path = parsed.path
        m = re.fullmatch(r"/api/alerts/([a-z0-9][a-z0-9_-]{1,63})", path)
        if m:
            if not self._require_agent_auth():
                return
            if AGENT.is_read_only():
                return self._alerts_write_denied("alerts.delete", m.group(1))
            command = {"cmd": "alerts.delete", "ruleId": m.group(1)}
            try:
                removed = alerts_engine().store.remove_rule(m.group(1))
                AGENT.log_entry(
                    "alerts", command=command,
                    result={"ok": True, "ruleId": m.group(1), "name": removed.get("name")},
                )
                return self._json(200, {"ok": True, "removed": m.group(1)})
            except alerts.AlertError as e:
                AGENT.log_entry(
                    "alerts", command=command,
                    result={"ok": False, "error": {"code": e.code, "message": e.message}},
                )
                return self._json(e.status, agent_bridge.error_payload(e.code, e.message, e.path))
            except Exception as e:
                return self._json(500, agent_bridge.error_payload(
                    "OPERATION_FAILED", str(e), "$"
                ))
        m = re.fullmatch(r"/api/models/([a-z][a-z0-9_-]{2,63})", path)
        if not m:
            return self._json(404, {"ok": False, "error": "unknown endpoint"})
        if not self._require_agent_auth():
            return
        try:
            qs = urllib.parse.parse_qs(parsed.query)
            confirm = (qs.get("confirm") or ["0"])[0].strip().lower() in ("1", "true", "yes")
            try:
                body = self._read_json()
            except Exception:
                body = {}
            if isinstance(body, dict) and body.get("confirm") in (True, "true", "1", 1):
                confirm = True
            res = MODELS.remove_model(m.group(1), confirm=confirm)
            AGENT.log_entry("model.remove", modelId=m.group(1),
                            removedDatasets=res.get("removedDatasets"))
            return self._json(200, res)
        except model_packages.ModelError as e:
            return self._json(400, {"ok": False, "error": str(e)})
        except Exception as e:
            return self._json(500, {"ok": False, "error": str(e)})

    def do_POST(self):
        parsed = urllib.parse.urlsplit(self.path)
        path = parsed.path
        if path == "/api/alerts":
            if not self._require_agent_auth():
                return
            if AGENT.is_read_only():
                return self._alerts_write_denied("alerts.create")
            command = {"cmd": "alerts.create"}
            try:
                data = self._read_json()
                if not isinstance(data, dict):
                    raise ValueError("expected a JSON object")
                rule = alerts_engine().store.add_rule(data)
                command.update({"ruleId": rule["id"], "symbol": rule["symbol"],
                                "name": rule["name"]})
                AGENT.log_entry(
                    "alerts", command=command,
                    result={"ok": True, "ruleId": rule["id"]},
                )
                return self._json(200, {"ok": True, "rule": rule})
            except OverflowError as e:
                return self._json(413, agent_bridge.error_payload("VALIDATION", str(e), "$"))
            except ValueError as e:
                return self._json(400, agent_bridge.error_payload("VALIDATION", str(e), "$"))
            except alerts.AlertError as e:
                AGENT.log_entry(
                    "alerts", command=command,
                    result={"ok": False, "error": {"code": e.code, "message": e.message}},
                )
                return self._json(e.status, agent_bridge.error_payload(e.code, e.message, e.path))
            except Exception as e:
                return self._json(500, agent_bridge.error_payload(
                    "OPERATION_FAILED", str(e), "$"
                ))
        m = re.fullmatch(r"/api/alerts/([a-z0-9][a-z0-9_-]{1,63})/(arm|check)", path)
        if m:
            if not self._require_agent_auth():
                return
            rule_id, action = m.group(1), m.group(2)
            if action == "arm":
                if AGENT.is_read_only():
                    return self._alerts_write_denied("alerts.arm", rule_id)
                try:
                    rule, state = alerts_engine().store.arm_rule(rule_id)
                    AGENT.log_entry(
                        "alerts", command={"cmd": "alerts.arm", "ruleId": rule_id},
                        result={"ok": True, "ruleId": rule_id, "armed": state.get("armed")},
                    )
                    return self._json(200, {"ok": True, "rule": rule, "state": state})
                except alerts.AlertError as e:
                    AGENT.log_entry(
                        "alerts", command={"cmd": "alerts.arm", "ruleId": rule_id},
                        result={"ok": False, "error": {"code": e.code, "message": e.message}},
                    )
                    return self._json(e.status, agent_bridge.error_payload(
                        e.code, e.message, e.path
                    ))
                except Exception as e:
                    return self._json(500, agent_bridge.error_payload(
                        "OPERATION_FAILED", str(e), "$"
                    ))
            try:
                result = alerts_engine().check_rule(rule_id)
                AGENT.log_entry(
                    "alerts", command={"cmd": "alerts.check", "ruleId": rule_id},
                    result={"ok": True, "evaluated": result.get("evaluated"),
                            "matched": result.get("matched"),
                            "wouldTrigger": result.get("wouldTrigger")},
                )
                return self._json(200, result)
            except alerts.AlertError as e:
                return self._json(e.status, agent_bridge.error_payload(
                    e.code, e.message, e.path
                ))
            except Exception as e:
                return self._json(500, agent_bridge.error_payload(
                    "OPERATION_FAILED", str(e), "$"
                ))
        if path == "/api/alerts/check":
            if not self._require_agent_auth():
                return
            try:
                data = self._read_json()
                if not isinstance(data, dict):
                    raise ValueError("expected a JSON object")
                target = data.get("rule") if isinstance(data.get("rule"), dict) else data
                if not target and isinstance(data.get("id"), str):
                    target = data["id"]
                elif isinstance(data.get("id"), str) and not target.get("symbol"):
                    target = data["id"]
                result = alerts_engine().check_rule(target)
                AGENT.log_entry(
                    "alerts", command={"cmd": "alerts.check",
                                       "ruleId": result.get("ruleId"),
                                       "symbol": result.get("symbol")},
                    result={"ok": True, "evaluated": result.get("evaluated"),
                            "matched": result.get("matched"),
                            "wouldTrigger": result.get("wouldTrigger")},
                )
                return self._json(200, result)
            except OverflowError as e:
                return self._json(413, agent_bridge.error_payload("VALIDATION", str(e), "$"))
            except ValueError as e:
                return self._json(400, agent_bridge.error_payload("VALIDATION", str(e), "$"))
            except alerts.AlertError as e:
                return self._json(e.status, agent_bridge.error_payload(
                    e.code, e.message, e.path
                ))
            except Exception as e:
                return self._json(500, agent_bridge.error_payload(
                    "OPERATION_FAILED", str(e), "$"
                ))
        if path == "/api/agent/register":
            if not self._require_agent_auth():
                return
            try:
                try:
                    data = self._read_json()
                except OverflowError:
                    data = {}
                if not isinstance(data, dict):
                    raise ValueError("expected a JSON object")
                dataset = data.get("dataset")
                label = data.get("label")
                if dataset is not None and not isinstance(dataset, str):
                    raise ValueError("dataset must be a string")
                if label is not None and not isinstance(label, str):
                    raise ValueError("label must be a string")
                client = AGENT.register_client(dataset=dataset or "", label=label or "")
                return self._json(200, {
                    "ok": True, "clientId": client.id,
                    "datasetId": client.dataset, "readOnly": AGENT.is_read_only(),
                })
            except ValueError as e:
                return self._json(400, agent_bridge.error_payload("VALIDATION", str(e), "$"))
            except Exception as e:
                return self._json(500, agent_bridge.error_payload("OPERATION_FAILED", str(e), "$"))
        if path == "/api/agent/command":
            if not self._require_agent_auth():
                return
            try:
                data = self._read_json()
                if not isinstance(data, dict):
                    raise ValueError("expected a JSON object")
                timeout = data.get("timeout")
                dataset = data.get("dataset")
                if dataset is not None and not isinstance(dataset, str):
                    raise ValueError("dataset must be a string")
                payload = AGENT.submit_command(
                    data.get("command"), timeout=timeout, dataset=dataset,
                    confirm=bool(data.get("confirm", False)),
                )
                return self._json(agent_http_status(payload), payload)
            except OverflowError as e:
                return self._json(413, agent_bridge.error_payload("VALIDATION", str(e), "$"))
            except ValueError as e:
                return self._json(400, agent_bridge.error_payload("VALIDATION", str(e), "$"))
            except Exception as e:
                return self._json(500, agent_bridge.error_payload("OPERATION_FAILED", str(e), "$"))
        if path == "/api/pine/file":
            return self._handle_pine_file_save()
        if path == "/api/agent/pine":
            if not self._require_agent_auth():
                return
            if AGENT.is_read_only():
                return self._json(403, agent_bridge.error_payload(
                    "READ_ONLY", "Pine-Loop ist im Read-only-Modus nicht erlaubt", "$"
                ))
            data = None
            try:
                data = self._read_json()
                if not isinstance(data, dict):
                    raise ValueError("expected a JSON object")
                dataset = data.get("dataset")
                if dataset is not None and not isinstance(dataset, str):
                    raise ValueError("dataset must be a string")
                if not dataset:
                    dataset = AGENT.active_dataset()
                if not dataset:
                    return self._json(503, agent_bridge.error_payload(
                        "NO_CLIENT", "Kein aktiver Datensatz bekannt (Chart-Seite öffnen oder dataset angeben)", "$.dataset"
                    ))
                res = pine_loop.run_pine(BASE, dataset, data.get("name"), data.get("source"))
                reloaded = AGENT.notify_dataset(dataset, {
                    "type": "reload", "datasetId": res["datasetId"], "name": res["name"],
                })
                res["reloaded"] = reloaded
                STORAGE.schedule_backup("pine")
                AGENT.log_entry(
                    "pine",
                    command={"cmd": "pine.run", "name": res["name"], "datasetId": res["datasetId"]},
                    result={"ok": True, "resultsDir": res["resultsDir"], "trades": res["trades"],
                            "reloaded": reloaded},
                )
                return self._json(200, res)
            except pine_loop.PineLoopError as e:
                AGENT.log_entry(
                    "pine",
                    command={"cmd": "pine.run", "name": data.get("name") if isinstance(data, dict) else None},
                    result={"ok": False, "error": {"code": e.code, "message": e.message}},
                )
                return self._json(e.status, agent_bridge.error_payload(e.code, e.message, "$.source" if e.code == "PINE_ERROR" else "$"))
            except OverflowError as e:
                return self._json(413, agent_bridge.error_payload("VALIDATION", str(e), "$"))
            except ValueError as e:
                return self._json(400, agent_bridge.error_payload("VALIDATION", str(e), "$"))
            except Exception as e:
                return self._json(500, agent_bridge.error_payload("OPERATION_FAILED", str(e), "$"))
        if path == "/api/agent/pine/sweep":
            if not self._require_agent_auth():
                return
            if AGENT.is_read_only():
                return self._json(403, agent_bridge.error_payload(
                    "READ_ONLY", "Pine-Sweep ist im Read-only-Modus nicht erlaubt", "$"
                ))
            data = None
            try:
                data = self._read_json()
                if not isinstance(data, dict):
                    raise ValueError("expected a JSON object")
                dataset = data.get("dataset")
                if dataset is not None and not isinstance(dataset, str):
                    raise ValueError("dataset must be a string")
                if not dataset:
                    dataset = AGENT.active_dataset()
                if not dataset:
                    return self._json(503, agent_bridge.error_payload(
                        "NO_CLIENT", "Kein aktiver Datensatz bekannt (Chart-Seite öffnen oder dataset angeben)", "$.dataset"
                    ))
                res = pine_sweep.run_sweep(
                    BASE, dataset, data.get("name"), data.get("source"), data.get("grid"),
                    max_runs=data.get("maxRuns", pine_sweep.MAX_RUNS),
                    sort_by=data.get("sortBy") if isinstance(data.get("sortBy"), str) else "netProfitPercent",
                )
                STORAGE.schedule_backup("pine")
                AGENT.log_entry(
                    "pine",
                    command={"cmd": "pine.sweep", "name": res["name"], "datasetId": res["datasetId"],
                             "runs": res["runs"]},
                    result={"ok": True, "succeeded": res["succeeded"], "failed": res["failed"],
                            "best": (res.get("best") or {}).get("variantId")},
                )
                return self._json(200, res)
            except pine_sweep.PineSweepError as e:
                AGENT.log_entry(
                    "pine",
                    command={"cmd": "pine.sweep", "name": data.get("name") if isinstance(data, dict) else None},
                    result={"ok": False, "error": {"code": e.code, "message": e.message}},
                )
                return self._json(e.status, agent_bridge.error_payload(e.code, e.message, "$"))
            except OverflowError as e:
                return self._json(413, agent_bridge.error_payload("VALIDATION", str(e), "$"))
            except ValueError as e:
                return self._json(400, agent_bridge.error_payload("VALIDATION", str(e), "$"))
            except Exception as e:
                return self._json(500, agent_bridge.error_payload("OPERATION_FAILED", str(e), "$"))
        if path == "/api/agent/pine/sweep/load":
            if not self._require_agent_auth():
                return
            if AGENT.is_read_only():
                return self._json(403, agent_bridge.error_payload(
                    "READ_ONLY", "Sweep-Laden ist im Read-only-Modus nicht erlaubt", "$"
                ))
            data = None
            try:
                data = self._read_json()
                if not isinstance(data, dict):
                    raise ValueError("expected a JSON object")
                dataset = data.get("dataset")
                if dataset is not None and not isinstance(dataset, str):
                    raise ValueError("dataset must be a string")
                if not dataset:
                    dataset = AGENT.active_dataset()
                if not dataset:
                    return self._json(503, agent_bridge.error_payload(
                        "NO_CLIENT", "Kein aktiver Datensatz bekannt (Chart-Seite öffnen oder dataset angeben)", "$.dataset"
                    ))
                res = pine_sweep.load_variant(BASE, dataset, data.get("name"), data.get("variantId"))
                reloaded = AGENT.notify_dataset(dataset, {
                    "type": "reload", "datasetId": res["datasetId"], "name": res["name"],
                })
                res["reloaded"] = reloaded
                AGENT.log_entry(
                    "pine",
                    command={"cmd": "pine.sweep.load", "name": res["name"], "variantId": res["variantId"],
                             "datasetId": res["datasetId"]},
                    result={"ok": True, "resultsDir": res["resultsDir"], "trades": res["trades"],
                            "reloaded": reloaded},
                )
                return self._json(200, res)
            except pine_sweep.PineSweepError as e:
                AGENT.log_entry(
                    "pine",
                    command={"cmd": "pine.sweep.load", "name": data.get("name") if isinstance(data, dict) else None},
                    result={"ok": False, "error": {"code": e.code, "message": e.message}},
                )
                return self._json(e.status, agent_bridge.error_payload(e.code, e.message, "$"))
            except OverflowError as e:
                return self._json(413, agent_bridge.error_payload("VALIDATION", str(e), "$"))
            except ValueError as e:
                return self._json(400, agent_bridge.error_payload("VALIDATION", str(e), "$"))
            except Exception as e:
                return self._json(500, agent_bridge.error_payload("OPERATION_FAILED", str(e), "$"))
        if path == "/api/chat/clear":
            if not self._require_agent_auth():
                return
            try:
                try:
                    data = self._read_json()
                except OverflowError:
                    data = {}
                if data is None:
                    data = {}
                if not isinstance(data, dict):
                    raise ValueError("expected a JSON object")
                include_log = data.get("includeLog", False)
                if not isinstance(include_log, bool):
                    raise ValueError("includeLog muss true/false sein")
                info = CHAT.clear(include_log=include_log)
                return self._json(200, info)
            except agent_chat.ChatError as e:
                return self._json(e.status, agent_bridge.error_payload(e.code, e.message, "$"))
            except ValueError as e:
                return self._json(400, agent_bridge.error_payload("VALIDATION", str(e), "$"))
            except Exception as e:
                return self._json(500, agent_bridge.error_payload("OPERATION_FAILED", str(e), "$"))
        if path == "/api/chat/session":
            if not self._require_agent_auth():
                return
            try:
                try:
                    data = self._read_json()
                except OverflowError:
                    data = {}
                if not isinstance(data, dict):
                    raise ValueError("expected a JSON object")
                if data.get("reset"):
                    info = CHAT.reset_session()
                else:
                    info = CHAT.info()
                if "permissions" in data:
                    perms = CHAT.set_permissions(data["permissions"])
                    info = {**CHAT.info(), "permissions": perms}
                return self._json(200, info)
            except agent_chat.ChatError as e:
                return self._json(e.status, agent_bridge.error_payload(e.code, e.message, "$"))
            except ValueError as e:
                return self._json(400, agent_bridge.error_payload("VALIDATION", str(e), "$"))
            except Exception as e:
                return self._json(500, agent_bridge.error_payload("OPERATION_FAILED", str(e), "$"))
        if path == "/api/chat/config":
            if not self._require_agent_auth():
                return
            try:
                data = self._read_json()
                if not isinstance(data, dict):
                    raise ValueError("expected a JSON object")
                info = CHAT.save_config(data)
                return self._json(200, info)
            except agent_config.ConfigError as e:
                return self._json(e.status, agent_bridge.error_payload(e.code, e.message, "$"))
            except agent_chat.ChatError as e:
                return self._json(e.status, agent_bridge.error_payload(e.code, e.message, "$"))
            except OverflowError as e:
                return self._json(413, agent_bridge.error_payload("VALIDATION", str(e), "$"))
            except ValueError as e:
                return self._json(400, agent_bridge.error_payload("VALIDATION", str(e), "$"))
            except Exception as e:
                return self._json(500, agent_bridge.error_payload("OPERATION_FAILED", str(e), "$"))
        if path == "/api/chat/config/test":
            if not self._require_agent_auth():
                return
            try:
                data = self._read_json()
                if not isinstance(data, dict):
                    raise ValueError("expected a JSON object")
                result = CHAT.test_config(data)
                return self._json(200, result)
            except agent_config.ConfigError as e:
                return self._json(e.status, agent_bridge.error_payload(e.code, e.message, "$"))
            except agent_chat.ChatError as e:
                return self._json(e.status, agent_bridge.error_payload(e.code, e.message, "$"))
            except OverflowError as e:
                return self._json(413, agent_bridge.error_payload("VALIDATION", str(e), "$"))
            except ValueError as e:
                return self._json(400, agent_bridge.error_payload("VALIDATION", str(e), "$"))
            except Exception as e:
                return self._json(500, agent_bridge.error_payload("OPERATION_FAILED", str(e), "$"))
        if path == "/api/chat/cancel":
            if not self._require_agent_auth():
                return
            try:
                data = self._read_json()
                if not isinstance(data, dict):
                    raise ValueError("expected a JSON object")
                result = CHAT.cancel_job(data.get("jobId"))
                return self._json(200, result)
            except agent_chat.ChatError as e:
                return self._json(e.status, agent_bridge.error_payload(e.code, e.message, "$"))
            except OverflowError as e:
                return self._json(413, agent_bridge.error_payload("VALIDATION", str(e), "$"))
            except ValueError as e:
                return self._json(400, agent_bridge.error_payload("VALIDATION", str(e), "$"))
            except Exception as e:
                return self._json(500, agent_bridge.error_payload("OPERATION_FAILED", str(e), "$"))
        if path == "/api/chat/message":
            if not self._require_agent_auth():
                return
            try:
                data = self._read_json()
                if not isinstance(data, dict):
                    raise ValueError("expected a JSON object")
                dataset = data.get("dataset")
                if dataset is not None and not isinstance(dataset, str):
                    raise ValueError("dataset must be a string")
                if not dataset:
                    dataset = AGENT.active_dataset()
                permissions = agent_chat.normalize_permissions(data.get("permissions"))
                if AGENT.is_read_only():
                    permissions = {**permissions, "write": False, "execute": False}
                focus = data.get("focus", False)
                if not isinstance(focus, bool):
                    raise ValueError("focus muss true/false sein")
                res = CHAT.start_message(
                    data.get("message"), dataset=dataset, permissions=permissions,
                    focus=focus,
                )
                return self._json(200, res)
            except agent_chat.ChatError as e:
                return self._json(e.status, agent_bridge.error_payload(e.code, e.message, "$"))
            except OverflowError as e:
                return self._json(413, agent_bridge.error_payload("VALIDATION", str(e), "$"))
            except ValueError as e:
                return self._json(400, agent_bridge.error_payload("VALIDATION", str(e), "$"))
            except Exception as e:
                return self._json(500, agent_bridge.error_payload("OPERATION_FAILED", str(e), "$"))
        if path == "/api/agent/focus":
            if not self._require_agent_auth():
                return
            try:
                data = self._read_json()
                if not isinstance(data, dict):
                    raise ValueError("expected a JSON object")
                dataset = data.get("dataset")
                if dataset is not None and not isinstance(dataset, str):
                    raise ValueError("dataset must be a string")
                if not dataset:
                    dataset = AGENT.active_dataset()
                if not dataset:
                    return self._json(503, agent_bridge.error_payload(
                        "NO_CLIENT", "Kein aktiver Datensatz bekannt (Chart-Seite öffnen oder dataset angeben)", "$.dataset"
                    ))
                if not pine_loop.DATASET_RE.match(dataset):
                    return self._json(400, agent_bridge.error_payload("VALIDATION", "Ungültige Dataset-ID", "$.dataset"))
                action = str(data.get("action") or "").strip().lower()
                if not action:
                    raise focus_marks.FocusMarkError("VALIDATION", "action fehlt (add|remove|clear)", 400)
                if action not in ("add", "remove", "clear"):
                    raise focus_marks.FocusMarkError("VALIDATION", "action muss add, remove oder clear sein", 400)
                destructive = action in ("remove", "clear")
                if AGENT.is_read_only():
                    return self._json(403, agent_bridge.error_payload(
                        "READ_ONLY", f"Fokus-Befehl '{action}' ist im Read-only-Modus nicht erlaubt", "$.action"
                    ))
                if destructive and not bool(data.get("confirm", False)) and not AGENT.allow_destructive():
                    return self._json(409, agent_bridge.error_payload(
                        "CONFIRMATION_REQUIRED",
                        f"Destruktiver Befehl 'focus.{action}' benötigt Bestätigung (confirm: true / --confirm)",
                        "$.action",
                    ))
                with STATE_LOCK:
                    state = load_state(dataset)
                    current = state.get("focusMarks") or []
                    mark = None
                    if action == "add":
                        raw_mark = data.get("mark") if isinstance(data.get("mark"), dict) else {
                            k: v for k, v in data.items()
                            if k in ("kind", "time", "price", "t1", "t2", "p1", "p2", "note", "id")
                        }
                        current, mark = focus_marks.add_focus_mark(current, raw_mark)
                    elif action == "remove":
                        current = focus_marks.remove_focus_mark(current, data.get("id"))
                    else:
                        current = []
                    clean = focus_marks.clean_focus_marks(current)
                    state["focusMarks"] = clean
                    state["updatedAt"] = now_iso()
                    STORAGE.write_json(dataset + ".json", state)
                notified = AGENT.notify_dataset(dataset, {
                    "type": "focus", "datasetId": dataset, "marks": clean,
                })
                AGENT.log_entry(
                    "focus",
                    command={"cmd": f"focus.{action}", "datasetId": dataset,
                             "id": mark.get("id") if mark else data.get("id")},
                    result={"ok": True, "count": len(clean), "notified": notified},
                )
                out = {"ok": True, "datasetId": dataset, "marks": clean, "count": len(clean)}
                if mark is not None:
                    out["mark"] = mark
                return self._json(200, out)
            except focus_marks.FocusMarkError as e:
                return self._json(e.status, agent_bridge.error_payload(e.code, e.message, "$"))
            except OverflowError as e:
                return self._json(413, agent_bridge.error_payload("VALIDATION", str(e), "$"))
            except ValueError as e:
                return self._json(400, agent_bridge.error_payload("VALIDATION", str(e), "$"))
            except Exception as e:
                return self._json(500, agent_bridge.error_payload("OPERATION_FAILED", str(e), "$"))
        if path == "/api/agent/result":
            if not self._require_agent_auth():
                return
            try:
                data = self._read_json()
                if not isinstance(data, dict):
                    raise ValueError("expected a JSON object")
                delivered = AGENT.deliver_result(data.get("id"), data.get("result"))
                return self._json(200, {"ok": True, "delivered": delivered})
            except OverflowError as e:
                return self._json(413, agent_bridge.error_payload("VALIDATION", str(e), "$"))
            except ValueError as e:
                return self._json(400, agent_bridge.error_payload("VALIDATION", str(e), "$"))
            except Exception as e:
                return self._json(500, agent_bridge.error_payload("OPERATION_FAILED", str(e), "$"))
        if path == "/api/agent/screen":
            if not self._require_agent_auth():
                return
            try:
                data = self._read_json()
                if not isinstance(data, dict):
                    raise ValueError("expected a JSON object")
                res = screener.screen_datasets(
                    BASE,
                    data.get("criteria"),
                    symbols=data.get("symbols"),
                    timeframes=data.get("timeframes"),
                    sort_by=data.get("sort") if isinstance(data.get("sort"), str) else "score",
                    limit=data.get("limit", 100),
                )
                AGENT.log_entry(
                    "screen",
                    command={"cmd": "screen", "criteria": res["criteria"]},
                    result={"ok": True, "count": res["count"], "scanned": res["scanned"]},
                )
                return self._json(200, res)
            except screener.ScreenerError as e:
                return self._json(e.status, agent_bridge.error_payload(e.code, e.message, "$"))
            except OverflowError as e:
                return self._json(413, agent_bridge.error_payload("VALIDATION", str(e), "$"))
            except ValueError as e:
                return self._json(400, agent_bridge.error_payload("VALIDATION", str(e), "$"))
            except Exception as e:
                return self._json(500, agent_bridge.error_payload("OPERATION_FAILED", str(e), "$"))
        if path == "/api/data/config":
            try:
                data = self._read_json()
                cfg = data_service.save_config(data)
                SYNCER.schedule_paths(["config/data.json"], "chore(data): update configured tickers", delay=2.5)
                return self._json(200, {"ok": True, "config": cfg, "cache": data_service.cache_summary(cfg),
                                        "status": data_service.job_snapshot()})
            except ValueError as e:
                return self._json(400, {"ok": False, "error": str(e)})
            except Exception as e:
                return self._json(500, {"ok": False, "error": str(e)})
        if path == "/api/data/fetch":
            try:
                data = self._read_json()
                if not isinstance(data, dict):
                    data = {}
                symbols = data.get("symbols")
                timeframes = data.get("timeframes")
                force = bool(data.get("force", False))
                started, snap = data_service.start_fetch(symbols=symbols, timeframes=timeframes, force=force,
                                                         on_complete=_data_sync_callback)
                if not started:
                    return self._json(409, {"ok": False, "error": "Datenabruf läuft bereits.", "status": snap})
                return self._json(202, {"ok": True, "status": snap})
            except ValueError as e:
                return self._json(400, {"ok": False, "error": str(e)})
            except Exception as e:
                return self._json(500, {"ok": False, "error": str(e)})
        if path == "/api/rsi-lines":
            try:
                data = self._read_json()
                out = save_rsi_lines(data)
                return self._json(200, {"ok": True, **out, "sync": STORAGE.info()})
            except OverflowError as e:
                return self._json(413, {"ok": False, "error": str(e)})
            except ValueError as e:
                return self._json(400, {"ok": False, "error": str(e)})
            except Exception as e:
                return self._json(500, {"ok": False, "error": str(e)})
        if path == "/api/global-lines":
            try:
                data = self._read_json()
                out = save_global_lines(data)
                return self._json(200, {"ok": True, **out, "sync": STORAGE.info()})
            except OverflowError as e:
                return self._json(413, {"ok": False, "error": str(e)})
            except ValueError as e:
                return self._json(400, {"ok": False, "error": str(e)})
            except Exception as e:
                return self._json(500, {"ok": False, "error": str(e)})
        if path == "/api/storage":
            if not self._require_agent_auth():
                return
            try:
                data = self._read_json()
                STORAGE.save_config(data)
                SYNCER._enabled = None
                cfg = STORAGE.public_config()
                lb = cfg.get("localBackup") or {}
                ds = cfg.get("dataSync") or {}
                AGENT.log_entry("storage.config", backend=cfg.get("backend"),
                                autoSync=bool(cfg.get("autoSync")),
                                dataSyncEnabled=bool(ds.get("enabled")),
                                dataSyncMode=ds.get("mode") or "git",
                                backupPath=lb.get("path") or "",
                                backupScopes=lb.get("scopes") or [],
                                backupAuto=bool(lb.get("auto")))
                return self._json(200, {
                    "ok": True,
                    "config": cfg,
                    "status": STORAGE.info(),
                    "backup": STORAGE.backup_status(),
                })
            except (ValueError, OverflowError) as e:
                return self._json(400, {"ok": False, "error": str(e)})
            except Exception as e:
                return self._json(500, {"ok": False, "error": str(e)})
        if path == "/api/storage/backup":
            if not self._require_agent_auth():
                return
            try:
                try:
                    data = self._read_json()
                except OverflowError:
                    data = {}
                if not isinstance(data, dict):
                    data = {}
                res = STORAGE.backup_local(scopes=data.get("scopes"), reason="manual")
                AGENT.log_entry("storage.backup", scopes=res.get("scopes"),
                                files=res.get("files"), bytes=res.get("bytes"),
                                copied=res.get("copied"), skipped=res.get("skipped"))
                return self._json(200, {"ok": True, **res, "backup": res,
                                        "backupStatus": STORAGE.backup_status(),
                                        "sync": STORAGE.info()})
            except (storage.StorageError, ValueError) as e:
                return self._json(400, {"ok": False, "error": str(e)})
            except OverflowError as e:
                return self._json(413, {"ok": False, "error": str(e)})
            except Exception as e:
                return self._json(500, {"ok": False, "error": str(e)})
        if path == "/api/storage/restore":
            if not self._require_agent_auth():
                return
            try:
                data = self._read_json()
                if not isinstance(data, dict):
                    data = {}
                if not bool(data.get("confirm")):
                    return self._json(400, {"ok": False,
                                            "error": "Wiederherstellung erfordert Bestätigung (confirm=true)"})
                res = STORAGE.restore_local(scopes=data.get("scopes"), confirm=True,
                                            source=data.get("sourcePath") or data.get("source"))
                AGENT.log_entry("storage.restore", scopes=res.get("scopes"),
                                files=res.get("files"), bytes=res.get("bytes"))
                return self._json(200, {"ok": True, **res, "restore": res,
                                        "backupStatus": STORAGE.backup_status(),
                                        "sync": STORAGE.info()})
            except (storage.StorageError, ValueError) as e:
                return self._json(400, {"ok": False, "error": str(e)})
            except OverflowError as e:
                return self._json(413, {"ok": False, "error": str(e)})
            except Exception as e:
                return self._json(500, {"ok": False, "error": str(e)})
        if path == "/api/storage/backup/import":
            if not self._require_agent_auth():
                return
            try:
                raw = self._read_raw()
            except OverflowError as e:
                return self._json(413, {"ok": False, "error": str(e)})
            except ValueError as e:
                return self._json(400, {"ok": False, "error": str(e)})
            try:
                qs = urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query)
                apply_flag = (qs.get("apply") or ["0"])[0].strip().lower() in ("1", "true", "yes")
                confirm_flag = (qs.get("confirm") or ["0"])[0].strip().lower() in ("1", "true", "yes")
                scopes_raw = (qs.get("scopes") or [""])[0]
                scopes = [s.strip() for s in scopes_raw.split(",") if s.strip()] or None
                if apply_flag:
                    if not confirm_flag:
                        return self._json(400, {"ok": False,
                                                "error": "Import erfordert Bestätigung (confirm=1)"})
                    res = STORAGE.apply_import(raw, scopes=scopes, confirm=True)
                    AGENT.log_entry("storage.import", scopes=res.get("scopes"),
                                    files=res.get("files"), bytes=res.get("bytes"))
                    return self._json(200, {"ok": True, **res,
                                            "backupStatus": STORAGE.backup_status()})
                return self._json(200, STORAGE.inspect_import(raw, scopes=scopes))
            except (storage.StorageError, ValueError) as e:
                return self._json(400, {"ok": False, "error": str(e)})
            except Exception as e:
                return self._json(500, {"ok": False, "error": str(e)})
        if path == "/api/storage/test":
            if not self._require_agent_auth():
                return
            try:
                try:
                    data = self._read_json()
                except Exception:
                    data = None
                out = STORAGE.test_config(data if isinstance(data, dict) and data else None)
                return self._json(200, out)
            except Exception as e:
                return self._json(500, {"ok": False, "message": str(e)})
        if path == "/api/import/bundle":
            try:
                bundle = self._read_json(max_bytes=MAX_BUNDLE_BODY)
                res = write_bundle_dataset(bundle, site_dir=ROOT)
                return self._json(200, {"ok": True, **res})
            except OverflowError as e:
                return self._json(413, {"ok": False, "error": str(e)})
            except ValueError as e:
                return self._json(400, {"ok": False, "error": str(e)})
            except Exception as e:
                return self._json(500, {"ok": False, "error": str(e)})
        if path == "/api/models/import":
            if not self._require_agent_auth():
                return
            try:
                raw = self._read_raw(max_bytes=MAX_MODEL_BODY)
            except OverflowError as e:
                return self._json(413, {"ok": False, "error": str(e)})
            except ValueError as e:
                return self._json(400, {"ok": False, "error": str(e)})
            try:
                filename = urllib.parse.unquote(self.headers.get("X-Filename", ""))
                res = MODELS.stage_zip(raw, filename=filename)
                AGENT.log_entry("model.stage", modelId=(res.get("model") or {}).get("id"),
                                bytes=len(raw))
                return self._json(200, {"ok": True, **res})
            except model_packages.ModelError as e:
                return self._json(400, {"ok": False, "error": str(e)})
            except Exception as e:
                return self._json(500, {"ok": False, "error": str(e)})
        m = re.fullmatch(r"/api/models/install/([a-f0-9]{8,32})", path)
        if m:
            if not self._require_agent_auth():
                return
            try:
                job = MODELS.start_install_job(m.group(1))
                AGENT.log_entry("model.install", stagedId=m.group(1), modelId=job.get("target"))
                return self._json(200, {"ok": True, "jobId": job["id"], "job": job})
            except model_packages.ModelError as e:
                return self._json(400, {"ok": False, "error": str(e)})
            except Exception as e:
                return self._json(500, {"ok": False, "error": str(e)})
        m = re.fullmatch(r"/api/models/discard/([a-f0-9]{8,32})", path)
        if m:
            if not self._require_agent_auth():
                return
            try:
                return self._json(200, MODELS.discard_staged(m.group(1)))
            except model_packages.ModelError as e:
                return self._json(400, {"ok": False, "error": str(e)})
            except Exception as e:
                return self._json(500, {"ok": False, "error": str(e)})
        m = re.fullmatch(r"/api/models/([a-z][a-z0-9_-]{2,63})/(run|apply)", path)
        if m:
            if not self._require_agent_auth():
                return
            try:
                body = self._read_json()
                if not isinstance(body, dict):
                    raise model_packages.ModelError("JSON-Objekt erforderlich")
                dataset_id = body.get("datasetId") or body.get("dataset") or ""
                params = body.get("params") if isinstance(body.get("params"), dict) else {}
                if not params:
                    if body.get("threshold") is not None:
                        params["threshold"] = body["threshold"]
                    if body.get("cooldown_bars") is not None:
                        params["cooldown_bars"] = body["cooldown_bars"]
                if m.group(2) == "apply":
                    res = MODELS.apply_model(m.group(1), dataset_id, params)
                    AGENT.log_entry("model.apply", modelId=m.group(1), datasetId=dataset_id,
                                    signals=(res.get("summary") or {}).get("signals"))
                    return self._json(200, res)
                res = MODELS.run_model(m.group(1), dataset_id, params)
                AGENT.log_entry("model.run", modelId=m.group(1), datasetId=dataset_id,
                                outputDatasetId=res.get("datasetId"))
                return self._json(200, res)
            except OverflowError as e:
                return self._json(413, {"ok": False, "error": str(e)})
            except model_packages.ModelError as e:
                return self._json(400, {"ok": False, "error": str(e)})
            except Exception as e:
                return self._json(500, {"ok": False, "error": str(e)})
        m = re.fullmatch(r"/api/models/([a-z][a-z0-9_-]{2,63})/evaluate", path)
        if m:
            if not self._require_agent_auth():
                return
            try:
                body = self._read_json()
                if not isinstance(body, dict):
                    raise model_packages.ModelError("JSON-Objekt erforderlich")
                dataset_id = body.get("datasetId") or body.get("dataset") or ""
                params = body.get("params") if isinstance(body.get("params"), dict) else {}
                if not params:
                    if body.get("threshold") is not None:
                        params["threshold"] = body["threshold"]
                    if body.get("cooldown_bars") is not None:
                        params["cooldown_bars"] = body["cooldown_bars"]
                report = MODELS.evaluate_model(m.group(1), dataset_id, params)
                AGENT.log_entry("model.evaluate", modelId=m.group(1), datasetId=dataset_id,
                                turnF1=(report.get("metrics") or {}).get("turnF1"))
                return self._json(200, {"ok": True, "report": report})
            except OverflowError as e:
                return self._json(413, {"ok": False, "error": str(e)})
            except model_packages.ModelError as e:
                return self._json(400, {"ok": False, "error": str(e)})
            except Exception as e:
                return self._json(500, {"ok": False, "error": str(e)})
        if path == "/api/sync":
            try:
                try:
                    self._read_json()
                except Exception:
                    pass
                res = STORAGE.sync_now()
                return self._json(200, {"ok": res.get("state") != "error", "sync": res})
            except Exception as e:
                return self._json(500, {"ok": False, "error": str(e)})
        ident = self._id(path, "/api/state")
        if ident:
            try:
                data = self._read_json()
                out = sanitize_state(data, ident)
                with STATE_LOCK:
                    STORAGE.write_json(ident + ".json", out)
                return self._json(200, {
                    "ok": True, "dataset": ident, "updatedAt": out["updatedAt"],
                    "count": len(out["drawings"]["drawings"]),
                    "volumeProfiles": len(out["volumeProfiles"]),
                    "focusMarks": len(out.get("focusMarks") or []),
                    "modelOverlays": len(out.get("modelOverlays") or []),
                    "sync": STORAGE.info(),
                })
            except OverflowError as e:
                return self._json(413, {"ok": False, "error": str(e)})
            except ValueError as e:
                return self._json(400, {"ok": False, "error": str(e)})
            except Exception as e:
                return self._json(500, {"ok": False, "error": str(e)})
        ident = self._id(path, "/api/drawings")
        if ident:
            try:
                data = self._read_json()
                if not isinstance(data, dict) or not isinstance(data.get("drawings"), list):
                    return self._json(400, {"ok": False, "error": "expected {version:3, drawings:[...]}"})
                with STATE_LOCK:
                    cur = load_state(ident)
                    cur["version"] = 1
                    cur["datasetId"] = ident
                    cur["updatedAt"] = now_iso()
                    cur["drawings"] = {"version": 3, "drawings": data["drawings"][:5000]}
                    STORAGE.write_json(ident + ".json", cur)
                return self._json(200, {"ok": True, "count": len(cur["drawings"]["drawings"]),
                                        "dataset": ident, "dir": STORAGE.local_dir, "sync": STORAGE.info()})
            except OverflowError as e:
                return self._json(413, {"ok": False, "error": str(e)})
            except ValueError as e:
                return self._json(400, {"ok": False, "error": str(e)})
            except Exception as e:
                return self._json(500, {"ok": False, "error": str(e)})
        return self._json(404, {"ok": False, "error": "unknown endpoint"})


if __name__ == "__main__":
    socketserver.ThreadingTCPServer.allow_reuse_address = True
    ensure_openpinescript()
    os.makedirs(STORAGE.local_dir, exist_ok=True)
    info = STORAGE.info()
    engine = alerts_engine()
    alert_worker_line = "off"
    if alerts.worker_enabled_from_env():
        try:
            engine.start()
            alert_worker_line = f"on · {engine.store.dir}"
        except alerts.AlertError as e:
            alert_worker_line = f"off ({e.message})"
    print(f"serving {ROOT} on 0.0.0.0:{PORT} | state -> {STORAGE.local_dir} | "
          f"storage={info.get('backend')} ({info.get('backendLabel')}) · "
          f"auto-sync={'on' if info.get('autoSync') else 'off'} · alerts-worker={alert_worker_line}",
          flush=True)
    try:
        with socketserver.ThreadingTCPServer(("0.0.0.0", PORT), functools.partial(Handler, directory=ROOT)) as httpd:
            httpd.serve_forever()
    finally:
        engine.stop()
