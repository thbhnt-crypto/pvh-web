# LIBRARY-ROUTE-MAP — Bảng ánh xạ đường dẫn & tài nguyên tĩnh Thư viện số Python → React (`CLAUDE-M5`)

Cập nhật: 2026-11-28 · Người lập: **Antigravity (`AGY-M5` Phần A)**
Đối chiếu từ: `contracts/LIBRARY-UI-INVENTORY.md`, `phan-van-hon-local/thu-vien-so/server.py`, `library_pages.py`, `library-preview-bridge.mjs` và mã nguồn `frontend/src/features/thu-vien/**`.

---

## 1. Công tắc chuyển hẳn 1 dòng cho `CLAUDE-M5`

Toàn bộ đường dẫn gốc của phân hệ Thư viện số React (trong `App.tsx`, `LibraryRoutes.tsx`, `LibraryLayout.tsx`, `HeroSlideshow.tsx`, `schoolContent.ts`, 13 trang con `pages/*.tsx`, `PortalMyLibraryPanel.tsx`, `LibraryPage.tsx`, `loginRedirectUtils.ts`, Vitest và Playwright E2E) đã được gom về **một hằng duy nhất**:

- **File:** `frontend/src/features/thu-vien/constants.ts`
- **Hằng:**
  ```ts
  export const LIBRARY_LEGACY_DEV_BASE = '/thu-vien-moi';
  export const LIBRARY_CANONICAL_BASE = '/thu-vien-so';

  export const LIBRARY_BASE: string = LIBRARY_LEGACY_DEV_BASE; // <-- Đổi sang LIBRARY_CANONICAL_BASE ('/thu-vien-so') ở CLAUDE-M5
  ```
