"""JSON adapter for the publisher's public THPT catalogue; pages load on demand."""
import concurrent.futures
import json
import os
import re
import secrets
import subprocess
import threading
import time
from pathlib import Path
from urllib.parse import urlsplit, urljoin

from bs4 import BeautifulSoup
import library_backend as library

SOURCE = "https://taphuan.nxbgd.vn"
CACHE = library.ROOT / "data/textbook-metadata"
CACHE.mkdir(exist_ok=True)
LOCKS = {}
GUARD = threading.Lock()
REFRESH_SECONDS = 21600
SUBJECTS = ["Ngữ văn", "Toán", "Tiếng Anh", "Vật lí", "Hóa học", "Sinh học", "Lịch sử", "Địa lí", "Tin học", "Công nghệ", "Giáo dục Kinh tế và Pháp luật", "Giáo dục Quốc phòng", "Giáo dục thể chất", "Âm nhạc", "Mĩ thuật", "Hoạt động trải nghiệm"]
INITIALIZED = False


def initialize():
    global INITIALIZED
    with GUARD:
        if INITIALIZED:
            return
        INITIALIZED = True
    def maintain():
        while True:
            for grade in (10, 11, 12):
                for collection in ("thong-nhat", "khac"):
                    try:
                        catalogue(grade, collection)
                    except Exception:
                        pass
            time.sleep(REFRESH_SECONDS)
    threading.Thread(target=maintain, daemon=True, name="textbook-metadata-refresh").start()


def _read(path):
    try:
        return json.loads(path.read_text("utf-8"))
    except (FileNotFoundError, ValueError):
        return None


def _save(path, data):
    temp = path.with_suffix("." + secrets.token_hex(4) + ".pending")
    temp.write_text(json.dumps(data, ensure_ascii=False), "utf-8")
    temp.replace(path)


