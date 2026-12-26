"""Konfigurierbare Storage-Backends für RHCharting-Workspace-States.

Backends:
  - local:   lokaler Ordner (Default für fremde Klone, gitignored)
  - github:  beliebiges GitHub-Repo/Branch/Pfad über die Contents-API
  - gdrive:  Google Drive (gemounteter Ordner oder Drive-API mit Service-Account)

Die Konfiguration liegt standardmäßig in .rhcharting/storage.json (gitignored)
und kann per UI (/api/storage) oder Environment-Variablen überschrieben werden.
Secrets (GitHub-Token, Service-Account-JSON) werden nie an die UI zurückgegeben.
"""
import base64
import copy
import json
import os
import re
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_LOCAL_DIR = ".rhcharting/state"
DEFAULT_CONFIG = {
    "version": 1,
    "backend": "local",
    "localDir": DEFAULT_LOCAL_DIR,
    "autoSync": True,
    "github": {"repo": "", "branch": "main", "path": "state", "tokenFile": ""},
    "gdrive": {"mode": "mounted", "path": "", "folderId": "", "credentialsFile": ""},
    "dataSync": {"enabled": False},
}
BACKENDS = ("local", "github", "gdrive")
BACKEND_LABELS = {"local": "Lokal", "github": "GitHub", "gdrive": "Google Drive"}


def now_iso():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _as_bool(value, default=False):
    if value is None:
        return default
    if isinstance(value, bool):
        return value
    return str(value).strip().lower() not in ("0", "false", "no", "off", "")


def _resolve(base, path, default=""):
    p = os.path.expanduser(str(path or default or "").strip())
    if not p:
        return ""
    return p if os.path.isabs(p) else os.path.normpath(os.path.join(base, p))


def _deep_copy(obj):
    return json.loads(json.dumps(obj))


def _atomic_write_bytes(path, data, mode=None):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = f"{path}.{os.getpid()}.{threading.get_ident()}.tmp"
    with open(tmp, "wb") as f:
        f.write(data)
    if mode is not None:
        try:
            os.chmod(tmp, mode)
        except Exception:
            pass
    os.replace(tmp, path)


