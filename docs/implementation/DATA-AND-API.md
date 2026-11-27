# DATA AND API SPECIFICATION — HỆ SINH THÁI WEBSITE THPT PHAN VĂN HỚN

> **Dự án:** Website THPT Phan Văn Hớn với AGENT  
> **Căn cứ tài liệu trong repository:** Kế hoạch gốc đồ án 10 tuần (`Ke_hoach_Website_THPT_Phan_Van_Hon_AI_10_tuan.docx`), Lộ trình thực hiện (`docs/ROADMAP.md`), Mã nguồn nguyên bản từ ZIP lưu trữ (`thptphanvanhon.zip`).  
> *(Tham chiếu thêm ngữ cảnh bàn giao điều phối ngoài repository: `APPROVED-BRIEF.md` và `ORIGINAL-PLAN.txt`)*  
> **Chủ sở hữu tài liệu:** AGY Account A (Worker A — Kiến trúc & Thiết kế Dữ liệu/API).  
> **Trạng thái:** `READY_FOR_REVIEW` (Chờ Điều phối viên duyệt nghiệm thu).

---

## 1. THIẾT KẾ CƠ SỞ DỮ LIỆU CHUẨN HÓA (NORMALIZED ERD & DOMAIN BOUNDARIES)

Cơ sở dữ liệu trung tâm sử dụng **PostgreSQL 17** kết hợp phần mở rộng **pgvector**. Dữ liệu được phân chia thành 12 phân vùng nghiệp vụ (Domain Boundaries), kết hợp chặt chẽ giữa thiết kế kế hoạch gốc và toàn bộ thực thể từ mã nguồn ZIP (không cắt giảm).

```mermaid
erDiagram
    USERS ||--o{ USER_ROLE_SCOPES : has
    USERS ||--o{ DEPARTMENT_MEMBERS : belongs_to
    USERS ||--o{ GUARDIAN_STUDENT_LINKS : relates
    STUDENTS ||--o{ GUARDIAN_STUDENT_LINKS : linked_by
    ACADEMIC_YEARS ||--o{ TERMS : contains
    TERMS ||--o{ CLASSES : schedules
    CLASSES ||--o{ ENROLLMENTS : enrolls
    STUDENTS ||--o{ ENROLLMENTS : attends
    CLASSES ||--o{ TEACHING_ASSIGNMENTS : assigned
    SUBJECTS ||--o{ TEACHING_ASSIGNMENTS : for_subject
    USERS ||--o{ TEACHING_ASSIGNMENTS : teacher
    CLASSES ||--o{ ATTENDANCE_SESSIONS : hosts
    ATTENDANCE_SESSIONS ||--o{ ATTENDANCE_RECORDS : logs
    STUDENTS ||--o{ ATTENDANCE_RECORDS : recorded_for
    STUDENTS ||--o{ LEAVE_REQUESTS : requests
    ASSESSMENTS ||--o{ SCORES : awards
    STUDENTS ||--o{ SCORES : receives
    CLASSES ||--o{ CLASS_ASSIGNMENTS : assigned_to
    CLASS_ASSIGNMENTS ||--o{ STUDENT_HOMEWORK_SUBMISSIONS : submits
    CLASSES ||--o{ YOUTH_BRANCHES : mapped_to
    YOUTH_BRANCHES ||--o{ YOUTH_MEMBERS : maintains
    YOUTH_BRANCHES ||--o{ YOUTH_EMULATION : scored_in
    POSTS ||--o{ POST_REVISIONS : revisions
    DOCUMENTS ||--o{ DOCUMENT_REVISIONS : revisions
    DOCUMENT_REVISIONS ||--o{ DOCUMENT_CHUNKS : chunked_into
```

---

### 1.1. Phân vùng 1: Danh tính, Tổ chức & Phân quyền (Identity & Access)
1. **`users`**: Người dùng hệ thống.
   - `id` BIGSERIAL PRIMARY KEY, `username` VARCHAR(64) UNIQUE NOT NULL, `email` VARCHAR(128) UNIQUE NOT NULL, `password_hash` VARCHAR(255) NOT NULL, `full_name` VARCHAR(128) NOT NULL, `phone` VARCHAR(20), `code` VARCHAR(32) UNIQUE (mã GV/mã HS), `is_active` BOOLEAN DEFAULT TRUE, `created_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP, `updated_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP.
2. **`roles`**: Danh mục vai trò chuẩn hệ thống.
   - `id` VARCHAR(32) PRIMARY KEY (`admin`, `principal`, `giao_vu`, `giam_thi`, `gv_chunhiem`, `gv_bomon`, `teacher`, `doan_truong`, `thu_thu`, `van_phong`, `student`, `guardian`, `guest`), `name` VARCHAR(64) NOT NULL, `description` TEXT.
3. **`permissions`**: Quyền hạn nguyên tử (Granular permissions).
   - `id` VARCHAR(64) PRIMARY KEY, `module` VARCHAR(32) NOT NULL, `action` VARCHAR(32) NOT NULL, `description` TEXT.
4. **`role_permissions`**: Bảng ánh xạ quyền cho vai trò.
   - `role_id` VARCHAR(32) REFERENCES roles(id), `permission_id` VARCHAR(64) REFERENCES permissions(id), PRIMARY KEY(role_id, permission_id).
5. **`user_role_scopes`**: Gán vai trò kèm phạm vi dữ liệu (Multi-Tenant Scoped RBAC).
   - `id` BIGSERIAL PRIMARY KEY, `user_id` BIGINT REFERENCES users(id) ON DELETE CASCADE, `role_id` VARCHAR(32) REFERENCES roles(id), `scope_type` VARCHAR(32) NOT NULL (`GLOBAL`, `DEPARTMENT`, `CLASS`, `SUBJECT`, `STUDENT`), `scope_id` VARCHAR(64) NOT NULL (`*`, ID phòng ban, ID lớp, ID môn, hoặc ID học sinh), `created_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP.
6. **`departments`**: Phòng ban và Tổ chuyên môn.
   - `id` VARCHAR(32) PRIMARY KEY (`BGH`, `GIAO_VU`, `GIAM_THI`, `VAN_PHONG`, `THU_VIEN`, `DOAN_TRUONG`, `TO_TOAN_TIN`, `TO_VAN`, `TO_LY_HOA_SINH`, `TO_SU_DIA_CD`, `TO_NGOAI_NGU`), `name` VARCHAR(128) NOT NULL, `code` VARCHAR(32) NOT NULL, `type` VARCHAR(32) NOT NULL (`ADMINISTRATIVE`, `ACADEMIC`), `leader_id` BIGINT REFERENCES users(id), `description` TEXT, `contact_email` VARCHAR(128), `contact_phone` VARCHAR(20).
7. **`department_members`**: Thành viên phòng ban/tổ bộ môn.
   - `department_id` VARCHAR(32) REFERENCES departments(id), `user_id` BIGINT REFERENCES users(id), `role_in_dept` VARCHAR(32) DEFAULT 'MEMBER' (`HEAD`, `DEPUTY`, `MEMBER`), PRIMARY KEY(department_id, user_id).
8. **`guardians`**: Hồ sơ phụ huynh học sinh.
   - `id` BIGSERIAL PRIMARY KEY, `user_id` BIGINT UNIQUE REFERENCES users(id), `relationship` VARCHAR(32) NOT NULL (`FATHER`, `MOTHER`, `SPONSOR`), `id_card_number` VARCHAR(20), `occupation` VARCHAR(128), `address` TEXT, `created_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP.
9. **`guardian_student_links`**: Liên kết quan hệ Phụ huynh - Học sinh có kiểm tra xác minh.
   - `id` BIGSERIAL PRIMARY KEY, `guardian_id` BIGINT REFERENCES guardians(id) ON DELETE CASCADE, `student_id` BIGINT REFERENCES users(id) ON DELETE CASCADE, `status` VARCHAR(32) NOT NULL DEFAULT 'PENDING' (`PENDING`, `VERIFIED`, `REJECTED`), `verified_by` BIGINT REFERENCES users(id), `verified_at` TIMESTAMPTZ, `verification_notes` TEXT, UNIQUE(guardian_id, student_id).

---

### 1.2. Phân vùng 2: Cấu trúc Học vụ & Lớp học (Academic Structure)
1. **`academic_years`**: Năm học (ví dụ: 2026–2027).
   - `id` BIGSERIAL PRIMARY KEY, `name` VARCHAR(64) NOT NULL UNIQUE, `start_date` DATE NOT NULL, `end_date` DATE NOT NULL, `is_current` BOOLEAN DEFAULT FALSE.
2. **`terms`**: Học kỳ.
   - `id` BIGSERIAL PRIMARY KEY, `academic_year_id` BIGINT REFERENCES academic_years(id), `name` VARCHAR(64) NOT NULL (`Học kỳ 1`, `Học kỳ 2`), `term_number` INT NOT NULL, `start_date` DATE NOT NULL, `end_date` DATE NOT NULL, `is_current` BOOLEAN DEFAULT FALSE.
3. **`classes`**: Lớp học.
   - `id` BIGSERIAL PRIMARY KEY, `academic_year_id` BIGINT REFERENCES academic_years(id), `name` VARCHAR(32) NOT NULL (`12A1`, `11A2`, `10A3`), `grade_level` INT NOT NULL (`10`, `11`, `12`), `homeroom_teacher_id` BIGINT REFERENCES users(id), `room_number` VARCHAR(32), `student_count` INT DEFAULT 0, UNIQUE(academic_year_id, name).
4. **`subjects`**: Danh mục môn học chuẩn chương trình GDPT.
   - `id` VARCHAR(32) PRIMARY KEY (`TOAN`, `VAN`, `ANH`, `LY`, `HOA`, `SINH`, `SU`, `DIA`, `GDCD`, `TIN_HOC`, `CONG_NGHE`, `THE_DUC`, `QPAN`), `name` VARCHAR(64) NOT NULL, `department_id` VARCHAR(32) REFERENCES departments(id), `credits` INT DEFAULT 1.
