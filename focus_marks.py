"""Gemeinsame Chart-Fokus-Markierungen (A10).

Pin- und Rechteck-Markierungen werden pro Datensatz im Workspace-State
gespeichert, validiert und für Kontext/API bereitgestellt. Reine Hilfsfunktionen
ohne IO, damit sie sowohl in serve.py als auch in agent_context.py nutzbar sind.
"""

from __future__ import annotations

import math
import uuid

MAX_FOCUS_MARKS = 100
MAX_NOTE_CHARS = 500
MAX_ID_CHARS = 64


class FocusMarkError(Exception):
    def __init__(self, code, message, status=400):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status


def _finite(value):
    try:
        if isinstance(value, bool):
            return None
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if math.isfinite(number) else None


def _time(value):
    number = _finite(value)
    if number is None or number <= 0:
        return None
    return int(round(number))


def _text(value):
    if value is None:
        return ""
    if not isinstance(value, str):
        return None
    return value.strip()[:MAX_NOTE_CHARS]


def _ident(value, fallback):
    text = str(value).strip() if value is not None else ""
    text = text[:MAX_ID_CHARS]
    return text or fallback


def clean_mark(raw, fallback_id="fm-1"):
    """Normalisiert eine einzelne Markierung; None bei ungültigen Daten."""
    if not isinstance(raw, dict):
        return None
    kind = str(raw.get("kind") or "").strip().lower()
    if not kind:
        if "t1" in raw or "t2" in raw or "p1" in raw or "p2" in raw:
            kind = "rect"
        elif "time" in raw or "price" in raw:
            kind = "pin"
    note = _text(raw.get("note"))
    if note is None:
        note = ""
    if kind == "pin":
        time = _time(raw.get("time"))
        price = _finite(raw.get("price"))
        if time is None or price is None:
            return None
        return {
            "id": _ident(raw.get("id"), fallback_id),
            "kind": "pin",
            "time": time,
            "price": round(price, 6),
            "note": note,
        }
    if kind == "rect":
        t1 = _time(raw.get("t1"))
        t2 = _time(raw.get("t2"))
        p1 = _finite(raw.get("p1"))
        p2 = _finite(raw.get("p2"))
        if t1 is None or t2 is None or p1 is None or p2 is None:
            return None
        return {
            "id": _ident(raw.get("id"), fallback_id),
            "kind": "rect",
            "t1": min(t1, t2),
            "t2": max(t1, t2),
            "p1": round(min(p1, p2), 6),
            "p2": round(max(p1, p2), 6),
            "note": note,
        }
    return None


def clean_focus_marks(raw):
    """Sanitized eine Liste von Markierungen (rückwärtskompatibel, deterministisch)."""
    if not isinstance(raw, list):
        return []
    out = []
    seen = set()
    for item in raw[:MAX_FOCUS_MARKS]:
        fallback = f"fm-{len(out) + 1}"
        mark = clean_mark(item, fallback)
        if mark is None:
            continue
        ident = mark["id"]
        if ident in seen:
            base = ident[: MAX_ID_CHARS - 4]
            n = len(out) + 1
            ident = f"{base}-{n}"
            while ident in seen:
                n += 1
                ident = f"{base}-{n}"
            mark["id"] = ident
        seen.add(ident)
        out.append(mark)
    return out


def validate_new_mark(raw):
    """Strikte Validierung für neue Markierungen (API/CLI)."""
    if not isinstance(raw, dict):
        raise FocusMarkError("VALIDATION", "Markierung muss ein JSON-Objekt sein", 400)
    kind = str(raw.get("kind") or "").strip().lower()
    if not kind:
        kind = "rect" if any(k in raw for k in ("t1", "t2", "p1", "p2")) else "pin"
    data = dict(raw)
    data["kind"] = kind
    had_id = isinstance(data.get("id"), str) and bool(data.get("id").strip())
    if not had_id:
        data.pop("id", None)
    mark = clean_mark(data, fallback_id="__new__")
    if mark is None:
        raise FocusMarkError(
            "VALIDATION",
            "Ungültige Fokus-Markierung: pin braucht time>0 und price; "
            "rect braucht t1/t2>0 und p1/p2",
            400,
        )
    if not had_id:
        mark.pop("id", None)
    return mark


def add_focus_mark(marks, raw):
    """Fügt eine validierte Markierung hinzu und liefert (Liste, neue Markierung)."""
    current = clean_focus_marks(marks)
    if len(current) >= MAX_FOCUS_MARKS:
        raise FocusMarkError("VALIDATION", f"Maximal {MAX_FOCUS_MARKS} Fokus-Markierungen pro Datensatz", 400)
    mark = validate_new_mark(raw)
    seen = {m["id"] for m in current}
    if not mark.get("id"):
        ident = f"fm-{uuid.uuid4().hex[:10]}"
        while ident in seen:
            ident = f"fm-{uuid.uuid4().hex[:10]}"
        mark["id"] = ident
    elif mark["id"] in seen:
        raise FocusMarkError("VALIDATION", "Markierungs-ID existiert bereits", 409)
    current.append(mark)
    return current, mark


def remove_focus_mark(marks, mark_id):
    current = clean_focus_marks(marks)
    ident = str(mark_id or "").strip()
    if not ident:
        raise FocusMarkError("VALIDATION", "id fehlt", 400)
    if not any(m["id"] == ident for m in current):
        raise FocusMarkError("NOT_FOUND", "Fokus-Markierung nicht gefunden", 404)
    return [m for m in current if m["id"] != ident]
