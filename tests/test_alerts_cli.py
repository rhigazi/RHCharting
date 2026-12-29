"""Tests für A25: CLI tools/alertctl.py."""
from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import alerts  # noqa: E402
from alpaca_poll import AlpacaError  # noqa: E402

CLI = ROOT / "tools" / "alertctl.py"
T0 = 1_800_000_000.0


def env_for(tmp_path, monkeypatch):
    monkeypatch.setenv("RHCHARTING_ALERTS_DIR", str(tmp_path / "alerts"))
    monkeypatch.setenv("RH_AGENT_LOG_FILE", str(tmp_path / "agent_log.jsonl"))
    # Leere Keys blockieren das Laden lokaler .env-Dateien -> klarer MISSING_KEYS-Fall.
    monkeypatch.setenv("APCA_API_KEY_ID", "")
    monkeypatch.setenv("APCA_API_SECRET_KEY", "")
    env = os.environ.copy()
    return env


def run_cli(env, *args, timeout=10):
    proc = subprocess.run(
        [sys.executable, str(CLI), *args],
        cwd=str(ROOT), env=env, capture_output=True, text=True, timeout=timeout,
    )
    return proc.returncode, proc.stdout, proc.stderr


def parse_out(stdout):
    return json.loads(stdout)


def parse_err(stderr):
    return json.loads(stderr)


def sample_rule(**overrides):
    base = {
        "name": "CLI Alarm",
        "symbol": "AAPL",
        "timeframe": "5m",
        "pollSeconds": 10,
        "conditions": [{"id": "p1", "type": "price", "op": ">", "value": 100}],
        "trigger": {"cooldownSeconds": 0, "rearm": "auto", "maxStalenessSeconds": 300},
        "channels": ["ui", "chart", "log"],
    }
    base.update(overrides)
    return base


def test_cli_validate_crud_enable_disable_arm_list(tmp_path, monkeypatch):
    env = env_for(tmp_path, monkeypatch)
    rule_path = tmp_path / "rule.json"
    rule_path.write_text(json.dumps(sample_rule(symbol="aapl")), encoding="utf-8")

    # Validierung: Fehler mit deutschem Text als JSON auf stderr
    bad = tmp_path / "bad.json"
    bad.write_text(json.dumps(sample_rule(
        conditions=[{"type": "sma_cross", "fast": 50, "slow": 20}]
    )), encoding="utf-8")
    code, out, err = run_cli(env, "validate", str(bad))
    assert code == 1 and out == ""
    parsed = parse_err(err)
    assert parsed["ok"] is False
    assert parsed["error"]["code"] == "VALIDATION"
    assert "slow muss größer als fast sein" in parsed["error"]["message"]

    code, out, err = run_cli(env, "validate", "kein-json")
    assert code == 1 and parse_err(err)["error"]["code"] == "VALIDATION"

    # Validierung: gültig + Normalisierung
    code, out, err = run_cli(env, "validate", str(rule_path))
    assert code == 0, err
    validated = parse_out(out)
    assert validated["valid"] is True
    assert validated["rule"]["symbol"] == "AAPL"
    assert validated["rule"]["feed"] == "iex"

    # add (Datei)
    code, out, err = run_cli(env, "add", str(rule_path))
    assert code == 0, err
    created = parse_out(out)["rule"]
    assert created["id"] == "rule-1" and created["symbol"] == "AAPL"

    # add (Inline-JSON, stdin)
    code, out, err = run_cli(env, "add", json.dumps(sample_rule(name="Inline", symbol="MSFT")))
    assert code == 0, err
    assert parse_out(out)["rule"]["id"] == "rule-2"
    proc = subprocess.run(
        [sys.executable, str(CLI), "add", "-"], input=json.dumps(
            sample_rule(name="Stdin", symbol="NVDA")),
        cwd=str(ROOT), env=env, capture_output=True, text=True, timeout=10,
    )
    assert proc.returncode == 0, proc.stderr
    assert json.loads(proc.stdout)["rule"]["id"] == "rule-3"

    # list
    code, out, err = run_cli(env, "list")
    assert code == 0, err
    listed = parse_out(out)
    assert [r["id"] for r in listed["rules"]] == ["rule-1", "rule-2", "rule-3"]

    # update (Datei und Inline)
    patch = tmp_path / "patch.json"
    patch.write_text(json.dumps({"name": "Umbenannt", "pollSeconds": 15}), encoding="utf-8")
    code, out, err = run_cli(env, "update", "rule-1", str(patch))
    assert code == 0, err
    updated = parse_out(out)["rule"]
    assert updated["name"] == "Umbenannt" and updated["pollSeconds"] == 15
    assert updated["conditions"][0]["id"] == "p1"

    code, out, err = run_cli(env, "update", "rule-2", '{"enabled": false}')
    assert code == 0 and parse_out(out)["rule"]["enabled"] is False

    # disable / enable / arm
    code, out, err = run_cli(env, "disable", "rule-1")
    assert code == 0 and parse_out(out)["rule"]["enabled"] is False
    code, out, err = run_cli(env, "enable", "rule-1")
    assert code == 0 and parse_out(out)["rule"]["enabled"] is True
    code, out, err = run_cli(env, "arm", "rule-1")
    assert code == 0
    armed = parse_out(out)
    assert armed["rule"]["id"] == "rule-1"
    assert armed["state"]["armed"] is True

    # Fehlerfälle: unbekannte ID, ungültiger Patch
    code, out, err = run_cli(env, "arm", "missing")
    assert code == 1 and parse_err(err)["error"]["code"] == "NOT_FOUND"
    code, out, err = run_cli(env, "update", "rule-1", '{"timeframe": "9m"}')
    assert code == 1 and parse_err(err)["error"]["code"] == "VALIDATION"

    # remove
    code, out, err = run_cli(env, "remove", "rule-2")
    assert code == 0 and parse_out(out)["removed"] == "rule-2"
    code, out, err = run_cli(env, "remove", "rule-2")
    assert code == 1 and parse_err(err)["error"]["code"] == "NOT_FOUND"

    code, out, err = run_cli(env, "list")
    assert [r["id"] for r in parse_out(out)["rules"]] == ["rule-1", "rule-3"]

    # Fehler beim Anlegen ungültiger Regel persistiert nichts
    code, out, err = run_cli(env, "add", json.dumps(sample_rule(symbol="bad ticker!")))
    assert code == 1 and parse_err(err)["error"]["path"] == "$.symbol"
    code, out, err = run_cli(env, "list")
    assert [r["id"] for r in parse_out(out)["rules"]] == ["rule-1", "rule-3"]


