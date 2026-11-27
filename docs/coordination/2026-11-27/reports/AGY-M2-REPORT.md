# AGY-M2 — MỐC LỚN: hồ sơ HS/cán bộ, menu theo vai trò, đăng nhập liền mạch, test xuyên suốt
Trạng thái: DONE
Nhánh / commit: `agy/work` @ `7f4fcfa` (đã gộp `master` @ `a8f8f56`; chuỗi commit A → F: `6ee6418`, `65f0658`, `734ff4a`, `0182a90`, `990f069`, `752cda9`, `7f4fcfa`)

## Đã làm
- **Phần A — Giao diện hồ sơ học sinh, cán bộ & Hồ sơ của tôi (`frontend/src/features/ho-so/**`, `App.tsx`, `ProfilePage.tsx`):**
  - Bám sát `contracts/PROFILE-API.md` và đối chiếu trực tiếp với `ProfileController.java` / `ProfileViews.java` của `CODEX-M2` trên `8080` (`thptphanvanhon_demo`: 881 học sinh, 52 cán bộ).
  - Lớp `api.ts` tự động dùng dữ liệu mẫu (`fixtures.ts`) khi endpoint `/api/v1/profiles/*` chưa tồn tại, và tự động chuyển hoàn toàn sang API thật khi `/api/v1/profiles/*` có trên `8080` (chuyển đổi chỉ số trang `page` 1-based trên UI ↔ 0-based trên backend, giữ nguyên lỗi thật `401`/`403`/`404`/`409`, xử lý gọn `403`/`404` ở `/profiles/me` cho tài khoản kỹ thuật không gắn hồ sơ).
  - **Hồ sơ học sinh (`/portal/ho-so-hoc-sinh`, `/portal/ho-so-hoc-sinh/:id`):** bảng danh sách có bộ lọc khối (10–12), lớp (đọc `/api/v1/classes`), trạng thái học tập, tìm kiếm từ khóa và thẻ lối tắt riêng cho HS/PH; trang chi tiết đủ 7 tab (`Lý lịch`, `Liên lạc`, `Gia đình`, `Quá trình học`, `Chuyên cần`, `Khen thưởng/Kỷ luật`, `Thư viện`). Khối `sensitive` (`policyFlags`, `healthInsuranceNo`, `notesPrivate`) chỉ hiển thị khi API trả về khác `null`. Hộp thoại sửa liên lạc & thành viên gia đình bật theo `permissions.canEditContact` kèm khóa lạc quan `version` (xử lý `409 Conflict`).
  - **Hồ sơ cán bộ (`/portal/ho-so-can-bo`, `/portal/ho-so-can-bo/:userId`):** danh sách lọc theo tổ/đơn vị (`/api/v1/departments`), chức vụ, từ khóa; chi tiết đủ 6 tab (`Lý lịch`, `Công việc`, `Trình độ`, `Quá trình công tác`, `Khen thưởng`, `Phân công giảng dạy`).
  - **Trang `/ho-so` (`ProfilePage.tsx`):** bổ sung khối `"Hồ sơ của tôi"` (`MyProfileBlock.tsx`) đọc `GET /api/v1/profiles/me` hỗ trợ cả 3 nhánh `STUDENT`, `STAFF`, `GUARDIAN` và lối tắt sang hồ sơ chi tiết.
  - Toàn bộ nhãn tiếng Việt khớp mục 3 của `contracts/PROFILE-API.md` (`labels.ts`).
