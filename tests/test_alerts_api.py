"""Tests für A25: HTTP-Endpunkte /api/alerts* (CRUD, Auth, Read-only, Audit)."""
from __future__ import annotations

import functools
import json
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
import alerts  # noqa: E402
import serve  # noqa: E402
from alpaca_poll import AlpacaError  # noqa: E402

TOKEN = "alerts-api-test-token"
T0 = 1_800_000_000.0


class Clock:
    def __init__(self, value=T0):
        self.t = float(value)

    def __call__(self):
        return self.t

    def advance(self, seconds):
        self.t += float(seconds)
        return self.t


class FakeClient:
    def __init__(self, clock):
        self.clock = clock
        self.snapshots = {}
        self.bars_by_key = {}
        self.snapshot_errors = {}

    def snapshot(self, symbol, feed="iex"):
        err = self.snapshot_errors.get((symbol, feed))
        if err is not None:
            raise err
        snap = self.snapshots.get((symbol, feed))
        if snap is None:
            raise AlpacaError("NO_DATA", "Keine Kursdaten")
        return dict(snap)

    def bars(self, symbol, timeframe, feed="iex", limit=300, now=None):
        return list(self.bars_by_key.get((symbol, timeframe, feed), []))[-limit:]


class RunningServer:
    def __init__(self, bridge, engine):
        self.bridge = bridge
        self.engine = engine

    def __enter__(self):
        self._old_agent = serve.AGENT
        self._old_engine = serve.ALERTS_ENGINE
        serve.AGENT = self.bridge
        serve.ALERTS_ENGINE = self.engine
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
        serve.ALERTS_ENGINE = self._old_engine


def http(port, method, path, *, payload=None, raw=None, token=TOKEN, headers=None):
    hdrs = dict(headers or {})
    if token:
        hdrs["X-Agent-Token"] = token
    data = None
    if raw is not None:
        data = raw
    elif payload is not None:
        data = json.dumps(payload).encode("utf-8")
        hdrs.setdefault("Content-Type", "application/json")
    req = urllib.request.Request(f"http://127.0.0.1:{port}{path}", data=data,
                                 method=method, headers=hdrs)
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            body = resp.read().decode("utf-8")
            return resp.status, json.loads(body)
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8")
        try:
            return e.code, json.loads(body)
        except Exception:
            return e.code, {"raw": body}


def sample_rule(**overrides):
    base = {
        "name": "AAPL über 100",
        "symbol": "AAPL",
        "timeframe": "5m",
        "pollSeconds": 10,
        "conditions": [{"id": "p1", "type": "price", "op": ">", "value": 100}],
        "trigger": {"cooldownSeconds": 0, "rearm": "auto", "maxStalenessSeconds": 300},
        "channels": ["ui", "chart", "log"],
    }
    base.update(overrides)
    return base


def make_engine(tmp_path, monkeypatch, *, read_only=False):
    monkeypatch.setenv("RHCHARTING_ALERTS_DIR", str(tmp_path / "alerts"))
    log_path = tmp_path / "audit.jsonl"
    monkeypatch.setenv("RH_AGENT_TOKEN", TOKEN)
    bridge = agent_bridge.AgentBridge(
        ROOT, read_only=read_only, screenshot_dir=str(tmp_path), log_path=str(log_path)
    )
    base = tmp_path / "base"
    base.mkdir(parents=True, exist_ok=True)
    store = alerts.AlertStore(base)
    clock = Clock()
    client = FakeClient(clock)
    engine = alerts.AlertEngine(
        store, base_dir=base, client=client, clock=clock,
        log_fn=bridge.log_entry,
    )
    return engine, store, client, clock, bridge, log_path


def read_audit(path):
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines()
            if line.strip()]


