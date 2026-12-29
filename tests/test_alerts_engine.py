"""Tests für A25: Regelvalidierung, Auswertung, Engine, Persistenz und Worker."""
from __future__ import annotations

import io
import json
import socket
import sys
import urllib.error
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import alerts  # noqa: E402
import alpaca_poll  # noqa: E402
from alpaca_poll import AlpacaClient, AlpacaError  # noqa: E402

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
        self.bars_errors = {}
        self.snapshot_calls = []
        self.bars_calls = []

    def snapshot(self, symbol, feed="iex"):
        self.snapshot_calls.append((symbol, feed))
        err = self.snapshot_errors.get((symbol, feed))
        if err is not None:
            raise err
        snap = self.snapshots.get((symbol, feed))
        if callable(snap):
            snap = snap()
        if snap is None:
            raise AlpacaError("NO_DATA", f"Keine Kursdaten für {symbol}")
        return dict(snap)

    def bars(self, symbol, timeframe, feed="iex", limit=300, now=None):
        self.bars_calls.append((symbol, timeframe, feed, limit))
        err = self.bars_errors.get((symbol, timeframe, feed))
        if err is not None:
            raise err
        data = self.bars_by_key.get((symbol, timeframe, feed), [])
        if callable(data):
            data = data()
        return list(data)[-limit:]


def make_bars(clock, closes, volumes=None, timeframe_s=300, end_at=None):
    closes = list(closes)
    volumes = list(volumes) if volumes is not None else [1000.0] * len(closes)
    end = clock.t - timeframe_s if end_at is None else end_at
    start = end - timeframe_s * (len(closes) - 1)
    out = []
    for i, (close, volume) in enumerate(zip(closes, volumes)):
        ts = start + i * timeframe_s
        out.append({
            "t": int(ts * 1000), "ts": ts, "time": alerts.iso_ts(ts),
            "open": close, "high": close, "low": close, "close": close,
            "volume": volume,
        })
    return out


def rule(**overrides):
    base = {
        "name": "Testregel",
        "symbol": "AAPL",
        "timeframe": "5m",
        "pollSeconds": 10,
        "conditions": [{"id": "p1", "type": "price", "op": ">", "value": 100}],
        "trigger": {"cooldownSeconds": 0, "rearm": "auto", "maxStalenessSeconds": 300},
        "channels": ["ui", "chart", "log"],
    }
    base.update(overrides)
    return base


def make_env(tmp_path, monkeypatch, *, max_events=alerts.MAX_EVENTS, telegram_sender=None,
             log_fail=False, clock=None, client=None):
    monkeypatch.setenv("RHCHARTING_ALERTS_DIR", str(tmp_path / "alerts"))
    base = tmp_path / "base"
    base.mkdir(parents=True, exist_ok=True)
    store = alerts.AlertStore(base, max_events=max_events)
    clock = clock or Clock()
    client = client or FakeClient(clock)
    log_entries = []

    def log_fn(event, **fields):
        if log_fail:
            raise RuntimeError("log kaputt")
        entry = {"at": alerts.now_iso(clock.t), "event": event, **fields}
        log_entries.append(entry)
        return entry

    engine = alerts.AlertEngine(
        store, base_dir=base, client=client, clock=clock, log_fn=log_fn,
        telegram_sender=telegram_sender,
    )
    return engine, store, client, clock, log_entries


def test_validation_defaults_and_feed_from_config(tmp_path):
    base = tmp_path / "base"
    (base / "config").mkdir(parents=True)
    (base / "config" / "data.json").write_text(json.dumps({"feed": "sip"}), encoding="utf-8")
    store = alerts.AlertStore(base)
    created = store.add_rule({
        "name": "  Mein Alarm  ",
        "symbol": "aapl",
        "timeframe": "5M",
        "conditions": [{"type": "price", "op": "above", "value": 123.5}],
    })
    assert created["id"] == "rule-1"
    assert created["name"] == "Mein Alarm"
    assert created["symbol"] == "AAPL"
    assert created["feed"] == "sip"
    assert created["timeframe"] == "5m"
    assert created["enabled"] is True
    assert created["logic"] == "all"
    assert created["pollSeconds"] == 60
    assert created["channels"] == ["ui", "chart", "log"]
    assert created["trigger"] == {
        "cooldownSeconds": 0, "rearm": "auto", "maxStalenessSeconds": 300,
    }
    assert created["conditions"] == [
        {"id": "c1", "type": "price", "op": ">", "value": 123.5}
    ]
    assert created["createdAt"].endswith("Z") and created["updatedAt"].endswith("Z")
    # Auto-IDs sind eindeutig und fortlaufend
    second = store.add_rule(rule(name="Zweite"))
    assert second["id"] == "rule-2"


