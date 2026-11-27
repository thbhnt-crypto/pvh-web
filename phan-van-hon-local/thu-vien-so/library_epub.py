"""Validate source EPUBs and create complete EPUB3 files for books without one."""
import concurrent.futures
import hashlib
import io
import re
import secrets
import threading
import time
import zipfile
from pathlib import Path
from urllib.parse import urlsplit, urljoin
from xml.sax.saxutils import escape
import xml.etree.ElementTree as ET

import requests
import library_backend as library

CACHE = library.ROOT / "data" / "epub-cache"
CACHE.mkdir(exist_ok=True)
LOCKS = {}
GUARD = threading.Lock()
MAX_EPUB = 100_000_000
MAX_EXPANDED = 240_000_000


def fetch_bytes(url, maximum):
    if not library.safe_url(url, r"/(?:wp-json/epub-generator/v1/book/\d+|wp-content/uploads/[^?]+)"):
        raise library.LibraryError("Đường dẫn tài liệu không hợp lệ.", 400)
    for _ in range(3):
        with requests.get(url, timeout=(4, 15), allow_redirects=False, stream=True,
                          headers={"Accept": "application/epub+zip,image/*,audio/*;q=0.9,*/*;q=0.1"}) as response:
            if response.status_code in (301, 302, 303, 307, 308):
                target = urljoin(url, response.headers.get("Location", ""))
                if not library.safe_url(target, re.escape(urlsplit(url).path)):
                    raise library.LibraryError("Tài liệu chuyển hướng không hợp lệ.", 503)
                url = target
                continue
            response.raise_for_status()
            data = bytearray()
            for chunk in response.iter_content(65536):
                data.extend(chunk)
                if len(data) > maximum:
                    raise library.LibraryError("Tài liệu vượt dung lượng cho phép.", 503)
            return bytes(data), response.headers.get("Content-Type", "").split(";")[0]
    raise library.LibraryError("Nguồn chuyển hướng quá nhiều lần.", 503)


def validate(data):
    # The source generator sometimes omits zero bytes at the end of the ZIP EOCD.
    end = data.rfind(b"PK\x05\x06")
    repaired = False
    if end >= 0 and 18 <= len(data) - end < 22:
        data += b"\x00" * (22 - (len(data) - end))
        repaired = True
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        files = archive.infolist()
        if len(files) > 700 or sum(item.file_size for item in files) > MAX_EXPANDED:
            raise ValueError("EPUB archive is too large")
        if archive.read("mimetype") != b"application/epub+zip":
            raise ValueError("EPUB mimetype is invalid")
        if archive.testzip() is not None:
            raise ValueError("EPUB checksum is invalid")
        container = ET.fromstring(archive.read("META-INF/container.xml"))
        root = container.find(".//{*}rootfile")
        if root is None or not root.get("full-path"):
            raise ValueError("EPUB package is missing")
        package_path = root.get("full-path")
        if ".." in Path(package_path).parts or package_path.startswith("/"):
            raise ValueError("EPUB package path is invalid")
        ET.fromstring(archive.read(package_path))
    return data, repaired


def escape_text(value):
    return escape(str(value or ""), {'"': "&quot;"})


