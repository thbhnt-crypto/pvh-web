"""Open book source, accounts and reading records for the school library."""
from __future__ import annotations

import hashlib
import hmac
import html
import json
import os
import re
import secrets
import sqlite3
import threading
import time
import unicodedata
from datetime import datetime, timedelta, timezone
from contextlib import contextmanager
from pathlib import Path
from urllib.parse import urljoin, urlsplit, urlencode

import requests
from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parent
DATA = Path(os.environ.get("LIBRARY_DATA_PATH", ROOT / "data" / "open-books.json"))
DATABASE = Path(os.environ.get("LIBRARY_DB_PATH", ROOT / "data" / "library.sqlite"))
SCHOOL = "Trường THPT Phan Văn Hớn"
SOURCE = "https://content.digitallibrary.io"
HOSTS = {"content.digitallibrary.io", "digitallibrary.io", "www.digitallibrary.io"}
SESSIONS = "tvh_library_session"
DAY = 86400
LOCK = threading.RLock()
REFRESH_LOCK = threading.Lock()
READER_LOCKS = {}
SEARCH_LOCK = threading.Lock()
CATALOG = json.loads(DATA.read_text("utf-8"))
LAST_REFRESH = 0.0
SEARCH_CACHE = {}
READER_ATTEMPTS = {}
REFRESH_INTERVAL = 1200
LICENSES = {
    "cc-by-4-0": ("CC BY 4.0", "https://creativecommons.org/licenses/by/4.0/"),
    "cc-by-nc-4-0": ("CC BY-NC 4.0", "https://creativecommons.org/licenses/by-nc/4.0/"),
    "cc-by-nc-sa-4-0": ("CC BY-NC-SA 4.0", "https://creativecommons.org/licenses/by-nc-sa/4.0/"),
    "cc-by-sa-4-0": ("CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0/"),
}


class LibraryError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def clean(value, limit=9000):
    soup = BeautifulSoup(str(value or ""), "html.parser")
    for tag in soup.select("script,style,iframe"):
        tag.decompose()
    for tag in soup.select("br"):
        tag.replace_with("\n")
    for tag in soup.select("p,li,div,h1,h2,h3,h4"):
        tag.append("\n")
    text = html.unescape(soup.get_text())
    return re.sub(r"\n\s*\n+", "\n\n", text).strip()[:limit]


def safe_url(value, pattern):
    try:
        url = urlsplit(urljoin(SOURCE, value))
        if (url.scheme != "https" or url.hostname not in HOSTS or url.port
                or url.username or url.password or not re.fullmatch(pattern, url.path, re.I)):
            return ""
        return url._replace(fragment="").geturl()
    except (ValueError, TypeError):
        return ""


def fetch_json(path, maximum):
    target = SOURCE + path
    for _ in range(3):
        with requests.get(target, timeout=(4, 12), allow_redirects=False, stream=True,
                          headers={"Accept": "application/json"}) as response:
            if response.status_code in (301, 302, 303, 307, 308):
                destination = urlsplit(urljoin(target, response.headers.get("Location", "")))
                prior = urlsplit(target)
                if (destination.scheme != "https" or destination.hostname not in HOSTS
                        or destination.path != prior.path or destination.query != prior.query
                        or destination.username or destination.password or destination.port):
                    raise LibraryError("Nguồn chuyển hướng không hợp lệ.", 503)
                target = destination.geturl()
                continue
            response.raise_for_status()
            if "json" not in response.headers.get("Content-Type", ""):
                raise LibraryError("Nguồn chưa trả dữ liệu sách.", 503)
            data = bytearray()
            for chunk in response.iter_content(32768):
                data.extend(chunk)
                if len(data) > maximum:
                    raise LibraryError("Dữ liệu nguồn vượt giới hạn.", 503)
            return json.loads(data)
    raise LibraryError("Chưa kết nối được nguồn sách.", 503)


def version(book):
    return str(book["h5pId"]) + ":" + book.get("updated", "")


