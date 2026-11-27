# AGY-M3 — MỐC LỚN: giao diện sổ điểm TT22, học bạ, thời khóa biểu + hàm chụp minh chứng
Trạng thái: DONE
Nhánh / commit: `agy/work` @ `c03792b` (đã gộp `master` @ `14b0cda`; chuỗi 4 commit A → D: `68968ce`, `9b82cc3`, `bb56e8a`, `c03792b`)

## Đã làm
- **Phần A — Sổ điểm Thông tư 22 (`frontend/src/features/diem/**`, `GradesPage.tsx`, `ReportsPage.tsx`):**
  - Bám sát `contracts/GRADING-API.md` (bao gồm cả mục *"Bổ sung 2026-11-28"* do Claude duyệt về `txScores`, `gkScore`, `ckScore`).
  - **Bảng lớp – môn – học kỳ (`Tt22GradebookPanel.tsx`):** hiển thị động số cột `TX1..TXn` (`2/3/4` cột theo thời lượng tiết/năm từ API) · `Giữa kỳ (Lần 1, Thi bù L2)` · `Cuối kỳ (Lần 1, Thi bù L2)` · `ĐTBmHK (TT22)`. Hỗ trợ di chuyển dọc nhanh bằng phím `Enter` / `ArrowDown` / `ArrowUp`, chọn trạng thái vắng (`Có mặt`, `Vắng có phép`, `Vắng không phép` kèm lý do), chỉ mở ô `Thi bù (L2)` khi `Lần 1` vắng (`DT-01`, `DT-02`).
  - **Môn đánh giá bằng nhận xét (`GDTC`, `HĐTN-HN`):** chỉ cho phép chọn `Đạt` / `Chưa đạt`, không hiển thị ô nhập số (`DT-04`).
  - **Quy trình khóa & sửa điểm sau khóa (`ScoreChangeApprovalsPanel.tsx`):** khởi tạo sổ (`UNINITIALIZED → OPEN`), lưu lô nguyên tử kèm khóa `version` (`409` → cảnh báo xung đột và nút tải lại), khóa sổ (`LOCK`), công bố (`PUBLISH`), mở khóa kèm lý do kiểm toán (`REOPEN`), gửi & duyệt yêu cầu sửa điểm sau khóa kèm tệp minh chứng (`DT-05`, `DT-08`).
  - **Điểm của tôi / của con (`MyPublishedGradesPanel.tsx`):** đọc `/grading/students/{studentId}/results`, chỉ hiển thị điểm thành phần (`txScores`, `gkScore`, `ckScore`) và kết quả đã công bố (`DT-09`).
  - **Chuyển đổi dữ liệu mẫu ↔ API thật (`features/diem/api.ts` & `fixtures.ts`):** lớp dữ liệu mẫu có bộ tính TT22 đầy đủ khớp 100% bảng tính tay `evidence/CODEX-M3/tinh-tay.md`; tự động chuyển sang API thật ngay khi `AGY-BE-M3` gộp lên `8080`.
- **Phần B — Kết quả, rèn luyện GVCN & Học bạ 3 năm (`ClassConductSummaryPanel.tsx`, `StudentTranscriptPage.tsx`):**
  - **Bảng tổng kết lớp (`ClassConductSummaryPanel.tsx`):** hiển thị ĐTB các môn, mức học tập TT22 (`Tốt/Khá/Đạt/Chưa đạt`), mức rèn luyện, danh hiệu (`Học sinh Xuất sắc` / `Học sinh Giỏi`), số buổi nghỉ có phép/không phép và hộp thoại chốt rèn luyện + nhận xét của GVCN có khóa `version`.
  - **Trang Học bạ 3 năm (`/portal/hoc-ba`, `/portal/hoc-ba/:studentId`):** trình bày theo mẫu Học bạ THPT chuẩn Thông tư 22 cho cả 3 năm học (`Lớp 10`, `Lớp 11`, `Lớp 12` và chế độ xem gộp trọn bộ 3 năm), đủ cột `TX1..TX4 · GK · CK · ĐTBm HK I · ĐTBm HK II · ĐTBm Cả năm` và bảng tổng hợp HK I / HK II / Cả năm. Hỗ trợ Hiệu trưởng ký duyệt nội bộ theo `revision` (khi điểm sửa sau ký tự chuyển sang `Cần ký lại · NEEDS_RESIGN`) và xuất/xem trước bản in chuẩn khổ A4 UTF-8 để trình duyệt In / Lưu PDF (`DT-06`, `DT-10`).
