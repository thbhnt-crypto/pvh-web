"""Password recovery, library administration and owner bootstrap."""
from __future__ import annotations

import hashlib
import hmac
import json
import re
import secrets
import threading
import time

import library_backend as library

SYNC_LOCK = threading.Lock()
SYNC_STATE = {"running": False, "completedAt": 0}


def prepare(connection):
    columns = {row["name"] for row in connection.execute("PRAGMA table_info(users)")}
    if "role" not in columns:
        connection.execute("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user'")
    connection.executescript("""
    CREATE TABLE IF NOT EXISTS recovery_codes (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      code_hash TEXT NOT NULL, created_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS library_settings (
      key TEXT PRIMARY KEY, value TEXT NOT NULL);
    """)


def recovery(connection, user_id):
    code = secrets.token_hex(16).upper()
    connection.execute("""INSERT INTO recovery_codes(user_id,code_hash,created_at) VALUES(?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET code_hash=excluded.code_hash,created_at=excluded.created_at""",
      (user_id, hashlib.sha256(code.encode()).hexdigest(), int(time.time())))
    return "PVH-" + "-".join(code[i:i + 4] for i in range(0, len(code), 4))


def credentials_file():
    return library.DATABASE.with_name(library.DATABASE.stem + "-admin-access.txt")


def bootstrap():
    with library.db() as connection:
        if connection.execute("SELECT id FROM users WHERE role='admin' LIMIT 1").fetchone():
            return False
        username = "thuvien_admin"
        if connection.execute("SELECT id FROM users WHERE username=?", (username,)).fetchone():
            username += "_" + secrets.token_hex(3)
        password = secrets.token_urlsafe(20)
        salt = secrets.token_hex(16)
        user_id = secrets.token_hex(16)
        connection.execute("INSERT INTO users(id,username,salt,password_hash,created_at,role) VALUES(?,?,?,?,?,'admin')",
                           (user_id, username, salt, library.hash_password(password, salt), int(time.time())))
        code = recovery(connection, user_id)
        credentials_file().write_text(
            "Tài khoản quản trị Thư viện THPT Phan Văn Hớn\n"
            "Trang quản trị: http://127.0.0.1:5180/quan-tri\n"
            "Tên đăng nhập: " + username + "\nMật khẩu khởi tạo: " + password +
            "\nMã khôi phục dùng một lần: " + code +
            "\nĐăng nhập và đổi mật khẩu ở mục Bảo mật tài khoản.\n", encoding="utf-8")
        return True


def password(value):
    if not isinstance(value, str) or not 12 <= len(value) <= 128:
        raise library.LibraryError("Mật khẩu mới cần 12–128 ký tự.")
    return value


def verify_password(connection, user_id, supplied):
    row = connection.execute("SELECT * FROM users WHERE id=?", (user_id,)).fetchone()
    if (not row or not isinstance(supplied, str) or len(supplied) > 128
            or not hmac.compare_digest(library.hash_password(supplied, row["salt"]), row["password_hash"])):
        raise library.LibraryError("Mật khẩu hiện tại không đúng.", 401)
    return row


def new_session(connection, user_id, now):
    token = secrets.token_hex(32)
    connection.execute("DELETE FROM sessions WHERE user_id=?", (user_id,))
    connection.execute("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)",
                       (hashlib.sha256(token.encode()).hexdigest(), user_id, now + 30 * library.DAY))
    return token


def contact(connection):
    row = connection.execute("SELECT value FROM library_settings WHERE key='contact'").fetchone()
    if row:
        return json.loads(row["value"])
    return {
        "address": "Khu tái định cư 38ha, phường Đông Hưng Thuận, Thành phố Hồ Chí Minh",
        "phone": "", "email": "", "website": "https://thptphanvanhon.hcm.edu.vn/",
        "contactUrl": "https://thptphanvanhon.hcm.edu.vn/lienhe",
        "source": "https://baocaonhanh.hcm.edu.vn/csgd/phuong/so",
        "sourceTitle": "Cổng Báo cáo nhanh · Sở GD&ĐT TP.HCM",
    }


def get_contact():
    with library.db() as connection:
        return contact(connection)


