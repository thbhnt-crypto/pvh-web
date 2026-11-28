# Báo cáo hoàn thành M13 — Tài khoản Học sinh & Phụ huynh theo mô hình trường THPT thực tế (`M13-REPORT.md`)

- **Ngày thực hiện:** 28/11/2026
- **Người thực hiện:** AGY-BE (Backend + Migration `V50` + Seed + File Excel mẫu + Integration Tests) · AGY (Giao diện + E2E + Ảnh `1440`/`390` + Teardown)
- **Đặc tả & Hợp đồng:** `tasks/M13-TAI-KHOAN-HS-PH.md` · `contracts/TAI-KHOAN-HS-PH-API.md`
- **Migration mới:** `backend/src/main/resources/db/migration/V50__m13_student_parent_accounts.sql` (kế tiếp `V49`)

---

## 1. Hạng mục Backend đã triển khai (AGY-BE)

### 1.1. Lược đồ CSDL (`V50__m13_student_parent_accounts.sql`)
- `user_login_aliases`: lưu bí danh đăng nhập tương thích ngược (`LEGACY_DEMO`, `STUDENT_CODE`, `PHONE`, `OTHER`) có unique index theo `lower(alias)` — giữ toàn bộ `demo_school_student_*` và `demo_school_guardian_*` đăng nhập bình thường để không vỡ E2E cũ và 6 script `claude-qc/*.py`.
- `account_activation_tokens`: lưu mã/liên kết kích hoạt một lần (`token_hash` SHA-256 + `short_code` như `KH-XXXX-XXXX`, xóa `short_code` ngay khi kích hoạt, hạn 7 ngày, không lưu hay xuất mật khẩu văn bản thường).
- `parent_registration_otps`: lưu OTP giả lập 6 chữ số (băm SHA-256, tối đa 5 lần thử, hạn 5 phút) cho phụ huynh có SĐT chưa có trong hồ sơ gia đình.
- Bổ sung cột `source` (`AUTO_FAMILY_RECORD`, `PHONE_REGISTRATION`, `MANUAL_STAFF`) trên `guardian_student_links` cùng các chỉ mục tra cứu SĐT (`idx_users_phone_lookup`, `idx_student_family_phone_lookup`).

### 1.2. Đăng nhập & Kích hoạt lần đầu
- `POST /api/v1/auth/login` nhận 1 ô định danh thống nhất (`username` / alias JSON `identifier`):
  - **Học sinh:** đăng nhập bằng **Mã học sinh** (`DS-HS-0350`, không phân biệt hoa/thường).
  - **Phụ huynh:** đăng nhập bằng **SĐT** trong hồ sơ gia đình (`0900033701`, tự chuẩn hóa dấu cách/chấm/gạch/`+84`).
  - **Cán bộ / GV / NV:** giữ nguyên `username`.
  - **Bí danh cũ (`demo_school_*`):** hoạt động 100% qua `user_login_aliases`.
  - **Chống dò tài khoản:** Mọi trường hợp không tồn tại, chưa kích hoạt (`PENDING_VERIFICATION`), bị khóa hay sai mật khẩu đều trả cùng `401 INVALID_CREDENTIALS`. Giữ nguyên giới hạn khóa 5 lần sai / 15 phút và `ForcedPasswordChangeFilter`.
- Kích hoạt tài khoản công khai: `GET /api/v1/auth/activation-info?code=...` & `POST /api/v1/auth/activate` (dùng một lần, đặt mật khẩu mới BCrypt, bật `ACTIVE`, ghi `audit_logs` `ACCOUNT_ACTIVATED`).

### 1.3. Liên kết Phụ huynh — Học sinh (tự động, OTP chờ GVCN & thủ công)
- **Tạo sẵn tài khoản PH & tự liên kết `VERIFIED`:** Chạy tự động khi Giáo vụ tạo/sửa HS kèm gia đình, khi nhập hàng loạt Excel, và khi hoàn tất tuyển sinh M10 (`AdmissionPublication` — bỏ nhắc "ID hồ sơ nội bộ" trong email). Hai anh/chị em cùng SĐT cha/mẹ dùng chung **đúng 1 tài khoản phụ huynh**.
- **SĐT chưa có trong hồ sơ gia đình:** `POST /api/v1/auth/parent-register/request-otp` (OTP giả lập + rate limit) → `POST /api/v1/auth/parent-register/verify` (SĐT + OTP + **mã học sinh + ngày sinh con** + mật khẩu, thông báo lỗi đồng nhất chống dò mã HS) → tạo tài khoản PH & liên kết trạng thái **`PENDING`** chờ GVCN xác nhận.
- **Đã bỏ hoàn toàn "ID học sinh nội bộ" (`studentId`):** `POST /api/v1/guardians/link-requests` chỉ nhận `{ studentCode, studentDateOfBirth, relationship }`.
- **GVCN xác nhận đúng lớp mình chủ nhiệm:** `GET /api/v1/guardians/links` và `POST /api/v1/guardians/verify-link` cho phép `gv_chunhiem` xem/duyệt/từ chối **chỉ học sinh đang học ở lớp mình chủ nhiệm** (`403` nếu thao tác lớp khác), đồng bộ `student_family_members` khi `VERIFIED`, mọi thao tác ghi `audit_logs`.
- **Quản lý thủ công Giáo vụ (`/api/v1/accounts/**`):** danh sách & tạo/sửa HS kèm gia đình (`/accounts/students`), danh sách & tạo/sửa PH (`/accounts/guardians`), gắn/gỡ liên kết thủ công (`/accounts/links`), gửi lại mã/liên kết kích hoạt (`/accounts/{userId}/resend-activation`, Mailpit + `SMS_SIMULATED`, không xuất mật khẩu).

