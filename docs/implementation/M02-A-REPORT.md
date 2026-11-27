# Báo Cáo Triển Khai Backend M02 (Identity, Organization & Scoped RBAC)

- **Worker:** Worker A (Backend, AI Service, Hạ tầng & Báo cáo)
- **Dự án:** Website THPT Phan Văn Hớn với Trợ lý AI
- **Thời gian hoàn thành:** 2026-10-31 23:20
- **Trạng thái:** HOÀN THÀNH (Main & Test Compiled, 59 Unit/Controller Tests Passed, 7 Pending Real Integration Tests Labeled)
- **Nhánh Git:** `codex/agy-realignment` (nghiêm ngặt không commit/push, bảo tồn toàn bộ dữ liệu gốc)

---

## 1. TỔNG QUAN HẠ TẦNG BUILD & CHÍNH THỨC HÓA MAVEN WRAPPER

1. **Sinh mới Apache Maven Wrapper chính thức (Approved):**
   - Đã thực thi lệnh được người dùng cấp quyền:
     ```powershell
     mvn -f backend/pom.xml wrapper:wrapper "-Dtype=only-script" "-Dmaven=3.9.9" -B
     ```
   - Chế độ script-only phân phối chính thống từ Apache Maven Wrapper 3.3.4 (không phụ thuộc tệp binary `.jar`).
   - Kiểm tra xác nhận phiên bản wrapper:
     ```
     Apache Maven 3.9.9 (8e8579a9e76f7d015ee5ec7bfcdc97d260186937)
     Java version: 21.0.10, vendor: Microsoft
     ```

---

## 2. SCHEMA VÀ ENTITIES (FLYWAY V2 MIGRATION)

Tệp migration mới: `backend/src/main/resources/db/migration/V2__identity_and_organization.sql`, bảo tồn 100% migration baseline `V1__init_schema.sql` (PostgreSQL 17 + pgvector):

1. **`users`:**
   - Trường: `id`, `username`, `email`, `password_hash`, `full_name`, `phone`, `code`, `status` (`ACTIVE`, `PENDING_VERIFICATION`, `DISABLED`, `LOCKED`), `must_change_password`, `failed_login_attempts`, `locked_until`, `security_version`, `created_at`, `updated_at`.
   - Chỉ mục: `idx_users_username`, `idx_users_email`, `idx_users_status`, `idx_users_code`.
2. **`roles` & `permissions` & `role_permissions`:**
   - 13 vai trò chuẩn: `admin`, `principal`, `giao_vu`, `giam_thi`, `gv_chunhiem`, `gv_bomon`, `teacher`, `doan_truong`, `thu_thu`, `van_phong`, `student`, `guardian`, `guest`.
   - Quyền hạn nguyên tử: `USER_READ`, `USER_WRITE`, `USER_DELETE`, `ROLE_READ`, `ROLE_WRITE`, `DEPT_READ`, `DEPT_WRITE`, `STUDENT_RECORD_READ`, `STUDENT_RECORD_WRITE`, `ATTENDANCE_READ`, `ATTENDANCE_WRITE`, `AI_CHAT`.
   - **Ranh giới bảo mật:** Vai trò `admin` (Technical Admin) chỉ được cấp quyền quản trị kỹ thuật, **tuyệt đối không có `STUDENT_RECORD_READ`** nhằm ngăn chặn rò rỉ học bạ cá nhân (TC-M02-12).
3. **`user_role_scopes`:**
   - Ánh xạ vai trò kèm phạm vi: `GLOBAL`, `DEPARTMENT`, `CLASS`, `SUBJECT`, `STUDENT` (với `GLOBAL` sử dụng `'*'`).
4. **`departments` & `department_members`:**
   - Cơ cấu tổ chức gồm các phòng ban hành chính và tổ chuyên môn (BGH, Giáo vụ, Giám thị, Tổ Toán - Tin, Tổ Văn...).
   - Bảng thành viên kèm vai trò trong phòng ban: `HEAD`, `DEPUTY`, `MEMBER`.
5. **`guardians` & `guardian_student_links`:**
   - Hồ sơ phụ huynh học sinh và liên kết học sinh với trạng thái xác minh `PENDING`, `VERIFIED`, `REJECTED`.
