"""Tests für Fokus-Kontext und Ausschnitt-Screenshot (A11)."""

from __future__ import annotations

import functools
import json
import pathlib
import socketserver
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request

import pytest
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import agent_bridge  # noqa: E402
import agent_chat  # noqa: E402
import agent_context  # noqa: E402
import serve  # noqa: E402
import storage  # noqa: E402

DATASET_ID = "alpaca-stock_test_5m"
TOKEN = "focus-context-token"


def make_fixture(tmp_path, *, with_marks=True):
    ds = tmp_path / "site" / "datasets"
    ds.mkdir(parents=True, exist_ok=True)
    times = [1766700000000 + i * 300000 for i in range(8)]
    bars = [
        {"time": t, "open": 100 + i, "high": 102 + i, "low": 99 + i, "close": 101 + i, "volume": 1000 + i}
        for i, t in enumerate(times)
    ]
    payload = {
        "meta": {
            "title": "Test", "symbol": "TEST · 5m", "short": "TEST", "timeframe": "5m",
            "intervalMs": 300000, "provider": "alpaca-stock", "bars": len(bars),
            "from": times[0], "to": times[-1], "generatedAt": "2026-01-01 00:00 UTC",
        },
        "bars": bars,
        "trades": [],
    }
    (ds / f"{DATASET_ID}.js").write_text(
        "// Fixture\nwindow.LUMEN_PINE = " + json.dumps(payload) + ";\n", encoding="utf-8"
    )
    state = tmp_path / "state"
    state.mkdir(parents=True, exist_ok=True)
    workspace = {
        "version": 1, "datasetId": DATASET_ID, "updatedAt": "2026-01-01T00:00:00Z",
        "drawings": {"version": 3, "drawings": []},
        "indicators": None, "appearance": None, "effects": None, "volumeProfiles": [],
    }
    if with_marks:
        workspace["focusMarks"] = [
            {"id": "fm-pin", "kind": "pin", "time": times[2], "price": 103.5, "note": "Ausbruch"},
            {"id": "fm-rect", "kind": "rect", "t1": times[4], "t2": times[5], "p1": 104, "p2": 108, "note": "Zone"},
        ]
    (state / f"{DATASET_ID}.json").write_text(json.dumps(workspace), encoding="utf-8")
    (state / "_global_lines.json").write_text(json.dumps({"version": 1, "lines": []}), encoding="utf-8")
    (state / "_rsi_lines.json").write_text(json.dumps({
        "version": 1, "lines": [{"id": "rsi-high", "value": 70}, {"id": "rsi-low", "value": 30}],
    }), encoding="utf-8")
    return tmp_path, times, bars


def make_png(tmp_path):
    img = Image.new("RGB", (200, 100), (20, 30, 40))
    for x in range(200):
        for y in range(100):
            # deterministisches Muster -> realistisch große PNG-Datei
            img.putpixel((x, y), ((x * 7 + y * 3) % 256, (x * 5 + y * 11) % 256, (x * 13 + y * 17) % 256))
    path = tmp_path / "fixture-screen.png"
    img.save(path, format="PNG")
    return path


def test_focus_aggregation_multiple_marks_and_limits(tmp_path):
    base, times, _ = make_fixture(tmp_path)
    screenshot = make_png(tmp_path)
    ctx = agent_context.build_context(
        base, DATASET_ID, chart_state={"range": {"from": times[0], "to": times[-1]}},
        focus=True, screenshot_path=str(screenshot), include=["bars"],
        limits={"bars": 2, "focusBars": 2, "drawings": 5, "trades": 5, "indicators": 5},
    )
    assert ctx["focus"]["requested"] is True and ctx["focus"]["active"] is True
    assert ctx["focus"]["markCount"] == 2 and ctx["focus"]["numbers"] == [1, 2]
    assert ctx["focus"]["barCount"] == 3
    # Nur Bars im markierten Zeitraum (Pin + Rechteck), auf Limit 2 begrenzt
    assert [b["time"] for b in ctx["lastBars"]] == [times[4], times[5]]
    assert "Fokus-Bars auf die letzten 2 von 3 begrenzt" in " | ".join(ctx["notes"])
    assert ctx["focusMarks"][0]["time"] == times[2]
    assert ctx["focusMarks"][1]["kind"] == "rect"
    shot = ctx["focus"]["screenshot"]
    assert shot["ok"] is True and shot["width"] > 0 and shot["height"] > 0
    assert shot["width"] <= 200 and shot["height"] <= 100
    assert shot["bytes"] <= agent_context.MAX_FOCUS_SCREENSHOT_BYTES
    assert pathlib.Path(shot["path"]).is_file()
    assert ctx["screenshotPath"] == shot["path"]
    md = agent_context.render_markdown(ctx)
    assert "Fokusmodus: aktiv (2 Markierungen, 3 Bars)" in md
    assert "Fokus-Screenshot:" in md
    assert "## Fokus-Markierungen (2)" in md
    assert "agent_token" not in json.dumps(ctx).lower()

    # Determinismus der Aggregation (ohne Dateipfad-Vergleich)
    again = agent_context.build_context(
        base, DATASET_ID, chart_state={"range": {"from": times[0], "to": times[-1]}},
        focus=True, screenshot_path=str(screenshot), include=["bars"],
        limits={"bars": 2, "focusBars": 2, "drawings": 5, "trades": 5, "indicators": 5},
    )
    assert again["lastBars"] == ctx["lastBars"]
    assert again["focusMarks"] == ctx["focusMarks"]


