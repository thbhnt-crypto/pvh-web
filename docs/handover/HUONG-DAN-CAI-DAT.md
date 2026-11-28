# Cài đặt bản nghiệm thu trên Windows

Hướng dẫn dùng cho bản demo THPT Phan Văn Hớn. Chuẩn bị mã nguồn, ZIP dữ liệu và SHA256SUMS.txt của cùng đợt bàn giao. Các tài khoản và hồ sơ nghiệp vụ trong gói được tạo để mô phỏng nhà trường.

## 1. Chuẩn bị công cụ

| Công cụ | Yêu cầu |
| --- | --- |
| Windows và Git | Windows 10/11 x64, Git for Windows, PowerShell. |
| Java | JDK 23 x64, đặt JAVA_HOME và thêm bin vào PATH. Maven biên dịch target Java 21. |
| Node.js | Node.js 24 x64 kèm npm. |
| PostgreSQL | PostgreSQL 17 kèm extension pgvector. Dùng bộ native của nhóm trong C:\pvh-native hoặc D:\pvh-native. |
| Python | Python 3.12 x64, có launcher py. |
| Mailpit | mailpit.exe từ bộ công cụ native của nhóm để nhận thư mô phỏng. |

Mở PowerShell mới và kiểm tra bằng các lệnh sau. Bộ công cụ native cần có các thư mục postgres17\pgsql\bin và mailpit. Dùng đường dẫn ASCII cho PostgreSQL data.

```powershell
git --version
java -version
node --version
npm.cmd --version
py -3.12 --version
& 'C:\pvh-native\postgres17\pgsql\bin\pg_dump.exe' --version
& 'C:\pvh-native\mailpit\mailpit.exe' --version
```

## 2. Clone mã nguồn

Dùng tài khoản GitHub đã được mời vào kho riêng. Nếu gói do nhóm giao trước khi có tag, checkout đúng commit ghi trong README.md của ZIP.

```powershell
git clone https://github.com/thbhnt-crypto/pvh-web.git
Set-Location pvh-web
git checkout --detach v1.0.0-nghiem-thu
git rev-parse HEAD
```

## 3. Chạy setup-new-machine.ps1

Chạy ở gốc mã nguồn. Script tạo .env nếu cần, nhận diện công cụ native, chuẩn bị PostgreSQL, tải VNHSGE ngoài repo, build, chạy Flyway và nạp demo. Máy cần Internet ở lần đầu để tải phụ thuộc và bộ câu hỏi.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\infra\scripts\setup-new-machine.ps1 -Database thptphanvanhon_demo
```

Chờ script kiểm tra đăng nhập xong. Giữ phiên bản VNHSGE được chỉ định trong ZIP khi làm bước 5.

## 4. Cấu hình .env và Gemini tùy chọn

Nếu chuẩn bị cấu hình trước khi chạy setup, tạo bản riêng từ mẫu. Sau khi setup, mở .env để kiểm tra các giá trị.

```powershell
if (-not (Test-Path -LiteralPath '.env')) {
    Copy-Item -LiteralPath '.env.example' -Destination '.env'
}
notepad.exe .env
```

- Đặt POSTGRES_DB thành thptphanvanhon_demo và POSTGRES_TEST_DB thành một DB riêng có hậu tố _test. Kiểm tra host, cổng, user, mật khẩu PostgreSQL và NATIVE_PG_BIN/NATIVE_PG_DATA.
- Đặt STORAGE_PROVIDER=local. STORAGE_LOCAL_ROOT=data/uploads trỏ về thư mục dữ liệu dưới gốc checkout. Kiểm tra EXAMBANK_VNHSGE_DIR và MAILPIT_EXE.
- Để trống GEMINI_API_KEY nếu chỉ dùng demo cơ bản. Để thử Gemini, đặt LLM_ENABLED=true, LLM_PROVIDER=gemini, khóa và GEMINI_MODEL phù hợp tài khoản của mình. Giữ LLM_ALLOW_PERSONAL_CONTEXT=false.
- Giữ khóa dịch vụ, khóa mã hóa thư, mật khẩu PostgreSQL và API key trong .env của máy mình.

## 5. Phục hồi ZIP và kiểm tra fingerprint

Kiểm SHA-256 của ZIP trước khi giải nén hoặc chạy script. So dòng do Get-FileHash in ra với dòng cùng tên trong SHA256SUMS.txt được giao riêng.

```powershell
$pvhBundle = 'C:\ban-giao\pvh-data-bundle-YYYYMMDD-HHmm.zip'
Get-FileHash -Algorithm SHA256 -LiteralPath $pvhBundle
Get-Content -LiteralPath (Join-Path (Split-Path $pvhBundle) 'SHA256SUMS.txt')
```

Đọc datasets/vnhsge/README.md trong ZIP rồi checkout đúng bản VNHSGE tại EXAMBANK_VNHSGE_DIR. README có nguồn tải và mã revision. Script đối chiếu checksum từng tệp nguồn để phục hồi câu hỏi theo ID có sẵn trong DB.

Chạy lệnh sau trên máy mới đã setup. Script kiểm tra DB tạm trước, dừng tiến trình demo của checkout, thay DB demo bằng bản đã kiểm, chép kho tệp và mở lại stack.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\infra\scripts\release\restore-bundle.ps1 -BundlePath $pvhBundle
```