def test_alerts_api_crud_auth_validation_events_status_and_audit(tmp_path, monkeypatch):
    engine, store, client, clock, bridge, log_path = make_engine(tmp_path, monkeypatch)
    with RunningServer(bridge, engine) as srv:
        # Auth: ohne Token 401
        for method, path in (
            ("GET", "/api/alerts"), ("GET", "/api/alerts/events"),
            ("GET", "/api/alerts/status"), ("POST", "/api/alerts"),
        ):
            status, body = http(srv.port, method, path, token=None,
                                payload={} if method == "POST" else None)
            assert status == 401 and body["error"]["code"] == "UNAUTHORIZED", (method, path)

        status, out = http(srv.port, "GET", "/api/alerts")
        assert status == 200 and out["ok"] is True
        assert out["schema"] == "rhcharting.alerts" and out["schemaVersion"] == 1
        assert out["rules"] == []

        # Validierungsfehler: deutsch + Pfad
        status, err = http(srv.port, "POST", "/api/alerts", payload={"name": "x"})
        assert status == 400 and err["error"]["code"] == "VALIDATION"
        assert err["error"]["path"] == "$.symbol"
        assert "symbol" in err["error"]["message"]

        status, err = http(srv.port, "POST", "/api/alerts", raw=b"{kaputt",
                           headers={"Content-Type": "application/json"})
        assert status == 400 and err["error"]["code"] == "VALIDATION"
        assert "JSON" in err["error"]["message"]

        status, err = http(srv.port, "POST", "/api/alerts", payload=sample_rule(
            conditions=[{"type": "sma_cross", "fast": 50, "slow": 10}]
        ))
        assert status == 400 and err["error"]["code"] == "VALIDATION"
        assert "slow muss größer als fast sein" in err["error"]["message"]
        assert err["error"]["path"] == "$.conditions[0].slow"

        # Anlegen (Auto-ID, Normalisierung)
        status, created = http(srv.port, "POST", "/api/alerts", payload=sample_rule(
            symbol="aapl", name="  AAPL über 100  "
        ))
        assert status == 200 and created["ok"] is True
        rule = created["rule"]
        assert rule["id"] == "rule-1" and rule["name"] == "AAPL über 100"
        assert rule["symbol"] == "AAPL" and rule["feed"] == "iex"
        assert rule["conditions"][0]["id"] == "p1"

        # doppelte explizite ID -> 409
        status, custom = http(srv.port, "POST", "/api/alerts",
                              payload=sample_rule(id="custom-1", name="Custom"))
        assert status == 200 and custom["rule"]["id"] == "custom-1"
        status, dup = http(srv.port, "POST", "/api/alerts",
                           payload=sample_rule(id="custom-1", name="Nochmal"))
        assert status == 409 and dup["error"]["code"] == "VALIDATION"

        # custom-1 pausieren, damit nur rule-1 auslöst
        status, disabled = http(srv.port, "PUT", "/api/alerts/custom-1",
                                payload={"enabled": False})
        assert status == 200 and disabled["rule"]["enabled"] is False

        # Liste enthält beide Regeln
        status, listed = http(srv.port, "GET", "/api/alerts")
        assert [r["id"] for r in listed["rules"]] == ["rule-1", "custom-1"]

        # PUT: teilweise Aktualisierung, Definition erhalten
        status, updated = http(srv.port, "PUT", "/api/alerts/rule-1",
                               payload={"name": "AAPL > 100", "pollSeconds": 15})
        assert status == 200
        assert updated["rule"]["name"] == "AAPL > 100"
        assert updated["rule"]["pollSeconds"] == 15
        assert updated["rule"]["conditions"] == rule["conditions"]
        assert updated["rule"]["createdAt"] == rule["createdAt"]

        status, err = http(srv.port, "PUT", "/api/alerts/rule-1",
                           payload={"feed": "mars"})
        assert status == 400 and err["error"]["path"] == "$.feed"
        status, err = http(srv.port, "PUT", "/api/alerts/does-not-exist",
                           payload={"name": "x"})
        assert status == 404 and err["error"]["code"] == "NOT_FOUND"

        # Re-Arm
        status, armed = http(srv.port, "POST", "/api/alerts/rule-1/arm", payload={})
        assert status == 200 and armed["ok"] is True
        assert armed["state"]["armed"] is True

        # Trockenlauf-Check (dry-run, kein Ereignis/Zustand)
        client.snapshots[("AAPL", "iex")] = {"price": 101.0, "ts": clock.t}
        status, check = http(srv.port, "POST", "/api/alerts/rule-1/check", payload={})
        assert status == 200 and check["evaluated"] is True
        assert check["matched"] is True and check["wouldTrigger"] is True
        assert check["price"] == 101.0
        assert check["details"][0]["id"] == "p1"
        status, check_new = http(srv.port, "POST", "/api/alerts/check", payload={
            "rule": sample_rule(name="Direktprüfung")
        })
        assert status == 200 and check_new["ok"] is True
        assert check_new["matched"] is True and check_new["wouldTrigger"] is True
        status, events = http(srv.port, "GET", "/api/alerts/events?after=0")
        assert status == 200 and events["events"] == []

        # Check mit fehlenden Keys: klarer Fehlerzustand, kein Crash
        client.snapshot_errors[("AAPL", "iex")] = AlpacaError(
            "MISSING_KEYS", "Alpaca-API-Keys fehlen (APCA_API_KEY_ID / APCA_API_SECRET_KEY)."
        )
        status, check_err = http(srv.port, "POST", "/api/alerts/rule-1/check", payload={})
        assert status == 200 and check_err["evaluated"] is False
        assert check_err["status"] == "missing_keys"
        assert check_err["error"]["code"] == "MISSING_KEYS"
        assert "Alpaca-API-Keys fehlen" in check_err["error"]["message"]
        client.snapshot_errors.pop(("AAPL", "iex"))

        # Echte Auswertung erzeugt zwei Ereignisse (Durchbruch, Rücksetzer, Durchbruch)
        status, polled = None, engine.poll_due(force=True)
        assert polled["results"][0]["ruleId"] == "rule-1"
        triggered = [r for r in polled["results"] if r["ruleId"] == "rule-1"]
        assert triggered and triggered[0]["triggered"] is True
        clock.advance(20)
        client.snapshots[("AAPL", "iex")] = {"price": 95.0, "ts": clock.t}
        engine.poll_due(force=True)
        clock.advance(20)
        client.snapshots[("AAPL", "iex")] = {"price": 102.0, "ts": clock.t}
        engine.poll_due(force=True)

        status, events = http(srv.port, "GET", "/api/alerts/events?after=0")
        assert status == 200 and [e["id"] for e in events["events"]] == [1, 2]
        ev = events["events"][0]
        assert ev["ruleId"] == "rule-1" and ev["symbol"] == "AAPL"
        assert ev["channels"]["ui"] == "ok" and ev["channels"]["log"] == "ok"
        status, page1 = http(srv.port, "GET", "/api/alerts/events?after=0&limit=1")
        assert [e["id"] for e in page1["events"]] == [1]
        assert page1["hasMore"] is True and page1["nextAfter"] == 1
        status, page2 = http(srv.port, "GET", "/api/alerts/events?after=1&limit=10")
        assert [e["id"] for e in page2["events"]] == [2]
        status, filtered = http(srv.port, "GET", "/api/alerts/events?ruleId=custom-1")
        assert filtered["events"] == []
        status, err = http(srv.port, "GET", "/api/alerts/events?after=-1")
        assert status == 400 and err["error"]["path"] == "$.after"
        status, err = http(srv.port, "GET", "/api/alerts/events?limit=0")
        assert status == 400 and err["error"]["path"] == "$.limit"

        # Status: Laufzustand, Prüfzeiten, Fehlerfeld, letzter Trigger
        status, st = http(srv.port, "GET", "/api/alerts/status")
        assert status == 200 and st["ok"] is True
        assert st["schema"] == "rhcharting.alerts"
        assert st["worker"]["running"] is False
        assert "lastTickAt" in st["worker"] and st["worker"]["lastTickAt"]
        assert st["summary"]["rules"] == 2
        entry = next(r for r in st["rules"] if r["id"] == "rule-1")
        assert entry["status"] == "triggered"
        assert entry["lastCheckedAt"] and entry["lastError"] is None
        assert entry["lastTriggeredAt"] and entry["lastEventId"] == 2
        assert entry["nextCheckAt"] or entry["nextCheckTs"]
        assert entry["conditionCount"] == 1
        paused = next(r for r in st["rules"] if r["id"] == "custom-1")
        assert paused["enabled"] is False and paused["status"] == "disabled"

        # Check auf gespeicherte Regel nach Trigger: kein neuer Trigger (wasTrue)
        status, check_after = http(srv.port, "POST", "/api/alerts/rule-1/check", payload={})
        assert status == 200 and check_after["matched"] is True
        assert check_after["wouldTrigger"] is False

        # Check mit unbekannter ID -> 404
        status, err = http(srv.port, "POST", "/api/alerts/check", payload={"id": "nope"})
        assert status == 404 and err["error"]["code"] == "NOT_FOUND"

        # Löschen und erneutes Löschen
        status, deleted = http(srv.port, "DELETE", "/api/alerts/custom-1")
        assert status == 200 and deleted["removed"] == "custom-1"
        status, err = http(srv.port, "DELETE", "/api/alerts/custom-1")
        assert status == 404 and err["error"]["code"] == "NOT_FOUND"
        status, listed = http(srv.port, "GET", "/api/alerts")
        assert [r["id"] for r in listed["rules"]] == ["rule-1"]

    entries = read_audit(log_path)
    alert_entries = [e for e in entries if e.get("event") == "alerts"]
    commands = [e.get("command", {}).get("cmd") for e in alert_entries]
    for expected in ("alerts.create", "alerts.update", "alerts.arm",
                     "alerts.check", "alerts.delete"):
        assert expected in commands, (expected, commands)
    assert any(e.get("result", {}).get("ok") is False
               and e.get("result", {}).get("error", {}).get("code") == "VALIDATION"
               for e in alert_entries)
    audit_text = log_path.read_text(encoding="utf-8")
    assert "APCA_API_SECRET_KEY" not in audit_text
    assert "Alpaca-API-Keys fehlen" not in audit_text


