"""Tests für A23: Lokales Backup/Restore, Data-Sync lokal und Export/Import."""

from __future__ import annotations

import functools
import io
import json
import os
import pathlib
import socketserver
import stat
import subprocess
import sys
import threading
import urllib.error
import urllib.parse
import urllib.request
import zipfile

import pytest

ROOT = pathlib.Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import agent_bridge  # noqa: E402
import serve  # noqa: E402
import storage  # noqa: E402

TOKEN = "local-backup-test-token"
DATASET_ID = "alpaca-stock_test_5m"


def write(path: pathlib.Path, text: str):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def make_workspace(base: pathlib.Path):
    write(base / ".rhcharting" / "state" / f"{DATASET_ID}.json",
          json.dumps({"version": 1, "datasetId": DATASET_ID, "drawings": {"drawings": []}}))
    write(base / "pine" / "sma_cross.pine", "//@version=5\nstrategy(\"SMA\")\n")
    write(base / "results" / "sma_cross" / DATASET_ID / "summary.json",
          json.dumps({"net_profit": 12.5}))
    write(base / "site" / "datasets" / f"{DATASET_ID}.js", "window.LUMEN_PINE = {};\n")
    write(base / "config" / "data.json", json.dumps({"symbols": ["AAPL"], "timeframes": ["5m"]}))
    write(base / "data" / "AAPL.csv", "time,close\n1,100\n")
    write(base / "cache" / "AAPL_5m.json", json.dumps({"cached": True}))
    # Secrets / sensible Dateien, die nie ins Backup duerfen
    write(base / ".rhcharting" / "agent_token", "SECRET AGENT TOKEN MARKER\n")
    write(base / ".rhcharting" / "github_token", "SECRET GITHUB TOKEN MARKER\n")
    write(base / ".rhcharting" / "gdrive_service_account.json", '{"private_key":"SECRET GDRIVE KEY"}\n')
    write(base / ".env", "OPENAI_API_KEY=SECRET ENV MARKER\n")
    write(base / "pine" / ".env", "SECRET PINE ENV MARKER\n")
    write(base / "pine" / "chat_config.json", '{"apiKey":"SECRET CHAT KEY"}\n')
    write(base / "results" / "github_token", "SECRET RESULT TOKEN MARKER\n")
    return base


def make_manager(base: pathlib.Path, target: pathlib.Path, scopes=None, data_sync=None,
                 auto=False, interval=30):
    mgr = storage.StorageManager(str(base))
    cfg = {
        "backend": "local",
        "localDir": ".rhcharting/state",
        "autoSync": True,
        "github": {"repo": "", "branch": "main", "path": "state", "tokenFile": ""},
        "gdrive": {"mode": "mounted", "path": "", "folderId": "", "credentialsFile": ""},
        "localBackup": {
            "path": str(target),
            "scopes": scopes if scopes is not None else list(storage.SCOPE_IDS),
            "auto": auto,
            "intervalMinutes": interval,
        },
        "dataSync": data_sync or {"enabled": False, "mode": "git"},
    }
    mgr.save_config(cfg)
    return mgr


def zip_bytes(entries, extra=None):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        for name, data in entries.items():
            zf.writestr(name, data)
        if extra:
            extra(zf)
    return buf.getvalue()


def walk_relative(root: pathlib.Path):
    return sorted(str(p.relative_to(root)).replace(os.sep, "/")
                  for p in root.rglob("*") if p.is_file())


