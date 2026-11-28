# AGY-BE-M6 — Bộ kiểm thử API & phân quyền tự động, kiểm tra dữ liệu, phi chức năng, sao lưu/khôi phục, cài máy mới & hoàn thiện nghiệp vụ
Trạng thái: DONE
Nhánh / commit: agy-be/work @ 41dede8 (chuỗi commit: `501f99d` → `75d40f3` → `41dede8`, đã `git merge master` qua `ade9043`)

## Đã làm
- **Phần A — Bộ kiểm thử API, CRUD & phân quyền tự động (`infra/scripts/acceptance/run_api_rbac_matrix.py`)**:
  - Đăng nhập thật **14/14 vai trò** của KH4 mục 2 bằng tài khoản `demo_school_*` / `Demo@2026` (và `admin` kỹ thuật) trên `:8180` (`thptphanvanhon_codex`), chạy tự động cho **33 đối tượng** (`32` đối tượng KH4 mục 4.2 + `BC` Báo cáo/Audit): **260 ca ĐẠT (PASS) · 0 LỖI (FAIL) · 70 KAD (có lý do thiết kế từng ô)**. Toàn bộ dữ liệu tạo thử dùng tiền tố cô lập `kt_` / `KT-` và tự dọn sạch sau khi chạy.
  - **Dò ID tự động (`PQ-02`)**: chạy **8 lượt × 500 ID = 4.000 request HTTP thực tế** (`R-HS` và `R-PH` dò 500 hồ sơ học sinh, bảng điểm, học bạ, lịch sử thư viện, thống kê đề ôn tập, thẻ thư viện, lượt làm bài) → **0 bản ghi lộ lọt** (chỉ đọc đúng của mình / con đã xác minh `VERIFIED`, còn lại `403`).
  - **Cô lập Admin kỹ thuật (`PQ-04`) & Nhật ký kiểm toán (`PQ-06`)**: xác minh `admin` bị chặn `403` trên toàn bộ hồ sơ học tập, sổ điểm, học bạ, ngân hàng đề, câu hỏi Liên hệ và ẩn/hiện payload nhạy cảm nhóm `GRADING` trong truy vấn nhật ký; xác minh **10/10 hành động nhạy cảm** (`PROFILE_SENSITIVE_READ`, `TT22_SCORES_SAVED`, `SCORE_CHANGE_REQUESTED`, `SCORE_CHANGE_APPROVED`, `TRANSCRIPT_SIGNED`, `TRANSCRIPT_EXPORTED`, `LIBRARY_CARD_LOCK`, `USER_ROLE_UPDATE`, `PUBLIC_QUESTION_ANSWERED`, `EXTERNAL_NEWS_HIDDEN`) đều ghi dòng `audit_logs`.
- **Phần B — Kiểm tra dữ liệu & đối chiếu độc lập (`infra/scripts/acceptance/data-checks.sql` + `run_data_checks.py`)**:
  - Kết hợp `verify-demo-school.sql` (**`18/18` tiêu chí `DL-01..18` đều `true`**) với **7 cụm truy vấn đối chiếu độc lập (`QC-01..07`)**:
    - `QC-01` & `QC-02`: tính lại độc lập **`24.192` kết quả môn học kỳ** (`18.144` ĐTBmhk môn tính điểm + `6.048` môn nhận xét) và **`12.096` kết quả môn cả năm** (`9.072` ĐTBmcn môn tính điểm + `3.024` môn nhận xét) trực tiếp từ `scores` → **`0` sai lệch**, giữ nguyên `oneSubjectAdjustmentGap = 2` đúng nguyên văn Khoản 3 Điều 9 Thông tư 22/2021/TT-BGDĐT.
    - `QC-03`: `12` tổ hợp môn × 3 chuyên đề học tập → `0` sai cột `CĐ`, `0` sổ điểm môn riêng `CHUYEN_DE`.
    - `QC-05`: `696` tiết TKB thuộc 2 phiên bản đã công bố → **`0` trùng GV, `0` trùng lớp, `0` trùng phòng, `0` vi phạm cứng, `0` lệch định mức tiết CT 2018**, số tiết tối đa của GV trong ngày giảm từ `8` xuống **`6` tiết/ngày** nhờ ràng buộc mềm mới `TEACHER_MAX_PER_DAY`.
    - `QC-06`: `420` lượt mượn sách giấy → **`0` lệch `late_days`**, `0` thẻ trùng, `0` bản sách mượn kép, `0` dòng cache nội dung số; đồng thời kiểm tra **`0` điểm danh ở buổi họp tổ `SCHEDULED`** và **`6` buổi họp `DONE`/tổ** định kỳ 2 tuần/lần đúng Khoản 3 Điều 14 Thông tư 32/2020/TT-BGDĐT.
    - `QC-07`: `17.054` câu VNHSGE khớp nguồn 9 môn, `24.864` câu MCQ + `3.150` câu Đúng/Sai 4 ý chấm khớp đáp án (`0` lệch), `1.512` lượt làm bài khớp tổng điểm (`0` lệch), `0` bài ôn tập lọt vào `assessments`.
  - **Tính tái lập `DL-13`**: chạy `seed_demo_school.py --reset` 2 lần liên tiếp cho **cùng mã băm SHA-256 trên toàn bộ `51/51` bảng chuẩn**.