5. **`students`**: Thông tin học vụ chi tiết của học sinh.
   - `id` BIGINT PRIMARY KEY REFERENCES users(id), `student_code` VARCHAR(32) UNIQUE NOT NULL (`PVH1201`), `date_of_birth` DATE NOT NULL, `gender` VARCHAR(10) NOT NULL, `ethnicity` VARCHAR(32) DEFAULT 'Kinh', `birth_place` VARCHAR(128), `address` TEXT, `enrollment_year` INT NOT NULL.
6. **`enrollments`**: Quá trình học tập của học sinh theo từng năm/lớp.
   - `id` BIGSERIAL PRIMARY KEY, `student_id` BIGINT REFERENCES students(id), `class_id` BIGINT REFERENCES classes(id), `academic_year_id` BIGINT REFERENCES academic_years(id), `status` VARCHAR(32) DEFAULT 'STUDYING' (`STUDYING`, `TRANSFERRED`, `GRADUATED`, `DROPPED`), `enroll_date` DATE DEFAULT CURRENT_DATE, UNIQUE(student_id, academic_year_id).
7. **`teaching_assignments`**: Phân công giảng dạy theo môn và lớp.
   - `id` BIGSERIAL PRIMARY KEY, `academic_year_id` BIGINT REFERENCES academic_years(id), `class_id` BIGINT REFERENCES classes(id), `subject_id` VARCHAR(32) REFERENCES subjects(id), `teacher_id` BIGINT REFERENCES users(id), UNIQUE(academic_year_id, class_id, subject_id).

---

### 1.3. Phân vùng 3: Điểm danh Chuyên cần & Đơn xin phép (Attendance & Absence)
1. **`attendance_sessions`**: Buổi điểm danh của lớp.
   - `id` BIGSERIAL PRIMARY KEY, `class_id` BIGINT REFERENCES classes(id), `session_date` DATE NOT NULL, `session_type` VARCHAR(16) NOT NULL (`MORNING`, `AFTERNOON`), `teacher_id` BIGINT REFERENCES users(id), `is_locked` BOOLEAN DEFAULT FALSE, `locked_at` TIMESTAMPTZ, `version` BIGINT NOT NULL DEFAULT 0, UNIQUE(class_id, session_date, session_type).
2. **`attendance_records`**: Bản ghi trạng thái chuyên cần từng học sinh trong buổi.
   - `id` BIGSERIAL PRIMARY KEY, `session_id` BIGINT REFERENCES attendance_sessions(id) ON DELETE CASCADE, `student_id` BIGINT REFERENCES students(id), `status` VARCHAR(20) NOT NULL (`PRESENT`, `EXCUSED_ABSENCE`, `UNEXCUSED_ABSENCE`, `LATE`), `reason` TEXT, `version` BIGINT NOT NULL DEFAULT 0, UNIQUE(session_id, student_id).
3. **`attendance_changes`**: Nhật ký lịch sử chỉnh sửa chuyên cần sau khi đã khóa.
   - `id` BIGSERIAL PRIMARY KEY, `record_id` BIGINT REFERENCES attendance_records(id) ON DELETE CASCADE, `changed_by` BIGINT REFERENCES users(id), `old_status` VARCHAR(20) NOT NULL, `new_status` VARCHAR(20) NOT NULL, `edit_reason` TEXT NOT NULL, `changed_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP.
4. **`leave_requests`**: Đơn xin phép nghỉ học / đi trễ trực tuyến.
   - `id` BIGSERIAL PRIMARY KEY, `applicant_id` BIGINT REFERENCES users(id), `student_id` BIGINT REFERENCES students(id), `class_id` BIGINT REFERENCES classes(id), `request_type` VARCHAR(20) NOT NULL (`ABSENCE`, `LATE`), `from_date` DATE NOT NULL, `to_date` DATE NOT NULL, `session_type` VARCHAR(16) (`MORNING`, `AFTERNOON`, `ALL_DAY`), `reason` TEXT NOT NULL, `attachment_url` TEXT, `status` VARCHAR(20) DEFAULT 'PENDING' (`PENDING`, `APPROVED`, `REJECTED`), `reviewer_id` BIGINT REFERENCES users(id), `review_notes` TEXT, `reviewed_at` TIMESTAMPTZ, `created_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP.

---

### 1.4. Phân vùng 4: Điểm số, Bảng điểm SMAS Demo & Phê duyệt sửa điểm (Grades & Assessments)
> [!NOTE]
> Bảng điểm kiểu SMAS và công thức tổng kết điểm là tính năng mô phỏng demo kế thừa từ ZIP prototype phục vụ môi trường đồ án, với giả định công thức minh bạch (ví dụ: `(Oral + 15m + 1p*2 + Midterm*2 + Final*3) / 9`). Thiết kế không đưa ra khẳng định về tính tuân thủ pháp lý học bạ hay xếp loại chính thức của Bộ GD&ĐT.
> Điểm số cá nhân được bảo vệ quyền riêng tư nghiêm ngặt: chỉ nhân sự nhà trường có thẩm quyền trong phạm vi được giao (GV bộ môn, GVCN, Giáo vụ, BGH) và học sinh/phụ huynh đã xác minh liên kết mới có quyền xem.

1. **`assessments`**: Đợt kiểm tra / cột điểm theo môn học.
   - `id` BIGSERIAL PRIMARY KEY, `class_id` BIGINT REFERENCES classes(id), `subject_id` VARCHAR(32) REFERENCES subjects(id), `term_id` BIGINT REFERENCES terms(id), `name` VARCHAR(128) NOT NULL, `assessment_type` VARCHAR(32) NOT NULL (`ORAL`, `TEST_15M`, `TEST_1PERIOD`, `MIDTERM`, `FINAL`), `weight` DECIMAL(3, 1) NOT NULL (1.0, 1.0, 2.0, 2.0, 3.0), `is_published` BOOLEAN DEFAULT FALSE, `published_at` TIMESTAMPTZ.
2. **`scores`**: Điểm số cụ thể của từng học sinh.
   - `id` BIGSERIAL PRIMARY KEY, `assessment_id` BIGINT REFERENCES assessments(id) ON DELETE CASCADE, `student_id` BIGINT REFERENCES students(id), `score_value` DECIMAL(4, 2) CHECK (score_value >= 0.0 AND score_value <= 10.0), `teacher_notes` TEXT, `version` BIGINT NOT NULL DEFAULT 0, `created_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP, `updated_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP, UNIQUE(assessment_id, student_id).
3. **`score_change_requests`**: Quy trình phê duyệt điều chỉnh điểm số sau khi đã công bố.
   - `id` BIGSERIAL PRIMARY KEY, `score_id` BIGINT REFERENCES scores(id), `teacher_id` BIGINT REFERENCES users(id), `old_score` DECIMAL(4, 2) NOT NULL, `new_score` DECIMAL(4, 2) NOT NULL, `reason` TEXT NOT NULL, `status` VARCHAR(20) DEFAULT 'PENDING' (`PENDING`, `APPROVED`, `REJECTED`), `approved_by` BIGINT REFERENCES users(id), `approval_notes` TEXT, `created_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP, `resolved_at` TIMESTAMPTZ.
4. **`score_audit_logs`**: Nhật ký kiểm toán toàn bộ thao tác sửa đổi điểm số.
   - `id` BIGSERIAL PRIMARY KEY, `score_id` BIGINT REFERENCES scores(id), `performed_by` BIGINT REFERENCES users(id), `action` VARCHAR(32) NOT NULL (`INSERT`, `UPDATE_BEFORE_PUBLISH`, `UPDATE_AFTER_APPROVAL`), `old_score` DECIMAL(4, 2), `new_score` DECIMAL(4, 2), `reason` TEXT, `performed_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP.

---

### 1.5. Phân vùng 5: Lịch học, Lịch Báo giảng, Giáo án & Coi thi (Schedules & Plans)
1. **`teaching_schedules`**: Thời khóa biểu & Lịch báo giảng của giáo viên (từ ZIP prototype).
   - `id` BIGSERIAL PRIMARY KEY, `teacher_id` BIGINT REFERENCES users(id), `teacher_name` VARCHAR(128), `class_id` BIGINT REFERENCES classes(id), `class_name` VARCHAR(32) NOT NULL, `subject` VARCHAR(64) NOT NULL, `day_of_week` VARCHAR(16) NOT NULL (`Thứ Hai`, `Thứ Ba`...), `period` INT NOT NULL (`1` đến `5`), `room` VARCHAR(32) NOT NULL, `lesson_topic` VARCHAR(255) NOT NULL, `term_id` BIGINT REFERENCES terms(id).
2. **`lesson_plans`**: Kế hoạch bài dạy / Giáo án điện tử của giáo viên.
   - `id` BIGSERIAL PRIMARY KEY, `teacher_id` BIGINT REFERENCES users(id), `subject_id` VARCHAR(32) REFERENCES subjects(id), `class_grade` INT NOT NULL, `title` VARCHAR(255) NOT NULL, `file_url` TEXT NOT NULL, `status` VARCHAR(20) DEFAULT 'SUBMITTED' (`DRAFT`, `SUBMITTED`, `APPROVED`, `NEEDS_REVISION`), `approved_by` BIGINT REFERENCES users(id), `review_notes` TEXT, `created_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP.
3. **`proctor_schedules`**: Phân công lịch coi thi của giám thị & giáo viên.
   - `id` BIGSERIAL PRIMARY KEY, `exam_name` VARCHAR(128) NOT NULL, `exam_date` DATE NOT NULL, `shift` VARCHAR(32) NOT NULL, `room_number` VARCHAR(32) NOT NULL, `subject_name` VARCHAR(64) NOT NULL, `primary_proctor_id` BIGINT REFERENCES users(id), `secondary_proctor_id` BIGINT REFERENCES users(id), `status` VARCHAR(20) DEFAULT 'SCHEDULED'.
4. **`school_working_schedules`**: Lịch công tác của Ban Giám Hiệu và Hội đồng sư phạm (từ ZIP).
   - `id` BIGSERIAL PRIMARY KEY, `title` VARCHAR(255) NOT NULL, `event_type` VARCHAR(64) NOT NULL, `date_start` DATE NOT NULL, `date_end` DATE, `time_start` VARCHAR(10) NOT NULL, `time_end` VARCHAR(10), `location` VARCHAR(128) NOT NULL, `chairperson` VARCHAR(128) NOT NULL, `participants` TEXT NOT NULL, `content` TEXT, `priority` VARCHAR(20) DEFAULT 'normal', `status` VARCHAR(20) DEFAULT 'scheduled', `created_by` BIGINT REFERENCES users(id), `created_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP.