def test_local_backup_copies_scopes_excludes_secrets_and_is_incremental(tmp_path):
    base = make_workspace(tmp_path / "ws")
    target = tmp_path / "backup"
    target.mkdir()
    mgr = make_manager(base, target)  # default scopes ohne cache
    res = mgr.backup_local(scopes=list(storage.SCOPE_IDS))
    assert res["ok"] is True
    assert pathlib.Path(res["path"]) == target.resolve()
    assert (target / "state" / f"{DATASET_ID}.json").is_file()
    assert (target / "pine" / "sma_cross.pine").is_file()
    assert (target / "results" / "sma_cross" / DATASET_ID / "summary.json").is_file()
    assert (target / "site" / "datasets" / f"{DATASET_ID}.js").is_file()
    assert (target / "config" / "data.json").is_file()
    assert (target / "data" / "AAPL.csv").is_file()
    assert (target / "cache" / "AAPL_5m.json").is_file()
    assert (target / "backup-manifest.json").is_file()
    assert res["copied"] >= 7
    assert res["files"] == len(walk_relative(target)) - 1

    files = set(walk_relative(target))
    for forbidden in ("pine/.env", "pine/chat_config.json", "results/github_token",
                      ".rhcharting/agent_token", ".rhcharting/github_token",
                      ".rhcharting/storage.json", ".env"):
        assert forbidden not in files, forbidden
    for rel in files:
        assert "service_account" not in rel and "github_token" not in rel
    joined = "\n".join((target / rel).read_text(encoding="utf-8", errors="ignore")
                        for rel in files)
    assert "SECRET" not in joined
    assert ".tmp" not in joined

    # Unveraendert -> inkrementell nichts kopieren
    res2 = mgr.backup_local(scopes=list(storage.SCOPE_IDS))
    assert res2["copied"] == 0 and res2["skipped"] == res2["files"]
    # Aenderung -> genau eine Datei kopieren
    write(base / "pine" / "sma_cross.pine", "//@version=5\nstrategy(\"Changed\")\n")
    res3 = mgr.backup_local(scopes=list(storage.SCOPE_IDS))
    assert res3["copied"] == 1
    assert "Changed" in (target / "pine" / "sma_cross.pine").read_text(encoding="utf-8")
    # Geloeschte Zieldatei wird wieder ergaenzt
    (target / "state" / f"{DATASET_ID}.json").unlink()
    res4 = mgr.backup_local(scopes=list(storage.SCOPE_IDS))
    assert res4["copied"] == 1
    assert (target / "state" / f"{DATASET_ID}.json").is_file()


def test_restore_requires_confirmation_and_saves_rollback(tmp_path):
    base = make_workspace(tmp_path / "ws")
    target = tmp_path / "backup"
    target.mkdir()
    mgr = make_manager(base, target)
    mgr.backup_local(scopes=["state", "pine", "results"])

    old_state = (base / ".rhcharting" / "state" / f"{DATASET_ID}.json").read_text(encoding="utf-8")
    old_pine = (base / "pine" / "sma_cross.pine").read_text(encoding="utf-8")
    old_results = (base / "results" / "sma_cross" / DATASET_ID / "summary.json").read_text(encoding="utf-8")
    write(base / ".rhcharting" / "state" / f"{DATASET_ID}.json", '{"changed": "state"}')
    write(base / "pine" / "sma_cross.pine", "// changed pine\n")
    write(base / "results" / "sma_cross" / DATASET_ID / "summary.json", '{"changed": "results"}')

    with pytest.raises(storage.StorageError):
        mgr.restore_local(confirm=False)

    res = mgr.restore_local(confirm=True, scopes=["state", "pine"])
    assert res["ok"] is True and res["files"] == 2
    assert (base / ".rhcharting" / "state" / f"{DATASET_ID}.json").read_text(encoding="utf-8") == old_state
    assert (base / "pine" / "sma_cross.pine").read_text(encoding="utf-8") == old_pine
    # Nicht gewaehlter Bereich bleibt unveraendert
    assert (base / "results" / "sma_cross" / DATASET_ID / "summary.json").read_text(encoding="utf-8") == '{"changed": "results"}'
    rollback = pathlib.Path(res["rollbackPath"])
    assert rollback.is_dir()
    assert str(rollback).startswith(str(target.resolve()))
    assert (rollback / "state" / f"{DATASET_ID}.json").read_text(encoding="utf-8") == '{"changed": "state"}'
    assert (rollback / "pine" / "sma_cross.pine").read_text(encoding="utf-8") == "// changed pine\n"
    assert (rollback / "backup-manifest.json").is_file()

    # Kompletter Restore stellt auch results wieder her
    res2 = mgr.restore_local(confirm=True, scopes=["results"])
    assert res2["ok"] is True
    assert (base / "results" / "sma_cross" / DATASET_ID / "summary.json").read_text(encoding="utf-8") == old_results


