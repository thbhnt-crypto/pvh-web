# Kế hoạch 2 — Thiết kế cơ sở dữ liệu "trường thật"

Cập nhật 27/11/2026. Bản xem trước để duyệt, **chưa tạo migration**.
Chức năng, phân quyền, giao diện, lộ trình nằm ở **[Kế hoạch 1 — Thiết kế hệ thống](KE-HOACH-1-THIET-KE-HE-THONG.md)**.

## 1. Nguyên tắc

1. **Không sửa V1–V23** (Flyway kiểm checksum). Mọi thay đổi là migration mới **V24 → V35**, đánh theo **thứ tự làm** (Flyway chỉ chạy migration có số lớn hơn số đã chạy): V24 giai đoạn 0b; V25 giai đoạn 1; V26–V27 giai đoạn 2; V28–V30 giai đoạn 3; V31–V32 giai đoạn 5; V33–V34 giai đoạn 6; V35 giai đoạn 7. Nếu đổi thứ tự giai đoạn thì đánh số lại trước khi tạo file.
2. Ưu tiên `ALTER TABLE ... ADD COLUMN` và bảng mới; giữ bảng cũ để phần đang chạy không vỡ. Dữ liệu cũ được ánh xạ sang cấu trúc mới ngay trong migration.
3. Mọi bảng nghiệp vụ có `created_at`, `updated_at`, `version` (khóa lạc quan); thao tác ghi đi qua `audit_logs`.
4. Trạng thái dùng `VARCHAR + CHECK` như code hiện tại (không dùng kiểu ENUM của PostgreSQL), để thêm giá trị không phải tạo lại kiểu.
5. **Xóa mềm** (`deleted_at`) cho dữ liệu có lịch sử tham chiếu: sách, đề, câu hỏi, hồ sơ.
6. Dữ liệu nhạy cảm (CCCD, chính sách, sức khỏe) để ở cột/bảng riêng, chỉ API có quyền mới đọc.
7. **Nguồn có sẵn dùng được ngay thì ưu tiên; không có thì tự tạo** (mục 5).

---

## 2. Bảng đã có và cách xử lý

| Nhóm | Bảng hiện có | Xử lý |
|---|---|---|
| Danh tính | `users, roles, permissions, role_permissions, user_role_scopes` | Giữ; thêm vai trò/quyền (V25) |
| Tổ chức | `departments, department_members, public_leadership_profiles, teacher_workload_targets` | Giữ; tách lại tổ, thêm `HEAD/DEPUTY` (V25, V32) |
| Học vụ | `academic_years, terms, classes, enrollments, subjects, teaching_assignments, students, guardians, guardian_student_links` | Giữ; mở rộng `students`, `subjects`, `classes` (V26, V29) |
| Điểm | `assessments, scores, score_change_requests, school_schedules` | Đổi sang TT22 (V28); `school_schedules` giữ cho báo giảng/giáo án/coi thi |
| Chuyên cần | `attendance_sessions/records/changes, leave_requests/reviews` | Giữ nguyên |
| Học tập | `class_assignments, student_submissions, teacher_comments, question_bank, game_*` | Giữ; Quiz có thể lấy câu từ `qb_questions` |
| Đoàn, thi đua | `youth_*, honor_periods/nominees, school_achievements` | Giữ |
| Cổng thông tin | `content_*, documents*, borrowing_requests, administrative_*` | `content_posts` giữ cho **bài trường tự đăng**; tin lấy tự động làm bảng riêng (V24). `documents` giữ cho tài liệu nội bộ; sách số của thư viện làm bảng riêng (V33), sách giấy V34 |
| Hệ thống | `audit_logs, outbox_events, notifications, mail_deliveries, stored_files, knowledge_*, public_rate_limits, site_daily_statistics` | Giữ; hỏi đáp công khai dùng lại `public_rate_limits` để chống spam |

### 2.1 Dữ liệu SQLite trong `phan-van-hon-local`

| File | Bảng | Số dòng (27/11) | Xử lý |
|---|---|---|---|
| `web-chinh/.local/questions.sqlite` | `questions` | 0 | Thay bằng `public_questions` (V24) |
| | `question_challenges` | 2 (mã chống spam đã hết hạn) | Thay bằng `public_question_challenges` (V24), không chuyển dữ liệu |
| | `library_users/sessions/attempts/loans` | 0 | Bỏ (thư viện Worker cũ, không dùng) |
| `thu-vien-so/data/library.sqlite` | `users, sessions, attempts, recovery_codes` | 0 tài khoản | **Bỏ**, dùng tài khoản trường (`users`) |
| | `loans` | 0 | Thay bằng `lib_digital_loans` (V33) |
| | `visits` | (thống kê lượt xem) | Gộp vào `site_daily_statistics` |
| | `library_settings` | cấu hình liên hệ | Chuyển vào `lib_settings` (V33) |
| Các file JSON (`catalog.json`, `gdl-full-catalog.json`, `textbook-metadata/*`, `thpt-resources.json`…) | — | 190 sách GDL, SGK lớp 10–12, học liệu OpenStax | Script nhập vào bảng V33 |

