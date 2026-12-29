#!/usr/bin/env python3
"""Alpaca Market Data Client für Kursalarme (A25).

Nutzt ausschließlich die Alpaca Market Data API **v2** für US-Aktien mit
konfigurierbarem Feed (Standard ``iex``):

  GET /v2/stocks/{symbol}/snapshot?feed=iex
  GET /v2/stocks/{symbol}/bars?timeframe=...&feed=iex

Keys kommen aus ``fetch_data.get_alpaca_keys()`` (ENV, lokale .env-Dateien).
Fehlermeldungen enthalten niemals Keys oder Header.
"""

from __future__ import annotations

import json
import socket
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

from fetch_data import get_alpaca_keys

DEFAULT_API_BASE = "https://data.alpaca.markets"
UA = {"User-Agent": "RHCharting-Alerts/1.0"}

# Alarm-Timeframe -> Alpaca-v2-Timeframe und Dauer in Sekunden.
TIMEFRAME_MAP = {
    "5m": ("5Min", 300),
    "15m": ("15Min", 900),
    "1h": ("1Hour", 3600),
    "4h": ("4Hour", 14400),
    "1d": ("1Day", 86400),
    "1w": ("1Week", 604800),
}
ALERT_TIMEFRAMES = tuple(TIMEFRAME_MAP)


class AlpacaError(Exception):
    """Normalisierter Alpaca-/Netzwerkfehler."""

    def __init__(self, code, message, *, status=None, retryable=False):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status
        self.retryable = bool(retryable)


def parse_ts(value):
    """Wandelt ISO-Zeit oder Epoch (s/ms) in UTC-Sekunden (float) um."""
    if isinstance(value, bool) or value is None:
        raise ValueError("ungültiger Zeitstempel")
    if isinstance(value, (int, float)):
        number = float(value)
        return number / 1000.0 if number > 1e11 else number
    text = str(value).strip()
    if not text:
        raise ValueError("ungültiger Zeitstempel")
    if text.replace(".", "", 1).lstrip("-").isdigit():
        number = float(text)
        return number / 1000.0 if number > 1e11 else number
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    dt = datetime.fromisoformat(text)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.timestamp()


