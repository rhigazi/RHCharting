"""Tests für KI-Konfiguration (A20) und Langlauf-Abbruch (A17-Nachtrag)."""

from __future__ import annotations

import functools
import http.server
import json
import pathlib
import socketserver
import stat
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request

import pytest

ROOT = pathlib.Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import agent_bridge  # noqa: E402
import agent_chat  # noqa: E402
import agent_config  # noqa: E402
import serve  # noqa: E402

TOKEN = "ki-config-test-token"


def wait_job(service, job_id, timeout=4.0):
    events, after = [], 0
    deadline = time.time() + timeout
    while time.time() < deadline:
        new, done = service.wait_events(job_id, after=after, timeout=0.5)
        if new is None:
            break
        events.extend(new)
        after += len(new)
        if done:
            return events
    raise AssertionError(f"Job {job_id} nicht abgeschlossen: {events}")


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


@pytest.fixture(autouse=True)
def _env(monkeypatch):
    monkeypatch.setenv("RH_AGENT_TOKEN", TOKEN)
    monkeypatch.delenv("RH_AGENT_READONLY", raising=False)
    # Healthchecks schnell und deterministisch halten
    monkeypatch.setattr(agent_config, "_node_version_ok", lambda minimum=(22, 13): (True, "22.23.5"))
    monkeypatch.setattr(agent_config, "_acpx_module_available", lambda base_dir=".": True)
    monkeypatch.setattr(agent_config.shutil, "which", lambda cmd: "/usr/bin/" + str(cmd))


def test_config_validation_masking_and_restrictive_storage(tmp_path):
    # Pfad innerhalb eines echten Repos wird abgelehnt
    repo = tmp_path / "repo"
    repo.mkdir()
    (repo / ".git").mkdir()
    with pytest.raises(agent_config.ConfigError) as exc:
        agent_config.config_path(repo, repo / "config.json")
    assert exc.value.code == "CONFIG_PATH_IN_REPO"

    cfg = agent_config.merge_config(agent_config.default_config(), {
        "adapter": "opencode",
        "provider": "rh-local",
        "timeoutSeconds": 1800,
        "local": {
            "baseUrl": "http://127.0.0.1:11434/v1",
            "model": "llama3",
            "apiKey": "sk-SUPERSECRET-1234",
        },
    }, str(tmp_path))
    assert cfg["model"] == "rh-local/llama3"
    store = agent_config.ConfigStore(tmp_path, tmp_path / "conf" / "chat_config.json")
    store.save(cfg)
    assert stat.S_IMODE(store.path.stat().st_mode) == 0o600
    assert stat.S_IMODE(store.path.parent.stat().st_mode) == 0o700
    loaded = store.load()
    assert loaded["local"]["apiKey"] == "sk-SUPERSECRET-1234"

    # Blank/fehlend behält den Key; clearApiKey löscht ihn
    kept = agent_config.merge_config(loaded, {"local": {"apiKey": ""}}, str(tmp_path))
    assert kept["local"]["apiKey"] == "sk-SUPERSECRET-1234"
    replaced = agent_config.merge_config(kept, {"local": {"apiKey": "sk-NEWKEY-9999"}}, str(tmp_path))
    assert replaced["local"]["apiKey"] == "sk-NEWKEY-9999"
    cleared = agent_config.merge_config(replaced, {"local": {"clearApiKey": True}}, str(tmp_path))
    assert cleared["local"]["apiKey"] == ""

    pub = agent_config.public_config(cfg)
    blob = json.dumps(pub)
    assert "SUPERSECRET" not in blob
    assert pub["local"]["hasApiKey"] is True
    assert pub["local"]["apiKeyMasked"] == "sk-…1234"

    for bad in (
        {"adapter": "unbekannt"},
        {"local": {"baseUrl": "ftp://example.com/v1"}},
        {"local": {"baseUrl": "http://user:pass@example.com/v1"}},
        {"model": "--auto"},
        {"model": "provider/model mit leerzeichen"},
        {"timeoutSeconds": 1},
    ):
        with pytest.raises(agent_config.ConfigError):
            agent_config.merge_config(agent_config.default_config(), bad, str(tmp_path))