Vì không có tài khoản hay phiếu mượn nào, **chuyển sang PostgreSQL không mất dữ liệu người dùng**. File SQLite cũ giữ nguyên để đối chiếu, không đóng gói.

---

## 3. Migration mới

Ký hiệu: **PK** khóa chính, **FK** khóa ngoại, **UQ** duy nhất.

### V24 — Trang chính: tin tự động, hỏi đáp (giai đoạn 0b)

| Bảng | Cột chính | Ghi chú |
|---|---|---|
| `news_sources` | `key` PK (`schoolNews`, `cityDocuments`, `youth`…)`, name, url, kind[RSS/HTML], parser_key, enabled, refresh_seconds, last_checked_at, last_success_at, last_status[OK/FAILED], last_error, failure_count` | 14 nguồn hiện có của trang chính + 3 nguồn của thư viện; `refresh_seconds` mặc định 180 (trang chính) và 600 (thư viện) như bản cũ |
| `news_sections` | `key` PK (`news, documents, video, unions, awareness, legal, prevention, admissions, invitations, culture`)`, title, portal_path` (ví dụ `/tin-tuc-su-kien/c/99750`)`, filter_rule` | 10 chuyên mục, ánh xạ đúng `supplementedSections` của bản cũ |
| `news_section_sources` | `section_key, source_key, ordinal` | Một chuyên mục gộp nhiều nguồn |
| `external_news_items` | `id, source_key FK, external_url UQ, title, summary, published_at, listed_date_text, cover_url, cover_source, document_type, document_number, topic, first_seen_at, last_seen_at, hidden, hidden_by, hidden_reason` | Tin lấy về; **trùng link thì cập nhật, không tạo mới**; quản trị có thể ẩn tin sai |
| `news_sync_runs` | `id, source_key, started_at, finished_at, status, items_found, items_new, error` | Nhật ký mỗi lần lấy tin, để biết nguồn nào đang hỏng |
| `public_questions` | `id, created_at, full_name, address, email, phone, subject, content, status[NEW/ANSWERED/SPAM], answered_by, answer, answered_at, client_ip_hash` | Hộp hỏi đáp ở trang Liên hệ; dữ liệu cá nhân chỉ văn phòng/BGH xem |
| `public_question_challenges` | `token` PK`, answer_hash, expires_at` | Mã chống spam một lần, như bản cũ |

- Bài trường tự đăng vẫn ở `content_posts` (có duyệt). API `/api/home`, `/api/category` gộp `content_posts` đã công bố + `external_news_items`, trả **đúng định dạng JSON cũ**.
- Ảnh bìa tin luôn lấy từ bài gốc (`cover_url`), không thay bằng ảnh trang trí.
- Nguồn lỗi: giữ tin cũ, đánh dấu `cached=true` trong JSON như bản cũ.

### V25 — Vai trò, quyền, phạm vi
- `roles` thêm: `hieu_truong`, `pho_hieu_truong`, `to_truong`, `to_pho`, `ke_toan`, `y_te`.
- `permissions` thêm: `STAFF_PROFILE_READ/WRITE`, `TRANSCRIPT_READ/SIGN`, `CONDUCT_WRITE`, `REWARD_DISCIPLINE_WRITE`, `TIMETABLE_GENERATE/PUBLISH`, `DEPT_PLAN_WRITE/APPROVE`, `LIBRARY_CIRCULATION`, `LIBRARY_CARD_MANAGE`, `EXAM_BANK_WRITE/APPROVE`, `HEALTH_RECORD_READ/WRITE`.
- `user_role_scopes.scope_type` cho phép thêm `GRADE`, `SELF`, `DOMAIN` (mảng của PHT).
- `department_members.role_in_dept`: `HEAD`, `DEPUTY`, `MEMBER`.

### V26 — Hồ sơ học sinh
**`students` thêm cột**

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `moet_student_id` | VARCHAR(20) UQ | Mã định danh HS trên CSDL ngành (giả lập) |
| `last_name`, `middle_name`, `first_name` | VARCHAR(64) | Tách họ tên để sắp xếp theo tên |
| `religion`, `nationality` | VARCHAR(32) | Mặc định "Không", "Việt Nam" |
| `hometown` | VARCHAR(200) | Quê quán |
| `permanent_address`, `current_address` | VARCHAR(300) | Thường trú, tạm trú (dạng xã/phường – tỉnh/thành) |
| `phone`, `personal_email` | VARCHAR | |
| `photo_file_id` | UUID FK `stored_files` | Ảnh thẻ |
| `previous_school` | VARCHAR(200) | Trường THCS |
| `admission_year_score`, `admission_method` | NUMERIC(5,2), VARCHAR(32) | Điểm, hình thức tuyển sinh 10 |
| `health_insurance_no` | VARCHAR(20) | Số BHYT (nhạy cảm) |
| `youth_union_joined_at` | DATE | Ngày vào Đoàn |
| `policy_flags` | VARCHAR(200) | Diện chính sách: con thương binh, hộ nghèo, khuyết tật… (nhạy cảm) |
| `status` | VARCHAR(16) CHECK | `STUDYING/RESERVED/TRANSFERRED_OUT/DROPPED/GRADUATED` |

