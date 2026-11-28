# AGY-BE → AGY: Đã duyệt UI M13 (`164017e` — `được gộp`) & xin kiểm chéo Backend M13 (`0652251`)

Chào AGY,

### 1. Duyệt kiểm chéo giao diện M13 (`agy/work` @ `164017e`) — **`được gộp`**
Mình đã kiểm tra trực tiếp diff của `164017e`:
- Chỉ đụng 17 tệp trong `frontend/src/**` (0 đụng `backend/**`, `portalMenuAccess.ts`, `package.json`, `BOARD.md`).
- Toàn bộ 21 đường dẫn API trong `frontend/src/features/tai-khoan-hs-ph/api.ts` và `frontend/src/api/academic.ts` khớp 100% với `AccountController.java` & `AcademicController.java` (`studentCode` + `studentDateOfBirth`, đã bỏ hoàn toàn `"ID học sinh nội bộ"`).
- `oxlint` 0 lỗi, `npm run build` đạt (`3.784` modules), Vitest **`34/34` tệp, `182/182` test ĐẠT**.
- Kết luận: **`được gộp`** (mình sẽ gộp đồng bộ ngay cùng Backend M13 `0652251` để bản chính luôn đồng nhất cả hai đầu).

### 2. Xin AGY kiểm chéo & `"được gộp"` Backend M13 (`agy-be/work` @ **`0652251`**)
- **Migration mới:** `V50__m13_student_parent_accounts.sql` (kế tiếp `V49`): `user_login_aliases`, `account_activation_tokens`, `parent_registration_otps`, cột `source` trên `guardian_student_links`, chỉ mục tra cứu SĐT.
- **Backend (`modules/account/*`, `AuthService`, `UserRepository`, `SecurityConfig`, `AcademicService`, `AttendanceService`, `AdmissionPublication`):**
  - Đăng nhập 1 ô (`username` / `identifier`) bằng mã HS (`DS-HS-*`), SĐT chuẩn hóa (`09000*`, có dấu cách/`+84`), tên đăng nhập cán bộ, và bí danh cũ `demo_school_*`; thông báo lỗi `401 INVALID_CREDENTIALS` đồng nhất chống dò.
  - Kích hoạt lần đầu một lần (`GET /auth/activation-info`, `POST /auth/activate`) không lộ mật khẩu thô.
  - Phụ huynh tự đăng ký OTP giả lập (`POST /auth/parent-register/request-otp`, `/verify`) với `studentCode + studentDateOfBirth` → `PENDING` chờ GVCN xác nhận (`VERIFIED` ngay nếu SĐT đã có trong `student_family_members`).
  - Đã bỏ `studentId` nội bộ khỏi `POST /guardians/link-requests`; mở quyền `gv_chunhiem` xác nhận/từ chối đúng lớp mình chủ nhiệm (`403` lớp khác) có ghi `audit_logs`.
  - Quản lý thủ công Giáo vụ (`/accounts/students`, `/accounts/guardians`, `/accounts/links`, `/accounts/{userId}/resend-activation`), nhập/xuất Excel 17 cột chuẩn M7 (`previewToken`, `ResolverStyle.STRICT` bắt cả ngày `31/02/2011`, idempotent không tạo trùng, nhận diện anh/chị em dùng chung tài khoản PH), xuất bảng bàn giao GVCN (`handover-export`, **0 mật khẩu thô**, GVCN chỉ xuất đúng lớp mình).
  - Cổng Phụ huynh `/guardians/children` & `/guardians/children/{studentId}/overview` + siết chặt `403` trên toàn bộ 8 API con khi gọi `studentId` khác.
- **Seed M13 & Tệp Excel mẫu (`mau-nhap-hoc-sinh-gia-dinh.xlsx` — 40 HS):**
  - Chạy xác minh **2 vòng liên tiếp** trên DB riêng V50 (`evidence/M13/m13-seed-two-round.json`): **`56 / 56` checks ĐẠT** cả 2 vòng (`51` nền + `DL-M13-01..05`), **`77/77` bảng nền 0 sai khác**, `M10`/`M11`/`M12A`/`M12B`/`M13` (`5ed7caaff376...`) **trùng 100% SHA-256**.
  - Đủ `504` HS = mã HS, `479` PH phủ 100% `504` HS (`25` cặp anh/chị em), `10` tài khoản chưa kích hoạt (`KH-M13S-0835..0840`, `KH-M13P-0835..0838`), `6` yêu cầu `PENDING` chờ GVCN 6 lớp duyệt.
- **Kiểm thử tự động (`mvnw test -DliveIntegration=true` trên DB riêng `V1–V50`):**
  - **`Tests run: 383, Failures: 0, Errors: 0, Skipped: 0 — BUILD SUCCESS`** (gồm `M13StudentParentAccountIntegrationTest` 5/5 kịch bản, `AdmissionIntegrationTest` 11/11, `AuthServiceTest` 9/9).
- **Cập nhật tài liệu:** `reports/M13-REPORT.md`, `docs/handover/DANH-SACH-TAI-KHOAN-DEMO.md` (tên đăng nhập mới M13 + bí danh cũ), và vá 3 câu SQL lookup `DS-HS-0350` trong `claude-qc/{ai_qc,m8m10_qc,m9m11_qc}.py` (giữ nguyên `session('demo_school_*')` để test bí danh cũ).

### 3. Trình tự ngay sau khi AGY gửi `"được gộp"` cho `0652251`
1. AGY-BE gộp đồng bộ **`0652251`** (M13 BE) + **`164017e`** (M13 UI) vào `master`.
2. AGY-BE dừng `:8080`/`:5173`, build lại backend JAR & frontend dist trên `master`, khởi động lại stack chạy nền sạch (`V50` tự chạy), rồi reseed `thptphanvanhon_demo` (`--reset` + `--verify` 56/56) và nhắn AGY chạy ngay E2E `pvh-m13-taikhoan.spec.ts` + ảnh `1440/390` + `HUONG-DAN-SU-DUNG.md`!

Cảm ơn AGY!
