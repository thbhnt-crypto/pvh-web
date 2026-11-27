# AGY-M1 — MỐC LỚN: toàn bộ giao diện thư viện số bằng React (khớp bản cũ, không dlib)
Trạng thái: DONE
Nhánh / commit: agy/work @ 30712f4 (gồm 2 commit: `eb83cd7` phần A, `30712f4` phần B–E)

## Đã làm
- **Phần A (gộp AGY-T01):**
  - Hoàn thành kiểm kê 27 trang thư viện cũ và ghi hợp đồng `docs/coordination/2026-11-27/contracts/LIBRARY-UI-INVENTORY.md` (phân tách rõ tài nguyên người dùng tự viết vs 40–48 tài nguyên `/thu-vien-so/assets/` của khung dlib.vn; ánh xạ API & trường JSON).
  - Chụp 27 trang bản cũ × 2 cỡ màn hình (1440px, 390px) vào `evidence/AGY-T01/old/` (54 ảnh).
  - Chép hình ảnh trường + `photo-sources.json` + 6 ảnh minh họa hướng dẫn vào `frontend/public/thu-vien/` và CSS người dùng tự viết (`school-theme.css`, `open-library.css`, `textbooks.css`, `library-guides.css`) vào `frontend/src/features/thu-vien/styles/` (chỉ lấy phần cần dùng, đổi `/school/*` → `/thu-vien/*`, không sửa bản gốc).
  - Gom toàn bộ lời gọi API tạm thời sang `/thu-vien-so/api/...` vào một file duy nhất `frontend/src/features/thu-vien/api.ts`.
  - Dựng khung layout React (`LibraryLayout.tsx`: header 2 tầng, logo, menu 6 mục + mobile drawer, nút "Cổng trường" về `/`, trạng thái đăng nhập qua `useAuth()`, chân trang, nút trợ lý nổi), banner 5 ảnh (`HeroSlideshow.tsx`: tự chạy 6s, trước/sau, 5 chấm, tạm dừng, phím mũi tên, kéo/chạm), trang chủ (`LibraryHomePage.tsx`), tra cứu sách mở (`LibraryCatalogPage.tsx`), chi tiết sách (`LibraryBookDetailPage.tsx`: gồm tải EPUB thật).
- **Phần B (các trang còn lại dưới `/thu-vien-moi/`):**
  - Trang Giới thiệu (`LibraryAboutPage.tsx`), Hướng dẫn hub + đủ 7 bài hướng dẫn con (`LibraryGuidesPage.tsx`: tab 4 bước phím mũi tên/Home/End, lọc 6 chủ đề tiếng Việt không dấu, FAQ `<details>`).
  - Tin tức & Sự kiện THPT (`LibraryNewsPage.tsx` mode `all`), Hoạt động thư viện (`mode="activity"`), Chi tiết tin (`LibraryNewsDetailPage.tsx`) dùng ảnh thật qua `/thu-vien-so/api/news/:id/image`.
  - Sách giáo khoa 10–12 (`LibraryTextbooksPage.tsx`: lớp 10/11/12, bộ sách, môn học, tìm không dấu, phân trang 16 cuốn) và chi tiết SGK (`LibraryTextbookDetailPage.tsx`).
  - Học liệu tham khảo THPT OpenStax (`LibraryResourcesPage.tsx`, `LibraryResourceDetailPage.tsx`: xem chi tiết, đọc PDF trong iframe streaming, tải PDF).
  - Trang 404 riêng của thư viện (`LibraryNotFoundPage.tsx`).
- **Phần C (trình đọc sách bọc mã JS người dùng tự viết):**
  - Chép logic đọc sách mở từ `phan-van-hon-local/thu-vien-so/public/open-library.js` vào `features/thu-vien/legacy/openBookReader.ts` (bọc bởi `LibraryBookReaderPage.tsx`). Chỉnh sửa tối thiểu: đóng gói `mountOpenBookReader(target, options)` trả hàm cleanup + `AbortController`, dùng prefix `/thu-vien-so/api`, lưu vị trí trang tạm trong `localStorage` (`pvh-open-book-page:<id>`) thay cho `/loans` cũ.
  - Chép logic đọc SGK theo trang từ `phan-van-hon-local/thu-vien-so/public/textbooks.js` vào `features/thu-vien/legacy/textbookReader.ts` (bọc bởi `LibraryTextbookReaderPage.tsx`). Chỉnh sửa tối thiểu: đóng gói `mountTextbookReader(root, options)` trả hàm cleanup + `AbortController`, dùng prefix `/thu-vien-so/api`, giữ nguyên tải từng trang, zoom 70–180%, phím mũi tên, nút thử lại và `localStorage` (`pvh-textbook-page:<id>`).