@pytest.mark.parametrize("raw,path,needle", [
    ({}, "$.name", "name"),
    (rule(name="   "), "$.name", "name"),
    (rule(name="x" * 121), "$.name", "120"),
    (rule(symbol="aapl!"), "$.symbol", "Symbol"),
    (rule(symbol="TOOLONGSYMBOL"), "$.symbol", "Symbol"),
    (rule(timeframe="2m"), "$.timeframe", "timeframe"),
    (rule(feed="nasdaq"), "$.feed", "feed"),
    (rule(pollSeconds=0), "$.pollSeconds", "pollSeconds"),
    (rule(pollSeconds=1.5), "$.pollSeconds", "pollSeconds"),
    (rule(logic="xor"), "$.logic", "logic"),
    (rule(enabled="ja"), "$.enabled", "enabled"),
    (rule(conditions=[]), "$.conditions", "conditions"),
    (rule(conditions=[{"type": "price", "op": ">", "value": 1}] * 21), "$.conditions", "20"),
    (rule(conditions=[{"type": "foo"}]), "$.conditions[0].type", "unbekannter Bedingungstyp"),
    (rule(conditions=[{"type": "price", "op": "=>", "value": 1}]),
     "$.conditions[0].op", "Operator"),
    (rule(conditions=[{"type": "price", "op": ">", "value": 0}]),
     "$.conditions[0].value", "größer als 0"),
    (rule(conditions=[{"type": "price", "op": ">"}]), "$.conditions[0].value", "value"),
    (rule(conditions=[{"type": "price", "op": ">", "value": float("nan")}]),
     "$.conditions[0].value", "Zahl"),
    (rule(conditions=[{"type": "pct_change", "bars": 0, "op": ">", "value": 1}]),
     "$.conditions[0].bars", "bars"),
    (rule(conditions=[{"type": "rsi", "period": 1, "op": ">", "value": 70}]),
     "$.conditions[0].period", "period"),
    (rule(conditions=[{"type": "rsi", "op": ">", "value": 101}]),
     "$.conditions[0].value", "0 und 100"),
    (rule(conditions=[{"type": "sma_cross", "fast": 50, "slow": 20}]),
     "$.conditions[0].slow", "slow muss größer als fast sein"),
    (rule(conditions=[{"type": "sma_cross", "direction": "up"}]),
     "$.conditions[0].direction", "direction"),
    (rule(conditions=[{"type": "volume_breakout", "multiplier": 0}]),
     "$.conditions[0].multiplier", "größer als 0"),
    (rule(conditions=[
        {"id": "dup", "type": "price", "op": ">", "value": 1},
        {"id": "dup", "type": "price", "op": "<", "value": 2},
    ]), "$.conditions[1].id", "doppelte Bedingungs-ID"),
    (rule(conditions=[{"id": "bad id!", "type": "price", "op": ">", "value": 1}]),
     "$.conditions[0].id", "Bedingungs-ID"),
    (rule(trigger={"rearm": "later"}), "$.trigger.rearm", "rearm"),
    (rule(trigger={"cooldownSeconds": -1}), "$.trigger.cooldownSeconds", "cooldownSeconds"),
    (rule(trigger={"maxStalenessSeconds": 0}), "$.trigger.maxStalenessSeconds",
     "maxStalenessSeconds"),
    (rule(channels=["ui", "fax"]), "$.channels", "Kanäle"),
    (rule(channels=["ui", "ui"]), "$.channels", "doppelt"),
    (rule(channels={"ui": True, "fax": True}), "$.channels.fax", "unbekannter Kanal"),
    (rule(channels={"ui": "ja"}), "$.channels.ui", "true/false"),
])
def test_validation_errors_are_german_and_path_bound(raw, path, needle):
    with pytest.raises(alerts.AlertError) as exc:
        alerts.validate_rule(raw, feed_default="iex")
    assert exc.value.code == "VALIDATION"
    assert exc.value.status == 400
    assert exc.value.path == path
    assert needle in exc.value.message


def test_validation_accepts_all_condition_types_and_channels_object():
    normalized = alerts.validate_rule(rule(
        logic="any",
        channels={"ui": True, "chart": False, "log": True, "telegram": True},
        conditions=[
            {"id": "a", "type": "price", "op": ">=", "value": 10},
            {"id": "b", "type": "pct_change", "bars": 3, "op": "<=", "value": -1.5},
            {"id": "c", "type": "rsi", "period": 14, "op": "below", "value": 30},
            {"id": "d", "type": "sma_cross", "fast": 5, "slow": 20, "direction": "bearish"},
            {"id": "e", "type": "volume_breakout", "bars": 20, "multiplier": 1.5},
        ],
    ))
    assert normalized["logic"] == "any"
    assert normalized["channels"] == ["ui", "log", "telegram"]
    assert [c["id"] for c in normalized["conditions"]] == ["a", "b", "c", "d", "e"]
    assert normalized["conditions"][1]["op"] == "<="
    assert normalized["conditions"][2]["op"] == "<"


def test_validation_compatibility_aliases():
    normalized = alerts.validate_rule({
        "name": "Alias",
        "symbol": "aapl",
        "timeframe": "5m",
        "conditions": {"any": [{"type": "price", "direction": "above", "value": 5}]},
        "maxStalenessSeconds": 120,
        "rearm": "manual",
    }, feed_default="iex")
    assert normalized["logic"] == "any"
    assert normalized["conditions"] == [
        {"id": "c1", "type": "price", "op": ">", "value": 5.0}
    ]
    assert normalized["trigger"]["maxStalenessSeconds"] == 120
    assert normalized["trigger"]["rearm"] == "manual"
    with pytest.raises(alerts.AlertError):
        alerts.validate_rule({
            "name": "Konflikt", "symbol": "AAPL", "timeframe": "5m",
            "conditions": {"all": [], "any": []},
        }, feed_default="iex")


def test_price_comparison_exact_equality():
    def matched(op, value=100.0, price=100.0):
        r = alerts.validate_rule(rule(conditions=[
            {"id": "c1", "type": "price", "op": op, "value": value}
        ]), feed_default="iex")
        return alerts.evaluate_conditions(r, snapshot={"price": price})["matched"]

    assert matched(">") is False
    assert matched(">=") is True
    assert matched("<") is False
    assert matched("<=") is True
    assert matched(">", value=99.5) is True
    assert matched("<", value=100.5) is True
    # Exakt gleiche Schwelle wird nicht fälschlich als Durchbruch gewertet.
    res = alerts.evaluate_conditions(
        alerts.validate_rule(rule(), feed_default="iex"),
        snapshot={"price": 100.0},
    )
    assert res["matched"] is False
    assert res["details"][0]["value"] == 100.0