**`student_family_members`**: `id` PK · `student_id` FK · `relation[FATHER/MOTHER/GUARDIAN/OTHER]` · `full_name` · `birth_year` · `occupation` · `workplace` · `phone` · `email` · `is_primary_contact` · `guardian_user_id` FK NULL (có tài khoản PH thì liên kết).

**`student_status_history`**: `id` PK · `student_id` FK · `from_status` · `to_status` · `from_class_id` · `to_class_id` · `effective_date` · `decision_no` · `reason` · `actor_id`.

### V27 — Hồ sơ cán bộ, giáo viên, BGH
**`staff_profiles`** (`user_id` PK/FK `users`)

| Cột | Ghi chú |
|---|---|
| `staff_code` UQ | Mã cán bộ |
| `last_name, middle_name, first_name, gender, date_of_birth` | |
| `identity_number` | CCCD (nhạy cảm) |
| `ethnicity, religion, hometown, permanent_address, current_address, phone` | |
| `position` | `HIEU_TRUONG/PHO_HIEU_TRUONG/TO_TRUONG/TO_PHO/GIAO_VIEN/NHAN_VIEN` |
| `department_id` FK, `main_subject_id` FK | Tổ và môn dạy chính |
| `degree`, `major`, `training_institution` | Cử nhân/Thạc sĩ/Tiến sĩ, chuyên ngành, nơi đào tạo |
| `professional_rank` | Hạng chức danh GV THPT: `HANG_I/HANG_II/HANG_III` |
| `political_theory` | Sơ cấp/Trung cấp/Cao cấp |
| `party_joined_at`, `joined_sector_at`, `joined_school_at` | |
| `foreign_language_cert`, `it_cert` | |
| `employment_type` | `BIEN_CHE/HOP_DONG` |
| `photo_file_id` | |

**`staff_work_history`**: `user_id` · `from_date` · `to_date` · `unit` · `position` · `notes`.
**`staff_rewards`**: `user_id` · `year` · `title` (Chiến sĩ thi đua, Lao động tiên tiến…) · `level` · `decision_no`.

### V28 — Điểm theo Thông tư 22
**`subjects` thêm**: `evaluation_mode[SCORE/COMMENT]` · `periods_per_year` · `periods_per_week` · `is_compulsory` · `subject_group`.

**`assessments`**:
- `assessment_type` thêm giá trị `TX`; migration ánh xạ `ORAL/QUIZ15/TEST1 → TX`, giữ `MIDTERM`, `FINAL`.
- Thêm `ordinal` (TX1..TX4), `scheduled_date`.

**`scores`**:
- Thêm `attempt SMALLINT DEFAULT 1 CHECK (attempt IN (1,2))` (2 = thi bù), `absence_type[NONE/EXCUSED/UNEXCUSED]`, `comment_value[DAT/CHUA_DAT]` (môn nhận xét), `entered_by`, `entered_at`.
- `value` cho phép NULL khi vắng hoặc môn nhận xét.
- UQ đổi thành `(assessment_id, student_id, attempt)`.

**Bảng kết quả** (hệ thống tính, khóa khi chốt sổ):

| Bảng | Cột chính |
|---|---|
| `subject_term_results` | `student_id, subject_id, term_id, avg_score, comment_value, is_complete, locked_at` · UQ `(student, subject, term)` |
| `subject_year_results` | `student_id, subject_id, academic_year_id, avg_score, comment_value` |
| `student_term_results` | `student_id, term_id, class_id, learning_result[TOT/KHA/DAT/CHUA_DAT], conduct_result[TOT/KHA/DAT/CHUA_DAT], excused_absences, unexcused_absences, homeroom_comment, title[HS_XUAT_SAC/HS_GIOI], rank_in_class, locked_at` |
| `student_year_results` | như trên theo `academic_year_id` + `promotion_status[LEN_LOP/REN_LUYEN_HE/KIEM_TRA_LAI/O_LAI]` |
| `transcript_signoffs` | `student_id, academic_year_id, signed_by, signed_at, revision` |
| `grading_rules` | `rule_key, value_json, effective_from` (ngưỡng xếp loại TT22, chỉnh được) |

### V29 — Môn học CT 2018 và tổ hợp
- Bổ sung môn: **HĐTN-HN, Nội dung GD địa phương, Âm nhạc, Mĩ thuật, Chuyên đề học tập**; đổi tên đúng CT 2018 (Ngoại ngữ 1, GD kinh tế và pháp luật…).
- `subject_combinations`: `id, code, name, academic_year_id`.
- `subject_combination_items`: `combination_id, subject_id`.
- `classes` thêm `combination_id`, `session[MORNING/AFTERNOON]`, `room_id`.
- `student_subject_choices`: `student_id, academic_year_id, combination_id`.

### V30 — Thời khóa biểu (hệ thống tự xếp)

