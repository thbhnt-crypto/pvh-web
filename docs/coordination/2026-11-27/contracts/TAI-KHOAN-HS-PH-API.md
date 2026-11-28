# Hợp đồng API M13 — Tài khoản Học sinh & Phụ huynh theo mô hình trường THPT thực tế

- **Phiên bản:** `v1.0` (`2026-11-28`, AGY-BE)
- **Migration được cấp:** `V50__m13_student_parent_accounts.sql` (kế tiếp `V49` trên `master`)
- **Phạm vi thực hiện:** AGY-BE (backend + V50 + seed + file Excel mẫu + integration test) · AGY (giao diện + E2E + ảnh 1440/390 + teardown)
- **Nguyên tắc tương thích ngược:** Giữ nguyên bí danh đăng nhập `demo_school_*` trong bảng `user_login_aliases` để toàn bộ E2E cũ và 6 script `infra/scripts/acceptance/claude-qc/*.py` chạy thông suốt.

---

## 1. Đăng nhập, Kích hoạt tài khoản & Đổi mật khẩu lần đầu

### 1.1. `POST /api/v1/auth/login` (công khai, có CSRF & rate limit / khóa 5 lần sai / 15 phút)
- **Nhãn ô nhập trên UI:** `"Mã học sinh / Số điện thoại / Tên đăng nhập"` (placeholder gợi ý: `"VD: DS-HS-0350, 0900033701 hoặc demo_school_staff_0001"`).
- **Request JSON:**
  ```json
  { "username": "DS-HS-0350", "password": "..." }
  ```
  *(Backend cũng chấp nhận key `identifier` nếu client gửi `identifier` thay cho `username`, ưu tiên `username`.)*
- **Chuẩn hóa & tra cứu định danh (thứ tự 1 câu truy vấn có lock ghi):**
  1. **Học sinh:** `users.username` = `students.student_code` (không phân biệt hoa/thường, vd. `DS-HS-0350`).
  2. **Phụ huynh:** `users.username` = số điện thoại chuẩn hóa 10 chữ số bắt đầu bằng `0` (vd. `0900033701`). Backend tự động bỏ dấu cách/chấm/gạch ngang và đổi tiền tố `+84`/`84` sang `0` (vd. `0900 033 701` hoặc `+84900033701` → `0900033701`).
  3. **Cán bộ / GV / NV:** giữ nguyên `username` hiện tại (`demo_school_staff_*`, `admin`, ...).
  4. **Email** hoặc **bí danh cũ** (`user_login_aliases.alias`, vd. `demo_school_student_0350`, `demo_school_guardian_0337`).
- **Chống dò tài khoản (anti-enumeration):** Mọi trường hợp không tồn tại, chưa kích hoạt (`PENDING_VERIFICATION`), bị khóa (`LOCKED`), vô hiệu hóa (`DISABLED`) hoặc sai mật khẩu đều trả **cùng 1 mã và 1 thông báo**:
  - `HTTP 401`, `title = "INVALID_CREDENTIALS"`, `detail = "Tên đăng nhập hoặc mật khẩu không chính xác"`.
- **Response `200 OK`:** `ApiResponse<AuthPrincipalDto>` (giữ nguyên cấu trúc hiện tại, bổ sung `phone` tùy chọn nếu cần; nếu `mustChangePassword = true`, UI điều hướng bắt buộc tới `/doi-mat-khau-bat-buoc`).

### 1.2. Kích hoạt tài khoản qua liên kết / mã một lần (công khai, `permitAll`)
- **`GET /api/v1/auth/activation-info?code=<codeOrToken>`**
  - Trả về `200 OK`:
    ```json
    {
      "data": {
        "valid": true,
        "loginName": "DS-HS-0350",
        "fullName": "Nguyễn Minh An",
        "roleLabel": "Học sinh",
        "expiresAt": "2026-12-05T14:00:00Z"
      }
    }
    ```
  - Khi mã không hợp lệ / đã dùng / hết hạn: trả `200 OK` với `{ "data": { "valid": false } }` (không lộ thông tin tài khoản).