def iso_ts(seconds):
    return datetime.fromtimestamp(float(seconds), tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def normalize_bar(row):
    """Normalisiert einen Alpaca-Bar in das Alarm-Barformat."""
    if not isinstance(row, dict):
        raise AlpacaError("BAD_RESPONSE", "Ungültiges Bar-Format von Alpaca")
    try:
        ts = parse_ts(row.get("t", row.get("time")))
        bar = {
            "t": int(round(ts * 1000)),
            "ts": ts,
            "time": iso_ts(ts),
            "open": float(row.get("o", row.get("open"))),
            "high": float(row.get("h", row.get("high"))),
            "low": float(row.get("l", row.get("low"))),
            "close": float(row.get("c", row.get("close"))),
            "volume": float(row.get("v", row.get("volume")) or 0.0),
        }
    except (TypeError, ValueError) as exc:
        raise AlpacaError("BAD_RESPONSE", f"Ungültiger Bar von Alpaca: {exc}") from exc
    return bar


class AlpacaClient:
    """Kleiner HTTP-Client mit injizierbaren Keys/API-Basis für Tests."""

    def __init__(self, *, api_base=None, keys=None, timeout=15.0, now=None):
        self.api_base = (api_base or DEFAULT_API_BASE).rstrip("/")
        self._keys = keys
        self.timeout = float(timeout)
        self._now = now or time.time

    def _credentials(self):
        key, secret = self._keys if self._keys is not None else get_alpaca_keys()
        if not key or not secret:
            raise AlpacaError(
                "MISSING_KEYS",
                "Alpaca-API-Keys fehlen (APCA_API_KEY_ID / APCA_API_SECRET_KEY). "
                "Kurse können nicht geprüft werden.",
                retryable=False,
            )
        return key, secret

    def _get_json(self, path, params):
        key, secret = self._credentials()
        url = f"{self.api_base}{path}"
        if params:
            url += "?" + urllib.parse.urlencode(params)
        req = urllib.request.Request(
            url,
            headers={
                **UA,
                "Accept": "application/json",
                "APCA-API-KEY-ID": key,
                "APCA-API-SECRET-KEY": secret,
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                raw = resp.read()
        except urllib.error.HTTPError as exc:
            status = int(exc.code)
            try:
                body = exc.read(300).decode("utf-8", "replace")
            except Exception:
                body = ""
            detail = _short_error_body(body)
            if status == 429:
                raise AlpacaError(
                    "RATE_LIMITED",
                    "Alpaca-Rate-Limit erreicht (HTTP 429).",
                    status=status,
                    retryable=True,
                ) from exc
            if status == 404:
                raise AlpacaError(
                    "UNKNOWN_SYMBOL",
                    f"Symbol bei Alpaca nicht gefunden (HTTP 404){(': ' + detail) if detail else ''}",
                    status=status,
                    retryable=False,
                ) from exc
            if status >= 500:
                raise AlpacaError(
                    "API_ERROR",
                    f"Alpaca-Serverfehler (HTTP {status}){(': ' + detail) if detail else ''}",
                    status=status,
                    retryable=True,
                ) from exc
            raise AlpacaError(
                "API_ERROR",
                f"Alpaca-API-Fehler (HTTP {status}){(': ' + detail) if detail else ''}",
                status=status,
                retryable=False,
            ) from exc
        except (socket.timeout, TimeoutError) as exc:
            raise AlpacaError(
                "NETWORK",
                "Zeitüberschreitung beim Abruf von Alpaca.",
                retryable=True,
            ) from exc
        except urllib.error.URLError as exc:
            reason = getattr(exc, "reason", exc)
            if isinstance(reason, (socket.timeout, TimeoutError)):
                message = "Zeitüberschreitung beim Abruf von Alpaca."
            else:
                message = f"Netzwerkfehler beim Abruf von Alpaca: {reason}"
            raise AlpacaError("NETWORK", message, retryable=True) from exc
        except OSError as exc:
            raise AlpacaError("NETWORK", f"Netzwerkfehler beim Abruf von Alpaca: {exc}",
                              retryable=True) from exc
        try:
            return json.loads(raw.decode("utf-8"))
        except (ValueError, UnicodeDecodeError) as exc:
            raise AlpacaError("BAD_RESPONSE", "Ungültige JSON-Antwort von Alpaca.") from exc

    def snapshot(self, symbol, feed="iex"):
        """Liefert den aktuellen Kurs (Latest Trade bzw. Latest Bar) als Dict."""
        path = f"/v2/stocks/{urllib.parse.quote(symbol)}/snapshot"
        data = self._get_json(path, {"feed": feed})
        if not isinstance(data, dict):
            raise AlpacaError("BAD_RESPONSE", "Ungültige Snapshot-Antwort von Alpaca.")
        trade = data.get("latestTrade") if isinstance(data.get("latestTrade"), dict) else None
        bar = data.get("latestBar") if isinstance(data.get("latestBar"), dict) else None
        daily = data.get("dailyBar") if isinstance(data.get("dailyBar"), dict) else None
        source = trade or bar or daily
        if not source:
            raise AlpacaError("NO_DATA", f"Keine aktuellen Kursdaten für {symbol} (Feed {feed}).")
        try:
            price = float(source.get("p", source.get("c")))
            ts = parse_ts(source.get("t"))
        except (TypeError, ValueError) as exc:
            raise AlpacaError("BAD_RESPONSE", f"Ungültige Kursdaten für {symbol}.") from exc
        if price <= 0:
            raise AlpacaError("NO_DATA", f"Kein gültiger Kurs für {symbol} (Feed {feed}).")
        return {
            "symbol": symbol,
            "price": price,
            "ts": ts,
            "time": iso_ts(ts),
            "feed": feed,
            "source": "latestTrade" if trade else ("latestBar" if bar else "dailyBar"),
        }

    def bars(self, symbol, timeframe, feed="iex", limit=300, now=None):
        """Liefert ausschließlich abgeschlossene Bars (kein Lookahead)."""
        if timeframe not in TIMEFRAME_MAP:
            raise AlpacaError("BAD_REQUEST", f"Unbekannter Timeframe: {timeframe}")
        alpaca_tf, interval_s = TIMEFRAME_MAP[timeframe]
        clock = float(now if now is not None else self._now())
        need = max(2, int(limit))
        want = min(1000, max(need + 5, 20))
        lookback_s = interval_s * max(need, 50) * 3 + 8 * 86400
        start = datetime.fromtimestamp(clock - lookback_s, tz=timezone.utc)
        params = {
            "timeframe": alpaca_tf,
            "feed": feed,
            "limit": want,
            "sort": "asc",
            "start": start.strftime("%Y-%m-%dT%H:%M:%SZ"),
        }
        path = f"/v2/stocks/{urllib.parse.quote(symbol)}/bars"
        rows = []
        page_token = None
        for _ in range(3):
            query = dict(params)
            if page_token:
                query["page_token"] = page_token
            data = self._get_json(path, query)
            if not isinstance(data, dict):
                raise AlpacaError("BAD_RESPONSE", "Ungültige Bars-Antwort von Alpaca.")
            page = data.get("bars")
            if page is None:
                page = []
            if not isinstance(page, list):
                raise AlpacaError("BAD_RESPONSE", "Ungültige Bars-Antwort von Alpaca.")
            rows.extend(page)
            page_token = data.get("next_page_token")
            if not page_token or len(rows) >= need + 2:
                break
        bars = []
        for row in rows:
            bar = normalize_bar(row)
            # Bar ist abgeschlossen, wenn sein Zeitfenster vollständig vor "jetzt" liegt.
            if bar["ts"] + interval_s > clock + 1e-6:
                continue
            bars.append(bar)
        bars.sort(key=lambda b: b["ts"])
        # Doppelte Zeitstempel (Seitenüberlappung) entfernen.
        dedup = []
        seen = set()
        for bar in bars:
            if bar["ts"] in seen:
                continue
            seen.add(bar["ts"])
            dedup.append(bar)
        return dedup[-need:] if need else dedup


def _short_error_body(raw):
    text = " ".join(str(raw or "").split())
    if not text:
        return ""
    # Keys stehen nie im Body; Begrenzung hält Fehlermeldungen kompakt.
    return text[:160]