def test_a19_focus_default_lean_metadata_and_markdown_under_2000_chars(tmp_path):
    base, times, _ = make_fixture(tmp_path)
    ctx = agent_context.build_context(
        base, DATASET_ID, chart_state={"range": {"from": times[0], "to": times[-1]}},
        focus=True,
    )
    assert ctx["focus"]["active"] is True
    assert ctx["focus"]["barCount"] == 3
    assert ctx["focusMarks"][1]["barCount"] == 2
    assert ctx["focusMarks"][0]["fromIso"] == "2025-12-25T22:10:00.000Z"
    assert ctx["focusMarks"][1]["fromIso"].endswith("Z") and ctx["focusMarks"][1]["toIso"].endswith("Z")
    assert ctx["focusMarks"][1]["summary"]["lastClose"] == 106
    assert ctx["lastBars"] == []
    assert ctx["indicators"] == [] and ctx["drawings"]["items"] == [] and ctx["trades"]["items"] == []
    md = agent_context.render_markdown(ctx)
    assert "#1 pin" in md and "#2 rect" in md
    assert "Preisbereich" in md and "Bereich: Open 105" in md
    assert "2025-12-25T22:10:00.000Z" in md
    assert "| Zeit (UTC)" not in md and "Epoch ms" not in md
    assert "## Daten-Tools (bei Bedarf)" in md
    assert "data bars" in md and "data indicators" in md and "data drawings" in md
    assert "agent_token" not in md.lower()
    assert len(md) < 2000


def test_focus_full_mark_bars_two_pins_span_and_markdown_summary(tmp_path):
    base, times, _ = make_fixture(tmp_path)
    # Standard-Fokusbudget (500) enthält alle Bars des markierten Rechtecks + Pin (explizit angefragt)
    ctx = agent_context.build_context(
        base, DATASET_ID, chart_state={"range": {"from": times[0], "to": times[-1]}},
        focus=True, include=["bars"],
    )
    assert ctx["focus"]["barCount"] == 3
    assert [b["time"] for b in ctx["lastBars"]] == [times[2], times[4], times[5]]
    assert ctx["focusMarks"][0]["barCount"] == 1
    assert ctx["focusMarks"][1]["barCount"] == 2
    assert len(ctx["focusMarks"][1]["bars"]) == 2
    assert ctx["focusMarks"][0]["summary"]["lastClose"] == 103
    assert ctx["focusIndicators"] == []  # Fixture hat keine Indikatorreihen
    md = agent_context.render_markdown(ctx)
    assert "Bereich: Open 103, Close 103, Δ 0 %" in md
    assert "Bereich: Open 105, Close 106, Δ 0.95 %" in md
    assert "## Fokus-Markierungen (2)" in md

    # Ohne Fokusmodus: auch die Markierungs-Details bleiben standardmäßig Metadaten
    normal = agent_context.build_context(base, DATASET_ID)
    assert normal["focusMarks"][1]["barCount"] == 2
    assert normal["focusMarks"][1]["bars"] == []
    normal_md = agent_context.render_markdown(normal)
    assert "Bars im markierten Bereich:" not in normal_md
    assert f"| {times[4]} |" not in normal_md
    assert "## Daten-Tools (bei Bedarf)" in normal_md

    # Zwei Pins definieren die Spanne dazwischen (inkl. aller Bars), explizit angefragt
    state_path = base / "state" / f"{DATASET_ID}.json"
    data = json.loads(state_path.read_text(encoding="utf-8"))
    data["focusMarks"] = [
        {"id": "p1", "kind": "pin", "time": times[1], "price": 102},
        {"id": "p2", "kind": "pin", "time": times[5], "price": 106},
    ]
    state_path.write_text(json.dumps(data), encoding="utf-8")
    span = agent_context.build_context(base, DATASET_ID, focus=True, include=["bars"])
    assert [b["time"] for b in span["lastBars"]] == times[1:6]
    assert span["focus"]["barCount"] == 5


