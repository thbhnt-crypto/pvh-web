# AGY-BE-M5 — Đợt 5 backend: ngân hàng đề (V35), nhập VNHSGE (17.054 câu), làm bài/chấm tự động & tự luận, thống kê và cấu hình 3 môn chuyên đề từng tổ hợp
Trạng thái: DONE
Nhánh / commit: agy-be/work @ 94f907e (các commit tính năng: `d1df583`, `fc5ab92`, `7a1914e`; đã merge `master` `7cb13c2`)

## Đã làm
- **Phần A — Hợp đồng API (`contracts/EXAMBANK-API.md`):**
  - Đã ban hành và gửi thông báo hộp thư tới `AGY` và `Claude` (`20261128-061500--agy-be--agy--hop-dong-m5.md`, `20261128-061505--agy-be--claude--hop-dong-m5.md`) trước khi triển khai, quy định đầy đủ API câu hỏi, nhập/xuất mẫu file (`.xlsx`, `.csv`, `.gift`, `.moodle.xml`), tạo đề chọn tay hoặc sinh tự động theo ma trận `NB/TH/VD/VDC` có `seed`, chia sẻ tổ & tổ trưởng duyệt, giao đề cho lớp, làm bài tính giờ phía server, chấm tự động + chấm tự luận, thống kê phổ điểm/tỉ lệ đúng/tiến độ ôn tập HS và cấu hình 3 môn chuyên đề của từng tổ hợp (`/api/v1/academic/subject-combinations`).
- **Phần B — Migration `V35` + Nhập idempotent `VNHSGE` + Đọc file câu hỏi thuần JDK 21 (`d1df583`):**
  - `V35__exam_bank_and_study_topics.sql`: tạo đầy đủ 7 bảng ngân hàng đề đúng KH2 (`qb_questions`, `qb_options`, `qb_exams`, `qb_exam_questions`, `qb_exam_assignments`, `qb_attempts`, `qb_attempt_answers`) kèm partial unique index `(source, source_ref)` và bảng cấu hình `subject_combination_study_topics(combination_id, subject_id, ordinal CHECK 1..3)`.
  - `VnhsgeCatalogImporter` (tự động nạp idempotent khi khởi động nếu bảng chưa đủ dữ liệu, điều khiển qua `app.exambank.auto-import-on-startup`) và script độc lập `infra/scripts/import-vnhsge/import_vnhsge.py`: đọc 406 tệp JSON gốc của `VNHSGE`, xử lý toàn bộ trường hợp biên (tệp Văn dùng khóa `"Gọi ý trả lời"`, 13 câu thiếu `Choice` trích xuất từ `Explanation` hoặc chuyển `DRAFT`), nạp khớp **100% số câu từng môn với nguồn (`17.054` câu / 9 môn, `NHD-01`)**, gắn `grade = 12`, `difficulty = NULL` (không bịa dữ liệu không có ở nguồn).
  - `QuestionFileImporter` (thuần JDK 21 `ZipInputStream`/`ZipOutputStream` + `DocumentBuilder` chống XXE, không thêm thư viện vào `pom.xml`): đọc & xuất mẫu `.xlsx` OOXML chuẩn, `.csv`, Moodle `.gift` và Moodle `.xml` cho cả 4 dạng `MCQ`, `TRUE_FALSE_4`, `SHORT_ANSWER`, `ESSAY`; kèm bộ 4 tệp mẫu tại `infra/scripts/import-vnhsge/samples/`.