- **`POST /api/v1/auth/activate`** (có CSRF)
  - Request: `{ "code": "<codeOrToken>", "newPassword": "<>=8 ký tự>" }`
  - Hành vi: kiểm tra mã chưa dùng và còn hạn → băm BCrypt mật khẩu mới, đặt `status = 'ACTIVE'`, `mustChangePassword = false`, tăng `securityVersion`, đánh dấu mã đã dùng (`used_at = NOW()`, xóa `short_code`), ghi `audit_logs` (`ACCOUNT_ACTIVATED`).
  - Response: `200 OK` `{ "data": { "activated": true, "loginName": "..." }, "message": "Kích hoạt tài khoản thành công. Bạn có thể đăng nhập ngay." }`
  - Lỗi: `400 INVALID_ACTIVATION_CODE` nếu mã sai/hết hạn/đã dùng.
- **Route UI đề xuất cho AGY:** `/kich-hoat-tai-khoan` (đọc `?code=` hoặc `?token=` từ URL, cho phép nhập mã thủ công + mật khẩu mới + xác nhận mật khẩu).

---

## 2. Tự đăng ký Phụ huynh bằng SĐT + Mã HS + Ngày sinh con + OTP giả lập

Áp dụng khi **SĐT phụ huynh chưa có trong hồ sơ gia đình** của con (hoặc phụ huynh muốn tự mở tài khoản mới). **Không còn sử dụng "ID học sinh nội bộ" ở bất kỳ API hay màn hình nào.**

### 2.1. `POST /api/v1/auth/parent-register/request-otp` (công khai, `permitAll`, có rate limit)
- Request: `{ "phone": "0900 123 456" }`
- Kiểm tra định dạng SĐT Việt Nam (`0` + 9 chữ số sau chuẩn hóa).
- Tạo OTP 6 chữ số (hạn 5 phút), lưu băm SHA-256 vào `parent_registration_otps`, ghi log kênh mô phỏng `SMS_SIMULATED` (không gửi SMS thật).
- Response `200 OK`:
  ```json
  {
    "data": {
      "phone": "0900123456",
      "expiresInSeconds": 300,
      "simulated": true,
      "simulatedOtp": "482913",
      "note": "Mã OTP mô phỏng dùng để kiểm thử trên môi trường nội bộ (không gửi SMS thật)."
    }
  }
  ```
  *(Lưu ý: `simulatedOtp` chỉ trả ra ở môi trường `demo`/`dev`/`test`, giúp UI hiển thị khung thông báo OTP mô phỏng để kiểm thử trực tiếp không cần nhà mạng.)*

### 2.2. `POST /api/v1/auth/parent-register/verify` (công khai, `permitAll`, có rate limit)
- Request:
  ```json
  {
    "phone": "0900123456",
    "otp": "482913",
    "fullName": "Nguyễn Thị Hồng",
    "email": "hong.ph@demo.example.test",
    "password": "<>=8 ký tự>",
    "studentCode": "DS-HS-0350",
    "studentDateOfBirth": "2010-05-14",
    "relationship": "MOTHER"
  }
  ```
  - `email`: tùy chọn (nếu trống tự sinh `<phone>@parent.demo.invalid`).
  - `relationship`: `FATHER | MOTHER | GUARDIAN | OTHER`.