def test_local_provider_connection_test_against_fake_openai_server(tmp_path):
    class Handler(http.server.BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_GET(self):
            if self.path != "/v1/models":
                self.send_response(404)
                self.end_headers()
                return
            if self.headers.get("Authorization") != "Bearer sk-GOOD-KEY":
                body = json.dumps({"error": "unauthorized"}).encode()
                self.send_response(401)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return
            body = json.dumps({"data": [{"id": "llama3"}, {"id": "qwen2"}]}).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

    server = socketserver.ThreadingTCPServer(("127.0.0.1", 0), Handler)
    server.daemon_threads = True
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        base = f"http://127.0.0.1:{port}/v1"
        service = agent_chat.ChatService(tmp_path / "chat", config_path=tmp_path / "chat_config.json")
        ok = service.test_config({
            "adapter": "opencode", "provider": "rh-local",
            "local": {"baseUrl": base, "model": "llama3", "apiKey": "sk-GOOD-KEY"},
        })
        assert ok["ok"] is True and "llama3" in ok["message"]
        missing_model = service.test_config({
            "adapter": "opencode", "provider": "rh-local",
            "local": {"baseUrl": base, "model": "nope", "apiKey": "sk-GOOD-KEY"},
        })
        assert missing_model["ok"] is False and "nicht gefunden" in missing_model["message"]
        bad_key = service.test_config({
            "adapter": "opencode", "provider": "rh-local",
            "local": {"baseUrl": base, "model": "llama3", "apiKey": "sk-WRONG"},
        })
        assert bad_key["ok"] is False
        assert "API-Key" in bad_key["message"]
        assert "sk-WRONG" not in json.dumps(bad_key)
        # Verbindungstest ändert nichts an der Konfigurationsdatei
        assert not (tmp_path / "chat_config.json").exists()
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=2)