def _read_config_file(path):
    if not os.path.isfile(path):
        return {}
    try:
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def normalize_config(raw=None, base_dir=BASE_DIR):
    cfg = _deep_copy(DEFAULT_CONFIG)
    raw = raw if isinstance(raw, dict) else {}
    backend = str(raw.get("backend") or cfg["backend"]).strip().lower()
    if backend not in BACKENDS:
        backend = "local"
    cfg["backend"] = backend
    cfg["localDir"] = str(raw.get("localDir") or cfg["localDir"]).strip() or DEFAULT_LOCAL_DIR
    cfg["autoSync"] = _as_bool(raw.get("autoSync"), cfg["autoSync"])
    gh = raw.get("github") if isinstance(raw.get("github"), dict) else {}
    cfg["github"].update({
        "repo": str(gh.get("repo") or cfg["github"]["repo"]).strip(),
        "branch": str(gh.get("branch") or cfg["github"]["branch"]).strip() or "main",
        "path": str(gh.get("path") or cfg["github"]["path"]).strip().strip("/") or "state",
        "tokenFile": str(gh.get("tokenFile") or cfg["github"]["tokenFile"]).strip(),
    })
    gd = raw.get("gdrive") if isinstance(raw.get("gdrive"), dict) else {}
    mode = str(gd.get("mode") or cfg["gdrive"]["mode"]).strip().lower()
    if mode not in ("mounted", "api"):
        mode = "mounted"
    cfg["gdrive"].update({
        "mode": mode,
        "path": str(gd.get("path") if gd.get("path") is not None else cfg["gdrive"]["path"]).strip(),
        "folderId": str(gd.get("folderId") or cfg["gdrive"]["folderId"]).strip(),
        "credentialsFile": str(gd.get("credentialsFile") or cfg["gdrive"]["credentialsFile"]).strip(),
    })
    ds = raw.get("dataSync") if isinstance(raw.get("dataSync"), dict) else {}
    cfg["dataSync"]["enabled"] = _as_bool(ds.get("enabled"), bool(raw.get("dataSyncEnabled", False)))

    env = os.environ
    if env.get("RHCHARTING_STORAGE_BACKEND"):
        b = env["RHCHARTING_STORAGE_BACKEND"].strip().lower()
        if b in BACKENDS:
            cfg["backend"] = b
    if env.get("RHCHARTING_LOCAL_DIR"):
        cfg["localDir"] = env["RHCHARTING_LOCAL_DIR"]
    elif env.get("STATE_DIR"):
        cfg["localDir"] = env["STATE_DIR"]
    if env.get("RHCHARTING_AUTO_SYNC") is not None:
        cfg["autoSync"] = _as_bool(env.get("RHCHARTING_AUTO_SYNC"), cfg["autoSync"])
    if env.get("LUMEN_AUTO_GITHUB_SYNC") is not None and not _as_bool(env.get("LUMEN_AUTO_GITHUB_SYNC"), True):
        cfg["autoSync"] = False
    if env.get("RHCHARTING_GITHUB_REPO"):
        cfg["github"]["repo"] = env["RHCHARTING_GITHUB_REPO"].strip()
    if env.get("RHCHARTING_GITHUB_BRANCH"):
        cfg["github"]["branch"] = env["RHCHARTING_GITHUB_BRANCH"].strip()
    if env.get("RHCHARTING_GITHUB_PATH"):
        cfg["github"]["path"] = env["RHCHARTING_GITHUB_PATH"].strip().strip("/") or "state"
    if env.get("RHCHARTING_GITHUB_TOKEN_FILE"):
        cfg["github"]["tokenFile"] = env["RHCHARTING_GITHUB_TOKEN_FILE"].strip()
    if env.get("RHCHARTING_GDRIVE_MODE"):
        m = env["RHCHARTING_GDRIVE_MODE"].strip().lower()
        if m in ("mounted", "api"):
            cfg["gdrive"]["mode"] = m
    if env.get("RHCHARTING_GDRIVE_PATH"):
        cfg["gdrive"]["path"] = env["RHCHARTING_GDRIVE_PATH"].strip()
    if env.get("RHCHARTING_GDRIVE_FOLDER_ID"):
        cfg["gdrive"]["folderId"] = env["RHCHARTING_GDRIVE_FOLDER_ID"].strip()
    if env.get("RHCHARTING_GDRIVE_CREDENTIALS"):
        cfg["gdrive"]["credentialsFile"] = env["RHCHARTING_GDRIVE_CREDENTIALS"].strip()
    if env.get("RHCHARTING_DATA_SYNC") is not None:
        cfg["dataSync"]["enabled"] = _as_bool(env.get("RHCHARTING_DATA_SYNC"), cfg["dataSync"]["enabled"])
    return cfg


def resolve_token(base_dir, cfg):
    gh = cfg.get("github") or {}
    token = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN") or ""
    if not token:
        candidates = []
        token_file = gh.get("tokenFile")
        if token_file:
            candidates.append(_resolve(base_dir, token_file))
        candidates += [
            "/tmp/opencode/github_token",
            os.path.join(base_dir, ".github_token"),
            os.path.join(base_dir, ".rhcharting", "github_token"),
        ]
        for p in candidates:
            try:
                if p and os.path.isfile(p):
                    token = open(p, encoding="utf-8").read().strip()
                    if token:
                        break
            except Exception:
                pass
    return token.strip()


def parse_repo(raw):
    s = str(raw or "").strip()
    s = re.sub(r"^https?://github\.com/", "", s, flags=re.I)
    s = s.strip("/")
    if s.endswith(".git"):
        s = s[:-4]
    parts = s.split("/")
    if len(parts) != 2 or not all(re.fullmatch(r"[A-Za-z0-9_.-]+", p or "") for p in parts):
        return None
    return parts[0], parts[1]