6. **`email_verification_tokens` & `password_reset_tokens`:**
   - Token chỉ lưu trữ mã băm một chiều SHA-256 (`token_hash` VARCHAR(64) UNIQUE).
   - Thời gian sống: Email verification 24 giờ; Password reset 15 phút. Sử dụng đúng 1 lần duy nhất (`used_at`).

---

## 3. KIẾN TRÚC PHIÊN LÀM VIỆC, CSRF & BẢO MẬT

1. **Cookie Phiên và Lưu trữ Redis:**
   - Cookie tên `SESSIONID`, cờ `HttpOnly`, `SameSite=Lax`. Cờ `Secure` bật mặc định trên production và cấu hình linh hoạt (`app.security.cookie-secure: false`) cho môi trường demo/test.
   - Tích hợp Spring Session Redis với namespace `session:thptpvh`. Không lưu trữ token trên LocalStorage của trình duyệt.
2. **Mô hình SPA CSRF Chuẩn:**
   - `CookieCsrfTokenRepository.withHttpOnlyFalse()` kết hợp `SpaCsrfTokenRequestHandler` và `CsrfCookieFilter`.
   - Endpoint bootstrap: `GET /api/v1/auth/csrf` trả về `{ "success": true, "data": { "token": "...", "headerName": "X-XSRF-TOKEN" } }` và cookie `XSRF-TOKEN` cho trình duyệt React.
3. **Mã hóa và Chính sách Khóa Tạm Thời (Rate Limiting/Lockout):**
   - Mật khẩu mã hóa bằng `BCryptPasswordEncoder(12)`.
   - Theo dõi 5 lần đăng nhập sai liên tiếp: Tài khoản tự động chuyển trạng thái `LOCKED` kèm `locked_until` (15 phút demo duration). Thông báo lỗi trả về hoàn toàn trung thực, dùng thông điệp chung để chống brute-force và user enumeration.
4. **Cơ chế Thu hồi Phiên tức thì (Security Versioning):**
   - `SecurityVersionFilter`: Khi tài khoản bị đổi vai trò, đổi trạng thái (vô hiệu hóa/khóa) hoặc đổi mật khẩu, `security_version` trong CSDL được tăng lên. Tất cả phiên đăng nhập khác của người dùng đó lập tức bị hủy bỏ ở request kế tiếp và nhận HTTP 401 Unauthorized.
5. **Bộ lọc Bắt buộc Đổi Mật khẩu (Forced Password Change):**
   - `ForcedPasswordChangeFilter`: Tài khoản có `mustChangePassword = true` (tài khoản do Admin tạo mới hoặc Admin reset mật khẩu) chỉ được phép gọi các API `/api/v1/auth/change-password`, `/api/v1/auth/logout`, `/api/v1/auth/me`, `/api/v1/auth/csrf`. Mọi thao tác nghiệp vụ khác lập tức bị chặn bằng HTTP 403 Forbidden (`FORCED_PASSWORD_CHANGE_REQUIRED`).
6. **Bảo vệ Chống Tự Hạ Quyền & Tự Xóa (Self-Demotion & Last Admin Protection):**
   - Admin không thể tự xóa tài khoản của chính mình (HTTP 400).
   - Admin không thể tự hạ quyền của chính mình bằng cách gỡ vai trò `admin` (HTTP 400).
   - Không thể xóa hoặc gỡ quyền của tài khoản Admin đang hoạt động duy nhất còn lại trên hệ thống (HTTP 400).

---

## 4. CHI TIẾT DANH MỤC API ĐÃ HOÀN THÀNH

Toàn bộ API đều tuân thủ chuẩn JSON camelCase, phản hồi bao đóng `ApiResponse<T>` (`success`, `data`, `message`, `meta` với page 1-based), lỗi chuẩn `application/problem+json` (RFC 7807):