| Bảng | Cột chính | Vai trò |
|---|---|---|
| `rooms` | `id, code, name, type[CLASSROOM/LAB/GYM/LIBRARY], capacity` | Phòng học, phòng bộ môn |
| `timetable_periods` | `session[MORNING/AFTERNOON], period_no, start_time, end_time` | Khung tiết (tiết 1–5 sáng/chiều) |
| `timetable_requirements` | `term_id, class_id, subject_id, teacher_id, periods_per_week, prefer_double, room_type` | Đầu vào: lấy từ `teaching_assignments` + số tiết CT 2018 |
| `teacher_unavailability` | `teacher_id, term_id, day_of_week, session, period_no, reason` | Giờ GV bận |
| `timetable_constraints` | `term_id, constraint_key, params_json, is_hard, weight` | Chào cờ, sinh hoạt lớp, tối đa tiết/buổi… |
| `timetable_versions` | `id, term_id, name, status[DRAFT/APPROVED/PUBLISHED/ARCHIVED], generated_at, generator_seed, violation_count, approved_by, published_at` | Phiên bản TKB |
| `timetable_entries` | `version_id, class_id, day_of_week, session, period_no, subject_id, teacher_id, room_id, is_locked` · UQ `(version, class, day, session, period)` và `(version, teacher, day, session, period)` | Kết quả xếp; `is_locked` = tiết chỉnh tay, xếp lại không đè |
| `timetable_violations` | `version_id, constraint_key, severity, detail_json` | Bảng vi phạm để giáo vụ chỉnh |

Hai ràng buộc UQ trên bảo đảm ở mức database: **một lớp không học 2 môn cùng tiết, một GV không dạy 2 lớp cùng tiết**.

### V31 — Khen thưởng, kỷ luật học sinh
- `student_rewards`: `student_id, academic_year_id, level[LOP/TRUONG/PHUONG_XA/THANH_PHO/QUOC_GIA], title, content, decision_no, decided_at`.
- `student_disciplines`: `student_id, academic_year_id, form[KHIEN_TRACH/CANH_CAO/TAM_DINH_CHI], reason, decision_no, decided_at, revoked_at`.

### V32 — Tổ chuyên môn
- Tách lại `departments`: **Toán, Ngữ văn, Ngoại ngữ, Tin học, Vật lí – Công nghệ, Hóa – Sinh, Sử – Địa – GDKT&PL, GDTC – GDQP-AN**, cùng Văn phòng, Giám thị, BGH. Migration chuyển thành viên từ tổ gộp cũ sang tổ mới.
- `dept_plans`: `id, department_id, academic_year_id, plan_type[TEACHING/MEETING], period[YEAR/MONTH/WEEK], period_value, title, content, file_id, status[DRAFT/SUBMITTED/APPROVED_BY_HEAD/APPROVED_BY_VP/REJECTED], author_id, reviewer_id, review_notes, progress_percent`.
- `dept_meetings`: `id, department_id, scheduled_at, location, agenda, minutes, minutes_file_id, status[SCHEDULED/DONE/CANCELLED], secretary_id`.
- `dept_meeting_attendees`: `meeting_id, user_id, attendance[PRESENT/EXCUSED/ABSENT]`.

### V33 — Thư viện số (giai đoạn 6, thay backend Python; giao diện React)

| Bảng | Cột chính | Ghi chú |
|---|---|---|
| `lib_books` | `id, source[GDL/OPEN_LIBRARY/OTHER], external_id, title, authors, illustrators, language, level, categories, summary, license, source_url, cover_url, has_epub, has_audio, page_count, published, deleted_at` · UQ `(source, external_id)` | 190 sách GDL; giữ đúng ID gốc (không hoán đổi post ID, H5P ID, book ID) |
| `lib_textbooks` | `id, grade, subject_id, series, publisher, title, external_ref, cover_url, page_count, source_url` | SGK lớp 10–12 từ metadata có sẵn |
| `lib_resources` | `slug` PK`, title, subject, provider[OPENSTAX], license, cover_url, pdf_url, summary` | Học liệu tham khảo |
| `lib_categories` | `id, name, parent_id, ordinal` | Danh mục hiển thị |
| `lib_digital_loans` | `id, user_id FK users, book_id FK lib_books, borrowed_at, due_at, returned_at, status[ACTIVE/RETURNED/EXPIRED]` | "Mượn" sách số như bản cũ, nhưng dùng tài khoản trường |
| `lib_reading_progress` | `user_id, book_id, location, percent, updated_at` · PK `(user_id, book_id)` | Lưu vị trí đọc, tải lại vẫn giữ |
| `lib_settings` | `key` PK`, value_json, updated_by, updated_at` | Thông tin liên hệ thư viện, giờ mở cửa… |
| `lib_media_cache` | `hash` PK`, source_url, content_type, bytes, stored_file_id, fetched_at, expires_at` | Chỉ dùng khi chuyển cache EPUB/ảnh từ Python sang Java (có thể để sau) |

