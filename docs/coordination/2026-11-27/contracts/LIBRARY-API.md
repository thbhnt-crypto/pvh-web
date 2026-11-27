# AGY-BE-M4 · Hợp đồng API Thư viện số & Sách giấy / Thẻ / Mượn trả

Dùng chung cho **AGY-BE-M4** (backend) và **AGY-M4** (giao diện Phần D).
Bảng dữ liệu: Kế hoạch 2 mục **V33** (thư viện số: 190 sách mở GDL, 219 SGK, 8 học liệu OpenStax, mượn sách số & tiến độ đọc) và **V34** (sách giấy, bản sách, thẻ thư viện, đăng ký mượn, mượn/trả, quá hạn, mất sách).

---

## Phần 1 — Thư viện số dưới `/api/v1/library/**` (giữ nguyên 100% JSON của Python)

**Mục tiêu cho `frontend/src/features/thu-vien/api.ts`:**
AGY chỉ cần đổi **một dòng duy nhất**:
```ts
const LIBRARY_API_PREFIX = '/api/v1/library'; // thay cho '/thu-vien-so/api'
```
Các endpoint tương thích Python dưới đây trả **JSON trần giống hệt bản Python** (không bọc `{success,data}` ở nhóm tương thích này) để toàn bộ `api.ts`, `openBookReader.ts`, `textbookReader.ts` và 24 trang thư viện React chạy ngay không cần viết lại parser. Lỗi ở nhóm tương thích trả `{ "error": "..." }` với mã HTTP rõ ràng (`400`, `404`, `409`, `416`, `502` khi nguồn bên thứ 3 gián đoạn).

> **Quyết định số 8 KH1 (cập nhật 28/11):** Hệ thống **chỉ lưu thông tin sách** trong PostgreSQL, **không lưu file nội dung sách xuống đĩa hay DB** (không dùng `lib_media_cache`, bỏ phụ thuộc dịch vụ nội dung Python `5180`). Khi người dùng đọc/tải, Java kiểm tra danh sách host nguồn cố định (chống SSRF), gọi thẳng HTTPS bên thứ 3 (`content.digitallibrary.io`, `taphuan.nxbgd.vn` / `cdn3.olm.vn`, `assets.openstax.org`, nguồn tin chính thống) và chuyển luồng trực tiếp tới trình duyệt kèm `Range` (`206`/`416`).

### Bảng ánh xạ đường dẫn Python → Java từng API

> **Quy ước đường dẫn chuẩn (cập nhật 28/11):** Đường dẫn chuẩn cho cả `frontend/src/features/thu-vien/api.ts` và bộ kiểm thử đối chiếu tự động là **tiền tố `/api/v1/library` ghép nguyên đường dẫn cũ** (cột 2 bên dưới, ví dụ `/api/v1/library/library/catalog`, `/api/v1/library/textbooks/catalog`, `/api/v1/library/status`). Các alias rút gọn chỉ giữ để hỗ trợ phụ, không dùng làm đường dẫn chính.