def test_backup_errors_and_restore_missing_manifest(tmp_path):
    base = make_workspace(tmp_path / "ws")
    missing = tmp_path / "missing-backup"
    mgr = make_manager(base, missing)
    with pytest.raises(storage.StorageError) as exc:
        mgr.backup_local()
    assert "fehlt" in str(exc.value)
    (tmp_path / "backup").mkdir()
    mgr.save_config({**mgr.public_config(), "localBackup": {"path": "", "scopes": ["state"]}})
    with pytest.raises(storage.StorageError) as exc:
        mgr.backup_local()
    assert "Pfad" in str(exc.value)

    file_target = tmp_path / "not-a-dir"
    file_target.write_text("x", encoding="utf-8")
    mgr.save_config({**mgr.public_config(), "localBackup": {"path": str(file_target), "scopes": ["state"]}})
    with pytest.raises(storage.StorageError) as exc:
        mgr.backup_local()
    assert "Ordner" in str(exc.value) or "Ziel" in str(exc.value)

    target = tmp_path / "empty-backup"
    target.mkdir()
    mgr.save_config({**mgr.public_config(), "localBackup": {"path": str(target), "scopes": ["state"]}})
    with pytest.raises(storage.StorageError):
        mgr.restore_local(confirm=True)
    with pytest.raises(storage.StorageError) as exc:
        mgr.backup_local(scopes=["bogus"])
    assert "Unbekannter" in str(exc.value)
    with pytest.raises(storage.StorageError) as exc:
        mgr.backup_local(scopes=[])
    assert "Keine" in str(exc.value)
    with pytest.raises(ValueError) as exc:
        mgr.inspect_import(b"not a zip")
    assert "ZIP" in str(exc.value)


def test_export_import_roundtrip_validation_traversal_and_rollback(tmp_path):
    base = make_workspace(tmp_path / "ws")
    target = tmp_path / "backup"
    target.mkdir()
    mgr = make_manager(base, target)
    scopes = ["state", "pine", "results", "datasets", "config", "data"]
    raw, manifest = mgr.export_backup(scopes=scopes)
    assert manifest["fileCount"] >= 6
    with zipfile.ZipFile(io.BytesIO(raw)) as zf:
        names = set(zf.namelist())
        assert "backup-manifest.json" in names
        assert f"state/{DATASET_ID}.json" in names
        assert "pine/sma_cross.pine" in names
        assert "site/datasets/" + DATASET_ID + ".js" in names
        assert "config/data.json" in names
        assert not any("SECRET" in zf.read(n).decode("utf-8", "ignore") for n in names
                       if n != "backup-manifest.json")
        assert "pine/.env" not in names and "pine/chat_config.json" not in names
        assert "results/github_token" not in names

    old_pine = (base / "pine" / "sma_cross.pine").read_text(encoding="utf-8")
    old_state = (base / ".rhcharting" / "state" / f"{DATASET_ID}.json").read_text(encoding="utf-8")
    write(base / "pine" / "sma_cross.pine", "// imported changed\n")
    write(base / ".rhcharting" / "state" / f"{DATASET_ID}.json", '{"changed": true}')

    insp = mgr.inspect_import(raw)
    assert insp["ok"] is True and insp["dryRun"] is True
    assert insp["summary"]["files"] == manifest["fileCount"]
    assert insp["summary"]["bytes"] == manifest["totalBytes"]
    assert set(insp["summary"]["scopes"]) == set(scopes)
    assert (base / "pine" / "sma_cross.pine").read_text(encoding="utf-8") == "// imported changed\n"

    with pytest.raises(storage.StorageError):
        mgr.apply_import(raw, confirm=False)
    res = mgr.apply_import(raw, confirm=True, scopes=["state", "pine"])
    assert res["ok"] is True and res["applied"] is True
    assert res["files"] == 2
    assert (base / "pine" / "sma_cross.pine").read_text(encoding="utf-8") == old_pine
    assert (base / ".rhcharting" / "state" / f"{DATASET_ID}.json").read_text(encoding="utf-8") == old_state
    rollback = pathlib.Path(res["rollbackPath"])
    assert (rollback / "pine" / "sma_cross.pine").read_text(encoding="utf-8") == "// imported changed\n"

    # Fehlerfaelle: Pfad-Traversal, Secrets, unbekannte Pfade, Symlink
    evil_outside = tmp_path / "evil.txt"
    for bad_entries in (
        {"../evil.txt": "evil"},
        {"state/../../evil.txt": "evil"},
        {"pine/.env": "SECRET"},
        {"serve.py": "x"},
        {"backup-manifest.json": "{bad json"},
    ):
        bad = zip_bytes(bad_entries)
        with pytest.raises(ValueError):
            mgr.inspect_import(bad)
        with pytest.raises(storage.StorageError):
            mgr.apply_import(bad, confirm=True)
    assert not evil_outside.exists()

    def add_symlink(zf):
        info = zipfile.ZipInfo("pine/link.pine")
        info.external_attr = (stat.S_IFLNK | 0o777) << 16
        zf.writestr(info, "/etc/passwd")

    bad_link = zip_bytes({"pine/ok.pine": "x"}, extra=add_symlink)
    with pytest.raises(ValueError) as exc:
        mgr.inspect_import(bad_link)
    assert "Link" in str(exc.value)