def test_cli_events_check_missing_keys_and_worker_lock(tmp_path, monkeypatch):
    env = env_for(tmp_path, monkeypatch)
    code, out, err = run_cli(env, "add", json.dumps(sample_rule()))
    assert code == 0, err
    assert parse_out(out)["rule"]["id"] == "rule-1"

    # Ereignis über dieselbe Store-Logik/Engine erzeugen
    class FakeClient:
        def snapshot(self, symbol, feed="iex"):
            return {"price": 101.0, "ts": T0}

        def bars(self, *args, **kwargs):
            return []

    store = alerts.AlertStore(ROOT)
    clock = lambda: T0  # noqa: E731
    engine = alerts.AlertEngine(store, base_dir=ROOT, client=FakeClient(), clock=clock,
                                log_fn=lambda *a, **k: None)
    polled = engine.poll_due(force=True)
    assert polled["results"][0]["triggered"] is True

    # events inkl. Pagination
    code, out, err = run_cli(env, "events", "--after", "0")
    assert code == 0, err
    events_out = parse_out(out)
    assert [e["id"] for e in events_out["events"]] == [1]
    assert events_out["nextAfter"] == 1
    ev = events_out["events"][0]
    assert ev["ruleId"] == "rule-1" and ev["symbol"] == "AAPL"
    assert ev["price"] == 101.0

    code, out, err = run_cli(env, "events", "--after", "1")
    assert code == 0 and parse_out(out)["events"] == []
    code, out, err = run_cli(env, "events", "--after", "0", "--rule-id", "rule-1")
    assert len(parse_out(out)["events"]) == 1
    code, out, err = run_cli(env, "events", "--rule-id", "andere")
    assert code == 0 and parse_out(out)["events"] == []
    code, out, err = run_cli(env, "events", "--after", "-1")
    assert code == 1 and parse_err(err)["error"]["code"] == "VALIDATION"

    # check --dry-run ohne Keys: klarer MISSING_KEYS-Fehler, keine Ausnahme
    code, out, err = run_cli(env, "check", "rule-1", "--dry-run")
    assert code == 0, err
    dry = parse_out(out)
    assert dry["ok"] is True and dry["evaluated"] is False
    assert dry["status"] == "missing_keys"
    assert dry["error"]["code"] == "MISSING_KEYS"
    assert "Alpaca-API-Keys fehlen" in dry["error"]["message"]

    # check (einmalige Auswertung) ohne Keys
    code, out, err = run_cli(env, "check", "rule-1")
    assert code == 0, err
    checked = parse_out(out)
    assert checked["triggered"] is False
    assert checked["errorCode"] == "MISSING_KEYS"
    assert checked["status"] == "missing_keys"

    # check über alle fälligen/erzwungenen Regeln
    code, out, err = run_cli(env, "check")
    assert code == 0, err
    all_out = parse_out(out)
    assert all_out["ok"] is True
    assert all_out["results"][0]["errorCode"] == "MISSING_KEYS"

    # check unbekannte ID -> Exit 1
    code, out, err = run_cli(env, "check", "missing")
    assert code == 1 and parse_err(err)["error"]["code"] == "NOT_FOUND"

    # watch: Lock gegen Doppel-Worker
    lock = alerts.WorkerLock(str(tmp_path / "alerts" / "worker.lock"))
    lock.acquire()
    try:
        code, out, err = run_cli(env, "watch", "--interval", "0.1", timeout=5)
        assert code == 1 and out == ""
        parsed = parse_err(err)
        assert parsed["error"]["code"] == "WORKER_LOCKED"
    finally:
        lock.release()