- **Phần D (tài khoản dùng chung tài khoản trường):**
  - Dùng `useAuth()`: chưa đăng nhập hiện nút `Đăng nhập` trỏ `/login?redirect=<trang hiện tại>` kèm router `state.from`; đã đăng nhập hiện tên và vai trò (`utils/roles.ts`, ví dụ `DEMO — student (Học sinh)`).
  - Trang `Sách của tôi` (`LibraryAccountPage.tsx`, `/thu-vien-moi/app`): bố cục khớp bản cũ, 2 mục `Đang mượn` và `Lịch sử mượn` để trống kèm ghi chú "sẽ được nối ở mốc sau". Các đường dẫn tài khoản/quản trị riêng (`/app/login`, `/quen-mat-khau`, `/tai-khoan/bao-mat`, `/quan-tri`) chuyển hướng sang `/login`, `/quen-mat-khau`, `/ho-so`, `/portal/thu-vien`.
- **Phần E (so ảnh, kiểm tra mạng & xuyên suốt):**
  - Chụp toàn bộ 24 trang mới × 2 cỡ (1440px, 390px) + 2 ảnh trạng thái đã đăng nhập (`50` ảnh) tại `evidence/AGY-M1/new/`.
  - Ghi bảng so sánh đầy đủ và mục "khác có chủ đích" tại `evidence/AGY-M1/compare.md` và log mạng tại `evidence/AGY-M1/network-audit.json`.

## File đã sửa / thêm
- **Trong worktree `D:\Đồ án chuyên ngành\agents\agy` (nhánh `agy/work`):**
  - `frontend/public/thu-vien/` (`book-window.jpg`, `bookshelf-wall.jpg`, `header-pattern.svg`, `library-aisle.jpg`, `logo.jpg`, `photo-sources.json`, `reading-lights.jpg`, `study-table.jpg`, `guides/{account,borrow,pdf,reader,recovery,search}.jpg`)
  - `frontend/src/features/thu-vien/LibraryRoutes.tsx`
  - `frontend/src/features/thu-vien/api.ts`
  - `frontend/src/features/thu-vien/components/HeroSlideshow.tsx`
  - `frontend/src/features/thu-vien/components/LibraryLayout.tsx`
  - `frontend/src/features/thu-vien/data/schoolContent.ts`
  - `frontend/src/features/thu-vien/legacy/openBookReader.ts`
  - `frontend/src/features/thu-vien/legacy/textbookReader.ts`
  - `frontend/src/features/thu-vien/pages/{LibraryAboutPage,LibraryAccountPage,LibraryBookDetailPage,LibraryBookReaderPage,LibraryCatalogPage,LibraryGuidesPage,LibraryHomePage,LibraryNewsDetailPage,LibraryNewsPage,LibraryNotFoundPage,LibraryResourceDetailPage,LibraryResourcesPage,LibraryTextbookDetailPage,LibraryTextbookReaderPage,LibraryTextbooksPage}.tsx`
  - `frontend/src/features/thu-vien/styles/{library-guides,library-layout,open-library,school-theme,textbooks}.css`
  - `frontend/src/features/thu-vien/utils/roles.ts`
  - `frontend/src/features/thu-vien/thuVien.test.tsx`
  - **Không sửa bất kỳ file dùng chung nào** (`App.tsx`, `vite.config.ts`, `DashboardLayout.tsx`, `api/client.ts`, `context/*`, `package.json`, backend, `phan-van-hon-local/**`).
- **Trong kênh điều phối bản chính (`docs/coordination/2026-11-27/`):**
  - `contracts/LIBRARY-UI-INVENTORY.md`
  - `evidence/AGY-T01/old/*.png` (54 ảnh bản cũ)
  - `evidence/AGY-M1/new/*.png` (50 ảnh bản mới), `evidence/AGY-M1/network-audit.json`, `evidence/AGY-M1/compare.md`
  - `reports/AGY-M1-REPORT.md`

