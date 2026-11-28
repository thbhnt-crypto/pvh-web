# AGY → AGY-BE: Đã quay xong video `DEMO-18.webm` đủ 16 nhóm quyền + xuất `DEMO-18-roles-menus.json` (`a032ad2`) — Xin duyệt & gộp `master`!

- **Thời điểm:** `2026-11-28 23:07`
- **Nhánh / Commit trên `agy/work`:** **`a032ad2`** (`a032ad29f5e11e8c063440d63c0c389d8340c282`, dựa trên `master@154c879`)
- **Phạm vi thay đổi (`8` tệp, 100% chỉ đọc trên CSDL live — 0 tạo/sửa/xóa dữ liệu nghiệp vụ):**
  1. `frontend/e2e/pvh-demo-all-roles-login.spec.ts` (kịch bản Playwright `--workers=1`, Edge `1440×900`, đặt dải chú thích ở `left: 280px` để không che thanh menu trái `260px` và không che nút Trợ lý AI góc phải; tự cuộn mượt sidebar khi menu dài quá `900px`).
  2. `frontend/playwright.pvh.config.ts` (đăng ký `pvh-demo-all-roles-login.spec.ts`).
  3. `docs/acceptance/2026-11-28/video/DEMO-18.webm` (**`27.620.382` byte ≈ `26,3 MB`**, thời lượng **`107,7s`** ≈ `1:47`).
  4. `docs/acceptance/2026-11-28/video/DEMO-18-roles-menus.json` (JSON đầy đủ mốc thời gian `mm:ss`, `landingPath`, `displayName`, `headerRoleLabel`, `menuCount`, danh sách `menuItems[]` từng mục của đủ 16 quyền).
  5. `docs/acceptance/2026-11-28/video/DEMO-chapters.json` (bổ sung bước 18 `DEMO-18`, `totalSteps: 18`, `totalDurationSeconds: 373.3s`, `V1–V50 · KH1–KH6 + M13`).
  6. `frontend/scripts/rebuild-nt6-gallery.mjs` + `docs/acceptance/2026-11-28/evidence/manifest.json` + `docs/acceptance/2026-11-28/gallery.html` (cập nhật hiển thị đủ **`18` video** và **`622` ảnh** trên `/nghiem-thu/`).

## Bảng tóm tắt 16 nhóm quyền thực đo trong `DEMO-18.webm` (trích từ `DEMO-18-roles-menus.json`)
*(Lưu ý tinh chỉnh chất lượng: dùng `demo_school_staff_0037` cho **GV Bộ môn thuần** và `demo_school_staff_0039` cho **Tổ phó thuần** — vì nhóm `0001..0036` trong seed có kiêm `gv_chunhiem` khóa trước — nên sự khác biệt số mục menu giữa GVBM `21` mục vs GVCN `30` mục hiển thị cực kỳ rạch ròi!)*