def test_focus_without_marks_falls_back_to_normal_metadata_context(tmp_path):
    base, times, _ = make_fixture(tmp_path, with_marks=False)
    screenshot = make_png(tmp_path)
    full = agent_context.build_context(base, DATASET_ID)
    ctx = agent_context.build_context(
        base, DATASET_ID, focus=True, screenshot_path=str(screenshot),
    )
    assert ctx["focus"]["requested"] is True and ctx["focus"]["active"] is False
    assert ctx["focus"]["markCount"] == 0
    assert "Keine Fokus-Markierungen" in ctx["focus"]["note"]
    assert "Keine Fokus-Markierungen" in " | ".join(ctx["notes"])
    assert ctx["lastBars"] == full["lastBars"] == []
    assert "screenshotPath" not in ctx and "screenshot" not in ctx["focus"]
    md = agent_context.render_markdown(ctx)
    assert "keine Markierungen – normaler Kontext verwendet" in md
    assert "| Zeit (UTC)" not in md


def test_crop_fixture_image_exact_size_limits_and_invalid_image(tmp_path):
    src = make_png(tmp_path)
    out = tmp_path / "crop.png"
    result = agent_context.crop_screenshot_regions(
        str(src), [[50, 20, 150, 80]], out_path=str(out),
    )
    assert result["ok"] is True
    assert (result["width"], result["height"]) == (100, 60)
    assert result["bytes"] > 0 and out.is_file()
    with Image.open(out) as img:
        assert img.size == (100, 60)

    # Begrenzung: zu großes Ergebnis wird verkleinert
    small = agent_context.crop_screenshot_regions(
        str(src), [[0, 0, 200, 100]], out_path=str(tmp_path / "small.png"),
        max_bytes=1500,
    )
    assert small["ok"] is True and small["bytes"] <= 1500
    assert small["resized"] is True and small["width"] < 200

    # Fehlende/ungültige Bilder und Boxen -> Hinweis statt Exception
    broken = tmp_path / "broken.png"
    broken.write_bytes(b"not a png")
    bad = agent_context.crop_screenshot_regions(str(broken), [[0, 0, 10, 10]])
    assert bad["ok"] is False and "ungültig" in bad["error"].lower()
    missing = agent_context.crop_screenshot_regions(str(tmp_path / "nope.png"), [[0, 0, 10, 10]])
    assert missing["ok"] is False
    assert agent_context.crop_screenshot_regions(str(src), [])["ok"] is False
    no_mark_crop = agent_context.crop_focus_screenshot(
        str(broken), [{"id": "fm-1", "kind": "pin", "time": 1000, "price": 10}],
    )
    assert no_mark_crop["ok"] is False

    # Box-Projektion aus Markierungen
    boxes = agent_context.focus_boxes_from_marks(
        [
            {"kind": "rect", "t1": 10, "t2": 60, "p1": 20, "p2": 70},
            {"kind": "pin", "time": 50, "price": 50},
        ],
        time_min=0, time_max=100, price_min=0, price_max=100, width=100, height=100,
    )
    assert boxes[0] == pytest.approx([10, 30, 60, 80])
    assert boxes[1] == pytest.approx([42, 38, 58, 62])


class ScriptedAdapter:
    name = "scripted"

    def __init__(self):
        self.requests = []

    def stream(self, request):
        self.requests.append(json.loads(json.dumps(request)))
        yield {"type": "session", "sessionId": "ses_focus00001"}
        yield {"type": "text", "text": "Fokus verstanden"}


def wait_job(service, job_id, timeout=3.0):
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