def test_data_sync_local_mirrors_results_and_git_mode_stays_default(tmp_path, monkeypatch):
    base = make_workspace(tmp_path / "ws")
    target = tmp_path / "backup"
    target.mkdir()
    mgr = make_manager(base, target, scopes=["state", "pine"],
                       data_sync={"enabled": True, "mode": "local"})
    assert mgr.data_sync_mode() == "local"
    monkeypatch.setattr(serve, "BASE", str(base))
    monkeypatch.setattr(serve, "STORAGE", mgr)
    syncer = serve.GithubSyncer()
    monkeypatch.setattr(serve, "SYNCER", syncer)
    assert syncer.enabled(refresh=True) is True

    res = syncer.sync_paths(
        ["cache", "config/data.json", "site/datasets", "site/data.js", "data", "results"],
        "chore(data): test",
    )
    assert res["ok"] is True and res.get("mode") == "local"
    assert (target / "cache" / "AAPL_5m.json").is_file()
    assert (target / "site" / "datasets" / f"{DATASET_ID}.js").is_file()
    assert (target / "config" / "data.json").is_file()
    assert (target / "data" / "AAPL.csv").is_file()
    assert (target / "results" / "sma_cross" / DATASET_ID / "summary.json").is_file()
    # state/pine waren nicht Teil des Data-Syncs (Scopes waren nur state/pine konfiguriert,
    # aber Data-Sync spiegelt seine eigenen Pfade)
    assert not (target / "state").exists()
    assert not (target / "pine").exists()

    write(base / "results" / "sma_cross" / DATASET_ID / "summary.json", '{"net_profit": 99}')
    cb = serve._data_sync_callback({"symbols": ["AAPL"], "timeframes": ["5m"]})
    assert cb["ok"] is True and cb.get("mode") == "local"
    assert "99" in (target / "results" / "sma_cross" / DATASET_ID / "summary.json").read_text(encoding="utf-8")

    # Git-Modus bleibt Standard und verhaelt sich ohne .git-Repo wie bisher (deaktiviert)
    mgr.save_config({**mgr.public_config(), "dataSync": {"enabled": True, "mode": "git"}})
    assert mgr.data_sync_mode() == "git"
    syncer2 = serve.GithubSyncer()
    monkeypatch.setattr(serve, "SYNCER", syncer2)
    assert syncer2.enabled(refresh=True) is False
    out = syncer2.sync_paths(["results"], "msg")
    assert out["ok"] is False


class RunningServer:
    def __init__(self, bridge):
        self.bridge = bridge

    def __enter__(self):
        self._old_agent = serve.AGENT
        serve.AGENT = self.bridge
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


def http_json(port, method, path, payload=None, headers=None):
    hdrs = dict(headers or {})
    data = None
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        hdrs["Content-Type"] = "application/json"
    req = urllib.request.Request(f"http://127.0.0.1:{port}{path}", data=data, headers=hdrs, method=method)
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        return exc.code, json.loads(exc.read().decode("utf-8"))


def http_raw(port, method, path, body=None, headers=None):
    hdrs = dict(headers or {})
    req = urllib.request.Request(f"http://127.0.0.1:{port}{path}", data=body,
                                 headers=hdrs, method=method)
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            return resp.status, dict(resp.headers), resp.read()
    except urllib.error.HTTPError as exc:
        return exc.code, dict(exc.headers), exc.read()


@pytest.fixture
def token_env(monkeypatch):
    monkeypatch.setenv("RH_AGENT_TOKEN", TOKEN)
    monkeypatch.delenv("RH_AGENT_READONLY", raising=False)