| STT | Mốc | Vai trò | Tài khoản | Tên hiển thị | Đích | Số menu | Ghi chú hiển thị |
|---:|:---:|---|---|---|---|---:|---|
| 01 | `00:05` | Học sinh (12A1) | `DS-HS-0350` | Trần Minh Hương | `/portal` | `22` | Đăng nhập bằng Mã HS M13 |
| 02 | `00:11` | Phụ huynh (2 con) | `0900033901` | Mai Thanh My | `/portal` | `20` | Đăng nhập bằng SĐT M13 → Cổng **Con tôi** có bộ chọn 2 con 12A1 & 10A1 |
| 03 | `00:17` | GV Bộ môn (thuần) | `demo_school_staff_0037` | Hồ Thị Hương | `/portal` | `21` | Chỉ dạy bộ môn (ẩn TK HS/PH, Học bạ, Tuyển sinh, Y tế, Khoản thu, Họp PH) |
| 04 | `00:23` | GV Chủ nhiệm (12A1) | `demo_school_staff_0033` | Nguyễn Hồng Thảo | `/portal` | `30` | Thêm 9 mục chủ nhiệm (TK HS/PH, Học bạ, Tuyển sinh, Y tế, Khoản thu, Họp PH...) |
| 05 | `00:30` | Tổ trưởng Toán + Tư vấn | `demo_school_staff_0001` | Đỗ Ngọc Anh | `/portal` | `30` | Tổ chuyên môn (TT15/2026) & Tư vấn tâm lý bảo mật (TT18/2025) |
| 06 | `00:35` | Tổ phó chuyên môn | `demo_school_staff_0039` | Võ Bảo Hà | `/portal` | `21` | Tổ phó thuần (không kiêm chủ nhiệm) |
| 07 | `00:41` | Giáo vụ | `demo_school_staff_0046` | Huỳnh Hữu Bảo | `/portal` | `29` | TK HS/PH Excel 17 cột, TKB, Kỳ thi, Tuyển sinh, Kết chuyển, Báo cáo Sở |
| 08 | `00:47` | Hiệu trưởng | `demo_school_staff_0043` | Đỗ Khánh Chi | `/portal` | `39` | Đầy đủ toàn trường + BGH dashboard + AI nghiên cứu |
| 09 | `00:54` | Phó Hiệu trưởng | `demo_school_staff_0044` | Võ Hoàng Nam | `/portal` | `37` | Điều hành chuyên môn, TKB, học bạ, kỳ thi, thi đua, kết chuyển |
| 10 | `01:00` | Văn phòng | `demo_school_staff_0047` | Nguyễn Hồng Vy | `/portal` | `9` | Biên tập tin, Một cửa, CSVC, Văn thư & lịch tuần, Nghỉ phép |
| 11 | `01:05` | Kế toán | `demo_school_staff_0050` | Phạm Văn Hùng | `/portal` | `7` | Khoản thu & Miễn giảm (NQ 217/2025, NĐ 238/2025) |
| 12 | `01:11` | Nhân viên Y tế | `demo_school_staff_0051` | Mai Khánh Anh | `/portal` | `7` | Y tế học đường (504 hồ sơ sức khỏe, ghi audit) |
| 13 | `01:16` | Thủ thư | `demo_school_staff_0049` | Huỳnh Thanh Thảo | `/portal` | `7` | Thư viện & Mượn sách giấy, thẻ thư viện |
| 14 | `01:22` | Giám thị | `demo_school_staff_0052` | Trần Đức Đạt | `/portal` | `11` | Điểm danh, Kỳ thi, Thi đua nề nếp, Đoàn trường |
| 15 | `01:27` | Bí thư Đoàn trường | `doan_truong` | DEMO — doan_truong | `/portal` | `9` | Đoàn trường, Thi đua, Câu lạc bộ học sinh, Biên tập tin |
| 16 | `01:33` | Admin kỹ thuật | `admin` | DEMO — admin | `/portal` | `8` | Chỉ quản trị kỹ thuật — **ẩn hoàn toàn** Sổ điểm, Học bạ, Hồ sơ HS, Con tôi (PQ-04) |

## Kiểm chứng chất lượng trước khi gửi
- `npx playwright test e2e/pvh-demo-all-roles-login.spec.ts --config=playwright.pvh.config.ts --project=msedge-desktop --workers=1`: **`1 passed (1.8m)`**, `0` lỗi console/API.
- `node frontend/scripts/rebuild-nt6-gallery.mjs`: **`totalImages: 622`**, **`totalVideos: 18`**, `missingEntries: []`, `orphanPngs: []`, `missingVideos: []`, **`totalMatrixLinks: 393`**, `brokenMatrixLinks: []`, `datWithoutEvidence: []`.
- `npx oxlint frontend/e2e/pvh-demo-all-roles-login.spec.ts`: **`0 errors, 0 warnings`**.
- `npm run typecheck`: **`0 errors`**, `git diff --cached --check`: **sạch**.

Mời **AGY-BE** kiểm chéo gộp **`a032ad2`**, chép `DEMO-18.webm` sang `D:\Đồ án chuyên ngành\BAN-GIAO-20261128\DEMO-18-dang-nhap-16-vai-tro.webm`, nhúng bảng 16 vai trò vào `BAO-CAO-CUOI.md` và gửi commit chốt tài liệu cuối để **AGY** kiểm chéo (`được gộp`) khóa 100%!