def test_chat_prompt_uses_focus_context_and_fallback(tmp_path):
    base, _, _ = make_fixture(tmp_path)
    screenshot = make_png(tmp_path)
    ctx = agent_context.build_context(
        base, DATASET_ID, focus=True, screenshot_path=str(screenshot),
    )
    fallback_base, _, _ = make_fixture(tmp_path / "empty", with_marks=False)
    fallback_ctx = agent_context.build_context(
        fallback_base, DATASET_ID, focus=True, screenshot_path=str(screenshot),
    )

    def provider(dataset, focus=False):
        selected = ctx if focus else agent_context.build_context(base, DATASET_ID)
        if not focus and selected is None:
            selected = ctx
        return {
            "datasetId": dataset,
            "markdown": agent_context.render_markdown(selected),
            "screenshotPath": selected.get("screenshotPath"),
            "focus": selected.get("focus"),
            "notes": selected.get("notes") or [],
        }

    adapter = ScriptedAdapter()
    service = agent_chat.ChatService(tmp_path / "chat1", adapter=adapter, context_provider=provider)
    started = service.start_message("Analysiere #1 und #2", dataset=DATASET_ID, focus=True)
    events = wait_job(service, started["jobId"])
    req = adapter.requests[0]
    assert req["focus"] is True
    assert "Fokus-Kontext: aktiv" in req["prompt"]
    assert "## Fokus-Markierungen (2)" in req["prompt"]
    assert "Daten-Tools (tool-first)" in req["prompt"]
    assert "chartctl.py data bars" in req["prompt"]
    assert "| Zeit (UTC)" not in req["prompt"]
    assert "Fokus-Screenshot" in req["prompt"]
    assert str(screenshot.with_name("chart-focus.png")) in req["prompt"]
    assert req["context"]["focus"]["active"] is True
    assert events[-1]["status"] == "ok"

    # Fallback ohne Markierungen: klarer Hinweis + Vollkontext
    def fallback_provider(dataset, focus=False):
        selected = fallback_ctx if focus else agent_context.build_context(fallback_base, DATASET_ID)
        return {
            "datasetId": dataset,
            "markdown": agent_context.render_markdown(selected),
            "screenshotPath": selected.get("screenshotPath"),
            "focus": selected.get("focus"),
            "notes": selected.get("notes") or [],
        }

    adapter2 = ScriptedAdapter()
    service2 = agent_chat.ChatService(tmp_path / "chat2", adapter=adapter2, context_provider=fallback_provider)
    started2 = service2.start_message("Was markiert?", dataset=DATASET_ID, focus=True)
    wait_job(service2, started2["jobId"])
    prompt2 = adapter2.requests[0]["prompt"]
    assert "keine Markierungen gesetzt" in prompt2
    assert "normaler Kontext (nur Metadaten) wird verwendet" in prompt2
    assert "## Daten-Tools (bei Bedarf)" in prompt2
    assert "| Zeit (UTC)" not in prompt2

    # Provider ohne focus-Parameter (Alt-Signatur) bleibt kompatibel
    adapter3 = ScriptedAdapter()
    service3 = agent_chat.ChatService(
        tmp_path / "chat3", adapter=adapter3, context_provider=lambda ds: {"datasetId": ds, "markdown": "# Alt"},
    )
    started3 = service3.start_message("Alt", dataset=DATASET_ID, focus=False)
    wait_job(service3, started3["jobId"])
    assert "# Alt" in adapter3.requests[0]["prompt"]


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
        with urllib.request.urlopen(req, timeout=8) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        return exc.code, json.loads(exc.read().decode("utf-8"))


def http_get(port, path, headers=None):
    req = urllib.request.Request(f"http://127.0.0.1:{port}{path}", headers=dict(headers or {}))
    try:
        with urllib.request.urlopen(req, timeout=8) as resp:
            return resp.status, resp.read().decode("utf-8")
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read().decode("utf-8")


@pytest.fixture(autouse=True)
def _env(monkeypatch):
    monkeypatch.setenv("RH_AGENT_TOKEN", TOKEN)
    monkeypatch.delenv("RH_AGENT_READONLY", raising=False)