def test_pct_change_rsi_sma_cross_and_volume_breakout():
    clock = Clock()
    # pct_change: 100 -> 110 = +10 %
    r = alerts.validate_rule(rule(conditions=[
        {"id": "pc", "type": "pct_change", "bars": 1, "op": ">=", "value": 10}
    ]), feed_default="iex")
    bars = make_bars(clock, [90, 100, 110])
    assert alerts.evaluate_conditions(r, bars=bars)["details"][0]["matched"] is True
    r2 = alerts.validate_rule(rule(conditions=[
        {"id": "pc", "type": "pct_change", "bars": 1, "op": ">", "value": 10}
    ]), feed_default="iex")
    assert alerts.evaluate_conditions(r2, bars=bars)["details"][0]["matched"] is False
    # zu wenig Bars -> sauberes reason
    short = alerts.evaluate_conditions(r, bars=bars[:1])
    assert short["matched"] is False and "zu wenig" in short["details"][0]["reason"]

    # RSI: steigende Serie -> 100
    r = alerts.validate_rule(rule(conditions=[
        {"id": "r", "type": "rsi", "period": 2, "op": ">=", "value": 100}
    ]), feed_default="iex")
    bars = make_bars(clock, [10, 11, 12, 13, 14])
    res = alerts.evaluate_conditions(r, bars=bars)
    assert res["matched"] is True
    assert res["details"][0]["value"] == 100.0
    r_gt = alerts.validate_rule(rule(conditions=[
        {"id": "r", "type": "rsi", "period": 2, "op": ">", "value": 100}
    ]), feed_default="iex")
    assert alerts.evaluate_conditions(r_gt, bars=bars)["matched"] is False

    # SMA-Crossover: fast=2, slow=3, letzter Bar kreuzt nach oben
    bars = make_bars(clock, [10, 10, 10, 9, 12])
    for direction, expected in (("bullish", True), ("bearish", False), ("any", True)):
        r = alerts.validate_rule(rule(conditions=[
            {"id": "s", "type": "sma_cross", "fast": 2, "slow": 3, "direction": direction}
        ]), feed_default="iex")
        res = alerts.evaluate_conditions(r, bars=bars)
        assert res["matched"] is expected, (direction, res)
        if direction == "bullish":
            assert res["details"][0]["cross"] == "bullish"

    # Volumen-Ausbruch inkl. Gleichheit an der Schwelle
    bars = make_bars(clock, [10, 10, 10, 10], volumes=[100, 100, 100, 250])
    r = alerts.validate_rule(rule(conditions=[
        {"id": "v", "type": "volume_breakout", "bars": 3, "multiplier": 2.5}
    ]), feed_default="iex")
    res = alerts.evaluate_conditions(r, bars=bars)
    assert res["matched"] is True and res["details"][0]["value"] == 2.5
    r_gt = alerts.validate_rule(rule(conditions=[
        {"id": "v", "type": "volume_breakout", "bars": 3, "multiplier": 2.6}
    ]), feed_default="iex")
    assert alerts.evaluate_conditions(r_gt, bars=bars)["matched"] is False


def test_logic_all_and_any_with_mixed_conditions():
    clock = Clock()
    conditions = [
        {"id": "p", "type": "price", "op": ">", "value": 100},
        {"id": "v", "type": "volume_breakout", "bars": 2, "multiplier": 2},
    ]
    bars = make_bars(clock, [10, 10, 10], volumes=[100, 100, 300])
    snap = {"price": 99.0}
    r_all = alerts.validate_rule(rule(logic="all", conditions=conditions), feed_default="iex")
    r_any = alerts.validate_rule(rule(logic="any", conditions=conditions), feed_default="iex")
    assert alerts.evaluate_conditions(r_all, snapshot=snap, bars=bars)["matched"] is False
    res_any = alerts.evaluate_conditions(r_any, snapshot=snap, bars=bars)
    assert res_any["matched"] is True
    matched_ids = [d["id"] for d in res_any["details"] if d["matched"]]
    assert matched_ids == ["v"]
    snap["price"] = 101.0
    assert alerts.evaluate_conditions(r_all, snapshot=snap, bars=bars)["matched"] is True


def test_breakout_transition_does_not_retrigger_while_true(tmp_path, monkeypatch):
    engine, store, client, clock, log_entries = make_env(tmp_path, monkeypatch)
    created = store.add_rule(rule())
    rule_id = created["id"]
    client.snapshots[("AAPL", "iex")] = {"price": 99.0, "ts": clock.t}
    out = engine.poll_due()
    assert out["results"][0]["triggered"] is False
    assert out["results"][0]["status"] == "ok"

    # exakte Gleichheit an der Schwelle: noch kein Durchbruch
    clock.advance(10)
    client.snapshots[("AAPL", "iex")] = {"price": 100.0, "ts": clock.t}
    out = engine.poll_due()
    assert out["results"][0]["triggered"] is False

    clock.advance(10)
    client.snapshots[("AAPL", "iex")] = {"price": 100.01, "ts": clock.t}
    out = engine.poll_due()
    assert out["results"][0]["triggered"] is True
    events = store.events()["events"]
    assert len(events) == 1
    ev = events[0]
    assert ev["id"] == 1 and ev["ruleId"] == rule_id and ev["symbol"] == "AAPL"
    assert ev["price"] == 100.01 and ev["direction"] == "above"
    assert "price >" in ev["condition"]
    assert ev["channels"]["ui"] == "ok" and ev["channels"]["chart"] == "ok"
    assert ev["channels"]["log"] == "ok" and ev["channels"]["telegram"] == "skipped"
    assert ev["at"].endswith("Z") and ev["conditions"][0]["id"] == "p1"
    assert log_entries and log_entries[0]["event"] == "alert.triggered"
    assert log_entries[0]["eventId"] == 1 and log_entries[0]["symbol"] == "AAPL"

    # dauerhaft darüber löst nicht erneut aus
    for price in (105.0, 120.0, 130.0):
        clock.advance(10)
        client.snapshots[("AAPL", "iex")] = {"price": price, "ts": clock.t}
        out = engine.poll_due()
        assert out["results"][0]["triggered"] is False
    assert len(store.events()["events"]) == 1

    # Rücksetzer + neuer Durchbruch (auto re-arm) löst erneut aus
    clock.advance(10)
    client.snapshots[("AAPL", "iex")] = {"price": 95.0, "ts": clock.t}
    assert engine.poll_due()["results"][0]["triggered"] is False
    clock.advance(10)
    client.snapshots[("AAPL", "iex")] = {"price": 101.0, "ts": clock.t}
    out = engine.poll_due()
    assert out["results"][0]["triggered"] is True
    assert [e["id"] for e in store.events()["events"]] == [1, 2]


