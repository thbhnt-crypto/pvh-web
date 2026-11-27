# Backend, dữ liệu và cách chạy bản local

Cập nhật ngày 27/11/2026. Thư mục gốc: `D:\Đồ án chuyên ngành\pvh-web\phan-van-hon-local`.

## 1. Luồng hệ thống

```mermaid
flowchart TD
    B[Trình duyệt - localhost 8800] --> N[Node HTTP - web-chinh/scripts/preview.mjs]
    N --> W[Worker JavaScript - API cổng trường]
    W --> Q[(web-chinh/.local/questions.sqlite)]
    W --> S[Nguồn tin giáo dục và cache]
    N -->|/thu-vien-so/| P[Python HTTP - thu-vien-so/server.py - cổng 5180]
    P --> L[(thu-vien-so/data/library.sqlite)]
    P --> D[Danh mục, template và cache local]
    P --> E[GDL, nguồn SGK, OpenStax và nguồn tin]
```

`scripts/run_local.py` là launcher chung. Nó xác định đường dẫn từ chính thư mục dự án, build cổng trường rồi chạy hai tiến trình với đúng cơ sở dữ liệu của bản này. Nó không tái sử dụng máy chủ ở cổng cũ. Nếu cổng đã bị chiếm, launcher báo lỗi thay vì âm thầm nối nhầm backend.

## 2. Backend web chính

| Tệp | Vai trò |
|---|---|
| `web-chinh/worker/index.js` | Router và API trang chủ, danh mục, bài viết, tìm kiếm, ảnh nguồn, văn bản và câu hỏi |
| `web-chinh/worker/official-updates.js` | Thu thập/tổng hợp nguồn chính thống và xử lý dữ liệu cập nhật |
| `web-chinh/scripts/preview.mjs` | HTTP server Node local, nạp Worker và cấp adapter SQLite tương thích cách gọi D1 |
| `web-chinh/scripts/library-preview-bridge.mjs` | Chuyển tiếp thư viện cùng origin: HTML, JS, CSS, API, cookie, redirect và ảnh |
| `web-chinh/scripts/build.mjs` | Ghép tài nguyên `public/` và module backend thành bản build local |
| `web-chinh/drizzle/0001_questions.sql` | Schema phần câu hỏi |
| `web-chinh/drizzle/0002_library.sql` | Schema thư viện Worker có sẵn từ bản cũ |

API cổng trường gồm `/api/home`, `/api/category`, `/api/article`, `/api/search`, `/api/service`, `/api/source-photo`, `/api/document`, `/api/questions` và `/api/questions/challenge`.

`worker/library-api.js`, `worker/library-source.js` và `worker/data/library.json` là phần triển khai thư viện Worker có sẵn. Luồng thư viện đầy đủ đang chạy qua `/thu-vien-so/` dùng backend Python ở thư mục kế bên. Khi phát triển tài khoản, mượn sách và trình đọc của thư viện hiện tại, sửa các module Python tương ứng và gọi API dưới `/thu-vien-so/api/`.

## 3. Backend thư viện

| Tệp | Vai trò |
|---|---|
| `thu-vien-so/server.py` | HTTP server Python, route trang/API và phục vụ tài nguyên |
| `thu-vien-so/library_backend.py` | Danh mục GDL, nội dung đọc, tài khoản, phiên đăng nhập, phiếu mượn, tiến độ và thống kê |
| `thu-vien-so/library_accounts.py` | Mật khẩu, mã khôi phục, quyền quản trị, quản lý người dùng/phiếu mượn và cấu hình liên hệ |
| `thu-vien-so/library_pages.py` | Ghép nội dung backend vào HTML template |
| `thu-vien-so/library_textbooks.py` | Bộ chuyển đổi metadata và nội dung đọc SGK từ nguồn công khai |
| `thu-vien-so/library_textbook_pages.py` | Render trang SGK |
| `thu-vien-so/library_resources.py` | Danh mục OpenStax, ảnh bìa và chuyển tiếp PDF theo yêu cầu |
| `thu-vien-so/library_media.py` | Lấy ảnh/media từ nguồn cho phép, kiểm tra và cache |
| `thu-vien-so/library_epub.py` | Xử lý EPUB từ nguồn và nội dung xuất sách |
| `thu-vien-so/news_source.py` | Lấy tin thật từ nguồn, ảnh bài và cache |

### Nhóm API thư viện

Đường dẫn gốc của Python là `/api/...`; khi mở qua web chính, thêm tiền tố `/thu-vien-so`.

| API trên cổng 8800 | Chức năng |
|---|---|
| `GET /thu-vien-so/api/library/catalog` | Danh mục sách mở |
| `GET /thu-vien-so/api/library/search` | Tìm sách |
| `/thu-vien-so/api/library/books/<id>` và các route nội dung/cover/media/epub | Chi tiết, nội dung đọc và tài nguyên sách |
| `POST /thu-vien-so/api/library/register` | Đăng ký |
| `POST /thu-vien-so/api/library/login`, `/logout` | Đăng nhập/đăng xuất |
| `GET /thu-vien-so/api/library/session` | Phiên đăng nhập |
| `GET`, `POST /thu-vien-so/api/library/loans` | Xem/tạo lượt mượn sách mở |
| Các route phiếu mượn trong `library_backend.api()` | Lưu tiến độ và trả sách |
| `/thu-vien-so/api/library/admin/...` | Quản trị theo quyền tài khoản |
| `GET /thu-vien-so/api/textbooks/catalog?grade=10` | Danh mục SGK lớp 10; có lớp 11, 12 và bộ sưu tập |
| `GET /thu-vien-so/api/textbooks/books/<id>/content` | Manifest nội dung SGK để đọc theo trang |
| `GET /thu-vien-so/api/resources/catalog` | Học liệu OpenStax |
| `/thu-vien-so/api/resources/<slug>/cover`, `/pdf` | Bìa/PDF tham khảo |
| `GET /thu-vien-so/api/news` | Tin được backend tổng hợp |
| `GET /thu-vien-so/api/status` | Trạng thái nguồn/dữ liệu |