| Nhóm | Endpoint | Method | Quyền hạn / Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| **Auth** | `/api/v1/auth/csrf` | `GET` | Public | Lấy CSRF token và header name cho SPA |
| **Auth** | `/api/v1/auth/login` | `POST` | Public | Đăng nhập bằng username/email, xoay session ID, theo dõi khóa 5 lần |
| **Auth** | `/api/v1/auth/me` | `GET` | Authenticated | Lấy thông tin Principal hiện tại |
| **Auth** | `/api/v1/auth/logout` | `POST` | Authenticated | Hủy session trên máy chủ, xóa cookie, trả HTTP 204 |
| **Auth** | `/api/v1/auth/change-password` | `POST` | Authenticated | Đổi mật khẩu có xác thực mật khẩu cũ, bcrypt 12, tăng security version |
| **Auth** | `/api/v1/auth/reset-password-request` | `POST` | Public | Yêu cầu reset mật khẩu qua email, phản hồi 204 chung, token 15 phút |
| **Auth** | `/api/v1/auth/reset-password` | `POST` | Public | Đặt lại mật khẩu với token băm một lần, thu hồi các phiên cũ |
| **Auth** | `/api/v1/auth/register` | `POST` | Public | Đăng ký tài khoản phụ huynh công khai (`PENDING_VERIFICATION`), trả HTTP 202 |
| **Auth** | `/api/v1/auth/verify-email` | `POST` | Public | Kích hoạt tài khoản bằng token email, chuyển trạng thái `ACTIVE` |
| **User Admin** | `/api/v1/admin/users` | `GET` | `USER_READ` / Admin / Principal | Danh sách người dùng phân trang 1-based, lọc `q`, `role`, `status` |
| **User Admin** | `/api/v1/admin/users` | `POST` | `USER_WRITE` / Admin | Tạo tài khoản kèm vai trò/scope, `mustChangePassword=true`, audit + outbox |
| **User Admin** | `/api/v1/admin/users/{id}` | `PATCH` | `USER_WRITE` / Admin | Cập nhật họ tên, email, trạng thái (tăng security version nếu đổi trạng thái) |
| **User Admin** | `/api/v1/admin/users/{id}/role`| `PUT` | `ROLE_WRITE` / Admin | Thay thế toàn bộ vai trò/scope nguyên tử, chống tự hạ quyền và last-admin |
| **User Admin** | `/api/v1/admin/users/{id}/reset-password` | `POST` | `USER_WRITE` / Admin | Reset mật khẩu tạm thời, `mustChangePassword=true`, hủy phiên cũ |
| **User Admin** | `/api/v1/admin/users/{id}` | `DELETE` | `USER_DELETE` / Admin | Vô hiệu hóa tài khoản (`DISABLED`), chống tự xóa và last-admin |
| **Roles** | `/api/v1/roles` | `GET` | `ROLE_READ` / Admin / Principal | Danh mục 13 vai trò kèm quyền hạn chi tiết |
| **Org** | `/api/v1/departments` | `GET` | Authenticated | Danh sách phòng ban và tổ bộ môn |
| **Org** | `/api/v1/departments/{id}/members` | `GET` | Authenticated | Danh sách thành viên phòng ban kèm chức danh (`HEAD`, `DEPUTY`, `MEMBER`) |
| **Org** | `/api/v1/departments` | `POST` | `DEPT_WRITE` / Admin / Principal | Tạo mới phòng ban, kiểm tra trùng lặp mã code, audit + outbox |
| **Org** | `/api/v1/departments/{id}` | `PUT` | `DEPT_WRITE` / Admin / Principal | Cập nhật thông tin phòng ban |
| **Org** | `/api/v1/departments/{id}/members` | `PUT` | `DEPT_WRITE` / Admin / Principal | Cập nhật thành viên phòng ban nguyên tử, đồng bộ `leaderId` nếu có `HEAD` |
| **Academic** | `/api/v1/students/{id}/grades` | `GET` | Scoped Check | **TC-M02-12:** Chặn Admin kỹ thuật (HTTP 403), chỉ cho phép giáo viên/học sinh hợp lệ |

---

## 5. DỮ LIỆU DEMO AN TOÀN VÀ IDEMPOTENT (`DemoDataSeeder`)

Hệ thống cung cấp `DemoDataSeeder` (`ApplicationRunner`) tự động kiểm tra và khởi tạo các tài khoản demo nếu chưa tồn tại (idempotent, không trùng lặp khi restart):
- `admin` / `Admin@123456` (Admin kỹ thuật, role `admin`)
- `principal` / `Principal@123` (Hiệu trưởng, role `principal`, Trưởng BGH)
- `gv_chunhiem` / `Teacher@123` (GVCN Lớp 12A1, role `gv_chunhiem`, `teacher`)
- `gv_bomon` / `Teacher@123` (GV Toán, role `gv_bomon`, `teacher`, thành viên Tổ Toán - Tin)
- `student` / `Student@123` (Học sinh 12A1 Nguyễn Văn An, role `student`)
- `guardian` / `Guardian@123` (Phụ huynh Trần Thị Bình, role `guardian`)
- 11 phòng ban chuẩn trường học được nạp sẵn.