| Đường dẫn cũ (qua `/thu-vien-so/api` hoặc Python `5180/api`) | Đường dẫn Java chuẩn (`/api/v1/library`) | Quyền | Xử lý tại Java |
|---|---|---|---|
| `GET /thu-vien-so/api/library/catalog` | **`GET /api/v1/library/library/catalog`** *(alias phụ `/api/v1/library/catalog`)* | Công khai (`permitAll`) | Đọc 190 sách từ `lib_books`, trả `{ books: OpenBook[], fetchedAt, cached }` |
| `GET /thu-vien-so/api/library/search?query=&_skip=0` | **`GET /api/v1/library/library/search`** *(alias phụ `/api/v1/library/search`)* | Công khai (`permitAll`) | Tìm theo tiếng Việt bỏ dấu trên `lib_books`, trả `{ books, meta: { count, skip, limit: 20 }, cached }` |
| `GET /thu-vien-so/api/library/books/{postId}` | **`GET /api/v1/library/library/books/{postId}`** *(alias phụ `/api/v1/library/books/{postId}`)* | Công khai (`permitAll`) | Chi tiết + các trang đọc `{ book, pages, credits, publisher, licenseEvidence, cached? }`; `blocks[].src` tự ánh xạ sang `/api/v1/library/library/books/{postId}/media/{page}/{block}` |
| `GET /thu-vien-so/api/library/books/{postId}/content` | **`GET /api/v1/library/library/books/{postId}/content`** *(alias phụ `/api/v1/library/books/{postId}/content`)* | Công khai (`permitAll`) | Như trên, phục vụ `openBookReader.ts` |
| `GET /thu-vien-so/api/library/books/{postId}/cover` | **`GET /api/v1/library/library/books/{postId}/cover`** *(alias phụ `/api/v1/library/books/{postId}/cover`)* | Công khai (`permitAll`) | Kiểm tra sách tồn tại rồi chuyển luồng trực tiếp từ GDL (`content.digitallibrary.io`), xác thực định dạng ảnh, hỗ trợ `Range` |
| `GET /thu-vien-so/api/library/books/{postId}/media/{page}/{block}` | **`GET /api/v1/library/library/books/{postId}/media/{page}/{block}`** | Công khai (`permitAll`) | Chuyển luồng trực tiếp ảnh/âm thanh trang đọc từ GDL, hỗ trợ `Range` (`206 Partial Content`) |
| `GET /thu-vien-so/api/library/books/{postId}/epub` | **`GET /api/v1/library/library/books/{postId}/epub`** *(alias phụ `/api/v1/library/books/{postId}/epub`)* | Công khai (`permitAll`) | Chuyển luồng tệp `application/epub+zip` trực tiếp từ GDL (hoặc dựng EPUB3 trong bộ nhớ từ tài nguyên H5P GDL cho sách không có sẵn file `.epub`), không ghi đĩa, hỗ trợ `Range` |
| `GET /thu-vien-so/api/textbooks/catalog?grade=10&collection=thong-nhat` | **`GET /api/v1/library/textbooks/catalog`** | Công khai (`permitAll`) | Đọc từ `lib_textbooks` (tổng 219 SGK: 139 `thong-nhat` + 80 `khac`, lớp 10–12), trả `{ books: TextbookItem[], grade, collection, checkedAt, source, cached, delivery }` |
| `GET /thu-vien-so/api/textbooks/books/{id}` | **`GET /api/v1/library/textbooks/books/{id}`** | Công khai (`permitAll`) | Trả `{ book: TextbookItem }` từ `lib_textbooks` |
| `GET /thu-vien-so/api/textbooks/books/{id}/content` | **`GET /api/v1/library/textbooks/books/{id}/content`** | Công khai (`permitAll`) | Trả `{ book, pages: string[], count, source, checkedAt, usage, cached }` (lấy danh sách URL trang trực tiếp từ `taphuan.nxbgd.vn`, cache ngắn hạn trong bộ nhớ) |
| *(bổ sung trực tuyến)* | **`GET /api/v1/library/textbooks/books/{id}/pages/{pageIndex}`** & **`/cover`** | Công khai (`permitAll`) | Chuyển luồng trực tiếp ảnh trang SGK / ảnh bìa từ `taphuan.nxbgd.vn` / `cdn3.olm.vn`, hỗ trợ `Range`, không lưu file |
| `GET /thu-vien-so/api/resources/catalog` | **`GET /api/v1/library/resources/catalog`** | Công khai (`permitAll`) | Đọc 8 học liệu OpenStax từ `lib_resources`, trả `{ books: ThptResourceItem[], delivery: "on-demand-streaming" }` |
| `GET /thu-vien-so/api/resources/{slug}/cover` | **`GET /api/v1/library/resources/{slug}/cover`** | Công khai (`permitAll`) | Chuyển luồng trực tiếp ảnh bìa OpenStax (`assets.openstax.org`, làm sạch SVG trong bộ nhớ) |
| `GET /thu-vien-so/api/resources/{slug}/pdf?download=` | **`GET /api/v1/library/resources/{slug}/pdf`** | Công khai (`permitAll`) | Chuyển luồng PDF trực tiếp từ `assets.openstax.org`, giữ `Content-Type: application/pdf`, `Accept-Ranges: bytes`, hỗ trợ `Range` (`200`/`206`/`416`), không lưu đĩa |
| `GET /thu-vien-so/api/news` | **`GET /api/v1/library/news`** | Công khai (`permitAll`) | Trả `{ items, homeItems, checkedAt, failures }` (đọc nguồn tin thư viện trong Java) |
| `GET /thu-vien-so/api/news/{newsId}/image` | **`GET /api/v1/library/news/{newsId}/image`** | Công khai (`permitAll`) | Chuyển tiếp ảnh minh họa tin thư viện |
| `GET /thu-vien-so/api/status` | **`GET /api/v1/library/status`** | Công khai (`permitAll`) | Đếm trực tiếp từ DB/metadata đã nhập: `{ catalog_records: <count(lib_books)>, captured_routes: <len(ROUTES)=2345>, accounts: true, source: "Global Digital Library", textbooks_records: <count(lib_textbooks)>, resources_records: <count(lib_resources)> }` |
| `GET /thu-vien-so/api/history` | `GET /api/v1/library/history` | Công khai (`permitAll`) | Trả `{ messages: [], data: [] }` |
| `POST /thu-vien-so/api/chat` | `POST /api/v1/library/chat` | Công khai (`permitAll`, miễn CSRF cho widget chat công khai) | Nhận `{ "message"?: string, "question"?: string }`, trả `{ "answer", "reply", "message", "data": { "answer" } }` (logic trả lời bằng Java theo câu hỏi tra cứu/mượn sách/SGK) |