def test_cooldown_suppresses_then_allows_after_window(tmp_path, monkeypatch):
    engine, store, client, clock, _ = make_env(tmp_path, monkeypatch)
    store.add_rule(rule(trigger={"cooldownSeconds": 100, "rearm": "auto",
                                 "maxStalenessSeconds": 300}))
    client.snapshots[("AAPL", "iex")] = {"price": 101.0, "ts": clock.t}
    assert engine.poll_due()["results"][0]["triggered"] is True

    clock.advance(10)
    client.snapshots[("AAPL", "iex")] = {"price": 95.0, "ts": clock.t}
    assert engine.poll_due()["results"][0]["triggered"] is False

    clock.advance(10)
    client.snapshots[("AAPL", "iex")] = {"price": 102.0, "ts": clock.t}
    out = engine.poll_due()
    assert out["results"][0]["triggered"] is False
    assert out["results"][0]["status"] == "cooldown"
    assert len(store.events()["events"]) == 1

    clock.advance(10)
    client.snapshots[("AAPL", "iex")] = {"price": 95.0, "ts": clock.t}
    assert engine.poll_due()["results"][0]["triggered"] is False

    clock.advance(100)  # > 100 s nach dem ersten Trigger
    client.snapshots[("AAPL", "iex")] = {"price": 103.0, "ts": clock.t}
    out = engine.poll_due()
    assert out["results"][0]["triggered"] is True
    assert [e["id"] for e in store.events()["events"]] == [1, 2]


def test_manual_rearm_and_same_bar_not_twice(tmp_path, monkeypatch):
    engine, store, client, clock, _ = make_env(tmp_path, monkeypatch)
    created = store.add_rule(rule(
        timeframe="5m",
        conditions=[{"id": "pc", "type": "pct_change", "bars": 1, "op": ">", "value": 5}],
        trigger={"cooldownSeconds": 0, "rearm": "manual", "maxStalenessSeconds": 3600},
    ))
    rule_id = created["id"]
    bars1 = make_bars(clock, [100, 106])
    client.bars_by_key[("AAPL", "5m", "iex")] = bars1
    out = engine.poll_due()
    assert out["results"][0]["triggered"] is True
    state = store.read()["states"][rule_id]
    assert state["armed"] is False and state["status"] == "triggered"
    assert len(store.events()["events"]) == 1

    # abgeschaltet: neuer Bar mit erfüllter Bedingung löst nicht aus
    clock.advance(10)
    client.bars_by_key[("AAPL", "5m", "iex")] = make_bars(clock, [100, 106, 107])
    out = engine.poll_due()
    assert out["results"][0]["triggered"] is False
    assert store.read()["states"][rule_id]["status"] == "unarmed"
    assert len(store.events()["events"]) == 1

    # manuelles Re-Arm auf demselben Bar: kein Doppeltrigger
    store.arm_rule(rule_id)
    client.bars_by_key[("AAPL", "5m", "iex")] = bars1
    out = engine.poll_due(force=True)
    assert out["results"][0]["triggered"] is False
    assert len(store.events()["events"]) == 1

    # neuer Bar erfüllt die Bedingung erneut (nach Zwischenbar falsch)
    clock.advance(10)
    client.bars_by_key[("AAPL", "5m", "iex")] = make_bars(clock, [100, 106, 100])
    assert engine.poll_due(force=True)["results"][0]["triggered"] is False
    clock.advance(10)
    client.bars_by_key[("AAPL", "5m", "iex")] = make_bars(clock, [100, 106, 100, 112])
    out = engine.poll_due(force=True)
    assert out["results"][0]["triggered"] is True
    assert [e["id"] for e in store.events()["events"]] == [1, 2]


def test_staleness_price_and_bars_never_trigger(tmp_path, monkeypatch):
    engine, store, client, clock, _ = make_env(tmp_path, monkeypatch)
    store.add_rule(rule(trigger={"cooldownSeconds": 0, "rearm": "auto",
                                 "maxStalenessSeconds": 60}))
    client.snapshots[("AAPL", "iex")] = {"price": 101.0, "ts": clock.t - 120}
    out = engine.poll_due()
    assert out["results"][0]["triggered"] is False
    assert out["results"][0]["status"] == "stale"
    assert out["results"][0]["errorCode"] == "STALE"
    assert store.events()["events"] == []

    # frischer Kurs löst aus
    clock.advance(10)
    client.snapshots[("AAPL", "iex")] = {"price": 101.0, "ts": clock.t - 5}
    assert engine.poll_due()["results"][0]["triggered"] is True

    # Bar-Regel: zu alter letzter Bar -> stale, kein Signal
    engine2, store2, client2, clock2, _ = make_env(tmp_path / "second", monkeypatch)
    store2.add_rule(rule(
        conditions=[{"id": "pc", "type": "pct_change", "bars": 1, "op": ">", "value": 1}],
        trigger={"cooldownSeconds": 0, "rearm": "auto", "maxStalenessSeconds": 60},
    ))
    old_bars = make_bars(clock2, [100, 110], end_at=clock2.t - 3600)
    client2.bars_by_key[("AAPL", "5m", "iex")] = old_bars
    out = engine2.poll_due()
    assert out["results"][0]["status"] == "stale" and out["results"][0]["triggered"] is False
    # frische Bars -> Auswertung/Trigger
    client2.bars_by_key[("AAPL", "5m", "iex")] = make_bars(clock2, [100, 110])
    out = engine2.poll_due(force=True)
    assert out["results"][0]["triggered"] is True


def test_missing_keys_no_crash_and_clear_state(tmp_path, monkeypatch):
    engine, store, client, clock, _ = make_env(tmp_path, monkeypatch)
    store.add_rule(rule())
    client.snapshot_errors[("AAPL", "iex")] = AlpacaError(
        "MISSING_KEYS", "Alpaca-API-Keys fehlen (APCA_API_KEY_ID / APCA_API_SECRET_KEY)."
    )
    out = engine.poll_due()
    r = out["results"][0]
    assert r["triggered"] is False and r["status"] == "missing_keys"
    assert r["errorCode"] == "MISSING_KEYS"
    status = engine.status()
    entry = status["rules"][0]
    assert entry["status"] == "missing_keys"
    assert "APCA_API_KEY_ID" in entry["lastErrorReason"]
    assert store.events()["events"] == []
    # kein Secret/Key in Status
    assert "secret" not in json.dumps(status).lower() or "APCA_API_SECRET_KEY" in json.dumps(status)