def fetch_metadata(path):
    if not re.fullmatch(r"/tap-huan(?:/[a-z0-9.-]+)*(?:\?grade=(?:10|11|12))?", path):
        raise library.LibraryError("Đường dẫn danh mục chưa hợp lệ.")
    shell = str(Path(os.environ.get("SystemRoot", "C:/Windows")) / "System32/WindowsPowerShell/v1.0/powershell.exe")
    result = subprocess.run([shell, "-NoProfile", "-NonInteractive", "-File", str(library.ROOT / "scripts/fetch_nxb_metadata.ps1"), "-Url", SOURCE + path], capture_output=True, timeout=22,
                            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    if result.returncode or len(result.stdout) > 2_000_000:
        raise library.LibraryError("Nguồn sách giáo khoa đang gián đoạn. Hãy thử lại sau.", 503)
    return result.stdout.decode("utf-8-sig")


def subject_for(title):
    text = library.folded(title)
    for subject in sorted(SUBJECTS, key=len, reverse=True):
        if library.folded(subject) in text:
            return subject
    return "Môn học khác"


def cover_address(value):
    # The publisher lists three images with a broken storage alias; the same
    # filenames have been verified on its public CDN, including cover text.
    prefix = "https://taphuan.nxbgd.vn/storage/upload/img/"
    return "https://cdn3.olm.vn/upload/img/" + value[len(prefix):] if value.startswith(prefix) else value


def parse_catalog(markup, grade, collection="thong-nhat"):
    soup = BeautifulSoup(markup, "html.parser")
    items = []
    for card in soup.select(".card-document"):
        anchor = card.select_one('a[href*="/chi-tiet-sach/"]')
        image = card.select_one("img[src]")
        heading = card.select_one("[title]")
        if not anchor or not image or not heading:
            continue
        link = urlsplit(anchor["href"])
        match = re.fullmatch(r"/tap-huan/chi-tiet-sach/([a-z0-9-]+)\.(\d{1,14})", link.path)
        cover = urlsplit(urljoin(SOURCE, image["src"]))
        if not match or link.hostname != "taphuan.nxbgd.vn" or cover.hostname not in ("cdn3.olm.vn", "taphuan.nxbgd.vn") or cover.scheme != "https":
            continue
        title = heading.get("title", "").strip()[:200]
        if not re.search(r"\b" + str(grade) + r"\b", title):
            continue
        items.append({"id": match[2], "title": title, "grade": grade, "subject": subject_for(title), "cover": cover_address(cover.geturl()), "coverSource": cover.geturl(),
                      "source": SOURCE + link.path, "sourcePath": link.path, "publisher": "Nhà xuất bản Giáo dục Việt Nam", "language": "Tiếng Việt",
                      "collection": collection, "collectionName": "Bộ SGK thống nhất" if collection == "thong-nhat" else "Các bộ SGK khác"})
    page_numbers = [int(value) for value in re.findall(r"/page-(\d+)", markup)]
    return items, min(8, max(page_numbers, default=1))


def catalogue(grade=10, collection="thong-nhat", force=False):
    if grade not in (10, 11, 12) or collection not in ("thong-nhat", "khac"):
        raise library.LibraryError("Chọn lớp 10, 11 hoặc 12 và bộ sách hợp lệ.")
    cache = CACHE / (str(grade) + "-" + collection + ".json")
    saved = _read(cache)
    if saved and not force and time.time() - saved.get("checkedAt", 0) < REFRESH_SECONDS:
        return saved
    with GUARD:
        lock = LOCKS.setdefault(str(cache), threading.Lock())
    with lock:
        saved = _read(cache)
        if saved and not force and time.time() - saved.get("checkedAt", 0) < REFRESH_SECONDS:
            return saved
        prefix = "/tap-huan" + ("/cac-bo-sach-khac" if collection == "khac" else "")
        try:
            first = fetch_metadata(prefix + "?grade=" + str(grade))
            items, page_count = parse_catalog(first, grade, collection)
            if not items:
                raise ValueError("Empty catalogue")
            def page(number):
                return parse_catalog(fetch_metadata(prefix + "/page-" + str(number) + "?grade=" + str(grade)), grade, collection)[0]
            with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
                for rows in pool.map(page, range(2, page_count + 1)):
                    items.extend(rows)
            unique = list({item["id"]: item for item in items}.values())
            data = {"books": unique, "grade": grade, "collection": collection, "checkedAt": int(time.time()), "source": SOURCE + prefix + "?grade=" + str(grade),
                    "cached": False, "delivery": "metadata-and-page-images-on-demand"}
            _save(cache, data)
            return data
        except Exception as error:
            if saved:
                return {**saved, "cached": True}
            if isinstance(error, library.LibraryError):
                raise
            raise library.LibraryError("Chưa lấy được danh mục sách giáo khoa từ nguồn.", 503) from error


def find(book_id):
    if not re.fullmatch(r"\d{1,14}", str(book_id)):
        raise library.LibraryError("Mã sách chưa hợp lệ.")
    for file in CACHE.glob("1[012]-*.json"):
        data = _read(file) or {}
        found = next((item for item in data.get("books", []) if item["id"] == str(book_id)), None)
        if found:
            return found
    raise library.LibraryError("Không tìm thấy sách giáo khoa trong danh mục.", 404)


def cached_books():
    """Homepage uses metadata already available; no source request on this path."""
    result = {}
    for file in CACHE.glob("1[012]-*.json"):
        for item in (_read(file) or {}).get("books", []):
            result[item["id"]] = item
    return list(result.values())


def reader(book_id):
    book = find(book_id)
    path = CACHE / ("reader-" + str(book_id) + ".json")
    saved = _read(path)
    if saved and time.time() - saved.get("checkedAt", 0) < REFRESH_SECONDS:
        return saved
    with GUARD:
        lock = LOCKS.setdefault(str(path), threading.Lock())
    with lock:
        saved = _read(path)
        if saved and time.time() - saved.get("checkedAt", 0) < REFRESH_SECONDS:
            return saved
        try:
            detail = BeautifulSoup(fetch_metadata(book["sourcePath"]), "html.parser")
            links = [anchor for anchor in detail.select('a[href*="/tap-huan/doc-sach/"]')
                     if re.match(r"^(?:SGK\b|Sách (?:giáo khoa|học sinh)\b)", anchor.get_text(" ", strip=True), re.I)]
            if not links:
                raise ValueError("No public student book")
            source = urlsplit(links[0]["href"])
            if source.hostname != "taphuan.nxbgd.vn":
                raise ValueError("Unsupported reader")
            markup = fetch_metadata(source.path)
            match = re.search(r"download_book_pages_urls\s*:\s*(\[.*?\])\s*,", markup, re.S)
            if not match:
                raise ValueError("No page metadata")
            pages = json.loads(match[1])
            if not 1 <= len(pages) <= 1200:
                raise ValueError("Invalid page count")
            for address in pages:
                url = urlsplit(address)
                if (url.scheme != "https" or url.hostname not in ("taphuan.nxbgd.vn", "cdn3.olm.vn") or url.username or url.password
                        or not re.fullmatch(r"/(?:storage/)?(?:upload|uploads)/[A-Za-z0-9_./-]+\.(?:png|jpg|jpeg|webp)", url.path, re.I)):
                    raise ValueError("Unsupported page image")
            data = {"book": book, "pages": pages, "count": len(pages), "source": SOURCE + source.path, "checkedAt": int(time.time()),
                    "usage": "Sử dụng miễn phí cho giảng dạy, học tập; không sử dụng cho mục đích kinh doanh.", "cached": False}
            _save(path, data)
            return data
        except Exception as error:
            if saved:
                return {**saved, "cached": True}
            raise library.LibraryError("Chưa mở được nội dung tại nguồn NXB. Bạn có thể mở trang nguồn hoặc thử lại.", 503) from error