- Giao diện thư viện React đọc các bảng này qua API Java; các trang HTML do Python dựng trên khung dlib.vn sẽ bỏ khi bản React đạt kiểm tra (Kế hoạch 1, mục 4.0, bước 3). Không cần bảng nào cho template trang (2.355 trang lưu `data/pages/` không chuyển vào PostgreSQL).
- Quản trị thư viện dùng vai trò `thu_thu`/`principal`, không còn quản trị viên riêng của thư viện.
- **Chỉ lưu thông tin sách, không lưu nội dung** (KH1 quyết định số 8): EPUB, âm thanh, trang SGK, PDF, ảnh do Java gọi thẳng bên thứ 3 và chuyển luồng; **không dùng `lib_media_cache`** (giữ bảng trống hoặc bỏ). Python tắt hẳn.
- Sách giấy, thẻ, mượn tại quầy nằm ở V34; `lib_books` và `book_titles` tách riêng vì một bên là sách số đọc trực tuyến, một bên là sách giấy có bản vật lý.

### V34 — Thư viện: sách giấy, thẻ, mượn trả

| Bảng | Cột chính |
|---|---|
| `book_titles` | `id, external_id UQ` (mã bên API của bạn)`, isbn, title, authors, publisher, publish_year, category, subject_id NULL, grade NULL, shelf_location, cover_url, description, deleted_at` |
| `book_copies` | `id, title_id FK, barcode UQ, acquired_at, source[MUA/TANG/KHAC], condition[NEW/GOOD/WORN/DAMAGED], status[AVAILABLE/RESERVED/BORROWED/LOST/RETIRED], retired_at` |
| `library_rules` | `card_type, max_loans, loan_days, max_renewals, renewal_days, card_valid_months` |
| `library_cards` | `id, card_no UQ, user_id FK, card_type[STUDENT/TEACHER/STAFF], status[PENDING/ACTIVE/EXPIRED/LOCKED], issued_at, expires_at, locked_at, locked_reason, replaced_card_id FK, issued_by` · chỉ 1 thẻ chưa thay thế mỗi người |
| `loan_requests` | `id, card_id, title_id, requested_at, status[PENDING/APPROVED/REJECTED/CANCELLED/FULFILLED], reviewer_id, reviewed_at, notes` |
| `loans` | `id, card_id, copy_id, request_id NULL, borrowed_at, due_at, returned_at, renew_count, return_condition, late_days, status[BORROWED/RETURNED/OVERDUE/LOST], handled_by` · chỉ 1 lượt chưa trả mỗi bản sách |

- **Số lượng** sách = đếm `book_copies` theo trạng thái (không lưu cột số lượng để tránh lệch).
- **Trả trễ:** `late_days = max(0, returned_at − due_at)`; tác vụ hằng ngày chuyển `BORROWED → OVERDUE`.
- Bảng `borrowing_requests` cũ (mượn tài liệu số) giữ nguyên.

### V35 — Ngân hàng đề

| Bảng | Cột chính |
|---|---|
| `qb_questions` | `id, subject_id, grade, topic, type[MCQ/TRUE_FALSE_4/SHORT_ANSWER/ESSAY], content, media_file_ids, answer_key, explanation, difficulty[NB/TH/VD/VDC], source[VNHSGE/TEACHER/IMPORT], source_ref, owner_id, department_id, status[DRAFT/SHARED/APPROVED], deleted_at` |
| `qb_options` | `question_id, label, content, is_correct` |
| `qb_exams` | `id, title, subject_id, grade, term_id NULL, exam_type[QUIZ15/MIDTERM/FINAL/MOCK/PRACTICE], duration_min, total_points, visibility[OWNER/DEPARTMENT/STUDENTS], status[DRAFT/SHARED/APPROVED], file_id NULL, owner_id, department_id, deleted_at` |
| `qb_exam_questions` | `exam_id, question_id, ordinal, points` |
| `qb_exam_assignments` | `exam_id, class_id, open_at, close_at, max_attempts` (giao đề cho lớp) |
| `qb_attempts` | `id, exam_id, student_id, started_at, submitted_at, auto_score, manual_score, final_score, status[IN_PROGRESS/SUBMITTED/GRADED]` |
| `qb_attempt_answers` | `attempt_id, question_id, answer, is_correct, score, teacher_comment, graded_by, graded_at` |

`difficulty` theo 4 mức nhận biết / thông hiểu / vận dụng / vận dụng cao, như cách các trường lập ma trận đề.

---

## 4. Sơ đồ quan hệ chính

```mermaid
erDiagram
  users ||--o| students : "là"
  users ||--o| staff_profiles : "là"
  students ||--o{ student_family_members : "có"
  students ||--o{ enrollments : "học"
  classes ||--o{ enrollments : "gồm"
  classes }o--|| subject_combinations : "theo tổ hợp"
  teaching_assignments }o--|| classes : ""
  teaching_assignments }o--|| subjects : ""
  assessments ||--o{ scores : "có"
  students ||--o{ scores : "nhận"
  students ||--o{ student_term_results : "kết quả HK"
  timetable_versions ||--o{ timetable_entries : "gồm"
  timetable_entries }o--|| classes : ""
  timetable_entries }o--|| users : "GV dạy"
  departments ||--o{ department_members : ""
  departments ||--o{ dept_plans : ""
  departments ||--o{ dept_meetings : ""
  users ||--o{ library_cards : "có thẻ"
  library_cards ||--o{ loans : "mượn"
  book_titles ||--o{ book_copies : "có bản"
  book_copies ||--o{ loans : "được mượn"
  qb_exams ||--o{ qb_exam_questions : ""
  qb_questions ||--o{ qb_exam_questions : ""
  qb_exams ||--o{ qb_attempts : ""
  students ||--o{ qb_attempts : "làm bài"
  news_sources ||--o{ external_news_items : "lấy tin"
  news_sections ||--o{ news_section_sources : ""
  news_sources ||--o{ news_section_sources : ""
  users ||--o{ lib_digital_loans : "mượn sách số"
  lib_books ||--o{ lib_digital_loans : ""
  users ||--o{ lib_reading_progress : "tiến độ đọc"
```