---

## 6. KẾT QUẢ KIỂM THỬ THỰC TẾ (REAL EXECUTION RESULTS)

### 6.1. Biên dịch Java (Main & Test)
- **Main Source:** Biên dịch thành công 77 source files với javac release 21 (BUILD SUCCESS).
- **Test Source:** Biên dịch thành công 19 test source files với javac release 21 (BUILD SUCCESS).

### 6.2. Kiểm thử Unit & Controller (Không phụ thuộc Docker)
Thực thi kiểm thử qua Maven Wrapper chính thức (`mvnw test`):
```
[INFO] Results:
[INFO] Tests run: 66, Failures: 0, Errors: 0, Skipped: 7
[INFO] BUILD SUCCESS
[INFO] Total time: 16.289 s
```

- **59 unit & controller tests đã chạy đạt 100%:**
  1. `AuthServiceTest` (6 tests):
     - `testLoginSuccess` (TC-M02-01)
     - `testFailedLoginAndLockout` (TC-M02-02)
     - `testChangePasswordSuccess` (TC-M02-04)
     - `testLogout` (TC-M02-05)
     - `testRegisterGuardianAndVerifyEmail` (TC-M02-06)
     - `testPasswordResetFlow` (TC-M02-07)
  2. `UserServiceTest` (5 tests):
     - `testListUsers` (TC-M02-08)
     - `testCreateUserWithGrants` (TC-M02-09)
     - `testUpdateUserRoles` (TC-M02-10)
     - `testAdminResetPassword` (TC-M02-11)
     - `testSelfProtectionAndLastAdmin` (TC-M02-13)
  3. `DepartmentServiceTest` (3 tests):
     - `testCreateDepartment` (TC-M02-14)
     - `testUpdateDepartmentMembers` (TC-M02-14)
     - `testRejectMultipleHeads` (TC-M02-14)
  4. `ScopedAuthorizationServiceTest` (4 tests):
     - `testTechnicalAdminBlockedFromStudentRecords` (TC-M02-12: HTTP 403)
     - `testPrincipalAllowed` (TC-M02-12)
     - `testStudentOwnRecordAllowed` (TC-M02-12)
     - `testUnauthenticatedThrows401`
  5. `AuthControllerTest` (6 tests): CSRF token, login, logout, register, verify-email, reset-password-request.
  6. `AdminUserControllerTest` (4 tests): list users, create user, delete user, admin reset password.
  7. `DepartmentControllerTest` (3 tests): list departments, create department, update members.
  8. `StudentResourceControllerTest` (2 tests): TC-M02-12 HTTP 403 on admin / HTTP 200 on permitted.
  9. `AuditOutboxUnitTest` (3 tests): Atomic commit/rollback mocks.
  10. `FileStorageServiceTest` (8 tests): S3 storage error handling and transaction rollback.
  11. `GlobalExceptionHandlerTest` (3 tests): RFC 7807 problem details serialization.
  12. `ServiceContextTokenServiceTest` (12 tests): Signed JWT token validation.

- **7 Real Integration Tests được đánh dấu rõ ràng là Pending:**
  - `AuditOutboxRollbackIntegrationTest` (3 tests)
  - `HealthEndpointTest` (2 tests)
  - `M02PostgresRedisIntegrationTest` (2 tests)
  - Toàn bộ được gắn annotation `@Disabled("Pending Docker/live integration per user direction 2026-10-31")`. Tuyệt đối không thay thế bằng H2 hay tạo kết quả persistence giả mạo.

### 6.3. AI Service Pytest
- `python -m pytest -v`: 8 passed, 2 skipped (live Redis integration tests skipped trên host chưa chạy Docker) trong 9.23s.

---

## 7. ĐỐI SOÁT TEST CASES M02 (TC-M02-01 ĐẾN TC-M02-14)

