#!/usr/bin/env python3
"""FreelanceMate AI — Local Python + SQLite server (zero external dependencies)."""
from __future__ import annotations

import json
import mimetypes
import os
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

from backend.app.api import handle_api
from backend.app.db import DB_PATH, get_conn, init_db
from backend.app.seed import ensure_default_settings, is_database_empty, seed_demo_data

BASE_DIR = Path(__file__).resolve().parent
PUBLIC_DIR = BASE_DIR / "frontend"
HOST = os.environ.get("HOST", "127.0.0.1")
PORT = int(os.environ.get("PORT", "8080"))

mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("text/css", ".css")
mimetypes.add_type("image/jpeg", ".jpg")
mimetypes.add_type("image/svg+xml", ".svg")


class FreelanceMateHandler(BaseHTTPRequestHandler):
    def log_message(self, format: str, *args) -> None:
        if os.environ.get("QUIET"):
            return
        sys.stderr.write(f"[FreelanceMate] {self.address_string()} - {format % args}\n")

    def _send_json(self, status: int, payload, extra_headers=None) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        if extra_headers:
            for k, v in extra_headers.items():
                self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def _dispatch_api(self, method: str) -> None:
        parsed = urlparse(self.path)
        body = {}
        if method in ("POST", "PUT", "PATCH"):
            length = int(self.headers.get("Content-Length", "0") or 0)
            if length > 0:
                raw = self.rfile.read(length).decode("utf-8")
                try:
                    body = json.loads(raw) if raw.strip() else {}
                except json.JSONDecodeError:
                    return self._send_json(400, {"error": "Invalid JSON body."})

        status, payload, extra_headers = handle_api(method, parsed.path, parsed.query, body)
        if extra_headers and extra_headers.get("Content-Type", "").startswith("text/csv"):
            data = payload.encode("utf-8")
            self.send_response(status)
            for k, v in extra_headers.items():
                self.send_header(k, v)
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        if extra_headers and extra_headers.get("Content-Disposition"):
            data = payload.encode("utf-8")
            self.send_response(status)
            for k, v in extra_headers.items():
                self.send_header(k, v)
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        self._send_json(status, payload, extra_headers)

    def _serve_static(self) -> None:
        parsed = urlparse(self.path)
        rel = parsed.path.lstrip("/")
        if not rel or rel == "/":
            rel = "index.html"
        target = (PUBLIC_DIR / rel).resolve()
        try:
            target.relative_to(PUBLIC_DIR.resolve())
        except ValueError:
            return self._send_json(403, {"error": "Forbidden"})
        if not target.is_file():
            # SPA fallback
            target = PUBLIC_DIR / "index.html"
        mime, _ = mimetypes.guess_type(str(target))
        content = target.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", mime or "application/octet-stream")
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(content)

    def do_GET(self) -> None:
        if self.path.startswith("/api/") or self.path == "/health":
            return self._dispatch_api("GET")
        return self._serve_static()

    def do_POST(self) -> None:
        if self.path.startswith("/api/"):
            return self._dispatch_api("POST")
        return self._send_json(405, {"error": "Method not allowed"})

    def do_PUT(self) -> None:
        if self.path.startswith("/api/"):
            return self._dispatch_api("PUT")
        return self._send_json(405, {"error": "Method not allowed"})

    def do_PATCH(self) -> None:
        if self.path.startswith("/api/"):
            return self._dispatch_api("PATCH")
        return self._send_json(405, {"error": "Method not allowed"})

    def do_DELETE(self) -> None:
        if self.path.startswith("/api/"):
            return self._dispatch_api("DELETE")
        return self._send_json(405, {"error": "Method not allowed"})


def bootstrap() -> None:
    init_db()
    conn = get_conn()
    try:
        ensure_default_settings(conn)
        if is_database_empty(conn) and os.environ.get("NO_SEED") != "1":
            seed_demo_data(conn)
    finally:
        conn.close()


def main() -> None:
    bootstrap()
    server = ThreadingHTTPServer((HOST, PORT), FreelanceMateHandler)
    print(f"FreelanceMate AI running at http://{HOST}:{PORT}")
    print(f"SQLite database: {DB_PATH}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down...")
        server.server_close()


if __name__ == "__main__":
    main()