def test_http_storage_backup_restore_export_import_auth_and_audit(tmp_path, monkeypatch, token_env):
    base = make_workspace(tmp_path / "ws")
    target = tmp_path / "backup"
    target.mkdir()
    mgr = make_manager(base, target)
    monkeypatch.setattr(serve, "BASE", str(base))
    monkeypatch.setattr(serve, "STORAGE", mgr)
    log_path = tmp_path / "audit.jsonl"
    bridge = agent_bridge.AgentBridge(ROOT, screenshot_dir=str(tmp_path), log_path=str(log_path))
    auth = {"X-Agent-Token": TOKEN}
    with RunningServer(bridge) as srv:
        status, body = http_json(srv.port, "GET", "/api/storage")
        assert status == 401
        status, body = http_json(srv.port, "GET", "/api/storage", headers=auth)
        assert status == 200 and body["ok"] is True
        assert body["config"]["localBackup"]["path"] == str(target)
        assert "backup" in body and body["backup"]["scopes"]
        assert "github_token" not in json.dumps(body)

        status, body = http_json(srv.port, "POST", "/api/storage/backup",
                                 {"scopes": ["state", "pine", "results"]})
        assert status == 401
        status, body = http_json(srv.port, "POST", "/api/storage/backup",
                                 {"scopes": ["state", "pine", "results"]}, auth)
        assert status == 200 and body["ok"] is True
        assert (target / "pine" / "sma_cross.pine").is_file()
        assert not (target / "pine" / ".env").exists()
        assert not (target / "pine" / "chat_config.json").exists()
        assert body["backupStatus"]["files"] >= 3

        write(base / "pine" / "sma_cross.pine", "// changed via http\n")
        status, body = http_json(srv.port, "POST", "/api/storage/restore",
                                 {"scopes": ["pine"]}, auth)
        assert status == 400 and "Bestätigung" in body["error"]
        status, body = http_json(srv.port, "POST", "/api/storage/restore",
                                 {"confirm": True, "scopes": ["pine"]}, auth)
        assert status == 200 and body["ok"] is True
        assert "SMA" in (base / "pine" / "sma_cross.pine").read_text(encoding="utf-8")
        assert pathlib.Path(body["rollbackPath"]).is_dir()

        status, _headers, _body = http_raw(srv.port, "GET", "/api/storage/backup/export?scopes=state,pine")
        assert status == 401
        status, headers, raw = http_raw(srv.port, "GET",
                                        "/api/storage/backup/export?scopes=state,pine", headers=auth)
        assert status == 200 and raw[:2] == b"PK"
        assert "zip" in headers.get("Content-Type", "").lower()
        with zipfile.ZipFile(io.BytesIO(raw)) as zf:
            assert "pine/sma_cross.pine" in zf.namelist()
            assert "backup-manifest.json" in zf.namelist()

        status, _headers, _payload = http_raw(
            srv.port, "POST", "/api/storage/backup/import",
            body=raw, headers={"Content-Type": "application/zip"},
        )
        assert status == 401
        status, headers, payload = http_raw(
            srv.port, "POST", "/api/storage/backup/import", body=raw,
            headers={**auth, "Content-Type": "application/zip"},
        )
        assert status == 200
        insp = json.loads(payload.decode("utf-8"))
        assert insp["dryRun"] is True and insp["summary"]["files"] == 2

        write(base / "pine" / "sma_cross.pine", "// changed before import\n")
        bad = http_raw(srv.port, "POST", "/api/storage/backup/import?apply=1", body=raw,
                       headers={**auth, "Content-Type": "application/zip"})
        assert bad[0] == 400
        ok = http_raw(srv.port, "POST", "/api/storage/backup/import?apply=1&confirm=1", body=raw,
                      headers={**auth, "Content-Type": "application/zip"})
        assert ok[0] == 200
        applied = json.loads(ok[2].decode("utf-8"))
        assert applied["ok"] is True and applied["applied"] is True
        assert "SMA" in (base / "pine" / "sma_cross.pine").read_text(encoding="utf-8")
        assert pathlib.Path(applied["rollbackPath"]).is_dir()

        # Konfigurationsaenderung authentifiziert + auditiert
        status, body = http_json(srv.port, "POST", "/api/storage", {"backend": "local"})
        assert status == 401
        status, body = http_json(srv.port, "POST", "/api/storage", {
            "backend": "local", "localDir": ".rhcharting/state",
            "localBackup": {"path": str(target), "scopes": ["state", "pine"]},
            "dataSync": {"enabled": False, "mode": "git"},
        }, auth)
        assert status == 200 and body["ok"] is True

    audit = log_path.read_text(encoding="utf-8")
    events = [json.loads(line) for line in audit.splitlines() if line.strip()]
    names = {e.get("event") for e in events}
    assert {"storage.backup", "storage.restore", "storage.export", "storage.import",
            "storage.config"} <= names
    assert "SECRET" not in audit
    assert "TOP SECRET" not in audit


