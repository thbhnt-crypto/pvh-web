"""Run only this workspace's portal and library, with workspace-owned processes."""
from __future__ import annotations

import argparse
import importlib.util
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import time
from urllib.error import URLError
from urllib.request import urlopen
import webbrowser

ROOT = Path(__file__).resolve().parents[1]
PORTAL = ROOT / "web-chinh"
LIBRARY = ROOT / "thu-vien-so"


def available(port: int) -> bool:
    with socket.socket() as connection:
        connection.settimeout(.3)
        return connection.connect_ex(("127.0.0.1", port)) != 0


def wait_for(url: str, process: subprocess.Popen, timeout: int = 40) -> None:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise RuntimeError("Máy chủ dừng trước khi sẵn sàng. Xem log trong .local/.")
        try:
            with urlopen(url, timeout=2) as response:
                if response.status == 200:
                    return
        except (OSError, URLError):
            pass
        time.sleep(.3)
    raise RuntimeError("Hết thời gian chờ máy chủ: " + url)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--portal-port", type=int, default=8800)
    parser.add_argument("--library-port", type=int, default=5180)
    parser.add_argument("--no-browser", action="store_true")
    parser.add_argument("--check", action="store_true", help="Start, smoke-check, then stop owned servers")
    args = parser.parse_args()
    if args.portal_port == args.library_port:
        raise RuntimeError("Hai máy chủ cần hai cổng khác nhau.")
    for port in (args.portal_port, args.library_port):
        if not 1024 <= port <= 65535 or not available(port):
            raise RuntimeError(f"Cổng {port} không hợp lệ hoặc đang được dùng. Dừng cửa sổ chạy bản này hoặc chọn cổng khác.")
    for module in ("requests", "bs4"):
        if importlib.util.find_spec(module) is None:
            raise RuntimeError("Thiếu thư viện Python. Chạy setup.cmd trước.")
    node = shutil.which("node")
    if not node:
        raise RuntimeError("Cần Node.js 24 trở lên trong PATH.")
    subprocess.run([node, "--input-type=module", "-e", "import {DatabaseSync} from 'node:sqlite';"], check=True)
    subprocess.run([node, "scripts/build.mjs"], cwd=PORTAL, check=True)

    state = ROOT / ".local"
    state.mkdir(exist_ok=True)
    portal_origin = f"http://127.0.0.1:{args.portal_port}"
    library_origin = f"http://127.0.0.1:{args.library_port}"
    env = dict(os.environ, PYTHONUTF8="1", PYTHONUNBUFFERED="1", LIBRARY_PREVIEW_ORIGIN=library_origin,
               # PUBLIC_ORIGIN: địa chỉ người dùng mở (pvh-web đặt http://127.0.0.1:5173); mặc định là cổng trường.
               PORTAL_ORIGIN=os.environ.get("PUBLIC_ORIGIN", portal_origin), PORTAL_DB_PATH=str(PORTAL / ".local/questions.sqlite"),
               LIBRARY_DB_PATH=str(LIBRARY / "data/library.sqlite"), LIBRARY_DATA_PATH=str(LIBRARY / "data/open-books.json"))
    children = []
    try:
        with (state / "library.log").open("a", encoding="utf-8") as library_log, (state / "portal.log").open("a", encoding="utf-8") as portal_log:
            library_process = subprocess.Popen([sys.executable, "-X", "utf8", "server.py", "--port", str(args.library_port)],
                                               cwd=LIBRARY, env=env, stdout=library_log, stderr=subprocess.STDOUT)
            children.append(library_process)
            wait_for(library_origin + "/api/status", library_process)
            portal_process = subprocess.Popen([node, "--use-system-ca", "scripts/preview.mjs", str(args.portal_port)],
                                              cwd=PORTAL, env=env, stdout=portal_log, stderr=subprocess.STDOUT)
            children.append(portal_process)
            wait_for(portal_origin + "/thu-vien-so/api/status", portal_process)
            print("Web chính: " + portal_origin + "/", flush=True)
            print("Thư viện: " + portal_origin + "/thu-vien-so/", flush=True)
            print("Mã nguồn đang chạy: " + str(ROOT), flush=True)
            if args.check:
                checks = []
                for path in ("/", "/lienhe", "/thu-vien-so/", "/thu-vien-so/huong-dan", "/thu-vien-so/api/library/catalog",
                             "/thu-vien-so/api/textbooks/catalog?grade=10", "/thu-vien-so/api/resources/catalog",
                             "/thu-vien-so/assets/cdn.dlib.vn/web/templates/general/plugins/OwlCarousel2-2.3.4/dist/owl.carousel.min.js",
                             "/thu-vien-so/assets/cdn.dlib.vn/web/templates/general/plugins/OwlCarousel2-2.3.4/dist/assets/owl.carousel.min.css"):
                    with urlopen(portal_origin + path, timeout=30) as response:
                        payload = response.read()
                        assert response.status == 200 and payload, path
                        if "/api/" in path:
                            assert isinstance(json.loads(payload), (dict, list)), path
                        checks.append({"path": path, "status": response.status, "bytes": len(payload)})
                (ROOT / "docs/KIEM_TRA_KHOI_DONG.json").write_text(json.dumps({"checks": checks, "scope": "HTTP startup and integrated routes; not a full UI or account/loan regression"}, ensure_ascii=False, indent=2), encoding="utf-8")
                print(f"Đạt {len(checks)} kiểm tra khởi động/đường dẫn; dừng hai máy chủ kiểm tra.", flush=True)
                return 0
            if not args.no_browser:
                webbrowser.open(portal_origin + "/")
            print("Giữ cửa sổ này mở. Bấm Ctrl+C để dừng bản local này.", flush=True)
            while True:
                if any(process.poll() is not None for process in children):
                    raise RuntimeError("Một máy chủ đã dừng. Xem .local/library.log và .local/portal.log.")
                time.sleep(.5)
    except KeyboardInterrupt:
        print("Đang dừng bản local.", flush=True)
    finally:
        for process in reversed(children):
            if process.poll() is None:
                process.terminate()
                try:
                    process.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait(timeout=5)
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (RuntimeError, OSError, subprocess.CalledProcessError) as error:
        print(str(error), file=sys.stderr)
        raise SystemExit(1)