def test_rate_limit_backoff_and_recovery(tmp_path, monkeypatch):
    engine, store, client, clock, _ = make_env(tmp_path, monkeypatch)
    created = store.add_rule(rule(pollSeconds=1))
    rule_id = created["id"]
    client.snapshot_errors[("AAPL", "iex")] = AlpacaError(
        "RATE_LIMITED", "Alpaca-Rate-Limit erreicht (HTTP 429).", status=429, retryable=True
    )
    out = engine.poll_due()
    r = out["results"][0]
    assert r["status"] == "error" and r["errorCode"] == "RATE_LIMITED"
    st = store.read()["states"][rule_id]
    assert st["consecutiveFailures"] == 1
    assert st["backoffUntil"] == pytest.approx(clock.t + 2.0)
    assert st["nextCheckTs"] == pytest.approx(clock.t + 2.0)

    # vor Backoff-Ende nicht fällig
    clock.advance(1)
    assert engine.poll_due()["results"] == []

    # zweiter Fehler verdoppelt Backoff
    clock.advance(1)
    engine.poll_due()
    st = store.read()["states"][rule_id]
    assert st["consecutiveFailures"] == 2
    assert st["backoffUntil"] == pytest.approx(clock.t + 4.0)
    clock.advance(3)
    assert engine.poll_due()["results"] == []
    clock.advance(1)

    # Erfolg setzt Backoff zurück und löst aus
    client.snapshot_errors.pop(("AAPL", "iex"))
    client.snapshots[("AAPL", "iex")] = {"price": 105.0, "ts": clock.t}
    out = engine.poll_due()
    assert out["results"][0]["triggered"] is True
    st = store.read()["states"][rule_id]
    assert st["consecutiveFailures"] == 0 and st["backoffUntil"] is None and st["lastError"] is None


def test_network_error_is_retryable_and_empty_data_is_no_data(tmp_path, monkeypatch):
    engine, store, client, clock, _ = make_env(tmp_path, monkeypatch)
    store.add_rule(rule())
    client.snapshot_errors[("AAPL", "iex")] = AlpacaError(
        "NETWORK", "Netzwerkfehler beim Abruf von Alpaca: test", retryable=True
    )
    out = engine.poll_due()
    assert out["results"][0]["errorCode"] == "NETWORK"
    assert store.read()["states"]["rule-1"]["backoffUntil"] is not None

    engine2, store2, client2, clock2, _ = make_env(tmp_path / "empty", monkeypatch)
    store2.add_rule(rule(
        symbol="XYZ",
        conditions=[{"id": "pc", "type": "pct_change", "bars": 1, "op": ">", "value": 1}],
    ))
    client2.bars_by_key[("XYZ", "5m", "iex")] = []
    out = engine2.poll_due()
    assert out["results"][0]["status"] == "no_data"
    assert out["results"][0]["errorCode"] == "NO_DATA"
    assert store2.events()["events"] == []

    client2.snapshot_errors[("XYZ", "iex")] = AlpacaError(
        "UNKNOWN_SYMBOL", "Symbol bei Alpaca nicht gefunden (HTTP 404)", status=404
    )
    store2.add_rule(rule(name="Unbekannt", symbol="XYZ"))
    out = engine2.poll_due(force=True)
    unknown = next(r for r in out["results"] if r["ruleId"] == "rule-2")
    assert unknown["status"] == "error" and unknown["errorCode"] == "UNKNOWN_SYMBOL"


def test_next_check_interval_and_poll_due_not_due(tmp_path, monkeypatch):
    engine, store, client, clock, _ = make_env(tmp_path, monkeypatch)
    store.add_rule(rule(pollSeconds=30))
    client.snapshots[("AAPL", "iex")] = {"price": 99.0, "ts": clock.t}
    assert len(engine.poll_due()["results"]) == 1
    st = store.read()["states"]["rule-1"]
    assert st["nextCheckTs"] == pytest.approx(clock.t + 30)
    clock.advance(10)
    assert engine.poll_due()["results"] == []
    clock.advance(20)
    assert len(engine.poll_due()["results"]) == 1


def test_restart_restores_rules_state_and_event_ids(tmp_path, monkeypatch):
    engine, store, client, clock, _ = make_env(tmp_path, monkeypatch)
    created = store.add_rule(rule())
    client.snapshots[("AAPL", "iex")] = {"price": 101.0, "ts": clock.t}
    assert engine.poll_due()["results"][0]["triggered"] is True
    milestones = client.snapshots[("AAPL", "iex")]

    # Neustart: neuer Store/Engine auf demselben Verzeichnis
    store2 = alerts.AlertStore(tmp_path / "base")
    client2 = FakeClient(clock)
    client2.snapshots[("AAPL", "iex")] = {"price": 101.0, "ts": clock.t}
    engine2 = alerts.AlertEngine(store2, base_dir=tmp_path / "base", client=client2,
                                 clock=clock, log_fn=lambda *a, **k: None)
    assert [r["id"] for r in store2.list_rules()] == [created["id"]]
    clock.advance(10)
    out = engine2.poll_due(force=True)
    assert out["results"][0]["triggered"] is False  # trigger-Zustand wiederhergestellt
    assert len(store2.events()["events"]) == 1

    # Rücksetzer + neuer Durchbruch -> fortlaufende Event-ID
    clock.advance(10)
    client2.snapshots[("AAPL", "iex")] = {"price": 90.0, "ts": clock.t}
    assert engine2.poll_due(force=True)["results"][0]["triggered"] is False
    clock.advance(10)
    client2.snapshots[("AAPL", "iex")] = {"price": 102.0, "ts": clock.t}
    assert engine2.poll_due(force=True)["results"][0]["triggered"] is True
    assert [e["id"] for e in store2.events()["events"]] == [1, 2]
    assert milestones["price"] == 101.0