### 1.4. Nhập / Xuất hàng loạt Excel & Bảng bàn giao GVCN (chuẩn M7)
- Tái sử dụng `ExcelStyleKit` và `previewToken` SHA-256 (`StudentFamilyExcelService`):
  - `GET /api/v1/accounts/students/excel/template` & `GET /api/v1/accounts/students/excel/export`: biểu mẫu 17 cột *"Danh sách học sinh + thông tin gia đình"* (mã HS trống = tự sinh, họ/tên đệm/tên, ngày sinh strict `dd/MM/uuuu` / `uuuu-MM-dd`, giới tính, dân tộc, địa chỉ, cha/mẹ/giám hộ khác).
  - `POST /api/v1/accounts/students/excel/import/preview` & `/confirm`: báo lỗi tiếng Việt theo từng dòng (SĐT sai, ngày sinh bất hợp lệ như `31/02/2011`, trùng mã HS, xung đột SĐT khác tên, nhận diện anh/chị em dùng chung SĐT PH), nhập lại cùng tệp **idempotent 0 trùng lặp**.
  - `GET /api/v1/accounts/classes/{classId}/handover-export`: xuất 2 sheet bàn giao GVCN (*Tài khoản Học sinh* & *Tài khoản Phụ huynh*) gồm tên đăng nhập + mã/liên kết kích hoạt một lần, **tuyệt đối không xuất mật khẩu văn bản thường**; GVCN chỉ xuất được lớp mình chủ nhiệm (`403` với lớp khác).
- Tệp Excel mẫu 40 HS mô phỏng: `infra/scripts/seed-demo-school/mau-nhap-hoc-sinh-gia-dinh.xlsx` (34 dòng hợp lệ + 2 dòng anh/chị em dùng chung SĐT PH + 4 dòng lỗi SĐT/ngày sinh `31/02`/trùng mã/thiếu SĐT).

### 1.5. Cổng "Con tôi" cho Phụ huynh & Cách ly tuyệt đối
- `GET /api/v1/guardians/children` (danh sách các con `VERIFIED` cho bộ chọn **"Chọn con"**) và `GET /api/v1/guardians/children/{studentId}/overview` (tổng hợp điểm công bố, chuyên cần/số buổi nghỉ, lịch thi/SBD, khoản thu, đơn xin nghỉ phép, thông báo).
- Siết chặt HTTP **`403`** trên toàn bộ API con khi PH truyền `studentId` không thuộc con của mình: `overview`, điểm/học bạ (`grading`), điểm danh (`attendance-records`), TKB (`timetable/me`), lịch thi (`exam-sessions/me`), khoản thu (`fees/me`), đơn xin phép (`leave-requests` GET/POST).

---

## 2. Dữ liệu mô phỏng sẵn M13 & Xác minh 2 vòng SHA-256
Bằng chứng: `docs/coordination/2026-11-27/evidence/M13/m13-seed-two-round.json`.

- **Tải lại 2 vòng liên tiếp (`seed_demo_school.py --reset` + `--verify`) trên schema `V50`:**
  - **Vòng 1:** **`56 / 56` checks ĐẠT** (`51` kiểm tra nền + `5` kiểm tra mới `DL-M13-01..05`).
  - **Vòng 2:** **`56 / 56` checks ĐẠT**.
  - **Đối chiếu SHA-256 giữa 2 vòng:** `77 / 77` bảng nền **0 sai khác**; `M10`, `M11`, `M12A`, `M12B` và **`M13`** (`5ed7caaff376fa2fe6f0acec615ec8373ed4bd6bff3df2d03731523932593a18`) **trùng 100%**.
- **Số liệu M13 thực tế trong DB demo (dải SĐT giả lập không gọi được `09000xxxxx`, email `@demo.example.test`):**
  - `504 / 504` học sinh đang học có `users.username = student_code` (`DS-HS-0337..0840`) + bí danh `demo_school_student_*`.
  - **`479` tài khoản phụ huynh `VERIFIED`** phủ đủ **100% `504` học sinh đang học**, trong đó **`25` cặp anh/chị em** dùng chung 1 tài khoản phụ huynh (vd. `0900033901` → `DS-HS-0339` 12A1 & `DS-HS-0674` 10A1).
  - **`10` tài khoản chưa kích hoạt** (`DS-HS-0835..0840` & `0900083501..0900083801`) kèm mã kích hoạt một lần `KH-M13S-*` / `KH-M13P-*` để demo luồng kích hoạt & bảng bàn giao GVCN.
  - **`6` yêu cầu liên kết `PENDING`** (`0900099101..0900099106`) chờ GVCN 6 lớp xác nhận.
  - `0` liên kết `VERIFIED` trỏ ra ngoài hồ sơ gia đình (`DL-M13-04 = true`).