- Kiểm tra:
  - OTP đúng, còn hạn, tối đa 5 lần sai (`400 INVALID_OTP`).
  - `studentCode` + `studentDateOfBirth` khớp đúng 1 học sinh đang học (`400 INVALID_STUDENT_VERIFICATION`: `"Thông tin mã học sinh và ngày sinh không khớp hồ sơ nhà trường."` — thông báo đồng nhất, không dò được mã HS).
  - Nếu SĐT đã tồn tại tài khoản đang hoạt động (`ACTIVE`) → `409 PHONE_ALREADY_REGISTERED` (`"Số điện thoại này đã có tài khoản. Vui lòng đăng nhập hoặc dùng chức năng quên mật khẩu."`).
  - Nếu SĐT đã có trong `student_family_members` của đúng học sinh đó → kích hoạt/tạo tài khoản và liên kết **`VERIFIED`** ngay; ngược lại (SĐT **không có trong hồ sơ gia đình**) → tạo tài khoản `ACTIVE` + tạo liên kết trạng thái **`PENDING`** chờ GVCN lớp của học sinh xác nhận.
- Response `201 Created`:
  ```json
  {
    "data": {
      "userId": 1234,
      "loginName": "0900123456",
      "linkId": 567,
      "linkStatus": "PENDING",
      "autoVerified": false,
      "message": "Đăng ký thành công. Yêu cầu liên kết con đã gửi tới giáo viên chủ nhiệm để xác nhận."
    }
  }
  ```
- **Lưu ý về `POST /api/v1/auth/register` cũ:** Giữ tương thích cho unit test cũ nhưng giao diện `/dang-ky-phu-huynh` mới dùng luồng 2 bước OTP ở mục `2.1 → 2.2`!

---

## 3. Liên kết Phụ huynh — Học sinh (Phụ huynh, GVCN, Giáo vụ)

### 3.1. `POST /api/v1/guardians/link-requests` *(ĐÃ BỎ `studentId` nội bộ!)*
- Vai trò: `guardian`.
- Request JSON (**chỉ nhận `studentCode` + `studentDateOfBirth` + `relationship`**, từ chối/bỏ qua `studentId` nội bộ):
  ```json
  {
    "studentCode": "DS-HS-0350",
    "studentDateOfBirth": "2010-05-14",
    "relationship": "MOTHER"
  }
  ```
- Hành vi:
  - Khớp `student_code` (không phân biệt hoa/thường) + `date_of_birth`. Không khớp → `400 INVALID_STUDENT_VERIFICATION`.
  - Nếu SĐT của phụ huynh đã nằm trong `student_family_members` của học sinh này → tự động tạo liên kết **`VERIFIED`** + gắn `guardian_user_id` + ghi audit `GUARDIAN_LINK_AUTO_VERIFIED`.
  - Nếu SĐT chưa có trong hồ sơ gia đình → tạo liên kết **`PENDING`** + ghi audit `GUARDIAN_LINK_REQUESTED`. Khi `PENDING`, response **không tiết lộ** họ tên học sinh (`studentName = null`).
- Response `201 Created`: `ApiResponse<GuardianLinkDto>`.

### 3.2. `GET /api/v1/guardians/my-links`
- Vai trò: `guardian`.
- Trả danh sách `GuardianLinkDto` của phụ huynh đang đăng nhập (mở rộng thêm `classId`, `className`, `guardianPhone`, `source`). Với liên kết chưa `VERIFIED`, `studentName` và `studentCode` vẫn ẩn (`null`) để bảo mật.

### 3.3. `GET /api/v1/guardians/links?status=PENDING&classId=...`
- Vai trò: **`principal`, `giao_vu`** (toàn trường) **và `gv_chunhiem` (CHỈ lớp mình chủ nhiệm)**.
- `status`: `PENDING | VERIFIED | REJECTED | ALL` (mặc định `PENDING`).
- Nếu GVCN truyền `classId` không thuộc lớp mình chủ nhiệm → `403 FORBIDDEN_STUDENT_RECORD`.
- Response `200 OK`: `ApiResponse<List<GuardianLinkDto>>`:
  ```json
  {
    "id": 101,
    "guardianId": 45,
    "guardianUserId": 980,
    "guardianName": "Trần Thị Lan",
    "guardianPhone": "0900123456",
    "guardianEmail": "lan@demo.example.test",
    "studentId": 412,
    "studentCode": "DS-HS-0350",
    "studentName": "Nguyễn Minh An",
    "classId": 25,
    "className": "12A1",
    "relationship": "MOTHER",
    "status": "PENDING",
    "source": "PHONE_REGISTRATION",
    "inFamilyRecord": false,
    "verifiedBy": null,
    "verifiedAt": null,
    "verificationNotes": null,
    "createdAt": "2026-11-28T10:00:00Z"
  }
  ```