- **Phần C & Phần D + Sửa QC đợt 4 backend (`fc5ab92`):**
  - `ExamGradingEngine`: chấm tự động chính xác `MCQ` (100% / 0%), `TRUE_FALSE_4` đúng quy tắc đề tốt nghiệp THPT mới từ 2025 (**đúng 1/2/3/4 ý đạt `10%` / `25%` / `50%` / `100%` điểm câu**), `SHORT_ANSWER` (chuẩn hóa khoảng trắng, chữ thường, dấu phẩy/chấm thập phân `-2,5 == -2.50`, nhiều đáp án phân tách `|`), và tách riêng `ESSAY` chờ giáo viên chấm điểm + nhận xét (`NHD-04`).
  - `ExamBankService` & `ExamBankController`:
    - Tạo đề chọn tay, tải tệp đề PDF/DOCX qua `FileStorageService`, hoặc sinh đề ngẫu nhiên tái lập theo `seed` từ ma trận `(type × difficulty × topic × count)`.
    - Chia sẻ câu hỏi/đề vào tổ chuyên môn (`SHARED`) → chỉ **Tổ trưởng / Tổ phó của đúng tổ đó** (hoặc BGH) mới duyệt được (`APPROVED`/`REJECT`, tổ khác bị chặn `403`, `NHD-03`); cập nhật `GET /api/v1/departments/{deptId}/report` trả đúng `sharedExamsCount`.
    - Giao đề cho lớp (`open_at`, `close_at`, `max_attempts`, `shuffle_questions`, `shuffle_options`): chặn `403` học sinh lớp khác, chặn `409` ngoài khung giờ mở hoặc vượt `max_attempts`.
    - Làm bài tính giờ phía server: khi đang `IN_PROGRESS` ẩn tuyệt đối `answerKey`, `isCorrect`, `explanation` và chặn xem ảnh lời giải (`NH-08`); khi quá `expires_at` tự động chốt nộp bài với đáp án đã lưu tạm trước đó và bỏ qua đáp án gửi trễ (`NH-07`); không cho sửa sau nộp (`409`).
    - Điểm ôn tập chỉ lưu tại `qb_attempts` / `qb_attempt_answers`, **tuyệt đối không ghi vào `assessments` / `scores` chính thức** (`NHD-06`).
    - Thống kê (`NHD-05`): phổ điểm 10 khoảng (`0–1` .. `9–10`), trung bình/trung vị/min/max/tỉ lệ đạt, tỉ lệ đúng từng câu khớp dữ liệu bài làm; tiến độ ôn tập từng HS (số đề đã làm, ĐTB quy thang 10 theo môn, danh sách chủ đề yếu `< 60%`); chặn `403` đối với `admin` kỹ thuật (`PQ-04`).
  - **Sửa QC đợt 4 (chọn 3 môn có cụm chuyên đề của từng tổ hợp):** bổ sung `SubjectCombinationController` (`/api/v1/academic/subject-combinations`, `PUT /{id}/study-topics`) và cập nhật `Tt22GradingService.loadStudyTopicSubjectsForClass` đọc trực tiếp 3 môn cấu hình từ `subject_combination_study_topics` thay vì xếp chữ cái `ORDER BY subject_id LIMIT 3`.
- **Phần E — Mở rộng `seed-demo-school` & kiểm chứng `DL-17`, `DL-18` (`7a1914e`):**
  - Cập nhật `COMBINATIONS` và `SeedM3Engine.java` dùng đúng 3 môn chuyên đề hợp lý theo kế hoạch giáo dục CT 2018:
    - `DS-KHTN-1` (`10A1–12A1`): `TOAN – LY – HOA`
    - `DS-KHTN-2` (`10A2–12A2`): `TOAN – LY – HOA`
    - `DS-KHXH-1` (`10A3–12A3`): `VAN – DIA – GDCD`
    - `DS-KHXH-2` (`10A4–12A4`): `VAN – SU – DIA` (đã khắc phục triệt để việc `10A4` trước đây ra `DIA, GDCD, LY` theo chữ cái).
  - Thêm `seed_m5_generator.py`, cập nhật `guard.sql` (yêu cầu Flyway `V35`), `reset.sql` (dọn sạch toàn bộ FK tới `ds_old_users`/`ds_old_classes` trong các bảng `qb_*` theo lưu ý của Claude, giữ nguyên `17.054` câu `VNHSGE`), `seed.sql` và `verify-demo-school.sql` (`51` tập bảng SHA-256 + `DL-01..18`): sinh **80** câu hỏi GV phân loại `NB/TH/VD/VDC` đủ 4 dạng, **32** đề GV trải đều các tổ đủ 3 trạng thái (`APPROVED`, `SHARED`, `DRAFT`; trong đó `DS-EXAM-001` có **40 câu** giao cho khối 12), và **1.512** lượt làm bài của 168 HS khối 12 mô phỏng theo năng lực học tập (`1.428` lượt `GRADED` + `84` lượt tự luận `SUBMITTED` chờ GV chấm).