> **Lưu ý về tài khoản thư viện cũ (`TH-06`, `TH-07`):** Các đường dẫn `/library/register`, `/library/login`, `/library/logout`, `/library/reset-password`, `/library/recovery-code` của SQLite cũ đã bỏ hẳn (trả `410 Gone`). Mọi thao tác cá nhân dùng phiên đăng nhập một lần của trường (`/api/v1/auth/login`, cookie `SESSIONID`).

---

## Phần 2 — Mượn sách số, tiến độ đọc & cấu hình thư viện (`V33`, tài khoản trường)

Các API nghiệp vụ trường từ Phần 2 và Phần 3 trở đi dùng chuẩn bọc của dự án `{ "success": true, "data": ..., "meta"?: ... }`, lỗi `ProblemDetail`, và kiểm tra CSRF (`X-XSRF-TOKEN`) với `POST`/`PUT`/`DELETE`.

| Method & Path | Quyền | Ý nghĩa |
|---|---|---|
| `GET /api/v1/library/digital-loans` | Đã đăng nhập (HS, GV, CB, PH) | Danh sách lượt mượn sách số của chính người đăng nhập (kèm tiến độ đọc hiện tại) |
| `POST /api/v1/library/digital-loans` | Đã đăng nhập | Body `{ "postId": 12345 }` (hoặc `{ "bookId": 1 }`). Tạo lượt mượn sách số 14 ngày; nếu đã có lượt `ACTIVE` của cuốn này thì trả lại chính lượt đó (`200`/`201`, idempotent) |
| `POST /api/v1/library/digital-loans/{loanId}/return` | Chủ lượt mượn hoặc `thu_thu`/BGH | Trả sách số (`ACTIVE → RETURNED`) |
| `GET /api/v1/library/reading-progress/{targetKey}` | Đã đăng nhập | Lấy vị trí đọc đã lưu theo tài khoản (`targetKey`: `postId` dạng `"gdl:12345"` hoặc chỉ `"12345"` cho sách GDL, `"sgk:1001"` cho SGK) |
| `PUT /api/v1/library/reading-progress/{targetKey}` | Đã đăng nhập | Body `{ "pageIndex": 3, "totalPages": 18, "location": "page:4" }` → lưu vào `lib_reading_progress` (tự động tạo/cập nhật `percent`), tải lại trang vẫn giữ nguyên vị trí |
| `GET /api/v1/library/settings` | Công khai (`permitAll`) | Đọc cấu hình liên hệ, giờ mở cửa, nội quy mượn (`lib_settings`) |
| `PUT /api/v1/library/settings` | `thu_thu`, `hieu_truong`, `pho_hieu_truong`, `principal` | Cập nhật cấu hình liên hệ / giờ mở cửa thư viện |