def test_storage_backup_frontend_dom_harness():
    script = r"""
import { createStorageBackupController, BACKUP_SCOPES, formatBytes } from './site/storage-backup.mjs';
function makeEl(initial = {}) {
  const classes = new Set();
  return Object.assign({
    value: '', textContent: '', checked: false, style: {},
    classList: {
      toggle: (c, on) => { if (on) classes.add(c); else classes.delete(c); },
      add: (c) => classes.add(c), remove: (c) => classes.delete(c), has: (c) => classes.has(c),
    },
  }, initial);
}
const scopes = {};
for (const s of BACKUP_SCOPES) scopes[s.id] = makeEl();
const elements = {
  path: makeEl(), auto: makeEl(), interval: makeEl(), status: makeEl(),
  summary: makeEl(), scopes,
};
const calls = [];
const confirmCalls = [];
const confirmAnswers = [];
let downloads = [];
function response(status, body, extra = {}) {
  return Object.assign({
    ok: status >= 200 && status < 300, status,
    json: async () => body,
  }, extra);
}
async function fetchImpl(url, opts = {}) {
  const method = opts.method || 'GET';
  const body = opts.body && typeof opts.body === 'string' ? JSON.parse(opts.body) : opts.body;
  calls.push({ url, method, body, contentType: (opts.headers || {})['Content-Type'] });
  if (url === '/api/storage/backup' && method === 'POST') {
    return response(200, { ok: true, copied: 2, skipped: 1, files: 3, bytes: 2048, path: '/tmp/b',
      backupStatus: { state: 'ok', path: '/tmp/b', lastBackup: '2026-12-28T01:00:00Z',
        files: 3, bytes: 2048, scopes: ['state', 'pine'], auto: true, intervalMinutes: 15 } });
  }
  if (url === '/api/storage/restore' && method === 'POST') {
    return response(200, { ok: true, files: 3, bytes: 2048, rollbackPath: '/tmp/b/_rollback/1',
      backupStatus: { state: 'ok', path: '/tmp/b', lastBackup: '2026-12-28T01:00:00Z',
        files: 3, bytes: 2048, scopes: ['state', 'pine'], auto: true, intervalMinutes: 15 } });
  }
  if (url.startsWith('/api/storage/backup/export') && method === 'GET') {
    return response(200, {}, { blob: async () => ({ size: 1234 }) });
  }
  if (url.startsWith('/api/storage/backup/import') && url.includes('apply=1') && method === 'POST') {
    return response(200, { ok: true, applied: true, files: 2, bytes: 100, rollbackPath: '/tmp/b/_rollback/2' });
  }
  if (url.startsWith('/api/storage/backup/import') && method === 'POST') {
    return response(200, { ok: true, dryRun: true, summary: { files: 2, bytes: 100, scopes: ['state'] } });
  }
  return response(404, { ok: false, error: 'unknown' });
}
const ctrl = createStorageBackupController({
  fetchImpl, elements,
  confirmImpl: (msg) => { confirmCalls.push(msg); return confirmAnswers.length ? confirmAnswers.shift() : true; },
  downloadImpl: (blob, filename) => downloads.push({ size: blob.size, filename }),
});
const facts = { format: formatBytes(2048) };
ctrl.fill({ localBackup: { path: '/tmp/b', scopes: ['state', 'pine', 'results', 'datasets', 'config', 'data', 'cache'],
  auto: true, intervalMinutes: 15 } }, { state: 'ok', path: '/tmp/b', files: 3, bytes: 2048,
  scopes: ['state', 'pine'], auto: true, intervalMinutes: 15 });
facts.path = elements.path.value;
facts.checked = Object.fromEntries(BACKUP_SCOPES.map((s) => [s.id, scopes[s.id].checked]));
facts.read = ctrl.read();
facts.summary = elements.summary.textContent;

const backup = await ctrl.backupNow();
facts.backupOk = backup.ok;
facts.backupCall = calls.find((c) => c.url === '/api/storage/backup');
facts.backupStatus = elements.status.textContent;
facts.afterSummary = elements.summary.textContent;

confirmAnswers.push(false);
const cancelledRestore = await ctrl.restore();
facts.restoreCancelled = cancelledRestore.cancelled === true;
facts.restoreConfirmMsg = confirmCalls[confirmCalls.length - 1];
confirmAnswers.push(true);
const restore = await ctrl.restore();
facts.restoreOk = restore.ok;
facts.restoreCall = calls.filter((c) => c.url === '/api/storage/restore').slice(-1)[0];
facts.restoreStatus = elements.status.textContent;

const exp = await ctrl.exportBackup();
facts.exportOk = exp.ok;
facts.exportBytes = exp.bytes;
facts.downloads = downloads;

const file = { name: 'backup.zip', size: 100 };
const inspected = await ctrl.inspectImport(file);
facts.inspectOk = inspected.ok && inspected.dryRun === true;
facts.inspectStatus = elements.status.textContent;
confirmAnswers.push(false);
const cancelledImport = await ctrl.applyImport(file);
facts.importCancelled = cancelledImport.cancelled === true;
confirmAnswers.push(true);
const applied = await ctrl.applyImport(file);
facts.importOk = applied.ok && applied.applied === true;
facts.importCall = calls.filter((c) => c.url.includes('apply=1')).slice(-1)[0];
facts.importStatus = elements.status.textContent;
console.log(JSON.stringify(facts));
"""
    out = subprocess.run(
        ["node", "--input-type=module", "-e", script],
        cwd=str(ROOT), capture_output=True, text=True, timeout=30,
    )
    assert out.returncode == 0, out.stderr
    facts = json.loads(out.stdout)
    assert facts["format"] == "2.0 KB"
    assert facts["path"] == "/tmp/b"
    assert all(facts["checked"].values())
    assert facts["read"]["intervalMinutes"] == 15 and facts["read"]["auto"] is True
    assert "Letzte Sicherung" in facts["summary"] and "2.0 KB" in facts["summary"]
    assert facts["backupOk"] is True
    assert facts["backupCall"]["body"] == {"scopes": ["state", "pine", "results", "datasets", "config", "data", "cache"]}
    assert "Lokal gesichert" in facts["backupStatus"]
    assert "Letzte Sicherung" in facts["afterSummary"]
    assert facts["restoreCancelled"] is True
    assert "Rollback" in facts["restoreConfirmMsg"]
    assert facts["restoreOk"] is True
    assert facts["restoreCall"]["body"]["confirm"] is True
    assert facts["restoreCall"]["body"]["scopes"] == ["state", "pine", "results", "datasets", "config", "data", "cache"]
    assert "Wiederhergestellt" in facts["restoreStatus"]
    assert facts["exportOk"] is True and facts["exportBytes"] == 1234
    assert facts["downloads"] == [{"size": 1234, "filename": "rhcharting-backup.zip"}]
    assert facts["inspectOk"] is True
    assert "Archiv gültig" in facts["inspectStatus"] and "Noch nicht angewendet" in facts["inspectStatus"]
    assert facts["importCancelled"] is True
    assert facts["importOk"] is True
    assert "apply=1" in facts["importCall"]["url"] and "confirm=1" in facts["importCall"]["url"]
    assert facts["importCall"]["contentType"] == "application/zip"
    assert "Importiert" in facts["importStatus"]

    html = (ROOT / "site" / "index.html").read_text(encoding="utf-8")
    for needle in (
        'id="backup-path"', 'id="backup-auto"', 'id="backup-interval"',
        'id="backup-now"', 'id="backup-restore"', 'id="backup-export"',
        'id="backup-import-btn"', 'id="backup-import-file"',
        'id="backup-status"', 'id="backup-summary"',
        'id="storage-data-sync-mode"', "Lokales Backup/Ziel",
        "Jetzt lokal sichern", "Wiederherstellen", "Backup exportieren", "Backup importieren",
        "externes Laufwerk", "nur dieser Rechner", "Secrets",
        "./storage-backup.mjs", "createStorageBackupController",
    ):
        assert needle in html, needle
    for scope in storage.SCOPE_IDS:
        assert f'id="backup-scope-{scope}"' in html
    assert 'value="git"' in html and 'value="local"' in html