---

## 3. Kết quả kiểm thử tự động
- **Backend Live Integration (`mvnw test -DliveIntegration=true`, `POSTGRES_TEST_DB=thptphanvanhon_agybe_test`):**
  - `M13StudentParentAccountIntegrationTest` (5 kịch bản bao phủ đăng nhập mã HS/SĐT/bí danh + chống dò + kích hoạt một lần; tự liên kết vs OTP chờ GVCN + chặn GVCN lớp khác 403; nhập Excel đúng/lỗi/nhập lại idempotent + bàn giao không mật khẩu + kiểm tệp mẫu 40 dòng; PH chỉ thấy con mình & 403 trên 8 API HS khác + gửi & GVCN duyệt đơn xin phép).
  - Tổng bộ kiểm thử backend: **`383 / 383` ĐẠT** (`0` lỗi, `0` bỏ qua — `mvnw test -DliveIntegration=true`, thời gian `5m46s` trên DB riêng `V1–V50`).
- **Frontend UI + E2E + Ảnh `1440`/`390` (AGY):**
  - Giao diện & Unit tests (`164017e` + `fa58fae`, đã gộp `7d4e6da`): `oxlint` **0 lỗi / 0 cảnh báo mới**, `npm run build` **ĐẠT (`3.784` modules)**, Vitest **`34/34` tệp · `182/182` test ĐẠT** (gồm `taiKhoanHsPh.test.tsx` 7/7).
  - E2E thực tế `frontend/e2e/pvh-m13-taikhoan.spec.ts` (`--workers=1`, Edge) chạy trên bản chính `http://127.0.0.1:5173 → :8080` (`master@d942987`, V50 + reseed `56/56`): **`4 / 4` ca ĐẠT (`27,3 s`, `0` rác CSDL)**:
    - `TK-M13-01`: Đăng nhập 1 ô bằng Mã HS (`DS-HS-0350`), bí danh cũ (`demo_school_student_0338`), SĐT có khoảng trắng (`0900 033 901`), xác minh chống dò 401 đồng nhất, kiểm tra trang kích hoạt `/kich-hoat-tai-khoan?code=KH-M13S-0835` & di động `390px`.
    - `TK-M13-02`: Phụ huynh 2 con (`0900033901`) đổi con `DS-HS-0339` (12A1) ↔ `DS-HS-0674` (10A1) tại Cổng **"Con tôi"**, gửi & hủy đơn xin nghỉ học ngay (0 rác DB), kiểm chặn `403` con người khác & di động `390px`.
    - `TK-M13-03`: Tự đăng ký phụ huynh 2 bước OTP mô phỏng (0 còn `"ID học sinh"`), GVCN lớp 12A1 (`demo_school_staff_0033`) duyệt hàng chờ liên kết & xuất bảng bàn giao `.xlsx` (xác minh `readXlsxWorkbook` đủ ≥2 sheet, **0 mật khẩu văn bản thường**) & di động `390px`.
    - `TK-M13-04`: Giáo vụ (`demo_school_staff_0046`) tìm HS chưa kích hoạt `DS-HS-0835`, lọc PH anh/chị em (`0900033901` — `2 con`), tải mẫu Excel xác minh đúng **17 cột**, xem trước tệp `mau-nhap-hoc-sinh-gia-dinh.xlsx` (40 HS, nhận diện nhóm anh/chị em & dòng lỗi tiếng Việt, 0 ghi DB), xuất bảng bàn giao lớp 10A4 (có mã `KH-...`, **0 mật khẩu văn bản thường**) & di động `390px`.
  - **Lỗi thật bắt được qua E2E và đã vá triệt để:** `GET /api/v1/accounts/classes/{classId}/handover-export` trả `HTTP 500` do `StudentFamilyExcelService.exportClassHandover` thiếu `@Transactional` read-write khi gọi `auditService.record(...)` (`ERROR: cannot execute INSERT in a read-only transaction`) → AGY-BE vá 1 dòng tại `ed1e29b` (gộp `d942987`) và chạy lại E2E đạt `4/4`.
  - **Minh chứng ảnh & thư viện nghiệm thu:** đã bổ sung **`15` ảnh M13** (`11` máy tính `1440×900` + `4` di động `390×844` trong `evidence/TK/TK-M13-*`), nâng tổng thư viện `http://127.0.0.1:5173/nghiem-thu/` lên **`622` ảnh (`501` desktop + `121` mobile) + `17` video demo**, `393/393` liên kết hợp lệ (`0` gãy).
