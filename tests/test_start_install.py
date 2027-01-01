"""Tests: automatische openpinescript-Installation beim Start von serve.py."""

from __future__ import annotations

import pathlib
import sys
import types

ROOT = pathlib.Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import serve  # noqa: E402


class FakeResult:
    def __init__(self, returncode=0, stderr="", stdout=""):
        self.returncode = returncode
        self.stderr = stderr
        self.stdout = stdout


def test_ensure_skips_install_when_available(monkeypatch):
    calls = []
    monkeypatch.setattr(serve, "importlib", types.SimpleNamespace(
        import_module=lambda name: types.SimpleNamespace(), invalidate_caches=lambda: None))
    monkeypatch.setattr(serve, "subprocess", types.SimpleNamespace(run=lambda *a, **k: calls.append(a)))
    logs = []
    assert serve.ensure_openpinescript(log=logs.append) is True
    assert calls == []
    assert logs == []


def test_ensure_installs_when_missing(monkeypatch):
    state = {"installed": False}
    calls = []

    def fake_import(name):
        if not state["installed"]:
            raise ModuleNotFoundError("No module named 'openpinescript'")
        return types.SimpleNamespace()

    def fake_run(cmd, **kwargs):
        calls.append(cmd)
        state["installed"] = True
        return FakeResult(0)

    monkeypatch.delenv("RHCHARTING_AUTO_INSTALL", raising=False)
    monkeypatch.setattr(serve, "importlib", types.SimpleNamespace(
        import_module=fake_import, invalidate_caches=lambda: None))
    monkeypatch.setattr(serve, "subprocess", types.SimpleNamespace(run=fake_run))
    logs = []
    assert serve.ensure_openpinescript(log=logs.append) is True
    assert calls == [[sys.executable, "-m", "pip", "install", "-q", "openpinescript"]]
    assert any("installiere" in line for line in logs)
    assert any("installiert" in line for line in logs)


def test_ensure_disabled_by_env(monkeypatch):
    def fake_import(name):
        raise ModuleNotFoundError("No module named 'openpinescript'")

    calls = []
    monkeypatch.setenv("RHCHARTING_AUTO_INSTALL", "0")
    monkeypatch.setattr(serve, "importlib", types.SimpleNamespace(
        import_module=fake_import, invalidate_caches=lambda: None))
    monkeypatch.setattr(serve, "subprocess", types.SimpleNamespace(run=lambda *a, **k: calls.append(a)))
    logs = []
    assert serve.ensure_openpinescript(log=logs.append) is False
    assert calls == []
    assert logs == []


def test_ensure_reports_install_failure(monkeypatch):
    def fake_import(name):
        raise ModuleNotFoundError("No module named 'openpinescript'")

    monkeypatch.delenv("RHCHARTING_AUTO_INSTALL", raising=False)
    monkeypatch.setattr(serve, "importlib", types.SimpleNamespace(
        import_module=fake_import, invalidate_caches=lambda: None))
    monkeypatch.setattr(serve, "subprocess", types.SimpleNamespace(
        run=lambda *a, **k: FakeResult(1, stderr="ERROR: Could not find a version\n")))
    logs = []
    assert serve.ensure_openpinescript(log=logs.append) is False
    assert any("fehlgeschlagen" in line for line in logs)