def test_alerts_api_readonly_allows_reads_and_checks_but_blocks_writes(tmp_path, monkeypatch):
    engine, store, client, clock, bridge, log_path = make_engine(
        tmp_path, monkeypatch, read_only=True
    )
    created = store.add_rule(sample_rule())
    client.snapshots[("AAPL", "iex")] = {"price": 101.0, "ts": clock.t}
    with RunningServer(bridge, engine) as srv:
        # Lesen erlaubt
        for path in ("/api/alerts", "/api/alerts/events?after=0", "/api/alerts/status"):
            status, body = http(srv.port, "GET", path)
            assert status == 200 and body["ok"] is True, path
        status, check = http(srv.port, "POST", "/api/alerts/rule-1/check", payload={})
        assert status == 200 and check["evaluated"] is True

        # Schreiben blockiert
        before_rules = store.list_rules()
        status, err = http(srv.port, "POST", "/api/alerts", payload=sample_rule(name="Neu"))
        assert status == 403 and err["error"]["code"] == "READ_ONLY"
        status, err = http(srv.port, "PUT", "/api/alerts/rule-1", payload={"name": "Neu"})
        assert status == 403 and err["error"]["code"] == "READ_ONLY"
        status, err = http(srv.port, "DELETE", "/api/alerts/rule-1")
        assert status == 403 and err["error"]["code"] == "READ_ONLY"
        status, err = http(srv.port, "POST", "/api/alerts/rule-1/arm", payload={})
        assert status == 403 and err["error"]["code"] == "READ_ONLY"
        assert store.list_rules() == before_rules

        # auch fehlende Auth schlägt vor Read-only zu (401)
        status, err = http(srv.port, "DELETE", path=f"/api/alerts/{created['id']}", token=None)
        assert status == 401

    entries = read_audit(log_path)
    ro = [e for e in entries if e.get("event") == "alerts"
          and e.get("result", {}).get("error", {}).get("code") == "READ_ONLY"]
    assert len(ro) >= 4
    assert any(e.get("command", {}).get("cmd") == "alerts.check" for e in entries
               if e.get("event") == "alerts")
