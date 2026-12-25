#!/usr/bin/env python3
"""Statischer Server für Lumen × OpenPineScript + Persistenz der Chart-Zeichnungen/Signale.

Zeichnungen werden unter /api/drawings/<dataset-id> als JSON gespeichert:
  ANNOTATIONS_DIR (Env)  -> wenn gesetzt
  /content/drive/MyDrive/lumen_pine/annotations -> wenn Drive gemountet ist
  /content/lumen_pine/annotations               -> sonst (nur bis Runtime-Reset)
"""
import functools
import http.server
import json
import os
import re
import socketserver
from datetime import datetime, timezone

PORT = int(os.environ.get("LUMEN_PINE_PORT", "8765"))
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "site")


def annotations_dir():
    if os.environ.get("ANNOTATIONS_DIR"):
        return os.environ["ANNOTATIONS_DIR"]
    drive = "/content/drive/MyDrive/lumen_pine/annotations"
    if os.path.isdir("/content/drive/MyDrive"):
        return drive
    return os.path.join(os.path.dirname(os.path.abspath(__file__)), "annotations")


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".mjs": "text/javascript",
        ".js": "text/javascript",
        ".wasm": "application/wasm",
        ".json": "application/json",
    }

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *args):
        pass

    def _json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _id(self, path):
        m = re.fullmatch(r"/api/drawings/([a-zA-Z0-9_-]{1,120})", path)
        return m.group(1) if m else None

    def _file(self, ident):
        d = annotations_dir()
        os.makedirs(d, exist_ok=True)
        return os.path.join(d, ident + ".json")

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        if path == "/api/drawings":
            d = annotations_dir()
            items = []
            if os.path.isdir(d):
                for f in sorted(os.listdir(d)):
                    if not f.endswith(".json"):
                        continue
                    p = os.path.join(d, f)
                    try:
                        data = json.load(open(p, encoding="utf-8"))
                        items.append({"id": f[:-5], "count": len(data.get("drawings", [])),
                                      "savedAt": datetime.fromtimestamp(os.path.getmtime(p), tz=timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
                                      "dir": d})
                    except Exception:
                        pass
            return self._json(200, {"dir": d, "items": items})
        ident = self._id(path)
        if ident:
            p = self._file(ident)
            if not os.path.exists(p):
                return self._json(200, {"version": 3, "drawings": []})
            try:
                return self._json(200, json.load(open(p, encoding="utf-8")))
            except Exception as e:
                return self._json(500, {"ok": False, "error": str(e)})
        return super().do_GET()

    def do_POST(self):
        path = self.path.split("?", 1)[0]
        ident = self._id(path)
        if not ident:
            return self._json(404, {"ok": False, "error": "unknown endpoint"})
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            return self._json(400, {"ok": False, "error": "bad Content-Length"})
        if length <= 0 or length > 2 * 1024 * 1024:
            return self._json(413, {"ok": False, "error": "empty or too large (>2 MB)"})
        try:
            data = json.loads(self.rfile.read(length))
            if not isinstance(data, dict) or not isinstance(data.get("drawings"), list):
                return self._json(400, {"ok": False, "error": "expected {version:3, drawings:[...]}"})
            data.setdefault("version", 3)
            p = self._file(ident)
            tmp = p + ".tmp"
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(data, f, ensure_ascii=False)
            os.replace(tmp, p)
            return self._json(200, {"ok": True, "count": len(data["drawings"]),
                                    "dataset": ident, "dir": annotations_dir()})
        except Exception as e:
            return self._json(500, {"ok": False, "error": str(e)})


if __name__ == "__main__":
    socketserver.ThreadingTCPServer.allow_reuse_address = True
    with socketserver.ThreadingTCPServer(("0.0.0.0", PORT), functools.partial(Handler, directory=ROOT)) as httpd:
        print(f"serving {ROOT} on 0.0.0.0:{PORT} | annotations -> {annotations_dir()}", flush=True)
        httpd.serve_forever()