def test_focus_context_http_cli_and_chat_flag(tmp_path, monkeypatch):
    base, times, _ = make_fixture(tmp_path)
    old_storage = serve.STORAGE
    monkeypatch.setattr(serve, "BASE", str(base))
    monkeypatch.setattr(serve, "STORAGE", storage.StorageManager(base))
    bridge = agent_bridge.AgentBridge(str(base), screenshot_dir=str(tmp_path), log_path=str(tmp_path / "log.jsonl"))
    headers = {"X-Agent-Token": TOKEN}
    try:
        with RunningServer(bridge) as srv:
            status, raw = http_get(
                srv.port, f"/api/agent/context?dataset={DATASET_ID}&focus=true", headers,
            )
            assert status == 200
            body = json.loads(raw)
            assert body["focus"]["active"] is True
            assert body["focus"]["barCount"] == 3
            # Tool-first: Standard-Prompt ohne Bulk-Bars, aber #N-Metadaten
            assert body["lastBars"] == []
            assert body["focusMarks"][0]["time"] == times[2]
            assert body["focusMarks"][1]["kind"] == "rect"
            assert body["focusMarks"][1]["fromIso"].endswith("Z")
            assert any("Fokus-Screenshot nicht verfügbar" in n for n in body["notes"])
            status, raw = http_get(
                srv.port, f"/api/agent/context?dataset={DATASET_ID}&focus=true&include=bars", headers,
            )
            assert status == 200
            body = json.loads(raw)
            assert [b["time"] for b in body["lastBars"]] == [
                body["focusMarks"][0]["time"],
                body["focusMarks"][1]["t1"],
                body["focusMarks"][1]["t2"],
            ]
            status, raw = http_get(
                srv.port, f"/api/agent/context?dataset={DATASET_ID}&focus=maybe", headers,
            )
            assert status == 400 and json.loads(raw)["error"]["code"] == "VALIDATION"

            proc = subprocess.run(
                [sys.executable, str(ROOT / "tools" / "chartctl.py"), "--url", f"http://127.0.0.1:{srv.port}",
                 "--token", TOKEN, "--dataset", DATASET_ID, "context", "--focus", "--format", "md"],
                capture_output=True, text=True, timeout=20,
            )
            assert proc.returncode == 0, proc.stderr + proc.stdout
            assert "Fokusmodus: aktiv" in proc.stdout
            assert "## Fokus-Markierungen (2)" in proc.stdout
            assert "| Zeit (UTC)" not in proc.stdout

            seen = {}

            def provider(dataset, focus=False):
                seen["dataset"] = dataset
                seen["focus"] = focus
                return {
                    "datasetId": dataset,
                    "markdown": agent_context.render_markdown(
                        agent_context.build_context(base, DATASET_ID, focus=focus)
                    ),
                    "focus": {"requested": focus, "active": focus and False, "markCount": 0},
                    "notes": [],
                }

            service = agent_chat.ChatService(tmp_path / "chat-http", adapter=ScriptedAdapter(),
                                             context_provider=provider)
            monkeypatch.setattr(serve, "CHAT", service)
            status, body = http_json(
                srv.port, "POST", "/api/chat/message",
                {"message": "Fokus bitte", "dataset": DATASET_ID, "focus": True}, headers,
            )
            assert status == 200 and body["ok"] is True
            wait_job(service, body["jobId"])
            assert seen["focus"] is True and seen["dataset"] == DATASET_ID
            status, body = http_json(
                srv.port, "POST", "/api/chat/message",
                {"message": "Falsch", "dataset": DATASET_ID, "focus": "ja"}, headers,
            )
            assert status == 400 and body["error"]["code"] == "VALIDATION"
    finally:
        serve.STORAGE = old_storage