## Nguồn dữ liệu VNHSGE, giấy phép, số câu từng môn & dung lượng lưu trữ
- **Địa chỉ nguồn:** `https://github.com/Xdao85/VNHSGE` (lưu cục bộ ngoài repo tại `C:\pvh-native\datasets\vnhsge`, **0 tệp dữ liệu gốc đưa vào git**).
- **Giấy phép & trích dẫn học thuật:** công bố phục vụ nghiên cứu khoa học / giáo dục kèm trích dẫn bài báo gốc:
  > *Dao, X.-Q., Le, N.-B.-C., Phan, X.-D., Ngo, B.-B., & Vo, T.-D. (2023). VNHSGE: Vietnamese High School Graduation Examination Dataset for Large Language Models. arXiv:2305.12199.*
  Hệ thống hiển thị rõ `sourceCitation` này trên giao diện/API cho mọi câu hỏi `source = 'VNHSGE'`.
- **Số câu từng môn đã nạp (tổng cộng `17.054` câu / 406 tệp JSON — khớp 100% với tệp nguồn và bảng công bố của VNHSGE):**
  | Mã môn hệ thống | Thư mục nguồn VNHSGE | Số câu nguồn | Số câu trong `qb_questions` |
  |---|---|---:|---:|
  | `TOAN` | `Mathematics` | 2.550 | **2.550** |
  | `ANH` | `English` | 2.500 | **2.500** |
  | `LY` | `Physics` | 2.000 | **2.000** |
  | `SU` | `History` | 2.000 | **2.000** |
  | `DIA` | `Geography` | 2.000 | **2.000** |
  | `GDCD` | `CivicEducation` | 1.997 | **1.997** |
  | `SINH` | `Biology` | 1.990 | **1.990** |
  | `HOA` | `Chemistry` | 1.987 | **1.987** |
  | `VAN` | `Literature` (tự luận) | 30 | **30** |
  | **Tổng cộng** | **9 môn** | **17.054** | **17.054** |
- **Chiến lược lưu ảnh câu hỏi & tổng dung lượng (`evidence/AGY-BE-M5/vnhsge-db-and-image-size.json`):**
  - Trong bộ dữ liệu gốc ngoài repo (`Dataset/VNHSGE-V/Word format`), có **1.061 tệp hình minh họa** (`.png`/`.jpg`/`.gif`) được tham chiếu bởi **1.058 câu hỏi**, tổng dung lượng đĩa của ảnh gốc là **`29.799.974` byte (`28,42 MiB`)** (cùng 406 tệp JSON `16,07 MiB`).
  - Theo tinh thần **Quyết định số 8 KH1 (không làm phình máy chủ / thư mục upload)**, hệ thống **không chép/nhân bản bất kỳ tệp ảnh VNHSGE nào vào `data/uploads` hay `stored_files` (`0 byte` nhân bản, `stored_files_vnhsge_count = 0`)**: CSDL chỉ lưu đường dẫn tương đối trong cột JSONB `question_image_refs` / `answer_image_refs`, và backend stream trực tiếp tệp ảnh từ `EXAMBANK_VNHSGE_DIR` qua `GET /api/v1/exambank/questions/{id}/media/{slot}` (có kiểm tra quyền đăng nhập & chặn xem ảnh lời giải khi đang làm bài). Tệp ảnh đính kèm câu hỏi mới do GV tự tải lên vẫn đi qua `FileStorageService` sẵn có.
  - Dung lượng các bảng PostgreSQL V35 sau khi nạp đủ `17.054` câu VNHSGE + `80` câu GV + `32` đề + `1.512` lượt làm bài (`29.946` câu trả lời): `qb_questions = 15,88 MiB`, `qb_options = 11,16 MiB`, `qb_exams = 144 KiB`, `qb_attempts = 888 KiB`, `qb_attempt_answers = 5,89 MiB`.

## File đã sửa / thêm
- Hợp đồng điều phối (`pvh-web/docs/coordination/2026-11-27/`):
  - `contracts/EXAMBANK-API.md`
