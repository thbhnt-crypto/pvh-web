# AGY-BE-M3 — Tiếp quản CODEX-M3: điểm TT22, học bạ, thời khóa biểu (backend) + dữ liệu 3 năm
Trạng thái: DONE
Nhánh / commit: agy-be/work @ a8e0b16

## Đã làm
- **Phần B — Migration an toàn & tương thích ngược (`714a03a`):**
  - Hoàn thiện `V28__tt22_grading_and_transcripts.sql` và `V29__curriculum_and_subject_combinations.sql` để chạy an toàn trên cả schema trắng lẫn database đã có dữ liệu điểm cũ V1–V27 (`ORAL`/`QUIZ15`/`TEST1` chuyển sang `TX`, giữ nguyên `legacy_assessment_type`, đánh `ordinal` tuần tự, gán `attempt = 1`, điền lùi `gradebooks`).
  - Cập nhật các entity JPA (`Assessment`, `Score`, `ScoreChangeRequest`, `Subject`, `ClassEntity`, `Gradebook`, `GradebookId`), `GradeService`, `GradeController` (`@Deprecated` cho API điểm cũ) và `ReportService` để giữ tương thích cho `GradesPage`/`ReportsPage` hiện tại, đồng thời kiểm tra khóa sổ từ `gradebooks`.
  - Viết `V28LegacyUpgradeIntegrationTest` tạo dữ liệu điểm cũ trên schema V1–V27 rồi nâng cấp Flyway lên V30 và kiểm chứng không mất dữ liệu.
- **Phần C — Bộ tính TT22, sổ điểm, thi bù, rèn luyện, học bạ 3 năm & ký duyệt (`4f519f8`):**
  - Triển khai đầy đủ hợp đồng `contracts/GRADING-API.md` (bao gồm cả phần bổ sung ngày 28/11/2026 bắt buộc trả `txScores`, `gkScore`, `ckScore` trong `subjects[].terms[]` của `/results` và `/transcript`, và hiển thị đủ cột trên bản xuất HTML A4 `/transcript/export`).
  - Hỗ trợ khởi tạo cột điểm theo số tiết/năm (`≤35 → 2`, `36–70 → 3`, `>70 → 4`), nhập/sửa điểm có kiểm tra xung đột `version` (`409`), thi bù lần 2 (`attempt = 2`) cho bài định kỳ vắng có phép/không phép, môn nhận xét (`DAT`/`CHUA_DAT`), khóa/mở/công bố sổ điểm, luồng yêu cầu sửa điểm sau khóa có minh chứng (`page` 1-based).
  - Tự động tính và lưu vào `subject_term_results`, `subject_year_results`, `student_term_results`, `student_year_results` theo ngưỡng từ bảng `grading_rules`; GVCN chốt rèn luyện và nhận xét lớp mình; Hiệu trưởng ký học bạ (`transcript_signoffs`); khi điểm thay đổi hợp lệ sau khi đã ký thì tự động tăng `revision`, chuyển trạng thái `NEEDS_RESIGN` và ghi `audit_logs`.
  - Phân quyền chặt theo KH1 mục 2.3: GVBM chỉ sửa lớp-môn được phân công, GVCN chốt rèn luyện lớp chủ nhiệm, HS/PH chỉ xem được điểm/kết quả đã công bố của bản thân/con mình.
- **Phần D — Thuật toán xếp thời khóa biểu & API quản lý/công bố (`15b2266`):**
  - Triển khai đầy đủ 13 endpoint theo `contracts/TIMETABLE-API.md`: khung tiết, đồng bộ/cập nhật yêu cầu xếp từ `teaching_assignments` + số tiết CT 2018, giờ bận GV, ràng buộc mềm, sinh TKB tự động (`TimetableSolver` có `seed` tái lập và `baseVersionId` giữ tiết `is_locked`, tự báo vi phạm khi yêu cầu mới xung đột với tiết khóa), chỉnh tay khóa tiết kèm kiểm trùng tức thời (`409` khi trùng GV/lớp/phòng/giờ bận), gửi duyệt/duyệt/công bố và xem `/api/v1/timetable/me` cho GV/HS/PH.
