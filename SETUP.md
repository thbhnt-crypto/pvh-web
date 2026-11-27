# Chạy dự án native — không Docker/Redis

Cập nhật 12/11/2026. Runtime chính: React/TypeScript, Java21/Spring Boot, PostgreSQL17 + pgvector, tệp local, Mailpit native. Python3.12/FastAPI và worker PostgreSQL là tùy chọn cho AI. `server/`, `src/` gốc và HTML prototype là tài liệu cũ.

## Chuẩn bị lần đầu

- JDK21 và Node.js24/npm trong PATH.
- PostgreSQL17 cùng pgvector. Trên máy đang làm: binary `D:/pvh-native/postgres17/pgsql/bin`, data `D:/pvh-native/postgres17/data`, cổng55432, chỉ loopback.
- Mailpit native: tải binary Windows tại https://github.com/axllent/mailpit/releases, giải nén và đặt `MAILPIT_EXE` đúng đường dẫn. Máy này dùng v1.33.1 tại `D:/pvh-native/mailpit/mailpit.exe`.
- Copy `.env.example` thành `.env` nếu chưa có. Giữ nguyên secret và mật khẩu đã cấu hình; không ghi đè `.env` khi nâng cấp.

Tạo hai DB riêng và extension (không reset DB đã có):

```powershell
$env:POSTGRES_HOST='127.0.0.1'
$env:POSTGRES_PORT='55432'
.\infra\scripts\pg-native-start.ps1
.\infra\scripts\pg-native-setup-dbs.ps1
```

Nếu PostgreSQL có mật khẩu, đặt `PGPASSWORD` trong phiên chạy setup. Không đưa mật khẩu vào dòng lệnh hoặc log. Bản portable đã cài trên máy này dùng trust cho loopback; hướng dẫn này không mở PostgreSQL ra mạng.

## Khởi động, trạng thái, dừng

Chạy từ gốc dự án hoặc bấm `CHAY-WEB-DEMO.bat`:

```powershell
powershell -NoProfile -File infra/scripts/native-demo.ps1 -Action Preflight
powershell -NoProfile -File infra/scripts/native-demo.ps1 -Action Start
powershell -NoProfile -File infra/scripts/native-demo.ps1 -Action Status
powershell -NoProfile -File infra/scripts/native-demo.ps1 -Action Stop
```

Start tự build frontend thành `frontend/dist` và backend JAR. Không chạy Vite dev server trong bản demo; Vite preview phục vụ bundle và proxy API cùng origin. Dùng `-SkipBuild` khi source không thay đổi và đã có artifact đúng bản. Launcher nạp `.env` cho các tiến trình, không thực thi nội dung biến, kiểm tra DB/version/vector và các cổng trước khi chạy. Không tự mở trình duyệt hoặc cửa sổ terminal khác.

Khi PostgreSQL chưa chạy, launcher và `pg-native-start.ps1` mở `pg_ctl` trong console riêng được ẩn và chỉ đợi tiến trình điều khiển kết thúc, tránh giữ ống đầu ra của terminal dù server đã sẵn sàng. PostgreSQL ghi log tại `NATIVE_PG_DATA/native-demo.log` (hoặc `-LogFile` của script riêng). Startup có thời hạn60 giây; khi báo timeout, kiểm `pg_isready` và log trước khi chạy lại. Bộ portable trên máy này lỗi khi `initdb` vào đường dẫn có dấu; đặt data PostgreSQL tại `D:/pvh-native/...`. Thư mục source dự án vẫn có thể có dấu.

- Web: `http://127.0.0.1:5173`; backend: `127.0.0.1:8080`.
- Mailbox: `http://127.0.0.1:8025`; SMTP: `127.0.0.1:1025`, không relay ra ngoài.
- Log và danh sách PID: `.runtime/`, được loại khỏi Git. Dừng chỉ tác động cây tiến trình đã xác minh PID + thời điểm tạo + đường dẫn executable; không kill theo cổng. PostgreSQL được giữ để dùng tiếp, dừng riêng bằng `pg-native-stop.ps1` khi không còn phiên nào dùng.
- Đường dẫn dự án có dấu được hỗ trợ: Java nhận đường dẫn JAR tương đối, không cần SUBST drive.

`SERVER_PORT`, `FRONTEND_PORT`, `MAIL_PORT`, `MAILPIT_WEB_PORT`, `NATIVE_PG_BIN`, `NATIVE_PG_DATA`, `MAILPIT_EXE` có thể đổi trong `.env`. Demo chỉ chấp nhận DB loopback, từ chối DB có tên prod hoặc hậu tố `_test`. JDBC URL được dẫn xuất từ POSTGRES_* để Java/Python không trỏ hai DB khác nhau.

## Tệp và dữ liệu

`STORAGE_PROVIDER=local`, `STORAGE_LOCAL_ROOT=data/uploads` (đường dẫn tính từ gốc dự án). Nội dung nằm trên đĩa, metadata trong PostgreSQL; cần backup cả hai. Download qua API hiện hành với quyền theo user/phạm vi. Không chia sẻ thư mục uploads như static public.