- **Phần C — Kiểm thử phi chức năng (`infra/scripts/acceptance/run_non_functional.py`)**:
  - **`NF-01` Hiệu năng trên bản build JAR**: đo đơn trang (trung vị / p95 đều `< 240 ms`: học bạ 3 năm `66,32 ms`, sổ điểm lớp 42 HS `20,31 ms`, tổng quan BGH `80,95 ms`, báo cáo học lực BGH `153,81 ms`, tra cứu sách `9,65 ms`, thống kê đề 42 HS `47,09 ms`). Chạy **tải đồng thời `50` người dùng ảo liên tục trong `120` giây** (đăng nhập + xem điểm + TKB + thư viện): tổng cộng **`18.457` request thành công (`153,81 req/s`)**, **`0` lỗi `5xx`**, trung vị **`15,94 ms`**, **`p95 = 51,09 ms`** (`< 2.000 ms`), `p99 = 122,48 ms`.
  - **`NF-02` Bảo mật**: POST thiếu CSRF → `403`; payload `<script>` trả JSON với `Content-Type: application/json` + `X-Content-Type-Options: nosniff`; chặn tải lên `.exe` (`400`), tệp giả mạo chữ ký PDF (`400`), tệp `26 MB` (`413`); đủ header bảo mật (`DENY`, `nosniff`, `no-store`); giới hạn tần suất `429` hoạt động trên cả `/api/v1/portal/questions/challenge` và `/api/v1/library/chat`; chặn SSRF (`169.254.169.254`, host lạ, cổng nội bộ → `400`); mã tra cứu hồ sơ 192-bit hex lưu băm SHA-256 trong DB (`0` bản rõ).
  - **`NF-03` Phiên đăng nhập**: đổi mật khẩu hoặc thu hồi vai trò làm phiên đang mở ở trình duyệt khác lập tức nhận `401 SESSION_INVALIDATED`.
  - **`NF-06` Nguồn ngoài gián đoạn**: giả lập mất kết nối nguồn tin và nguồn PDF bên thứ 3 → cổng thông tin vẫn trả `200` từ bản lưu (`cached = true`, `42` bài), đọc sách lỗi nguồn trả đúng `502` với thông báo tiếng Việt rõ ràng (*"Nguồn tài liệu PDF OpenStax đang gián đoạn hoặc trả sai định dạng."*), danh mục sách vẫn phản hồi `38,45 ms`, không treo luồng.
