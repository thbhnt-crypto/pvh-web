"""Read-only smoke checks against the standalone review instance."""
import json
import re
import sqlite3
from pathlib import Path
import requests

root = Path(__file__).resolve().parent
base = "http://127.0.0.1:5180"
paths = ["/", "/tra-cuu-truc-tuyen", "/tai-lieu-thpt", "/tai-khoan/bao-mat", "/quen-mat-khau", "/quan-tri"]
status = {path: requests.get(base + path, timeout=15).status_code for path in paths}
assert all(value == 200 for value in status.values())
assert len(requests.get(base + "/api/library/catalog", timeout=15).json()["books"]) == 190
private = (root / "data/library-admin-access.txt").read_text("utf-8")
username = re.search(r"Tên đăng nhập: (.*)", private)[1].strip()
password = re.search(r"Mật khẩu khởi tạo: (.*)", private)[1].strip()
session = requests.Session()
response = session.post(base + "/api/library/login", headers={"Origin": base}, json={"username": username, "password": password}, timeout=15)
assert response.status_code == 200 and response.json()["user"]["role"] == "admin"
summary = session.get(base + "/api/library/admin/summary", timeout=15).json()
assert summary["resources"] == 8
session.post(base + "/api/library/logout", headers={"Origin": base}, json={}, timeout=15)
with sqlite3.connect(root / "data/library-before-account-upgrade.sqlite") as old, sqlite3.connect(root / "data/library.sqlite") as current:
    for table in ("users", "loans"):
        assert {row[0] for row in old.execute("SELECT id FROM " + table)} <= {row[0] for row in current.execute("SELECT id FROM " + table)}
assert requests.get("http://127.0.0.1:5175/completion-2026-11-24/", timeout=10).status_code == 200
out = {"routes": status, "books": 190, "resources": 8, "adminLogin": True, "existingUsersPreserved": True, "existingLoansPreserved": True, "standalone": True, "reviewStatus": 200}
(root / "evidence/completion-2026-11-24/main-smoke.json").write_text(json.dumps(out, indent=2), "utf-8")
print(json.dumps(out))