CATALOG.setdefault("readerVersions", {
    str(book["postId"]): version(book)
    for book in CATALOG["books"] if str(book["postId"]) in CATALOG["readers"]
})


def normalize_catalog(raw):
    prior = {b["postId"]: b for b in CATALOG["books"]}
    books = []
    for item in raw.get("books", []):
        if not any(x.get("slug") == "vi" for x in item.get("language") or []):
            continue
        kind = (item.get("h5pLibrary") or {}).get("name")
        if kind not in ("H5P.InteractiveBookSimple", "H5P.CuriousReader"):
            continue
        source = safe_url(item.get("postLink", ""), r"/(?:vi/)?book/[^/]+/?")
        if not source:
            continue
        post_id, h5p_id = int(item["postId"]), int(item["h5pId"])
        if post_id <= 0 or h5p_id <= 0:
            continue
        topic = next((x for x in item.get("topic", []) if x.get("slug") != "library-books"), {})
        level = clean(topic.get("name", ""), 70)
        level = re.sub(r"Level\s*(\d+)", r"Cấp độ \1", level, flags=re.I)
        if topic.get("slug") == "emergent-readers":
            level = "Mới tập đọc"
        slug = next((x.get("slug", "").lower() for x in item.get("license") or []
                     if x.get("slug", "").lower() in LICENSES), "")
        previous = prior.get(post_id, {})
        if not slug and previous.get("licenseSource") == "content" and previous.get("updated") == item.get("lastChanged"):
            slug = previous.get("licenseSlug", "")
        name, link = LICENSES.get(slug, ("Nguồn chưa gắn nhãn", ""))
        book = {
            "postId": post_id, "h5pId": h5p_id, "bookId": clean(item.get("bookId"), 80) or "gdl-" + str(post_id),
            "title": clean(item.get("title"), 240), "description": clean(item.get("description"), 900),
            "cover": safe_url(item.get("thumbnail", ""), r"/wp-content/uploads/[^?]+\.(?:jpe?g|png|webp|gif)"),
            "source": source, "level": level, "publisher": clean(item.get("publisher"), 120),
            "language": "vi", "readerType": kind,
            "licenseName": name, "licenseUrl": link, "licenseSlug": slug,
            "licenseSource": "catalog" if item.get("license") else ("content" if slug else ""),
            "updated": item.get("lastChanged", ""), "credits": previous.get("credits", []),
            "epub": safe_url(item.get("epubUrl", ""), r"/(?:wp-json/epub-generator/v1/book/\d+|wp-content/uploads/[^?]+\.epub)/?"),
        }
        books.append(book)
    if not books:
        raise LibraryError("Danh mục nguồn đang trống.", 503)
    return list({book["postId"]: book for book in books}.values())


def save_source():
    temporary = DATA.with_name(DATA.name + "." + secrets.token_hex(4) + ".pending")
    temporary.write_text(json.dumps(CATALOG, ensure_ascii=False), "utf-8")
    temporary.replace(DATA)