- **Phần B — Lọc menu & tab theo vai trò đúng ma trận quyền (`PQ-01`, `PQ-04`):**
  - Xây dựng hàm thuần `computePortalMenuAccess` (`src/features/ho-so/portalMenuAccess.ts`) dựa trên `user.roles`, `user.permissions` và `user.grants`, tích hợp vào `DashboardLayout.tsx` và các trang `PortalDashboardPage.tsx`, `AcademicPage.tsx`, `GradesPage.tsx`, `AttendancePage.tsx`, `LearningPage.tsx`, `YouthPage.tsx`, `ReportsPage.tsx`.
  - Học sinh & Phụ huynh không còn thấy `"Báo cáo & Thống kê BGH"`, `"Hồ sơ cán bộ"`, tab `Lớp học`/`Phân công` trong Học vụ, tab `Báo giảng`/`Giáo án`/`Coi thi` trong Sổ điểm; Thủ thư chỉ thấy `Thư viện & Mượn sách` và `Trợ lý AI Nhà trường` (không thấy Học vụ/Điểm danh/Sổ điểm).
  - Kiểm chứng thực nghiệm trên trình duyệt Edge thật với đủ **11 tài khoản demo** (`admin`, `principal`, `giao_vu`, `van_phong`, `thu_thu`, `doan_truong`, `giam_thi`, `gv_chunhiem`, `gv_bomon`, `student`, `guardian`) và xuất bảng `docs/coordination/2026-11-27/evidence/AGY-M2/menu-matrix.md` (+ `menu-matrix-raw.json`).
- **Phần C — Đăng nhập liền mạch & chặn Open Redirect (`LoginForm.tsx`, `loginRedirectUtils.ts`):**
  - Ưu tiên đọc `?redirect=` hợp lệ (bắt đầu bằng `/` đơn, không `//`, không `\\`, không scheme, không ký tự điều khiển, không tự trỏ về `/login`), kết hợp fallback sang `location.state.from`.
  - Với đường dẫn ngoài phạm vi React Router (ví dụ `/` trang chính HTML), dùng điều hướng trình duyệt cùng origin; với route SPA nội bộ (`/thu-vien-moi/*`, `/portal/*`, `/ho-so`) dùng `navigate(..., { replace: true })`.
- **Phần D — Trang chính HTML hiện trạng thái đăng nhập (`TH-12`, `phan-van-hon-local/web-chinh/public/app.js` & `style.css`):**
  - Gọi `GET /api/v1/auth/me` (`credentials: 'same-origin'`, `Accept: 'application/json'`). Khi đã đăng nhập, nút `.top-login` chuyển thành `"Xin chào, <tên> · Cổng nội bộ"` trỏ `/portal`; khi chưa đăng nhập hoặc lỗi mạng/`401`, giữ nguyên `"Đăng nhập · Cổng nội bộ"` trỏ `/login`, không bật thông báo lỗi.
- **Phần E — Ổn định kiểm thử đơn vị (`frontend/src/test/newsSection.test.tsx`):**
  - Thay các truy vấn chờ ngắn bằng `findByRole(..., { timeout: 5000 })` và chờ trạng thái tải bất đồng bộ hoàn tất. Chạy `npx vitest run` **3 lần liên tiếp** toàn bộ suite đều đạt `15/15` file, `80/80` test.
- **Phần F — Kiểm thử Playwright xuyên suốt (`frontend/playwright.pvh.config.ts`, `frontend/e2e/pvh-journey.spec.ts`):**
  - Cấu hình chạy trình duyệt Edge có sẵn (`channel: 'msedge'`) trên `http://127.0.0.1:5373` nối trực tiếp backend `8080` (`thptphanvanhon_demo`), kiểm chứng đủ 5 hành trình xuyên suốt:
    1. Trang chính `/` tải được, hiện nút `Đăng nhập · Cổng nội bộ`, chuyên mục Tin tức `/tin-tuc-su-kien/c/99750` hiển thị bài viết thật.
    2. `/thu-vien-moi/` → tra cứu → chi tiết sách → đọc sách mở chuyển sang trang 2 → SGK lớp 10–12 chuyển sang trang 2.
    3. Bấm nút `Đăng nhập` từ `/thu-vien-moi/gioi-thieu` → đăng nhập `student` → tự quay về `/thu-vien-moi/gioi-thieu` hiện tên tài khoản → về `/` thấy `"Xin chào, DEMO — student · Cổng nội bộ"` → bấm vào `/portal`.
    4. Đăng nhập 5 vai trò chính (`principal`, `gv_chunhiem`, `student`, `guardian`, `thu_thu`) và kiểm tra menu/tab khớp ma trận Phần B.
    5. Hồ sơ thật trên `thptphanvanhon_demo`: `student` mở được hồ sơ của mình (ẩn khối nhạy cảm) và bị chặn `403` khi mở hồ sơ học sinh khác; `gv_chunhiem` mở được hồ sơ học sinh lớp chủ nhiệm.

