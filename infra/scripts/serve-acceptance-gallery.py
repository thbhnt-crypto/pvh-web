"""Lightweight localhost Byte-Range (HTTP 206) server for docs/acceptance/2026-11-28/gallery.html.
Used by the 1-click acceptance launcher when Vite (:5173) is not running so all 22 .webm videos seek smoothly.
"""
from __future__ import annotations

import http.server
import mimetypes
import os
import re
import socketserver
import sys
import urllib.parse
from pathlib import Path

mimetypes.add_type("video/webm", ".webm")
mimetypes.add_type("video/mp4", ".mp4")
mimetypes.add_type("text/markdown; charset=utf-8", ".md")
mimetypes.add_type("application/json; charset=utf-8", ".json")


class RangeHandler(http.server.SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format: str, *args) -> None:  # noqa: A002
        return

    def _resolve_file(self) -> Path | None:
        raw_path = urllib.parse.urlsplit(self.path).path
        if raw_path in ("", "/", "/nghiem-thu", "/nghiem-thu/"):
            raw_path = "/gallery.html"
        elif raw_path.startswith("/nghiem-thu/"):
            raw_path = raw_path[len("/nghiem-thu"):]
        rel = urllib.parse.unquote(raw_path).lstrip("/")
        root = Path(self.directory).resolve()
        target = (root / rel).resolve()
        if not str(target).startswith(str(root) + os.sep) and target != root:
            return None
        if target.is_file():
            return target
        return None

    def _serve(self, send_body: bool) -> None:
        target = self._resolve_file()
        if target is None:
            self.send_error(404, "Not Found")
            return
        size = target.stat().st_size
        ctype, _ = mimetypes.guess_type(str(target))
        if not ctype:
            ctype = "application/octet-stream"
        if ctype.startswith("text/") and "charset=" not in ctype:
            ctype += "; charset=utf-8"

        range_hdr = self.headers.get("Range")
        start, end = 0, size - 1
        status = 200
        if range_hdr:
            m = re.match(r"^bytes=(\d*)-(\d*)$", range_hdr.strip())
            if m:
                s_str, e_str = m.groups()
                if s_str:
                    start = int(s_str)
                    end = int(e_str) if e_str else size - 1
                elif e_str:
                    suffix = int(e_str)
                    start = max(0, size - suffix)
                    end = size - 1
                if start >= size or start > end:
                    self.send_response(416)
                    self.send_header("Content-Range", f"bytes */{size}")
                    self.send_header("Content-Length", "0")
                    self.end_headers()
                    return
                end = min(end, size - 1)
                status = 206

        length = max(0, end - start + 1) if size > 0 else 0
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Cache-Control", "no-cache")
        if status == 206:
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("Content-Length", str(length))
        self.end_headers()

        if send_body and length > 0:
            with target.open("rb") as fh:
                fh.seek(start)
                remaining = length
                while remaining > 0:
                    chunk = fh.read(min(256 * 1024, remaining))
                    if not chunk:
                        break
                    try:
                        self.wfile.write(chunk)
                    except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                        break
                    remaining -= len(chunk)

    def do_HEAD(self) -> None:
        self._serve(send_body=False)

    def do_GET(self) -> None:
        self._serve(send_body=True)


class ThreadingHTTPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def main() -> int:
    directory = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path.cwd()
    port = int(sys.argv[2]) if len(sys.argv) > 2 else 8099

    def handler(*args, **kwargs):
        return RangeHandler(*args, directory=str(directory), **kwargs)

    with ThreadingHTTPServer(("127.0.0.1", port), handler) as httpd:
        httpd.serve_forever()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
