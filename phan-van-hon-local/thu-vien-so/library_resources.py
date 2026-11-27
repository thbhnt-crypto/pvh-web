"""Verified OpenStax subject references for the high-school library."""
import hashlib
import json
import re
import secrets
import sys
import threading
import time
from pathlib import Path
from urllib.parse import urlsplit, urljoin

import requests
import library_backend as library

sys.path.insert(0, str(library.ROOT / "vendor"))
import pymupdf

MANIFEST = library.ROOT / "data" / "thpt-resources.json"
CACHE = library.ROOT / "data" / "resource-cache"
CACHE.mkdir(exist_ok=True)
LOCKS = {}
GUARD = threading.Lock()
MAX_PDF = 450_000_000
INITIALIZED = False


def initialize():
    global INITIALIZED
    with GUARD:
        if INITIALIZED:
            return
        INITIALIZED = True
    def maintain():
        while True:
            try:
                current = resources()
                if any(time.time() - item.get("metadataCheckedAt", 0) > 86400 for item in current):
                    changed = False
                    for item in current:
                        try:
                            response = requests.get("https://openstax.org/apps/cms/api/v2/pages/", params={"type": "books.Book", "slug": item["id"], "fields": "*"}, timeout=(5, 15))
                            response.raise_for_status()
                            if len(response.content) > 1_000_000:
                                continue
                            entry = response.json()["items"][0]
                            pdf_url = entry.get("pdf_url")
                            if not valid_url(pdf_url or ""):
                                continue
                            item.update(pdf=pdf_url, cover=entry.get("cover_url") or item.get("cover", ""), onlineReader=entry.get("webview_rex_link") or item.get("onlineReader", ""), metadataCheckedAt=time.time())
                            changed = True
                        except Exception:
                            continue
                    if changed:
                        temporary = MANIFEST.with_suffix("." + secrets.token_hex(4) + ".pending")
                        temporary.write_text(json.dumps({"resources": current}, ensure_ascii=False, indent=2), "utf-8")
                        temporary.replace(MANIFEST)
            except Exception:
                pass
            time.sleep(86400)
    threading.Thread(target=maintain, daemon=True, name="subject-reference-metadata").start()


def resources():
    return json.loads(MANIFEST.read_text("utf-8"))["resources"]


def find(resource_id):
    return next((item for item in resources() if item["id"] == resource_id), None)


def info(resource):
    """Read small metadata only; never open or download a PDF for the catalogue."""
    digest = hashlib.sha256((resource["pdf"] + resource.get("updated", "")).encode()).hexdigest()[:16]
    metadata = CACHE / (resource["id"] + "-" + digest + ".json")
    try:
        return json.loads(metadata.read_text("utf-8"))
    except (FileNotFoundError, ValueError):
        return {"pages": resource.get("pages", 0), "bytes": 0}


def cover(resource):
    """Use the publisher's cover; a missing cover never triggers a PDF download."""
    digest = hashlib.sha256((resource["pdf"] + resource.get("updated", "")).encode()).hexdigest()[:16]
    image = CACHE / (resource["id"] + "-" + digest + ".png")
    if image.is_file():
        return image.read_bytes(), "image/png"
    address = resource.get("cover", "")
    url = urlsplit(address)
    if url.scheme != "https" or url.hostname != "assets.openstax.org" or url.username or url.password:
        raise library.LibraryError("Nguồn chưa cung cấp ảnh bìa phù hợp.", 503)
    with requests.get(address, stream=True, allow_redirects=False, timeout=(4, 12)) as response:
        response.raise_for_status()
        data = bytearray()
        for chunk in response.iter_content(32768):
            data.extend(chunk)
            if len(data) > 2_000_000:
                raise library.LibraryError("Ảnh bìa vượt dung lượng cho phép.", 503)
    if url.path.lower().endswith(".svg"):
        from bs4 import BeautifulSoup
        soup = BeautifulSoup(bytes(data), "xml")
        svg = soup.find("svg")
        if not svg:
            raise library.LibraryError("Ảnh bìa chưa hợp lệ.", 503)
        for tag in svg.find_all(["script", "foreignObject"]):
            tag.decompose()
        for tag in svg.find_all(True):
            for key, value in list(tag.attrs.items()):
                if key.lower().startswith("on") or ("href" in key.lower() and not str(value).startswith("#")):
                    del tag.attrs[key]
        return str(svg).encode("utf-8"), "image/svg+xml"
    import library_media
    return bytes(data), library_media.valid_type(bytes(data), "")