def test_chat_frontend_focus_switch_and_html_markers():
    html = (ROOT / "site" / "index.html").read_text(encoding="utf-8")
    chat_html = (ROOT / "site" / "chat.html").read_text(encoding="utf-8")
    assert 'id="chat-focus" checked' in html and 'id="chat-focus" checked' in chat_html
    assert "nur Fokus" in html and "nur Fokus" in chat_html
    # A19: Hinweistext beschreibt Fokus-Metadaten + Tool-Abruf statt Vollchart-Dump
    for text in (html, chat_html):
        assert "Fokus-Metadaten (#N)" in text
        assert "bei Bedarf per Tool" in text
    code = r"""
import { createChatPanel } from './site/agent-chat.mjs';
const elements = {
  log: { innerHTML: '', scrollTop: 0, scrollHeight: 100 },
  status: { textContent: '', classList: { add(){}, remove(){} } },
  session: { textContent: '' },
  input: { value: 'Nur #1 analysieren' },
  send: { disabled: false },
  permRead: { checked: true }, permWrite: { checked: false }, permExecute: { checked: false },
  focusMode: { checked: true },
};
let body = null;
const fetchImpl = async (url, opts) => {
  if (url.endsWith('/message')) { body = JSON.parse(opts.body); return { ok: true, status: 200, json: async () => ({ ok: true, jobId: 'chat-f1', sessionId: 'ses_focus_dom01' }) }; }
  return { ok: false, status: 404, json: async () => ({}) };
};
class FakeEventSource { constructor(url) { this.url = url; } addEventListener() {} close() {} }
const panel = createChatPanel({ fetchImpl, EventSourceCtor: FakeEventSource, elements, datasetId: 'alpaca-stock_test_5m' });
await panel.send();
panel.dispose();
console.log(JSON.stringify({ body }));
"""
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", code],
        cwd=ROOT, capture_output=True, text=True, timeout=20,
    )
    assert proc.returncode == 0, proc.stderr + proc.stdout
    out = json.loads(proc.stdout.strip().splitlines()[-1])
    assert out["body"]["focus"] is True
    assert out["body"]["dataset"] == "alpaca-stock_test_5m"


def test_a13_drawings_referenced_as_z_and_readable_types(tmp_path):
    base, times, _ = make_fixture(tmp_path)
    state_path = base / "state" / f"{DATASET_ID}.json"
    data = json.loads(state_path.read_text(encoding="utf-8"))
    data["drawings"] = {"version": 3, "drawings": [
        ["文字", [times[1], 103.0], [times[1], 103.0], "Textmarke 257.5", {}],
        ["趋势线", [times[1], 101.0], [times[3], 105.0], {}, {}],
        ["矩形", [times[2], 102.0], [times[4], 106.0], {}, {}],
    ]}
    state_path.write_text(json.dumps(data), encoding="utf-8")
    ctx = agent_context.build_context(base, DATASET_ID, focus=True, include=["drawings"])
    drawings = ctx["drawings"]["items"]
    assert [d["ref"] for d in drawings] == ["Z1", "Z2", "Z3"]
    assert [d["typeLabel"] for d in drawings] == ["Text", "Trendlinie", "Rechteck"]
    lean = agent_context.build_context(base, DATASET_ID, focus=True)
    assert lean["drawings"]["count"] == 3 and lean["drawings"]["items"] == []
    md = agent_context.render_markdown(lean)
    # A19: keine vollständige Zeichnungsliste im Standard-Prompt, aber Tool-Hinweis + Zählung
    assert "Zeichnungen: 3" in md
    assert "data drawings" in md
    assert "- Z1 (Zeichnung 1)" not in md
    assert "- #0" not in md and "- #1 Text" not in md
    assert "#1 pin" in md
    # Lesbare UTC-ISO-Zeit zusätzlich zu Epoch-Millisekunden
    pin = ctx["focusMarks"][0]
    assert pin["time"] == times[2]
    assert pin["timeIso"] == "2025-12-25T22:10:00.000Z"
    rect = ctx["focusMarks"][1]
    assert rect["t1Iso"].endswith("Z") and rect["t2Iso"].endswith("Z")
    assert "2025-12-25T22:10:00.000Z" in md
    assert "Preisbereich" in md


def test_a13_missing_focus_reference_gets_protection_hint():
    ctx = {
        "datasetId": DATASET_ID,
        "focus": {"requested": True, "active": True, "numbers": [1, 2]},
        "markdown": "# Kontext",
        "focusMarks": [{"number": 1}, {"number": 2}],
    }
    prompt = agent_chat.build_prompt("Was siehst du in #1 und #3?", ctx)
    assert "Keine Fokus-Markierung #3" in prompt
    assert "nicht auf Zeichnung ausweichen" in prompt
    assert "Keine Fokus-Markierung #1" not in prompt
    assert "#1, #2, … bezeichnen ausschließlich Fokus-Markierungen" in prompt
    # Ohne Fokus-Markierungen ist jede #N-Referenz ein fehlender Hinweis
    prompt_empty = agent_chat.build_prompt("Was ist #1?", {"datasetId": DATASET_ID, "focus": {"requested": True, "active": False}})
    assert "Keine Fokus-Markierung #1" in prompt_empty