Kết quả phải in FINGERPRINT ở mức 100% và DL đạt toàn bộ. Mở db/fingerprint.json trong ZIP để xem commit, Flyway, số dòng, SHA-256 từng bảng và danh sách tệp. Snapshot dành cho dữ liệu nghiệp vụ. Các phiên đăng nhập, log vận hành và token ngắn hạn được loại trừ. Mã kích hoạt cố định của ca demo M13 được giữ để nhóm kiểm thử.

Để kiểm trên máy đã chạy bản demo, dùng đúng DB riêng. Chế độ dưới đây bỏ việc dừng/mở stack và chép kho tệp. Lần kiểm lặp lại thay DB kiểm thử cũ khi đã đóng các kết nối vào DB đó.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\infra\scripts\release\restore-bundle.ps1 -BundlePath $pvhBundle -TargetDb thptphanvanhon_bundletest_demo -SkipStackRestart -SkipFileCopy
```

## 6. Khởi động và dừng ứng dụng

Setup và khôi phục đã dùng bản build của checkout. Khi cần khởi động lại, chạy Start -SkipBuild. Khi vừa đổi mã nguồn, dừng bản đang chạy rồi build lại với Start, bỏ -SkipBuild.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\infra\scripts\native-demo.ps1 -Action Start -SkipBuild
powershell -NoProfile -ExecutionPolicy Bypass -File .\infra\scripts\native-demo.ps1 -Action Status
powershell -NoProfile -ExecutionPolicy Bypass -File .\infra\scripts\native-demo.ps1 -Action Stop
```

Đăng nhập ở /login bằng học sinh DS-HS-0337 hoặc số phụ huynh mô phỏng 0900033701. Mật khẩu mô phỏng chung là Demo@2026. Xem các bí danh và vai trò trong [Danh sách tài khoản demo](DANH-SACH-TAI-KHOAN-DEMO.md).

## 7. Cổng và màn hình xác nhận

| Cổng mặc định | Mở từ máy cài đặt |
| --- | --- |
| 5173 | http://127.0.0.1:5173/ cho cổng trường, /login cho nội bộ và /thu-vien-so/ cho thư viện. |
| 8080 | http://127.0.0.1:8080/actuator/health/readiness cho kiểm tra sẵn sàng của backend. |
| 8025 | http://127.0.0.1:8025/ để xem thư Mailpit. SMTP mô phỏng dùng cổng 1025. |
| 55432 | Cổng PostgreSQL của bộ native. |

![Trang chủ cổng trường sau khi mở cổng 5173](../acceptance/2026-11-28/evidence/UI/UI-01_01_R-KH_1440_html-trang-chu-root-1440.png)

## 8. Xử lý lỗi thường gặp