def refresh():
    global LAST_REFRESH
    if not REFRESH_LOCK.acquire(blocking=False):
        return
    try:
        updated = normalize_catalog(fetch_json("/wp-json/content-api/v1/books/vi", 3_000_000))
        with LOCK:
            CATALOG["books"] = updated
            CATALOG["fetchedAt"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
            CATALOG["sourceCached"] = False
            SEARCH_CACHE.clear()
            save_source()
    except (requests.RequestException, ValueError, LibraryError, KeyError, TypeError):
        with LOCK:
            CATALOG["sourceCached"] = True
    finally:
        LAST_REFRESH = time.time()
        REFRESH_LOCK.release()


def maintain_source():
    while True:
        refresh()
        time.sleep(REFRESH_INTERVAL)


def books():
    with LOCK:
        return list(CATALOG["books"])


def find_book(post_id):
    return next((b for b in books() if b["postId"] == post_id), None)


def asset(book, path, audio=False):
    folder, extension = ("audios", r"mp3|m4a|ogg|wav") if audio else ("images", r"jpe?g|png|webp|gif")
    if not isinstance(path, str) or not re.fullmatch(folder + r"/[A-Za-z0-9_.%+-]+\.(" + extension + r")", path, re.I):
        return ""
    return SOURCE + "/wp-content/uploads/h5p/content/" + str(book["h5pId"]) + "/" + path


def parse_reader(raw, book):
    if int(raw.get("id", 0)) != book["h5pId"]:
        raise LibraryError("Nội dung sách không khớp.", 503)
    params = json.loads(raw["params"]) if isinstance(raw.get("params"), str) else raw.get("params")
    if not isinstance(params, dict):
        raise LibraryError("Cấu trúc sách chưa hợp lệ.", 503)

    def blocks(entries, depth=0):
        if depth > 8 or not isinstance(entries, list):
            return []
        result = []
        for entry in entries[:100]:
            if not isinstance(entry, dict):
                continue
            content = entry.get("content") or entry.get("action") or entry
            fields = content.get("params") or {}
            kind = content.get("library", "").split(" ")[0]
            if kind in ("H5P.AdvancedText", "H5P.Text", "H5P.CRAdvancedText"):
                value = clean(fields.get("text"))
                if value:
                    result.append({"type": "text", "value": value})
            elif kind == "H5P.Image":
                src = asset(book, (fields.get("file") or {}).get("path", ""))
                if src:
                    result.append({"type": "image", "src": src, "alt": clean(fields.get("alt"), 240)})
            elif kind in ("H5P.CRAudio", "H5P.Audio"):
                for file in fields.get("files", [])[:4]:
                    src = asset(book, file.get("path", ""), True)
                    if src:
                        result.append({"type": "audio", "src": src, "mime": file.get("mime") or "audio/mpeg"})
            else:
                result.extend(blocks(fields.get("content", []), depth + 1))
        return result

    pages = []
    chapters = params.get("chapters")
    if isinstance(chapters, list):
        for i, chapter in enumerate(chapters[:240]):
            content = blocks((chapter.get("params") or {}).get("content", []))
            if content:
                pages.append({"position": i, "blocks": content})
    else:
        for i, slide in enumerate((params.get("presentation") or {}).get("slides", [])[:240]):
            elements = [entry for entry in slide.get("elements", []) if not entry.get("invisible")]
            elements.sort(key=lambda entry: (entry.get("y", 0), entry.get("x", 0)))
            content = blocks(elements)
            if content:
                pages.append({"position": i, "blocks": content})
    if not pages:
        raise LibraryError("Cuốn sách này chưa có trang đọc.", 503)
    cover = params.get("bookCover") or {}
    people = cover.get("contributors") or (raw.get("metadata") or {}).get("authors") or []
    credits = [{"name": clean(x.get("name"), 120), "role": clean(x.get("type") or x.get("role"), 60)}
               for x in people if x.get("name")]
    rights = clean((raw.get("metadata") or {}).get("licenseExtras"), 2000) + " " + " ".join(
        block["value"] for page in pages for block in page["blocks"] if block["type"] == "text")
    slug = ""
    patterns = [
        ("cc-by-nc-sa-4-0", r"(?:Attribution[ -]NonCommercial[ -]ShareAlike|CC[ -]BY[ -]NC[ -]SA)\s*4\.0"),
        ("cc-by-nc-4-0", r"(?:Attribution[ -]NonCommercial|CC[ -]BY[ -]NC)\s*4\.0"),
        ("cc-by-sa-4-0", r"(?:Attribution[ -]ShareAlike|CC[ -]BY[ -]SA)\s*4\.0"),
        ("cc-by-4-0", r"(?:licensed under|license:)\s*(?:CC[ -]BY|Creative Commons Attribution)\s*4\.0"),
    ]
    for candidate, pattern in patterns:
        if re.search(pattern, rights, re.I):
            slug = candidate
            break
    return {"pages": pages, "credits": credits,
            "publisher": clean(cover.get("publisher"), 120) or book["publisher"], "licenseEvidence": slug}


def reader(book, force=False):
    key = str(book["postId"])
    with LOCK:
        saved = CATALOG["readers"].get(key)
        stored_version = CATALOG["readerVersions"].get(key)
        if saved and stored_version == version(book) and not force:
            return saved
        if not force and saved and time.time() - READER_ATTEMPTS.get(key, 0) < 60:
            return {**saved, "cached": True}
    with LOCK:
        book_lock = READER_LOCKS.setdefault(key, threading.Lock())
    with book_lock:
        with LOCK:
            saved = CATALOG["readers"].get(key)
            if saved and CATALOG["readerVersions"].get(key) == version(book) and not force:
                return saved
        try:
            raw = fetch_json("/wp-json/content-api/v1/h5p/" + str(book["h5pId"]), 2_000_000)
            data = parse_reader(raw, book)
        except (requests.RequestException, ValueError, KeyError, TypeError, LibraryError):
            with LOCK:
                READER_ATTEMPTS[key] = time.time()
            if saved and stored_version and stored_version.split(":", 1)[0] == str(book["h5pId"]):
                return {**saved, "cached": True}
            raise LibraryError("Chưa tải được nội dung sách. Hãy thử lại hoặc mở bản nguồn.", 503)
        with LOCK:
            CATALOG["readers"][key] = data
            CATALOG["readerVersions"][key] = version(book)
            READER_ATTEMPTS.pop(key, None)
            for target in [book, find_book(book["postId"])]:
                if target is None:
                    continue
                target["credits"] = data["credits"]
                if not target.get("licenseSlug") and data.get("licenseEvidence") in LICENSES:
                    slug = data["licenseEvidence"]
                    target.update(licenseSlug=slug, licenseName=LICENSES[slug][0],
                                  licenseUrl=LICENSES[slug][1], licenseSource="content")
            save_source()
        return data


def folded(value):
    return "".join(c for c in unicodedata.normalize("NFD", str(value).lower().replace("đ", "d"))
                   if unicodedata.category(c) != "Mn")


def search_remote(query):
    now = time.time()
    with SEARCH_LOCK:
        cached = SEARCH_CACHE.get(query)
        if cached and cached["expires"] > now:
            return cached["ids"], cached["live"]
    ids = []
    seen = set()
    offset = 0
    live = True
    try:
        while offset < 220:
            params = urlencode({"language": "vi", "query": query, "_skip": offset})
            payload = fetch_json("/wp-json/content-api/v1/contentsearch?" + params, 2_000_000)
            rows = payload.get("books")
            if not isinstance(rows, list):
                raise ValueError("Invalid search response")
            for item in rows:
                post_id = item.get("postId")
                if type(post_id) is int and post_id not in seen:
                    ids.append(post_id)
                    seen.add(post_id)
            if not rows or len(rows) < 20:
                break
            offset += 20
    except (requests.RequestException, ValueError, LibraryError, KeyError, TypeError):
        ids, live = (cached["ids"] if cached else []), False
    with SEARCH_LOCK:
        if len(SEARCH_CACHE) >= 64:
            SEARCH_CACHE.pop(next(iter(SEARCH_CACHE)))
        SEARCH_CACHE[query] = {"expires": now + (300 if live else 45), "ids": ids, "live": live}
    return ids, live


def search_books(query, field="all", category="all"):
    query = query.strip()[:120]
    catalog = books()
    if not query:
        return [book for book in catalog if category == "all" or (book.get("level") or "Sách tiếng Việt") == category], True
    remote_ids, live = search_remote(query)
    term = folded(query)
    local_ids = set()
    for book in catalog:
        authors = ", ".join(p["name"] for p in book.get("credits", []) if p.get("role", "").lower() == "author")
        values = {"title": book["title"], "author": authors,
                  "topic": book.get("level", "") + " " + book.get("description", ""),
                  "classification": book["bookId"]}
        haystack = values.get(field, " ".join(values.values()))
        if term in folded(haystack):
            local_ids.add(book["postId"])
    by_id = {book["postId"]: book for book in catalog}
    candidates = remote_ids + [book["postId"] for book in catalog if book["postId"] in local_ids and book["postId"] not in remote_ids]
    if field != "all":
        candidates = [code for code in candidates if code in local_ids]
    selected = [by_id[code] for code in candidates if code in by_id]
    return [book for book in selected if category == "all" or (book.get("level") or "Sách tiếng Việt") == category], live


@contextmanager
def db():
    connection = sqlite3.connect(DATABASE, timeout=12)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys=ON")
    try:
        with connection:
            yield connection
    finally:
        connection.close()


def initialize():
    DATABASE.parent.mkdir(parents=True, exist_ok=True)
    with db() as connection:
        connection.executescript("""
        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE, salt TEXT NOT NULL,
          password_hash TEXT NOT NULL, created_at INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS sessions (
          token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
          expires_at INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS attempts (
          bucket TEXT PRIMARY KEY, period INTEGER NOT NULL, hits INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS loans (
          id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), post_id INTEGER NOT NULL,
          borrowed_at INTEGER NOT NULL, due_at INTEGER NOT NULL, closed_at INTEGER,
          close_reason TEXT, page_index INTEGER NOT NULL DEFAULT 0);
        CREATE UNIQUE INDEX IF NOT EXISTS active_loan ON loans(user_id,post_id) WHERE closed_at IS NULL;
        CREATE INDEX IF NOT EXISTS user_loans ON loans(user_id,borrowed_at DESC);
        CREATE TABLE IF NOT EXISTS visits(day TEXT PRIMARY KEY, hits INTEGER NOT NULL DEFAULT 0);
        """)
        import library_accounts
        library_accounts.prepare(connection)
    library_accounts.bootstrap()
    threading.Thread(target=maintain_source, daemon=True, name="open-book-refresh").start()


def session_user(connection, token):
    if not token:
        return None
    return connection.execute("""SELECT u.id,u.username,u.role FROM sessions s JOIN users u ON u.id=s.user_id
        WHERE s.token_hash=? AND s.expires_at>?""",
        (hashlib.sha256(token.encode()).hexdigest(), int(time.time()))).fetchone()


def hash_password(password, salt):
    return hashlib.scrypt(password.encode(), salt=salt.encode(), n=16384, r=8, p=1).hex()


def limit_login(connection, key, maximum):
    period = int(time.time()) // 600
    count = connection.execute("""INSERT INTO attempts(bucket,period,hits) VALUES(?,?,1)
      ON CONFLICT(bucket) DO UPDATE SET period=excluded.period,
      hits=CASE WHEN attempts.period=excluded.period THEN attempts.hits+1 ELSE 1 END
      WHERE attempts.period<>excluded.period OR attempts.hits<? RETURNING hits""",
      (key, period, maximum)).fetchone()
    if not count:
        raise LibraryError("Bạn đã thử quá nhiều lần. Hãy thử lại sau ít phút.", 429)


def loan_view(row):
    book = find_book(row["post_id"])
    expired = not row["closed_at"] and row["due_at"] <= time.time()
    return {
        "id": row["id"], "postId": row["post_id"], "title": book["title"] if book else "Sách đã lưu",
        "cover": book["cover"] if book else "", "page": row["page_index"],
        "borrowedAt": row["borrowed_at"] * 1000, "dueAt": row["due_at"] * 1000,
        "closedAt": (row["closed_at"] or (row["due_at"] if expired else 0)) * 1000,
        "status": row["close_reason"] or ("expired" if expired else "active"),
    }


def api(path, method, body, token, network, query=None):
    """Return response payload, HTTP status and an optional replacement session cookie."""
    now = int(time.time())
    query = query or {}
    if path in ("/reset-password", "/change-password", "/recovery-code") or path.startswith("/admin/"):
        import library_accounts
        return library_accounts.handle(path, method, body, token, network, query)
    if method == "GET" and path == "/catalog":
        return {"books": books(), "fetchedAt": CATALOG["fetchedAt"], "cached": CATALOG.get("sourceCached", False)}, 200, None
    if method == "GET" and path == "/search":
        phrase = str(query.get("query", [""])[0]).strip()[:120]
        skip = str(query.get("_skip", ["0"])[0])
        if not skip.isdigit() or int(skip) > 10000:
            raise LibraryError("Vị trí tìm kiếm không hợp lệ.")
        found, live = search_books(phrase)
        offset = int(skip)
        return {"books": found[offset:offset+20], "meta": {"count":len(found), "skip":offset, "limit":20},
                "cached": not live}, 200, None
    match = re.fullmatch(r"/books/(\d{1,10})(/content)?", path)
    if method == "GET" and match:
        book = find_book(int(match[1]))
        if not book:
            raise LibraryError("Không tìm thấy sách.", 404)
        detail = reader(book)
        pages = []
        for page_index, page in enumerate(detail["pages"]):
            blocks = [
                {**block, "src": "/api/library/books/" + str(book["postId"]) + "/media/" + str(page_index) + "/" + str(block_index)}
                if block["type"] in ("image", "audio") else block
                for block_index, block in enumerate(page["blocks"])
            ]
            pages.append({**page, "blocks": blocks})
        return {"book": {**book, "credits": detail["credits"]}, **detail, "pages": pages}, 200, None
    with db() as connection:
        if method == "POST" and path in ("/login", "/register"):
            username = str(body.get("username", "")).strip().lower()
            password = body.get("password", "")
            if (not re.fullmatch(r"[a-z0-9][a-z0-9_.-]{2,31}", username)
                    or not isinstance(password, str) or not 12 <= len(password) <= 128):
                raise LibraryError("Tên tài khoản cần 3–32 ký tự không dấu. Mật khẩu cần 12–128 ký tự.")
            limit_login(connection, "account:" + username, 12)
            limit_login(connection, "network:" + hashlib.sha256(network.encode()).hexdigest(), 100)
            connection.commit()
            if path == "/register":
                salt = secrets.token_hex(16)
                user_id = secrets.token_hex(16)
                changed = connection.execute("""INSERT INTO users(id,username,salt,password_hash,created_at) VALUES(?,?,?,?,?)
                   ON CONFLICT(username) DO NOTHING RETURNING id""",
                   (user_id, username, salt, hash_password(password, salt), now)).fetchone()
                if not changed:
                    raise LibraryError("Tên tài khoản đã được sử dụng.", 409)
            else:
                user = connection.execute("SELECT * FROM users WHERE username=?", (username,)).fetchone()
                digest = hash_password(password, user["salt"] if user else "unknown-account")
                if not user or not hmac.compare_digest(digest, user["password_hash"]):
                    raise LibraryError("Tên tài khoản hoặc mật khẩu không đúng.", 401)
                user_id = user["id"]
            if token:
                connection.execute("DELETE FROM sessions WHERE token_hash=?", (hashlib.sha256(token.encode()).hexdigest(),))
            session = secrets.token_hex(32)
            connection.execute("DELETE FROM sessions WHERE expires_at<=?", (now,))
            connection.execute("INSERT INTO sessions VALUES(?,?,?)",
                               (hashlib.sha256(session.encode()).hexdigest(), user_id, now + 30 * DAY))
            role = connection.execute("SELECT role FROM users WHERE id=?", (user_id,)).fetchone()["role"]
            result = {"user": {"username": username, "role": role}}
            if path == "/register":
                import library_accounts
                result["recoveryCode"] = library_accounts.recovery(connection, user_id)
            return result, 201 if path == "/register" else 200, session
        if method == "POST" and path == "/logout":
            connection.execute("DELETE FROM sessions WHERE token_hash=?", (hashlib.sha256((token or "").encode()).hexdigest(),))
            return {"user": None}, 200, ""
        user = session_user(connection, token)
        if method == "GET" and path == "/session":
            return {"user": {"username": user["username"], "role": user["role"]} if user else None}, 200, None
        if not user:
            raise LibraryError("Bạn cần đăng nhập để lưu lượt mượn và vị trí đọc.", 401)
        user_id = user["id"]
        if method == "GET" and path == "/loans":
            rows = connection.execute("SELECT * FROM loans WHERE user_id=? ORDER BY borrowed_at DESC", (user_id,))
            return {"loans": [loan_view(row) for row in rows]}, 200, None
        if method == "POST" and path == "/loans":
            post_id = body.get("postId")
            book = find_book(post_id) if type(post_id) is int else None
            if not book:
                raise LibraryError("Không tìm thấy sách.", 404)
            reader(book)
            connection.execute("""UPDATE loans SET closed_at=due_at,close_reason='expired'
              WHERE user_id=? AND post_id=? AND closed_at IS NULL AND due_at<=?""", (user_id, post_id, now))
            loan_id = secrets.token_hex(16)
            changed = connection.execute("""INSERT INTO loans(id,user_id,post_id,borrowed_at,due_at)
              VALUES(?,?,?,?,?) ON CONFLICT(user_id,post_id) WHERE closed_at IS NULL DO NOTHING
              RETURNING *""", (loan_id, user_id, post_id, now, now + 14 * DAY)).fetchone()
            if changed:
                return {"loan": loan_view(changed)}, 201, None
            row = connection.execute("""SELECT * FROM loans WHERE user_id=? AND post_id=? AND closed_at IS NULL""",
                                     (user_id, post_id)).fetchone()
            return {"loan": loan_view(row)}, 200, None
        match = re.fullmatch(r"/loans/([a-f0-9]{32})/(progress|return)", path)
        if match and method == "POST":
            row = connection.execute("SELECT * FROM loans WHERE id=? AND user_id=?", (match[1], user_id)).fetchone()
            if not row:
                raise LibraryError("Không tìm thấy phiếu mượn.", 404)
            if match[2] == "return":
                if not row["closed_at"]:
                    reason, when = ("expired", row["due_at"]) if row["due_at"] <= now else ("returned", now)
                    connection.execute("UPDATE loans SET closed_at=?,close_reason=? WHERE id=? AND closed_at IS NULL",
                                       (when, reason, row["id"]))
            else:
                position = body.get("page")
                if row["closed_at"] or row["due_at"] <= now:
                    raise LibraryError("Phiếu mượn đã kết thúc.", 409)
                book = find_book(row["post_id"])
                if not book:
                    raise LibraryError("Sách hiện chưa có trong nguồn.",404)
                if type(position) is not int or not 0 <= position < len(reader(book)["pages"]):
                    raise LibraryError("Số trang không hợp lệ.")
                changed = connection.execute("""UPDATE loans SET page_index=? WHERE id=? AND user_id=?
                  AND closed_at IS NULL AND due_at>?""", (position, row["id"], user_id, int(time.time())))
                if not changed.rowcount:
                    raise LibraryError("Phiếu mượn đã kết thúc.", 409)
            updated = connection.execute("SELECT * FROM loans WHERE id=?", (row["id"],)).fetchone()
            return {"loan": loan_view(updated)}, 200, None
    raise LibraryError("Không tìm thấy chức năng.", 404)


def record_visit():
    today = datetime.now(timezone(timedelta(hours=7))).date().isoformat()
    with db() as connection:
        connection.execute("INSERT INTO visits(day,hits) VALUES(?,1) ON CONFLICT(day) DO UPDATE SET hits=hits+1", (today,))


def activity_stats():
    today = datetime.now(timezone(timedelta(hours=7))).date()
    yesterday = (today - timedelta(days=1)).isoformat()
    month = today.strftime("%Y-%m")
    previous_month = (today.replace(day=1) - timedelta(days=1)).strftime("%Y-%m")
    with db() as connection:
        totals = dict(connection.execute("SELECT day,hits FROM visits"))
    return {
        "today": totals.get(today.isoformat(), 0), "yesterday": totals.get(yesterday, 0),
        "month": sum(count for day, count in totals.items() if day.startswith(month)),
        "lastMonth": sum(count for day, count in totals.items() if day.startswith(previous_month)),
        "total": sum(totals.values()),
    }