def reset(body, network):
    now = int(time.time())
    username = str(body.get("username", "")).strip().lower()[:32]
    new_password = password(body.get("newPassword"))
    code = re.sub(r"[-\s]", "", str(body.get("recoveryCode", "")).upper())
    if code.startswith("PVH"):
        code = code[3:]
    with library.db() as connection:
        library.limit_login(connection, "reset:" + username, 10)
        library.limit_login(connection, "reset-network:" + hashlib.sha256(network.encode()).hexdigest(), 40)
        connection.commit()
        connection.execute("BEGIN IMMEDIATE")
        row = connection.execute("""SELECT u.id,r.code_hash FROM users u JOIN recovery_codes r ON r.user_id=u.id
          WHERE u.username=?""", (username,)).fetchone()
        digest = hashlib.sha256(code.encode()).hexdigest()
        if not re.fullmatch(r"[A-F0-9]{32}", code) or not row or not hmac.compare_digest(digest, row["code_hash"]):
            raise library.LibraryError("Tên tài khoản hoặc mã khôi phục không đúng.", 401)
        salt = secrets.token_hex(16)
        connection.execute("UPDATE users SET salt=?,password_hash=? WHERE id=?",
                           (salt, library.hash_password(new_password, salt), row["id"]))
        connection.execute("DELETE FROM sessions WHERE user_id=?", (row["id"],))
        connection.execute("DELETE FROM recovery_codes WHERE user_id=?", (row["id"],))
    return {"reset": True}, 200, ""


def synchronize():
    import news_source
    if not SYNC_LOCK.acquire(blocking=False):
        return
    SYNC_STATE["running"] = True
    try:
        library.refresh()
        news_source.refresh()
    finally:
        SYNC_STATE.update(running=False, completedAt=int(time.time()))
        SYNC_LOCK.release()


def page_offset(query):
    value = str(query.get("skip", ["0"])[0])
    if not value.isdigit() or int(value) > 1000000:
        raise library.LibraryError("Trang dữ liệu chưa hợp lệ.")
    return int(value)


