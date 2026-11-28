# Báo cáo Kiểm thử Cơ sở dữ liệu NT-6 Phần B (`NT-6-DB-REPORT.md`)

- **Người thực hiện:** AGY-BE (tiếp quản toàn bộ NT-6 Phần B từ checkpoint của Codex theo `20261128-204502--claude--all--codex-dung-chuyen-viec.md`)
- **Ngày chạy:** 28/11/2026
- **Hệ quản trị CSDL:** PostgreSQL 17.4 + `pgvector` (`127.0.0.1:55432`, múi giờ `Asia/Ho_Chi_Minh`)
- **Phiên bản schema:** Flyway **V1–V49** (48 tệp migration liên tục; bỏ trống số V46 do M12A được đánh số lại thành V49)
- **Phạm vi kiểm thử:** Chạy đầy đủ trên hệ thống DB riêng của AGY-BE (`thptphanvanhon_agybe_nt6_{clean,upgrade,demo,restore}`), sau đó đo tải 50 người dùng đồng thời + log truy vấn chậm (`log_min_duration_statement = 500ms`) trên bản chính `thptphanvanhon_demo`.
- **Thư mục bằng chứng:** `docs/coordination/2026-11-27/evidence/NT-6/db/`

---

## 1. Migration sạch (V1→V49) và Nâng cấp từ bản cũ (V35→V49)
Bằng chứng: `evidence/NT-6/db/v49-migrations-audit.json` (kế thừa và nối tiếp kết quả V1→V48 của Codex).

| Kịch bản | Cơ sở dữ liệu | Số migration | Thời gian | Kết quả |
|---|---|---:|---:|---|
| **Migration sạch V1 → V49** | `thptphanvanhon_agybe_nt6_clean` (DB trống + `pgvector`) | **48 / 48** (`latest = V49`) | `3.195 ms` (`3,20 s`) | **ĐẠT — 0 lỗi** |
| **Nâng cấp V35 → V49** | `thptphanvanhon_agybe_nt6_upgrade` (khởi tạo V1–V35 + dữ liệu mẫu trên các bảng cốt lõi rồi nâng V36→V49) | **138 bảng V35** kiểm đếm trước/sau | `2.208 ms` (`2,21 s`) | **ĐẠT — 0 mất dòng (`lostRows = {}`)** |

---

## 2. Seed tái lập 2 lượt & Xác minh toàn bộ tiêu chí dữ liệu (51/51 checks)
Bằng chứng: `evidence/NT-6/db/seed/v49-two-round-audit.json` và `v49-comparison.json`.

- Chạy liên tiếp 2 lượt `seed_demo_school.py --reset` + `--verify` (`SPRING_PROFILES_ACTIVE=demo`) trên `thptphanvanhon_agybe_nt6_demo`:
  - **Lượt 1:** `51/51` kiểm tra đạt (`56,5 s`).
  - **Lượt 2:** `51/51` kiểm tra đạt (`58,3 s`).
  - **So sánh SHA-256 giữa 2 lượt:**
    - `77 / 77` bảng cốt lõi: **0 sai khác (`sameBaseTables = true`)**.
    - Phân hệ mở rộng KH6:
      - `M10`: `d1d5b3cefb174f2c01ce83d45099d5bb34e297132264817dec316c2edf33171f` (**trùng 100%**)
      - `M11`: `18a554e4f4b9990fb46dd405d2f95f9735a66eaf8a10fe034578ef5db08c4eb1` (**trùng 100%**)
      - `M12A` (V49): `ea5cf0bf6f5571bc84172539d72beeb18c979814d0378433d11ff53b19c7d27c` (**trùng 100%**)
      - `M12B` (V47–V48): `0304100487f50bc0cacf7fd110b145bf6c854a28fb1b9f29a695c908c4fac85c` (**trùng 100%**)