---

### 1.6. Phân vùng 6: Bài tập Về nhà, Sổ Nhận xét & Đấu trường Quiz (Interactive Learning)
1. **`class_assignments`**: Bài tập về nhà do giáo viên giao cho lớp (từ ZIP prototype).
   - `id` BIGSERIAL PRIMARY KEY, `teacher_id` BIGINT REFERENCES users(id), `teacher_name` VARCHAR(128), `class_id` BIGINT REFERENCES classes(id), `class_name` VARCHAR(32) NOT NULL, `subject` VARCHAR(64) NOT NULL, `title` VARCHAR(255) NOT NULL, `description` TEXT NOT NULL, `deadline` TIMESTAMPTZ NOT NULL, `attachment_url` TEXT, `created_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP.
2. **`student_homework_submissions`**: Bài nộp và kết quả chấm điểm của học sinh (từ ZIP).
   - `id` BIGSERIAL PRIMARY KEY, `assignment_id` BIGINT REFERENCES class_assignments(id) ON DELETE CASCADE, `student_id` BIGINT REFERENCES students(id), `student_name` VARCHAR(128), `submission_content` TEXT, `attachment_url` TEXT, `submitted_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP, `score` DECIMAL(4, 2), `feedback` TEXT, `status` VARCHAR(20) DEFAULT 'submitted' (`submitted`, `graded`, `late`), `graded_by` BIGINT REFERENCES users(id), `graded_at` TIMESTAMPTZ, UNIQUE(assignment_id, student_id).
3. **`teacher_comments`**: Sổ nhận xét học sinh đa chiều của Giáo viên Chủ nhiệm (từ ZIP).
   - `id` BIGSERIAL PRIMARY KEY, `student_id` BIGINT REFERENCES students(id), `class_id` BIGINT REFERENCES classes(id), `teacher_id` BIGINT REFERENCES users(id), `conduct` VARCHAR(32) NOT NULL (`Tốt`, `Khá`, `Đạt`), `comment_text` TEXT NOT NULL, `academic_evaluation` TEXT, `period_type` VARCHAR(32) NOT NULL (`WEEKLY`, `MONTHLY`, `SEMESTER`), `period_label` VARCHAR(64) NOT NULL, `updated_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP.
4. **`question_bank`**: Ngân hàng câu hỏi trắc nghiệm (SGK 12 + Câu hỏi giáo viên tự soạn - từ ZIP).
   - `id` BIGSERIAL PRIMARY KEY, `teacher_id` BIGINT REFERENCES users(id), `subject` VARCHAR(64) NOT NULL, `grade_level` INT DEFAULT 12, `question` TEXT NOT NULL, `option_a` TEXT NOT NULL, `option_b` TEXT NOT NULL, `option_c` TEXT NOT NULL, `option_d` TEXT NOT NULL, `correct_index` INT NOT NULL CHECK (correct_index >= 0 AND correct_index <= 3), `explanation` TEXT, `points` INT DEFAULT 100, `is_official_sgk` BOOLEAN DEFAULT FALSE, `created_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP.
5. **`game_rooms`**: Phòng đấu trường tri thức trực tiếp (Live Quiz - từ ZIP prototype).
   - `id` BIGSERIAL PRIMARY KEY, `teacher_id` BIGINT REFERENCES users(id), `teacher_name` VARCHAR(128), `title` VARCHAR(255) NOT NULL, `subject` VARCHAR(64) NOT NULL, `class_name` VARCHAR(32) NOT NULL, `pin_code` VARCHAR(16) UNIQUE NOT NULL (`PVH-8826`), `game_type` VARCHAR(32) DEFAULT 'quiz', `status` VARCHAR(20) DEFAULT 'waiting' (`waiting`, `active`, `finished`), `question_count` INT DEFAULT 5, `time_per_question` INT DEFAULT 30, `participants_count` INT DEFAULT 0, `created_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP.
6. **`game_participants`**: Học sinh tham gia phòng game.
   - `id` BIGSERIAL PRIMARY KEY, `room_id` BIGINT REFERENCES game_rooms(id) ON DELETE CASCADE, `student_id` BIGINT REFERENCES students(id), `student_name` VARCHAR(128) NOT NULL, `score` INT DEFAULT 0, `joined_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP, UNIQUE(room_id, student_id).

---

### 1.7. Phân vùng 7: Công tác Đoàn Thanh niên, Thi đua & Khen thưởng (Youth Union Ecosystem)
1. **`youth_branches`**: Danh mục chi đoàn lớp (từ ZIP prototype).
   - `id` BIGSERIAL PRIMARY KEY, `class_name` VARCHAR(32) UNIQUE NOT NULL, `grade` INT NOT NULL, `secretary_name` VARCHAR(128), `deputy_secretary` VARCHAR(128), `total_members` INT DEFAULT 0, `created_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP.
2. **`youth_members`**: Hồ sơ đoàn viên thanh niên (từ ZIP).
   - `id` BIGSERIAL PRIMARY KEY, `student_id` BIGINT REFERENCES students(id), `member_code` VARCHAR(32) UNIQUE NOT NULL, `full_name` VARCHAR(128) NOT NULL, `class_name` VARCHAR(32) NOT NULL, `position` VARCHAR(64) DEFAULT 'Đoàn viên', `joined_date` DATE NOT NULL, `status` VARCHAR(32) DEFAULT 'Đang sinh hoạt', `emulation_score` DECIMAL(5, 1) DEFAULT 100.0.
3. **`youth_activities`**: Kế hoạch hoạt động phong trào Đoàn (từ ZIP).
   - `id` BIGSERIAL PRIMARY KEY, `title` VARCHAR(255) NOT NULL, `category` VARCHAR(64) NOT NULL, `location` VARCHAR(128) NOT NULL, `date_start` DATE NOT NULL, `date_end` DATE, `description` TEXT NOT NULL, `points_reward` INT DEFAULT 50, `status` VARCHAR(32) DEFAULT 'submitted' (`draft`, `submitted`, `approved`, `rejected`, `completed`), `created_by` VARCHAR(128), `approved_by` VARCHAR(128), `created_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP.
4. **`activity_attendances`**: Điểm danh học sinh tham gia hoạt động Đoàn (từ ZIP).
   - `id` BIGSERIAL PRIMARY KEY, `activity_id` BIGINT REFERENCES youth_activities(id) ON DELETE CASCADE, `student_id` BIGINT REFERENCES students(id), `status` VARCHAR(20) DEFAULT 'present' (`present`, `absent`), `checked_in_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP, UNIQUE(activity_id, student_id).
5. **`youth_emulation`**: Bảng tổng hợp điểm thi đua nề nếp các lớp theo tuần/tháng (từ ZIP).
   - `id` BIGSERIAL PRIMARY KEY, `class_name` VARCHAR(32) NOT NULL, `week_number` INT NOT NULL, `month_number` INT NOT NULL, `academic_year` VARCHAR(32) DEFAULT '2026-2027', `base_score` DECIMAL(5, 1) DEFAULT 100.0, `bonus_score` DECIMAL(5, 1) DEFAULT 0.0, `penalty_score` DECIMAL(5, 1) DEFAULT 0.0, `final_score` DECIMAL(5, 1) DEFAULT 100.0, `ranking` INT, `updated_by` VARCHAR(128), `updated_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP, UNIQUE(class_name, week_number, academic_year).
6. **`youth_emulation_logs`**: Lịch sử ghi nhận cộng/trừ điểm thi đua chi tiết (từ ZIP).
   - `id` BIGSERIAL PRIMARY KEY, `class_name` VARCHAR(32) NOT NULL, `week_number` INT NOT NULL, `change_type` VARCHAR(20) NOT NULL (`bonus`, `penalty`), `points` DECIMAL(4, 1) NOT NULL, `reason` TEXT NOT NULL, `category` VARCHAR(64) NOT NULL (`Nề nếp`, `Học tập`, `Vệ sinh`...), `recorded_by` VARCHAR(128) NOT NULL, `recorded_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP.
7. **`school_achievements`**: Bảng vàng thành tích & vinh danh học sinh, tập thể (từ ZIP).
   - `id` BIGSERIAL PRIMARY KEY, `category` VARCHAR(64) NOT NULL, `title` VARCHAR(255) NOT NULL, `recipient_name` VARCHAR(128) NOT NULL, `recipient_role` VARCHAR(64) DEFAULT 'Học sinh', `class_or_dept` VARCHAR(64), `award_level` VARCHAR(64) NOT NULL (`Trường`, `Quận/Huyện`, `Thành phố`, `Quốc gia`), `school_year` VARCHAR(32) DEFAULT '2026-2027', `notes` TEXT, `created_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP.

---

### 1.8. Phân vùng 8: Quản trị Nội dung, Cổng Thông tin & CMS (Content Management)
1. **`categories`**: Chuyên mục tin tức & bài viết.
   - `id` VARCHAR(32) PRIMARY KEY, `name` VARCHAR(128) NOT NULL, `description` TEXT.
2. **`posts`**: Bài viết, tin tức nhà trường và thông báo.
   - `id` BIGSERIAL PRIMARY KEY, `title` VARCHAR(255) NOT NULL, `slug` VARCHAR(255) UNIQUE NOT NULL, `category_id` VARCHAR(32) REFERENCES categories(id), `summary` TEXT, `content` TEXT NOT NULL, `image_url` TEXT, `author_id` BIGINT REFERENCES users(id), `is_featured` BOOLEAN DEFAULT FALSE, `status` VARCHAR(20) DEFAULT 'DRAFT' (`DRAFT`, `PENDING_REVIEW`, `NEEDS_REVISION`, `APPROVED`, `SCHEDULED`, `PUBLISHED`, `ARCHIVED`, `REVOKED`), `published_at` TIMESTAMPTZ, `created_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP, `updated_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP.