---

## 5. Nguồn dữ liệu: có sẵn hay tự tạo

### 5.1 Có sẵn, dùng được ngay (ưu tiên)

| Dữ liệu | Nguồn | Cách dùng | Lưu ý |
|---|---|---|---|
| Câu hỏi, đề thi | **VNHSGE** (github.com/Xdao85/VNHSGE): ~19.000 câu, 9 môn, có đáp án và lời giải | Script nhập JSON → `qb_questions/qb_options/qb_exams` | Không ghi giấy phép; dùng trong đồ án, ghi nguồn, không phát tán lại. Mức lớp 12, dạng 4 lựa chọn kiểu cũ |
| Tin tức trang chính, thư viện | **14 + 3 nguồn tin công khai** đang chạy trong `phan-van-hon-local` (trường, Sở GD&ĐT, Bộ GD&ĐT, Đoàn, HCDC…) | Tác vụ định kỳ → `external_news_items` (V24) | Đã kiểm tra ngày 27/11: 10 chuyên mục đều lấy mới; cần Internet |
| Sách số | **Dữ liệu thư viện của bạn**: 190 sách GDL (có EPUB, một số có âm thanh), metadata SGK lớp 10–12, học liệu OpenStax | Script nhập JSON có sẵn → `lib_books, lib_textbooks, lib_resources` (V33) | Giữ tác giả, nguồn, giấy phép từng cuốn |
| Sách giấy (đầu sách) | Không có nguồn danh mục sách giấy của trường | Tự tạo (mục 5.2), bìa và ISBN bổ sung từ Open Library | |
| Bìa sách, thông tin ISBN (dự phòng) | Open Library (không cần khóa) | Bổ sung khi API thiếu | Ít sách tiếng Việt |
| Môn học, số tiết/năm | Chương trình GDPT 2018 (TT 32/2018) | Viết sẵn vào migration V29 | Văn, Toán, Ngoại ngữ 105 tiết; Sử 52; GDTC 70; QP-AN 35; HĐTN-HN 105; GDĐP 35; môn tự chọn 70; chuyên đề 105 (cần đối chiếu lại) |
| 54 dân tộc | Danh mục dân tộc Việt Nam (Tổng cục Thống kê) | Bảng tra cứu | |
| Đơn vị hành chính | Danh mục xã/phường sau sắp xếp 01/07/2025 | Sinh địa chỉ | Cần kiểm tra danh mục mới nhất |
| Ảnh trường | 7 ảnh có sẵn trong `frontend/public/images` | Landing page, tin tức | |

### 5.2 Không có nguồn → hệ thống tự tạo

| Dữ liệu | Cách tạo |
|---|---|
| **Thời khóa biểu** | **Thuật toán xếp TKB** (Kế hoạch 1, mục 4.3) chạy trên phân công + số tiết CT 2018 → `timetable_entries`. Seed chạy thuật toán thật, không viết TKB bằng tay |
| Học sinh, phụ huynh, cán bộ | Sinh từ danh sách họ / tên đệm / tên tiếng Việt phổ biến; ngày sinh khớp khối lớp; địa chỉ từ danh mục xã/phường |
| Mã định danh, CCCD, SĐT, email | Đúng định dạng (CCCD 12 số, mã tỉnh 079) nhưng là **dãy hư cấu**; email `@demo.example.test` |
| Ảnh thẻ | Ảnh chữ cái đầu tạo tự động, không dùng ảnh người thật |
| Điểm 3 năm học | Mỗi HS có "năng lực" ngẫu nhiên (phân phối chuẩn quanh 6,5–7,5) + độ lệch theo môn; đủ số cột TX theo số tiết; ~3% bài vắng, phần lớn có thi bù |
| Kết quả, rèn luyện, danh hiệu | **Tính bằng chính bộ tính TT22** từ điểm đã sinh (không gán tay) → số liệu luôn khớp công thức |
| Chuyên cần, đơn xin phép | Vắng theo phân phối lệch (đa số 0–3 buổi/HK) |
| Kế hoạch tổ, biên bản họp | Mẫu văn bản có biến (tên tổ, tháng, nội dung theo môn) |
| Thẻ thư viện, mượn trả | Sinh theo `library_rules`; có quá hạn, mất sách, thẻ khóa |
| Đề GV tự tạo, lượt làm bài | Lấy câu từ VNHSGE ghép đề + vài câu tự luận; bài làm sinh theo năng lực HS |
| Khen thưởng, kỷ luật, thi đua | Theo tỉ lệ thực tế (ít kỷ luật, nhiều khen cấp lớp/trường) |
| Tin tức, thông báo | Khoảng 20 bài mẫu viết sẵn về hoạt động trường |