- **Phần D — Sao lưu / khôi phục, cài đặt máy mới không sửa tay & kiểm gói mã nguồn**:
  - **`NF-04` (`infra/scripts/backup.ps1` + `restore.ps1`)**: hỗ trợ `-Online`, xuất `database.dump` (`pg_dump -Fc`), thư mục `objects/` và `manifest.json` chứa SHA-256 số dòng từng bảng + SHA-256 từng tệp đính kèm; xử lý triệt để đường dẫn tiếng Việt Unicode trên Windows và mảng JSON PowerShell 5.1. Diễn tập khôi phục sang DB độc lập + khởi chạy backend trên `:18280`: khớp `100%` SHA-256 số dòng, đăng nhập `200`, đọc học bạ đủ `3` năm, tải lại tệp PDF khớp chính xác SHA-256 (`b7a019b295cc9bc5116501cdbe04f090c2936ed3dffb9087d0ce06780dc19654`).
  - **`NF-05` (`infra/scripts/setup-new-machine.ps1` + `README.md`)**: tự phát hiện PostgreSQL 17 / Mailpit, **luôn ghi `POSTGRES_DB` theo `-Database` vào `.env`** (kể cả khi `.env` đã được copy trước đó), **tự chạy `initdb.exe` (UTF-8, `--locale=C`, cổng `55432`, mật khẩu từ `.env`) khi chưa có `postgres17\data\PG_VERSION`**, tự tải bộ câu hỏi `VNHSGE` ra ngoài repo, chạy Flyway `V1–V35` + seed `demo_school` (hoặc khôi phục bằng `-FromBackup`) và kiểm tra đăng nhập thật. Đã diễn tập thực tế thành công cả **3 kịch bản** (Fresh Seed trên `.env` có sẵn, `-FromBackup`, và **khởi tạo cụm PostgreSQL mới tinh từ thư mục rỗng chưa có `PG_VERSION` trên cổng `55433`**).
  - **`TH-10` (`infra/scripts/acceptance/check_source_package.py`)**: kiểm `git archive HEAD` trên `2.254` tệp theo dõi → **`suspiciousCount = 0`, `passed = true`** (0 tệp `.sqlite`, `*-access.txt`, `resource-cache`, `.env`, `data/uploads`, `VNHSGE`, `dist/`).
- **Phần E — Phát hiện & sửa dứt điểm `14` lỗi backend/hạ tầng (`LOI-BE-01..14`) + đóng `LOI-TH10-01`**:
  - Đã ghi đầy đủ vào `evidence/AGY-BE-M6/LOI.md` kèm test tự động chặn tái diễn; toàn bộ góp ý pháp lý/nghiệp vụ (`AGY-BE-GY-01..04` và phần backend của `AGY-GY-01..05`) đã được cài đặt, kiểm thử và đối chiếu nguyên văn Thông tư 22/2021/TT-BGDĐT (Điều 9.3, Điều 12–14) & Thông tư 32/2020/TT-BGDĐT (Điều 14.3).

## File đã sửa / thêm
- **Công cụ nghiệm thu, sao lưu/khôi phục & cài máy mới (`infra/` & `README.md`)**:
  - `infra/scripts/acceptance/run_api_rbac_matrix.py` (mới)
  - `infra/scripts/acceptance/data-checks.sql` (mới)
  - `infra/scripts/acceptance/run_data_checks.py` (mới)
  - `infra/scripts/acceptance/run_non_functional.py` (mới)
  - `infra/scripts/acceptance/check_source_package.py` (mới)
  - `infra/scripts/acceptance/run_part_d_drills.ps1` (mới)
  - `infra/scripts/backup.ps1`, `infra/scripts/backup-common.ps1` (sửa lỗi mảng PowerShell 5.1 & đường dẫn Unicode)
  - `infra/scripts/restore.ps1` (mới)
  - `infra/scripts/setup-new-machine.ps1` (mới — tự `initdb`, đồng bộ `.env`, hỗ trợ cả seed mới & `-FromBackup`)
  - `README.md` (bổ sung mục hướng dẫn cài đặt tự động trên máy mới & sao lưu/khôi phục)