| Triệu chứng | Cách xử lý |
| --- | --- |
| Cổng bị chiếm | Get-NetTCPConnection -State Listen -LocalPort 5173,8080,8025 để xem PID. Dùng native-demo.ps1 -Action Stop cho tiến trình của đúng checkout hoặc đổi cấu hình cổng của phiên demo riêng. |
| JDK 23 bỏ qua tạo mã Lombok | Chạy $env:MAVEN_ARGS = '-Dmaven.compiler.proc=full' trong PowerShell trước khi gọi Maven hoặc native-demo.ps1 -Action Start có build. |
| Maven không cập nhật được target/JAR | Dừng backend của checkout trước khi chạy package hoặc clean. Dùng -Action Status để kiểm tra phiên của mình. |
| Đường dẫn có dấu hoặc khoảng trắng | Chạy từ gốc repo và dùng dấu nháy với đường dẫn có khoảng trắng. Đặt binary, thư mục data PostgreSQL và Mailpit trong C:\pvh-native. |
| Thiếu vector hoặc sai PostgreSQL | Kiểm tra đúng bộ PostgreSQL 17 có pgvector, đường dẫn .env và cổng 55432, rồi chạy lại setup. |
| Fingerprint hoặc SHA-256 sai | Dùng đúng bộ ZIP, checksum, commit và revision VNHSGE. Kiểm tra tệp được báo lệch trước khi thử lại. |

## 9. Chạy kiểm thử trên database riêng

Chuẩn bị DB test theo [SETUP.md](../../SETUP.md#kiểm-thử). Điền POSTGRES_USER và POSTGRES_PASSWORD của PostgreSQL cục bộ trong terminal riêng nếu khác mặc định. Các bài tích hợp dùng POSTGRES_TEST_DB và có thể làm sạch dữ liệu test. Dừng backend của checkout trước khi chạy Maven clean.

```powershell
npm.cmd --prefix frontend run typecheck
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run test -- --maxWorkers=1

$env:POSTGRES_HOST = '127.0.0.1'
$env:POSTGRES_PORT = '55432'
$env:POSTGRES_TEST_DB = 'thptphanvanhon_test'
$env:MAVEN_ARGS = '-Dmaven.compiler.proc=full'
Push-Location backend
try {
    .\mvnw.cmd clean test '-DliveIntegration=true' '-DargLine=-Xmx384m' '-DforkCount=1'
} finally {
    Pop-Location
}
```

## 10. Nạp lại và kiểm tra dữ liệu demo

--reset thay dữ liệu trường mô phỏng. Chọn đúng PostgreSQL local, chuẩn bị Java/Maven và VNHSGE theo mục 1–3, rồi đặt các biến kết nối theo .env demo trong terminal. Để giữ nguyên bản vừa khôi phục, chỉ dùng --verify.

```powershell
$env:SPRING_PROFILES_ACTIVE = 'demo'
$env:POSTGRES_HOST = '127.0.0.1'
$env:POSTGRES_PORT = '55432'
$env:POSTGRES_USER = 'postgres'
$env:POSTGRES_DB = 'thptphanvanhon_demo'
$env:EXAMBANK_VNHSGE_DIR = 'C:/pvh-native/datasets/vnhsge'

py -3.12 -I .\infra\scripts\seed-demo-school\seed_demo_school.py --psql 'C:\pvh-native\postgres17\pgsql\bin\psql.exe' --reset
py -3.12 -I .\infra\scripts\seed-demo-school\seed_demo_school.py --psql 'C:\pvh-native\postgres17\pgsql\bin\psql.exe' --verify
```

Đặt POSTGRES_PASSWORD theo cấu hình cục bộ nếu psql cần xác thực. Mỗi tiêu chí DL trong kết quả --verify phải có giá trị true.

## 11. Gộp nhánh và đánh số migration

1. Đồng bộ nhánh công việc với master. Thống nhất phần sở hữu và số Flyway tiếp theo với người tích hợp trước khi thêm migration.
2. Thêm migration theo mẫu V<số>__<mô_tả>.sql. Phiên bản M13 là V50. Giữ nguyên file và checksum của các migration đã áp dụng. Sửa dữ liệu bằng migration mới.
3. Chạy test trên DB riêng. Gửi commit và kết quả kiểm qua mailbox cho người tích hợp. Người kiểm chéo đối chiếu phạm vi và ghi nhận kết quả trước khi AGY-BE gộp.
4. Sau khi gộp backend, UI và reseed cuối, dùng commit đã chốt để tạo ZIP mới. Restore vào DB kiểm thử trắng, đối chiếu fingerprint, rồi chạy release check. Ghi SHA commit và SHA256 của ZIP trong báo cáo cuối.