def test_history_rotation_and_events_pagination(tmp_path, monkeypatch):
    engine, store, client, clock, _ = make_env(tmp_path, monkeypatch, max_events=3)
    store.add_rule(rule())
    for _ in range(5):
        client.snapshots[("AAPL", "iex")] = {"price": 101.0, "ts": clock.t}
        assert engine.poll_due(force=True)["results"][0]["triggered"] is True
        clock.advance(10)
        client.snapshots[("AAPL", "iex")] = {"price": 95.0, "ts": clock.t}
        assert engine.poll_due(force=True)["results"][0]["triggered"] is False
        clock.advance(10)
    events = store.events(limit=100)["events"]
    assert len(events) == 3
    assert [e["id"] for e in events] == [3, 4, 5]

    page = store.events(after=2, limit=2)
    assert [e["id"] for e in page["events"]] == [3, 4]
    assert page["hasMore"] is True and page["nextAfter"] == 4
    page2 = store.events(after=page["nextAfter"], limit=10)
    assert [e["id"] for e in page2["events"]] == [5]
    assert page2["hasMore"] is False and page2["nextAfter"] == 5
    empty = store.events(after=5)
    assert empty["events"] == [] and empty["lastId"] == 5
    with pytest.raises(alerts.AlertError):
        store.events(after=-1)
    with pytest.raises(alerts.AlertError):
        store.events(limit=0)


def test_channels_log_and_telegram_status_without_secrets(tmp_path, monkeypatch):
    sent = []

    def sender_ok(text):
        sent.append(text)
        return None

    engine, store, client, clock, log_entries = make_env(
        tmp_path, monkeypatch, telegram_sender=sender_ok
    )
    store.add_rule(rule(channels=["ui", "log", "telegram"]))
    client.snapshots[("AAPL", "iex")] = {"price": 101.0, "ts": clock.t}
    out = engine.poll_due()
    assert out["results"][0]["triggered"] is True
    ev = store.events()["events"][0]
    assert ev["channels"]["ui"] == "ok"
    assert ev["channels"]["chart"] == "skipped"
    assert ev["channels"]["log"] == "ok"
    assert ev["channels"]["telegram"] == "ok"
    assert len(sent) == 1 and "AAPL" in sent[0] and "Testregel" in sent[0]

    # Telegram-Fehler blockiert andere Kanäle nicht und leakt kein Token
    def sender_fail(text):
        raise RuntimeError("Telegram-API-Fehler mit 123456:ABCDEF_secretToken")

    engine2, store2, client2, clock2, logs2 = make_env(
        tmp_path / "fail", monkeypatch, telegram_sender=sender_fail
    )
    store2.add_rule(rule(channels=["ui", "log", "telegram"]))
    client2.snapshots[("AAPL", "iex")] = {"price": 101.0, "ts": clock2.t}
    engine2.poll_due()
    ev2 = store2.events()["events"][0]
    assert ev2["channels"]["log"] == "ok" and ev2["channels"]["ui"] == "ok"
    assert ev2["channels"]["telegram"].startswith("error:")
    assert "ABCDEF_secretToken" not in json.dumps(ev2)
    assert len(logs2) == 1

    # Log-Fehler blockiert Trigger/Telegram nicht
    engine3, store3, client3, clock3, _ = make_env(
        tmp_path / "logfail", monkeypatch, log_fail=True, telegram_sender=sender_ok
    )
    store3.add_rule(rule(channels=["ui", "log", "telegram"]))
    client3.snapshots[("AAPL", "iex")] = {"price": 101.0, "ts": clock3.t}
    engine3.poll_due()
    ev3 = store3.events()["events"][0]
    assert ev3["channels"]["log"].startswith("error:")
    assert ev3["channels"]["telegram"] == "ok"


def test_telegram_skipped_without_config_and_invalid_config_is_error(tmp_path, monkeypatch):
    engine, store, client, clock, _ = make_env(tmp_path, monkeypatch)
    store.add_rule(rule(channels=["ui", "telegram"]))
    client.snapshots[("AAPL", "iex")] = {"price": 101.0, "ts": clock.t}
    engine.poll_due()
    ev = store.events()["events"][0]
    assert ev["channels"]["telegram"].startswith("skipped:")
    assert "konfiguriert" in ev["channels"]["telegram"]

    # Ungültige config.json -> Fehlerstatus, aber kein Crash/Netzwerkaufruf
    base2 = tmp_path / "base2"
    base2.mkdir()
    (base2 / "config.json").write_text(json.dumps({"bot_token": "ungültig", "chat_id": ""}),
                                        encoding="utf-8")
    monkeypatch.setenv("RHCHARTING_ALERTS_DIR", str(tmp_path / "alerts2"))
    store2 = alerts.AlertStore(base2)
    store2.add_rule(rule(channels=["ui", "telegram"]))
    engine2 = alerts.AlertEngine(store2, base_dir=base2, client=client, clock=clock,
                                 log_fn=lambda *a, **k: None)
    client.snapshots[("AAPL", "iex")] = {"price": 101.0, "ts": clock.t}
    engine2.poll_due()
    ev2 = store2.events()["events"][0]
    assert ev2["channels"]["telegram"].startswith("error:")
    assert "Konfiguration" in ev2["channels"]["telegram"]


def test_telegram_no_duplicate_after_restart(tmp_path, monkeypatch):
    sent = []

    def sender(text):
        sent.append(text)
        return None

    engine, store, client, clock, _ = make_env(tmp_path, monkeypatch, telegram_sender=sender)
    store.add_rule(rule(channels=["ui", "telegram"]))
    client.snapshots[("AAPL", "iex")] = {"price": 101.0, "ts": clock.t}
    assert engine.poll_due()["results"][0]["triggered"] is True
    assert len(sent) == 1
    assert store.events()["events"][0]["channels"]["telegram"] == "ok"

    # Neustart: neuer Engine auf demselben Zustandsverzeichnis, gleicher Kurs
    clock.advance(10)
    store2 = alerts.AlertStore(tmp_path / "base")
    client2 = FakeClient(clock)
    client2.snapshots[("AAPL", "iex")] = {"price": 101.0, "ts": clock.t}
    engine2 = alerts.AlertEngine(
        store2, base_dir=tmp_path / "base", client=client2, clock=clock,
        telegram_sender=sender, log_fn=lambda *a, **k: None,
    )
    out = engine2.poll_due(force=True)
    assert out["results"][0]["triggered"] is False
    assert len(sent) == 1  # kein Doppelversand nach Neustart
    assert len(store2.events()["events"]) == 1