### Hình dạng `DigitalLoanDto` & `ReadingProgressDto`
```json
{
  "id": 91,
  "bookId": 12,
  "postId": 41892,
  "title": "Chú mèo đi hia",
  "coverUrl": "/api/v1/library/library/books/41892/cover",
  "borrowedAt": "2026-11-20T08:00:00Z",
  "dueAt": "2026-12-04T08:00:00Z",
  "returnedAt": null,
  "status": "ACTIVE",
  "progress": {
    "targetKey": "41892",
    "pageIndex": 4,
    "location": "page:5",
    "percent": 27.8,
    "updatedAt": "2026-11-28T03:30:00Z"
  }
}
```

---

## Phần 3 — Sách giấy, bản sách, thẻ thư viện & quầy mượn/trả (`V34`)

### 3.1 Đầu sách & bản sách vật lý (`book_titles`, `book_copies`)

Số lượng sách **không lưu cứng**, luôn đếm trực tiếp từ `book_copies` theo trạng thái (`AVAILABLE`, `RESERVED`, `BORROWED`, `LOST`, `RETIRED`).

| Method & Path | Quyền | Ý nghĩa |
|---|---|---|
| `GET /api/v1/library/physical/titles?q=&category=&grade=&subjectId=&availableOnly=&includeDeleted=&page=0&size=20` | Công khai (`permitAll`) để hiển thị chung trên trang tra cứu thư viện React; `includeDeleted=true` chỉ có hiệu lực cho `thu_thu`/BGH | Tra cứu đầu sách giấy + số bản còn (`availableCopies`) |
| `GET /api/v1/library/physical/titles/{titleId}` | Công khai (`permitAll`) | Chi tiết đầu sách kèm thống kê bản sách và danh sách `copies` |
| `POST /api/v1/library/physical/titles` | `thu_thu`, BGH (`hieu_truong`, `pho_hieu_truong`, `principal`) | Thêm đầu sách mới (có thể truyền kèm `initialCopies`) |
| `PUT /api/v1/library/physical/titles/{titleId}` | `thu_thu`, BGH | Cập nhật thông tin đầu sách |
| `DELETE /api/v1/library/physical/titles/{titleId}` | `thu_thu`, BGH | Xóa mềm đầu sách (`deleted_at = now()`); trả `409` nếu còn bản đang `BORROWED` |
| `POST /api/v1/library/physical/titles/{titleId}/copies` | `thu_thu`, BGH | Thêm 1 hoặc nhiều bản sách vật lý (`barcode` duy nhất) |
| `PUT /api/v1/library/physical/copies/{copyId}` | `thu_thu`, BGH | Đổi tình trạng vật lý (`condition`: `NEW`\|`GOOD`\|`WORN`\|`DAMAGED`) hoặc thanh lý/báo mất (`status`: `AVAILABLE`\|`RETIRED`\|`LOST`) |

#### Hình dạng `BookTitleDto`
```json
{
  "id": 101,
  "externalId": "SGK-10-TOAN-01",
  "isbn": "978-604-0-31001-2",
  "title": "Toán 10 – Tập một (Chân trời sáng tạo)",
  "authors": "Trần Nam Dũng (Tổng Chủ biên)",
  "publisher": "Nhà xuất bản Giáo dục Việt Nam",
  "publishYear": 2024,
  "category": "SGK",
  "subjectId": "TOAN",
  "grade": 10,
  "shelfLocation": "Kệ A1-T2",
  "coverUrl": "https://cdn3.olm.vn/upload/img/...",
  "description": "Sách giáo khoa Toán lớp 10",
  "totalCopies": 5,
  "availableCopies": 3,
  "borrowedCopies": 2,
  "reservedCopies": 0,
  "lostOrRetiredCopies": 0,
  "deletedAt": null
}
```

### 3.2 Thẻ thư viện & màn hình "Thẻ & sách của tôi" (`library_cards`, `library_rules`)

Ràng buộc DB: mỗi người dùng chỉ có **tối đa 1 thẻ chưa bị thay thế** (`status <> 'REPLACED'`). Khi cấp lại thẻ (`reissue`), thẻ cũ chuyển sang `status = 'REPLACED'` (vô hiệu hoàn toàn khi quét mượn), thẻ mới sinh `cardNo` mới ở trạng thái `ACTIVE` và ghi `replaced_card_id = oldCard.id`.