### 3.4. `POST /api/v1/guardians/verify-link`
- Vai trò: **`principal`, `giao_vu`** (toàn trường) **và `gv_chunhiem` (CHỈ học sinh đang học ở lớp mình chủ nhiệm)**.
- Request: `{ "linkId": 101, "status": "VERIFIED", "verificationNotes": "Đã đối chiếu sổ liên lạc lớp 12A1" }` (`status`: `VERIFIED | REJECTED`).
- Nếu GVCN cố xác nhận liên kết của học sinh thuộc **lớp khác** → **`403 FORBIDDEN_STUDENT_RECORD`**.
- Khi duyệt `VERIFIED`: đồng bộ bổ sung/liên kết `student_family_members.guardian_user_id` cho học sinh để bảo đảm tính toàn vẹn hồ sơ gia đình, ghi `audit_logs` (`GUARDIAN_LINK_VERIFIED` / `GUARDIAN_LINK_REJECTED`).

---

## 4. Quản lý thủ công Học sinh, Phụ huynh & Liên kết (Giáo vụ / BGH)

Tất cả endpoint dưới `/api/v1/accounts/**` yêu cầu `principal` hoặc `giao_vu` (riêng `handover-export` cho phép thêm **`gv_chunhiem` cho đúng lớp mình chủ nhiệm**).

### 4.1. Học sinh & hồ sơ gia đình
- **`GET /api/v1/accounts/students`**
  - Query: `academicYearId`, `classId`, `gradeLevel`, `q` (tìm theo mã HS, họ tên, SĐT PH), `activationStatus` (`ACTIVE | PENDING_ACTIVATION | LOCKED | ALL`), `page` (1-based), `size` (mặc định 20, tối đa 100).
  - Item `StudentAccountRowDto`:
    ```json
    {
      "studentId": 412,
      "studentCode": "DS-HS-0350",
      "loginName": "DS-HS-0350",
      "fullName": "Nguyễn Minh An",
      "lastName": "Nguyễn",
      "middleName": "Minh",
      "firstName": "An",
      "dateOfBirth": "2009-04-12",
      "gender": "NAM",
      "ethnicity": "Kinh",
      "address": "Xã Bà Điểm, TP.HCM",
      "academicYearId": 1,
      "classId": 25,
      "className": "12A1",
      "enrollmentStatus": "STUDYING",
      "accountStatus": "ACTIVE",
      "activationStatus": "ACTIVE",
      "mustChangePassword": false,
      "familyMembers": [
        { "id": 1, "relation": "FATHER", "fullName": "...", "phone": "0900035002", "email": "...", "guardianUserId": null },
        { "id": 2, "relation": "MOTHER", "fullName": "...", "phone": "0900035001", "email": "...", "guardianUserId": 990 }
      ],
      "verifiedGuardianCount": 1,
      "pendingGuardianCount": 0
    }
    ```