def test_default_log_writes_alert_triggered_to_agent_log(tmp_path, monkeypatch):
    monkeypatch.setenv("RHCHARTING_ALERTS_DIR", str(tmp_path / "alerts"))
    log_path = tmp_path / "custom" / "agent_log.jsonl"
    monkeypatch.setenv("RH_AGENT_LOG_FILE", str(log_path))
    base = tmp_path / "base"
    store = alerts.AlertStore(base)
    clock = Clock()
    client = FakeClient(clock)
    engine = alerts.AlertEngine(store, base_dir=base, client=client, clock=clock)
    store.add_rule(rule(channels=["log"]))
    client.snapshots[("AAPL", "iex")] = {"price": 101.0, "ts": clock.t}
    engine.poll_due()
    assert store.events()["events"][0]["channels"]["log"] == "ok"
    lines = [json.loads(line) for line in log_path.read_text(encoding="utf-8").splitlines()
             if line.strip()]
    assert len(lines) == 1
    entry = lines[0]
    assert entry["event"] == "alert.triggered"
    assert entry["symbol"] == "AAPL" and entry["ruleId"] == "rule-1"
    assert entry["price"] == 101.0 and entry["eventId"] == 1
    assert entry["at"].endswith("Z")


def test_worker_lock_prevents_double_worker(tmp_path, monkeypatch):
    monkeypatch.setenv("RHCHARTING_ALERTS_DIR", str(tmp_path / "alerts"))
    base = tmp_path / "base"
    store1 = alerts.AlertStore(base)
    store2 = alerts.AlertStore(base)
    clock = Clock()
    client = FakeClient(clock)
    e1 = alerts.AlertEngine(store1, base_dir=base, client=client, clock=clock,
                            log_fn=lambda *a, **k: None, tick_interval=0.05)
    e2 = alerts.AlertEngine(store2, base_dir=base, client=client, clock=clock,
                            log_fn=lambda *a, **k: None, tick_interval=0.05)
    e1.start()
    try:
        assert e1.running and e1.worker_lock_held
        with pytest.raises(alerts.AlertError) as exc:
            e2.start()
        assert exc.value.code == "WORKER_LOCKED" and exc.value.status == 409
        # Status sieht den aktiven Worker-Lock auch aus Sicht der zweiten Engine
        assert e2.status()["worker"]["lockActive"] is True
    finally:
        e1.stop()
    assert not e1.running and not e1.worker_lock_held
    e2.start()
    try:
        assert e2.running
    finally:
        e2.stop()


def test_check_rule_is_dry_run_and_reports_errors(tmp_path, monkeypatch):
    engine, store, client, clock, _ = make_env(tmp_path, monkeypatch)
    created = store.add_rule(rule())
    client.snapshots[("AAPL", "iex")] = {"price": 101.0, "ts": clock.t}
    result = engine.check_rule(created["id"])
    assert result["ok"] is True and result["evaluated"] is True
    assert result["matched"] is True and result["wouldTrigger"] is True
    assert result["price"] == 101.0
    assert result["details"][0]["id"] == "p1"
    # kein Zustand/Ereignis geschrieben
    assert store.events()["events"] == []
    assert store.read()["states"]["rule-1"]["status"] == "idle"

    client.snapshot_errors[("AAPL", "iex")] = AlpacaError(
        "MISSING_KEYS", "Alpaca-API-Keys fehlen (APCA_API_KEY_ID / APCA_API_SECRET_KEY)."
    )
    result2 = engine.check_rule(created["id"])
    assert result2["evaluated"] is False and result2["status"] == "missing_keys"
    assert result2["error"]["code"] == "MISSING_KEYS"


def test_check_rule_invalid_rule_raises(tmp_path, monkeypatch):
    engine, store, client, clock, _ = make_env(tmp_path, monkeypatch)
    with pytest.raises(alerts.AlertError) as exc:
        engine.check_rule(rule(conditions=[]))
    assert exc.value.code == "VALIDATION"
    with pytest.raises(alerts.AlertError) as exc2:
        engine.check_rule("missing-id")
    assert exc2.value.code == "NOT_FOUND" and exc2.value.status == 404


def test_update_rule_validation_and_state_reset(tmp_path, monkeypatch):
    engine, store, client, clock, _ = make_env(tmp_path, monkeypatch)
    created = store.add_rule(rule())
    store.update_rule(created["id"], {"name": "Umbenannt"})
    same = store.get_rule(created["id"])
    assert same["name"] == "Umbenannt" and same["conditions"] == created["conditions"]
    client.snapshots[("AAPL", "iex")] = {"price": 101.0, "ts": clock.t}
    assert engine.poll_due(force=True)["results"][0]["triggered"] is True

    # Definition ändern setzt Trigger-Zustand zurück (armed, wasTrue false)
    updated = store.update_rule(created["id"], {
        "conditions": [{"id": "p2", "type": "price", "op": ">", "value": 200}]
    })
    assert updated["conditions"][0]["id"] == "p2"
    state = store.read()["states"][created["id"]]
    assert state["armed"] is True and state["wasTrue"] is False
    assert state["lastTriggeredAt"] is not None

    with pytest.raises(alerts.AlertError) as exc:
        store.update_rule(created["id"], {"timeframe": "9m"})
    assert exc.value.code == "VALIDATION"
    with pytest.raises(alerts.AlertError) as exc2:
        store.update_rule("missing", {"name": "x"})
    assert exc2.value.code == "NOT_FOUND"
    # doppelte explizite Regel-ID bei Anlage
    store.add_rule(rule(id="custom-1", name="Custom"))
    with pytest.raises(alerts.AlertError) as exc3:
        store.add_rule(rule(id="custom-1", name="Custom2"))
    assert exc3.value.status == 409
    # disable/enable/remove
    store.set_enabled("custom-1", False)
    assert store.get_rule("custom-1")["enabled"] is False
    assert engine.status()["rules"][-1]["status"] == "disabled"
    store.set_enabled("custom-1", True)
    store.remove_rule("custom-1")
    assert store.get_rule("custom-1") is None
    with pytest.raises(alerts.AlertError):
        store.remove_rule("custom-1")


class FakeResponse:
    def __init__(self, payload):
        self._raw = json.dumps(payload).encode("utf-8")

    def read(self, size=None):
        return self._raw if size is None else self._raw[:size]

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


def _http_error(status, body=b'{"message":"Fehler"}'):
    return urllib.error.HTTPError(
        "https://data.alpaca.markets/test", status, "err", None, io.BytesIO(body)
    )