3. **`post_revisions`**: Lịch sử các phiên bản sửa đổi nội dung bài viết.
   - `id` BIGSERIAL PRIMARY KEY, `post_id` BIGINT REFERENCES posts(id) ON DELETE CASCADE, `revision_number` INT NOT NULL, `title` VARCHAR(255) NOT NULL, `content` TEXT NOT NULL, `modified_by` BIGINT REFERENCES users(id), `created_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP, UNIQUE(post_id, revision_number).
4. **`post_approval_actions`**: Nhật ký các hành động phê duyệt bài viết của BGH.
   - `id` BIGSERIAL PRIMARY KEY, `post_id` BIGINT REFERENCES posts(id) ON DELETE CASCADE, `reviewer_id` BIGINT REFERENCES users(id), `action` VARCHAR(32) NOT NULL (`SUBMIT`, `APPROVE`, `REJECT`, `REQUEST_REVISION`), `review_notes` TEXT, `action_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP.
5. **`publication_jobs`**: Tác vụ xuất bản bài viết theo lịch hẹn tự động (Asia/Ho_Chi_Minh).
   - `id` BIGSERIAL PRIMARY KEY, `post_id` BIGINT REFERENCES posts(id) ON DELETE CASCADE, `scheduled_publish_time` TIMESTAMPTZ NOT NULL, `status` VARCHAR(20) DEFAULT 'PENDING' (`PENDING`, `EXECUTED`, `CANCELLED`), `executed_at` TIMESTAMPTZ, `error_message` TEXT.
6. **`gallery_items`**: Thư viện hình ảnh hoạt động nhà trường.
   - `id` BIGSERIAL PRIMARY KEY, `title` VARCHAR(255) NOT NULL, `category` VARCHAR(64) DEFAULT 'campus', `image_url` TEXT NOT NULL, `description` TEXT, `created_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP.

---

### 1.9. Phân vùng 9: Thư viện Số & Tiếp nhận Thủ tục Hành chính (Library & Service Requests)
1. **`documents`**: Tài liệu học tập, công văn, biểu mẫu hướng dẫn.
   - `id` BIGSERIAL PRIMARY KEY, `title` VARCHAR(255) NOT NULL, `document_code` VARCHAR(64), `category` VARCHAR(64) NOT NULL, `department_id` VARCHAR(32) REFERENCES departments(id), `current_version` INT DEFAULT 1, `status` VARCHAR(20) DEFAULT 'PUBLISHED', `is_public` BOOLEAN DEFAULT TRUE, `created_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP.
2. **`document_revisions`**: Các phiên bản tệp của tài liệu.
   - `id` BIGSERIAL PRIMARY KEY, `document_id` BIGINT REFERENCES documents(id) ON DELETE CASCADE, `version_number` INT NOT NULL, `file_url` TEXT NOT NULL, `file_size` BIGINT, `mime_type` VARCHAR(64), `effective_from` TIMESTAMPTZ NOT NULL, `effective_to` TIMESTAMPTZ, `change_summary` TEXT, `uploaded_by` BIGINT REFERENCES users(id), `created_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP, UNIQUE(document_id, version_number).
3. **`document_access_rules`**: Quy tắc phân quyền xem và tải tài liệu theo vai trò và phạm vi.
   - `id` BIGSERIAL PRIMARY KEY, `document_id` BIGINT REFERENCES documents(id) ON DELETE CASCADE, `role_id` VARCHAR(32) REFERENCES roles(id), `can_read` BOOLEAN DEFAULT TRUE, `can_download` BOOLEAN DEFAULT FALSE.
4. **`borrowing_requests`**: Đăng ký nhu cầu mượn sách thư viện trường.
   - `id` BIGSERIAL PRIMARY KEY, `user_id` BIGINT REFERENCES users(id), `book_title` VARCHAR(255) NOT NULL, `author` VARCHAR(128), `quantity` INT DEFAULT 1, `request_date` DATE DEFAULT CURRENT_DATE, `status` VARCHAR(20) DEFAULT 'PENDING' (`PENDING`, `APPROVED`, `BORROWED`, `RETURNED`, `REJECTED`), `notes` TEXT.
5. **`administrative_requests`**: Nộp hồ sơ thủ tục hành chính trực tuyến (từ ZIP).
   - `id` BIGSERIAL PRIMARY KEY, `request_code` VARCHAR(32) UNIQUE NOT NULL (`HS-123456`), `request_type` VARCHAR(64) NOT NULL (`Chuyển trường`, `Xin vắng học`, `Cấp bản sao học bạ`), `applicant_name` VARCHAR(128) NOT NULL, `relationship` VARCHAR(64) DEFAULT 'Phụ huynh', `phone` VARCHAR(20) NOT NULL, `email` VARCHAR(128), `student_name` VARCHAR(128) NOT NULL, `student_code` VARCHAR(32), `class_name` VARCHAR(32) NOT NULL, `reason` TEXT NOT NULL, `details` TEXT, `attachment_url` TEXT, `status` VARCHAR(20) DEFAULT 'pending' (`pending`, `processing`, `completed`, `rejected`), `response_note` TEXT, `assigned_department_id` VARCHAR(32) REFERENCES departments(id), `assigned_user_id` BIGINT REFERENCES users(id), `created_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP, `updated_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP.

---

### 1.10. Phân vùng 10: Thông báo, Nhật ký Kiểm toán & Outbox (Events & Audit)
1. **`notifications`**: Thông báo trong hệ thống.
   - `id` BIGSERIAL PRIMARY KEY, `sender_id` BIGINT REFERENCES users(id), `title` VARCHAR(255) NOT NULL, `content` TEXT NOT NULL, `category` VARCHAR(64) DEFAULT 'GENERAL', `priority` VARCHAR(20) DEFAULT 'NORMAL', `created_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP.
2. **`notification_deliveries`**: Bản ghi nhận thông báo tới từng người dùng và trạng thái đọc.
   - `id` BIGSERIAL PRIMARY KEY, `notification_id` BIGINT REFERENCES notifications(id) ON DELETE CASCADE, `recipient_id` BIGINT REFERENCES users(id) ON DELETE CASCADE, `is_read` BOOLEAN DEFAULT FALSE, `read_at` TIMESTAMPTZ, UNIQUE(notification_id, recipient_id).
3. **`audit_logs`**: Nhật ký kiểm toán bảo mật toàn hệ thống.
   - `id` BIGSERIAL PRIMARY KEY, `entity_type` VARCHAR(64) NOT NULL, `entity_id` VARCHAR(64) NOT NULL, `action` VARCHAR(64) NOT NULL, `performed_by_id` BIGINT REFERENCES users(id), `performed_by_name` VARCHAR(128), `role` VARCHAR(32), `details` TEXT, `ip_address` VARCHAR(45), `performed_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP.
4. **`outbox_events`**: Sự kiện đồng bộ giao dịch (Transactional Outbox Pattern).
   - `id` BIGSERIAL PRIMARY KEY, `aggregate_type` VARCHAR(64) NOT NULL, `aggregate_id` VARCHAR(64) NOT NULL, `event_type` VARCHAR(64) NOT NULL, `payload` JSONB NOT NULL, `status` VARCHAR(20) DEFAULT 'PENDING' (`PENDING`, `PROCESSED`, `FAILED`), `retry_count` INT DEFAULT 0, `created_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP, `processed_at` TIMESTAMPTZ.
5. **`site_statistics`**: Thống kê truy cập cổng thông tin theo thời gian thực (từ ZIP prototype).
   - `stat_key` VARCHAR(64) PRIMARY KEY, `stat_value` BIGINT NOT NULL DEFAULT 0, `updated_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP.

---

### 1.11. Phân vùng 11: Chỉ mục Tri thức AI & RAG Corpus (Knowledge Base)
1. **`document_chunks`**: Các đoạn văn bản đã chia nhỏ kèm vector embedding (pgvector).
   - `id` BIGSERIAL PRIMARY KEY, `document_id` BIGINT REFERENCES documents(id) ON DELETE CASCADE, `revision_id` BIGINT REFERENCES document_revisions(id) ON DELETE CASCADE, `chunk_index` INT NOT NULL, `content` TEXT NOT NULL, `token_count` INT NOT NULL, `embedding` vector(384) NOT NULL, `metadata` JSONB NOT NULL, `is_active` BOOLEAN DEFAULT TRUE, `created_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP.
2. **`conversations`**: Phiên hội thoại giữa người dùng và Trợ lý AI.
   - `id` UUID PRIMARY KEY, `user_id` BIGINT REFERENCES users(id), `session_title` VARCHAR(255), `created_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP.
3. **`conversation_messages`**: Tin nhắn trong phiên hội thoại RAG.
   - `id` BIGSERIAL PRIMARY KEY, `conversation_id` UUID REFERENCES conversations(id) ON DELETE CASCADE, `sender_type` VARCHAR(10) NOT NULL (`USER`, `ASSISTANT`), `content` TEXT NOT NULL, `citations` JSONB, `confidence_score` DECIMAL(4, 3), `created_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP.

---

### 1.12. Phân vùng 12: Nghiên cứu Học Đa nhịp Nested Learning (Multi-Rate Research)
1. **`training_samples`**: Bộ dữ liệu 1.200 mẫu gán nhãn + 120 câu OOD.
   - `id` BIGSERIAL PRIMARY KEY, `intent_id` INT NOT NULL CHECK (intent_id >= 1 AND intent_id <= 8), `scenario_id` INT NOT NULL, `text_sample` TEXT NOT NULL, `split_type` VARCHAR(10) NOT NULL (`TRAIN`, `VAL`, `TEST`), `stream_phase` INT NOT NULL (`0` = Init, `1` = Stream 1, `2` = Stream 2), `is_ood` BOOLEAN DEFAULT FALSE.