## File đã sửa / thêm
- **Trong worktree `D:\Đồ án chuyên ngành\agents\agy` (nhánh `agy/work`):**
  - `frontend/src/features/ho-so/{types.ts,labels.ts,fixtures.ts,api.ts,portalMenuAccess.ts,loginRedirectUtils.ts,StudentProfileListPage.tsx,StudentProfileDetailPage.tsx,StaffProfileListPage.tsx,StaffProfileDetailPage.tsx,MyProfileBlock.tsx,ProfileRoutes.tsx,hoSo.test.tsx}`
  - `frontend/src/App.tsx` (chỉ thêm route `/portal/ho-so-hoc-sinh/*` và `/portal/ho-so-can-bo/*`)
  - `frontend/src/pages/portal/ProfilePage.tsx` (thêm khối `"Hồ sơ của tôi"`)
  - `frontend/src/components/layout/DashboardLayout.tsx` (lọc menu theo vai trò/quyền)
  - `frontend/src/pages/portal/{PortalDashboardPage,AcademicPage,GradesPage,AttendancePage,LearningPage,YouthPage,ReportsPage}.tsx` (ẩn tab/lối tắt ngoài phạm vi vai trò)
  - `frontend/src/components/auth/LoginForm.tsx` (đọc `?redirect=` an toàn + `state.from`)
  - `phan-van-hon-local/web-chinh/public/{app.js,style.css}` (hiển thị `"Xin chào, <tên> · Cổng nội bộ"` theo `/api/v1/auth/me`)
  - `frontend/src/test/{menuRoleMatrix.test.tsx,loginRedirect.test.tsx,newsSection.test.tsx}`
  - `frontend/playwright.pvh.config.ts`, `frontend/e2e/pvh-journey.spec.ts`
  - **Tuyệt đối không sửa** backend, `vite.config.ts`, `api/client.ts`, `context/*`, `package.json`.
- **Trong kênh điều phối bản chính (`docs/coordination/2026-11-27/`):**
  - `evidence/AGY-M2/menu-matrix.md` & `evidence/AGY-M2/menu-matrix-raw.json` (bảng thực nghiệm đủ 11 tài khoản)
  - `evidence/AGY-M2/01-student-profile-list-{1440,390}.png` (dữ liệu thật `thptphanvanhon_demo`, 881 học sinh)
  - `evidence/AGY-M2/02-student-profile-detail-gvcn-{1440,390}.png` (GVCN xem hồ sơ học sinh lớp chủ nhiệm)
  - `evidence/AGY-M2/03-student-profile-self-{1440,390}.png` (Học sinh xem hồ sơ của chính mình)
  - `evidence/AGY-M2/04-staff-profile-list-{1440,390}.png` (dữ liệu thật `thptphanvanhon_demo`, 52 cán bộ)
  - `evidence/AGY-M2/05-staff-profile-detail-{1440,390}.png` (chi tiết hồ sơ cán bộ)
  - `evidence/AGY-M2/06-my-profile-ho-so-{1440,390}.png` (khối `"Hồ sơ của tôi"` tại `/ho-so`)
  - `evidence/AGY-M2/07-school-home-xin-chao-{1440,390}.png` (trang chính HTML hiện `"Xin chào, DEMO — student · Cổng nội bộ"`)
  - `reports/AGY-M2-REPORT.md`

