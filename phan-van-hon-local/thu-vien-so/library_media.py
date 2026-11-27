"""Cache verified public book and news media for reliable repeat reads."""
import hashlib
import json
import re
import secrets
import threading
from pathlib import Path
from urllib.parse import urljoin, urlsplit

import requests
import library_backend as library
import news_source as news

CACHE = library.ROOT / "data" / "media-cache"
CACHE.mkdir(exist_ok=True)
LIMIT = 140_000_000
MAX_FILE = 8_000_000
GUARD = threading.Lock()
LOCKS = {}


def allowed(url):
    try:
        address = urlsplit(url)
        if address.scheme != "https" or address.port or address.username or address.password:
            return False
        if address.hostname in library.HOSTS:
            return address.path.startswith("/wp-content/uploads/") and bool(re.search(r"\.(?:jpe?g|png|webp|gif|avif|mp3|m4a|ogg|wav)$", address.path, re.I))
        official = address.hostname in news.HOSTS or (address.hostname or "").endswith(".hcm.edu.vn") or address.hostname == "filethpt.hcm.shieldix.app"
        return official and bool(re.search(r"\.(?:jpe?g|png|webp|gif)$", address.path, re.I))
    except (ValueError, TypeError):
        return False


def valid_type(data, content_type):
    signatures = (
        ("image/jpeg", data.startswith(b"\xff\xd8")),
        ("image/png", data.startswith(b"\x89PNG\r\n\x1a\n")),
        ("image/gif", data.startswith((b"GIF87a", b"GIF89a"))),
        ("image/webp", data.startswith(b"RIFF") and data[8:12] == b"WEBP"),
        ("audio/ogg", data.startswith(b"OggS")),
        ("audio/wav", data.startswith(b"RIFF") and data[8:12] == b"WAVE"),
        ("audio/mpeg", data.startswith(b"ID3") or (len(data) > 1 and data[0] == 255 and data[1] & 224 == 224)),
        ("audio/mp4", len(data) > 12 and data[4:8] == b"ftyp"),
    )
    for kind, matches in signatures:
        if matches:
            return kind
    if content_type == "image/avif" and len(data) > 12 and data[4:8] == b"ftyp":
        return content_type
    raise library.LibraryError("Nguồn trả tệp ảnh hoặc âm thanh không hợp lệ.", 503)


def fetch(url):
    if not allowed(url):
        raise library.LibraryError("Tài nguyên không hợp lệ.", 400)
    for _ in range(3):
        headers = {"Accept": "image/*,audio/*;q=0.9,*/*;q=0.1"}
        if urlsplit(url).hostname not in library.HOSTS:
            headers["User-Agent"] = news.UA
        with requests.get(url, timeout=(4, 9), allow_redirects=False, stream=True,
                          headers=headers) as response:
            if response.status_code in (301, 302, 303, 307, 308):
                destination = urljoin(url, response.headers.get("Location", ""))
                if not allowed(destination) or urlsplit(destination).path != urlsplit(url).path:
                    raise library.LibraryError("Tài nguyên chuyển hướng không hợp lệ.", 503)
                url = destination
                continue
            response.raise_for_status()
            if int(response.headers.get("Content-Length", "0")) > MAX_FILE:
                raise library.LibraryError("Tài nguyên vượt dung lượng cho phép.", 503)
            data = bytearray()
            for chunk in response.iter_content(65536):
                data.extend(chunk)
                if len(data) > MAX_FILE:
                    raise library.LibraryError("Tài nguyên vượt dung lượng cho phép.", 503)
            payload = bytes(data)
            kind = valid_type(payload, response.headers.get("Content-Type", "").split(";")[0])
            return payload, kind
    raise library.LibraryError("Nguồn chuyển hướng quá nhiều lần.", 503)


def trim():
    files = sorted(CACHE.glob("*.bin"), key=lambda path: path.stat().st_mtime)
    total = sum(path.stat().st_size for path in files)
    for path in files:
        if total <= LIMIT:
            return
        try:
            size = path.stat().st_size
            if path.parent.resolve() != CACHE.resolve():
                continue
            path.unlink()
            path.with_suffix(".json").unlink(missing_ok=True)
            total -= size
        except OSError:
            continue


def read(url, version=""):
    if not allowed(url):
        raise library.LibraryError("Tài nguyên không hợp lệ.", 400)
    key = hashlib.sha256((url + "|" + version).encode()).hexdigest()
    target = CACHE / (key + ".bin")
    meta = target.with_suffix(".json")
    with GUARD:
        lock = LOCKS.setdefault(key, threading.Lock())
    with lock:
        try:
            data = target.read_bytes()
            kind = json.loads(meta.read_text("utf-8"))["type"]
            return data, kind
        except (FileNotFoundError, ValueError, KeyError):
            pass
        try:
            data, kind = fetch(url)
        except (requests.RequestException, ValueError) as error:
            raise library.LibraryError("Chưa tải được ảnh hoặc âm thanh từ nguồn. Hãy thử lại.", 503) from error
        suffix = "." + secrets.token_hex(4) + ".pending"
        temporary = target.with_suffix(suffix)
        temporary.write_bytes(data)
        temporary.replace(target)
        metadata = meta.with_suffix(suffix)
        metadata.write_text(json.dumps({"type": kind}), "utf-8")
        metadata.replace(meta)
        with GUARD:
            trim()
        return data, kind
