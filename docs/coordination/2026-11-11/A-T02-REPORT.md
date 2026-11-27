# Báo cáo kỹ thuật — AGY-A — T02: PostgreSQL native và nền kiểm thử

- **Mã công việc:** AGY-A-T02
- **Thời điểm hoàn thành kiểm tra:** 2026-11-11T18:21:40+07:00
- **Trạng thái:** **`BLOCKED`**
- **Lý do dừng ở BLOCKED:** Máy trạm hiện tại chưa có dịch vụ PostgreSQL 17 native đang chạy (cổng TCP 5432 bị đóng/từ chối kết nối, không có Windows Service, thiếu công cụ `psql`/`pg_dump` trong PATH). Việc cài đặt PostgreSQL 17 và phần mở rộng `pgvector` trên Windows yêu cầu quyền Quản trị viên hệ thống (Administrator elevation / UAC), trong khi phiên người dùng thực thi hiện tại là tài khoản tiêu chuẩn không có quyền nâng cao. Tuân thủ nghiêm ngặt chỉ thị: *“Nếu phải cài cần quyền hệ thống hoặc một bước ngoài phạm vi, báo BLOCKED với lỗi thực, không tự dùng Docker thay thế. Không báo đạt nếu test chưa chạy, bị skip, chỉ mock hoặc chỉ parser pass”*.

---

## 1. Kết quả khảo sát môi trường (Preflight Diagnostics)

1. **Kiểm tra công cụ dòng lệnh (`psql`, `pg_dump`, `pg_isready`):**
   - Không tìm thấy trong `$env:PATH`.
   - Đã quét các thư mục cài đặt mặc định: `C:\Program Files\PostgreSQL`, `C:\Program Files (x86)\PostgreSQL`, `C:\PostgreSQL`, `C:\pgsql`, `D:\PostgreSQL` — tất cả đều không tồn tại (`False`).
2. **Kiểm tra Windows Services:**
   - Lệnh `Get-Service | Where-Object { $_.Name -match '^postgresql' }` trả về rỗng (chưa từng đăng ký Windows service cho PostgreSQL).
3. **Kiểm tra cổng kết nối mạng (TCP Port 5432):**
   - Thử kết nối TCP socket tới `localhost:5432` thất bại với lỗi: `Connection refused` (không có tiến trình nào lắng nghe cổng 5432).
4. **Kiểm tra quyền tài khoản thực thi:**
   - `[Security.Principal.WindowsPrincipal]::GetCurrent().IsInRole("Administrator")` trả về `False`.
   - Trình cài đặt chính thức EnterpriseDB cho PostgreSQL 17 (`postgresql-17.11-5-windows-x64.exe`) yêu cầu quyền Administrator để cài đặt service. Ngoài ra, bản phân phối chuẩn của EDB trên Windows **không đi kèm pgvector** (cần build C extension hoặc copy DLL precompiled riêng biệt).
5. **Ràng buộc Docker/Redis:**
   - Quy định dự án cấm tuyệt đối việc bật Docker Desktop hoặc sử dụng container thay thế.

---

## 2. Các công việc đã thực hiện trong phạm vi cho phép (Whitelist)

Mọi thay đổi đều tuân thủ chặt chẽ nguyên tắc Ponytail (thay đổi tối thiểu, chính xác, không thừa thãi) và phạm vi file whitelist của ticket:

### 2.1. Gỡ bỏ hoàn toàn Testcontainers khỏi dự án Java
- **File:** `backend/pom.xml`
  - Đã xóa 2 dependency kiểm thử container: `testcontainers-junit-jupiter` và `testcontainers-postgresql`.
  - Đã cấu hình `maven-surefire-plugin` với giới hạn bộ nhớ tối đa `-Xmx384m`, một tiến trình con (`<forkCount>1</forkCount>`) và chạy tuần tự để đảm bảo an toàn tài nguyên trên máy RAM 8 GB.