Không tự chuyển dữ liệu MinIO cũ sang local. Adapter local từ chối metadata provider khác để tránh đọc nhầm; bản dữ liệu MinIO cũ cần kế hoạch chuyển tệp/đối chiếu hash riêng. MinIO vẫn có adapter tùy chọn khi cấu hình `app.storage.provider=minio`, không nằm trong demo native mặc định.

Flyway áp dụng migration mới khi Java khởi động. Không sửa checksum, `repair`, hoặc xóa DB để che lỗi. PostgreSQL lưu session, rate limit, visitor stats, nonce, ingestion jobs và outbox/email; không có dịch vụ Redis.

## Tài khoản demo

Profile demo chỉ seed fixture vào DB demo. Không dùng các mật khẩu công khai này ở môi trường công khai.

| User | Mật khẩu | Vai trò |
| --- | --- | --- |
| admin | Admin@123456 | Quản trị kỹ thuật |
| principal | Principal@123 | BGH |
| gv_chunhiem | Teacher@123 | GVCN |
| gv_bomon | Teacher@123 | GV bộ môn |
| student | Student@123 | Học sinh |
| guardian | Guardian@123 | Phụ huynh |
| giao_vu, giam_thi, van_phong, thu_thu, doan_truong | Staff@123 | Các vai trò nhân viên tương ứng |
| gv_van | Teacher@123 | GV Văn lớp DEMO-12A1 |
| gv_lop_khac | Teacher@123 | GVCN và GV Toán lớp DEMO-12A2 |
| gv_to_toan | Teacher@123 | GV Tin với phạm vi tổ Toán–Tin |
| demo_student_02 … demo_student_40 | Student@123 | Học sinh lớp DEMO-12A1; số02 là bí thư chi đoàn |
| student_other | Student@123 | Học sinh/bí thư lớp DEMO-12A2 |
| guardian_other | Guardian@123 | PH đã xác minh của student_other |
| guardian_pending, guardian_rejected | Guardian@123 | PH chờ xác minh / liên kết bị từ chối |

Seed chạy lặp không reset mật khẩu user đã có. Dữ liệu demo là fixture, không phải hồ sơ thật.

Seed yêu cầu cả profile `demo` và `app.demo.seed-enabled=true`. Các tài khoản tổng hợp dùng email `@demo.example.test` để Mailpit nhận thư. Tài khoản cũ mang marker demo và email `.invalid` được đổi email nhưng giữ mật khẩu/trạng thái/quyền. Có danh tính thật trùng tên nền thì bỏ toàn bộ seed, không tiếp quản tài khoản đó. Lớp DEMO-12A1 có40 học sinh, lớp DEMO-12A2 có1 học sinh; có hai chi đoàn. CSV500 riêng nằm ở `backend/src/test/resources/fixtures/students-500.csv`, không tự nhập500 học sinh vào DB demo.

Trong **Trợ lý AI → Tra cứu học tập cá nhân**, HS/PH có thể xem điểm, chuyên cần và lịch bằng công cụ nghiệp vụ có quyền. Phần này dùng được khi AI/LLM tắt. **Sổ điểm → Báo giảng** có lịch tuần và lọc lớp; các lịch chuyên môn khác cũng hỗ trợ chế độ tuần/danh sách. Email kích hoạt/đặt lại mật khẩu có liên kết đến giao diện; kích hoạt cần bấm nút Xác thực.

## AI tùy chọn

Tạo venv bằng Python3.12, cài `ai-service/requirements.txt`. Nếu `py -3.12` không có, dùng đường dẫn python.exe3.12 đã cài để chạy `-m venv ai-service/.venv`. Mô hình encoder phải được chuẩn bị local trước khi bật ingestion; request không tự tải model.

```powershell
ai-service/.venv/Scripts/python.exe -X utf8 -m pip install -r ai-service/requirements.txt
Push-Location ai-service
.venv/Scripts/python.exe -X utf8 -m app.encoder_setup
.venv/Scripts/python.exe -X utf8 -m app.encoder_setup --check
Pop-Location
powershell -NoProfile -File infra/scripts/native-demo.ps1 -Action Start -SkipBuild -WithAI
```

Lệnh chuẩn bị tải một lần model từ repo Sentence Transformers, cố định revision `e8f8c211226b894fcb81acc59f3b34ba3efd5f42` và kiểm SHA256 trọng số. Tệp ở `ai-service/models/multilingual-minilm` (được gitignore); có thể đặt `AI_ENCODER_DIR` trỏ thư mục đã chuẩn bị. `--check` kiểm checksum và encode thực hoàn toàn cục bộ. Request không tải model, không thực thi remote code. Model/manifest cần được giữ khi bàn giao máy khác hoặc chạy lại lệnh chuẩn bị.

`-WithAI` kiểm model, bật ingestion cho lần chạy đó, chạy FastAPI và `python -m app.worker`. Worker PostgreSQL hoạt động trên Windows. Chạy demo thường vẫn để ingestion tắt. `LLM_ENABLED=false` mặc định; LLM chỉ gọi provider khi được cấu hình/bật rõ. Không có dữ liệu/checkpoint được duyệt thì không công bố chỉ số AI.