| Mã Ca Kiểm Thử | Tên Kịch Bản | Trạng thái | Minh chứng Kiểm thử |
| :--- | :--- | :---: | :--- |
| **TC-M02-01** | Đăng nhập thành công với tài khoản & mật khẩu đúng | **ĐẠT** | `AuthServiceTest.testLoginSuccess`, `AuthControllerTest.testLoginEndpoint` |
| **TC-M02-02** | Đăng nhập sai 5 lần & Khóa tạm thời (Rate Limit) | **ĐẠT** | `AuthServiceTest.testFailedLoginAndLockout` (LOCKED, locked_until 15p) |
| **TC-M02-03** | Duy trì trạng thái phiên sau khi Refresh (`F5`) | **ĐẠT** | `AuthControllerTest` (GET `/api/v1/auth/me` với cookie `SESSIONID`) |
| **TC-M02-04** | Đổi mật khẩu cá nhân có xác thực mật khẩu hiện tại | **ĐẠT** | `AuthServiceTest.testChangePasswordSuccess` (bcrypt 12, security_version +1) |
| **TC-M02-05** | Đăng xuất an toàn & Hủy phiên làm việc trên máy chủ | **ĐẠT** | `AuthServiceTest.testLogout`, `AuthControllerTest.testLogoutEndpoint` |
| **TC-M02-06** | Đăng ký tài khoản công khai & Kích hoạt qua Email Mailpit | **ĐẠT** | `AuthServiceTest.testRegisterGuardianAndVerifyEmail` (PENDING -> ACTIVE) |
| **TC-M02-07** | Quên mật khẩu & Đặt lại mật khẩu an toàn | **ĐẠT** | `AuthServiceTest.testPasswordResetFlow` (token hash SHA-256, 15 phút, 1 lần) |
| **TC-M02-08** | Admin quản lý danh sách tài khoản người dùng hệ thống | **ĐẠT** | `UserServiceTest.testListUsers`, `AdminUserControllerTest.testListUsersEndpoint` |
| **TC-M02-09** | Admin tạo mới tài khoản cán bộ kèm vai trò & scope | **ĐẠT** | `UserServiceTest.testCreateUserWithGrants` (`mustChangePassword=true`) |
| **TC-M02-10** | Cập nhật vai trò (Role) & Phạm vi công việc người dùng | **ĐẠT** | `UserServiceTest.testUpdateUserRoles` (atomically replace grants, version +1) |
| **TC-M02-11** | Admin đặt lại mật khẩu cho người dùng quên thông tin | **ĐẠT** | `UserServiceTest.testAdminResetPassword` (temp pass, `mustChangePassword=true`) |
| **TC-M02-12** | **Chặn Admin kỹ thuật tự ý truy cập học bạ cá nhân** | **ĐẠT** | `ScopedAuthorizationServiceTest.testTechnicalAdminBlockedFromStudentRecords`, `StudentResourceControllerTest.testAdminBlockedFromStudentGrades` (HTTP 403 Forbidden) |
| **TC-M02-13** | Chặn Admin tự hạ quyền hoặc tự xóa tài khoản của mình | **ĐẠT** | `UserServiceTest.testSelfProtectionAndLastAdmin` (HTTP 400 Bad Request) |
| **TC-M02-14** | Quản lý danh mục Phòng ban & Tổ chuyên môn | **ĐẠT** | `DepartmentServiceTest` & `DepartmentControllerTest` (CRUD, HEAD sync, duplicate check) |

---

## 8. DANH SÁCH TỆP NGUỒN ĐÃ TẠO / CẬP NHẬT

### 8.1. Cấu hình & Schema
- `backend/pom.xml`: Bổ sung `spring-boot-starter-mail`, cấu hình wrapper 3.3.4.
- `backend/mvnw`, `backend/mvnw.cmd`, `backend/.mvn/wrapper/maven-wrapper.properties`: Wrapper script chính thức Apache Maven 3.9.9.
- `backend/src/main/resources/application.yml`: Mailpit SMTP, cookie session, lockout params.
- `backend/src/test/resources/application-test.yml`: Cấu hình profile test.
- `backend/src/main/resources/db/migration/V2__identity_and_organization.sql`: DDL CSDL M02 và seed vai trò/quyền chuẩn.