- **Phần E — Mở rộng seed dữ liệu 3 năm & mật khẩu demo chung (`c8e7547`):**
  - Mở rộng `infra/scripts/seed-demo-school/` (`SeedM3Engine.java`, `seed_demo_school.py`, `seed.sql`, `reset.sql`, `guard.sql`, `verify-demo-school.sql`, `README.md`) cho 3 năm học (`2024–2025`, `2025–2026`, `2026–2027`):
    - 16 phòng học/chức năng, 4 tổ hợp môn CT 2018 (`DS-KHTN-1..2`, `DS-KHXH-1..2`), `student_subject_choices`, 936 phân công giảng dạy (13 môn × 29 tiết/tuần/lớp).
    - `198.558` dòng điểm đủ cột TX/GK/CK theo số tiết, ~3% bài định kỳ vắng (phần lớn có phép và đã thi bù L2, một phần không phép tính `0.0`), `18.144` bản ghi chuyên cần + đơn xin phép đủ trạng thái (`PENDING`/`APPROVED`/`REJECTED`).
    - Toàn bộ `39.312` dòng `subject_term_results`, `19.656` dòng `subject_year_results`, `3.024` dòng `student_term_results`, `1.512` dòng `student_year_results` được tính bằng chính `Tt22Calculator`; 2 năm học cũ đã ký học bạ (`SIGNED`, `1.344` bản ghi `transcript_signoffs`).
    - Thời khóa biểu HK1 & HK2 năm `2026–2027` (`696` tiết = 348 tiết/kỳ) sinh trực tiếp bằng `TimetableSolver`, đạt 0 vi phạm cứng.
    - Hỗ trợ biến môi trường `DEMO_SCHOOL_PASSWORD` (mặc định `Demo@2026`) băm BCrypt cho toàn bộ tài khoản `demo_school_*` và loại trừ `password_hash` khỏi tổng kiểm `DL-13`. Giữ nguyên `guard.sql` chỉ nhận DB `thptphanvanhon_codex` hoặc hậu tố `_demo`.