- **`POST /api/v1/accounts/students`** — Tạo thủ công học sinh + hồ sơ gia đình + tự động tạo tài khoản HS (tên đăng nhập = mã HS; nếu để trống `studentCode` hệ thống tự sinh `HS<year><seq>`) + tự tạo/dùng lại tài khoản PH theo SĐT (anh chị em cùng SĐT dùng chung 1 tài khoản) + tự liên kết `VERIFIED` + gửi liên kết kích hoạt (Mailpit / SMS mô phỏng).
  - Request JSON `UpsertStudentWithFamilyRequest`:
    ```json
    {
      "studentCode": "",
      "lastName": "Nguyễn",
      "middleName": "Minh",
      "firstName": "Khôi",
      "dateOfBirth": "2011-06-15",
      "gender": "NAM",
      "ethnicity": "Kinh",
      "address": "Xã Bà Điểm, TP.HCM",
      "academicYearId": 1,
      "classId": 29,
      "father": { "fullName": "Nguyễn Văn Bình", "phone": "0900900101", "email": "binh@demo.example.test" },
      "mother": { "fullName": "Lê Thị Mai", "phone": "0900900102", "email": "mai@demo.example.test" },
      "otherGuardian": null,
      "sendActivation": true
    }
    ```
- **`PUT /api/v1/accounts/students/{studentId}`** — Cập nhật thông tin học sinh + thành viên gia đình; nếu thêm/đổi SĐT cha/mẹ sẽ tự đồng bộ tài khoản PH và liên kết `VERIFIED` tương ứng.

### 4.2. Phụ huynh & Liên kết thủ công
- **`GET /api/v1/accounts/guardians`**
  - Query: `q` (SĐT, họ tên, email, tên/mã con), `classId`, `activationStatus` (`ACTIVE | PENDING_ACTIVATION | LOCKED | ALL`), `onlyMultiChild` (`true/false`), `page` (1-based), `size`.
  - Item `GuardianAccountRowDto`:
    ```json
    {
      "userId": 990,
      "guardianId": 120,
      "loginName": "0900033901",
      "phone": "0900033901",
      "fullName": "Trần Thị Ngọc",
      "email": "demo_school_guardian_0339@demo.example.test",
      "accountStatus": "ACTIVE",
      "activationStatus": "ACTIVE",
      "mustChangePassword": false,
      "children": [
        { "linkId": 10, "studentId": 401, "studentCode": "DS-HS-0339", "studentName": "...", "classId": 25, "className": "12A1", "relationship": "MOTHER", "status": "VERIFIED" },
        { "linkId": 11, "studentId": 736, "studentCode": "DS-HS-0674", "studentName": "...", "classId": 33, "className": "10A1", "relationship": "MOTHER", "status": "VERIFIED" }
      ]
    }
    ```
- **`POST /api/v1/accounts/guardians`** — Tạo thủ công tài khoản phụ huynh (`{ fullName, phone, email?, relationship?, address?, sendActivation? }`), `username = normalizedPhone`.
- **`PUT /api/v1/accounts/guardians/{userId}`** — Sửa họ tên, SĐT (đồng bộ `users.username` + `users.phone` nếu chưa trùng), email, địa chỉ.
- **`POST /api/v1/accounts/links`** — Giáo vụ gắn thủ công liên kết `VERIFIED` giữa phụ huynh và học sinh (`{ guardianUserId, studentId, relationship, note }`), đồng bộ `student_family_members` + ghi `audit_logs` (`GUARDIAN_LINK_CREATED_MANUAL`).
- **`DELETE /api/v1/accounts/links/{linkId}?reason=...`** — Giáo vụ gỡ liên kết phụ huynh — học sinh, xóa `guardian_user_id` tương ứng trên `student_family_members` + ghi `audit_logs` (`GUARDIAN_LINK_REMOVED`).
- **`POST /api/v1/accounts/{userId}/resend-activation`** — Giáo vụ cấp lại mã/liên kết kích hoạt một lần (vô hiệu hóa mã cũ chưa dùng), gửi email (Mailpit) & SMS mô phỏng, ghi `audit_logs` (`ACTIVATION_LINK_RESENT`). Trả về `{ userId, loginName, fullName, activationCode, activationUrl, expiresAt, channelsSent }` — **không bao giờ trả mật khẩu**.

---

## 5. Nhập / Xuất hàng loạt Excel "Danh sách học sinh + thông tin gia đình" (chuẩn M7)