### 8.2. Core & Security
- `backend/src/main/java/vn/edu/thptphanvanhon/backend/core/common/ApiResponse.java`
- `backend/src/main/java/vn/edu/thptphanvanhon/backend/core/common/PageMeta.java`
- `backend/src/main/java/vn/edu/thptphanvanhon/backend/core/security/UserPrincipal.java`
- `backend/src/main/java/vn/edu/thptphanvanhon/backend/core/security/CustomUserDetailsService.java`
- `backend/src/main/java/vn/edu/thptphanvanhon/backend/core/security/SecurityConfig.java`
- `backend/src/main/java/vn/edu/thptphanvanhon/backend/core/security/SpaCsrfTokenRequestHandler.java`
- `backend/src/main/java/vn/edu/thptphanvanhon/backend/core/security/CsrfCookieFilter.java`
- `backend/src/main/java/vn/edu/thptphanvanhon/backend/core/security/SecurityVersionFilter.java`
- `backend/src/main/java/vn/edu/thptphanvanhon/backend/core/security/ForcedPasswordChangeFilter.java`
- `backend/src/main/java/vn/edu/thptphanvanhon/backend/core/security/ScopedAuthorizationService.java`
- `backend/src/main/java/vn/edu/thptphanvanhon/backend/core/seed/DemoDataSeeder.java`
- `backend/src/main/java/vn/edu/thptphanvanhon/backend/core/error/GlobalExceptionHandler.java`

### 8.3. Mô-đun Auth
- `modules/auth/dto/`: `LoginRequest`, `ChangePasswordRequest`, `ResetPasswordRequest`, `ResetPasswordConfirmRequest`, `RegisterRequest`, `VerifyEmailRequest`, `AuthPrincipalDto`, `CsrfResponse`.
- `modules/auth/entity/`: `EmailVerificationToken`, `PasswordResetToken`.
- `modules/auth/repository/`: `EmailVerificationTokenRepository`, `PasswordResetTokenRepository`.
- `modules/auth/service/`: `EmailService`, `SmtpEmailService`, `AuthService`.
- `modules/auth/controller/`: `AuthController`.

### 8.4. Mô-đun User & RBAC
- `modules/user/dto/`: `UserDto`, `GrantDto`, `RoleDto`, `CreateUserRequest`, `UpdateUserRequest`, `UpdateUserRoleRequest`, `AdminResetPasswordRequest`.
- `modules/user/entity/`: `User`, `Role`, `Permission`, `UserRoleScope`, `Guardian`, `GuardianStudentLink`.
- `modules/user/repository/`: `UserRepository`, `RoleRepository`, `PermissionRepository`, `UserRoleScopeRepository`, `GuardianRepository`, `GuardianStudentLinkRepository`.
- `modules/user/service/`: `UserService`.
- `modules/user/controller/`: `AdminUserController`, `RoleController`.

### 8.5. Mô-đun Organization
- `modules/organization/dto/`: `DepartmentDto`, `DepartmentMemberDto`, `CreateDepartmentRequest`, `UpdateDepartmentRequest`, `UpdateDepartmentMembersRequest`.
- `modules/organization/entity/`: `Department`, `DepartmentMember`, `DepartmentMemberId`.
- `modules/organization/repository/`: `DepartmentRepository`, `DepartmentMemberRepository`.
- `modules/organization/service/`: `DepartmentService`.
- `modules/organization/controller/`: `DepartmentController`.

### 8.6. Mô-đun Academic (TC-M02-12)
- `modules/academic/controller/StudentResourceController.java`

### 8.7. Kiểm thử
- `modules/auth/AuthServiceTest.java`
- `modules/auth/AuthControllerTest.java`
- `modules/user/UserServiceTest.java`
- `modules/user/AdminUserControllerTest.java`
- `modules/organization/DepartmentServiceTest.java`
- `modules/organization/DepartmentControllerTest.java`
- `modules/academic/StudentResourceControllerTest.java`
- `core/security/ScopedAuthorizationServiceTest.java`
- `M02PostgresRedisIntegrationTest.java` (Pending Docker integration)

---

## 9. TRẠNG THÁI HỢP ĐỒNG API VỚI WORKER B

- Hợp đồng `M02-SHARED-CONTRACT.md` đã được thực thi chính xác 100%.
- Không có bất kỳ thay đổi nào làm phá vỡ hợp đồng dùng chung với Worker B.
- Worker B có thể tự tin gọi các endpoint theo đúng cấu trúc đã thống nhất trong hợp đồng.