2. **`ai_feedback_queue`**: Hàng đợi phản hồi từ người dùng chờ cán bộ duyệt nhãn.
   - `id` BIGSERIAL PRIMARY KEY, `query_text` TEXT NOT NULL, `predicted_intent` INT NOT NULL, `confidence` DECIMAL(4, 3), `corrected_intent` INT, `status` VARCHAR(20) DEFAULT 'PENDING' (`PENDING`, `APPROVED`, `REJECTED`), `reviewed_by` BIGINT REFERENCES users(id), `reviewed_at` TIMESTAMPTZ.
3. **`model_checkpoints`**: Lưu trữ checkpoint mô hình huấn luyện đa nhịp.
   - `id` BIGSERIAL PRIMARY KEY, `config_name` VARCHAR(64) NOT NULL, `seed` INT NOT NULL, `phase` INT NOT NULL, `step_count` INT NOT NULL, `weights_path` TEXT NOT NULL, `optimizer_state_path` TEXT NOT NULL, `buffers_state_path` TEXT NOT NULL, `val_macro_f1` DECIMAL(5, 4) NOT NULL, `created_at` TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP.
4. **`experiment_runs`**: Kết quả thực nghiệm đo kiểm 7 cấu hình.
   - `id` BIGSERIAL PRIMARY KEY, `config_name` VARCHAR(64) NOT NULL, `seed` INT NOT NULL, `init_accuracy` DECIMAL(5, 4), `init_f1` DECIMAL(5, 4), `phase1_f1` DECIMAL(5, 4), `phase2_f1` DECIMAL(5, 4), `old_intents_f1` DECIMAL(5, 4), `new_intents_f1` DECIMAL(5, 4), `average_forgetting` DECIMAL(5, 4), `ood_rejection_rate` DECIMAL(5, 4), `inference_latency_ms` DECIMAL(6, 2), `checkpoint_size_kb` INT.

---

## 2. MA TRẬN PHÂN QUYỀN PHÂN CẤP (SCOPED PERMISSION MATRIX)

Mô hình phân quyền kết hợp giữa **Vai trò (Role-Based)** và **Phạm vi dữ liệu (Scope-Based)**: `HasPermission(user, resource, action, context_scope)`.

```text
Phạm vi (Scope):
  ├── GLOBAL: Áp dụng toàn trường (Admin, Hiệu trưởng, Giáo vụ).
  ├── DEPARTMENT: Áp dụng trong phạm vi phòng ban/tổ bộ môn được giao.
  ├── CLASS: Áp dụng riêng cho lớp chủ nhiệm hoặc lớp được phân công.
  ├── SUBJECT: Áp dụng riêng cho môn học được phân công giảng dạy.
  └── STUDENT: Áp dụng riêng cho bản thân học sinh hoặc con đã được xác minh.
```

### Bảng Ma trận Quyền hạn Tổng thể:

| Phân hệ / Tài nguyên | Guest | Student | Guardian (Verified) | Teacher (Bộ môn) | GV Chủ nhiệm | Giám thị | Giáo vụ | Cán bộ Đoàn | BGH | SysAdmin |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Cổng thông tin & Tin tức** | Xem | Xem | Xem | Xem, Soạn tin | Xem, Soạn tin | Xem | Xem, Soạn tin | Quản lý tin Đoàn | Duyệt & Đăng | Cấu hình |
| **Tài khoản & Phân quyền** | - | Xem bản thân | Xem bản thân | Xem bản thân | Xem bản thân | Xem bản thân | Tra cứu GV-HS | Tra cứu Đoàn viên | Tra cứu hồ sơ | Toàn quyền CRUD |
| **Lớp học & Học sinh** | - | Xem lớp mình | Xem lớp con | Xem lớp dạy | Quản lý lớp CN | Xem toàn trường | Quản lý học vụ | Tra cứu chi đoàn | Giám sát | Cấu hình |
| **Điểm danh chuyên cần** | - | Xem bản thân | Xem con | Điểm danh lớp dạy | Quản lý chuyên cần lớp | Quản lý & khóa điểm danh | Tra cứu | - | Giám sát KPI | Audit |
| **Đơn xin phép vắng/trễ** | - | Nộp đơn | Nộp đơn cho con | Xem | Duyệt lớp CN | Duyệt toàn trường | Tra cứu | - | Báo cáo | Audit |
| **Nhập điểm & Sửa điểm** | - | Xem điểm mình | Xem điểm con | Nhập điểm môn dạy | Xem lớp CN | - | Duyệt đề xuất sửa | - | Duyệt sửa điểm | Audit |
| **Bảng điểm SMAS (Demo)** | - | Xem bản thân | Xem con | Xem lớp/môn dạy | Xem lớp CN | - | Tra cứu toàn trường | - | Báo cáo phân loại | Tra cứu kỹ thuật |
| **Lịch dạy, Giáo án, Coi thi** | - | Xem lịch lớp | Xem lịch con | Lập báo giảng, nộp giáo án | Quản lý lịch lớp CN | Xem lịch coi thi | Lập thời khóa biểu, lịch thi | - | Quản lý lịch BGH | Cấu hình |
| **Bài tập về nhà & Chấm điểm** | - | Nộp bài, xem điểm | Xem tiến độ con | Giao & Chấm môn dạy | Xem bài lớp CN | - | - | - | Giám sát | - |
| **Sổ nhận xét học sinh** | - | Xem nhận xét mình | Xem nhận xét con | Góp ý môn học | Viết nhận xét lớp CN | - | - | - | Giám sát | - |
| **Ngân hàng đề & Live Quiz** | - | Thi đấu, luyện tập | - | Soạn đề, mở phòng | Mở phòng lớp CN | - | - | - | - | - |
| **Vòng quay may mắn** | - | - | - | Quay trên lớp | Quay lớp CN | - | - | - | - | - |
| **Đoàn trường & Thi đua** | Xem | Tham gia hoạt động | Xem thi đua con | - | Theo dõi thi đua lớp | Chấm điểm nề nếp | - | Toàn quyền phân hệ Đoàn | Duyệt Bảng vàng | Audit |
| **Thư viện số & Mượn sách** | Xem công khai | Đọc & Đăng ký mượn | Đọc | Đọc & Đăng ký mượn | Đọc & Đăng ký mượn | Đọc | Đọc | Đọc | Đọc | Quản lý tài liệu |
| **Thủ tục hành chính trực tuyến** | Nộp đơn, Tra cứu mã | Nộp đơn | Nộp đơn cho con | - | - | - | Tiếp nhận & Xử lý | - | Giám sát | Cấu hình |
| **Trợ lý AI & RAG** | Hỏi công khai | Hỏi có phân quyền | Hỏi về con | Hỏi nghiệp vụ dạy | Hỏi lớp CN | Hỏi quy chế | Hỏi học vụ | Hỏi phong trào | Tổng hợp & Hỏi BGH | Quản trị AI |
| **Nghiên cứu Học Đa nhịp** | - | - | - | - | - | - | - | - | Xem báo cáo | Quản trị thí nghiệm |

---

## 3. QUY ƯỚC API JAVA /API/V1 & ĐẶC TẢ HỢP ĐỒNG CHUYỂN ĐỔI

> [!NOTE]
> Các đặc tả dưới đây định nghĩa nhóm API chuyển đổi, quy ước thiết kế, và các hợp đồng payload tiêu biểu cho M00. Các DTO chi tiết cuối cùng của tầng mã nguồn Java sẽ được hiện thực hóa và tinh chỉnh theo từng mô-đun tương ứng (M01..M12) trong quá trình triển khai, không tạo rào cản hành chính yêu cầu DTO cuối cùng cho toàn bộ hệ thống ngay tại M00.

### 3.1. Tiêu chuẩn Kỹ thuật
- **Đường dẫn gốc:** `/api/v1/`
- **Phiên làm việc & Bảo mật:**
  - Sử dụng Cookie phiên HTTP-Only: `SESSION`, cấu hình `Secure=true`, `SameSite=Lax`, `HttpOnly=true` trên 01 phiên bản Redis duy nhất.
  - Cơ chế chống giả mạo yêu cầu chéo trang (CSRF): Header `X-XSRF-TOKEN` kết hợp Cookie `XSRF-TOKEN`.
  - Tuyệt đối không lưu Bearer JWT trong `localStorage` trình duyệt.
- **Xử lý Ngoại lệ & Lỗi (RFC 7807 Problem Details):**
  ```json
  {
    "type": "https://api.thptphanvanhon.edu.vn/errors/conflict",
    "title": "Version Conflict",
    "status": 409,
    "detail": "Bản ghi điểm đã được cập nhật bởi một người khác. Vui lòng tải lại dữ liệu trước khi lưu.",
    "instance": "/api/v1/scores/8826",
    "timestamp": "2026-10-31T20:50:00+07:00"
  }
  ```
- **Cấu trúc Phản hồi Chuẩn:**
  ```json
  {
    "success": true,
    "data": { ... },
    "message": "Cập nhật dữ liệu thành công.",
    "meta": {
      "page": 1,
      "size": 20,
      "totalElements": 150,
      "totalPages": 8
    }
  }
  ```
- **Kiểm soát Tương tranh Lạc quan (Optimistic Concurrency Control):**
  - Mọi thao tác sửa đổi điểm số, buổi điểm danh bắt buộc gửi kèm trường `version`. Nếu `version` trong DB lớn hơn, trả về lỗi `409 Conflict`.

---

### 3.2. Danh mục Endpoint Tiêu biểu theo Phân vùng Nghiệp vụ

#### Nhóm 1: Xác thực & Người dùng (`/api/v1/auth`, `/api/v1/users`)
- `POST /api/v1/auth/login`: Đăng nhập bằng username/email + password → Thiết lập Session Cookie.
- `POST /api/v1/auth/logout`: Hủy phiên và xóa Cookie.
- `GET /api/v1/auth/me`: Lấy thông tin người dùng hiện tại, vai trò và danh sách phạm vi quyền hạn (scopes).
- `POST /api/v1/auth/change-password`: Đổi mật khẩu cá nhân.
- `POST /api/v1/auth/reset-password-request`: Yêu cầu gửi email đặt lại mật khẩu.
- `GET /api/v1/admin/users`: [Admin, BGH] Danh sách người dùng (hỗ trợ phân trang, lọc theo vai trò).
- `POST /api/v1/admin/users`: [Admin] Tạo tài khoản mới.
- `PUT /api/v1/admin/users/{id}/role`: [Admin] Gán vai trò và phạm vi dữ liệu (`UserRoleScope`).