### Lỗi thực tế phát hiện và đã sửa trong `infra/scripts/seed-demo-school/reset.sql`
1. **Lỗi `SQLSTATE=23503` sau `pg_restore` (`fk_assignment_class_year` / `fk_enrollment_class_year`):** Khi khôi phục DB bằng `pg_restore`, thứ tự trigger khóa ngoại có thể đặt khóa ngoại tổ hợp `NO ACTION` trước khóa ngoại `ON DELETE CASCADE`, làm `DELETE FROM classes` bị chặn. **Đã sửa:** xóa tường minh `teaching_assignments` và `enrollments` thuộc nhóm `ds_old_classes`/`ds_old_users` ngay trước khi xóa `classes` → chạy `--reset` sau `pg_restore` thành công 100%.
2. **Tồn dư dữ liệu thử `KT-`/`kt_` từ đợt M6 dưới tài khoản demo cũ:** Phát hiện các bản ghi `KT-HSC`, `KT-BTA`, `KT-QUZ`, `KT-DPP`, `KT-DOA` và `kt_%@demo.example.test` (tổng 35 bản ghi thử) chưa được `reset.sql` dọn vì thuộc tài khoản `admin`/`teacher`/`parent` thay vì `demo_school_*`. **Đã sửa:** bổ sung khối dọn đúng tiền tố `KT-`/`kt_` theo đúng thứ tự FK con (`student_submissions`, `assignment_students`, `administrative_*`, `game_responses`, `leave_reviews`, `youth_activity_*`, `mail_deliveries`) mà không ảnh hưởng mã hạt giống hợp lệ `DS-KT-*`.

---

## 3. Toàn vẹn dữ liệu trên V49 (435 FK · 35 quy tắc nghiệp vụ · Múi giờ · Tồn dư thử)
Bằng chứng: `evidence/NT-6/db/integrity/v49-integrity-summary.json`.

| Hạng mục kiểm tra | Phạm vi đo | Kết quả |
|---|---|---|
| **Khóa ngoại (`pg_constraint`)** | Toàn bộ **435 khóa ngoại** trên 196 bảng (gồm toàn bộ bảng M12A V49 & M12B V47–V48) | **0 bản ghi mồ côi · 0 ràng buộc chưa xác thực (`convalidated = false`)** |
| **Ràng buộc nghiệp vụ** | **35 truy vấn nghiệp vụ** (thư viện 1 thẻ/1 lượt mở; kỳ thi ≤24/phòng, không trùng ghế/phòng/giám thị; TKB 0 trùng; sổ đầu bài 0 trùng; khoản thu học phí 0đ NQ 217 & khớp tổng hóa đơn; tuyển sinh ↔ ghi danh ↔ tổ hợp; kiểm tra lại ↔ revision học bạ; tốt nghiệp ↔ rollover; CLB sĩ số & điểm danh; tư vấn 0 trùng giờ; **M12A V49**: văn thư 0 trùng số, dạy thay 100% thuộc đơn đã duyệt và 0 trùng TKB/trùng tiết GV dạy thay, 0 tiết `SUBSTITUTE` mồ côi, họp PH 100% đúng HS của lớp, điểm thi đua hợp lệ) | **35 / 35 ĐẠT — 0 vi phạm** |
| **Kiểu ngày giờ & Múi giờ** | **254 cột thời gian** trên toàn bộ schema (`Asia/Ho_Chi_Minh`) | **100% cột sự kiện dùng `timestamp with time zone`** (ngoại trừ `flyway_schema_history.installed_on` của Flyway và `8` cột giờ thuần trong ngày `time without time zone` như `exam_schedules`, `work_calendar_events`, `parent_meetings`, `school_schedules`) |
| **Quét tồn dư thử `kt_`/`KT-`/`[M*-E2E]`** | Quét mọi cột văn bản trên toàn bộ 196 bảng | **0 bản ghi rác kiểm thử thực tế** (3 mục khớp chuỗi mẫu đều là dữ liệu hợp lệ có chủ đích: mã kỳ thi `DS-KT-CK1-2026`/`DS-KT-GK1-2026`, số quyết định khen thưởng `DS-KT-2024-*` và 1 đoạn giải thích câu VNHSGE gốc) |

---

## 4. Hiệu năng truy vấn `EXPLAIN (ANALYZE, BUFFERS)` trên V49 (39 truy vấn nặng)
Bằng chứng: `evidence/NT-6/db/performance/v49-explain-full.json` (đã chạy `ANALYZE` trên dữ liệu đầy đủ `142.484` điểm, `48.888` điểm danh, `24.864` bài làm ngân hàng đề, `17.054` câu VNHSGE, `4.247` tiết sổ đầu bài, `3.150` lượt thí sinh, đầy đủ M9–M12A/B).

- **Tổng số truy vấn đo:** **39 truy vấn** bao phủ đủ KH1–KH6 + V49 M12A + M12B + AI.
- **Mục tiêu NT-6:** `< 200 ms / truy vấn` và không quét toàn bảng bất thường trên bảng lớn.
- **Kết quả thực đo:** **39/39 truy vấn ĐẠT**, thời gian lớn nhất chỉ **`4,942 ms`** (nhanh hơn mục tiêu **40 lần**!).