def test_alpaca_client_v2_snapshot_bars_feed_and_no_lookahead(monkeypatch):
    calls = []

    def fake_urlopen(req, timeout=30):
        calls.append((req.full_url, dict(req.headers), timeout))
        if "/snapshot" in req.full_url:
            return FakeResponse({
                "latestTrade": {"p": 123.45, "t": "2026-12-29T15:00:00Z"},
                "latestBar": {"c": 120.0, "t": "2026-12-29T14:59:00Z"},
            })
        if "/bars" in req.full_url:
            clock = 1_800_000_000.0
            bars = [
                {"t": alpaca_poll.iso_ts(clock - 900), "o": 1, "h": 2, "l": 1, "c": 1.5, "v": 10},
                {"t": alpaca_poll.iso_ts(clock - 600), "o": 1, "h": 2, "l": 1, "c": 2.0, "v": 20},
                {"t": alpaca_poll.iso_ts(clock - 300), "o": 1, "h": 2, "l": 1, "c": 2.5, "v": 30},
                {"t": alpaca_poll.iso_ts(clock - 150), "o": 1, "h": 2, "l": 1, "c": 9.9, "v": 99},
            ]
            return FakeResponse({"bars": bars, "next_page_token": None})
        raise AssertionError(req.full_url)

    monkeypatch.setattr(alpaca_poll.urllib.request, "urlopen", fake_urlopen)
    keys = ("SECRETKEYID123", "SECRETVALUE456")
    client = AlpacaClient(api_base="https://data.alpaca.markets", keys=keys,
                          now=lambda: 1_800_000_000.0)

    snap = client.snapshot("AAPL", "iex")
    assert snap["price"] == 123.45 and snap["source"] == "latestTrade"
    assert snap["ts"] == alerts.parse_ts("2026-12-29T15:00:00Z")
    url, headers, timeout = calls[0]
    assert "/v2/stocks/AAPL/snapshot" in url and "feed=iex" in url
    assert "/v3/" not in url
    header_map = {k.lower(): v for k, v in headers.items()}
    assert header_map["apca-api-key-id"] == keys[0]
    assert header_map["apca-api-secret-key"] == keys[1]
    assert timeout == 15.0

    # Nur abgeschlossene Bars, kein Lookahead (laufender Bar bei now-150 wird verworfen)
    bars = client.bars("AAPL", "5m", "iex", limit=10, now=1_800_000_000.0)
    assert [b["close"] for b in bars] == [1.5, 2.0, 2.5]  # now-300 endet exakt jetzt
    url, headers, _ = calls[-1]
    assert "/v2/stocks/AAPL/bars" in url
    assert "timeframe=5Min" in url and "feed=iex" in url and "sort=asc" in url
    assert "start=" in url


def test_alpaca_client_error_mapping_and_missing_keys_no_leak(monkeypatch):
    keys = ("SECRETKEYID123", "SECRETVALUE456")
    client = AlpacaClient(api_base="https://data.alpaca.markets", keys=keys)

    def raise_exc(exc):
        def fake(req, timeout=30):
            raise exc
        return fake

    cases = [
        (_http_error(429), "RATE_LIMITED", 429, True),
        (_http_error(404), "UNKNOWN_SYMBOL", 404, False),
        (_http_error(500), "API_ERROR", 500, True),
        (_http_error(403), "API_ERROR", 403, False),
        (urllib.error.URLError("dns kaputt"), "NETWORK", None, True),
        (socket.timeout("zu langsam"), "NETWORK", None, True),
    ]
    for exc, code, status, retryable in cases:
        monkeypatch.setattr(alpaca_poll.urllib.request, "urlopen", raise_exc(exc))
        with pytest.raises(AlpacaError) as error:
            client.snapshot("AAPL", "iex")
        assert error.value.code == code
        assert error.value.status == status
        assert error.value.retryable is retryable
        text = str(error.value) + error.value.message
        assert keys[0] not in text and keys[1] not in text

    # Ungültiges JSON / leere Antwort
    monkeypatch.setattr(alpaca_poll.urllib.request, "urlopen",
                        lambda req, timeout=30: FakeResponse([]))
    with pytest.raises(AlpacaError) as error:
        client.snapshot("AAPL", "iex")
    assert error.value.code == "BAD_RESPONSE"

    monkeypatch.setattr(alpaca_poll.urllib.request, "urlopen",
                        lambda req, timeout=30: FakeResponse({}))
    with pytest.raises(AlpacaError) as error:
        client.snapshot("AAPL", "iex")
    assert error.value.code == "NO_DATA"

    # Fehlende Keys: kein HTTP-Aufruf, klare Meldung
    called = []

    def fail_if_called(req, timeout=30):
        called.append(req)
        raise AssertionError("urlopen darf ohne Keys nicht aufgerufen werden")

    monkeypatch.setattr(alpaca_poll.urllib.request, "urlopen", fail_if_called)
    no_keys = AlpacaClient(keys=("", ""))
    with pytest.raises(AlpacaError) as error:
        no_keys.snapshot("AAPL", "iex")
    assert error.value.code == "MISSING_KEYS" and error.value.retryable is False
    assert "APCA_API_KEY_ID" in error.value.message
    assert called == []
    with pytest.raises(AlpacaError) as error:
        no_keys.bars("AAPL", "5m", "iex")
    assert error.value.code == "MISSING_KEYS" and called == []


def test_worker_thread_polls_and_stops_cleanly(tmp_path, monkeypatch):
    engine, store, client, clock, _ = make_env(tmp_path, monkeypatch)
    store.add_rule(rule(pollSeconds=1))
    client.snapshots[("AAPL", "iex")] = {"price": 101.0, "ts": clock.t}
    engine.tick_interval = 0.02
    engine.start()
    try:
        deadline = __import__("time").time() + 2.0
        while __import__("time").time() < deadline:
            if store.events()["events"] and engine.status()["worker"]["lastTickAt"]:
                break
            __import__("time").sleep(0.02)
        assert len(store.events()["events"]) == 1
        st = engine.status()
        assert st["worker"]["running"] is True
        assert st["worker"]["lastTickAt"] is not None
    finally:
        engine.stop()
    assert engine.status()["worker"]["running"] is False