def test_chat_http_config_providers_auth_audit_and_runtime_switch(tmp_path, monkeypatch):
    fake_opencode = tmp_path / "fake_opencode_models.py"
    fake_opencode.write_text(
        "#!/usr/bin/env python3\n"
        "import sys\n"
        "if sys.argv[1:] == ['models']:\n"
        "    print('opencode-go/model-a\\nopenai/gpt-x')\n",
        encoding="utf-8",
    )
    fake_opencode.chmod(fake_opencode.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
    monkeypatch.setenv("RH_CHAT_OPENCODE_BIN", str(fake_opencode))

    class FakeAdapter:
        def __init__(self, cfg):
            self.cfg = cfg
            self.name = cfg.get("adapter", "opencode")
            self.timeout = float(cfg.get("timeoutSeconds") or 1800)
            self.requests = []

        def stream(self, request):
            self.requests.append(request)
            yield {"type": "session", "sessionId": request.get("sessionId") or "ses_switch00001"}
            yield {"type": "text", "text": "Antwort von " + self.name}

    adapters = []

    def factory(cfg):
        adapter = FakeAdapter(cfg)
        adapters.append(adapter)
        return adapter

    service = agent_chat.ChatService(
        tmp_path, adapter_factory=factory,
        context_provider=lambda ds: {"datasetId": ds or "ds", "markdown": "# Kontext", "notes": []},
        config_path=tmp_path / "chat_config.json",
    )
    monkeypatch.setattr(serve, "CHAT", service)
    bridge = agent_bridge.AgentBridge(ROOT, screenshot_dir=str(tmp_path), log_path=str(tmp_path / "log.jsonl"))
    headers = {"X-Agent-Token": TOKEN}
    with RunningServer(bridge) as srv:
        status, body = http_json(srv.port, "GET", "/api/chat/providers")
        assert status == 401 and body["error"]["code"] == "UNAUTHORIZED"
        status, body = http_json(srv.port, "POST", "/api/chat/config", {"adapter": "acpx"}, headers=None)
        assert status == 401

        status, body = http_json(srv.port, "GET", "/api/chat/providers", headers=headers)
        assert status == 200 and body["ok"] is True
        assert "opencode-go" in body["providers"] and "openai" in body["providers"]
        assert body["active"]["adapter"] == "opencode"
        assert any(a["id"] == "acpx" and a.get("agents") for a in body["adapters"])

        # Ungültige Konfiguration -> 400, keine Datei mit Secret
        status, body = http_json(srv.port, "POST", "/api/chat/config", {
            "adapter": "opencode", "local": {"baseUrl": "ftp://bad", "model": "x"},
        }, headers=headers)
        assert status == 400 and body["error"]["code"] == "VALIDATION"

        status, body = http_json(srv.port, "POST", "/api/chat/config", {
            "adapter": "opencode", "provider": "rh-local",
            "local": {"baseUrl": "http://127.0.0.1:11434/v1", "model": "llama3",
                      "apiKey": "sk-SECRET-ABCD"},
            "timeoutSeconds": 900,
        }, headers=headers)
        assert status == 200 and body["ok"] is True
        assert body["model"] == "rh-local/llama3"
        assert body["timeoutSeconds"] == 900
        assert "sk-SECRET-ABCD" not in json.dumps(body)
        assert body["config"]["local"]["apiKeyMasked"] == "sk-…ABCD"
        # Adapter wurde zur Laufzeit neu erstellt, Datei restriktiv und außerhalb base_dir
        assert len(adapters) == 2 and adapters[-1].cfg["adapter"] == "opencode"
        cfg_path = tmp_path / "chat_config.json"
        assert stat.S_IMODE(cfg_path.stat().st_mode) == 0o600
        assert "sk-SECRET-ABCD" in cfg_path.read_text(encoding="utf-8")

        # GET liefert nie Secrets; Audit ohne Secret
        status, body = http_json(srv.port, "GET", "/api/chat/config", headers=headers)
        assert status == 200 and "sk-SECRET-ABCD" not in json.dumps(body)
        audit_file = tmp_path / ".rhcharting" / "agent_log.jsonl"
        audit_text = audit_file.read_text(encoding="utf-8")
        assert "chat.config" in audit_text
        assert "sk-SECRET-ABCD" not in audit_text

        # Adapterwechsel für neue Jobs; laufende Jobs bleiben auf ihrem Adapter
        status, body = http_json(srv.port, "POST", "/api/chat/config", {
            "adapter": "acpx", "acpx": {"agent": "claude", "cliPath": "/usr/bin/claude"},
        }, headers=headers)
        assert status == 200 and body["adapter"] == "acpx"
        assert len(adapters) == 3
        started = service.start_message("Hallo", dataset="ds")
        events = wait_job(service, started["jobId"])
        assert any(e.get("text") == "Antwort von acpx" for e in events)
        assert adapters[-1].requests

        # Leerer Key behält den gespeicherten Key, clearApiKey löscht ihn
        status, body = http_json(srv.port, "POST", "/api/chat/config", {
            "adapter": "opencode", "provider": "rh-local",
            "local": {"baseUrl": "http://127.0.0.1:11434/v1", "model": "llama3", "apiKey": ""},
        }, headers=headers)
        assert status == 200 and body["config"]["local"]["hasApiKey"] is True
        assert "sk-SECRET-ABCD" in (tmp_path / "chat_config.json").read_text(encoding="utf-8")
        status, body = http_json(srv.port, "POST", "/api/chat/config", {
            "local": {"clearApiKey": True},
        }, headers=headers)
        assert status == 200 and body["config"]["local"]["hasApiKey"] is False


def test_build_adapter_from_local_config_writes_external_provider_file(tmp_path):
    cfg_dir = tmp_path / "external_cfg"
    service = agent_chat.ChatService(tmp_path / "repo", config_path=cfg_dir / "chat_config.json")
    info = service.save_config({
        "adapter": "opencode", "provider": "rh-local",
        "local": {"baseUrl": "http://127.0.0.1:11434/v1", "model": "llama3",
                  "apiKey": "sk-LOCAL-SECRET-7777"},
        "timeoutSeconds": 1800,
    })
    assert info["ok"] is True and "sk-LOCAL-SECRET-7777" not in json.dumps(info)
    adapter = service.adapter
    assert isinstance(adapter, agent_chat.OpenCodeCliAdapter)
    assert adapter.model == "rh-local/llama3"
    assert adapter.standalone is True
    assert adapter.timeout == 1800.0
    provider_file = pathlib.Path(adapter.extra_env["OPENCODE_CONFIG"])
    assert cfg_dir in provider_file.parents
    assert stat.S_IMODE(provider_file.stat().st_mode) == 0o600
    provider = json.loads(provider_file.read_text(encoding="utf-8"))
    assert provider["providers"]["rh-local"]["settings"]["baseURL"] == "http://127.0.0.1:11434/v1"
    assert "llama3" in provider["providers"]["rh-local"]["models"]
    audit_text = (tmp_path / "repo" / ".rhcharting" / "agent_log.jsonl").read_text(encoding="utf-8")
    assert "sk-LOCAL-SECRET-7777" not in audit_text


def test_opencode_adapter_passes_model_standalone_and_config_env(tmp_path):
    script = tmp_path / "fake_opencode_env.py"
    script.write_text(
        "#!/usr/bin/env python3\n"
        "import json, os, sys\n"
        "open(sys.argv[0] + '.args.json', 'w').write(json.dumps(sys.argv[1:]))\n"
        "open(sys.argv[0] + '.env.json', 'w').write(json.dumps({'OPENCODE_CONFIG': os.environ.get('OPENCODE_CONFIG')}))\n"
        "print(json.dumps({'type':'text','sessionID':'ses_env0000001','part':{'type':'text','text':'ok'}}))\n",
        encoding="utf-8",
    )
    script.chmod(script.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
    adapter = agent_chat.OpenCodeCliAdapter(
        str(tmp_path), executable=str(script), timeout=10, model="rh-local/llama3",
        extra_env={"OPENCODE_CONFIG": "/tmp/fake-opencode.json"}, standalone=True,
    )
    list(adapter.stream({"prompt": "Hallo", "permissions": {}}))
    args = json.loads((tmp_path / "fake_opencode_env.py.args.json").read_text())
    assert "--model" in args and args[args.index("--model") + 1] == "rh-local/llama3"
    assert "--standalone" in args
    env = json.loads((tmp_path / "fake_opencode_env.py.env.json").read_text())
    assert env["OPENCODE_CONFIG"] == "/tmp/fake-opencode.json"


def test_ki_dialog_dom_harness_masks_secrets_and_saves(tmp_path):
    index_html = (ROOT / "site" / "index.html").read_text(encoding="utf-8")
    chat_html = (ROOT / "site" / "chat.html").read_text(encoding="utf-8")
    for html in (index_html, chat_html):
        assert 'id="chat-ki"' in html and 'id="ki-dialog"' in html
        assert 'id="ki-local-key"' in html and 'type="password"' in html
        assert 'id="ki-test"' in html and 'id="ki-save"' in html and 'id="ki-cancel"' in html
        assert 'id="chat-cancel"' in html
    code = r"""
import { createKiConfigDialog } from './site/agent-chat.mjs';
const mk = (v = '') => ({ value: v, placeholder: '', checked: false, textContent: '', innerHTML: '',
  classList: { add(){}, remove(){} }, setAttribute(){}, removeAttribute(){} });
const els = {
  dialog: mk(), summary: mk(), status: mk(),
  adapter: mk('opencode'), providerMode: mk(''), modelSelect: mk(), modelInput: mk(),
  timeout: mk(), images: mk(''),
  localBaseUrl: mk(), localModel: mk(), localApiKey: mk(), localClearKey: mk(), localKeyNote: mk(),
  acpxAgent: mk('pi'), acpxCliPath: mk(), acpxModel: mk(), acpxBaseUrl: mk(), acpxApiKey: mk(),
  acpxClearKey: mk(), acpxKeyNote: mk(), acpxImages: mk(''), health: mk(),
};
const providerBody = {
  ok: true,
  active: {
    adapter: 'opencode', adapterLabel: 'OpenCode CLI', agent: 'chart-analyst',
    provider: 'rh-local', model: 'rh-local/llama3', timeoutSeconds: 1800,
    supportsImages: true, supportsImagesReason: null,
  },
  config: {
    adapter: 'opencode', provider: 'rh-local', model: 'rh-local/llama3', timeoutSeconds: 1800,
    supportsImages: null,
    local: { baseUrl: 'http://127.0.0.1:11434/v1', model: 'llama3', hasApiKey: true, apiKeyMasked: 'sk-…ABCD' },
    acpx: { agent: 'claude', cliPath: '', model: '', baseUrl: '', supportsImages: null, hasApiKey: false, apiKeyMasked: null },
  },
  providers: { 'opencode-go': ['opencode-go/model-a'], 'openai': ['openai/gpt-x'] },
  adapters: [{ id: 'acpx', label: 'ACP (acpx)', available: true, message: 'acpx bereit', agents: [] }],
  health: { acpx: { ok: true, message: 'acpx bereit, Claude Code gefunden' } },
};
let savedConfig = providerBody;
const calls = [];
const fetchImpl = async (url, opts = {}) => {
  calls.push({ url, body: opts.body ? JSON.parse(opts.body) : null });
  if (url === '/api/chat/providers') {
    return { ok: true, status: 200, json: async () => savedConfig };
  }
  if (url === '/api/chat/config/test') {
    const b = opts.body ? JSON.parse(opts.body) : {};
    const good = (b.local && b.local.apiKey) === 'sk-NEW-SECRET-9999';
    return { ok: true, status: 200, json: async () => ({
      ok: good, message: good ? 'Lokale KI erreichbar, Modell llama3 verfügbar' : 'API-Key ungültig oder fehlt',
    }) };
  }
  if (url === '/api/chat/config') {
    const b = opts.body ? JSON.parse(opts.body) : {};
    savedConfig = {
      ...providerBody,
      config: {
        ...providerBody.config,
        adapter: b.adapter || 'opencode',
        local: { ...providerBody.config.local, hasApiKey: !!(b.local && b.local.apiKey), apiKeyMasked: 'sk-…9999' },
        acpx: { ...providerBody.config.acpx, agent: (b.acpx && b.acpx.agent) || 'pi' },
      },
      active: { ...providerBody.active, adapter: b.adapter || 'opencode' },
    };
    return { ok: true, status: 200, json: async () => ({
      ok: true, adapter: savedConfig.config.adapter,
      config: savedConfig.config, timeoutSeconds: 900,
    }) };
  }
  return { ok: false, status: 404, json: async () => ({}) };
};
const dialog = createKiConfigDialog({ fetchImpl, elements: els, onSaved: (info) => { savedInfo = info; } });
let savedInfo = null;
await dialog.open();
const before = {
  summary: els.summary.innerHTML,
  localKeyValue: els.localApiKey.value,
  localKeyPlaceholder: els.localApiKey.placeholder,
  modelOptions: els.modelSelect.innerHTML,
  timeout: els.timeout.value,
};
els.modelInput.value = 'rh-local/llama3';
els.localBaseUrl.value = 'http://127.0.0.1:11434/v1';
els.localModel.value = 'llama3';
els.localApiKey.value = 'sk-WRONG-SECRET-0000';
els.timeout.value = '900';
els.providerMode.value = 'rh-local';
els.adapter.value = 'acpx';
els.acpxAgent.value = 'claude';
const badTest = await dialog.test();
els.localApiKey.value = 'sk-NEW-SECRET-9999';
const payload = dialog.collectPayload();
const goodTest = await dialog.test();
const saved = await dialog.save();
const afterSave = {
  keyValue: els.localApiKey.value,
  placeholder: els.localApiKey.placeholder,
  status: els.status.textContent,
  savedInfo,
};
const callsBlob = JSON.stringify(calls);
console.log(JSON.stringify({ before, payload, badTest, goodTest, saved, afterSave, callsBlob }));
"""
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", code],
        cwd=ROOT, capture_output=True, text=True, timeout=20,
    )
    assert proc.returncode == 0, proc.stderr + proc.stdout
    out = json.loads(proc.stdout.strip().splitlines()[-1])
    assert "OpenCode CLI" in out["before"]["summary"]
    assert "rh-local/llama3" in out["before"]["summary"]
    assert "1800" in out["before"]["summary"] and "Bild: ja" in out["before"]["summary"]
    assert out["before"]["localKeyValue"] == ""
    assert "sk-…ABCD" in out["before"]["localKeyPlaceholder"]
    assert "opencode-go/model-a" in out["before"]["modelOptions"]
    assert "openai/gpt-x" in out["before"]["modelOptions"]
    assert "SUPERSECRET" not in json.dumps(out)
    assert out["payload"]["local"]["apiKey"] == "sk-NEW-SECRET-9999"
    assert out["payload"]["adapter"] == "acpx" and out["payload"]["acpx"]["agent"] == "claude"
    assert out["badTest"]["ok"] is False
    assert "Lokale KI erreichbar" in out["goodTest"]["message"]
    assert out["saved"]["ok"] is True and out["saved"]["adapter"] == "acpx"
    assert out["afterSave"]["keyValue"] == ""
    assert "sk-…9999" in out["afterSave"]["placeholder"]
    assert out["afterSave"]["status"] == "KI-Konfiguration gespeichert."
    assert out["afterSave"]["savedInfo"]["ok"] is True
    assert "sk-NEW-SECRET-9999" in out["callsBlob"]  # nur der Nutzer-Input im Request, nicht in Antwort/DOM


def test_a17_default_timeout_cancel_button_progress_hint_and_sweep_prompt(tmp_path):
    assert agent_chat.DEFAULT_CHAT_TIMEOUT >= 1800.0
    prompt = agent_chat.build_prompt("Baue eine Strategie", {"datasetId": "ds"})
    assert "Parameter-Grids bündeln" in prompt and "identische Läufe" in prompt
    profile = (ROOT / ".opencode" / "agents" / "chart-analyst.md").read_text(encoding="utf-8")
    assert "Parameter-Suchen effizient" in profile and "Einzel-Sweeps" in profile

    # Manuell abbrechen beendet die Prozessgruppe und bewahrt die Teilantwort
    pid_file = tmp_path / "child.pid"
    late_file = tmp_path / "late_cancel.txt"
    child = tmp_path / "child_cancel.py"
    child.write_text(
        "import pathlib, time\n"
        "time.sleep(1.5)\n"
        f"pathlib.Path({str(late_file)!r}).write_text('late')\n",
        encoding="utf-8",
    )
    script = tmp_path / "fake_opencode_cancel.py"
    script.write_text(
        "#!/usr/bin/env python3\n"
        "import json, subprocess, sys, time\n"
        f"child = subprocess.Popen([sys.executable, {str(child)!r}])\n"
        f"open({str(pid_file)!r}, 'w').write(str(child.pid))\n"
        "print(json.dumps({'type':'session','sessionID':'ses_cancel00001'}), flush=True)\n"
        "print(json.dumps({'type':'text','sessionID':'ses_cancel00001',"
        "'part':{'type':'text','text':'Teilantwort'}}), flush=True)\n"
        "time.sleep(60)\n",
        encoding="utf-8",
    )
    script.chmod(script.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
    adapter = agent_chat.OpenCodeCliAdapter(str(tmp_path), executable=str(script), timeout=30)
    service = agent_chat.ChatService(
        tmp_path / "chat_cancel", adapter=adapter,
        context_provider=lambda ds: {"datasetId": "ds", "markdown": "# Kontext", "notes": []},
    )
    started = service.start_message("Langlauf", dataset="ds")
    deadline = time.time() + 3
    while time.time() < deadline:
        job = service.get_job(started["jobId"])
        if job and any(e.get("type") == "text" and e.get("text") == "Teilantwort"
                       for e in job.get("events", [])):
            break
        time.sleep(0.05)
    assert pid_file.exists()
    child_pid = int(pid_file.read_text().strip())
    cancelled = service.cancel_job(started["jobId"])
    assert cancelled["cancelled"] is True
    events = wait_job(service, started["jobId"])
    assert events[-1]["type"] == "done" and events[-1]["status"] == "cancelled"
    assert any(e.get("type") == "error" and e.get("code") == "CANCELLED" for e in events)
    assert any(e.get("type") == "text" and e.get("text") == "Teilantwort" for e in events)
    history = service.history(20)
    assistant = [h for h in history if h["role"] == "assistant"][-1]
    assert assistant["text"] == "Teilantwort" and assistant["status"] == "cancelled"
    # Kindprozess wirklich beendet (Linux /proc)
    def alive(pid):
        try:
            text = pathlib.Path(f"/proc/{pid}/stat").read_text(encoding="utf-8")
            return text.rsplit(")", 1)[1].split()[0] != "Z"
        except OSError:
            return False
    end = time.time() + 2
    while time.time() < end and alive(child_pid):
        time.sleep(0.05)
    assert not alive(child_pid)
    time.sleep(1.2)
    assert not late_file.exists()

    # UI: Timeout-Hinweis, letzter Tool-Schritt, Abbrechen-Button
    html = (ROOT / "site" / "index.html").read_text(encoding="utf-8")
    assert 'id="chat-cancel"' in html and 'id="chat-ki"' in html
    code = r"""
import { renderProgressHtml, createChatPanel } from './site/agent-chat.mjs';
const now = Date.now();
const progressHtml = renderProgressHtml({
  startedAt: now - 85000, timeoutSeconds: 100, label: 'Agent arbeitet …',
  lastTool: { name: 'getState', status: 'done' },
});
const elements = {
  log: { innerHTML: '', scrollTop: 0, scrollHeight: 100 },
  status: { textContent: '', classList: { add(){}, remove(){} } },
  session: { textContent: '' },
  input: { value: 'Lange Aufgabe' }, send: { disabled: false }, cancel: { disabled: true },
  permRead: { checked: true }, permWrite: { checked: false }, permExecute: { checked: false },
};
const fetches = [];
const fetchImpl = async (url, opts = {}) => {
  fetches.push({ url, body: opts.body ? JSON.parse(opts.body) : null });
  if (url.endsWith('/config')) return { ok: true, status: 200, json: async () => ({
    ok: true, sessionId: null, permissions: {}, timeoutSeconds: 100 }) };
  if (url.endsWith('/message')) return { ok: true, status: 200, json: async () => ({
    ok: true, jobId: 'chat-cancel1', sessionId: 'ses_ui00000001' }) };
  if (url.endsWith('/cancel')) return { ok: true, status: 200, json: async () => ({
    ok: true, cancelled: true }) };
  return { ok: false, status: 404, json: async () => ({}) };
};
let source = null;
class FakeEventSource {
  constructor(url) { this.url = url; this.listeners = {}; source = this; }
  addEventListener(type, fn) { this.listeners[type] = fn; }
  close() { this.closed = true; }
  emit(obj) { this.listeners.chat({ data: JSON.stringify(obj) }); }
}
const panel = createChatPanel({ fetchImpl, EventSourceCtor: FakeEventSource, elements, datasetId: 'ds' });
await panel.loadConfig();
await panel.send();
const cancelEnabled = elements.cancel.disabled === false;
const cancelResult = await panel.cancel();
source.emit({ type: 'error', code: 'CANCELLED', message: 'Vom Nutzer abgebrochen' });
source.emit({ type: 'done', status: 'cancelled', sessionId: 'ses_ui00000001' });
console.log(JSON.stringify({ progressHtml, cancelEnabled, cancelResult,
  cancelCall: fetches.find(f => f.url.endsWith('/cancel')),
  finalStatus: elements.status.textContent, cancelDisabledAfter: elements.cancel.disabled }));
"""
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", code],
        cwd=ROOT, capture_output=True, text=True, timeout=20,
    )
    assert proc.returncode == 0, proc.stderr + proc.stdout
    out = json.loads(proc.stdout.strip().splitlines()[-1])
    assert "Abbrechen möglich" in out["progressHtml"]
    assert "letzter Schritt: getState" in out["progressHtml"]
    assert out["cancelEnabled"] is True and out["cancelResult"]["ok"] is True
    assert out["cancelCall"]["url"] == "/api/chat/cancel"
    assert out["cancelCall"]["body"]["jobId"] == "chat-cancel1"
    assert out["finalStatus"].startswith("Abgebrochen")
    assert out["cancelDisabledAfter"] is True