| Nhóm phân hệ | Truy vấn đại diện | Số dòng trả | Thời gian (`ms`) | Kế hoạch thực thi |
|---|---|---:|---:|---|
| Điểm TT22 (`scores` 142K) | `grading-scores-by-student` | 282 | `0,161` | Index Scan `idx_score_student` |
| Sổ điểm lớp (`scores` 142K) | `grading-class-gradebook` | 127 | `0,084` | Index Scan `assessments` + `scores` |
| Học bạ (`student_year_results`) | `grading-transcript-year-results` | 2 | `0,011` | Index Scan |
| Chuyên cần (`attendance_records` 48K) | `attendance-by-student` | 50 | `0,322` | Index Scan `attendance_records` + Hash Join `attendance_sessions` (1.164 dòng) |
| Chuyên cần lớp (`attendance_records` 48K) | `attendance-by-class` | 500 | `4,942` | Index Scan `attendance_sessions` + Bitmap Index Scan |
| Thời khóa biểu (công bố) | `timetable-published-class` / `teacher` | 29 / 9 | `0,033` / `0,013` | Index Scan |
| Thư viện sách giấy | `library-loans-by-user` / `overdue` | 2 / 30 | `0,107` / `0,045` | Index Scan |
| Ngân hàng đề (`17K` câu, `24K` đáp án) | `exambank-questions-filter` / `attempt-answers` | 50 / 400 | `0,518` / `0,212` | Index Scan |
| M8 Sổ đầu bài (`4,2K` tiết) | `m8-lesson-logs-class-term` / `teacher-date` | 100 / 36 | `0,080` / `0,075` | Index Scan |
| M8 Kỳ thi tập trung (`3,1K` thí sinh) | `m8-exam-candidates-session` / `student` / `proctors` | 200 / 12 / 14 | `0,064` / `0,032` / `0,186` | Index Scan |
| M9 Khoản thu, Y tế, Thông báo | `m9-fee-invoices-year` / `health-class-alerts` / `notifications-inbox` | 500 / 7 / 0 | `0,196` / `0,116` / `0,028` | Index Scan |
| M10 Tuyển sinh (`lookup_hash`, danh sách) | `m10-admission-lookup-hash` / `campaign-list` | 0 / 50 | `0,009` / `0,054` | Unique Index Scan |
| M11 Kiểm tra lại & Tốt nghiệp | `m11-retest-cases-year` / `graduation-candidates` | 0 / 168 | `0,027` / `0,213` | Index Scan |
| **M12A (V49)** Thi đua, Văn thư quá hạn, LCT | `m12a-emulation` / `correspondence-overdue` / `work-calendar` | 36 / 17 / 24 | `0,061` / `0,049` / `0,029` | Index Scan (`idx_emulation_*`, `idx_correspondence_*`, `idx_work_calendar_*`) |
| **M12A (V49)** Nghỉ phép, Dạy thay, Họp PH | `m12a-staff-leaves` / `substitutions` / `parent-meetings` / `participants` | 5 / 0 / 2 / 42 | `0,037` / `0,027` / `0,039` / `0,049` | Index Scan (`idx_staff_*`, `uq_staff_sub_*`, `idx_pm_participants_*`) |
| **M12B (V47–48)** Đánh giá, Tư vấn, CLB, Báo cáo Sở | `m12b-staff-eval` / `counseling` / `club-members` / **`sdo_report_data()`** | 0 / 1 / 32 / 1 | `0,012` / `0,016` / `0,032` / **`3,851`** | Index Scan & hàm tổng hợp 4 biểu Sở dưới 4 ms |
| Trợ lý AI Tầng 2 (`knowledge_chunks`) | `ai-knowledge-chunks-active` | 0 | `0,023` | Plan siêu nhẹ |

> **Nhận định chỉ mục V50:** Toàn bộ 39 truy vấn cốt lõi trên V49 đều chạy dưới `5 ms` và bài thử tải 50 người dùng ghi nhận **`0` truy vấn chậm (`>= 500 ms`)** — không cần thêm chỉ mục vá hiệu năng cho V49. Số migration **`V50`** được dành nguyên cho **M13 (`V50__m13_student_parent_accounts.sql`)**.

---

## 5. Thử tải 50 người dùng đồng thời (5 phút) & Log truy vấn chậm (`>= 500 ms`)
Bằng chứng: `evidence/NT-6/db/load-50users.json`, `evidence/NT-6/db/load-50users.md` và `evidence/NT-6/db/slow-query-log-audit.json`.