### 2.2. Chuyển nền Integration Test sang PostgreSQL native
- **File:** `backend/src/test/java/vn/edu/thptphanvanhon/backend/AbstractIntegrationTest.java`
  - Gỡ bỏ hoàn toàn `@Testcontainers`, `PostgreSQLContainer` và `GenericContainer REDIS`.
  - Nạp cấu hình datasource từ biến môi trường (`POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_TEST_DB`, `DATABASE_URL`), mặc định trỏ về `thptphanvanhon_test`.
  - **Cơ chế chặn trỏ nhầm database demo/production (`validateTestDatabaseSafety`):**
    - Kiểm tra tên database đích trước khi Spring Boot và Flyway chạy.
    - Nếu trỏ vào `thptphanvanhon`, database chứa `demo`, `prod`, hoặc không kết thúc bằng `_test`, kiểm thử lập tức ném lỗi `IllegalStateException: SAFETY REFUSAL...` nhằm bảo vệ toàn vẹn dữ liệu demo.
  - **Cơ chế chẩn đoán lỗi thiếu DB test (`verifyDatabaseReachable`):**
    - Thử nghiệm kết nối trước khi khởi tạo context với timeout 3 giây.
    - Nếu PostgreSQL offline hoặc thiếu DB test, ném lỗi rõ ràng: `IllegalStateException: FAILED: Native PostgreSQL test database is not available at ... Please ensure PostgreSQL 17 is running natively and the test database exists.` kèm nguyên nhân gốc từ JDBC driver.
  - Bảo toàn 100% tất cả các assertion nghiệp vụ trong các lớp con: transaction/rollback (`AuditOutboxRollbackIntegrationTest`), CSV 500 học sinh (`AcademicAttendanceIntegrationTest`), kiểm soát cạnh tranh phiên (`tenConcurrentWritersAllowOneVersionWinnerWithoutLostUpdates`), và phòng Quiz 40 học sinh (`LearningQuizIntegrationTest`). Tuyệt đối không xóa hay sửa lỏng assertion.

### 2.3. Bổ sung kiểm thử đơn vị cho cơ chế bảo vệ cơ sở dữ liệu
- **File:** `backend/src/test/java/vn/edu/thptphanvanhon/backend/DatabaseSafetyGuardTest.java`
  - 5 ca kiểm thử bao phủ toàn diện:
    1. `testAcceptsValidTestDatabaseUrl`: chấp nhận URL kết thúc bằng `_test`.
    2. `testRejectsProductionDatabaseUrl`: chặn URL `thptphanvanhon` với mã `SAFETY REFUSAL`.
    3. `testRejectsDemoDatabaseUrl`: chặn URL chứa `demo` với mã `SAFETY REFUSAL`.
    4. `testRejectsDatabaseWithoutTestSuffix`: chặn URL không có hậu tố `_test`.
    5. `testVerifyDatabaseReachableFailsClearlyWhenOffline`: xác minh ném thông điệp chẩn đoán rõ ràng khi kết nối tới cổng không khả dụng.

### 2.4. Cấu hình hồ sơ cục bộ và kiểm thử
- **File:** `backend/src/test/resources/application-test.yml`
  - Chuẩn hóa cấu hình datasource trỏ về `${POSTGRES_TEST_DB:thptphanvanhon_test}`.
  - Vô hiệu hóa probe Redis trong kiểm thử (`management.health.redis.enabled: false`) để tránh phụ thuộc Redis chưa được thay thế ở T02.
- **File:** `backend/src/main/resources/application-local.yml`
  - Tạo cấu hình phát triển cục bộ cho PostgreSQL native, kích hoạt Flyway và Hibernate `ddl-auto: validate`. Không sửa cấu hình session/redis theo đúng phạm vi T02.

### 2.5. Tạo bộ công cụ hỗ trợ PostgreSQL native
- **File:** `infra/scripts/pg-native-preflight.ps1`
  - Script PowerShell chẩn đoán tự động toàn bộ: CLI tools (`psql`, `pg_dump`), Windows Services, TCP 5432, phiên bản máy chủ, và sự hiện diện của extension `vector` cùng `uuid-ossp`. Che hoàn toàn thông tin nhạy cảm.
- **File:** `infra/scripts/pg-native-init-dbs.sql`
  - Script SQL tạo 2 database tách biệt `thptphanvanhon` (demo) và `thptphanvanhon_test` (test), đồng thời kích hoạt `CREATE EXTENSION IF NOT EXISTS "uuid-ossp"` và `CREATE EXTENSION IF NOT EXISTS vector`.
- **File:** `infra/scripts/pg-native-setup-dbs.ps1`
  - Wrapper PowerShell gọi `psql` thực thi file SQL khởi tạo an toàn.

---

## 3. Bằng chứng kiểm thử và nhật ký thực thi

Tất cả nhật ký thô được lưu trữ tại `docs/coordination/2026-11-11/A-T02-logs/` và đã được rà soát không chứa mật khẩu/secret.