AI nạp encoder trong startup để request đầu không bị timeout do cold start; launcher chờ readiness tối đa120giây. `/health/ready` kiểm DB, bảng nonce/queue, tệp model và lỗi startup, trả503 khi thiếu/lỗi. Probe không chạy inference mới và không chứng minh checkpoint/provider sẵn sàng. Encoder mặc định dùng1 CPU thread để phù hợp máy8GB; `AI_ENCODER_THREADS` có thể điều chỉnh. Worker nhả model khi hết job. Backend, API AI và worker là tiến trình riêng.

Trợ lý mặc định **Hỏi đáp có nguồn — tự động**. API tắt và có nguồn DEMO phù hợp thì trích hướng dẫn từ database; bật đủ key/model thì gọi API tổng hợp từ nguồn đã kiểm quyền. **Tìm trích đoạn tài liệu** vẫn chạy cục bộ; **Tóm tắt/Soạn nháp** cần LLM. Bật API nhưng thiếu key/model sẽ báo lỗi cấu hình. Tài liệu/Bài CMS đưa vào kho được chọn theo tên từ nguồn đã công bố; dùng **Tải thêm nguồn** để xem các trang tiếp theo,100 bản mỗi trang. Người mới nhận bản gửi nhóm đọc [cài đặt cho nhóm](docs/nhom/CAI-DAT-CHO-NHOM.md).

## Sao lưu và khôi phục cục bộ

Dừng demo để giữ DB và tệp nhất quán. Mỗi lần dùng thư mục và DB đích mới; script từ chối ghi đè.

```powershell
powershell -NoProfile -File infra/scripts/native-demo.ps1 -Action Stop
$env:NATIVE_PG_BIN='D:/pvh-native/postgres17/pgsql/bin'
$env:MAINTENANCE_CONFIRMED='true'
powershell -NoProfile -File infra/scripts/backup.ps1 -OutputDirectory D:/pvh-native/backup-new
powershell -NoProfile -File infra/scripts/restore-drill.ps1 -BackupDirectory D:/pvh-native/backup-new -TargetDatabase restore_new_test -TargetFileRoot D:/pvh-native/restore-new-uploads -Execute
```

Backup gồm PostgreSQL, tệp local và manifest SHA256. Restore tạo DB `_test` và thư mục riêng, so số dòng mọi bảng, metadata và toàn bộ tệp. Báo cáo giữ `accepted=false` đến khi xác nhận thêm đăng nhập, tải tệp và nghiệp vụ trên bản khôi phục. Cấu hình `.env` và các khóa mã hóa cần được lưu riêng ở nơi riêng tư để đọc lại nội dung mail đã mã hóa; không đưa vào gói source bàn giao.

## Kiểm thử

```powershell
powershell -NoProfile -File infra/scripts/test-native-env.ps1
npm --prefix frontend run typecheck
npm --prefix frontend run lint
npm --prefix frontend run test
$env:POSTGRES_HOST='127.0.0.1'
$env:POSTGRES_PORT='55432'
$env:POSTGRES_TEST_DB='thptphanvanhon_test'
cd backend
.\mvnw.cmd clean test '-DliveIntegration=true' '-DargLine=-Xmx384m' '-DforkCount=1'
```

Python live tests cần POSTGRES_DB kết thúc `_test`, POSTGRES_HOST/PORT/USER/PASSWORD đúng, `LIVE_POSTGRES_TEST=true`, AI_DATABASE_URL trống hoặc trỏ đúng DB test. Không import `.env` demo để chạy test ghi dữ liệu. Full AI suite cần Torch và các requirements đã cài. Test mock/encoder tổng hợp không được coi là nghiệm thu model thật.

CI cài PostgreSQL17/pgvector native bằng `infra/scripts/ci-native-postgres.sh`, không dùng services container. Backend full test và Python queue tests chạy DB test trên55432. Các workflow phải chạy trên GitHub mới có bằng chứng CI remote; sửa YAML không phải một lần CI đã đạt.

## Khi gặp lỗi

- Port bận: launcher báo lỗi và không dừng dịch vụ lạ. Dùng Status/Stop cho phiên do launcher tạo hoặc đổi cổng phù hợp.
- File JAR/bundle chưa có: chạy Start không có `-SkipBuild`.
- PostgreSQL chưa có DB/vector: chạy setup/preflight, kiểm tra đường dẫn binary và port.
- Mailpit thiếu: đặt MAILPIT_EXE, kiểm tra binary thực thi được.
- `.runtime/*.err.log` và `*.out.log` cho biết tiến trình lỗi. Không gửi log chứa cookie/token/key ra ngoài.
- Cấu hình Docker cũ nằm trong `infra/archive/docker/*.disabled`, chỉ để tham chiếu.

Các luồng nghiệp vụ, tải/restore và thực nghiệm AI còn được nghiệm thu theo kế hoạch trong `docs/implementation/KE-HOACH-HOAN-THIEN-KHONG-DOCKER-REDIS-2026-11-11.md`. Khởi động được demo không có nghĩa toàn bộ144 chức năng đã đạt.