- **Phần C — Thời khóa biểu tự xếp, kéo thả & phê duyệt (`frontend/src/features/tkb/**`, `App.tsx`, `DashboardLayout.tsx`):**
  - Bám sát `contracts/TIMETABLE-API.md` với lớp dữ liệu mẫu có bộ giải tham lam MRV + sửa thế chỗ + tìm kiếm cục bộ cho đủ 12 lớp (`348` tiết/tuần, `0` vi phạm cứng), tự động chuyển sang API thật khi `/api/v1/timetable/*` sẵn sàng.
  - **Giáo vụ / BGH (`/portal/thoi-khoa-bieu`):** cấu hình giờ bận giáo viên, trọng số ràng buộc mềm và phân bố tiết CT 2018; bấm **`Xếp tự động`** (có tùy chọn giữ các tiết đã khóa từ `baseVersionId` — `TKB-04`); xem lưới tuần theo **Lớp / Giáo viên / Phòng học** + **bảng vi phạm ràng buộc** (nhảy thẳng tới lớp/GV liên quan); **kéo thả chỉnh tay** thẻ tiết học hoặc đổi ô/khóa tiết (kiểm trùng lớp/GV/phòng/tiết cố định tức thì, trả `409` tiếng Việt rõ ràng); luồng `Gửi duyệt` → `Phê duyệt TKB` → `Công bố áp dụng`.
  - **TKB của tôi / của con:** giao diện riêng cho Học sinh, Phụ huynh (chọn con đã xác minh) và Giáo viên xem bản công bố hiện hành trên cả máy tính và thẻ ngày di động `390px` (`TKB-05`).
  - Bổ sung 2 mục menu `Thời khóa biểu` và `Học bạ & Tổng kết` vào `DashboardLayout.tsx` theo đúng ma trận quyền KH1 mục 2.3 (Thủ thư, Admin kỹ thuật, Văn phòng không thấy).
- **Phần D — Hàm chụp minh chứng dùng chung `evidence()` & kiểm thử E2E (`frontend/e2e/support/evidence.ts`, `pvh-journey.spec.ts`, `pvh-m3.spec.ts`):**
  - Cài đặt `frontend/e2e/support/evidence.ts` đúng chuẩn Kế hoạch 4 mục 4.2, 9.1, 9.2: ánh xạ đủ 32 mã đối tượng CRUD 3 chữ cái + mã tiêu chí KH3 + 8 chuỗi nghiệp vụ `NV-01..08` về đúng **21 thư mục phân hệ chuẩn**; sinh tên file `<MÃ-CA>_<bước>_<vai-trò>_<cỡ>_<mô-tả>.png`; cập nhật nguyên tử `manifest.json` (`url`, `role`, `viewport`, `timestamp`, `sha256`); bật `reducedMotion: 'reduce'`, ép ảnh `lazy` tải ngay + cuộn trang trước khi chụp; tự động kiểm `scrollWidth <= innerWidth` ở cỡ `390px`; tự động chặn mọi request rò tới `dlib.vn` / `/thu-vien-so/assets/` và lỗi `pageerror`.
  - Chuyển toàn bộ `pvh-journey.spec.ts` sang dùng `evidence()` và viết mới `pvh-m3.spec.ts` kiểm thử xuyên suốt Phần A–C ở cả `1440px` và `390px`.
  - Đã ghi xác nhận chính thức **"Đồng ý"** vào cuối `docs/coordination/2026-11-27/contracts/KE-HOACH-4-GOP-Y-AGY.md`.

## File đã sửa / thêm
- **Trong worktree `D:\Đồ án chuyên ngành\agents\agy` (nhánh `agy/work`):**
  - `frontend/src/features/diem/{types.ts,tt22Utils.ts,fixtures.ts,api.ts,Tt22GradebookPanel.tsx,MyPublishedGradesPanel.tsx,ScoreChangeApprovalsPanel.tsx,ClassConductSummaryPanel.tsx,StudentTranscriptPage.tsx,diem.test.tsx}`
  - `frontend/src/features/tkb/{types.ts,labels.ts,fixtures.ts,api.ts,TimetableWeeklyGrid.tsx,TimetableConfigPanel.tsx,TimetablePage.tsx,tkb.test.tsx}`
  - `frontend/src/pages/portal/{GradesPage.tsx,ReportsPage.tsx}`
  - `frontend/src/components/layout/DashboardLayout.tsx`
  - `frontend/src/App.tsx`
  - `frontend/e2e/support/evidence.ts`, `frontend/e2e/{pvh-journey.spec.ts,pvh-m3.spec.ts}`, `frontend/playwright.pvh.config.ts`
  - **Không sửa bất kỳ file ngoài phạm vi nào** (không chạm backend, `vite.config.ts`, `api/client.ts`, `context/*`, `package.json`, `features/ho-so/*`).
- **Trong kênh điều phối bản chính (`docs/coordination/2026-11-27/`):**
  - `contracts/KE-HOACH-4-GOP-Y-AGY.md` (ghi xác nhận cuối: **Đồng ý**)
  - `evidence/AGY-M3/` (31 ảnh minh chứng `1440px` & `390px` phân vào 7 thư mục phân hệ chuẩn `CT, DT, HS, QT, TB, TK, TV` + `manifest.json` sinh tự động bằng chính hàm `evidence()`)
  - `reports/AGY-M3-REPORT.md`