#### Nhóm 2: Cấu trúc Học vụ & Học sinh (`/api/v1/classes`, `/api/v1/students`)
- `GET /api/v1/classes`: Danh sách lớp học theo năm học.
- `POST /api/v1/classes`: [Giáo vụ, Admin] Tạo lớp học mới.
- `GET /api/v1/students`: Danh sách học sinh theo khối/lớp.
- `POST /api/v1/students/import-csv`: [Giáo vụ] Tải lên tệp CSV học sinh kèm xác thực và báo cáo dòng lỗi.
- `POST /api/v1/guardians/verify-link`: [Giáo vụ, GVCN] Phê duyệt liên kết Phụ huynh - Học sinh.

#### Nhóm 3: Chuyên cần & Đơn xin phép (`/api/v1/attendance-sessions`, `/api/v1/leave-requests`)
- `GET /api/v1/attendance-sessions`: Lấy buổi điểm danh theo ngày, buổi và lớp.
- `PUT /api/v1/attendance-sessions/{id}/batch-save`: Lưu trạng thái điểm danh cả lớp (kèm `version`).
- `PUT /api/v1/attendance-sessions/{id}/lock`: [Giám thị, GVCN] Khóa sổ điểm danh.
- `PUT /api/v1/attendance-records/{id}/edit`: Chỉnh sửa trạng thái sau khóa (bắt buộc kèm `edit_reason`).
- `POST /api/v1/leave-requests`: [Phụ huynh, Học sinh] Nộp đơn xin phép vắng/trễ học.
- `PUT /api/v1/leave-requests/{id}/review`: [GVCN, Giám thị] Phê duyệt hoặc từ chối đơn xin phép.

#### Nhóm 4: Bảng điểm SMAS Demo & Đề xuất sửa điểm (`/api/v1/assessments`, `/api/v1/scores`)
- `GET /api/v1/scores/class/{classId}/subject/{subjectId}`: Lấy bảng điểm chuẩn SMAS theo môn và lớp (chỉ nhân sự được phân công).
- `PUT /api/v1/scores/batch-save`: [GV Bộ môn] Lưu điểm kiểm tra (kiểm tra khoảng [0.0, 10.0] và `version`).
- `PUT /api/v1/assessments/{id}/publish`: [GV Bộ môn, Giáo vụ] Công bố cột điểm cho học sinh/phụ huynh xem.
- `POST /api/v1/score-change-requests`: [GV Bộ môn] Gửi đề xuất xin sửa điểm sau công bố kèm lý do.
- `PUT /api/v1/score-change-requests/{id}/resolve`: [Giáo vụ, BGH] Phê duyệt/từ chối đề xuất sửa điểm.
- `GET /api/v1/scores/my-grades`: [Học sinh, Phụ huynh đã xác minh] Tra cứu bảng điểm cá nhân bảo mật.

#### Nhóm 5: Bài tập Về nhà, Sổ Nhận xét & Live Quiz (`/api/v1/teacher`, `/api/v1/student`)
- `GET /api/v1/teacher/assignments`: Lấy danh sách bài tập đã giao kèm thống kê số lượng nộp bài.
- `POST /api/v1/teacher/assignments`: Giao bài tập về nhà mới (lớp, môn, tiêu đề, mô tả, hạn nộp, tệp đính kèm).
- `GET /api/v1/student/assignments`: Học sinh lấy danh sách bài tập của lớp mình.
- `POST /api/v1/student/assignments/{id}/submit`: Học sinh nộp bài tập (nội dung, tệp đính kèm).
- `PUT /api/v1/teacher/assignments/submissions/{id}/grade`: Giáo viên chấm điểm bài nộp và gửi nhận xét.
- `GET /api/v1/teacher/comments`: Sổ nhận xét học sinh của Giáo viên Chủ nhiệm.
- `PUT /api/v1/teacher/comments/{studentId}`: Cập nhật nhận xét hạnh kiểm, học lực học sinh.
- `GET /api/v1/teacher/games`: Danh sách các phòng đấu trường Quiz đã tạo.
- `POST /api/v1/teacher/games/create`: Tạo phòng Quiz mới (môn học SGK 12, lớp, thời gian, sinh mã PIN).
- `GET /api/v1/student/games/join`: Học sinh tham gia phòng đấu trường bằng mã PIN (`PVH-xxxx`).
- `GET /api/v1/student/games/poll/{pin}`: REST Polling lấy trạng thái câu hỏi hiện tại và thứ hạng phòng game.

#### Nhóm 6: Công tác Đoàn Trường & Thi đua (`/api/v1/youth`, `/api/v1/principal/achievements`)
- `GET /api/v1/youth/overview`: Số liệu tổng quan Đoàn trường, số hoạt động, điểm danh, nội dung chờ duyệt.
- `GET /api/v1/youth/members`: Danh sách đoàn viên (lọc theo chi đoàn, trạng thái).
- `POST /api/v1/youth/activities`: Đăng ký kế hoạch hoạt động phong trào thanh niên mới.
- `PUT /api/v1/youth/activities/{id}/status`: [Đoàn trường, BGH] Phê duyệt hoạt động phong trào.
- `POST /api/v1/youth/emulation/adjust`: Cán bộ Đoàn / Sao đỏ cộng hoặc trừ điểm thi đua nề nếp lớp tuần này.
- `GET /api/v1/youth/emulation/rankings`: Bảng xếp hạng thi đua tuần/tháng và danh sách Hạng 1, 2, 3 (Podium).
- `POST /api/v1/principal/achievements`: BGH phê duyệt Bảng vàng danh hiệu và vinh danh học sinh.

#### Nhóm 7: Thủ tục Hành chính Trực tuyến (`/api/v1/public/admin-requests`, `/api/v1/admin/admin-requests`)
- `POST /api/v1/public/admin-request`: Nộp hồ sơ dịch vụ công trực tuyến → Nhận mã tra cứu `HS-xxxxxx`.
- `GET /api/v1/public/admin-requests?code=...`: Tra cứu trạng thái tiến độ xử lý bằng mã bí mật (chỉ trả về hồ sơ tương ứng, tuyệt đối không trả danh sách hàng loạt).
- `GET /api/v1/admin/admin-requests`: [Văn phòng, BGH] Danh sách hồ sơ cần xử lý.
- `PUT /api/v1/admin/admin-requests/{id}`: Cập nhật tiến độ xử lý hồ sơ và phản hồi công dân.

---

## 4. GIAO THỨC TÍCH HỢP NỘI BỘ JAVA — PYTHON AI SERVICE (SIGNED CONTEXT FLOW)

Dịch vụ AI Python (`ai-service`) vận hành ở mạng nội bộ (Internal Service), tuyệt đối **không mở cổng trực tiếp ra Internet hoặc cho trình duyệt gọi vào**. Mọi tương tác của người dùng đều bắt buộc đi qua tầng kiểm soát của Java.

```mermaid
sequenceDiagram
    autonumber
    actor User as Trình duyệt (React)
    participant Java as Java Business Backend
    participant DB as PostgreSQL + pgvector
    participant AI as Python AI Service (FastAPI)
    participant LLM as OpenAI Responses API

    User->>Java: POST /api/v1/ai/ask (câu hỏi, conversationId)
    Note over Java: 1. Xác thực Session Cookie & Scoped Roles
    Java->>AI: POST /internal/ai/retrieve (query, scopeMetadata, topK=10)<br/>Header: Authorization: Bearer <signed-service-context-token>
    AI->>DB: Tìm kiếm Hybrid (Vector L2 + BM25 Keyword)
    DB-->>AI: Danh sách ứng viên (candidate chunks)
    AI-->>Java: Trả về candidate chunk IDs, docId, version, text preview
    
    Note over Java: 2. Java Authorize & Current Validity Check:<br/>- Kiểm tra tài liệu còn hiệu lực (effective date)?<br/>- Kiểm tra tài liệu có bị thu hồi (revoked)?<br/>- Kiểm tra quyền đọc của User theo Scope?
    
    alt Không có tài liệu hợp lệ
        Java-->>User: Trả lời: "Thiếu dữ liệu căn cứ được cấp phép để trả lời."
    else Có tài liệu hợp lệ
        Java->>AI: POST /internal/ai/generate (approvedChunks, query)<br/>Header: Authorization: Bearer <signed-service-context-token>
        AI->>LLM: Gọi LLM với cấu trúc cố định (Structured Output)
        LLM-->>AI: Nội dung câu trả lời + Citation Chunk IDs
        AI-->>Java: Trả về generatedAnswer, citations, confidence
        
        Note over Java: 3. Java Revalidate Check:<br/>- Kiểm tra lại nguồn có bị thu hồi giữa chừng?<br/>- Ánh xạ đường dẫn tệp thật an toàn
        Java-->>User: Trả lời hoàn chỉnh + Nguồn trích dẫn có phiên bản
    end
```