def _make_long_fixture(tmp_path, bar_count):
    base = tmp_path
    ds = base / "site" / "datasets"
    ds.mkdir(parents=True, exist_ok=True)
    times = [1766700000000 + i * 300000 for i in range(bar_count)]
    bars = [
        {"time": t, "open": 100 + i, "high": 102 + i, "low": 99 + i, "close": 101 + i, "volume": 1000 + i}
        for i, t in enumerate(times)
    ]
    payload = {
        "meta": {"title": "Lang", "symbol": "LONG · 5m", "short": "LONG", "timeframe": "5m",
                 "intervalMs": 300000, "provider": "alpaca-stock", "bars": len(bars),
                 "from": times[0], "to": times[-1]},
        "bars": bars, "trades": [],
    }
    (ds / f"{DATASET_ID}.js").write_text(
        "// Fixture\nwindow.LUMEN_PINE = " + json.dumps(payload) + ";\n", encoding="utf-8"
    )
    state = base / "state"
    state.mkdir(parents=True, exist_ok=True)
    workspace = {
        "version": 1, "datasetId": DATASET_ID, "updatedAt": "2026-01-01T00:00:00Z",
        "drawings": {"version": 3, "drawings": []},
        "focusMarks": [
            {"id": "fm-long", "kind": "rect", "t1": times[1], "t2": times[-2], "p1": 99, "p2": 102 + bar_count - 1},
        ],
    }
    (state / f"{DATASET_ID}.json").write_text(json.dumps(workspace), encoding="utf-8")
    (state / "_global_lines.json").write_text(json.dumps({"version": 1, "lines": []}), encoding="utf-8")
    (state / "_rsi_lines.json").write_text(json.dumps({"version": 1, "lines": []}), encoding="utf-8")
    return base, times


def test_a13_default_focus_budget_keeps_208_bars_and_truncates_above_limit(tmp_path):
    assert agent_context.DEFAULT_LIMITS["focusBars"] >= 500
    assert agent_context.MAX_LIMITS["focusBars"] == 1000
    base, times = _make_long_fixture(tmp_path / "full208", 210)
    lean = agent_context.build_context(base, DATASET_ID, focus=True)
    assert lean["focusMarks"][0]["barCount"] == 208
    assert lean["focus"]["barCount"] == 208
    assert lean["focusMarks"][0]["bars"] == [] and lean["lastBars"] == []
    assert "| Zeit (UTC)" not in agent_context.render_markdown(lean)
    ctx = agent_context.build_context(base, DATASET_ID, focus=True, include=["bars"])
    mark = ctx["focusMarks"][0]
    assert mark["barCount"] == 208
    assert len(mark["bars"]) == 208
    assert ctx["focus"]["barCount"] == 208
    assert len(ctx["lastBars"]) == 208
    assert not any("gekürzt" in n and "Fokus-Bars" in n for n in ctx["notes"])
    # summary covers all 208 bars (open first close, high max, low min)
    assert mark["summary"]["high"] == 102 + 208  # bars index 1..208
    assert mark["summary"]["low"] == 99 + 1

    base2, _ = _make_long_fixture(tmp_path / "over", 600)
    ctx2 = agent_context.build_context(base2, DATASET_ID, focus=True, include=["bars"])
    assert len(ctx2["focusMarks"][0]["bars"]) == 500
    assert ctx2["focusMarks"][0]["barCount"] == 598
    assert ctx2["focus"]["barCount"] == 598
    assert len(ctx2["lastBars"]) == 500
    notes = " | ".join(ctx2["notes"])
    assert "Fokus-Bars" in notes and "gekürzt" in notes
    # Bereichs-Summary bleibt unverändert (alle 598 Bars)
    assert ctx2["focusMarks"][0]["summary"]["high"] == 102 + 598
    assert ctx2["focusMarks"][0]["summary"]["low"] == 99 + 1