def handle(path, method, body, token, network, query):
    if method == "POST" and path == "/reset-password":
        return reset(body, network)
    with library.db() as connection:
        user = library.session_user(connection, token)
        if not user:
            raise library.LibraryError("Đăng nhập để tiếp tục.", 401)
        now = int(time.time())
        if method == "POST" and path in ("/change-password", "/recovery-code"):
            row = verify_password(connection, user["id"], body.get("currentPassword"))
            if path == "/recovery-code":
                return {"recoveryCode": recovery(connection, user["id"])}, 200, None
            fresh = password(body.get("newPassword"))
            salt = secrets.token_hex(16)
            changed = connection.execute("""UPDATE users SET salt=?,password_hash=?
              WHERE id=? AND password_hash=?""",
              (salt, library.hash_password(fresh, salt), user["id"], row["password_hash"]))
            if not changed.rowcount:
                raise library.LibraryError("Tài khoản vừa thay đổi. Hãy đăng nhập lại.", 409)
            replacement = new_session(connection, user["id"], now)
            return {"changed": True}, 200, replacement
        if not path.startswith("/admin/"):
            raise library.LibraryError("Không tìm thấy chức năng.", 404)
        if user["role"] != "admin":
            raise library.LibraryError("Tài khoản cần quyền quản trị thư viện.", 403)
        if method == "GET" and path == "/admin/summary":
            import news_source
            import library_resources
            import library_textbooks
            counts = connection.execute("""SELECT COUNT(*) total,
              SUM(CASE WHEN closed_at IS NULL AND due_at>? THEN 1 ELSE 0 END) active,
              SUM(CASE WHEN close_reason='returned' THEN 1 ELSE 0 END) returned,
              SUM(CASE WHEN close_reason='expired' OR (closed_at IS NULL AND due_at<=?) THEN 1 ELSE 0 END) expired
              FROM loans""", (now, now)).fetchone()
            return {
                "users": connection.execute("SELECT COUNT(*) FROM users").fetchone()[0],
                "books": len(library.books()), "textbooks": len(library_textbooks.cached_books()), "resources": len(library_resources.resources()), "loans": {key: counts[key] or 0 for key in counts.keys()},
                "catalogCheckedAt": library.CATALOG.get("fetchedAt"), "news": news_source.snapshot(),
                "sync": dict(SYNC_STATE), "contact": contact(connection),
            }, 200, None
        if method == "GET" and path == "/admin/users":
            keyword = str(query.get("key", [""])[0]).strip().lower()[:50]
            offset = page_offset(query)
            rows = connection.execute("""SELECT u.id,u.username,u.role,u.created_at,
              (SELECT COUNT(*) FROM loans l WHERE l.user_id=u.id AND l.closed_at IS NULL AND l.due_at>?) active_loans
              FROM users u WHERE instr(u.username,?)>0 ORDER BY u.created_at DESC,u.id LIMIT 50 OFFSET ?""",
              (now, keyword, offset)).fetchall()
            total = connection.execute("SELECT COUNT(*) FROM users WHERE instr(username,?)>0", (keyword,)).fetchone()[0]
            return {"users": [dict(row) for row in rows], "total": total, "skip": offset, "limit": 50}, 200, None
        if method == "GET" and path == "/admin/loans":
            state = query.get("status", ["all"])[0]
            condition = {
                "active": "l.closed_at IS NULL AND l.due_at>" + str(now),
                "returned": "l.close_reason='returned'",
                "expired": "(l.close_reason='expired' OR (l.closed_at IS NULL AND l.due_at<=" + str(now) + "))",
            }.get(state, "1=1")
            offset = page_offset(query)
            rows = connection.execute("""SELECT l.*,u.username FROM loans l JOIN users u ON u.id=l.user_id
              WHERE """ + condition + " ORDER BY l.borrowed_at DESC,l.id LIMIT 50 OFFSET ?", (offset,)).fetchall()
            total = connection.execute("SELECT COUNT(*) FROM loans l WHERE " + condition).fetchone()[0]
            return {"loans": [{**library.loan_view(row), "username": row["username"]} for row in rows],
                    "total": total, "skip": offset, "limit": 50}, 200, None
        if method == "POST" and path == "/admin/sync":
            if not SYNC_STATE["running"]:
                threading.Thread(target=synchronize, daemon=True, name="admin-source-sync").start()
            return {"started": True}, 202, None
        if method == "POST" and path == "/admin/contact":
            value = {}
            for key, maximum in (("address", 350), ("phone", 45), ("email", 160), ("website", 250),
                                 ("contactUrl", 250), ("source", 350), ("sourceTitle", 160)):
                value[key] = str(body.get(key, "")).strip()[:maximum]
            if value["email"] and not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", value["email"]):
                raise library.LibraryError("Email chưa hợp lệ.")
            if value["phone"] and not re.fullmatch(r"[+0-9() .-]{5,45}", value["phone"]):
                raise library.LibraryError("Số điện thoại chưa hợp lệ.")
            from urllib.parse import urlsplit
            for key in ("website", "contactUrl", "source"):
                if value[key]:
                    url = urlsplit(value[key])
                    if url.scheme != "https" or not url.hostname or url.username or url.password:
                        raise library.LibraryError("Liên kết cần dùng HTTPS hợp lệ.")
            connection.execute("""INSERT INTO library_settings(key,value) VALUES('contact',?)
              ON CONFLICT(key) DO UPDATE SET value=excluded.value""", (json.dumps(value, ensure_ascii=False),))
            return {"contact": value}, 200, None
        match = re.fullmatch(r"/admin/users/([a-f0-9]{32})/recovery", path)
        if method == "POST" and match:
            verify_password(connection, user["id"], body.get("currentPassword"))
            if not connection.execute("SELECT id FROM users WHERE id=?", (match[1],)).fetchone():
                raise library.LibraryError("Không tìm thấy tài khoản.", 404)
            return {"recoveryCode": recovery(connection, match[1])}, 200, None
        match = re.fullmatch(r"/admin/loans/([a-f0-9]{32})/return", path)
        if method == "POST" and match:
            row = connection.execute("SELECT * FROM loans WHERE id=?", (match[1],)).fetchone()
            if not row:
                raise library.LibraryError("Không tìm thấy phiếu.", 404)
            if not row["closed_at"]:
                when = row["due_at"] if row["due_at"] <= now else now
                reason = "expired" if row["due_at"] <= now else "returned"
                connection.execute("UPDATE loans SET closed_at=?,close_reason=? WHERE id=? AND closed_at IS NULL",
                                   (when, reason, row["id"]))
            return {"returned": True}, 200, None
    raise library.LibraryError("Không tìm thấy chức năng.", 404)