- **Backend Java & Seed (`backend/` & `infra/scripts/seed-demo-school/`)**:
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/portal/PortalModerationController.java` (mới — `LOI-BE-03`, `LOI-BE-04`)
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/library/DigitalLibraryController.java`, `DigitalLibraryCatalogImporter.java`, `PhysicalLibraryService.java` (`LOI-BE-01`, `LOI-BE-07`, `LOI-TH10-01`, `AGY-BE-GY-02`)
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/exambank/ExamBankService.java` (`LOI-BE-02`)
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/academic/controller/AcademicController.java`, `SubjectCombinationController.java`, `service/AcademicService.java`, `dto/AcademicYearDtos.java`, `dto/TermDtos.java` (`LOI-BE-05`, `LOI-BE-06`, `LOI-BE-12`)
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/organization/controller/DepartmentController.java`, `service/DepartmentService.java` (`LOI-BE-05`)
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/attendance/controller/AttendanceController.java`, `service/AttendanceService.java` (`LOI-BE-05`)
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/department/DepartmentWorkService.java` (`LOI-BE-10`)
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/grading/service/Tt22Calculator.java`, `Tt22GradingService.java`, `GradingRules.java`, `TranscriptHtmlRenderer.java`, `dto/Tt22GradingDtos.java` (`LOI-BE-11`)
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/timetable/TimetableSolver.java`, `TimetableService.java` (`AGY-BE-GY-02`)
  - `infra/scripts/import-library/import_digital_library.py` (`LOI-TH10-01`)
  - `infra/scripts/seed-demo-school/SeedM3Engine.java`, `seed_m4_generator.py`, `seed.sql`, `reset.sql`, `verify-demo-school.sql` (`LOI-BE-10`, `LOI-BE-13`, `AGY-BE-GY-02`)
- **Kiểm thử tự động Java (`backend/src/test/`)**:
  - `backend/src/test/java/vn/edu/thptphanvanhon/backend/modules/portal/PortalModerationIntegrationTest.java` (mới)
  - `backend/src/test/java/vn/edu/thptphanvanhon/backend/modules/grading/Tt22CalculatorTest.java`, `Tt22GradingIntegrationTest.java`
  - `backend/src/test/java/vn/edu/thptphanvanhon/backend/modules/department/DepartmentAndAffairsIntegrationTest.java`
  - `backend/src/test/java/vn/edu/thptphanvanhon/backend/modules/library/DigitalLibraryIntegrationTest.java`, `PhysicalLibraryIntegrationTest.java`

## Kiểm tra đã chạy (lệnh + kết quả thật)
- `.\mvnw.cmd package '-DliveIntegration=true'` (với `$env:SERVER_PORT='-1'`, `$env:MAVEN_ARGS='-Dmaven.compiler.proc=full'` trên `thptphanvanhon_codex_test`) → **`BUILD SUCCESS` · `69` bộ test · `314` tests run · `0` failures · `0` errors · `0` skipped** (`261,1s`, chi tiết tại `evidence/AGY-BE-M6/maven-live-summary.json`).
- `py -3.12 -I infra/scripts/acceptance/run_api_rbac_matrix.py --base-url http://127.0.0.1:8180 --out-dir docs/coordination/2026-11-27/evidence/AGY-BE-M6` → **`33` đối tượng × `14` vai trò: `260` PASS, `0` FAIL, `70` KAD; dò `4.000` ID `PQ-02` = PASS; `PQ-04` = PASS; `10/10` `audit_logs` `PQ-06` = PASS**.
- `py -3.12 -I infra/scripts/acceptance/run_non_functional.py --base-url http://127.0.0.1:8180 --out docs/coordination/2026-11-27/evidence/AGY-BE-M6/nf-results.json` → **`overallPassed = true`** (`NF-01`: `18.457` request / `50` user × `120s`, `0` lỗi 5xx, `p95 = 51,09 ms`; `NF-02 = true`; `NF-03 = true`; `NF-06 = true`).
- `py -3.12 -I infra/scripts/seed-demo-school/seed_demo_school.py --reset --database thptphanvanhon_codex` (chạy 2 lần liên tiếp) + `py -3.12 -I infra/scripts/acceptance/run_data_checks.py --database thptphanvanhon_codex --out docs/coordination/2026-11-27/evidence/AGY-BE-M6/data-checks.json` → **`DL-13` khớp SHA-256 trên `51/51` bảng · `allDlPassed = true` (`18/18`) · `allIndependentQcPassed = true` (`QC-01..07`)**.
- `powershell.exe -NoProfile -ExecutionPolicy Bypass -File infra/scripts/acceptance/run_part_d_drills.ps1 -EvidenceDir docs/coordination/2026-11-27/evidence/AGY-BE-M6 -BaseUrl http://127.0.0.1:8180` → **`NF_04_passed = true` · `NF_05_passed = true` (cả 3 kịch bản gồm cụm PG mới tinh tự `initdb` trên cổng `55433` và đồng bộ `POSTGRES_DB` trong `.env`) · `TH_10_passed = true`**.
- `py -3.12 -I infra/scripts/acceptance/check_source_package.py --out docs/coordination/2026-11-27/evidence/AGY-BE-M6/th-10-source-package.json` (trên commit cuối `41dede8`) → **`totalTrackedFiles = 2254`, `suspiciousCount = 0`, `passed = true`**.