## Kiểm tra đã chạy (lệnh + kết quả thật)
- **Loại backend đã chạy thử:** Bản chính `8080` đang phục vụ thật cho xác thực, danh mục năm/kỳ/lớp/môn, trang chính và hồ sơ `thptphanvanhon_demo`; riêng các endpoint mới `/api/v1/grading/*` và `/api/v1/timetable/*` (do `AGY-BE-M3` đang hoàn thiện và chưa gộp lên `8080` tại thời điểm chạy) đã được kiểm thử trọn vẹn qua **lớp dữ liệu mẫu hợp đồng** (`fromFixture: true`), và sẵn sàng tự chuyển sang API thật ngay khi `AGY-BE-M3` gộp.
- `cd 'D:\Đồ án chuyên ngành\agents\agy\frontend'; npm run build` → `EXIT 0` (`tsc -b && vite build`, `3620 modules transformed`).
- `cd 'D:\Đồ án chuyên ngành\agents\agy\frontend'; npm run lint` → `EXIT 0` (**0 errors**, 0 cảnh báo trên toàn bộ file mới của `features/diem`, `features/tkb`, `e2e`).
- `cd 'D:\Đồ án chuyên ngành\agents\agy\frontend'; npx vitest run` (**2 lần liên tiếp** trên mã cuối):
  - Lượt 1: `EXIT 0` — `Test Files 17 passed (17)`, `Tests 86 passed (86)`.
  - Lượt 2: `EXIT 0` — `Test Files 17 passed (17)`, `Tests 86 passed (86)`.
  - Đã bao gồm các unit test mới theo yêu cầu bổ sung của Claude: thi bù L2 thay L1 (`DT-02`), môn nhận xét chỉ có `Đạt/Chưa đạt` (`DT-04`), học sinh không thấy điểm chưa công bố (`DT-09`), khóa `version` `409`, ký Học bạ & chuyển `NEEDS_RESIGN` sau sửa điểm, xếp TKB 12 lớp `0` lỗi cứng & giữ khóa tiết khi xếp lại.
- `cd 'D:\Đồ án chuyên ngành\agents\agy\frontend'; npx playwright test -c playwright.pvh.config.ts` (Edge `msedge` trên `http://127.0.0.1:5373` nối `8080`, xuất ảnh qua `evidence()` vào `evidence/AGY-M3/`):
  - `EXIT 0` — **`9 passed (2.5m)`** (`5/5` ca `pvh-journey.spec.ts` + `4/4` ca `pvh-m3.spec.ts`, vượt qua toàn bộ kiểm tra không tràn ngang `390px`, `0` request `dlib.vn` và `0` `pageerror`).

## Tiêu chí trong phiếu
- [x] Phần A–E xong, commit từng phần trên `agy/work` (`68968ce`, `9b82cc3`, `bb56e8a`, `c03792b`).
- [x] Chạy mượt với dữ liệu mẫu hợp đồng cho `/grading/*` & `/timetable/*` kết hợp auth/danh mục/hồ sơ thật trên `8080`; tự động chuyển sang API thật khi `AGY-BE-M3` gộp.
- [x] Đã xác nhận **"Đồng ý"** vào cuối `contracts/KE-HOACH-4-GOP-Y-AGY.md`.
- [x] Ảnh `1440px`/`390px` + `manifest.json` sinh bằng `evidence()` tại `evidence/AGY-M3/`.
- [x] Báo cáo `reports/AGY-M3-REPORT.md` và nhắn `--agy--claude--xong-agy-m3`.

## Việc còn lại / ghi chú khi gộp chung với AGY-BE-M3
- Khi `AGY-BE-M3` hoàn tất và Claude gộp cả `AGY-BE-M3` + `AGY-M3` lên `8080`/`5173`, AGY sẵn sàng chạy lại ngay `npx playwright test -c playwright.pvh.config.ts` đối chiếu trực tiếp trên dữ liệu điểm & TKB 3 năm thật nếu Claude cần kiểm tra chéo.
- Về quay video tự động trong Playwright (`video: 'on'` ở đợt nghiệm thu KH4 mục 9.2): hiện máy chưa tải binary phụ trợ `ffmpeg` của Playwright (`C:\Users\ASUS\AppData\Local\ms-playwright\ffmpeg-1013\ffmpeg-win64.exe`), nên mặc định `playwright.pvh.config.ts` để `video: process.env.PVH_RECORD_VIDEO === '1' ? 'on' : 'off'`. Trước đợt 6 tổng nghiệm thu có quay video `.webm`, chỉ cần chạy một lần `npx playwright install ffmpeg` trong `frontend/` rồi đặt `PVH_RECORD_VIDEO=1`.