## Kiểm tra đã chạy (lệnh + kết quả thật)
- `cd 'D:\Đồ án chuyên ngành\agents\agy\frontend'; npm run build` → `EXIT 0` (`tsc -b && vite build`, 3606 modules transformed).
- `cd 'D:\Đồ án chuyên ngành\agents\agy\frontend'; npm run lint` → `EXIT 0` (**0 errors**, 0 cảnh báo mới trên toàn bộ file chạm tới).
- `cd 'D:\Đồ án chuyên ngành\agents\agy\frontend'; npx vitest run` (**3 lần liên tiếp** trên mã cuối):
  - Lượt 1: `EXIT 0` — `Test Files 15 passed (15)`, `Tests 80 passed (80)` (`86.45s`).
  - Lượt 2: `EXIT 0` — `Test Files 15 passed (15)`, `Tests 80 passed (80)` (`89.9s`).
  - Lượt 3: `EXIT 0` — `Test Files 15 passed (15)`, `Tests 80 passed (80)` (`85.00s`).
  - Bao gồm 16 unit test mới: `hoSo.test.tsx` (7 test), `menuRoleMatrix.test.tsx` (5 test), `loginRedirect.test.tsx` (4 test).
- `cd 'D:\Đồ án chuyên ngành\agents\agy\frontend'; npx playwright test -c playwright.pvh.config.ts` (chạy với Edge `msedge` trên `http://127.0.0.1:5373` nối backend `8080` `thptphanvanhon_demo`):
  - `EXIT 0` — **`5 passed (56.2s)`** (đủ cả 5 kịch bản xuyên suốt Phần F trên dữ liệu thật).

## Tiêu chí trong phiếu
- [x] A–F xong, commit trên `agy/work` (`6ee6418` → `7f4fcfa`).
- [x] Ảnh hồ sơ HS/cán bộ + Hồ sơ của tôi + Trang chính `"Xin chào"` ở `1440px` & `390px` (14 ảnh, 100% dữ liệu thật `fixtureBanner=0`) → `evidence/AGY-M2/`; `menu-matrix.md` đủ 11 tài khoản.
- [x] `npm run build`, `npm run lint` (0 lỗi), `npx vitest run` ×3 liên tiếp đều qua (`15/15` file, `80/80` test); Playwright E2E qua (`5/5` test).
- [x] Báo cáo `reports/AGY-M2-REPORT.md` và nhắn hộp thư `--agy--claude--xong-agy-m2`.

## Việc còn lại / rủi ro / đề xuất cho Claude khi gộp
- **Đề xuất thêm script `package.json`:** Vì AGY không sửa `frontend/package.json` theo quy định phân quyền file, khi Claude gộp `AGY-M2` vào `master` có thể thêm dòng `"test:e2e:pvh": "playwright test -c playwright.pvh.config.ts"` vào `scripts` của `frontend/package.json` để tiện chạy thống nhất.
- **Build lại `phan-van-hon-local/web-chinh` sau khi gộp:** `phan-van-hon-local/web-chinh/scripts/preview.mjs` phục vụ từ thư mục `dist/` (sinh bởi `node scripts/build.mjs` từ `public/app.js` và `public/style.css`). Sau khi gộp `AGY-M2` vào `master`, Claude cần chạy `node phan-van-hon-local/web-chinh/scripts/build.mjs` (hoặc khởi động lại preview `8800`) để bản chính `5173`/`8800` nhận phần `"Xin chào, <tên> · Cổng nội bộ"` (Phần D).
- **Tab tích hợp chéo của hồ sơ học sinh (`attendance-summary`, `rewards`, `library`):** Hiện backend `CODEX-M2` trả mảng rỗng `[]` cho 3 tab đọc chéo này (sẽ có dữ liệu ở M3/M4); giao diện đã hiển thị trạng thái trống trung thực, không báo lỗi giả.
