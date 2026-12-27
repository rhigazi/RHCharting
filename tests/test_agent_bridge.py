"""Tests für die Agent-Bridge (A1): Validierung, Read-only, Queue, SSE/Handler, Screenshot."""

from __future__ import annotations

import base64
import functools
import http.client
import json
import os
import pathlib
import socketserver
import sys
import threading
import urllib.error
import urllib.request

import pytest

ROOT = pathlib.Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import agent_bridge  # noqa: E402
import serve  # noqa: E402

TOKEN = "test-agent-token"


class RunningServer:
    """Kleiner Test-HTTP-Server mit serve.Handler auf freiem Port."""

    def __init__(self, bridge, tmp_path):
        self.bridge = bridge
        self.tmp_path = tmp_path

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


def http_json(port, method, path, payload=None, headers=None, timeout=5.0):
    hdrs = dict(headers or {})
    data = None
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        hdrs["Content-Type"] = "application/json"
    req = urllib.request.Request(
        f"http://127.0.0.1:{port}{path}", data=data, headers=hdrs, method=method
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8")), dict(resp.headers)
    except urllib.error.HTTPError as exc:  # type: ignore[attr-defined]
        body = json.loads(exc.read().decode("utf-8"))
        return exc.code, body, dict(exc.headers)


def read_sse_event(stream):
    event = None
    data_lines = []
    while True:
        raw = stream.readline()
        if not raw:
            raise AssertionError("SSE-Stream unerwartet beendet")
        line = raw.decode("utf-8").rstrip("\r\n")
        if line == "":
            if event is not None or data_lines:
                return {"event": event, "data": "\n".join(data_lines)}
            continue
        if line.startswith(":"):
            continue
        if line.startswith("event:"):
            event = line.split(":", 1)[1].strip()
        elif line.startswith("data:"):
            data_lines.append(line.split(":", 1)[1].strip())


@pytest.fixture(autouse=True)
def _token_env(monkeypatch):
    monkeypatch.setenv("RH_AGENT_TOKEN", TOKEN)
    monkeypatch.delenv("RH_AGENT_READONLY", raising=False)


def test_validation_rejects_missing_or_bad_command():
    bridge = agent_bridge.AgentBridge(ROOT)
    assert bridge.submit_command(None)["error"]["code"] == "VALIDATION"
    assert bridge.submit_command({})["error"]["code"] == "VALIDATION"
    assert bridge.submit_command({"cmd": "bad cmd!"})["error"]["code"] == "VALIDATION"


def test_read_only_rejects_mutations_and_allows_reads():
    bridge = agent_bridge.AgentBridge(ROOT, read_only=True)
    assert bridge.is_read_only() is True
    blocked = bridge.submit_command({"cmd": "drawLine", "kind": "horizontal", "points": [[1, 2]]})
    assert blocked["ok"] is False
    assert blocked["error"]["code"] == "READ_ONLY"
    # Lesende Befehle werden nicht schon vom Gate abgelehnt (hier: kein Client verbunden).
    allowed = bridge.submit_command({"cmd": "getState"})
    assert allowed["error"]["code"] == "NO_CLIENT"
    rh_blocked = bridge.submit_command({"cmd": "rh.rsiLines.setLevels", "high": 70, "low": 30})
    assert rh_blocked["error"]["code"] == "READ_ONLY"
    rh_read = bridge.submit_command({"cmd": "rh.plugins.list"})
    assert rh_read["error"]["code"] == "NO_CLIENT"


def test_command_envelope_size_limit():
    bridge = agent_bridge.AgentBridge(ROOT)
    huge = {"cmd": "getState", "x": "a" * (agent_bridge.MAX_COMMAND_BYTES + 10)}
    assert bridge.submit_command(huge)["error"]["code"] == "VALIDATION"


def test_queue_roundtrip_delivers_result():
    bridge = agent_bridge.AgentBridge(ROOT)
    client = bridge.register_client(dataset="ds-1")
    result = {}

    def send():
        result["response"] = bridge.submit_command(
            {"cmd": "getState"}, timeout=2.0, dataset="ds-1"
        )

    thread = threading.Thread(target=send)
    thread.start()
    msg = client.queue.get(timeout=2.0)
    assert msg["type"] == "command"
    assert msg["command"] == {"cmd": "getState"}
    assert bridge.deliver_result(msg["id"], {"ok": True, "data": {"datasetId": "ds-1"}}) is True
    thread.join(timeout=3)
    response = result["response"]
    assert response["ok"] is True
    assert response["result"] == {"ok": True, "data": {"datasetId": "ds-1"}}


def test_destructive_requires_confirmation(tmp_path):
    log_path = tmp_path / "agent_log.jsonl"
    bridge = agent_bridge.AgentBridge(ROOT, screenshot_dir=str(tmp_path), log_path=str(log_path))
    client = bridge.register_client(dataset="ds-1")

    blocked = bridge.submit_command({"cmd": "removeDrawing", "index": 0})
    assert blocked["ok"] is False
    assert blocked["error"]["code"] == "CONFIRMATION_REQUIRED"

    result = {}

    def send():
        result["response"] = bridge.submit_command(
            {"cmd": "removeDrawing", "index": 0}, timeout=2.0, confirm=True
        )

    thread = threading.Thread(target=send)
    thread.start()
    msg = client.queue.get(timeout=2.0)
    bridge.deliver_result(msg["id"], {"ok": True, "data": {"removed": True}})
    thread.join(timeout=3)
    response = result["response"]
    assert response["ok"] is True
    assert response["result"]["ok"] is True

    # Log persistiert: Zeit, Befehl, Ergebnis, Dataset
    lines = log_path.read_text(encoding="utf-8").strip().splitlines()
    assert len(lines) == 1
    entry = json.loads(lines[0])
    assert entry["event"] == "command"
    assert entry["dataset"] == "ds-1"
    assert entry["command"]["cmd"] == "removeDrawing"
    assert entry["result"]["ok"] is True
    assert "at" in entry
    assert bridge.read_log(10)[0]["id"] == entry["id"]


def test_allow_destructive_env_bypasses_confirmation(monkeypatch):
    bridge = agent_bridge.AgentBridge(ROOT, allow_destructive=True)
    client = bridge.register_client()
    result = {}

    def send():
        result["response"] = bridge.submit_command(
            {"cmd": "rh.globalLines.clear"}, timeout=2.0
        )

    thread = threading.Thread(target=send)
    thread.start()
    msg = client.queue.get(timeout=2.0)
    bridge.deliver_result(msg["id"], {"ok": True, "data": {"lines": []}})
    thread.join(timeout=3)
    assert result["response"]["ok"] is True


def test_register_and_poll_transport_delivers_command(tmp_path):
    bridge = agent_bridge.AgentBridge(ROOT, screenshot_dir=str(tmp_path))
    with RunningServer(bridge, tmp_path) as srv:
        headers = {"X-Agent-Token": TOKEN}
        status, body, _ = http_json(srv.port, "POST", "/api/agent/register",
                                    {"dataset": "ds-poll", "label": "TEST"}, headers)
        assert status == 200 and body["ok"] is True and body["clientId"].startswith("c-")
        client_id = body["clientId"]
        holder = {}

        def send():
            holder["response"] = bridge.submit_command(
                {"cmd": "getState"}, timeout=2.0, dataset="ds-poll"
            )

        thread = threading.Thread(target=send)
        thread.start()
        status, body, _ = http_json(
            srv.port, "GET", f"/api/agent/poll?client={client_id}&timeout=2", headers=headers
        )
        assert status == 200 and body["ok"] is True
        assert len(body["events"]) == 1
        msg = body["events"][0]
        assert msg["type"] == "command" and msg["command"] == {"cmd": "getState"}
        assert bridge.deliver_result(msg["id"], {"ok": True, "data": {"pong": 1}}) is True
        thread.join(timeout=3)
        assert holder["response"]["ok"] is True
        assert holder["response"]["result"]["data"] == {"pong": 1}
        # Unbekannter Poll-Client -> 404
        status, body, _ = http_json(
            srv.port, "GET", "/api/agent/poll?client=missing&timeout=0.1", headers=headers
        )
        assert status == 404 and body["error"]["code"] == "NO_CLIENT"
        status, _, _ = http_json(srv.port, "POST", "/api/agent/register", {"dataset": "x"})
        assert status == 401


def test_broadcast_readonly_reaches_multiple_clients():
    bridge = agent_bridge.AgentBridge(ROOT)
    stale = bridge.register_client(dataset="ds-1")
    live = bridge.register_client(dataset="ds-1")
    holder = {}

    def send():
        holder["response"] = bridge.submit_command(
            {"cmd": "getState"}, timeout=2.0, dataset="ds-1", broadcast=True
        )

    thread = threading.Thread(target=send)
    thread.start()
    msg_stale = stale.queue.get(timeout=2.0)
    msg_live = live.queue.get(timeout=2.0)
    assert msg_stale["id"] == msg_live["id"]
    assert bridge.deliver_result(msg_live["id"], {"ok": True, "data": {"from": "live"}}) is True
    thread.join(timeout=3)
    response = holder["response"]
    assert response["ok"] is True
    assert response["result"]["data"] == {"from": "live"}


def test_timeout_returns_error_and_cleans_pending():
    bridge = agent_bridge.AgentBridge(ROOT)
    client = bridge.register_client()
    response = bridge.submit_command({"cmd": "getState"}, timeout=0.15)
    assert response["ok"] is False
    assert response["error"]["code"] == "TIMEOUT"
    msg = client.queue.get(timeout=1.0)
    assert bridge.deliver_result(msg["id"], {"ok": True, "data": 1}) is False


def test_screenshot_is_saved_as_file(tmp_path):
    bridge = agent_bridge.AgentBridge(ROOT, screenshot_dir=str(tmp_path))
    client = bridge.register_client()
    raw = b"\x89PNG\r\n\x1a\nfake-image-bytes"
    data_url = "data:image/png;base64," + base64.b64encode(raw).decode("ascii")
    result = {}

    def send():
        result["response"] = bridge.submit_command({"cmd": "screenshot"}, timeout=2.0)

    thread = threading.Thread(target=send)
    thread.start()
    msg = client.queue.get(timeout=2.0)
    bridge.deliver_result(msg["id"], {"ok": True, "data": data_url})
    thread.join(timeout=3)
    response = result["response"]
    assert response["ok"] is True
    payload = response["result"]["data"]
    path = pathlib.Path(payload["path"])
    assert path.parent == tmp_path
    assert path.read_bytes() == raw
    assert payload["bytes"] == len(raw)
    assert payload["mimeType"] == "image/png"


def test_handler_requires_token_and_sets_cookie(tmp_path):
    bridge = agent_bridge.AgentBridge(ROOT, screenshot_dir=str(tmp_path))
    with RunningServer(bridge, tmp_path) as srv:
        status, body, _ = http_json(srv.port, "GET", "/api/agent/config")
        assert status == 401
        assert body["error"]["code"] == "UNAUTHORIZED"

        status, body, _ = http_json(
            srv.port, "GET", "/api/agent/config", headers={"X-Agent-Token": TOKEN}
        )
        assert status == 200
        assert body["ok"] is True
        assert body["readOnly"] is False

        # GET / setzt das Token-Cookie für den Browser.
        with urllib.request.urlopen(f"http://127.0.0.1:{srv.port}/", timeout=5) as resp:
            assert resp.status == 200
            headers = dict(resp.headers)
            resp.read()
        cookie = headers.get("Set-Cookie", "")
        assert f"rh_agent_token={TOKEN}" in cookie
        status, body, _ = http_json(
            srv.port, "GET", "/api/agent/config", headers={"Cookie": cookie.split(";", 1)[0]}
        )
        assert status == 200 and body["ok"] is True


def test_handler_log_endpoint_and_confirm(tmp_path):
    log_path = tmp_path / "agent_log.jsonl"
    bridge = agent_bridge.AgentBridge(ROOT, screenshot_dir=str(tmp_path), log_path=str(log_path))
    with RunningServer(bridge, tmp_path) as srv:
        # destruktiver Befehl ohne confirm -> 409
        status, body, _ = http_json(
            srv.port, "POST", "/api/agent/command",
            {"command": {"cmd": "removeDrawing", "index": 0}},
            headers={"X-Agent-Token": TOKEN},
        )
        assert status == 409
        assert body["error"]["code"] == "CONFIRMATION_REQUIRED"

        # Log-Schreiben simulieren und über API lesen
        bridge.log_entry("command", command={"cmd": "getState"}, dataset="ds", result={"ok": True})
        status, body, _ = http_json(
            srv.port, "GET", "/api/agent/log?limit=5", headers={"X-Agent-Token": TOKEN}
        )
        assert status == 200
        assert body["ok"] is True
        assert body["entries"][0]["command"]["cmd"] == "getState"
        status, _, _ = http_json(srv.port, "GET", "/api/agent/log")
        assert status == 401


def test_handler_read_only_rejects_command(tmp_path, monkeypatch):
    monkeypatch.setenv("RH_AGENT_READONLY", "1")
    bridge = agent_bridge.AgentBridge(ROOT, screenshot_dir=str(tmp_path))
    with RunningServer(bridge, tmp_path) as srv:
        status, body, _ = http_json(
            srv.port, "POST", "/api/agent/command",
            {"command": {"cmd": "drawLine", "kind": "horizontal", "points": [[1, 2]]}},
            headers={"X-Agent-Token": TOKEN},
        )
        assert status == 403
        assert body["error"]["code"] == "READ_ONLY"


def test_handler_pine_endpoint_notifies_dataset(tmp_path, monkeypatch):
    bridge = agent_bridge.AgentBridge(ROOT, screenshot_dir=str(tmp_path))
    client = bridge.register_client(dataset="alpaca-stock_aapl_5m")

    def fake_run_pine(base, dataset, name, source):
        assert dataset == "alpaca-stock_aapl_5m"
        assert name == "demo"
        assert "plot" in source
        return {
            "ok": True, "name": "demo", "datasetId": dataset,
            "pinePath": "pine/demo.pine", "resultsDir": "results/demo/alpaca-stock_aapl_5m",
            "plots": ["P1"], "trades": 0, "bars": 10, "metrics": {},
        }

    monkeypatch.setattr(serve.pine_loop, "run_pine", fake_run_pine)
    with RunningServer(bridge, tmp_path) as srv:
        status, body, _ = http_json(
            srv.port, "POST", "/api/agent/pine",
            {"name": "demo", "source": "//@version=5\nplot(close)\n"},
            headers={"X-Agent-Token": TOKEN},
        )
        assert status == 200
        assert body["ok"] is True
        assert body["reloaded"] is True
        assert body["datasetId"] == "alpaca-stock_aapl_5m"
        event = client.queue.get(timeout=2.0)
        assert event["type"] == "reload"
        assert event["datasetId"] == "alpaca-stock_aapl_5m"


def test_sse_command_roundtrip(tmp_path):
    bridge = agent_bridge.AgentBridge(ROOT, screenshot_dir=str(tmp_path))
    with RunningServer(bridge, tmp_path) as srv:
        conn = http.client.HTTPConnection("127.0.0.1", srv.port, timeout=5)
        conn.request(
            "GET",
            "/api/agent/events?datasetId=alpaca-stock_aapl_5m&label=TEST",
            headers={"X-Agent-Token": TOKEN},
        )
        resp = conn.getresponse()
        assert resp.status == 200
        ready = read_sse_event(resp.fp)
        assert ready["event"] == "ready"
        assert json.loads(ready["data"])["datasetId"] == "alpaca-stock_aapl_5m"
        assert bridge.client_count() == 1

        result_holder = {}

        def send_command():
            result_holder["value"] = http_json(
                srv.port, "POST", "/api/agent/command",
                {"command": {"cmd": "getState"}, "timeout": 3.0},
                headers={"X-Agent-Token": TOKEN},
            )

        thread = threading.Thread(target=send_command)
        thread.start()
        event = read_sse_event(resp.fp)
        assert event["event"] == "command"
        msg = json.loads(event["data"])
        assert msg["type"] == "command"
        assert msg["command"] == {"cmd": "getState"}

        status, body, _ = http_json(
            srv.port, "POST", "/api/agent/result",
            {"id": msg["id"], "result": {"ok": True, "data": {"symbol": "AAPL"}}},
            headers={"X-Agent-Token": TOKEN},
        )
        assert status == 200 and body["delivered"] is True
        thread.join(timeout=5)
        status, body, _ = result_holder["value"]
        assert status == 200
        assert body["ok"] is True
        assert body["result"] == {"ok": True, "data": {"symbol": "AAPL"}}
        conn.close()


def test_test_env_isolates_bridge_log_from_repo(tmp_path):
    repo_log = ROOT / ".rhcharting" / "agent_log.jsonl"
    before = repo_log.read_bytes() if repo_log.exists() else None
    bridge = agent_bridge.AgentBridge(ROOT)
    log_file = pathlib.Path(bridge._log_file())
    assert log_file.parent == tmp_path
    assert log_file.name == "agent_log.jsonl"
    bridge.log_entry("command", command={"cmd": "getState"}, result={"ok": True})
    assert log_file.is_file()
    after = repo_log.read_bytes() if repo_log.exists() else None
    assert after == before


def test_bridge_default_log_path_stays_in_base_dir(tmp_path, monkeypatch):
    monkeypatch.delenv(agent_bridge.LOG_ENV, raising=False)
    bridge = agent_bridge.AgentBridge(tmp_path)
    bridge.log_entry("command", command={"cmd": "getState"}, result={"ok": True})
    default_log = tmp_path / ".rhcharting" / "agent_log.jsonl"
    assert default_log.is_file()
    assert json.loads(default_log.read_text(encoding="utf-8").splitlines()[-1])["event"] == "command"