## File đã sửa / thêm
- Migration & học vụ / báo cáo:
  - `backend/src/main/resources/db/migration/V28__tt22_grading_and_transcripts.sql`
  - `backend/src/main/resources/db/migration/V29__curriculum_and_subject_combinations.sql`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/academic/entity/Subject.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/academic/entity/ClassEntity.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/academic/service/AcademicService.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/reporting/service/ReportService.java`
- Module `grading` (TT22 + tương thích ngược):
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/grading/entity/Assessment.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/grading/entity/Score.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/grading/entity/ScoreChangeRequest.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/grading/entity/Gradebook.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/grading/entity/GradebookId.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/grading/repository/AssessmentRepository.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/grading/repository/ScoreRepository.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/grading/repository/GradebookRepository.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/grading/dto/GradeDtos.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/grading/dto/Tt22GradingDtos.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/grading/service/GradeChangeCallbacks.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/grading/service/GradeService.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/grading/service/TranscriptHtmlRenderer.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/grading/service/Tt22GradingService.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/grading/controller/GradeController.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/grading/controller/Tt22GradingController.java`
- Module `timetable`:
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/timetable/TimetableDtos.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/timetable/TimetableService.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/timetable/TimetableController.java`
- Script dữ liệu 3 năm (`seed-demo-school`):
  - `infra/scripts/seed-demo-school/SeedM3Engine.java`
  - `infra/scripts/seed-demo-school/seed_demo_school.py`
  - `infra/scripts/seed-demo-school/seed.sql`
  - `infra/scripts/seed-demo-school/reset.sql`
  - `infra/scripts/seed-demo-school/guard.sql`
  - `infra/scripts/seed-demo-school/verify-demo-school.sql`
  - `infra/scripts/seed-demo-school/README.md`
- Kiểm thử tích hợp mới:
  - `backend/src/test/java/vn/edu/thptphanvanhon/backend/modules/grading/V28LegacyUpgradeIntegrationTest.java`
  - `backend/src/test/java/vn/edu/thptphanvanhon/backend/modules/grading/Tt22GradingIntegrationTest.java`
  - `backend/src/test/java/vn/edu/thptphanvanhon/backend/modules/timetable/TimetableIntegrationTest.java`

## Kiểm tra đã chạy (lệnh + kết quả thật)
- `.\mvnw.cmd test "-DliveIntegration=true"` (với `Import-NativeEnv .\.env`, `$env:MAVEN_ARGS='-Dmaven.compiler.proc=full'`, `$env:SERVER_PORT='-1'` trên `thptphanvanhon_codex_test`) → **62 bộ test, 304 ca chạy, 0 lỗi (Failures=0, Errors=0, Skipped=0), thời gian 438,67 giây**.
- `py -3.12 -I infra/scripts/seed-demo-school/seed_demo_school.py --reset` & `py -3.12 -I infra/scripts/seed-demo-school/seed_demo_school.py --verify` chạy **2 lượt liên tiếp** trên `thptphanvanhon_codex` → cả 2 lượt ra `504 học sinh đang học, 336 đã tốt nghiệp, 52 cán bộ, 252 tài khoản phụ huynh, 198558 dòng điểm, 696 tiết TKB`; 11 kiểm tra `DL-01..09, 12, 13` đều `true`; **SHA-256 của toàn bộ 29 tập bảng khớp 100% giữa lượt 1 và lượt 2**.
- Đo hiệu năng trực tiếp qua HTTP trên cổng `8180` với DB `thptphanvanhon_codex` đầy đủ `198.558` dòng điểm (5 mẫu/API):
  - Đăng nhập bằng `DEMO_SCHOOL_PASSWORD` (`Demo@2026`) cho HS (`demo_school_student_0337`), Giáo vụ (`demo_school_staff_0046`), Hiệu trưởng (`demo_school_staff_0043`) → `200 OK`.
  - Sổ điểm 1 lớp (`12A1` môn Toán, 42 HS × 6 cột): trung vị **85,99 ms**, tối đa **491,93 ms** (< 2.000 ms).
  - Bảng tổng kết lớp `12A1`: trung vị **63,30 ms**, tối đa **203,28 ms** (< 2.000 ms).
  - Học bạ 3 năm của 1 HS khối 12 (đủ `txScores/gkScore/ckScore`, 2 năm cũ `SIGNED`, năm hiện tại `UNSIGNED`): trung vị **86,27 ms**, tối đa **155,45 ms** (< 2.000 ms).
  - Xuất bản in học bạ HTML A4 (`/transcript/export`, 25.523 byte): trung vị **101,62 ms**, tối đa **239,33 ms** (< 2.000 ms).
  - Chạy xếp TKB trực tiếp qua `POST /api/v1/timetable/generate` trên dữ liệu thật: **531,01 ms** (< 60.000 ms), sinh đủ **352 tiết** (348 tiết `demo-school` + 4 tiết `DemoDataSeeder`), **0 vi phạm cứng**.

## Tiêu chí trong phiếu
- [x] Phần B–F hoàn thành và commit trên `agy-be/work`; V28–V30 chạy sạch trên DB trắng và DB có điểm cũ; toàn bộ 304 test (cũ + mới) đều qua (bằng chứng: `evidence/AGY-BE-M3/maven-live-test.log`, `evidence/AGY-BE-M3/tinh-tay-va-nang-cap-v28.md`).
- [x] API khớp `contracts/GRADING-API.md` (gồm cả phần bổ sung `txScores/gkScore/ckScore` ngày 28/11) và `contracts/TIMETABLE-API.md`.
- [x] Seed 2 lần cho cùng SHA-256 trên 29 bảng; `DL-01..09, 12, 13` đều `true` (bằng chứng: `evidence/AGY-BE-M3/verify-run-1.json`, `evidence/AGY-BE-M3/verify-run-2.json`).
- [x] TKB 0 vi phạm cứng trên dữ liệu 12 lớp thật; sổ điểm 1 lớp và học bạ 3 năm 1 HS đều < 2 giây (bằng chứng: `evidence/AGY-BE-M3/perf-and-live-tkb.json`).
- [x] Báo cáo `reports/AGY-BE-M3-REPORT.md` và nhắn hộp thư `--agy-be--claude--xong-agy-be-m3.md`.

## Việc còn lại / rủi ro / câu hỏi
- **Đề xuất thêm vào `.env.example` (file dùng chung do Claude giữ):**
  ```dotenv
  # Mật khẩu demo chung cho các tài khoản tổng hợp demo_school_* khi chạy seed-demo-school
  DEMO_SCHOOL_PASSWORD=Demo@2026
  ```
- **Sau khi Claude gộp `AGY-BE-M3` vào `master`:** chạy lại backend bản chính để Flyway nâng cấp `thptphanvanhon_demo` từ V27 → V30, sau đó chạy `py -3.12 -I infra/scripts/seed-demo-school/seed_demo_school.py --reset` và `--verify` để nạp đủ điểm 3 năm + học bạ + TKB lên cổng `8080`.
- Trên cổng `8180` (`thptphanvanhon_codex`), tiến trình backend jar của `AGY-BE` đang chạy sẵn với dữ liệu 3 năm sạch để AGY hoặc Claude có thể đối chiếu trực tiếp nếu cần.