def open_pdf(resource, method="GET", byte_range=None):
    """Stream the selected document from its source without storing it on disk."""
    address = resource["pdf"]
    if not valid_url(address):
        raise library.LibraryError("Đường dẫn tài liệu chưa hợp lệ.")
    headers = {"Accept": "application/pdf", "Accept-Encoding": "identity"}
    if byte_range:
        if len(byte_range) > 80 or not re.fullmatch(r"bytes=(?:\d+-\d*|-\d+)", byte_range):
            raise library.LibraryError("Khoảng trang dữ liệu chưa hợp lệ.", 416)
        headers["Range"] = byte_range
    for _ in range(3):
        response = requests.request(method, address, headers=headers, stream=True, allow_redirects=False, timeout=(5, 25))
        if response.status_code in (301, 302, 303, 307, 308):
            destination = urljoin(address, response.headers.get("Location", ""))
            response.close()
            if not valid_url(destination):
                raise library.LibraryError("Tài liệu chuyển hướng chưa hợp lệ.", 503)
            address = destination
            continue
        if response.status_code == 416:
            return response
        if response.status_code not in (200, 206) or "application/pdf" not in response.headers.get("Content-Type", ""):
            response.close()
            raise library.LibraryError("Nguồn tài liệu đang gián đoạn. Hãy thử lại.", 503)
        return response
    raise library.LibraryError("Nguồn tài liệu chuyển hướng quá nhiều lần.", 503)


def valid_url(value):
    url = urlsplit(value)
    return (url.scheme == "https" and url.hostname == "assets.openstax.org" and not url.port
            and not url.username and not url.password
            and bool(re.fullmatch(r"/oscms-prodcms/media/documents/[^/]+\.pdf", url.path, re.I)))


def document(resource):
    if not valid_url(resource["pdf"]):
        raise library.LibraryError("Đường dẫn học liệu chưa hợp lệ.", 503)
    digest = hashlib.sha256((resource["pdf"] + resource.get("updated", "")).encode()).hexdigest()[:16]
    stem = resource["id"] + "-" + digest
    target = CACHE / (stem + ".pdf")
    info = CACHE / (stem + ".json")
    cover = CACHE / (stem + ".png")
    with GUARD:
        lock = LOCKS.setdefault(resource["id"], threading.Lock())
    with lock:
        if target.exists() and info.exists() and cover.exists():
            return target, json.loads(info.read_text("utf-8")), cover
        address = resource["pdf"]
        temporary = target.with_suffix("." + secrets.token_hex(4) + ".pending")
        content_length = 0
        deadline = time.monotonic() + 180
        try:
            for _ in range(3):
                with requests.get(address, timeout=(5, 30), allow_redirects=False, stream=True) as response:
                    if response.status_code in (301, 302, 303, 307, 308):
                        address = urljoin(address, response.headers.get("Location", ""))
                        if not valid_url(address):
                            raise library.LibraryError("Học liệu chuyển hướng chưa hợp lệ.", 503)
                        continue
                    response.raise_for_status()
                    if int(response.headers.get("Content-Length", "0")) > MAX_PDF:
                        raise library.LibraryError("Tài liệu vượt giới hạn dung lượng.", 503)
                    with temporary.open("wb") as output:
                        for chunk in response.iter_content(262144):
                            content_length += len(chunk)
                            if content_length > MAX_PDF or time.monotonic() > deadline:
                                raise library.LibraryError("Nguồn tài liệu đang phản hồi chậm hoặc vượt dung lượng.", 503)
                            output.write(chunk)
                    break
            if not temporary.exists() or content_length < 5:
                raise library.LibraryError("Nguồn chưa trả tệp PDF hợp lệ.", 503)
            with temporary.open("rb") as source:
                if source.read(5) != b"%PDF-":
                    raise library.LibraryError("Nguồn chưa trả tệp PDF hợp lệ.", 503)
            try:
                pdf = pymupdf.open(temporary)
                if pdf.is_encrypted or pdf.page_count < 1:
                    raise ValueError("Unreadable PDF")
                details = {"pages": pdf.page_count, "bytes": content_length}
                image = pdf[0].get_pixmap(matrix=pymupdf.Matrix(.6, .6), alpha=False).tobytes("png")
                pdf.close()
            except Exception as error:
                raise library.LibraryError("Chưa đọc được cấu trúc tài liệu PDF.", 503) from error
            temporary.replace(target)
        except Exception:
            temporary.unlink(missing_ok=True)
            raise
        cover.write_bytes(image)
        info.write_text(json.dumps(details), "utf-8")
        return target, details, cover