Tái sử dụng `ExcelStyleKit` và cơ chế `previewToken` SHA-256 gắn với `(file, academicYearId, classId, actorId)` giống M7.

### 5.1. Cấu trúc 17 cột file `.xlsx` (Sheet `"Danh sach HS - Gia dinh"`)
1. `Mã học sinh` *(để trống → hệ thống tự sinh `HS<năm><số thứ tự>`)*
2. `Họ` *(bắt buộc)*
3. `Tên đệm`
4. `Tên` *(bắt buộc)*
5. `Ngày sinh` *(`dd/MM/yyyy` hoặc `yyyy-MM-dd`, bắt buộc)*
6. `Giới tính` *(`Nam` hoặc `Nữ`, bắt buộc)*
7. `Dân tộc` *(mặc định `Kinh`)*
8. `Địa chỉ`
9. `Họ tên cha`
10. `SĐT cha`
11. `Email cha`
12. `Họ tên mẹ`
13. `SĐT mẹ`
14. `Email mẹ`
15. `Người giám hộ khác - Họ tên`
16. `Người giám hộ khác - SĐT`
17. `Người giám hộ khác - Email`

### 5.2. Endpoints Excel
- **`GET /api/v1/accounts/students/excel/template?classId=<opt>`**
  - Trả file `.xlsx` mẫu (`Content-Disposition: attachment; filename="mau-nhap-hoc-sinh-gia-dinh.xlsx"`).
- **`GET /api/v1/accounts/students/excel/export?academicYearId=<id>&classId=<id>`**
  - Xuất danh sách học sinh + thông tin gia đình của lớp/năm học ra **đúng mẫu 17 cột** (nhập lại được ngay không tạo trùng).
- **`POST /api/v1/accounts/students/excel/import/preview`** (`multipart/form-data`: `file`, `academicYearId`, `classId`)
  - Trả `ApiResponse<StudentFamilyImportPreviewDto>`:
    ```json
    {
      "previewToken": "<sha256-hex>",
      "academicYearId": 1,
      "classId": 33,
      "className": "10A1",
      "valid": false,
      "canImport": false,
      "totalRows": 40,
      "validRowCount": 36,
      "errorRowCount": 4,
      "newStudentsCount": 36,
      "updatedStudentsCount": 0,
      "newParentAccountsCount": 35,
      "reusedParentAccountsCount": 1,
      "siblingGroupsDetected": 1,
      "fileErrors": [],
      "rows": [
        {
          "rowNumber": 2,
          "studentCode": "HS20260001",
          "autoGeneratedCode": true,
          "fullName": "Nguyễn Minh Khôi",
          "dateOfBirth": "2011-05-10",
          "gender": "NAM",
          "action": "CREATE",
          "fatherPhone": "0900880001",
          "motherPhone": "0900880002",
          "sharedSiblingPhones": [],
          "valid": true,
          "errors": []
        }
      ]
    }
    ```
  - Kiểm tra hợp lệ tiếng Việt theo từng dòng: thiếu Họ/Tên, ngày sinh sai định dạng/tuổi bất thường, giới tính không hợp lệ, định dạng SĐT sai (`^0[0-9]{9}$`), email sai định dạng, thiếu ít nhất 1 SĐT cha/mẹ/giám hộ, trùng mã HS trong file, trùng SĐT giữa cha và mẹ trên cùng 1 dòng hoặc 1 SĐT gắn với 2 họ tên khác nhau hoàn toàn trong file *(riêng 2 học sinh khác nhau có cùng SĐT cha/mẹ cùng tên → tự nhận diện là **anh/chị em dùng chung 1 tài khoản phụ huynh**, hợp lệ!)*.
