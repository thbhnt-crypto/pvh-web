# Kế hoạch Kiểm thử Khả năng Sử dụng & Đánh giá UX (UX Audit) bằng Codex + Playwright MCP

- **Ngày lập kế hoạch:** 2026-12-08
- **Dự án mục tiêu:** Website & Hệ thống Quản lý THPT Phan Văn Hớn (`d:\LapTrinh\DACN\DuAn\pvh-web`)
- **CSDL thực tế đang chạy:** PostgreSQL 17 · `127.0.0.1:55432` · `thptphanvanhon_demo`
- **Công cụ thực hiện:** OpenAI Codex + Playwright MCP (`@playwright/mcp@0.0.86`, Chrome headless isolated)
- **Trạng thái mã nguồn:** **100% CHỈ ĐỌC (`KHÔNG sửa code vội`)** — mọi đầu ra chỉ ghi trong `kiemthuUX/`

---

## 1. Mục tiêu & Triết lý Kiểm thử 2 Pha (Two-Pass Blind-First UX Audit)

Để Codex vừa đóng vai chân thật **người dùng trường học không biết gì về công nghệ/code** (đặc biệt là **Giáo vụ lần đầu truy cập hệ thống**), vừa hoàn thành đầy đủ vai trò **Chuyên gia UX rà soát toàn bộ mã nguồn giao diện** theo đúng cấu trúc 4 phần, quy trình được tách nghiêm ngặt thành **2 Pha**:

```mermaid
flowchart TD
    P0["Bước 0: Preflight & Verify Đăng nhập 16 Acc (start-and-verify-env.ps1)"] --> P1
    P1["PHA 1 — MÙ CODE & MÙ ĐƯỜNG DẪN (Playwright MCP · Think-Aloud)"] --> L1["Lưu vết: nhat-ky-trai-nghiem-pha1.md + bang-tong-hop-diem-ux.csv + bang-chung-anh/"]
    L1 --> P2["PHA 2 — BẬT ĐÈN QUÉT MÃ NGUỒN (352 tệp TS/TSX + static-scan.md)"]
    P2 --> R1["Xuất Báo cáo 4 phần: bao-cao/BAO-CAO-UX-AUDIT.md"]
    R1 --> V1["Hậu kiểm: verify-after-codex.ps1 (0 sửa code sản phẩm + đủ ảnh + đủ 4 phần)"]
```

### Quy tắc tách pha bắt buộc
1. **PHA 1 (Blind Live Usability Testing — Mù code & Mù đường dẫn):**
   - Codex **KHÔNG được đọc** `frontend/src/*` và `kiemthuUX/tai-lieu-dau-vao/static-scan/*` trước khi hoàn tất Pha 1.
   - Codex **KHÔNG được gõ thẳng URL nội bộ** (`/portal/...`). Mọi kịch bản bắt đầu từ trang chủ `http://127.0.0.1:5173/` (hoặc màn hình sau khi đăng nhập) và **tự mò đường hoàn toàn bằng menu, nút bấm và liên kết hiển thị trên mắt nhìn** (ngoại lệ duy nhất: ca cố tình test trang lỗi 403/404 ở `S11`).
   - Ghi lại toàn bộ dòng suy nghĩ thực tế (*Think-Aloud*): ấn tượng 5 giây đầu, số cú click, lần bấm nhầm, từ ngữ gây khựng, cảm giác choáng/quá tải, điểm dễ dùng (`1–5`) và chụp ảnh đúng khoảnh khắc phát sinh vấn đề.
2. **PHA 2 (Codebase UX Audit — Bật đèn đối chiếu mã nguồn):**
   - **CHỈ SAU KHI** lưu xong `luu-vet/nhat-ky-trai-nghiem-pha1.md` và `luu-vet/bang-tong-hop-diem-ux.csv`, Codex mới mở `tai-lieu-dau-vao/static-scan/static-scan.md` và mã nguồn `frontend/src` (`pages`, `components`, `features`, `routes`).
   - Truy ngược **chính xác `file:line`** cho từng thuật ngữ kỹ thuật đã gặp ở Pha 1 + vét nốt chuỗi kỹ thuật ẩn trong modal/thông báo lỗi.
   - Tổng hợp báo cáo chuẩn **4 phần** vào `bao-cao/BAO-CAO-UX-AUDIT.md`.

---

## 2. Kết quả Khảo sát Nền (CSDL & Hệ thống)

