# Cài dự án cho Trí, Khánh, Việt, Kiệt — Windows

Bản gửi nhóm ngày 12/11/2026. Dùng mã Java/React/Python hiện hành, không cần Docker, Redis, XAMPP hoặc MySQL. Mỗi người chạy database riêng trên máy mình.

> **Cập nhật 28/11/2026 — dùng cách cài mới dưới đây.** Các mục 1–9 phía sau là cách thủ công cũ (12/11), chỉ dùng khi script mới lỗi. Từ 28/11 bản chính chỉ còn Java + PostgreSQL + giao diện (không còn Node 8800 / Python 5180); dữ liệu demo là bộ trường thật (~504 HS đang học, 479 PH, 3 năm học, CSDL **Flyway V1–V50**, hỗ trợ đăng nhập mã HS `DS-HS-*` / SĐT phụ huynh `09000*` và bí danh cũ `demo_school_*`).

## 0. Cách cài mới (28/11/2026)

**Điều kiện:** JDK 23 (biên dịch target Java 21, đặt `$env:MAVEN_ARGS='-Dmaven.compiler.proc=full'`), Node.js 24, Python 3.12, Git; giải nén bộ công cụ PostgreSQL 17 (pgvector) + Mailpit vào `C:\pvh-native\` (hoặc `D:\pvh-native\`).

**Cách A — cài mới từ đầu** (tự tạo `.env`, khởi tạo + tạo CSDL, tải bộ câu hỏi VNHSGE ra ngoài repo, chạy **Flyway V1–V50**, nạp dữ liệu trường, kiểm đăng nhập):
```powershell
powershell -ExecutionPolicy Bypass -File infra/scripts/setup-new-machine.ps1 -Database thptphanvanhon_demo
powershell -ExecutionPolicy Bypass -File infra/scripts/native-demo.ps1 -Action Start -SkipBuild
```

**Cách B — mang nguyên dữ liệu từ máy đã chạy sang máy khác:**
```powershell
# Máy nguồn
powershell -ExecutionPolicy Bypass -File infra/scripts/backup.ps1 -OutputDirectory .backups/ban-chuan -Online
# Máy nhận (chép thư mục .backups/ban-chuan sang trước)
powershell -ExecutionPolicy Bypass -File infra/scripts/setup-new-machine.ps1 -Database thptphanvanhon_demo -FromBackup .backups/ban-chuan
powershell -ExecutionPolicy Bypass -File infra/scripts/native-demo.ps1 -Action Start -SkipBuild
```

### Khôi phục gói dữ liệu đầy đủ (restore-bundle.ps1)

Dùng ZIP và SHA256SUMS.txt do nhóm giao. Checkout đúng commit trong README.md của ZIP, chạy setup như Cách A, rồi chuẩn bị đúng revision VNHSGE tại EXAMBANK_VNHSGE_DIR theo datasets/vnhsge/README.md trong ZIP.

```powershell
$pvhBundle = 'C:\ban-giao\pvh-data-bundle-YYYYMMDD-HHmm.zip'
Get-FileHash -Algorithm SHA256 -LiteralPath $pvhBundle
powershell -NoProfile -ExecutionPolicy Bypass -File .\infra\scripts\release\restore-bundle.ps1 -BundlePath $pvhBundle
```

So SHA-256 với tệp đi kèm trước khi chạy restore. Kết quả phải có FINGERPRINT 100% và tất cả kiểm tra DL đạt. Trên máy đang chạy bản demo, kiểm bằng DB riêng với -TargetDb thptphanvanhon_bundletest_demo -SkipStackRestart -SkipFileCopy. Xem quy trình đầy đủ trong [Hướng dẫn cài đặt nghiệm thu](../handover/HUONG-DAN-CAI-DAT.md#5-phục-hồi-zip-và-kiểm-tra-fingerprint).


Mở http://127.0.0.1:5173 — trang chính `/`, thư viện số `/thu-vien-so/`, cổng nội bộ `/login`. Thư Mailpit: http://127.0.0.1:8025.

**Tài khoản demo** (mật khẩu chung `Demo@2026`, dữ liệu giả lập — chi tiết đầy đủ xem [`docs/handover/DANH-SACH-TAI-KHOAN-DEMO.md`](../handover/DANH-SACH-TAI-KHOAN-DEMO.md)): hiệu trưởng `demo_school_staff_0043`, phó hiệu trưởng `…0044`, giáo vụ `…0046`, GV chủ nhiệm/bộ môn/tổ trưởng Toán `…0001`, tổ phó `…0002`, văn phòng `…0047`, thủ thư `…0049`, kế toán `…0050`, y tế `…0051`, giám thị `…0052`, học sinh lớp 12 `DS-HS-0337` (đến `DS-HS-0840`, bí danh cũ `demo_school_student_*`), học sinh đã tốt nghiệp `demo_school_student_0001`, phụ huynh 1 con `0900033701` / 2 con anh chị em `0900033901` (bí danh cũ `demo_school_guardian_*`), admin kỹ thuật `admin` / `Admin@123456`. Danh sách đầy đủ + việc nên kiểm: `docs/acceptance/2026-11-28/HUONG-DAN-RA-SOAT.md`.

**Nạp lại dữ liệu demo** (chỉ trên CSDL tên `*_demo`): đặt `SPRING_PROFILES_ACTIVE=demo`, rồi `py -3.12 -I infra/scripts/seed-demo-school/seed_demo_school.py --reset` và `--verify` (kỳ vọng **56/56** tiêu chí DL + M10–M13 đều đạt).


## 1. Nhận và giải nén

Nhận hai ZIP: `DO-AN-MOI-NHAT-2026-11-12.zip` (source) và `CONG-CU-WINDOWS-POSTGRES17-MAILPIT.zip` (công cụ native).

- Giải nén source vào `C:\pvh-project` để có `C:\pvh-project\pvh-web\package.json`.
- Giải nén công cụ vào `C:\` để có `C:\pvh-native\postgres17\pgsql\bin\postgres.exe` và `C:\pvh-native\mailpit\mailpit.exe`.
- Dùng thư mục database không dấu. Nếu máy không có ổ D, dùng các đường dẫn ổ C trong tài liệu này; không chép nguyên đường dẫn D của máy người gửi.
- Gói công cụ không chứa database đang dùng, tài khoản riêng hay thư cũ. Nó có PostgreSQL 17 kèm pgvector và Mailpit; không kèm JDK/Node/Python.

## 2. Cài các chương trình còn thiếu

| Chương trình | Cần cho phần nào? | Nơi tải |
|---|---|---|
| JDK **21**, Windows x64 | Backend Java | [Microsoft OpenJDK](https://learn.microsoft.com/en-us/java/openjdk/download), chọn mục OpenJDK 21 |
| Node.js **24**, Windows x64 | Frontend/build | [Node.js](https://nodejs.org/en/download), chọn nhánh 24 trong danh sách phiên bản |
| Python **3.12**, Windows x64 | Chỉ cần khi bật chatbot tìm tài liệu/AI worker | [Python 3.12.10](https://www.python.org/downloads/release/python-31210/) có bộ cài Windows; không gọi đây là bản Python mới nhất |

Với JDK, bật tùy chọn đặt `JAVA_HOME` và thêm `bin` vào PATH khi cài. Node/Python cũng cần PATH; Python cần launcher `py`. Cài xong mở lại PowerShell/VS Code.

```powershell
java -version
node -v
npm.cmd -v
# Nếu làm phần chatbot:
py -3.12 --version
```

Java phải hiện 21, Node hiện v24. Backend dùng Maven Wrapper có sẵn, không cần cài Maven riêng. Máy cần mạng để tải thư viện lần đầu; AI tải thêm PyTorch/model nên lâu hơn phần web.

Nếu PostgreSQL báo thiếu `VCRUNTIME140.dll` hoặc `MSVCP140.dll`, cài Microsoft Visual C++ Redistributable x64 từ [trang Microsoft](https://learn.microsoft.com/en-us/cpp/windows/latest-supported-vc-redist?view=msvc-170), rồi mở terminal lại. Không tải các DLL rời từ website lạ.

## 3. Mở source và cấu hình

Mở `C:\pvh-project\pvh-web` bằng VS Code, mở Terminal PowerShell tại thư mục này. Nếu máy chặn script của gói đã tải, sau khi kiểm đúng gói do nhóm gửi, bấm Properties → Unblock cho ZIP trước khi giải nén lại, hoặc dùng `powershell -NoProfile -ExecutionPolicy Bypass -File <đường-dẫn-script>` cho từng lệnh. Không cần đổi chính sách toàn máy.

Chỉ copy cấu hình **lần đầu**, không ghi đè `.env` cũ:

```powershell
if (-not (Test-Path -LiteralPath '.env')) { Copy-Item -LiteralPath '.env.example' -Destination '.env' }
```

Sửa các dòng sau trong `.env` bằng trình soạn thảo; giữ các dòng còn lại:

```dotenv
POSTGRES_HOST=127.0.0.1
POSTGRES_PORT=55432
POSTGRES_DB=thptphanvanhon
POSTGRES_TEST_DB=thptphanvanhon_test
POSTGRES_USER=postgres
POSTGRES_PASSWORD=postgres
NATIVE_PG_BIN=C:/pvh-native/postgres17/pgsql/bin
NATIVE_PG_DATA=C:/pvh-native/postgres17/data
MAILPIT_EXE=C:/pvh-native/mailpit/mailpit.exe
STORAGE_PROVIDER=local
STORAGE_LOCAL_ROOT=data/uploads
AI_INGESTION_ENABLED=false
LLM_ENABLED=false
OPENAI_API_KEY=
OPENAI_MODEL=
```

Mật khẩu `postgres` ở đây chỉ dành cho database DEMO local, phải trùng mật khẩu nhập ở bước tiếp theo. Các khóa `SERVICE_JWT_SECRET` và `MAIL_ENCRYPTION_KEY` dùng giá trị riêng trên máy; không gửi `.env` hoặc API key vào nhóm. Không cần key trả phí để chạy web/tìm tài liệu DEMO.

## 4. Tạo PostgreSQL lần đầu

Chạy trong PowerShell ở gốc source. Nếu đã có `PG_VERSION`, bỏ bước tạo mới và dùng dữ liệu hiện có; không xóa data để chạy lại.

```powershell
$pvhPgBin = 'C:\pvh-native\postgres17\pgsql\bin'
$pvhPgData = 'C:\pvh-native\postgres17\data'
if (Test-Path -LiteralPath (Join-Path $pvhPgData 'PG_VERSION')) { throw 'Database da co. Bo qua initdb, khong xoa data.' }
& (Join-Path $pvhPgBin 'initdb.exe') -D $pvhPgData -U postgres -A scram-sha-256 -E UTF8 --locale=C -W
if ($LASTEXITCODE -ne 0) { throw 'initdb failed; stop here.' }
# Khi initdb hỏi mật khẩu, nhập postgres hai lần.
Add-Content -LiteralPath (Join-Path $pvhPgData 'postgresql.conf') -Encoding Ascii -Value "`nport = 55432`nlisten_addresses = '127.0.0.1'"
```

Khởi động và tạo hai database/extension:

```powershell
$env:PATH = "C:\pvh-native\postgres17\pgsql\bin;$env:PATH"
$env:PGPASSWORD = 'postgres'
.\infra\scripts\pg-native-start.ps1 -BinDir 'C:\pvh-native\postgres17\pgsql\bin' -DataDir 'C:\pvh-native\postgres17\data' -LogFile 'C:\pvh-native\postgres17\log\postgres.log'
.\infra\scripts\pg-native-setup-dbs.ps1 -HostName '127.0.0.1' -Port 55432 -User 'postgres'
```

Chỉ đi tiếp khi báo tạo DB/extension thành công. Không dùng PostgreSQL 16/18 thay vào bộ 17 của gói. Nếu đã có PostgreSQL khác ở 5432, bộ này dùng cổng riêng 55432; không dừng dịch vụ lạ.

## 5. Chạy web trước

```powershell
.\infra\scripts\native-demo.ps1 -Action Preflight
.\infra\scripts\native-demo.ps1 -Action Start
```

Start tự cài frontend dependencies nếu thiếu và build frontend/backend. Lần đầu Maven/npm cần mạng. Flyway tự tạo schema, profile demo tự thêm dữ liệu mẫu; không import SQLite cũ.

- Mở web: **http://127.0.0.1:5173**.
- Kiểm backend: http://127.0.0.1:8080/actuator/health.
- Xem email DEMO: http://127.0.0.1:8025.
- Kiểm/dừng: `native-demo.ps1 -Action Status` và `native-demo.ps1 -Action Stop` (thêm `.\infra\scripts\` trước tên script).
- Những lần sau source không đổi có thể thêm `-SkipBuild`; sau khi nhận code mới, chạy Start không có `-SkipBuild` để build lại.

## 6. Tài khoản dùng thử

| Tài khoản | Mật khẩu DEMO | Dùng để xem |
|---|---|---|
| `admin` | `Admin@123456` | Quản trị tài khoản/phòng ban |
| `principal` | `Principal@123` | BGH, duyệt nội dung, quản lý nguồn chatbot |
| `giao_vu`, `van_phong`, `thu_thu`, `doan_truong`, `giam_thi` | `Staff@123` | Các nghiệp vụ tương ứng |
| `gv_chunhiem`, `gv_bomon` | `Teacher@123` | Giáo viên |
| `student` | `Student@123` | Học sinh |
| `guardian` | `Guardian@123` | Phụ huynh |

Đây là tài khoản fixture mới tạo, không phải tài khoản trường. Seed không reset mật khẩu tài khoản đã có. Nếu nhập đúng tài khoản mà không thấy chức năng, kiểm vai trò/phạm vi trước.

## 7. Trí bật chatbot và nạp 12 nguồn DEMO

Làm sau khi web cơ bản đã chạy được:

```powershell
.\infra\scripts\native-demo.ps1 -Action Stop
py -3.12 -m venv ai-service/.venv
ai-service/.venv/Scripts/python.exe -X utf8 -m pip install -r ai-service/requirements.txt
Push-Location ai-service
.venv/Scripts/python.exe -X utf8 -m app.encoder_setup
.venv/Scripts/python.exe -X utf8 -m app.encoder_setup --check
Pop-Location
.\infra\scripts\native-demo.ps1 -Action Start -SkipBuild -WithAI
ai-service/.venv/Scripts/python.exe -X utf8 infra/scripts/seed-chatbot-demo.py
```

Tạo venv/cài thư viện/tải model chỉ làm lần đầu; không cần làm lại mỗi lần mở web. Chờ bộ nạp báo **12/12 READY**. Hỏi “Đăng nhập tài khoản ở đâu?” và bấm nguồn. Hỏi “Cách nấu phở?” phải bị từ chối ngoài phạm vi.

Khi `LLM_ENABLED=false`, ASK trả hướng dẫn DEMO từ database, tìm tài liệu dùng encoder local. Tóm tắt/soạn nháp và câu trả lời sinh bằng API cần key/model thật. Cách cắm API nằm trong [tài liệu database/API](CHATBOT-DATABASE-VA-API.md); không gửi key vào nhóm.

## 8. Ai đọc phần nào?

- **Trí:** [Chatbot, tìm tài liệu, quản lý nguồn và tra cứu cá nhân](TRI-CHATBOT.md).
- **Khánh:** [Học vụ, điểm danh, điểm số, bài tập/Quiz](KHANH-HOC-VU.md).
- **Việt:** [Cổng thông tin, thư viện, hồ sơ hành chính](VIET-CONG-THONG-TIN.md).
- **Kiệt:** [Tài khoản, phân quyền, Đoàn, báo cáo, vận hành](KIET-QUAN-TRI.md).
- Bảng chung và ranh giới sửa code: [phân công 4 thành viên](PHAN-CONG-4-THANH-VIEN.md).

## 9. Khi lỗi, gửi gì vào nhóm?

Gửi bước đang làm, phiên bản Java/Node/Python và khoảng 10 dòng cuối lỗi; che token/cookie/secret. Log nằm trong `.runtime/`. Port bận thì dùng Status/Stop cho phiên của dự án hoặc đổi cổng; không kill ngẫu nhiên tiến trình. Thiếu `vector` thường do giải nén sai bộ PostgreSQL/pgvector; thiếu `java`/`node` thường do PATH hoặc chưa mở terminal mới.

Mỗi người gửi code/tài liệu phần mình, không gửi `node_modules`, `.venv`, `.env`, uploads, database cá nhân hoặc model tải về. Nghiên cứu AI chờ dữ liệu được duyệt, không phải việc cần làm để demo web.