- **`POST /api/v1/accounts/students/excel/import/confirm`** (`multipart/form-data`: `file`, `academicYearId`, `classId`, `previewToken`)
  - Xác thực `previewToken` trùng khớp; chạy trong 1 giao dịch duy nhất (`@Transactional`); **idempotent** khi nhập lại cùng file (khớp mã HS hoặc `(họ tên + ngày sinh + lớp)` để cập nhật, không tạo bản ghi học sinh/phụ huynh/liên kết trùng).
  - Trả `ApiResponse<StudentFamilyImportResultDto>`:
    ```json
    {
      "createdStudents": 36,
      "updatedStudents": 0,
      "createdParentAccounts": 35,
      "reusedParentAccounts": 1,
      "createdLinks": 36,
      "activationTokensIssued": 71
    }
    ```
- **`GET /api/v1/accounts/classes/{classId}/handover-export?academicYearId=<opt>`**
  - Quyền: `principal`, `giao_vu`, và **`gv_chunhiem` (chỉ lớp mình chủ nhiệm)**.
  - Xuất file `.xlsx` bàn giao cho GVCN gồm 2 sheet (`"Tai khoan Hoc sinh"` & `"Tai khoan Phu huynh"`): `Tên đăng nhập (Mã HS / SĐT)`, `Họ tên`, `Trạng thái kích hoạt`, `Mã kích hoạt một lần` (chỉ sinh/hiển thị cho tài khoản chưa kích hoạt), `Liên kết kích hoạt`, `Hạn kích hoạt`. **Tuyệt đối không xuất mật khẩu dạng văn bản thường.**
- **CSV cũ (`POST /api/v1/students/import-csv`):** Giữ nguyên hoạt động, dùng cùng chuẩn kiểm tra định dạng mã HS / ngày sinh / email.

---

## 6. Cổng "Con tôi" của Phụ huynh & Bộ chọn con

### 6.1. `GET /api/v1/guardians/children`
- Vai trò: `guardian`.
- Trả danh sách các con có liên kết **`VERIFIED`** (dùng cho bộ chọn **"Chọn con"** ở đầu trang phụ huynh):
  ```json
  [
    {
      "studentId": 401,
      "studentCode": "DS-HS-0339",
      "fullName": "Lê Minh Quân",
      "dateOfBirth": "2009-02-11",
      "gender": "NAM",
      "academicYearId": 1,
      "classId": 25,
      "className": "12A1",
      "gradeLevel": 12,
      "homeroomTeacherName": "Nguyễn Thị Hà",
      "relationship": "MOTHER"
    }
  ]
  ```

### 6.2. `GET /api/v1/guardians/children/{studentId}/overview`
- Vai trò: `guardian`. Kiểm tra chặt `access.personalStudents(p).contains(studentId)` — nếu là học sinh khác trả **`403 FORBIDDEN_STUDENT_RECORD`**.
- Trả bảng tổng hợp nhanh cho dashboard **"Con tôi"**:
  ```json
  {
    "child": { "...": "ChildSummaryDto" },
    "currentTermId": 1,
    "currentTermName": "HK1 2026–2027",
    "grades": {
      "publishedSubjectsCount": 12,
      "averageScore": 8.2,
      "conductResult": "TOT",
      "learningResult": "TOT"
    },
    "attendance": {
      "presentCount": 70,
      "excusedAbsenceCount": 2,
      "unexcusedAbsenceCount": 0,
      "lateCount": 1,
      "totalAbsenceCount": 2
    },
    "exams": {
      "upcomingCount": 6,
      "nextExamDate": "2026-12-21",
      "registrationNo": "120003"
    },
    "fees": {
      "totalPayableVnd": 980000,
      "totalPaidVnd": 980000,
      "remainingVnd": 0,
      "unpaidInvoicesCount": 0
    },
    "leaveRequests": {
      "pendingCount": 0,
      "approvedCount": 1,
      "rejectedCount": 0
    },
    "unreadNotificationsCount": 3
  }
  ```

