"""School library preview with public books, accounts and reading progress."""
import argparse
import os
import json
import mimetypes
import re
from http.cookies import SimpleCookie
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from pathlib import Path
from urllib.parse import urlsplit, parse_qs, unquote

import library_backend as library
import library_pages as pages
import library_epub
import library_media
import library_resources
import library_textbooks
import library_textbook_pages
import news_source as news

ROOT = Path(__file__).resolve().parent
PUBLIC = ROOT / "public"
ASSET_TYPES = {entry["local"]: entry.get("content_type")
               for entry in json.loads((ROOT / "data/assets.json").read_text("utf-8")).values()}


class Handler(BaseHTTPRequestHandler):
    server_version = "SchoolLibrary/2.0"

    def send(self, body, content_type="text/html; charset=utf-8", status=200, cookie=None, download=None):
        if isinstance(body, str):
            body = body.encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        if download:
            self.send_header("Content-Disposition", 'attachment; filename="' + download + '"')
        if content_type.startswith(("text/html", "application/json")):
            self.send_header("Cache-Control", "no-store")
        if cookie is not None:
            session = (library.SESSIONS + "=" + cookie + "; Path=/api/library; HttpOnly; SameSite=Lax; Max-Age="
                       + ("2592000" if cookie else "0"))
            self.send_header("Set-Cookie", session)
        self.send_header("Content-Security-Policy",
            "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'unsafe-eval'; "
            "style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://content.digitallibrary.io "
            "https://digitallibrary.io https://www.digitallibrary.io https://cdn.dlib.vn https://*.hcm.edu.vn https://filethpt.hcm.shieldix.app https://vqa.moet.gov.vn https://taphuan.nxbgd.vn https://cdn3.olm.vn https://assets.openstax.org; "
            "font-src 'self' data:; media-src 'self' https://content.digitallibrary.io https://digitallibrary.io; connect-src 'self'; frame-src 'self' https://www.youtube.com "
            "https://www.youtube-nocookie.com; object-src 'none'; base-uri 'self'; form-action 'self'")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def html(self, soup, status=200):
        if self.command != "HEAD" and status == 200:
            library.record_visit()
            if soup.select_one(".timeline"):
                stats = library.activity_stats()
                for metric, key in zip(soup.select(".timeline-rows .counter"), ("today","yesterday","month","lastMonth")):
                    metric.string = format(stats[key], ",")
                soup.select_one(".timeline .center-abs.counter").string = format(stats["total"], ",")
        self.send(str(pages.brand(soup)), status=status)

    def redirect(self, path):
        self.send_response(302)
        self.send_header("Location", path)
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_HEAD(self):
        self.do_GET()

    def serve_api(self):
        path = urlsplit(self.path).path
        body = {}
        if self.command == "POST":
            allowed = {"http://127.0.0.1:" + str(self.server.server_port),
                       "http://localhost:" + str(self.server.server_port)}
            if self.headers.get("Origin") not in allowed:
                raise library.LibraryError("Yêu cầu cần gửi từ trang thư viện.", 403)
            size = int(self.headers.get("Content-Length", "0"))
            if size > 4096 or size < 0:
                self.close_connection = True
                raise library.LibraryError("Dữ liệu quá dài.", 413)
            if size:
                if not self.headers.get("Content-Type", "").lower().startswith("application/json"):
                    raise library.LibraryError("Định dạng dữ liệu không hợp lệ.")
                try:
                    body = json.loads(self.rfile.read(size))
                except ValueError:
                    raise library.LibraryError("Dữ liệu không hợp lệ.")
                if not isinstance(body, dict):
                    raise library.LibraryError("Dữ liệu không hợp lệ.")
        cookies = SimpleCookie()
        try:
            cookies.load(self.headers.get("Cookie", ""))
        except Exception:
            pass
        token = cookies.get(library.SESSIONS)
        result, status, cookie = library.api(path.removeprefix("/api/library"), self.command, body,
                                            token.value if token else "", self.client_address[0], parse_qs(urlsplit(self.path).query))
        self.send(json.dumps(result, ensure_ascii=False), "application/json; charset=utf-8", status, cookie)

    def do_GET(self):
        try:
            self.route_get()
        except library.LibraryError as error:
            self.send(json.dumps({"error": str(error)}, ensure_ascii=False), "application/json; charset=utf-8", error.status)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            pass
        except Exception as error:
            print("Library request:", type(error).__name__, str(error)[:180], flush=True)
            self.send("Thư viện đang gián đoạn. Vui lòng tải lại trang.", status=503)

    def media(self, data, content_type, filename=None):
        is_file = isinstance(data, Path)
        total = data.stat().st_size if is_file else len(data)
        status = 200
        start, end = 0, total - 1
        value = self.headers.get("Range")
        if value:
            match = re.fullmatch(r"bytes=(\d*)-(\d*)", value)
            if not match or not (match[1] or match[2]):
                self.send_response(416)
                self.send_header("Content-Range", "bytes */" + str(total))
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            if match[1]:
                start = int(match[1])
                end = min(total - 1, int(match[2])) if match[2] else total - 1
            else:
                start = max(0, total - int(match[2]))
            if start >= total or start > end:
                self.send_response(416)
                self.send_header("Content-Range", "bytes */" + str(total))
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            status = 206
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(end - start + 1))
        self.send_header("Accept-Ranges", "bytes")
        if filename:
            self.send_header("Content-Disposition", 'attachment; filename="' + filename + '"')
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "public, max-age=300")
        if status == 206:
            self.send_header("Content-Range", "bytes " + str(start) + "-" + str(end) + "/" + str(total))
        self.end_headers()
        if self.command != "HEAD":
            if is_file:
                with data.open("rb") as source:
                    source.seek(start)
                    remaining = end - start + 1
                    while remaining:
                        chunk = source.read(min(262144, remaining))
                        if not chunk:
                            break
                        self.wfile.write(chunk)
                        remaining -= len(chunk)
            else:
                self.wfile.write(data[start:end + 1])

    def route_get(self):
        parsed = urlsplit(self.path)
        path = parsed.path
        params = parse_qs(parsed.query)
        if path.rstrip("/") == "/lienhe":
            self.redirect(os.environ.get("PORTAL_ORIGIN", "http://127.0.0.1:8800").rstrip("/") + "/lienhe")
            return
        if path == "/api/textbooks/catalog":
            grade = params.get("grade", ["10"])[0]
            if grade not in ("10", "11", "12"):
                raise library.LibraryError("Chọn lớp 10, 11 hoặc 12.")
            data = library_textbooks.catalogue(int(grade), params.get("collection", ["thong-nhat"])[0])
            self.send(json.dumps(data, ensure_ascii=False), "application/json; charset=utf-8")
            return
        textbook_api = re.fullmatch(r"/api/textbooks/books/(\d{1,14})(/content)?", path)
        if textbook_api:
            data = library_textbooks.reader(textbook_api[1]) if textbook_api[2] else {"book": library_textbooks.find(textbook_api[1])}
            self.send(json.dumps(data, ensure_ascii=False), "application/json; charset=utf-8")
            return
        if path == "/sach-giao-khoa":
            self.html(library_textbook_pages.catalog())
            return
        textbook_page = re.fullmatch(r"/sach-giao-khoa/(\d{1,14})(/doc)?", path)
        if textbook_page:
            library_textbooks.find(textbook_page[1])
            self.html(library_textbook_pages.reader(textbook_page[1]) if textbook_page[2] else library_textbook_pages.detail(textbook_page[1]))
            return
        if path == "/api/resources/catalog":
            self.send(json.dumps({"books": library_resources.resources(), "delivery": "on-demand-streaming"}, ensure_ascii=False), "application/json; charset=utf-8")
            return
        resource_file = re.fullmatch(r"/api/resources/([a-z0-9-]+)/(pdf|cover)", path)
        if resource_file:
            item = library_resources.find(resource_file[1])
            if not item:
                raise library.LibraryError("Không tìm thấy học liệu.", 404)
            if resource_file[2] == "cover":
                self.send(*library_resources.cover(item))
            else:
                with library_resources.open_pdf(item, "HEAD" if self.command == "HEAD" else "GET", self.headers.get("Range")) as upstream:
                    self.send_response(upstream.status_code)
                    for name in ("Content-Type", "Content-Length", "Content-Range", "Accept-Ranges"):
                        if name in upstream.headers:
                            self.send_header(name, upstream.headers[name])
                    self.send_header("Cache-Control", "no-store")
                    self.send_header("X-Content-Type-Options", "nosniff")
                    if params.get("download") == ["1"]:
                        self.send_header("Content-Disposition", 'attachment; filename="' + item["id"] + '.pdf"')
                    self.end_headers()
                    if self.command != "HEAD":
                        for chunk in upstream.iter_content(65536):
                            self.wfile.write(chunk)
            return
        if path == "/tai-lieu-thpt":
            self.html(pages.resource_catalog(params))
            return
        resource_page = re.fullmatch(r"/tai-lieu-thpt/([a-z0-9-]+)(/doc)?", path)
        if resource_page:
            item = library_resources.find(resource_page[1])
            if not item:
                raise library.LibraryError("Không tìm thấy học liệu.", 404)
            self.html(pages.resource_detail(item, bool(resource_page[2])))
            return
        cover_match = re.fullmatch(r"/api/library/books/(\d{1,10})/cover", path)
        media_match = re.fullmatch(r"/api/library/books/(\d{1,10})/media/(\d{1,3})/(\d{1,3})", path)
        news_image = re.fullmatch(r"/api/news/([a-f0-9]{16})/image", path)
        if cover_match or media_match:
            match = cover_match or media_match
            book = library.find_book(int(match[1]))
            if not book:
                raise library.LibraryError("Không tìm thấy sách.", 404)
            if cover_match:
                address = book["cover"]
            else:
                detail = library.reader(book)
                page_index, block_index = int(match[2]), int(match[3])
                if page_index >= len(detail["pages"]) or block_index >= len(detail["pages"][page_index]["blocks"]):
                    raise library.LibraryError("Không tìm thấy tài nguyên của sách.", 404)
                block = detail["pages"][page_index]["blocks"][block_index]
                if block["type"] not in ("image", "audio"):
                    raise library.LibraryError("Tài nguyên không phải ảnh hoặc âm thanh.", 404)
                address = block["src"]
            self.media(*library_media.read(address, library.version(book)))
            return
        if news_image:
            item = next((row for row in news.snapshot()["items"] if row["id"] == news_image[1]), None)
            if not item or not item.get("photo"):
                self.send("Nguồn bài viết chưa cung cấp ảnh.", "text/plain; charset=utf-8", status=404)
                return
            self.media(*library_media.read(item["photo"]))
            return
        download_match = re.fullmatch(r"/api/library/books/(\d{1,10})/epub",path)
        if download_match:
            book = library.find_book(int(download_match[1]))
            if not book:
                raise library.LibraryError("Không tìm thấy sách.",404)
            data, _ = library_epub.export(book)
            self.send(data,"application/epub+zip",download="gdl-" + str(book["postId"]) + ".epub")
            return
        if path.startswith("/api/library/"):
            self.serve_api()
            return
        if path == "/api/history":
            self.send(json.dumps({"messages": [], "data": []}), "application/json")
            return
        if path == "/api/news":
            self.send(json.dumps(news.snapshot(), ensure_ascii=False), "application/json; charset=utf-8")
            return
        if path == "/api/status":
            self.send(json.dumps({"catalog_records": len(library.books()), "captured_routes": len(pages.ROUTES),
                                 "accounts": True, "source": "Global Digital Library"}), "application/json")
            return
        if path == "/":
            self.html(pages.homepage())
            return
        if path.rstrip("/") == "/tra-cuu-truc-tuyen":
            self.html(pages.search(params))
            return
        book_match = re.fullmatch(r"/(sach|doc-sach)/(\d{1,10})/?", path)
        if book_match:
            book = library.find_book(int(book_match[2]))
            if not book:
                self.send("Không tìm thấy sách. <a href='/tra-cuu-truc-tuyen'>Tra cứu lại</a>", status=404)
                return
            self.html(pages.detail(book) if book_match[1] == "sach" else pages.reading(book))
            return
        if path.rstrip("/") == "/app":
            self.html(pages.account())
            return
        if path.rstrip("/") == "/app/login":
            self.html(pages.login())
            return
        if path == "/tai-khoan/bao-mat":
            self.html(pages.security())
            return
        if path == "/quen-mat-khau":
            self.html(pages.reset_password())
            return
        if path == "/quan-tri":
            self.html(pages.admin())
            return
        if path.startswith(("/tra-cuu-truc-tuyen/", "/app/doc-sach/")):
            self.redirect("/tra-cuu-truc-tuyen")
            return
        route = path + ("?" + parsed.query if parsed.query else "")
        if news.is_route(route):
            self.html(pages.news_page(route))
            return
        if path.startswith("/huong-dan"):
            self.html(pages.guide(path))
            return
        if path == "/gioi-thieu":
            self.html(pages.about())
            return
        if path.startswith(("/danh-muc/", "/hoat-dong-thu-vien/")):
            self.redirect("/danh-muc/tin-tuc-su-kien")
            return
        if route in pages.ROUTES or path in pages.ROUTES:
            self.html(pages.document(route if route in pages.ROUTES else path))
            return
        target = (PUBLIC / unquote(path).lstrip("/")).resolve()
        if target.is_relative_to(PUBLIC.resolve()) and target.is_file() and not target.name.endswith(".meta.json"):
            content_type = ASSET_TYPES.get("/" + str(target.relative_to(PUBLIC)).replace("\\", "/"))
            content_type = content_type or mimetypes.guess_type(target.name)[0] or "application/octet-stream"
            self.send(target.read_bytes(), content_type)
            return
        self.send("Không tìm thấy trang. <a href='/'>Về thư viện</a>", status=404)

    def do_POST(self):
        try:
            if urlsplit(self.path).path.startswith("/api/library/"):
                self.serve_api()
                return
            if urlsplit(self.path).path == "/api/chat":
                answer = "Bạn có thể tra cứu sách theo tên, tác giả hoặc cấp độ. Mở một cuốn sách, chọn Mượn và đọc để lưu vị trí trong tài khoản."
                self.send(json.dumps({"answer": answer, "reply": answer, "message": answer,
                                     "data": {"answer": answer}}, ensure_ascii=False), "application/json; charset=utf-8")
                return
            self.send(json.dumps({"error": "Không tìm thấy chức năng."}), "application/json", 404)
        except library.LibraryError as error:
            self.send(json.dumps({"error": str(error)}, ensure_ascii=False), "application/json; charset=utf-8", error.status)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            pass
        except (ValueError, TypeError):
            self.send(json.dumps({"error": "Dữ liệu không hợp lệ."}), "application/json", 400)
        except Exception as error:
            print("Library action:", type(error).__name__, str(error)[:180], flush=True)
            self.send(json.dumps({"error": "Chưa thực hiện được thao tác. Hãy thử lại."}), "application/json", 503)

    def log_message(self, format, *args):
        print(self.log_date_time_string(), format % args, flush=True)


class LibraryHTTPServer(ThreadingHTTPServer):
    request_queue_size = 64
    daemon_threads = True


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=5173)
    args = parser.parse_args()
    library.initialize()
    news.initialize()
    library_textbooks.initialize()
    library_resources.initialize()
    server = LibraryHTTPServer(("127.0.0.1", args.port), Handler)
    print("Thư viện " + library.SCHOOL + " http://127.0.0.1:" + str(args.port), flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
