#!/usr/bin/env python3
"""Datei-API für Pine-Studio (A22): Pine-Skripte unter ``pine/`` listen,
lesen und sicher speichern.

Zugriff ist strikt auf reguläre ``.pine``-Dateien direkt unter ``pine/`` mit
Slug-Namen begrenzt. Pfad-Traversal, Unterordner, Symlinks, andere Endungen
und Secrets außerhalb von ``pine/`` werden abgelehnt.
"""

from __future__ import annotations

import os
import re
from datetime import datetime, timezone
from pathlib import Path

import pine_loop

SLUG_RE = re.compile(r"^[a-z0-9][a-z0-9_-]{0,63}$")
EXTENSION = ".pine"
MAX_FILE_BYTES = 256 * 1024
_HINT_LIMIT = 64 * 1024
_KIND_RE = re.compile(r"\b(strategy|indicator)\s*\(\s*([\"'])(.*?)\2")
_COMMENT_RE = re.compile(r"^\s*//\s*(.+?)\s*$")


class PineFileError(Exception):
    def __init__(self, code, message, status=400):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status


def _utc_iso(timestamp):
    return datetime.fromtimestamp(timestamp, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def normalize_name(name):
    """Validiert einen Pine-Slug (optional mit ``.pine``) und gibt ihn ohne Endung zurück."""
    if not isinstance(name, str):
        raise PineFileError("VALIDATION", "Dateiname fehlt oder ist kein Text", 400)
    raw = name.strip()
    if raw.endswith(EXTENSION):
        raw = raw[: -len(EXTENSION)]
    if not raw or not SLUG_RE.match(raw):
        raise PineFileError(
            "VALIDATION",
            "Name muss ein Slug sein (a-z, 0-9, _ und -, beginnend mit a-z/0-9, max. 64 Zeichen)",
            400,
        )
    return raw


def _pine_dir(base_dir):
    return Path(base_dir) / "pine"


def _checked_pine_dir(base_dir, create=False):
    pine_dir = _pine_dir(base_dir)
    if pine_dir.is_symlink():
        raise PineFileError("VALIDATION", "pine/ darf kein Symlink sein", 400)
    if create:
        try:
            pine_dir.mkdir(parents=True, exist_ok=True)
        except OSError as exc:
            raise PineFileError("WRITE_ERROR", f"pine/ konnte nicht angelegt werden: {exc}", 500) from exc
    try:
        resolved = pine_dir.resolve()
    except OSError as exc:
        raise PineFileError("VALIDATION", f"pine/ nicht auflösbar: {exc}", 400) from exc
    if pine_dir.exists() and not pine_dir.is_dir():
        raise PineFileError("VALIDATION", "pine/ ist kein Verzeichnis", 400)
    return pine_dir, resolved


def _file_path(base_dir, name, *, create_dir=False):
    slug = normalize_name(name)
    pine_dir, resolved_dir = _checked_pine_dir(base_dir, create=create_dir)
    candidate = pine_dir / f"{slug}{EXTENSION}"
    if candidate.is_symlink():
        raise PineFileError("VALIDATION", "Symlinks sind in pine/ nicht erlaubt", 400)
    try:
        resolved = candidate.resolve()
    except OSError as exc:
        raise PineFileError("VALIDATION", f"Dateipfad nicht auflösbar: {exc}", 400) from exc
    if resolved.parent != resolved_dir:
        raise PineFileError("VALIDATION", "Datei muss direkt unter pine/ liegen", 400)
    return slug, candidate


def _describe(path, slug):
    try:
        stat = path.stat()
    except OSError:
        return None
    if not path.is_file() or path.is_symlink():
        return None
    kind = "script"
    title = None
    try:
        with path.open("rb") as handle:
            raw = handle.read(_HINT_LIMIT)
        text = raw.decode("utf-8", errors="ignore")
        match = _KIND_RE.search(text)
        if match:
            kind = match.group(1)
            title = match.group(3).strip()[:160] or None
        else:
            for line in text.splitlines():
                comment = _COMMENT_RE.match(line)
                if comment:
                    title = comment.group(1)[:160]
                    break
    except OSError:
        pass
    return {
        "name": slug,
        "fileName": f"{slug}{EXTENSION}",
        "path": f"pine/{slug}{EXTENSION}",
        "size": stat.st_size,
        "modified": _utc_iso(stat.st_mtime),
        "modifiedMs": int(stat.st_mtime * 1000),
        "kind": kind,
        "title": title,
    }


def list_files(base_dir):
    """Listet gültige ``pine/*.pine``-Dateien (ohne Symlinks/Unterordner)."""
    pine_dir, resolved_dir = _checked_pine_dir(base_dir)
    if not pine_dir.exists():
        return []
    files = []
    try:
        entries = list(pine_dir.iterdir())
    except OSError as exc:
        raise PineFileError("READ_ERROR", f"pine/ konnte nicht gelesen werden: {exc}", 500) from exc
    for entry in entries:
        if entry.suffix != EXTENSION:
            continue
        slug = entry.stem
        if not SLUG_RE.match(slug):
            continue
        if entry.is_symlink():
            continue
        try:
            if entry.resolve().parent != resolved_dir:
                continue
        except OSError:
            continue
        info = _describe(entry, slug)
        if info is not None:
            files.append(info)
    files.sort(key=lambda item: item["name"])
    return files


def read_file(base_dir, name):
    slug, path = _file_path(base_dir, name)
    if not path.exists():
        raise PineFileError("NOT_FOUND", f"Pine-Datei nicht gefunden: {slug}{EXTENSION}", 404)
    if path.is_dir():
        raise PineFileError("NOT_FOUND", f"Pine-Datei nicht gefunden: {slug}{EXTENSION}", 404)
    try:
        stat = path.stat()
    except OSError as exc:
        raise PineFileError("READ_ERROR", f"Pine-Datei nicht lesbar: {exc}", 500) from exc
    if stat.st_size > MAX_FILE_BYTES:
        raise PineFileError(
            "TOO_LARGE",
            f"Pine-Datei ist zu groß (max. {MAX_FILE_BYTES // 1024} KiB)",
            413,
        )
    try:
        raw = path.read_bytes()
    except OSError as exc:
        raise PineFileError("READ_ERROR", f"Pine-Datei nicht lesbar: {exc}", 500) from exc
    if len(raw) > MAX_FILE_BYTES:
        raise PineFileError(
            "TOO_LARGE",
            f"Pine-Datei ist zu groß (max. {MAX_FILE_BYTES // 1024} KiB)",
            413,
        )
    try:
        source = raw.decode("utf-8")
    except UnicodeDecodeError as exc:
        raise PineFileError("VALIDATION", "Pine-Datei ist kein gültiges UTF-8", 400) from exc
    info = _describe(path, slug) or {
        "name": slug,
        "fileName": f"{slug}{EXTENSION}",
        "path": f"pine/{slug}{EXTENSION}",
        "size": len(raw),
        "modified": _utc_iso(stat.st_mtime),
        "modifiedMs": int(stat.st_mtime * 1000),
        "kind": "script",
        "title": None,
    }
    info = dict(info)
    info["source"] = source
    return info


def save_file(base_dir, name, source):
    slug, path = _file_path(base_dir, name, create_dir=True)
    if not isinstance(source, str):
        raise PineFileError("VALIDATION", "source muss ein Text sein", 400)
    try:
        raw = source.encode("utf-8")
    except UnicodeEncodeError as exc:
        raise PineFileError("VALIDATION", "source ist kein gültiges UTF-8", 400) from exc
    if len(raw) > MAX_FILE_BYTES:
        raise PineFileError(
            "TOO_LARGE",
            f"Pine-Quelle ist zu groß (max. {MAX_FILE_BYTES // 1024} KiB)",
            413,
        )
    if path.is_symlink():
        raise PineFileError("VALIDATION", "Symlinks sind in pine/ nicht erlaubt", 400)
    if path.exists() and not path.is_file():
        raise PineFileError("VALIDATION", f"Ziel ist keine reguläre Datei: {slug}{EXTENSION}", 400)
    created = not path.exists()
    try:
        pine_loop._write_text_atomic(path, source)
    except OSError as exc:
        raise PineFileError("WRITE_ERROR", f"Pine-Datei konnte nicht gespeichert werden: {exc}", 500) from exc
    info = _describe(path, slug) or {
        "name": slug,
        "fileName": f"{slug}{EXTENSION}",
        "path": f"pine/{slug}{EXTENSION}",
        "size": len(raw),
        "modified": _utc_iso(os.path.getmtime(path)),
        "modifiedMs": int(os.path.getmtime(path) * 1000),
        "kind": "script",
        "title": None,
    }
    info = dict(info)
    info.update({"ok": True, "created": created, "size": len(raw)})
    return info