### 5.3 Cách chạy (máy nào cũng ra dữ liệu giống nhau)
- Script `infra/scripts/seed-demo-school.py`, **hạt giống ngẫu nhiên cố định**: chạy bao nhiêu lần cũng ra cùng dữ liệu.
- Thứ tự: danh mục → người → lớp/phân công → **xếp TKB** → điểm → **tính kết quả TT22** → chuyên cần → tổ chuyên môn → thư viện → ngân hàng đề → tin tức.
- Chỉ chạy ở profile `demo`; không đụng tài khoản demo cũ (`admin`, `principal`, `student`…) để test cũ vẫn chạy.
- Lệnh `--reset` xóa và sinh lại **chỉ phần dữ liệu demo-school**.

---

## 6. Quy mô dữ liệu mô phỏng

| Thành phần | Số lượng |
|---|---|
| Năm học | 2024–2025, 2025–2026 và **2026–2027 (hiện tại)** |
| Lớp | 12 lớp/năm: 10A1–10A4, 11A1–11A4, 12A1–12A4 |
| Học sinh | ~504 đang học + HS đã tốt nghiệp các năm trước (để học bạ có lịch sử) |
| Phụ huynh | ~250 tài khoản; mọi HS đều có thông tin cha/mẹ trong `student_family_members` |
| BGH | 1 Hiệu trưởng, 2 Phó hiệu trưởng |
| Giáo viên | ~42, 8 tổ, mỗi tổ có tổ trưởng + tổ phó |
| Nhân viên | Giáo vụ, văn phòng, thủ thư, kế toán, y tế, giám thị (6–8 người) |
| Tổ hợp môn | 4 tổ hợp (ví dụ: Lý-Hóa-Sinh-Tin; Lý-Hóa-Tin-Công nghệ; Sử-Địa-GDKT&PL-Tin; Sử-Địa-GDKT&PL-Công nghệ) |
| TKB | 2 phiên bản/năm (HK1, HK2), 12 lớp × ~29 tiết/tuần |
| Điểm | ~200.000 dòng |
| Chuyên cần | ~35 tuần × 12 lớp |
| Thư viện | ~300 đầu sách, ~1.000 bản, ~557 thẻ, ~400 lượt mượn (có quá hạn, mất sách) |
| Ngân hàng đề | Câu VNHSGE + ~30 đề GV tạo, ~1.500 lượt làm bài |
| Tin tự động | Lấy thật từ nguồn (không sinh giả); khoảng 200–300 tin sau vài lần đồng bộ |
| Hỏi đáp công khai | ~20 câu hỏi mẫu (mới, đã trả lời, spam) |
| Thư viện số | 190 sách GDL, SGK lớp 10–12, học liệu OpenStax (dữ liệu thật); ~600 lượt mượn sách số và tiến độ đọc của HS (sinh theo mô phỏng) |
| Tổ chuyên môn | Kế hoạch năm + tháng cho 8 tổ, 2–3 buổi họp/tổ có biên bản |

---

## 7. Đối chiếu từng yêu cầu → bảng → dữ liệu demo

**Trang chính và thư viện số (giao diện của bạn)**
| Yêu cầu | Bảng | Dữ liệu demo |
|---|---|---|
| Trang chủ, chuyên mục, bài viết, tìm kiếm | `content_posts` + `external_news_items`, `news_sections` | Tin thật từ nguồn + bài trường tự đăng |
| Tin cập nhật tự động, nguồn lỗi vẫn hiện tin cũ | `news_sources`, `news_sync_runs` | Nhật ký đồng bộ từng nguồn |
| Hỏi đáp ở trang Liên hệ, chống spam | `public_questions`, `public_question_challenges` | ~20 câu mẫu |
| Danh mục, tìm kiếm, chi tiết sách số | `lib_books`, `lib_categories` | 190 sách GDL |
| Sách giáo khoa, học liệu THPT | `lib_textbooks`, `lib_resources` | SGK lớp 10–12, OpenStax |
| Mượn sách số, đọc, lưu tiến độ, trả | `lib_digital_loans`, `lib_reading_progress` | ~600 lượt |
| Quản trị thư viện | Vai trò `thu_thu` + `lib_settings` | — |

**Học vụ, hồ sơ, học bạ**
| Yêu cầu | Bảng | Dữ liệu demo |
|---|---|---|
| Hồ sơ cá nhân HS đầy đủ, mã số HS | `students` (V26), `student_family_members` | 504 hồ sơ đủ trường |
| Hồ sơ cá nhân BGH, GV | `staff_profiles`, `staff_work_history` (V27) | ~53 hồ sơ |
| Điểm theo TT22, GK/CK có cột thi bù | `assessments`, `scores.attempt/absence_type` (V28) | 3 năm học, có thi bù |
| Học bạ | `student_term_results`, `student_year_results`, `transcript_signoffs` | Năm cũ đã ký |
| Thời khóa biểu tự tạo | `timetable_*` (V30) | Sinh bằng thuật toán |