## Tiêu chí trong phiếu
- [x] **Phần A — Bộ kiểm thử API & phân quyền tự động (14 vai trò × 33 đối tượng, dò 500 ID `PQ-02`, cô lập admin `PQ-04`, kiểm toán `PQ-06`, cô lập dữ liệu `kt_`/`KT-`)** (bằng chứng: `evidence/AGY-BE-M6/api-matrix.md`, `evidence/AGY-BE-M6/api/*.json`)
- [x] **Phần B — Kiểm tra dữ liệu `DL-01..18` + truy vấn độc lập `QC-01..07` + tái lập SHA-256 `DL-13`** (bằng chứng: `evidence/AGY-BE-M6/data-checks.json`)
- [x] **Phần C — Phi chức năng `NF-01` (đơn trang + 50 người dùng đồng thời 2 phút), `NF-02` (bảo mật), `NF-03` (thu hồi phiên), `NF-06` (nguồn ngoài gián đoạn)** (bằng chứng: `evidence/AGY-BE-M6/nf-results.json`)
- [x] **Phần D — Sao lưu/khôi phục `NF-04`, cài máy mới không sửa tay `NF-05` (tự `initdb`, đồng bộ `.env`, tải VNHSGE, hỗ trợ `-FromBackup`), kiểm gói source `TH-10` (`0` file nghi vấn)** (bằng chứng: `evidence/AGY-BE-M6/nf-04-backup-restore.json`, `evidence/AGY-BE-M6/nf-05-setup-new-machine.json`, `evidence/AGY-BE-M6/th-10-source-package.json`)
- [x] **Phần E & F — Ghi nhận & sửa toàn bộ 14 lỗi (`LOI-BE-01..14`) + `LOI-TH10-01`, `mvnw test -DliveIntegration=true` đạt `314/314`, chạy lại trọn bộ A–D ra kết quả sạch** (bằng chứng: `evidence/AGY-BE-M6/LOI.md`, `evidence/AGY-BE-M6/maven-live-summary.json`)

## Việc còn lại / rủi ro / câu hỏi
- Không còn mục chặn. Sau khi Claude gộp `agy-be/work` (`41dede8`) vào `master`, cần biên dịch lại backend trên bản chính `:8080` và chạy lại `py -3.12 -I infra/scripts/seed-demo-school/seed_demo_school.py --reset` trên `thptphanvanhon_demo` để bản chính nhận dữ liệu mới nhất (6 buổi họp tổ `DONE` định kỳ 2 tuần/lần + `0` điểm danh ở buổi `SCHEDULED` theo TT32 Điều 14.3, hạn trả SGK cuối năm học `2027-05-31`, và TKB giảm trần tiết dạy GV xuống 6 tiết/ngày).
- `AGY-BE` tiếp tục thực hiện kiểm tra chéo (`docs/acceptance/2026-11-28/KIEM-TRA-CHEO-AGY-BE.md`) và trực liên tục qua lịch quét hộp thư 2 phút/lần đến khi hoàn tất nghiệm thu 100%.