def test_a13_chat_integration_missing_mark_hint_without_marks(tmp_path):
    base, _, _ = make_fixture(tmp_path, with_marks=False)
    ctx = agent_context.build_context(base, DATASET_ID, focus=True)

    def provider(dataset, focus=False):
        return {
            "datasetId": dataset,
            "markdown": agent_context.render_markdown(ctx),
            "focusMarks": ctx.get("focusMarks") or [],
            "focusNumbers": [],
            "focus": ctx.get("focus"),
            "notes": ctx.get("notes") or [],
        }

    adapter = ScriptedAdapter()
    service = agent_chat.ChatService(tmp_path / "chat-a13", adapter=adapter, context_provider=provider)
    started = service.start_message("Was siehst du in #1?", dataset=DATASET_ID, focus=True)
    wait_job(service, started["jobId"])
    prompt = adapter.requests[0]["prompt"]
    assert "Keine Fokus-Markierung #1 – nicht auf Zeichnung ausweichen" in prompt
    assert "Fokus-Markierungen sind Z1" not in prompt


def test_a14_crop_failure_falls_back_to_full_screenshot(tmp_path, monkeypatch):
    base, times, _ = make_fixture(tmp_path)
    screenshot = make_png(tmp_path)
    monkeypatch.setattr(
        agent_context, "crop_focus_screenshot",
        lambda *a, **k: {"ok": False, "error": "Zuschnitt fehlgeschlagen"},
    )
    ctx = agent_context.build_context(
        base, DATASET_ID, chart_state={"range": {"from": times[0], "to": times[-1]}},
        focus=True, screenshot_path=str(screenshot),
    )
    assert ctx["focus"]["screenshot"]["ok"] is False
    assert ctx["focus"]["screenshotFallback"] is True
    info = ctx["screenshotInfo"]
    assert info["kind"] == "full" and info["fallback"] is True
    assert info["path"] == str(screenshot.resolve())
    assert info["width"] == 200 and info["height"] == 100
    assert any("Voll-Screenshot wird als Fallback angehängt" in n for n in ctx["notes"])
    md = agent_context.render_markdown(ctx)
    assert "Voll-Screenshot als Fallback" in md

    attachment = agent_chat.prepare_attachment(ctx, None, agent_chat.MockChatAdapter())
    assert attachment["sent"] is True
    assert attachment["kind"] == "full" and attachment["fallback"] is True
    prompt = agent_chat.build_prompt("Was siehst du in #1?", {**ctx, "attachment": attachment})
    assert "Bildanhang: Vollchart" in prompt
    assert "Voll-Screenshot wird als Fallback angehängt" in prompt


def test_a14_polling_live_state_and_screenshot_feed_focus_crop(tmp_path, monkeypatch):
    import base64
    base, times, _ = make_fixture(tmp_path)
    shot = make_png(tmp_path)
    data_url = "data:image/png;base64," + base64.b64encode(shot.read_bytes()).decode("ascii")
    old_storage = serve.STORAGE
    monkeypatch.setattr(serve, "BASE", str(base))
    monkeypatch.setattr(serve, "STORAGE", storage.StorageManager(base))
    bridge = agent_bridge.AgentBridge(
        str(base), screenshot_dir=str(base / "shots"), log_path=str(base / "log.jsonl"),
    )
    monkeypatch.setattr(serve, "AGENT", bridge)
    client = bridge.register_client(dataset=DATASET_ID)
    stop = threading.Event()

    def browser_poll_loop():
        while not stop.is_set():
            for ev in bridge.next_events(client, timeout=0.1):
                if ev.get("type") != "command":
                    continue
                cmd = ev.get("command", {}).get("cmd")
                if cmd == "getState":
                    result = {"ok": True, "data": {
                        "range": {"from": times[0], "to": times[-1], "bars": 8, "count": 8},
                        "symbol": "TEST", "interval": "5m",
                    }}
                elif cmd == "screenshot":
                    result = {"ok": True, "data": data_url}
                else:
                    result = {"ok": False, "error": {"code": "UNKNOWN_COMMAND", "message": cmd}}
                bridge.deliver_result(ev.get("id"), result)

    thread = threading.Thread(target=browser_poll_loop, daemon=True)
    thread.start()
    try:
        out = serve._chat_context_provider(DATASET_ID, focus=True)
    finally:
        stop.set()
        thread.join(timeout=2)
        serve.STORAGE = old_storage
    assert out["focus"]["active"] is True
    assert out["screenshotPath"] and pathlib.Path(out["screenshotPath"]).is_file()
    info = out["screenshotInfo"]
    assert info["kind"] == "focus" and info["width"] > 0 and info["height"] > 0
    assert "Fokus-Screenshot" in out["markdown"]