| Method & Path | Quyền | Ý nghĩa |
|---|---|---|
| `GET /api/v1/library/me/overview` | Đã đăng nhập (HS, GV, CB) | Trọn bộ dữ liệu màn hình **"Thẻ & sách của tôi"**: `{ card, rules, activeLoans, loanHistory, loanRequests, digitalLoans }` |
| `GET /api/v1/library/cards?q=&status=&cardType=&classId=&page=0&size=20` | `thu_thu`, BGH, `giao_vu` | Tra cứu thẻ theo mã thẻ (`cardNo`), họ tên, mã HS/CB, lớp (`classId`/`q`) |
| `GET /api/v1/library/cards/{cardId}` | `thu_thu`, BGH, `giao_vu` | Chi tiết thẻ + sách đang mượn + lịch sử mượn |
| `POST /api/v1/library/cards` | `thu_thu`, BGH | Body `{ "userId": 337, "cardType"?: "STUDENT"|"TEACHER"|"STAFF", "cardNo"?: "..." }` → cấp thẻ mới (`409` nếu người đó đã có thẻ hiệu lực chưa thay thế) |
| `POST /api/v1/library/cards/{cardId}/renew` | `thu_thu`, BGH | Gia hạn thẻ thêm `card_valid_months` theo `library_rules` |
| `POST /api/v1/library/cards/{cardId}/lock` | `thu_thu`, BGH | Body `{ "reason": "Làm mất sách chưa bồi hoàn" }` → khóa thẻ (`status = "LOCKED"`) |
| `POST /api/v1/library/cards/{cardId}/unlock` | `thu_thu`, BGH | Mở khóa thẻ (`LOCKED → ACTIVE`, hoặc `EXPIRED` nếu đã quá `expiresAt`) |
| `POST /api/v1/library/cards/{cardId}/reissue` | `thu_thu`, BGH | Body `{ "reason": "Mất thẻ" }` → vô hiệu thẻ cũ (`REPLACED`), tạo và trả thẻ mới `ACTIVE` liên kết `replacedCardId` |

#### Hình dạng `LibraryCardDto`
```json
{
  "id": 210,
  "cardNo": "TV-HS-0337",
  "userId": 337,
  "fullName": "Nguyễn Minh Anh",
  "userCode": "DS-demo_school_student_0337",
  "className": "12A1",
  "cardType": "STUDENT",
  "status": "ACTIVE",
  "issuedAt": "2026-09-05T07:30:00Z",
  "expiresAt": "2027-08-31T23:59:59Z",
  "lockedAt": null,
  "lockedReason": null,
  "replacedCardId": null,
  "maxLoans": 3,
  "loanDays": 14,
  "activeLoansCount": 1,
  "overdueLoansCount": 0
}
```
- Trạng thái thẻ `status`: `PENDING` Chờ kích hoạt · `ACTIVE` Hoạt động · `EXPIRED` Hết hạn · `LOCKED` Đang khóa · `REPLACED` Đã hủy do cấp lại.

### 3.3 Đăng ký mượn, quầy mượn/trả, quá hạn & tác vụ hằng ngày (`loan_requests`, `loans`)

Ràng buộc DB: mỗi bản sách vật lý (`copy_id`) chỉ có **tối đa 1 lượt mượn chưa trả** (`status IN ('BORROWED', 'OVERDUE')`).