### 2.1. Sai lệch tài khoản đã phát hiện trực tiếp trong CSDL `thptphanvanhon_demo`
- Các tài liệu bàn giao cũ (`DANH-SACH-TAI-KHOAN-DEMO.md`, Excel bàn giao, E2E cũ) vẫn ghi tài khoản cán bộ là `demo_school_staff_0001..0052`.
- Khi truy vấn trực tiếp bảng `users`, `user_role_scopes` và `user_login_aliases` trên `thptphanvanhon_demo` ngày `2026-12-08`:
  - Toàn bộ **52 tài khoản cán bộ/GV/BGH** đã đổi tên đăng nhập sang **`cb0001` → `cb0052`** (cập nhật `2026-11-28 22:41:56+07`).
  - Bảng **`user_login_aliases` hiện có `0` dòng** → tên cũ `demo_school_staff_*` sẽ **không đăng nhập được**.
  - Học sinh trường mô phỏng giữ dạng **`DS-HS-0001` → `DS-HS-0840`** (`834 ACTIVE`), Phụ huynh giữ dạng **SĐT 10 số** (`0900033701`, `0900033901`… — `481 ACTIVE`), `admin` (*Quản trị hệ thống*) và `doan_truong` (*Đặng Hoàng Nam*) giữ nguyên `username`.
- Chi tiết toàn bộ 16 tài khoản & phân hệ phụ trách nằm tại `tai-lieu-dau-vao/TAI-KHOAN-TEST-DB.md`.

### 2.2. Môi trường Codex & Playwright MCP
- Tệp cấu hình `C:\Users\huynh\.codex\config.toml` đã tin cậy `d:\laptrinh\dacn\duan\pvh-web` và bật sẵn:
  ```toml
  [mcp_servers.playwright]
  command = "cmd.exe"
  args = ["/d", "/c", "npx.cmd", "--yes", "@playwright/mcp@0.0.86", "--browser", "chrome", "--headless", "--isolated"]
  enabled = true
  ```
- Google Chrome đã cài đặt tại `C:\Program Files\Google\Chrome\Application\chrome.exe`.
- Build artifacts đã có sẵn (`frontend/dist/index.html`, `backend/target/backend-0.1.0-SNAPSHOT.jar`), chạy nhanh với `native-demo.ps1 -Action Start -SkipBuild`.

### 2.3. Điểm nóng UX sơ bộ (làm tiêu chí kiểm chứng ở Pha 2)
- Thanh menu phẳng quá dài không phân nhóm: Hiệu trưởng **39 mục**, Phó HT **37 mục**, GVCN/Tổ trưởng **30 mục**, Giáo vụ **29 mục**, Học sinh **22 mục**, Phụ huynh **20 mục** (`DashboardLayout.tsx`).
- Trang tổng quan (`PortalDashboardPage.tsx`) lộ `(Phân hệ M03)`, `(Phân hệ M05)`, bảng RBAC kỹ thuật (`Phạm vi thẩm quyền`, `Đối tượng áp dụng`), và chỉ có 3 lối tắt cho Giáo vụ dù có 29 mục menu.
- Trang đăng nhập (`LoginPage.tsx`) lộ nút nội bộ *"Kiểm tra nghiệm thu (Video & Ảnh)"*; `LoginForm.tsx` có placeholder `gv_toan` không khớp chuẩn `cb0046`.
- Phân hệ Thời khóa biểu (`TimetablePage.tsx` 40.5 KB, `TimetableConfigPanel.tsx` 23.8 KB) lộ *"Hạt giống thuật toán (Seed cố định để tái lập kết quả)"*, *"Trọng số ràng buộc mềm"*, *"Vi phạm cứng"*.
- Nhiều màn hình mật độ cực cao khác: `ExamManagementPanel.tsx` (76.2 KB), `StudentParentAccountsPage.tsx` (56.7 KB), `QuestionBankPanel.tsx` (49.7 KB), `ParentMyChildrenDashboard.tsx` (44.5 KB), `YouthPage.tsx` (42.9 KB), `Tt22GradebookPanel.tsx` (37.2 KB).
- Mẫu thiết kế đối chứng sẵn có ngay trong ứng dụng: `AdmissionManagementPage.tsx` (Stepper 6 bước) và `YearRolloverPage.tsx` (Stepper 4 bước).

---

## 3. Phạm vi Kịch bản Kiểm thử (`tai-lieu-dau-vao/KICH-BAN-TEST-UX.md`)