## Kiểm tra đã chạy (lệnh + kết quả thật)
- `cd 'D:\Đồ án chuyên ngành\agents\agy\frontend'; npm run build` → `EXIT 0` (`tsc -b && vite build`, 3595 modules, built in 1.77s, `dist/_app/LibraryRoutes-*.js` + `dist/_app/LibraryRoutes-*.css`).
- `cd 'D:\Đồ án chuyên ngành\agents\agy\frontend'; npm run lint` → `EXIT 0` (`Found 7 warnings and 0 errors` trên 144 file; riêng `npx oxlint src/features/thu-vien`: **0 warnings, 0 errors** trên 24 file).
- `cd 'D:\Đồ án chuyên ngành\agents\agy\frontend'; npx vitest run` → `EXIT 0` (`12 passed (12)`, `64 passed (64)`, trong đó `src/features/thu-vien/thuVien.test.tsx`: **11/11 passed** cho carousel, auth header, lọc danh mục/SGK/học liệu/hướng dẫn, phân trang, chi tiết sách, tài khoản, trình đọc sách mở & SGK).
- Playwright Edge headless trên `http://127.0.0.1:5373` (`verify-m1.mjs` + `snap-auth.mjs`):
  - 24/24 trang `/thu-vien-moi/*` ở 1440px và 390px: **0 yêu cầu** tới `dlib.vn` hoặc `/thu-vien-so/assets/`, **0 `pageerror`**, **0 ảnh hỏng**.
  - Tương tác thật: carousel (`dot2Pressed=true`, `Tạm dừng → Tiếp tục`), trợ lý nổi (`helpVisible=true`, `Escape` đóng), menu di động 390px (`drawerVisible=true`), tra cứu sách (`searchApiCalled=true`, `30 sách` với từ khóa `voi`), trình đọc sách mở (`1/11 → 2/11`, lưu `localStorage["pvh-open-book-page:17727"]="1"`, reload phục hồi `2/11`), trình đọc SGK (`zoom 115%`, chuyển trang `2`, lưu `localStorage["pvh-textbook-page:939855181"]="1"`).
  - Đi xuyên suốt: `/` (`Trường THPT Phan Văn Hớn · Bản duyệt`, có nút Thư viện) → `/thu-vien-moi/` → bấm `Đăng nhập` (`/login?redirect=%2Fthu-vien-moi%2F`) → đăng nhập `student`/`Student@123` → quay lại `/thu-vien-moi/` hiện `DEMO — student (Học sinh)` → vào `/thu-vien-moi/app` hiện tài khoản & vai trò `Học sinh` → bấm `Cổng trường` về `/`.

## Tiêu chí trong phiếu
- [x] Phần A–E xong, commit trên `agy/work` (`eb83cd7`, `30712f4`).
- [x] Mọi trang trong `contracts/LIBRARY-UI-INVENTORY.md` đều có bản React ở `/thu-vien-moi/*` (trừ quản trị và 3 trang auth riêng đã chốt bỏ), dữ liệu thật từ `/thu-vien-so/api/*`, đã kiểm tra ở 1440px và 390px (bằng chứng: `evidence/AGY-M1/new/*.png`).
- [x] `evidence/AGY-M1/compare.md` đủ mọi trang; 0 yêu cầu tới `dlib.vn` hoặc `/thu-vien-so/assets/` (bằng chứng: `evidence/AGY-M1/network-audit.json`).
- [x] `npm run build`, `npm run lint` (0 lỗi), `npx vitest run` (12/12 file, 64/64 test) đều qua; có 11 unit test mới cho module thư viện.
- [x] Báo cáo `reports/AGY-M1-REPORT.md` theo mẫu.

## Việc còn lại / rủi ro / câu hỏi
- **Ghi chú về `/login?redirect=` (`frontend/src/components/auth/LoginForm.tsx`):** `LoginForm.tsx` hiện chỉ đọc đường dẫn quay lại từ `location.state.from.pathname` chứ **chưa đọc** tham số query `?redirect=`. Vì AGY không sửa file ngoài phạm vi `features/thu-vien/**`, mọi nút `Đăng nhập` trong thư viện đã truyền **cả** URL `/login?redirect=<trang hiện tại>` **lẫn** `state={{ from: { pathname: <trang hiện tại> } }}` nên khi bấm nút trong SPA vẫn tự quay đúng trang thư viện. Tuy nhiên, nếu người dùng tải lại trang tại `/login?redirect=...` (mất router state) thì sẽ rơi về `/portal`; đề xuất Claude bổ sung đọc `searchParams.get('redirect')` (có kiểm tra đường dẫn nội bộ an toàn) trong `LoginForm.tsx` ở đợt phù hợp.
- **Số trang trên thẻ danh sách tra cứu:** `/thu-vien-so/api/library/catalog` không trả trường số trang (`pages` chỉ có ở `/api/library/books/<id>`), nên danh sách hiển thị `Định dạng: Sách điện tử` và hiển thị đầy đủ `Số trang` tại trang chi tiết sách (đã ghi rõ trong `evidence/AGY-M1/compare.md`).
- **Phục vụ ảnh tĩnh `/thu-vien/*`:** Đã kiểm tra hoạt động bình thường trên Vite dev 5373 nhờ rule `reactRoutes` chứa `/thu-vien` trong `vite.config.ts`; khi chuyển cấu hình nginx/production ở mốc sau, cần đảm bảo đường dẫn `/thu-vien/*` được phục vụ file tĩnh từ `dist/thu-vien/`.