Chi tiết method, tham số và ràng buộc nghiệp vụ phải đối chiếu `server.py`, `library_backend.py`, `library_accounts.py` khi sửa. Không hoán đổi post ID, H5P ID và book ID của GDL.

## 4. Dữ liệu lưu ở đâu?

| Đường dẫn | Nội dung |
|---|---|
| `web-chinh/.local/questions.sqlite` | SQLite cổng trường; có thể chứa cả bảng của thư viện Worker cũ |
| `thu-vien-so/data/library.sqlite` | SQLite của thư viện Python đang dùng: users, sessions, attempts, loans, visits, recovery_codes, library_settings |
| `thu-vien-so/data/open-books.json` | Danh mục sách GDL và dữ liệu nội dung đã cache |
| `thu-vien-so/data/textbook-metadata/` | Metadata SGK lớp 10–12 và manifest trang đọc đã cache |
| `thu-vien-so/data/thpt-resources.json` | Danh mục học liệu THPT/OpenStax |
| `thu-vien-so/data/thpt-news.json` | Cache tin thư viện |
| `thu-vien-so/data/pages/`, `data/local-pages.json`, `data/assets.json` | Template, bản đồ trang và tài nguyên đã thu thập |
| `thu-vien-so/data/media-cache/`, `epub-cache/`, `resource-cache/` | Nội dung cache theo nhu cầu |

Mật khẩu không được mô tả bằng giá trị thật trong tài liệu. Các tệp thông tin quản trị cục bộ nếu có là dữ liệu riêng, không đăng lên kho công khai. Khi sao lưu trong lúc máy chủ đang chạy, dùng SQLite Backup API; cách đơn giản hơn là dừng cả hai máy chủ trước khi sao chép thư mục dự án.

## 5. Nguồn sách và tin

- **Global Digital Library:** API nguồn `https://content.digitallibrary.io/wp-json/content-api/v1/books/vi`; nội dung H5P qua `content-api/v1/h5p/<h5pId>`. Giữ nguồn và giấy phép từng sách.
- **Sách giáo khoa THPT:** bộ chuyển đổi của dự án đọc metadata từ trang công khai NXB Giáo dục Việt Nam. Đây không phải tuyên bố NXB cấp một public JSON API. Helper `scripts/fetch_nxb_metadata.ps1` dùng PowerShell; cần tính đến phụ thuộc Windows khi chuyển môi trường.
- **OpenStax:** tài liệu tham khảo tiếng Anh, danh mục và URL nguồn nằm trong `data/thpt-resources.json`.
- **Tin giáo dục:** bộ thu thập và cache nằm ở `worker/official-updates.js` cho web chính, `news_source.py` cho thư viện. Cần giữ ngày đăng, đơn vị nguồn, URL bài và ảnh thật của bài.

Mốc dữ liệu ghi trong bàn giao trước khi tách: 190 sách GDL, 219 bản ghi SGK/chuyên đề đã loại trùng, 8 tài liệu OpenStax. Đây là số của bộ dữ liệu đã bàn giao, không phải cam kết tất cả nguồn bên ngoài luôn truy cập được. Nội dung được lấy theo nhu cầu, không tải sẵn cả kho; cập nhật thật phụ thuộc máy chủ đang chạy và nguồn ngoài hoạt động.

## 6. Chạy, kiểm tra và phát triển tiếp

Chạy chung bằng `start.cmd`. Để kiểm tra khởi động mà không mở trình duyệt:

```powershell
cd D:\Đồ án chuyên ngành\pvh-web\phan-van-hon-local
& 'D:\DICH\re-toolkit\runtimes\python\Scripts\python.exe' -X utf8 scripts/run_local.py --check
```

Đổi cổng nếu cần:

```powershell
.\start.cmd --portal-port 8801 --library-port 5181
```

Launcher truyền origin và đường dẫn SQLite tương ứng qua môi trường. Log hiện tại nằm ở `.local/library.log` và `.local/portal.log`. Để chạy khi chuyển máy, dùng `setup.cmd` rồi `start.cmd`; không cần sao chép môi trường Python cũ sang máy mới.

Kiểm tra ngày 27/11/2026 đã đạt: build Worker local; khởi động hai backend từ thư mục mới; 9 đường dẫn trang/API/tài nguyên tích hợp trả HTTP 200, gồm JS và CSS carousel; hai bản sao SQLite đạt `quick_check`; 5.903 tệp frontend/tài nguyên khớp SHA-256 với bản nguồn. Kết quả chi tiết ở `KIEM_TRA_KHOI_DONG.json` và `KIEM_TRA_TACH_THU_MUC.json`. Lần kiểm tra này chưa chạy lại toàn bộ luồng tài khoản/mượn/đọc/trả hoặc đối chiếu mọi màn hình bằng trình duyệt.