### 4.1. Chuẩn Token Ngữ cảnh Dịch vụ Có Chữ ký (Signed Service-Context Token)
Thay vì sử dụng công thức mã băm tự chế không chuẩn tắc, hệ thống áp dụng tiêu chuẩn token dịch vụ có chữ ký số (Signed Service-Context Token) dựa trên chuẩn công nghiệp **JWT/JWS** (RFC 7519 / RFC 7515), được xác thực thông qua các thư viện bảo mật tiêu chuẩn đã được kiểm chứng (`nimbus-jose-jwt` phía Spring Boot và `PyJWT` / `authlib` phía FastAPI):
- **Cấu trúc Claims bắt buộc:**
  - `iss` (Issuer): `pvh-business-backend` (định danh dịch vụ phát hành Java).
  - `aud` (Audience): `pvh-ai-service` (định danh dịch vụ nhận Python).
  - `iat` (Issued At): Thời điểm tạo token theo chuẩn UNIX timestamp.
  - `exp` (Expiration Time): Thời điểm hết hạn, thời gian sống tối đa $\le 60$ giây ($\text{exp} - \text{iat} \le 60s$).
  - `mth` (HTTP Method): Phương thức yêu cầu (`POST`).
  - `uri` (Request URI): Đường dẫn endpoint gọi đến (`/internal/ai/retrieve` hoặc `/internal/ai/generate`).
  - `bhash` (Body Hash): Mã băm SHA-256 của toàn bộ nội dung request body (`SHA-256(payload)`).
  - `auth_doc_revs`: Danh sách mảng các ID phiên bản tài liệu (`authorized source revisions`) đã được Java thẩm tra quyền hợp lệ trước khi chuyển tiếp.
  - `sub` (Subject): Định danh người dùng thực hiện yêu cầu (`userId`).
  - `scope`: Thông tin phạm vi quyền hạn đã xác minh của người dùng.
- **Quy tắc xác thực nghiêm ngặt phía Python:**
  - Python sử dụng thư viện JWT/JWS tiêu chuẩn kiểm tra chữ ký khóa dùng chung (hoặc cặp khóa bất đối xứng), kiểm tra `exp` (từ chối ngay lập tức nếu quá 60s), đối chiếu `iss` và `aud`.
  - Python tính toán lại mã băm của request body và so khớp với claim `bhash`, đối chiếu phương thức và URI thực tế; nếu không khớp, lập tức trả về lỗi `401 Unauthorized` hoặc `403 Forbidden`.
  - Tuyệt đối không đề xuất hay chấp nhận bất kỳ cơ chế mật mã tự chế (never propose custom cryptography) hoặc header phạm vi quyền hạn chưa ký (unsigned scope header).
- **Ranh giới nghiệp vụ & Kiểm thử:**
  - Java vẫn hoàn toàn nắm giữ quyền nghiệp vụ: thẩm định danh sách ứng viên (authorizes candidates) trước khi gửi sang Python, và kiểm tra tái thẩm định các nguồn trích dẫn cuối cùng (revalidates final citations) trước khi trả câu trả lời cho trình duyệt.
  - Các ca kiểm thử tích hợp chi tiết (Integration Tests) cho luồng token này thuộc phạm vi hiện thực của mô-đun M11.

### 4.2. Bảo vệ Câu hỏi Hồ sơ Cá nhân
Khi người dùng hỏi về điểm số hoặc chuyên cần cá nhân (ví dụ: *"Học kỳ 1 con tôi được bao nhiêu điểm Toán?"*), Java nhận diện và **chuyển hướng trực tiếp sang API nghiệp vụ nội bộ** với câu trả lời định dạng mẫu (Template Response). Tuyệt đối **không đưa hồ sơ cá nhân vào kho tài liệu vector dùng chung** để tránh rò rỉ dữ liệu qua prompt extraction.

---

## 5. THIẾT KẾ CHI TIẾT NGHIÊN CỨU HỌC ĐA NHỊP (NESTED LEARNING & MULTI-RATE PARAMETER LEARNER)

Thực hiện chuẩn hóa và làm rõ các giá trị mặc định còn thiếu của đề cương nghiên cứu nhằm đảm bảo tính tái lập 100% (Reproducibility):

### 5.1. Cấu hình Cố định của Mô hình
1. **Bộ mã hóa (Text Encoder):**
   - Mô hình: `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2`.
   - Trọng số: **Cố định hoàn toàn (Frozen)**, không fine-tune backbone.
   - Vector Embedding: 384 chiều, chuẩn hóa độ dài L2 norm ($||v||_2 = 1.0$).
2. **Khối mạng Học tham số (3-MLP Ensemble):**
   - Ba mạng độc lập: Khối 1 (Nhanh), Khối 2 (Vừa), Khối 3 (Chậm).
   - Kiến trúc mỗi khối: `Linear(384 -> 128) -> ReLU -> Linear(128 -> 8)`.
   - Khởi tạo: Cả 3 khối sao chép cùng một checkpoint sau pha Khởi tạo (Phase 0).
   - Tổng hợp suy luận: Trung bình xác suất Softmax:
     $$P(y|x) = \frac{1}{3} P_1(y|x) + \frac{1}{3} P_2(y|x) + \frac{1}{3} P_3(y|x)$$
3. **Nhịp Cập nhật Tham số (Update Rhythms):**
   - **Khối 1 (Fast):** Cập nhật sau mỗi **1 minibatch** mới.
   - **Khối 2 (Medium):** Cập nhật sau mỗi **4 minibatch** mới.
   - **Khối 3 (Slow):** Cập nhật sau mỗi **8 minibatch** mới.

### 5.2. Chuẩn hóa Các Siêu Tham số Thực nghiệm (Explicit Resolved Defaults)
Để loại bỏ mọi phỏng đoán mơ hồ trong quá trình cài đặt, quy định rõ các giá trị tham số kỹ thuật:
- **Bộ tối ưu (Optimizer):** `AdamW`, learning rate $\eta = 0.001$, weight decay $\lambda = 0.01$, $\beta_1 = 0.9, \beta_2 = 0.999, \epsilon = 1e-8$.
- **Kích thước Minibatch Dòng dữ liệu:** Kích thước minibatch dòng dữ liệu chung cố định là $B = 8$ mẫu; tuyệt đối không bỏ rơi bất kỳ mẫu mới nào (no fresh sample is dropped) và giữ nguyên vẹn thứ tự dòng dữ liệu đã định sẵn (stream order preserved).
- **Cắt tỉa Gradient (Gradient Clipping):** Max Norm = $1.0$.
- **Quản lý Bộ đệm Cập nhật (FIFO Buffer Management):**
  - Khối 2 giữ bộ đệm chứa tối đa 4 minibatch ($4 \times 8 = 32$ mẫu).
  - Khối 3 giữ bộ đệm chứa tối đa 8 minibatch ($8 \times 8 = 64$ mẫu).
  - Khi đến nhịp, khối thực hiện đúng **1 bước tối ưu (1 optimizer step)** trên hàm mất mát Cross-Entropy trung bình của toàn bộ mẫu trong đệm, sau đó **xóa rỗng đệm** để nhận dữ liệu mới.
- **Baseline Replay Buffer & Cập nhật Dòng Dữ liệu:**
  - Quy tắc dòng dữ liệu: Kích thước minibatch dòng dữ liệu chung cố định là $B = 8$ mẫu; tuyệt đối không bỏ rơi mẫu mới nào (no fresh sample is dropped) và không thay đổi thứ tự dòng dữ liệu (stream order preserved).
  - Thuật toán cập nhật Replay:
    1. Tại mỗi bước dòng dữ liệu, xử lý toàn bộ 8 mẫu mới.
    2. Khi bộ đệm reservoir chưa có mẫu (giai đoạn đầu), chỉ tính hàm mất mát trên 8 mẫu mới: $\mathcal{L} = \mathcal{L}_{\text{new}}$.
    3. Khi reservoir đã có dữ liệu (non-empty), lấy mẫu ngẫu nhiên 8 ví dụ từ quá khứ trong reservoir và kết hợp hàm mất mát trung bình mẫu mới và trung bình mẫu replay với trọng số bằng nhau cho đúng **1 bước tối ưu duy nhất (ONE optimizer step)**:
       $$\mathcal{L} = 0.5 \cdot \overline{\mathcal{L}}_{\text{new}} + 0.5 \cdot \overline{\mathcal{L}}_{\text{replay}}$$
    4. Sau bước tối ưu, đưa 8 mẫu mới hiện tại vào bộ đệm reservoir (sức chứa tối đa 64 mẫu) theo thuật toán Reservoir Sampling chuẩn.
    5. Đánh giá chi phí tính toán: Minibatch dòng dữ liệu đầu vào luôn giữ nguyên 8 mẫu, trong khi baseline Replay tính toán thêm 8 mẫu từ quá khứ (tổng 16 mẫu được forward/backward tại mỗi bước có replay); báo cáo đo lường chi phí tính toán, thời gian cập nhật và số lượng phép tính (compute/update cost) một cách minh bạch.
    6. Tuyệt đối không cho bất kỳ mẫu nào từ tập kiểm tra (Test) hoặc xác thực (Validation) đi vào bộ đệm reservoir.
    7. Trạng thái của bộ đệm reservoir và trạng thái sinh số ngẫu nhiên (RNG state) bắt buộc phải được lưu đầy đủ trong checkpoint.

### 5.3. Cách ly Dữ liệu Theo Nhóm Tình huống (Group-Split Isolation)
- **8 Ý định phân loại:**
  1. `TUYEN_SINH`: Tuyển sinh và đăng ký nhập học.
  2. `GIAO_VU`: Kế hoạch đào tạo, học vụ, thời khóa biểu, hồ sơ lớp.
  3. `CHUYEN_CAN`: Điểm danh, xin phép vắng học và đi trễ.
  4. `CHUYEN_MON`: Điểm số, môn học, giáo án và kiểm tra.
  5. `THU_VIEN`: Mượn trả sách, tài liệu học tập điện tử.
  6. `VAN_PHONG`: Thủ tục hành chính một cửa, học bạ, xác nhận học sinh.
  7. `BAN_GIAM_HIEU`: Lịch công tác, chỉ đạo, phản ánh đến BGH.
  8. `TAI_KHOAN`: Quên mật khẩu, hỗ trợ kỹ thuật, lỗi hệ thống.
- **Cơ chế Phân tách Chống rò rỉ dữ liệu:**
  - Mỗi ý định có **30 tình huống gốc**, mỗi tình huống có **5 cách diễn đạt khác nhau** $\rightarrow 150$ mẫu/ý định $\times 8 = 1.200$ mẫu.
  - Phân tách theo tỷ lệ 60% Train (18 tình huống = 90 mẫu) / 20% Val (6 tình huống = 30 mẫu) / 20% Test (6 tình huống = 30 mẫu).
  - **Quy tắc tuyệt đối:** Toàn bộ 5 cách diễn đạt của cùng 1 tình huống gốc bắt buộc phải nằm chung trong cùng một tập (Train, Val hoặc Test). Tuyệt đối không xé lẻ các cách diễn đạt sang hai tập khác nhau để loại bỏ rò rỉ ngữ nghĩa.