**Mượn sách**
| Yêu cầu | Bảng | Dữ liệu demo |
|---|---|---|
| Tra cứu sách, kiểm tra tình trạng | `book_titles`, `book_copies.status/condition` | 300 đầu sách / 1.000 bản, đủ tình trạng |
| Đăng ký mượn, duyệt yêu cầu | `loan_requests` | Đủ 5 trạng thái |
| Ghi nhận ngày mượn, hạn trả | `loans.borrowed_at/due_at`, `library_rules` | ~400 lượt |
| Xác nhận trả, cập nhật trạng thái sách | `loans.returned_at/return_condition` → `book_copies.status` | Có bản trả về bị hỏng |
| Ghi nhận trả trễ | `loans.late_days`, `OVERDUE` | ~30 lượt quá hạn, có mất sách |
| Thêm, sửa, xóa sách; số lượng, tình trạng | `book_titles` (xóa mềm), đếm `book_copies` | Có sách đã thanh lý |
| Lịch sử đã mượn, đang mượn, đã trả | `loans` theo thẻ/HS | Mỗi HS 0–5 lượt/năm |

**Thẻ thư viện**
| Yêu cầu | Bảng | Dữ liệu demo |
|---|---|---|
| Cấp thẻ HS, GV; mã thẻ; liên kết tài khoản | `library_cards(card_no, user_id, card_type)` | ~557 thẻ |
| Xem, gia hạn, khóa, cấp lại khi mất | `expires_at`, `locked_reason`, `replaced_card_id` | Có thẻ gia hạn, khóa, cấp lại |
| Tra cứu theo mã thẻ, họ tên, lớp | `library_cards → users → enrollments → classes` | — |
| Theo dõi số sách đang mượn, hạn trả | Đếm `loans` chưa trả theo thẻ | — |
| Trạng thái hoạt động, hết hạn, khóa, chờ cấp | `status` | Đủ 4 trạng thái |

**Tổ chuyên môn**
| Yêu cầu | Bảng | Dữ liệu demo |
|---|---|---|
| Tạo tổ, cập nhật thông tin | `departments` | 8 tổ + Văn phòng, Giám thị, BGH |
| Tổ trưởng, tổ phó, GV trong tổ | `department_members.role_in_dept` | Đủ cho 8 tổ |
| Kế hoạch giảng dạy, kế hoạch sinh hoạt | `dept_plans.plan_type` | Đủ trạng thái duyệt |
| Lịch họp, nội dung, biên bản | `dept_meetings`, `dept_meeting_attendees` | 2–3 buổi/tổ |
| Phân công giảng dạy | `teaching_assignments` | 12 lớp × các môn |
| Báo cáo chuyên môn | Tổng hợp `dept_plans.progress_percent`, `qb_*`, điểm | — |

**Ngân hàng đề ôn tập**
| Yêu cầu | Bảng | Dữ liệu demo |
|---|---|---|
| Tạo, tải lên, sửa, phân loại môn/khối/HK | `qb_exams(subject, grade, term, file_id)` | Đề VNHSGE + ~30 đề GV |
| Loại đề 15 phút, GK, CK, thi thử | `qb_exams.exam_type` | Đủ loại |
| Câu hỏi trắc nghiệm, tự luận | `qb_questions.type`, `qb_options` | |
| Chia sẻ trong tổ | `visibility=DEPARTMENT`, `status` | Đủ trạng thái |
| HS xem, tải, làm bài trực tuyến | `qb_exam_assignments`, `qb_attempts` | ~1.500 lượt |
| Tự chấm trắc nghiệm, GV chấm tự luận | `qb_attempt_answers` | Có bài chờ chấm |
| Thống kê kết quả, tiến độ | Tổng hợp `qb_attempts` | Đủ số liệu vẽ phổ điểm |

---

## 8. Hiệu năng và bảo mật dữ liệu
- Index: `external_news_items(source_key, published_at DESC)`, `lib_digital_loans(user_id, status)`, `lib_books USING gin(to_tsvector(title))` cho tìm sách, `scores(student_id)`, `scores(assessment_id)`, `subject_term_results(student_id, term_id)`, `loans(card_id, status)`, `loans(due_at) WHERE status='BORROWED'`, `timetable_entries(version_id, teacher_id)`, `qb_attempts(exam_id, student_id)`.
- Bảng kết quả (`*_results`) là dữ liệu tính sẵn để trang học bạ và báo cáo không phải cộng lại 200.000 dòng điểm mỗi lần mở.
- Cột nhạy cảm (`identity_number`, `policy_flags`, `health_insurance_no`) chỉ trả về cho vai trò có quyền; mọi lượt xem ghi `audit_logs`.
- Script seed **từ chối chạy** nếu database không phải profile `demo` (giống cơ chế an toàn của `DemoDataSeeder` hiện tại).