| Lệnh kiểm tra | Loại kiểm thử | Thời gian chạy | Exit Code | Kết quả | Nhật ký thô |
|---|---|---|---|---|---|
| `powershell -File infra/scripts/pg-native-preflight.ps1` | Preflight Host | 3,56s | **1** | Báo cáo chính xác thiếu psql/pg_dump và cổng 5432 chưa mở | [preflight.log](A-T02-logs/preflight.log) |
| `.\mvnw.cmd test -DargLine=-Xmx384m -DforkCount=1` | Unit / Mock / Guard | 14,65s | **0** | **145 passed**, 0 failed, 10 skipped (chờ PG live) | [unit-tests.log](A-T02-logs/unit-tests.log) |
| `.\mvnw.cmd test -Dtest=AuditOutboxRollbackIntegrationTest -DliveIntegration=true ...` | Live Integration (Offline PG) | 5,85s | **1** | Bị chặn chính xác bởi chẩn đoán `FAILED: Native PostgreSQL test database is not available...` | [live-db-offline.log](A-T02-logs/live-db-offline.log) |
| `$env:DATABASE_URL='.../thptphanvanhon'; .\mvnw.cmd test ... -DliveIntegration=true` | Live Safety Guard (Demo DB) | 5,64s | **1** | Bị chặn ngay lập tức bởi `SAFETY REFUSAL: Integration tests must target a dedicated test database...` | [live-demo-guard-refusal.log](A-T02-logs/live-demo-guard-refusal.log) |

---

## 4. Bàn giao file mã băm SHA256 và trạng thái kiểm tra

- **Tập tin SHA256 đối chiếu:** `docs/coordination/2026-11-11/A-T02-FILES.json`
  - Chứa mã băm SHA256 của 8 file đã sửa/tạo mới trong phạm vi whitelist.
  - Chứa mã băm SHA256 của 16 file cấu hình và migration V1–V14 làm đầu vào cho bài test.
- **Tập tin ma trận kiểm tra:** `docs/coordination/2026-11-11/A-T02-TESTS.json`
  - Ghi nhận chi tiết từng lệnh, thời gian bắt đầu/kết thúc, exit code, và lý do chặn kỹ thuật.

---

## 5. Hướng dẫn cấu hình an toàn (không chứa mật khẩu)

Để khởi chạy PostgreSQL native và đưa hệ thống về trạng thái `READY_FOR_REVIEW`:
1. Người quản trị máy tính (Administrator) cần cài đặt PostgreSQL 17 native và đưa thư mục `bin` vào `PATH` hệ thống.
2. Cài đặt tiện ích `pgvector` cho Windows (sao chép `vector.dll` vào thư mục `lib` và các file `vector*.sql`, `vector.control` vào thư mục `share/extension`).
3. Khởi động dịch vụ PostgreSQL trên cổng 5432.
4. Chạy script chuẩn bị cơ sở dữ liệu:
   ```powershell
   powershell -ExecutionPolicy Bypass -File infra/scripts/pg-native-setup-dbs.ps1
   ```
5. Đặt các biến môi trường khi chạy ứng dụng (không lưu mật khẩu vào mã nguồn):
   ```powershell
   $env:POSTGRES_HOST = "localhost"
   $env:POSTGRES_PORT = "5432"
   $env:POSTGRES_USER = "postgres"
   $env:POSTGRES_PASSWORD = "<mat-khau-cuc-bo>"
   $env:POSTGRES_DB = "thptphanvanhon"
   $env:POSTGRES_TEST_DB = "thptphanvanhon_test"
   ```
6. Chạy lại bài kiểm tra tự động:
   ```powershell
   powershell -ExecutionPolicy Bypass -File infra/scripts/pg-native-preflight.ps1
   cd backend
   .\mvnw.cmd test -DliveIntegration=true -DargLine=-Xmx384m -DforkCount=1
   ```

---

## 6. Rủi ro và khuyến nghị

1. **Rủi ro cài đặt `pgvector` trên Windows:**
   - PostgreSQL 17 trên Windows không có sẵn gói `pgvector` qua EDB installer. Cần cung cấp bộ binary pre-built của `pgvector` dành riêng cho Windows x64 PostgreSQL 17.
2. **Rủi ro bộ nhớ (Máy RAM 8 GB):**
   - Đã cấu hình an toàn `-Xmx384m` và `forkCount=1`. Khi chạy song song PostgreSQL và Java backend, cần duy trì giới hạn heap để tránh tràn RAM hệ thống.
3. **Phụ thuộc chưa giải quyết của P1 (Redis):**
   - `application.yml` mặc định vẫn cấu hình session Redis. Đây là trách nhiệm của ticket T03 (Session JDBC) và T04 (Rate limit/Stats SQL). T02 đã cách ly hoàn toàn kiểm thử DB test khỏi Redis.

---

**ĐIỂM DỪNG:** Đã hoàn thành toàn bộ yêu cầu của AGY-A-T02 trong phạm vi cho phép, lưu đầy đủ log, exit code và SHA256 evidence. Dừng phiên tại đây và chờ người dùng / điều phối viên Codex nghiệm thu.