- Migration & cấu hình (`agents/agy-be/`):
  - `backend/src/main/resources/db/migration/V35__exam_bank_and_study_topics.sql`
  - `backend/src/main/resources/application.yml`
  - `backend/src/test/resources/application-test.yml`
- Phân hệ Ngân hàng đề, Tổ hợp chuyên đề, Điểm TT22 & Báo cáo tổ:
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/exambank/VnhsgeCatalogImporter.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/exambank/QuestionFileImporter.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/exambank/ExamBankDtos.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/exambank/ExamGradingEngine.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/exambank/ExamBankService.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/exambank/ExamBankController.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/academic/controller/SubjectCombinationController.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/grading/service/Tt22GradingService.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/department/DepartmentWorkService.java`
- Script nhập VNHSGE, file mẫu & mở rộng `seed-demo-school`:
  - `infra/scripts/import-vnhsge/import_vnhsge.py`, `README.md`, `samples/sample-questions.xlsx`, `samples/sample-questions.csv`, `samples/sample-questions.gift`, `samples/sample-questions.moodle.xml`
  - `infra/scripts/seed-demo-school/seed_m5_generator.py`, `seed_demo_school.py`, `SeedM3Engine.java`, `guard.sql`, `reset.sql`, `seed.sql`, `verify-demo-school.sql`, `README.md`
- Kiểm thử đơn vị & tích hợp:
  - `backend/src/test/java/vn/edu/thptphanvanhon/backend/modules/exambank/ExamGradingEngineTest.java`
  - `backend/src/test/java/vn/edu/thptphanvanhon/backend/modules/exambank/ExamBankIntegrationTest.java`

## Kiểm tra đã chạy (lệnh + kết quả thật)
- `.\mvnw.cmd test "-DliveIntegration=true"` (`Import-NativeEnv .\.env`, `$env:MAVEN_ARGS='-Dmaven.compiler.proc=full'`, `$env:SERVER_PORT='-1'` trên `thptphanvanhon_codex_test`) → **68 bộ test, 312 ca chạy, 312 đạt, 0 lỗi (`Failures=0, Errors=0, Skipped=0`), thời gian 04:01 phút** (`evidence/AGY-BE-M5/maven-live-summary.json`, `maven-live-test.log`).
  - Trong đó `ExamGradingEngineTest` và `ExamBankIntegrationTest` kiểm chứng trực tiếp: nạp idempotent `17.054` câu VNHSGE khớp 9 môn 100%, stream ảnh câu hỏi VNHSGE (`0` dòng sinh thêm trong `stored_files`), nhập file `.xlsx` / `.gift` / `.moodle.xml`, khóa lạc quan `409`, tạo đề theo ma trận `seed`, chia sẻ tổ → tổ trưởng tổ khác `403` → tổ trưởng đúng tổ duyệt `200` + `sharedExamsCount >= 1`, giao đề lớp `12A1` → HS `12A2` bị chặn `403`, ẩn đáp án khi `IN_PROGRESS` (`NH-08`), chấm tự động `MCQ` + `TRUE_FALSE_4` (`10%/25%/50%/100%`) + `SHORT_ANSWER` (`"9,0"`), chặn sửa sau nộp `409`, GV chấm tự luận, hết giờ tự động nộp (`NH-07`), vượt `max_attempts` `409`, thống kê đề & tiến độ HS, chặn `admin` kỹ thuật `403`, bảng `scores`/`assessments` chính thức giữ nguyên không đổi (`NHD-06`), và sổ điểm `VAN` có cột `CĐ` trong khi `LY` không có cột `CĐ` theo cấu hình `VAN–SU–DIA`.
- `py -3.12 -I infra/scripts/seed-demo-school/seed_demo_school.py --reset` & `--verify` chạy **2 lượt liên tiếp** trên `thptphanvanhon_codex` → cả 2 lượt ra `504 học sinh đang học, 336 đã tốt nghiệp, 52 cán bộ, 252 tài khoản phụ huynh, 142477 dòng điểm, 696 tiết TKB, 300 đầu sách giấy (1000 bản), 562 thẻ thư viện, 420 lượt mượn sách giấy, 600 lượt mượn sách số, 17054 câu VNHSGE, 32 đề GV, 1512 lượt làm bài`; **18/18 kiểm tra `DL-01..18` đều `true`**; **SHA-256 của toàn bộ 51 tập bảng khớp 100% giữa lượt 1 và lượt 2** (`evidence/AGY-BE-M5/verify-run-1.json`, `verify-run-2.json`, `seed-determinism-summary.json`).
- Đo hiệu năng trực tiếp qua HTTP trên cổng `8180` với dữ liệu đầy đủ (`evidence/AGY-BE-M5/perf-m5.json`, yêu cầu `< 2.000 ms`):
  - Tạo đề 40 câu theo ma trận (`POST /api/v1/exambank/exams/generate`): **`118,41 ms`**.
  - Giao đề cho lớp (`POST /api/v1/exambank/exams/{id}/assignments`): **`46,40 ms`**.
  - Bắt đầu lượt làm bài 40 câu (`POST /api/v1/exambank/assignments/{id}/attempts`): **`36,36 ms`**.
  - Nộp bài + chấm tự động 40 câu (`POST /api/v1/exambank/attempts/{id}/submit`): **`57,44 ms`**.
  - Thống kê đề **40 câu × 42 HS** lớp `12A1` (`GET /api/v1/exambank/exams/{id}/statistics?classId=...`): **`24,63 ms`** (toàn khối **40 câu × 168 HS**: **`31,21 ms`**).

## Tiêu chí trong phiếu
- [x] Phần A: Hợp đồng `contracts/EXAMBANK-API.md` hoàn chỉnh và gửi trước cho AGY + Claude.
- [x] Phần B: V35 đúng KH2; nhập idempotent `17.054` câu VNHSGE khớp 100% số câu 9 môn với nguồn (`NHD-01`); stream ảnh nhẹ 0 byte nhân bản; đọc/xuất mẫu `.xlsx`, `.csv`, `.gift`, `.moodle.xml` kèm tệp mẫu trong `infra/scripts/import-vnhsge/samples/`.
- [x] Phần C: Tạo đề chọn tay / theo ma trận có `seed` / tải tệp đề; chia sẻ tổ & tổ trưởng đúng tổ duyệt (`NHD-03`) + cập nhật báo cáo tổ (`sharedExamsCount`); giao đề lớp; làm bài tính giờ phía server, hết giờ tự nộp (`NH-07`), ẩn đáp án khi làm (`NH-08`); chấm tự động `MCQ`, `TRUE_FALSE_4` (`10/25/50/100%`), `SHORT_ANSWER` + GV chấm `ESSAY` (`NHD-04`); điểm ôn tập không ghi vào `assessments/scores` (`NHD-06`).
- [x] Phần D: Thống kê phổ điểm, tỉ lệ đúng từng câu (`NHD-05`), tiến độ ôn tập & chủ đề yếu của từng HS.
- [x] Phần E: Seed 32 đề GV + 1.512 lượt làm bài theo năng lực HS (có tự luận đã chấm & chờ chấm) + cấu hình 3 môn chuyên đề hợp lý từng tổ hợp trong `subject_combination_study_topics` (sửa triệt để QC đợt 4); đạt `DL-01..18`, trùng SHA-256 trên 51 bảng.
- [x] Phần F: `312/312` test live tích hợp xanh; hiệu năng tạo đề ma trận, nộp + chấm, thống kê 40 câu × 42 HS đều `< 120 ms` (vượt xa ngưỡng `< 2 giây`).

## Việc còn lại / cấu hình đề xuất cho Claude
- **Đề xuất cập nhật `.env.example` (do Claude giữ):**
  ```dotenv
  # Ngân hàng đề & bộ câu hỏi học thuật VNHSGE (AGY-BE-M5)
  EXAMBANK_VNHSGE_DIR=C:/pvh-native/datasets/vnhsge
  EXAMBANK_AUTO_IMPORT_ON_STARTUP=true
  ```
- Dịch vụ backend M5 trên cổng `8180` (`thptphanvanhon_codex` ở `V35` đã nạp sạch dữ liệu chuẩn `DL-01..18`) đang chạy ổn định, sẵn sàng cho `Claude` review/gộp vào `master` và `AGY` kiểm thử tích hợp giao diện `AGY-M5`.