| Method & Path | Quyền | Ý nghĩa |
|---|---|---|
| `POST /api/v1/library/loan-requests` | Đã đăng nhập (chủ thẻ) | Body `{ "titleId": 101, "notes"?: "..." }`. Kiểm tra thẻ `ACTIVE` + chưa vượt `maxLoans` + còn bản `AVAILABLE`; tạo yêu cầu `PENDING` |
| `POST /api/v1/library/loan-requests/{requestId}/cancel` | Chủ yêu cầu (khi `PENDING`) hoặc `thu_thu`/BGH | Hủy yêu cầu mượn (`CANCELLED`) |
| `GET /api/v1/library/loan-requests?status=&q=&page=0&size=20` | `thu_thu`, BGH | Danh sách yêu cầu đăng ký mượn |
| `PUT /api/v1/library/loan-requests/{requestId}/review` | `thu_thu`, BGH | Body `{ "action": "APPROVE" | "REJECT", "notes"?: "..." }` |
| `POST /api/v1/library/circulation/checkout` | `thu_thu`, BGH | **Quầy mượn:** Body `{ "cardNo": "TV-HS-0337", "barcode": "BC-000125", "requestId"?: 45 }` → kiểm tra thẻ + hạn mức + bản sách, tạo lượt mượn `BORROWED`, cập nhật `book_copies.status = 'BORROWED'` |
| `POST /api/v1/library/circulation/return` | `thu_thu`, BGH | **Quầy trả:** Body `{ "barcode": "BC-000125", "returnCondition": "GOOD"|"NEW"|"WORN"|"DAMAGED", "returnedAt"?: "...", "notes"?: "..." }` → tính `lateDays = max(0, ngày_trả - ngày_hạn)`, cập nhật `RETURNED` và trạng thái bản sách |
| `POST /api/v1/library/loans/{loanId}/renew` | Chủ thẻ hoặc `thu_thu`/BGH | Gia hạn lượt mượn thêm `renewalDays` (tối đa `maxRenewals`, không quá hạn, thẻ còn `ACTIVE`) |
| `POST /api/v1/library/loans/{loanId}/report-lost` | `thu_thu`, BGH | Body `{ "notes"?: "..." }` → đánh dấu `loans.status = 'LOST'` và `book_copies.status = 'LOST'` |
| `GET /api/v1/library/loans?status=&overdueOnly=&cardNo=&userId=&studentId=&q=&page=0&size=20` | `thu_thu`, BGH (`giao_vu` được xem khi tra cứu lịch sử HS) | Danh sách lượt mượn / danh sách quá hạn (`overdueOnly=true`) / lịch sử 1 HS (`studentId=...`) |
| `GET /api/v1/library/admin/dashboard` | `thu_thu`, BGH | Tổng quan thư viện cho trang `/portal/thu-vien`: số đầu sách giấy, số bản (còn/đang mượn/mất), số sách số (190/219/8), số thẻ theo trạng thái, yêu cầu chờ duyệt, lượt quá hạn |
| `POST /api/v1/library/maintenance/run-daily` | `thu_thu`, BGH | Chạy ngay tác vụ hằng ngày: chuyển `BORROWED` quá hạn → `OVERDUE`, thẻ quá hạn → `EXPIRED`, gửi email nhắc trước hạn trả 2 ngày; trả `{ overdueMarked, cardsExpired, remindersSent }` |

#### Mã lỗi nghiệp vụ chuẩn trong `ProblemDetail.properties.code` (để UI hiện thông báo rõ)
- `LIBRARY_CARD_NOT_FOUND` (`404`): Không tìm thấy mã thẻ hoặc người dùng chưa được cấp thẻ.
- `LIBRARY_CARD_LOCKED` (`409`): Thẻ thư viện đang bị khóa (`lockedReason`).
- `LIBRARY_CARD_EXPIRED` (`409`): Thẻ thư viện đã hết hạn.
- `LIBRARY_CARD_REPLACED` (`409`): Thẻ cũ đã bị vô hiệu do cấp lại thẻ mới.
- `LIBRARY_MAX_LOANS_EXCEEDED` (`409`): Đã đạt số sách mượn tối đa theo quy định của loại thẻ.
- `LIBRARY_COPY_UNAVAILABLE` (`409`): Bản sách đang được người khác mượn, đã mất hoặc đã thanh lý.
- `LIBRARY_RENEWAL_LIMIT_REACHED` (`409`): Đã hết số lần gia hạn hoặc lượt mượn đã quá hạn.

### 3.4 Tích hợp tab Thư viện trong Hồ sơ học sinh (`PROFILE-API.md`)
- `GET /api/v1/profiles/students/{studentId}/library`: giữ `data` là **mảng JSON** (`[]` khi HS chưa có lượt mượn để tương thích ngược với kiểm thử M2), mỗi phần tử gồm `{ id, kind: "PHYSICAL" | "DIGITAL", title, barcodeOrRef, borrowedAt, dueAt, returnedAt, lateDays, status }`.