- **Dữ liệu Ngoài phạm vi (Out-of-Domain - OOD):**
  - Gồm 120 câu hỏi không thuộc 8 ý định trường học.
  - Chia đều: 60 câu vào tập Val, 60 câu vào tập Test.
  - Ngưỡng từ chối tin cậy (Confidence Rejection Threshold $\tau$) được tinh chỉnh và lựa chọn duy nhất trên tập Val sau khi kết thúc Phase 2, sau đó **khóa cố định** trước khi đo trên tập Test.

### 5.4. Dòng Dữ liệu Học Liên tục (Continuous Learning Stream)
- **Phase 0 (Khởi tạo):** 4 ý định nền $\times 60$ mẫu train $= 240$ mẫu. Huấn luyện 20 epochs. Lưu checkpoint gốc.
- **Phase 1 (Đợt 1):** 2 ý định mới $\times 90$ mẫu $+ 60$ mẫu diễn đạt mới của 4 ý định cũ $= 240$ mẫu. Huấn luyện theo dòng tuần tự 1 lượt (Single pass).
- **Phase 2 (Đợt 2):** 2 ý định cuối cùng $\times 90$ mẫu $+ 60$ mẫu diễn đạt mới của 6 ý định trước $= 240$ mẫu. Huấn luyện theo dòng tuần tự 1 lượt.

### 5.5. Bảy Cấu hình Đối chứng & Đánh giá
Thực hiện chạy thực nghiệm trên **3 hạt ngẫu nhiên độc lập (seeds 42, 43, 44)**:
1. `MLP_FIXED`: MLP cố định sau Phase 0, không cập nhật khi có dữ liệu mới.
2. `MLP_SINGLE_STEP`: Một MLP cập nhật liên tục sau mỗi 1 minibatch (8 mẫu mới).
3. `MLP_REPLAY`: Một MLP cập nhật kết hợp bộ đệm Replay 64 mẫu (8 mẫu mới + 8 mẫu replay khi reservoir khả dụng).
4. `MLP_EQUIVALENT_PARAMS`: Một MLP lớn $384 \to 384 \to 8$ (số tham số gần tương đương 3 MLP nhỏ gộp lại).
5. `MLP_RHYTHM_1_1_1`: Ba MLP cùng cập nhật nhịp 1/1/1 (đối chứng tác dụng của cấu trúc đa nhịp).
6. `MLP_MULTI_RATE_1_4_8`: **Cấu hình nghiên cứu chính** (Ba MLP cập nhật nhịp 1, 4, 8).
7. `MLP_ABLATION_NO_SLOW`: Cấu hình ablation bỏ khối cập nhật chậm (chỉ giữ hai khối cập nhật nhịp 1 và nhịp 4). Tổng hợp suy luận sử dụng trung bình xác suất với trọng số bằng nhau 1/2:
   $$P(y|x) = 0.5 \cdot P_1(y|x) + 0.5 \cdot P_2(y|x)$$

### 5.6. Lưu trữ Checkpoint Đầy đủ
Mỗi checkpoint lưu trữ bắt buộc phải bao gồm:
- Trọng số các lớp Linear của các mạng đang hoạt động.
- Trạng thái của các bộ tối ưu AdamW (`optimizer.state_dict()`).
- Bộ đếm bước huấn luyện hiện tại (`step_count`, `batch_counter`).
- Các mẫu dữ liệu đang chờ trong bộ đệm FIFO của Khối 2 và Khối 3.
- Dữ liệu trong bộ đệm Reservoir (với cấu hình Replay) và toàn bộ trạng thái sinh số ngẫu nhiên (RNG states của PyTorch, NumPy, Python standard random).
Điều này đảm bảo khi hệ thống gặp sự cố khởi động lại, quá trình học có thể phục hồi chính xác từng phép toán tối ưu và tái lập 100% trên 3 seed mà không làm thay đổi thuật toán cố định 1/4/8 hay dòng dữ liệu ban đầu.

### 5.7. Mục tiêu Đo lường Thực nghiệm & Nguyên tắc Khoa học
- **Chỉ tiêu định lượng ban đầu (theo đề cương gốc):** Macro-F1 phân loại định tuyến đạt từ 0.80 trở lên; độ đúng câu trả lời RAG đạt từ 85% trở lên; ít nhất 90% nguồn trích dẫn hỗ trợ nội dung trả lời tương ứng.
- **Ngăn chặn rò rỉ dữ liệu (Hard Gate):** Tuyệt đối không để lộ dữ liệu ngoài phạm vi phân quyền (Zero unauthorized disclosure) trên bộ kiểm thử bảo mật đã định nghĩa; đây là cổng kiểm soát cứng bắt buộc vượt qua.
- **Đánh giá OOD trung thực:** Năng lực từ chối câu hỏi ngoài phạm vi được đo kiểm thực tế trên tập Test với ngưỡng đã khóa từ tập Val; không đưa ra cam kết võ đoán 100% từ chối OOD.
- **Kỷ luật nghiên cứu khoa học:** Kết quả thực nghiệm (bao gồm cả kết quả âm nếu cấu hình 1/4/8 không vượt trội các baseline) phải được lưu giữ và báo cáo trung thực. Checkpoint mô hình phục vụ sản phẩm được lựa chọn hoàn toàn dựa trên validation loss/F1; không áp đặt điều kiện tiên quyết rằng cấu hình đa nhịp phải đánh bại mọi baseline.

---

## 6. CHIẾN LƯỢC MIGRATION SCHEMA VÀ SINH DỮ LIỆU MẪU (SYNTHETIC FIXTURES)

### 6.1. Quản lý Migration bằng Flyway
- Toàn bộ cấu trúc bảng và chỉ mục được quản lý thông qua các tệp SQL phiên bản trong thư mục `backend/src/main/resources/db/migration/`:
  - `V1__init_core_identity.sql`: Bảng tài khoản, phân quyền, phòng ban.
  - `V2__init_academic_structure.sql`: Bảng năm học, lớp, môn, học sinh, phân công.
  - `V3__init_attendance_and_absence.sql`: Bảng điểm danh và đơn xin nghỉ.
  - `V4__init_grades_and_schedules.sql`: Bảng điểm số, bảng điểm SMAS demo, lịch báo giảng, giáo án, coi thi.
  - `V5__init_interactive_learning.sql`: Bảng bài tập về nhà, sổ nhận xét, ngân hàng đề, live quiz.
  - `V6__init_youth_union.sql`: Bảng đoàn trường, chi đoàn, điểm thi đua, bảng vàng.
  - `V7__init_cms_and_library.sql`: Bảng bài viết, thủ tục hành chính, thư viện số.
  - `V8__init_notifications_and_audit.sql`: Bảng thông báo, audit log, outbox.
  - `V9__init_ai_and_pgvector.sql`: Tiện ích vector, bảng chunks, lịch sử chat.
- **Quy tắc vận hành Flyway chính xác:**
  - Các tệp migration có phiên bản (`V__*.sql`) chỉ được áp dụng **đúng 01 lần duy nhất** theo thứ tự tăng dần.
  - Khi khởi động lại ứng dụng, Flyway kiểm tra mã băm checksum đối chiếu với bảng lịch sử `flyway_schema_history` và bảo tồn nguyên vẹn cơ sở dữ liệu hiện có; tuyệt đối không thực thi lại các tệp SQL đã áp dụng.
  - Tác vụ nạp dữ liệu mẫu tổng hợp (synthetic demo seeding) được tách riêng biệt khỏi các migration cấu trúc (qua script seed riêng hoặc repeatable migrations `R__*.sql`) để có thể chạy lặp lại tạo dữ liệu thử nghiệm mà không làm biến đổi cấu trúc bảng.

### 6.2. Bộ Dữ liệu Mẫu Tổng hợp (Synthetic Fixtures)
- Tuyệt đối không sử dụng dữ liệu cá nhân thật của học sinh, phụ huynh hay giáo viên Trường THPT Phan Văn Hớn.
- Hệ thống xây dựng công cụ sinh dữ liệu mẫu hợp lý (Realistic Synthetic Seed):
  - **Tài khoản mẫu:** 1 Hiệu trưởng, 1 Admin kỹ thuật, 2 Cán bộ Giáo vụ, 1 Giám thị, 1 Bí thư Đoàn trường, 10 Giáo viên (phủ đủ các tổ chuyên môn, có GVCN 12A1), 120 Học sinh (chia đều 3 khối 10, 11, 12; lớp 12A1 có 40 học sinh), 80 Phụ huynh đã xác minh liên kết.
  - **Dữ liệu điểm mẫu:** Bảng điểm SMAS demo hoàn chỉnh cho Lớp 12A1 môn Toán, Lý, Hóa, Văn, Anh với đầy đủ các cột điểm miệng, 15 phút, 1 tiết, giữa kỳ và cuối kỳ.
  - **Dữ liệu chuyên cần & Lịch:** Lịch báo giảng 5 tiết/ngày từ Thứ Hai đến Thứ Sáu, dữ liệu điểm danh 14 ngày gần nhất của các lớp, 6 đơn xin nghỉ học ở các trạng thái khác nhau.
  - **Dữ liệu thi đua Đoàn:** Bảng điểm thi đua tuần 1 đến tuần 8 của 12 chi đoàn, lịch sử cộng trừ điểm nề nếp minh bạch, bục vinh danh cấp bậc học sinh.
  - **Corpus RAG mẫu:** 45 tài liệu mô phỏng chuẩn format trường học (quy định tuyển sinh, thủ tục chuyển trường, quy chế kiểm tra đánh giá, hướng dẫn sử dụng thư viện), trong đó có 12 cặp tài liệu thể hiện sự thay đổi phiên bản theo thời gian để kiểm tra năng lực nhận diện văn bản hết hiệu lực của AI.