### 6.3. Các API chi tiết theo `studentId` (đã có & siết chặt 403 nếu không phải con của PH)
| Mục trên Dashboard "Con tôi" | Endpoint | Kiểm soát quyền PH |
|---|---|---|
| Điểm (chỉ phần đã công bố) | `GET /api/v1/grading/students/{studentId}/results` & `/transcript` | `403` nếu không phải con `VERIFIED`; chỉ trả điểm sổ `PUBLISHED` |
| Điểm danh & số buổi nghỉ | `GET /api/v1/attendance-records?studentId={studentId}&page=1&size=20` & `GET /api/v1/profiles/students/{studentId}/attendance-summary` | **`403`** nếu truyền `studentId` không phải con |
| Thời khóa biểu | `GET /api/v1/timetable/me?termId={termId}&studentId={studentId}` | `403` nếu không phải con |
| Lịch thi, phòng thi, SBD | `GET /api/v1/exam-sessions/me?studentId={studentId}` | `403` nếu không phải con |
| Khoản thu | `GET /api/v1/fees/me?studentId={studentId}` | `403` nếu không phải con |
| Thông báo | `GET /api/v1/notifications?page=1&size=20` & `/api/v1/notifications/multichannel/me` | Chỉ người nhận là PH |
| Gửi / xem / hủy đơn xin nghỉ | `POST /api/v1/leave-requests`, `GET /api/v1/leave-requests?studentId={studentId}`, `DELETE /api/v1/leave-requests/{id}` | **`403`** nếu không phải con; GVCN duyệt qua `PUT /api/v1/leave-requests/{id}/review` |
| Trợ lý AI ("con tôi") | `POST /api/v1/ai/ask` | Tự lọc theo các con `VERIFIED` của PH |

---

## 7. Dữ liệu mô phỏng sẵn M13 (để AGY viết E2E & rà soát)

- **Dải SĐT giả lập (không gọi được):** `09000xxxxx` (10 chữ số, bắt đầu bằng `09000`). Email đuôi `@demo.example.test`.
- **504 học sinh đang học (`2026–2027`):**
  - Tên đăng nhập chính = mã HS (`DS-HS-0337` .. `DS-HS-0840`), giữ bí danh `demo_school_student_0337..0840`.
  - Mật khẩu demo cho tài khoản đã kích hoạt: `Demo@2026`.
- **Phụ huynh đủ cho cả 504 học sinh (479 tài khoản PH):**
  - **25 cặp anh/chị em dùng chung 1 tài khoản phụ huynh** (vd. PH `0900033901`, bí danh `demo_school_guardian_0339`, có 2 con `VERIFIED`: `DS-HS-0339` lớp `12A1` và `DS-HS-0674` lớp `10A1`).
  - PH `0900033701` (bí danh `demo_school_guardian_0337`) giữ nguyên 1 con `DS-HS-0337` (`12A1`) để tương thích 100% E2E & QC cũ.
- **Tài khoản chưa kích hoạt để demo kích hoạt lần đầu:**
  - 6 học sinh cuối danh sách 10A4 (`DS-HS-0835..0840`) + 4 phụ huynh (`0900083501`, `0900083601`, `0900083701`, `0900083801`) có trạng thái `PENDING_VERIFICATION` kèm mã kích hoạt một lần `KH-...` sẵn trong bảng `account_activation_tokens` (GVCN xuất bảng bàn giao lớp 10A4 sẽ thấy ngay mã & liên kết kích hoạt, **không có mật khẩu**).
- **6 yêu cầu liên kết `PENDING` chờ GVCN duyệt:** 6 phụ huynh đăng ký ngoài hồ sơ gia đình chờ GVCN lớp `10A1`, `10A2`, `11A1`, `11A2`, `12A1`, `12A2` xác nhận.
- **File Excel mẫu:** `infra/scripts/seed-demo-school/mau-nhap-hoc-sinh-gia-dinh.xlsx` (40 học sinh mô phỏng: dòng hợp lệ, dòng lỗi SĐT/ngày sinh/trùng mã, và 1 cặp anh/chị em dùng chung SĐT phụ huynh).