- **Hành vi tự động khi đổi `LIBRARY_BASE = LIBRARY_CANONICAL_BASE` (`'/thu-vien-so'`):**
  1. `<Route path={`${LIBRARY_BASE}/*`} element={<LibraryRoutes />} />` phục vụ trực tiếp toàn bộ Thư viện React tại `/thu-vien-so/*`.
  2. `<Route path="/thu-vien-moi/*" element={<LibraryLegacyBaseRedirect />} />` tự động kích hoạt, chuyển hướng `replace` mọi URL `/thu-vien-moi/<splat>?<query>#<hash>` sang `/thu-vien-so/<splat>?<query>#<hash>` (không mất tham số lọc hay neo).
  3. `<Route path="/thu-vien" ... />` điều hướng thẳng nội bộ trong SPA sang `/thu-vien-so/`.
  4. `resolveSafeRedirect` & `isReactInternalDestination` chấp nhận cả `/thu-vien-so/*` và `/thu-vien-moi/*`.
  5. Mọi bài kiểm thử đơn vị (`thuVien.test.tsx`, `loginRedirect.test.tsx`) và Playwright E2E (`pvh-journey.spec.ts`, `pvh-m4.spec.ts`, `pvh-full.spec.ts`) đều đọc `LIBRARY_BASE` / `libraryPath()` nên tự động kiểm trên `/thu-vien-so/*` mà không cần sửa tay từng test.

---

## 2. Bảng ánh xạ toàn diện mọi đường dẫn cũ của Thư viện Python sang React

> Ký hiệu `<BASE>` = giá trị của `LIBRARY_BASE` (`'/thu-vien-so'` sau khi chuyển hẳn; `'/thu-vien-moi'` khi chạy song song).

### 2.1 Nhóm 22 trang đọc, tra cứu, hướng dẫn & tin tức (giữ nguyên cấu trúc URL + query)

| # | Đường dẫn cũ (bản Python `/thu-vien-so/*`) | Tham số query / hash cần giữ | Đường dẫn React (`<BASE>/*`) | Component xử lý | Ghi chú tương thích |
|---|---|---|---|---|---|
| 1 | `/thu-vien-so` (không dấu `/` cuối) | `?*` | `<BASE>/` (+ giữ `search`) | `LibraryRoutes` index → `LibraryHomePage` | React Router khớp cả `<BASE>` và `<BASE>/`; Nginx/Vite chỉ cần fallback SPA `index.html` |
| 2 | `/thu-vien-so/` | — | `<BASE>/` | `LibraryHomePage` | Giữ đủ slideshow 5 ảnh, 8 SGK nổi bật, 4 sách mở spotlight, 8 sách mở mới, 4 nút truy cập nhanh, tin THPT, thống kê tài nguyên |
| 3 | `/thu-vien-so/tra-cuu-truc-tuyen` | `?keyword=&field=&category=&page=` | `<BASE>/tra-cuu-truc-tuyen` | `LibraryCatalogPage` | Giữ nguyên 4 tham số `keyword`, `field` (`all\|title\|author\|topic\|classification`), `category`, `page` + thêm khu vực sách giấy V34 |
| 4 | `/thu-vien-so/sach/<postId>` | — | `<BASE>/sach/:id` | `LibraryBookDetailPage` | `<postId>` số nguyên 1–10 chữ số; tải EPUB, Đọc trực tuyến, Mượn và đọc bằng tài khoản trường |
| 5 | `/thu-vien-so/doc-sach/<postId>` | — | `<BASE>/doc-sach/:id` | `LibraryBookReaderPage` | Bọc `openBookReader.ts`; không dùng thẻ `<base>`, mọi URL ảnh/âm thanh ghép qua `getLibraryApiPrefix()` (`/api/v1/library`); lưu tiến độ trên server |
| 6 | `/thu-vien-so/sach-giao-khoa` | `?grade=10\|11\|12&collection=thong-nhat\|khac&subject=&keyword=&page=` | `<BASE>/sach-giao-khoa` | `LibraryTextbooksPage` | Giữ nguyên toàn bộ 5 query params `grade`, `collection`, `subject`, `keyword`, `page` |
| 7 | `/thu-vien-so/sach-giao-khoa/<id>` | — | `<BASE>/sach-giao-khoa/:id` | `LibraryTextbookDetailPage` | `<id>` số nguyên 1–14 chữ số |
| 8 | `/thu-vien-so/sach-giao-khoa/<id>/doc` | — | `<BASE>/sach-giao-khoa/:id/doc` | `LibraryTextbookReaderPage` | Bọc `textbookReader.ts`; zoom `70%–180%`, phím mũi tên, đồng bộ tiến độ server + `localStorage` |
| 9 | `/thu-vien-so/tai-lieu-thpt` | `?keyword=&mon=` | `<BASE>/tai-lieu-thpt` | `LibraryResourcesPage` | Giữ nguyên query `keyword` và `mon` (8 học liệu OpenStax) |
| 10 | `/thu-vien-so/tai-lieu-thpt/<slug>` | — | `<BASE>/tai-lieu-thpt/:id` | `LibraryResourceDetailPage` | `<slug>` chữ thường + gạch ngang |
| 11 | `/thu-vien-so/tai-lieu-thpt/<slug>/doc` | — | `<BASE>/tai-lieu-thpt/:id/doc` | `LibraryResourceDetailPage reading` | Nhúng `<iframe class="school-pdf-reader">` stream PDF `Range 206` từ `/api/v1/library/resources/:id/pdf` |
| 12 | `/thu-vien-so/gioi-thieu` | — | `<BASE>/gioi-thieu` | `LibraryAboutPage` | Nội dung tĩnh `schoolContent.ts` + ảnh `/thu-vien/*` |
| 13 | `/thu-vien-so/huong-dan` | `#bat-dau-doc`, `#chu-de` | `<BASE>/huong-dan` | `LibraryGuidesPage` | Hub hướng dẫn + walkthrough 4 bước + tìm kiếm chủ đề không dấu + FAQ |
| 14–20 | `/thu-vien-so/huong-dan/<slug>`<br>(`tra-cuu`, `muon-doc`, `tai-tai-lieu`, `tai-khoan`, `nguon-trich-dan`, `noi-quy`, `cau-hoi-thuong-gap`) | `#muc-1..N`, `#noi-dung-huong-dan` | `<BASE>/huong-dan/:slug` | `LibraryGuidesPage` | Đủ cả 7 bài hướng dẫn con + neo mục lục |
| 21 | `/thu-vien-so/danh-muc/tin-tuc-su-kien` | `?page=` | `<BASE>/danh-muc/tin-tuc-su-kien` | `LibraryNewsPage mode="all"` | Phân trang 30 tin/trang qua `?page=N` |
| 22 | `/thu-vien-so/hoat-dong-thu-vien` | `?page=` | `<BASE>/hoat-dong-thu-vien` | `LibraryNewsPage mode="activity"` | Lọc bài hoạt động học tập/Olympic/tuyển sinh, giữ `?page=N` |
| 23 | `/thu-vien-so/tin-thpt/<id>` | — | `<BASE>/tin-thpt/:id` | `LibraryNewsDetailPage` | `<id>` mã hex 16 ký tự; nếu tin đã cuốn khỏi bộ nhớ đệm thì hiện thông báo về danh sách tin |

### 2.2 Nhóm 5 trang tài khoản & quản trị (hợp nhất vào tài khoản trường — KH1 §4.0, §4.5)

| # | Đường dẫn cũ | Tham số query cũ | Đích trên React | Cách xử lý trong `LibraryRoutes.tsx` |
|---|---|---|---|---|
| 24 | `/thu-vien-so/app` | — | `<BASE>/app` | Mở thẳng `LibraryAccountPage` (**Thẻ & sách của tôi** dùng phiên Spring của trường) |
| 25 | `/thu-vien-so/app/login` | `?next=<path>` | `/login?redirect=<encoded>` | `LegacyLibraryLoginRedirect` chuẩn hóa `?next=` sang `<BASE>/<subPath>` hợp lệ rồi chuyển `replace` tới `/login?redirect=...` |
| 26 | `/thu-vien-so/tai-khoan/bao-mat` | — | `/ho-so` | `<Navigate to="/ho-so" replace />` (đổi mật khẩu & bảo mật dùng chung cổng trường) |
| 27 | `/thu-vien-so/quen-mat-khau` | — | `/quen-mat-khau` | `<Navigate to="/quen-mat-khau" replace />` |
| 28 | `/thu-vien-so/quan-tri` | — | `/portal/thu-vien` | `<Navigate to="/portal/thu-vien" replace />` (không gian làm việc của vai trò `thu_thu` / BGH) |

### 2.3 Nhóm đường dẫn bí danh (alias), chuyển hướng phụ trợ & 2.345 route `local-pages.json` cũ

| Mẫu đường dẫn cũ trong `server.py` / `library-preview-bridge.mjs` | Đích chuyển hướng trong `LibraryRoutes.tsx` | Ghi chú cho Claude khi cấu hình `CLAUDE-M5` |
|---|---|---|
| `/thu-vien-so/tai-khoan` (`?*`) | `<BASE>/app` (+ giữ `search`) | Đã cài sẵn trong `LibraryRoutes.tsx` |
| `/thu-vien-so/dang-nhap` (`?tiep=...` / `?next=...`) | `/login?redirect=<encoded>` | `LegacyLibraryLoginRedirect` tự ánh xạ cả `tiep` (kể cả `/thu-vien-so/doc/<id>`) sang `<BASE>/doc-sach/<id>` |
| `/thu-vien-so/doc/<postId>` (`?*`) | `<BASE>/doc-sach/:id` (+ giữ `search`) | `LegacyDocRedirect` giữ nguyên `<postId>` và query |
| `/thu-vien-so/tra-cuu-truc-tuyen/<postId>` (`postId` là số) | Hiển thị `LibraryBookDetailPage` | Hỗ trợ mở trực tiếp chi tiết sách |
| `/thu-vien-so/tra-cuu-truc-tuyen/*` (không phải mã số) & `/thu-vien-so/app/doc-sach/*` | `<BASE>/tra-cuu-truc-tuyen` | Khớp đúng `server.py` dòng 308–310 |
| `/thu-vien-so/danh-muc/*` (khác `tin-tuc-su-kien`) & `/thu-vien-so/hoat-dong-thu-vien/*` | `<BASE>/danh-muc/tin-tuc-su-kien` | Khớp đúng `server.py` dòng 321–323 |
| `/thu-vien-so/lienhe` | `/lienhe` (`SchoolSiteRedirect`) | Khớp đúng `server.py` dòng 172–174 & `library-preview-bridge.mjs` dòng 11 |
| Các route HTML tĩnh khác từng lưu từ `dlib.vn` trong `local-pages.json` | `<BASE>/*` → `LibraryNotFoundPage` (trang 404 thư viện có 3 nút về Trang chủ thư viện / Tra cứu sách / SGK 10–12) | Không tải lại HTML của `dlib.vn`; ở Nginx/Vite chỉ cần trỏ mọi GET `/thu-vien-so/*` về `index.html` của React SPA (trừ `/thu-vien-so/api/*` nếu muốn trả `410` hoặc chuyển sang `/api/v1/library/*`) |

---

## 3. Kiểm kê API & File tĩnh (xác nhận `0` phụ thuộc bản Python)

### 3.1 API (`0` lời gọi tới `/thu-vien-so/api`)
- `frontend/src/features/thu-vien/api.ts`: `LIBRARY_API_PREFIX = '/api/v1/library'`.
- `frontend/src/features/thu-vien/physicalApi.ts`: gọi `/api/v1/library/{physical,cards,loan-requests,circulation,me,library/digital-loans,library/reading-progress,jobs}/**`.
- `openBookReader.ts` & `textbookReader.ts`: nhận `getLibraryApiPrefix()` (`/api/v1/library`), **không dùng thẻ `<base>`**, không phụ thuộc đường dẫn trang hiện tại.

### 3.2 File tĩnh người dùng tự viết đã chép đầy đủ sang `frontend/` (`0` phụ thuộc `phan-van-hon-local/thu-vien-so/public/`)

| File gốc (`phan-van-hon-local/thu-vien-so/public/`) | Đích trong `frontend/` | Trạng thái |
|---|---|---|
| `school-theme.css`, `open-library.css`, `textbooks.css`, `library-guides.css` | `frontend/src/features/thu-vien/styles/{school-theme,open-library,textbooks,library-guides}.css` + `library-layout.css` | Đã chép & chuẩn hóa `url('/thu-vien/...')`, `0` tham chiếu `/school/*` hoặc `/assets/*` |
| `open-library.js` (trình đọc GDL), `textbooks.js` (trình đọc SGK), `school-theme.js`, `library-guides.js`, `admin-library.js` | `frontend/src/features/thu-vien/legacy/{openBookReader,textbookReader}.ts` + các React component/panel | Đã chuyển sang TypeScript/React module nội bộ, `0` thẻ `<script src="/thu-vien-so/*.js">` |
| `school/logo.jpg`, `header-pattern.svg`, `reading-lights.jpg`, `bookshelf-wall.jpg`, `library-aisle.jpg`, `study-table.jpg`, `book-window.jpg`, `library-hero.png`, `school-staff.jpg`, `study-desk.png`, `photo-sources.json` | `frontend/public/thu-vien/{logo.jpg,header-pattern.svg,reading-lights.jpg,bookshelf-wall.jpg,library-aisle.jpg,study-table.jpg,book-window.jpg,library-hero.png,school-staff.jpg,study-desk.png,photo-sources.json}` | **11/11 file đã có mặt đầy đủ** dưới `/thu-vien/*` |
| `school/guides/{account,borrow,pdf,reader,recovery,search}.jpg` | `frontend/public/thu-vien/guides/{account,borrow,pdf,reader,recovery,search}.jpg` | **6/6 ảnh hướng dẫn đã có mặt đầy đủ** |
| `assets/**` (Bootstrap, OwlCarousel, jQuery, Vue, FontAwesome, CSS/icon `dlib.vn`) | **Loại bỏ hoàn toàn** (`evidence.ts` chặn cứng `/dlib\.vn/i` và `/\/thu-vien-so\/assets\//i`) | **0 yêu cầu mạng** |