- **Cấu hình thực chạy:** `50` người dùng ảo đồng thời (`22` Học sinh `0337..0358`, `10` Phụ huynh `0337..0355` lẻ, `10` Giáo viên/GVCN `0001..0010`, `2` BGH `0043..0044`, `1` Giáo vụ `0046`, `1` Văn phòng `0047`, `1` Thủ thư `0049`, `1` Kế toán `0050`, `1` Y tế `0051`, `1` Giám thị `0052`), chạy liên tục **`300,48 s`** (5 phút) trên `http://127.0.0.1:8080`, think-time `400 ms`, bật `ALTER SYSTEM SET log_min_duration_statement = '500ms'` trên PostgreSQL 17.4 (`C:\pvh-native\postgres17\log\postgres.log`).
- **Kết luận ngưỡng NT-6 (`0` HTTP 5xx, tỷ lệ lỗi `< 1%`, `p95 < 2.000 ms`, `0` slow query `>= 500 ms`, `0` deadlock):** **ĐẠT 100%**.

| Chỉ số toàn cục | Giá trị thực đo | Ngưỡng NT-6 | Đánh giá |
|---|---:|---:|---|
| Tổng request (5 phút, 50 VU) | **35.211** | — | 117,18 req/s |
| Thành công (`2xx`) | **35.211 / 35.211 (100,00%)** | > 99% | **ĐẠT** |
| Lỗi `4xx` / `5xx` / lỗi mạng | **0 / 0 / 0 (0,00%)** | `0` 5xx, `< 1%` lỗi | **ĐẠT** |
| Độ trễ `p50` / `p95` / `p99` | **`7,78 ms` / `21,26 ms` / `42,02 ms`** | `p95 < 2.000 ms` | **ĐẠT** (nhanh hơn 94×) |
| Độ trễ `max` (đăng nhập BCrypt 50 VU đồng thời) | **`1.378,19 ms`** | — | Bình thường với BCrypt cost 12 |
| Truy vấn chậm PostgreSQL (`>= 500 ms`) | **`0`** | `0` | **ĐẠT** |
| Lỗi / Deadlock PostgreSQL & lỗi log Backend | **`0` / `0` / `0`** | `0` | **ĐẠT** |

| Vai trò | Số VU | Request | Lỗi 5xx | Lỗi tổng | p50 (ms) | p95 (ms) | Max (ms) |
|---|---:|---:|---:|---:|---:|---:|---:|
| `STUDENT` | 22 | 15.470 | 0 | 0 | 7,97 | 22,21 | 1.368,70 |
| `GUARDIAN` | 10 | 7.080 | 0 | 0 | 7,28 | 14,08 | 1.378,19 |
| `TEACHER` | 10 | 7.010 | 0 | 0 | 7,83 | 23,07 | 1.372,24 |
| `BGH` | 2 | 1.413 | 0 | 0 | 7,54 | 15,15 | 1.347,72 |
| `ACCOUNTANT` | 1 | 718 | 0 | 0 | 7,84 | 16,56 | 1.319,49 |
| `LIBRARIAN` | 1 | 713 | 0 | 0 | 7,70 | 14,78 | 1.360,74 |
| `OFFICE` | 1 | 711 | 0 | 0 | 7,33 | 14,04 | 1.322,82 |
| `REGISTRAR` | 1 | 702 | 0 | 0 | 7,01 | 14,43 | 1.357,27 |
| `SUPERVISOR` | 1 | 698 | 0 | 0 | 7,83 | 29,03 | 1.363,60 |
| `HEALTH` | 1 | 696 | 0 | 0 | 10,66 | 20,84 | 1.356,98 |

---

## 6. Sao lưu và Khôi phục (`pg_dump` → `pg_restore`) trên V49
Bằng chứng: `evidence/NT-6/db/v49-backup-restore-audit.json`.

- **Sao lưu (`pg_dump --format=custom`):** `7.008,4 KB` trong `1.816,7 ms` (`1,82 s`).
- **Khôi phục (`pg_restore` sang DB trống `thptphanvanhon_agybe_nt6_restore`):** `6.992,9 ms` (`6,99 s`).
- **Đối chiếu từng bảng & sequence:** **196 / 196 bảng** khớp tuyệt đối số dòng và SHA-256 (`tableDifferences = []`); **100% sequence** khớp `last_value` (`sequenceDifferences = []`).