class StorageError(RuntimeError):
    pass


class LocalBackend:
    is_remote = False

    def __init__(self, manager):
        self.manager = manager
        self.root = manager.local_dir

    def dest_key(self):
        return "local:" + self.root

    def label(self):
        return "Lokal"

    def configured(self):
        return True

    def hint(self):
        return ""

    def get_file(self, name):
        path = os.path.join(self.root, name)
        if not os.path.isfile(path):
            return None
        with open(path, "rb") as f:
            return f.read()

    def put_file(self, name, data, message):
        _atomic_write_bytes(os.path.join(self.root, name), data)
        return None

    def test(self):
        try:
            os.makedirs(self.root, exist_ok=True)
            probe = os.path.join(self.root, f".write-test-{os.getpid()}-{threading.get_ident()}")
            with open(probe, "wb") as f:
                f.write(b"ok")
            os.remove(probe)
            return True, f"Lokaler Ordner beschreibbar: {self.root}"
        except Exception as e:
            return False, f"Lokaler Ordner nicht beschreibbar: {e}"


class GitHubBackend:
    is_remote = True
    api_root = "https://api.github.com"

    def __init__(self, manager, cfg, token_override=None):
        self.manager = manager
        self.cfg = cfg
        self.base_dir = manager.base_dir
        self.repo_raw = cfg["github"]["repo"]
        self.branch = cfg["github"]["branch"] or "main"
        self.prefix = (cfg["github"]["path"] or "state").strip("/")
        parsed = parse_repo(self.repo_raw)
        self.owner, self.repo = parsed if parsed else (None, None)
        self.token = (token_override or "").strip() or resolve_token(self.base_dir, cfg)

    def dest_key(self):
        return f"github:{self.repo_raw}:{self.branch}:{self.prefix}"

    def label(self):
        return f"GitHub ({self.repo_raw or 'nicht konfiguriert'}@{self.branch})"

    def configured(self):
        return bool(self.owner and self.repo and self.token)

    def hint(self):
        if not (self.owner and self.repo):
            return "GitHub-Repo als owner/repo konfigurieren"
        if not self.token:
            return "GitHub-Token fehlt (GITHUB_TOKEN/GH_TOKEN oder Token-Datei)"
        return ""

    def _request(self, method, url, body=None, timeout=30, raw=False):
        if not self.token:
            raise StorageError(self.hint() or "GitHub-Token fehlt")
        headers = {
            "Accept": "application/vnd.github.raw+json" if raw else "application/vnd.github+json",
            "Authorization": f"Bearer {self.token}",
            "User-Agent": "RHCharting/1.0",
            "X-GitHub-Api-Version": "2022-11-28",
        }
        data = None
        if body is not None:
            data = json.dumps(body).encode("utf-8")
            headers["Content-Type"] = "application/json"
        req = urllib.request.Request(url, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                payload = resp.read()
                if raw:
                    return resp.status, payload
                return resp.status, json.loads(payload.decode("utf-8") or "{}")
        except urllib.error.HTTPError as e:
            detail = e.read().decode("utf-8", "replace")[:300]
            raise StorageError(f"GitHub HTTP {e.code}: {detail}") from e
        except urllib.error.URLError as e:
            raise StorageError(f"GitHub nicht erreichbar: {e.reason}") from e

    def _contents_url(self, name=""):
        path = "/".join(p for p in (self.prefix, name) if p)
        quoted = urllib.parse.quote(path, safe="/")
        return f"{self.api_root}/repos/{self.owner}/{self.repo}/contents/{quoted}"

    def _get_sha(self, name):
        url = self._contents_url(name) + "?ref=" + urllib.parse.quote(self.branch, safe="")
        try:
            _status, data = self._request("GET", url)
            return data.get("sha") if isinstance(data, dict) else None
        except StorageError as e:
            if "HTTP 404" in str(e):
                return None
            raise

    def get_file(self, name):
        url = self._contents_url(name) + "?ref=" + urllib.parse.quote(self.branch, safe="")
        try:
            _status, data = self._request("GET", url)
        except StorageError as e:
            if "HTTP 404" in str(e):
                return None
            raise
        if not isinstance(data, dict) or "content" not in data:
            return None
        try:
            return base64.b64decode(data.get("content") or "")
        except Exception as e:
            raise StorageError(f"GitHub-Inhalt nicht dekodierbar: {e}") from e

    def put_file(self, name, data, message):
        if not (self.owner and self.repo):
            raise StorageError(self.hint())
        encoded = base64.b64encode(data).decode("ascii")
        url = self._contents_url(name)
        last_err = None
        for attempt in range(2):
            sha = self._get_sha(name)
            body = {"message": message, "content": encoded, "branch": self.branch}
            if sha:
                body["sha"] = sha
            try:
                _status, out = self._request("PUT", url, body=body)
                commit = out.get("commit", {}).get("sha") if isinstance(out, dict) else None
                return commit[:12] if isinstance(commit, str) else None
            except StorageError as e:
                last_err = e
                msg = str(e)
                if attempt == 0 and ("HTTP 409" in msg or "HTTP 422" in msg or "sha" in msg.lower()):
                    continue
                raise
        raise last_err or StorageError("GitHub-Upload fehlgeschlagen")

    def test(self):
        if not (self.owner and self.repo):
            return False, self.hint() or "GitHub-Repo fehlt"
        if not self.token:
            return False, self.hint() or "GitHub-Token fehlt"
        url = (f"{self.api_root}/repos/{self.owner}/{self.repo}/branches/"
               + urllib.parse.quote(self.branch, safe=""))
        try:
            self._request("GET", url, timeout=15)
            return True, f"GitHub verbunden: {self.repo_raw}@{self.branch} (Pfad {self.prefix})"
        except Exception as e:
            return False, str(e)[:300]


class GDriveBackend:
    is_remote = True

    def __init__(self, manager, cfg, credentials_override=None):
        self.manager = manager
        self.cfg = cfg
        self.base_dir = manager.base_dir
        self.mode = cfg["gdrive"]["mode"]
        self.path_raw = cfg["gdrive"]["path"]
        self.root = _resolve(self.base_dir, self.path_raw, "") if self.mode == "mounted" else ""
        self.folder_id = cfg["gdrive"]["folderId"]
        cred_file = cfg["gdrive"]["credentialsFile"]
        self.credentials_file = _resolve(self.base_dir, cred_file, "") if cred_file else None
        self._credentials_override = credentials_override
        self._service = None

    def dest_key(self):
        target = self.root if self.mode == "mounted" else self.folder_id
        return f"gdrive:{self.mode}:{target}"

    def label(self):
        if self.mode == "mounted":
            return f"Google Drive (Ordner {self.path_raw or 'nicht konfiguriert'})"
        return f"Google Drive (API-Ordner {self.folder_id or 'nicht konfiguriert'})"

    def configured(self):
        if self.mode == "mounted":
            return bool(self.root)
        return bool(self.folder_id and (self.credentials_file or self._credentials_override))

    def hint(self):
        if self.mode == "mounted":
            return "" if self.root else "Google-Drive-Ordnerpfad konfigurieren"
        if not self.folder_id:
            return "Google-Drive-Folder-ID konfigurieren"
        if not (self.credentials_file or self._credentials_override):
            return "Service-Account-JSON-Datei konfigurieren"
        return ""

    def _svc(self):
        if self._service is not None:
            return self._service
        try:
            from google.oauth2 import service_account
            from googleapiclient.discovery import build
        except Exception as e:
            raise StorageError("Google-API-Pakete fehlen (google-api-python-client, google-auth)") from e
        scopes = ["https://www.googleapis.com/auth/drive"]
        try:
            if self._credentials_override:
                info = json.loads(self._credentials_override)
                creds = service_account.Credentials.from_service_account_info(info, scopes=scopes)
            elif self.credentials_file and os.path.isfile(self.credentials_file):
                creds = service_account.Credentials.from_service_account_file(self.credentials_file, scopes=scopes)
            else:
                raise StorageError(self.hint())
            self._service = build("drive", "v3", credentials=creds, cache_discovery=False)
            return self._service
        except StorageError:
            raise
        except Exception as e:
            raise StorageError(f"Google-Drive-Auth fehlgeschlagen: {e}") from e

    def _find_file_id(self, name):
        svc = self._svc()
        safe = name.replace("\\", "\\\\").replace("'", "\\'")
        query = f"name='{safe}' and '{self.folder_id}' in parents and trashed=false"
        try:
            res = svc.files().list(q=query, fields="files(id,name,modifiedTime)", pageSize=5).execute()
            files = res.get("files") or []
            return files[0]["id"] if files else None
        except Exception as e:
            raise StorageError(f"Google Drive Suche fehlgeschlagen: {e}") from e

    def get_file(self, name):
        if self.mode == "mounted":
            if not self.root:
                return None
            path = os.path.join(self.root, name)
            if not os.path.isfile(path):
                return None
            with open(path, "rb") as f:
                return f.read()
        if not self.configured():
            raise StorageError(self.hint())
        fid = self._find_file_id(name)
        if not fid:
            return None
        try:
            svc = self._svc()
            data = svc.files().get_media(fileId=fid).execute()
            if isinstance(data, str):
                data = data.encode("utf-8")
            return data
        except Exception as e:
            raise StorageError(f"Google Drive Download fehlgeschlagen: {e}") from e

    def put_file(self, name, data, message):
        if self.mode == "mounted":
            if not self.root:
                raise StorageError(self.hint())
            try:
                os.makedirs(self.root, exist_ok=True)
                _atomic_write_bytes(os.path.join(self.root, name), data)
                return None
            except Exception as e:
                raise StorageError(f"Google-Drive-Ordner nicht beschreibbar: {e}") from e
        if not self.configured():
            raise StorageError(self.hint())
        try:
            from googleapiclient.http import MediaInMemoryUpload
        except Exception as e:
            raise StorageError("Google-API-Pakete fehlen (google-api-python-client)") from e
        svc = self._svc()
        media = MediaInMemoryUpload(data, mimetype="application/json", resumable=False)
        fid = self._find_file_id(name)
        try:
            if fid:
                out = svc.files().update(fileId=fid, media_body=media, fields="id,modifiedTime").execute()
            else:
                out = svc.files().create(
                    body={"name": name, "parents": [self.folder_id]},
                    media_body=media,
                    fields="id,modifiedTime",
                ).execute()
            return out.get("id") if isinstance(out, dict) else None
        except Exception as e:
            raise StorageError(f"Google Drive Upload fehlgeschlagen: {e}") from e

    def test(self):
        if self.mode == "mounted":
            if not self.root:
                return False, self.hint() or "Google-Drive-Ordner fehlt"
            try:
                os.makedirs(self.root, exist_ok=True)
                probe = os.path.join(self.root, f".write-test-{os.getpid()}-{threading.get_ident()}")
                with open(probe, "wb") as f:
                    f.write(b"ok")
                os.remove(probe)
                return True, f"Google-Drive-Ordner beschreibbar: {self.root}"
            except Exception as e:
                return False, f"Google-Drive-Ordner nicht beschreibbar: {e}"
        if not self.configured():
            return False, self.hint() or "Google-Drive-API nicht konfiguriert"
        try:
            svc = self._svc()
            out = svc.files().get(fileId=self.folder_id, fields="id,name,mimeType").execute()
            return True, f"Google Drive verbunden: {out.get('name', self.folder_id)}"
        except Exception as e:
            return False, str(e)[:300]


class StorageManager:
    """Verwaltet lokalen State-Cache und optionalen Remote-Sync (GitHub/Drive)."""

    def __init__(self, base_dir=BASE_DIR, debounce=None):
        self.base_dir = base_dir
        self.config_path = (os.environ.get("RHCHARTING_STORAGE_CONFIG")
                            or os.path.join(base_dir, ".rhcharting", "storage.json"))
        self.debounce = float(debounce if debounce is not None
                              else os.environ.get("RHCHARTING_SYNC_DEBOUNCE")
                              or os.environ.get("LUMEN_SYNC_DEBOUNCE", "4"))
        self._lock = threading.RLock()
        self._run_lock = threading.Lock()
        self._timer = None
        self._pending = set()
        self._pending_key = None
        self.config = None
        self.local_dir = ""
        self.backend = None
        self.status = {"enabled": True, "state": "idle", "lastSync": None, "commit": None,
                       "message": "bereit"}
        self.reload(initial=True)

    def _load_raw(self):
        raw = _read_config_file(self.config_path)
        return normalize_config(raw, self.base_dir)

    def _build_backend(self, cfg, token_override=None, credentials_override=None):
        if cfg["backend"] == "github":
            return GitHubBackend(self, cfg, token_override=token_override)
        if cfg["backend"] == "gdrive":
            return GDriveBackend(self, cfg, credentials_override=credentials_override)
        return LocalBackend(self)

    def reload(self, initial=False):
        with self._lock:
            cfg = self._load_raw()
            local_dir = _resolve(self.base_dir, cfg["localDir"], DEFAULT_LOCAL_DIR)
            old_key = self.backend.dest_key() if self.backend is not None else None
            self.config = cfg
            self.local_dir = local_dir
            backend = self._build_backend(cfg)
            new_key = backend.dest_key()
            if old_key is not None and new_key != old_key:
                self._pending.clear()
                if self._timer is not None:
                    self._timer.cancel()
                    self._timer = None
            self.backend = backend
            self._pending_key = new_key
            try:
                os.makedirs(self.local_dir, exist_ok=True)
            except Exception:
                pass
            self.status.update({
                "enabled": True,
                "backend": cfg["backend"],
                "backendLabel": backend.label(),
                "localDir": self.local_dir,
                "configPath": self.config_path,
                "autoSync": bool(cfg["autoSync"]),
            })
            if not backend.is_remote:
                self.status.update({"state": "ok", "message": "Lokaler Speicher"})
            elif not backend.configured():
                self.status.update({"state": "error", "message": backend.hint() or "Backend nicht konfiguriert"})
            elif not cfg["autoSync"]:
                self.status.update({"state": "paused", "message": "Auto-Sync aus – manuell synchronisieren"})
            else:
                self.status.update({"state": "idle", "message": "bereit"})
        return self.info()

    def local_path(self, name):
        return os.path.join(self.local_dir, name)

    def _legacy_paths(self, name):
        return [os.path.join(self.base_dir, "state", name)]

    def _read_local_json(self, path):
        try:
            with open(path, encoding="utf-8") as f:
                data = json.load(f)
            return data if isinstance(data, dict) else None
        except Exception:
            return None

    def read_json(self, name, fallback_legacy=True):
        with self._lock:
            path = self.local_path(name)
            data = self._read_local_json(path)
            if data is not None:
                return data
            backend = self.backend
        if backend is not None and backend.is_remote and backend.configured():
            try:
                raw = backend.get_file(name)
                if raw:
                    data = json.loads(raw.decode("utf-8"))
                    if isinstance(data, dict):
                        with self._lock:
                            try:
                                _atomic_write_bytes(self.local_path(name), raw)
                            except Exception:
                                pass
                        return data
            except Exception as e:
                with self._lock:
                    note = f"Lesen aus {backend.label()} fehlgeschlagen: {str(e)[:180]}"
                    if self.status.get("state") != "syncing":
                        self.status["lastReadError"] = note
        if fallback_legacy:
            for p in self._legacy_paths(name):
                data = self._read_local_json(p)
                if data is not None:
                    return data
        return None

    def write_json(self, name, obj):
        raw = (json.dumps(obj, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
        with self._lock:
            _atomic_write_bytes(self.local_path(name), raw)
            if not self.backend.is_remote:
                self.status.update({"state": "ok", "lastSync": now_iso(),
                                     "message": "Lokal gespeichert", "commit": None})
                return
            self._pending.add(name)
            if not self.config["autoSync"]:
                self.status.update({"state": "paused",
                                    "message": f"{len(self._pending)} Datei(en) ausstehend (Auto-Sync aus)"})
                return
            self.status.update({"state": "pending",
                                "message": f"Änderung {name} – Sync in {self.debounce:g}s"})
            if self._timer is not None:
                self._timer.cancel()
            self._timer = threading.Timer(self.debounce, self.sync_now)
            self._timer.daemon = True
            self._timer.start()

    def list_local_names(self):
        names = []
        with self._lock:
            if os.path.isdir(self.local_dir):
                for f in sorted(os.listdir(self.local_dir)):
                    if f.endswith(".json"):
                        names.append(f)
        legacy = os.path.join(self.base_dir, "state")
        if os.path.isdir(legacy):
            for f in sorted(os.listdir(legacy)):
                if f.endswith(".json"):
                    names.append(f)
        return sorted(set(names))

    def read_local_direct(self, name):
        """Nur lokaler Cache/Legacy (schnell, ohne Remote-Request)."""
        with self._lock:
            path = self.local_path(name)
            if os.path.isfile(path):
                return path
        for p in self._legacy_paths(name):
            if os.path.isfile(p):
                return p
        return None

    def schedule(self, name):
        with self._lock:
            if not self.backend.is_remote:
                self.status.update({"state": "ok", "lastSync": now_iso(), "message": "Lokal gespeichert"})
                return
            self._pending.add(name)
            if not self.config["autoSync"]:
                self.status.update({"state": "paused",
                                    "message": f"{len(self._pending)} Datei(en) ausstehend"})
                return
            self.status.update({"state": "pending", "message": f"Sync in {self.debounce:g}s"})
            if self._timer is not None:
                self._timer.cancel()
            self._timer = threading.Timer(self.debounce, self.sync_now)
            self._timer.daemon = True
            self._timer.start()

    def sync_now(self, *_args):
        with self._run_lock:
            with self._lock:
                backend = self.backend
                names = sorted(self._pending)
            if not backend.is_remote:
                with self._lock:
                    self.status.update({"state": "ok", "lastSync": now_iso(),
                                        "message": "Lokaler Speicher – kein Upload nötig"})
                return self.info()
            if not names:
                with self._lock:
                    if self.status.get("state") in ("pending", "syncing"):
                        self.status.update({"state": "ok", "message": "Keine ausstehenden Änderungen"})
                return self.info()
            with self._lock:
                self.status.update({"state": "syncing",
                                    "message": f"Synchronisiere {len(names)} Datei(en) mit {backend.label()} …"})
            ok_count, errors, last_commit = 0, [], None
            stamp = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
            for name in names:
                try:
                    with self._lock:
                        path = self.local_path(name)
                    with open(path, "rb") as f:
                        data = f.read()
                    base = name[:-5] if name.endswith(".json") else name
                    msg = f"chore(state): chart workspace {stamp} [{base}]"
                    res = backend.put_file(name, data, msg)
                    if res:
                        last_commit = res
                    with self._lock:
                        try:
                            with open(self.local_path(name), "rb") as f:
                                current = f.read()
                        except Exception:
                            current = b""
                        if current == data:
                            self._pending.discard(name)
                    ok_count += 1
                except Exception as e:
                    errors.append(f"{name}: {e}")
            with self._lock:
                if errors:
                    self.status.update({
                        "state": "error",
                        "message": ("; ".join(errors))[:300],
                        "pending": len(self._pending),
                    })
                else:
                    self.status.update({
                        "state": "ok",
                        "lastSync": now_iso(),
                        "commit": last_commit,
                        "message": f"{ok_count} Datei(en) -> {backend.label()}",
                        "pending": 0,
                        "lastReadError": None,
                    })
            return self.info()

    def info(self):
        with self._lock:
            backend = self.backend
            cfg = self.config
            st = dict(self.status)
            st.update({
                "enabled": True,
                "backend": cfg["backend"],
                "backendLabel": backend.label() if backend else BACKEND_LABELS.get(cfg["backend"], cfg["backend"]),
                "backendConfigured": bool(backend and backend.configured()),
                "localDir": self.local_dir,
                "configPath": self.config_path,
                "autoSync": bool(cfg["autoSync"]),
                "pending": len(self._pending),
                "debounceSec": self.debounce,
            })
            return st

    def public_config(self):
        with self._lock:
            cfg = _deep_copy(self.config)
            cfg["github"]["tokenConfigured"] = bool(resolve_token(self.base_dir, self.config))
            cred = cfg["gdrive"].get("credentialsFile") or ""
            cfg["gdrive"]["credentialsConfigured"] = bool(
                cred and os.path.isfile(_resolve(self.base_dir, cred))
            )
            return cfg

    def save_config(self, raw):
        if not isinstance(raw, dict):
            raise ValueError("expected configuration object")
        old = self.public_config()
        raw = _deep_copy(raw)
        raw.pop("dataSyncEnabled", None)
        gh = raw.get("github") if isinstance(raw.get("github"), dict) else {}
        token = str(gh.pop("token", "") or "").strip()
        if token:
            token_path = os.path.join(self.base_dir, ".rhcharting", "github_token")
            _atomic_write_bytes(token_path, (token + "\n").encode("utf-8"), mode=0o600)
            gh["tokenFile"] = ".rhcharting/github_token"
        elif not gh.get("tokenFile") and old["github"].get("tokenFile"):
            gh["tokenFile"] = old["github"]["tokenFile"]
        raw["github"] = gh
        gd = raw.get("gdrive") if isinstance(raw.get("gdrive"), dict) else {}
        creds_json = str(gd.pop("credentialsJson", "") or "").strip()
        if creds_json:
            try:
                json.loads(creds_json)
            except Exception as e:
                raise ValueError(f"Service-Account-JSON ungültig: {e}")
            cred_path = os.path.join(self.base_dir, ".rhcharting", "gdrive_service_account.json")
            _atomic_write_bytes(cred_path, creds_json.encode("utf-8"), mode=0o600)
            gd["credentialsFile"] = ".rhcharting/gdrive_service_account.json"
        elif not gd.get("credentialsFile") and old["gdrive"].get("credentialsFile"):
            gd["credentialsFile"] = old["gdrive"]["credentialsFile"]
        raw["gdrive"] = gd
        normalized = normalize_config(raw, self.base_dir)
        # Env-Overrides dürfen gespeicherte Werte nicht verändern; gespeichert wird die UI-Konfiguration.
        _atomic_write_bytes(self.config_path,
                            (json.dumps(normalized, ensure_ascii=False, indent=2) + "\n").encode("utf-8"),
                            mode=0o600)
        info = self.reload()
        return info

    def test_config(self, raw=None):
        if raw is None:
            with self._lock:
                backend = self.backend
            ok, msg = backend.test()
            return {"ok": ok, "message": msg}
        raw = raw if isinstance(raw, dict) else {}
        cfg = normalize_config(raw, self.base_dir)
        token_override = ""
        gh = raw.get("github") if isinstance(raw.get("github"), dict) else {}
        if gh.get("token"):
            token_override = str(gh.get("token")).strip()
        creds_override = ""
        gd = raw.get("gdrive") if isinstance(raw.get("gdrive"), dict) else {}
        if gd.get("credentialsJson"):
            creds_override = str(gd.get("credentialsJson"))
        backend = self._build_backend(cfg, token_override=token_override or None,
                                      credentials_override=creds_override or None)
        ok, msg = backend.test()
        return {"ok": ok, "message": msg}

    def data_sync_enabled(self):
        with self._lock:
            return bool(self.config.get("dataSync", {}).get("enabled"))