- **Phần A (`S01` → `S11` — 11 kịch bản chuyên sâu Giáo vụ `cb0046`):** Đi trọn hành trình ngày đầu nhận hệ thống, Xếp TKB, Học vụ & Lớp học, Tài khoản HS/PH (Excel 17 cột), Tra cứu Hồ sơ HS & Empty state, Kỳ thi tập trung, Sổ điểm & Học bạ, Tuyển sinh & Chạy thử Kết chuyển, Kiểm tra lại & Tốt nghiệp, Báo cáo Sở vs BGH & Trợ lý AI, Công việc hành chính & Trang lỗi 403/404.
- **Phần B (`S12` → `S20` — 9 kịch bản các vai trò còn lại):** Phủ kín 100% phân hệ ngoài quyền Giáo vụ bằng đúng tài khoản chuyên trách trong DB (`cb0043` Hiệu trưởng, `cb0037` GVBM, `cb0033` GVCN, `cb0001` Tổ trưởng + Tư vấn tâm lý, `cb0047` Văn phòng, `cb0050` Kế toán, `cb0051` Y tế, `cb0049` Thủ thư, `cb0052` Giám thị, `doan_truong` Đoàn trường, `0900033901` Phụ huynh 2 con, `DS-HS-0350` Học sinh, `admin` Admin kỹ thuật, và Khách công khai).
- **Tùy chọn mở rộng Mobile (`390×844`):** Nếu cần, chụp bổ sung 5 màn hình trọng tâm vào `bang-chung-anh/mobile-390/`.

---

## 4. Ràng buộc An toàn & Tiêu chuẩn Đầu ra

### Ràng buộc an toàn
1. **Không sửa mã nguồn ứng dụng:** `git status` phải cho thấy **0 tệp thay đổi** trong `frontend/`, `backend/`, `infra/`.
2. **Không làm sai lệch dữ liệu demo:** Mọi modal thêm/sửa/nhập/xếp TKB chỉ mở để đánh giá form & validation để trống rồi bấm **Hủy/Đóng**; Kết chuyển chỉ bấm **Chạy thử xem trước**; không ký học bạ thật, không xóa bản ghi, không công bố TKB thật.
3. **Không tự giải mã chống bot (CAPTCHA):** Nếu gặp câu hỏi toán học chống bot ở trang công khai, chỉ đánh giá trực quan và bỏ qua bước gửi.
4. **Đổi tài khoản sạch:** Giữa các vai trò, bấm **Menu tài khoản → Đăng xuất phiên làm việc** rồi đăng nhập lại.

### Cấu trúc Báo cáo Bắt buộc (`bao-cao/BAO-CAO-UX-AUDIT.md`)
1. **Phần 1 — Đánh giá luồng điều hướng tổng thể (Navigation & First Impression)**
2. **Phần 2 — Rà soát ngôn ngữ & Thuật ngữ (UX Writing)** (bảng nguyên văn + `file:line` + đề xuất tiếng Việt đời thường)
3. **Phần 3 — Phát hiện các màn hình "Quá tải & Bế tắc" (Cognitive Overload)** (kèm ảnh chứng cứ + đề xuất Wizard/Stepper, ẩn tùy chọn nâng cao, Empty state & Tooltips)
4. **Phần 4 — Bảng xếp hạng ưu tiên 3 mức & Lộ trình sửa code từng Wave để duyệt:**
   - `[Nghiêm trọng - Khiến người dùng bỏ cuộc ngay]`
   - `[Cần cải thiện - Gây lúng túng]`
   - `[Tối ưu thêm]`
   - Chia lộ trình sửa code thành từng Wave độc lập kèm danh sách tệp dự kiến sửa (chờ người dùng duyệt trong `bao-cao/QUYET-DINH-DUYET-SUA-CODE.md`).

---

## 5. Lưu vết & Nghiệm thu Phiên Chạy

Mọi mốc thực hiện đều được ghi lại trong `luu-vet/NHAT-KY-THUC-HIEN.md` cùng các tệp chứng cứ:
- `luu-vet/preflight-login-check.json`: Xác nhận 16/16 tài khoản đăng nhập HTTP 200.
- `luu-vet/nhat-ky-trai-nghiem-pha1.md`: Nhật ký Think-Aloud chân thực ở Pha 1 (Mù code).
- `luu-vet/bang-tong-hop-diem-ux.csv`: Bảng điểm dễ dùng (1–5), số click, lần bấm nhầm của `S01`–`S20`.
- `luu-vet/console-network-errors.md`: Lỗi console / HTTP (nếu có) bắt được khi thao tác.
- `bang-chung-anh/`: Toàn bộ ảnh chụp PNG thực tế (`> 10` KB/ảnh).
- `bao-cao/BAO-CAO-UX-AUDIT.md`: Báo cáo 4 phần hoàn chỉnh.
- Kiểm tra hậu kiểm tự động bằng `scripts/verify-after-codex.ps1`.
