# Bản chuẩn 27/11/2026 — trang chính + thư viện (phan-van-hon-local)

Thước đo để chuyển backend sang Java và dựng lại thư viện bằng React **mà không sai lệch** (Kế hoạch 1 mục 4.0; Kế hoạch 3 tiêu chí TH-02, TH-03, TH-04).

- Ghi bằng: `node infra/scripts/capture-baseline.mjs` (chỉ gọi GET, không đăng nhập, không ghi dữ liệu).
- Địa chỉ: `http://127.0.0.1:5173` sau giai đoạn 0a (commit `4a577b1`).
- Danh mục đầy đủ: [`index.json`](index.json).

## `api/` — 53 lời gọi API
Mỗi file gồm: đường dẫn, mã trạng thái, kiểu nội dung, dung lượng, thời gian, **`shape`** (cấu trúc JSON: tên trường → kiểu) và **`body`** (JSON thật). API trả ảnh/tệp chỉ lưu SHA-256.

| Nhóm | Số lời gọi | Gồm |
|---|---|---|
| `portal--*` | 34 | `/api/home`; `/api/category` cho 10 chuyên mục gộp nguồn ngoài + 4 chuyên mục của trường + có từ khóa + lỗi 400; `/api/article`; `/api/source-photo`; `/api/document`; `/api/search` ×3; `/api/service` ×9 + lỗi 400; `/api/questions/challenge` |
| `library--*` | 19 | danh mục, tìm kiếm ×3, chi tiết/nội dung/bìa sách, SGK lớp 10–12 + nội dung SGK, học liệu + bìa, tin, trạng thái, phiên, phiếu mượn (401 khi chưa đăng nhập), sách không tồn tại (404) |

**Khi so sánh:** bỏ qua các trường thay đổi theo thời gian (`checkedAt`, `fetchedAt`, `cached`, `expires`, `token`…, liệt kê trong `index.json → timeVaryingFields`). Tin tức đổi theo giờ → so **cấu trúc (`shape`), nguồn, chuyên mục, bộ lọc**, không so từng bài.

## `screens/` — 44 ảnh
22 trang × 2 cỡ: `desktop` 1440×900 và `mobile` 390×844, chụp toàn trang bằng Edge, tắt hiệu ứng chuyển động.
- Trang chính (9): `/`, `/lienhe`, tin tức, văn bản, video, tuyển sinh, giới thiệu, tuyên truyền, một bài viết.
- Thư viện (13): trang chủ, giới thiệu, hướng dẫn + một trang con, tra cứu, SGK + một SGK, học liệu THPT, tài khoản, đăng nhập, quản trị, tin tức, hoạt động.
- `index.json → screens[].externalHosts`: tên miền bên ngoài trang đó tải khi mở (dùng cho TH-09: thư viện React mới không được tải gì từ dlib.vn).

## Chưa có trong bản chuẩn
- Trang **chi tiết sách mở** (`/thu-vien-so/tra-cuu-truc-tuyen/<id>`) và **trang đọc sách**: script không tìm thấy liên kết trực tiếp trên trang tra cứu; sẽ chụp bổ sung theo mã sách khi cần.
- Các thao tác cần đăng nhập/ghi dữ liệu (mượn, trả, lưu tiến độ, gửi câu hỏi): ghi theo hợp đồng API, không chạy trên dữ liệu thật.