def create(book):
    if not book.get("licenseSlug"):
        raise library.LibraryError("Nguồn chưa xác định giấy phép để xuất tài liệu.", 409)
    detail = library.reader(book)
    pages = detail["pages"]
    urls = list(dict.fromkeys(block["src"] for page in pages for block in page["blocks"]
                             if block["type"] in ("image", "audio")))
    if len(urls) > 180:
        raise library.LibraryError("Cuốn sách vượt giới hạn tài nguyên tải về.", 503)

    def download(url):
        path = urlsplit(url).path
        allowed = r"/wp-content/uploads/h5p/content/" + str(book["h5pId"]) + r"/(?:images|audios)/[A-Za-z0-9_.%+-]+\.(?:jpe?g|png|webp|gif|mp3|m4a|ogg|wav)"
        if not library.safe_url(url, allowed):
            raise library.LibraryError("Tài nguyên sách không hợp lệ.", 503)
        data, kind = fetch_bytes(url, 8_000_000)
        if not kind.startswith(("image/", "audio/")):
            raise library.LibraryError("Nguồn trả sai định dạng tài nguyên sách.", 503)
        return url, data, kind

    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        assets = list(pool.map(download, urls))
    if sum(len(item[1]) for item in assets) > MAX_EPUB:
        raise library.LibraryError("Cuốn sách vượt dung lượng tải về.", 503)
    files = {}
    asset_names = {}
    manifest = []
    for index, (url, data, kind) in enumerate(assets):
        extension = Path(urlsplit(url).path).suffix.lower()
        filename = "assets/resource-" + str(index) + extension
        asset_names[url] = filename
        files[filename] = data
        manifest.append('<item id="r' + str(index) + '" href="' + filename + '" media-type="' + escape_text(kind) + '"/>')
    spine = []
    toc = []
    style = "body{font-family:serif;line-height:1.6;margin:1.2em}img{max-width:100%;height:auto}p{white-space:pre-wrap}audio{max-width:100%}"
    files["style.css"] = style.encode()
    manifest.append('<item id="css" href="style.css" media-type="text/css"/>')
    for index, page in enumerate(pages):
        pieces = []
        for block in page["blocks"]:
            if block["type"] == "text":
                pieces.append("<p>" + escape_text(block["value"]) + "</p>")
            elif block["type"] == "image":
                pieces.append('<p><img src="' + asset_names[block["src"]] + '" alt="' + escape_text(block.get("alt", "")) + '"/></p>')
            elif block["type"] == "audio":
                pieces.append('<p><audio controls="controls" src="' + asset_names[block["src"]] + '">Âm thanh của trang sách</audio></p>')
        if index == 0:
            credit = ", ".join(person["name"] + " (" + person["role"] + ")" for person in detail["credits"])
            pieces.append("<p>" + escape_text(credit) + '</p><p>Nguồn: <a href="' + escape_text(book["source"]) + '">Global Digital Library</a>. '
                          'Giấy phép: <a href="' + book["licenseUrl"] + '">' + book["licenseName"]
                          + "</a>. Tệp EPUB được định dạng lại từ nội dung H5P của nguồn.</p>")
        filename = "page-" + str(index + 1) + ".xhtml"
        files[filename] = ('<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml" lang="vi"><head><title>'
                           + escape_text(book["title"]) + '</title><link href="style.css" rel="stylesheet" type="text/css"/></head><body>'
                           + "".join(pieces) + "</body></html>").encode()
        manifest.append('<item id="p' + str(index) + '" href="' + filename + '" media-type="application/xhtml+xml"/>')
        spine.append('<itemref idref="p' + str(index) + '"/>')
        toc.append('<li><a href="' + filename + '">Trang ' + str(index + 1) + "</a></li>")
    files["nav.xhtml"] = ('<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Mục lục</title></head><body><nav epub:type="toc"><h1>Mục lục</h1><ol>'
                          + "".join(toc) + "</ol></nav></body></html>").encode()
    manifest.append('<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>')
    authors = "".join("<dc:creator>" + escape_text(p["name"]) + "</dc:creator>" for p in detail["credits"])
    package = ('<?xml version="1.0" encoding="UTF-8"?><package xmlns="http://www.idpf.org/2007/opf" unique-identifier="book-id" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/">'
               '<dc:identifier id="book-id">gdl-' + str(book["postId"]) + '</dc:identifier><dc:title>' + escape_text(book["title"])
               + "</dc:title><dc:language>vi</dc:language>" + authors + "<dc:source>" + escape_text(book["source"])
               + "</dc:source><dc:rights>" + escape_text(book["licenseName"] + " " + book["licenseUrl"])
               + '</dc:rights><meta property="dcterms:modified">' + time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
               + "</meta></metadata><manifest>" + "".join(manifest) + "</manifest><spine>" + "".join(spine) + "</spine></package>")
    files["package.opf"] = package.encode()
    output = io.BytesIO()
    with zipfile.ZipFile(output, "w") as archive:
        archive.writestr("mimetype", "application/epub+zip", compress_type=zipfile.ZIP_STORED)
        archive.writestr("META-INF/container.xml", '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>', compress_type=zipfile.ZIP_DEFLATED)
        for name, data in files.items():
            archive.writestr("OEBPS/" + name, data, compress_type=zipfile.ZIP_DEFLATED)
    return validate(output.getvalue())[0]


def export(book):
    if not book.get("licenseSlug"):
        library.reader(book)
    if not book.get("licenseSlug"):
        raise library.LibraryError("Nguồn chưa xác định giấy phép để xuất tài liệu.", 409)
    digest = hashlib.sha256(library.version(book).encode()).hexdigest()[:16]
    target = CACHE / (str(book["postId"]) + "-" + digest + ".epub")
    with GUARD:
        lock = LOCKS.setdefault(book["postId"], threading.Lock())
    with lock:
        try:
            return target.read_bytes(), "cached"
        except FileNotFoundError:
            pass
        data = None
        mode = "generated"
        if book.get("epub"):
            try:
                raw, _ = fetch_bytes(book["epub"], MAX_EPUB)
                data, repaired = validate(raw)
                mode = "source-repaired" if repaired else "source"
            except (requests.RequestException, ValueError, zipfile.BadZipFile, KeyError, ET.ParseError, library.LibraryError):
                data = None
        if data is None:
            data = create(book)
        temporary = target.with_suffix("." + secrets.token_hex(4) + ".pending")
        temporary.write_bytes(data)
        temporary.replace(target)
        with GUARD:
            cached = sorted(CACHE.glob("*.epub"), key=lambda file: file.stat().st_mtime)
            total = sum(file.stat().st_size for file in cached)
            for old in cached:
                if len(cached) <= 24 and total <= 120_000_000:
                    break
                if old == target:
                    continue
                size = old.stat().st_size
                if old.parent.resolve() != CACHE.resolve():
                    continue
                old.unlink()
                total -= size
                cached = [file for file in cached if file != old]
        return data, mode
