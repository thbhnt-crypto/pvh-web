-- V36: Sổ đầu bài điện tử, Lịch báo giảng giáo viên & Phân phối chương trình (PPCT) mô phỏng (AGY-BE-M8)

CREATE TABLE curriculum_lessons (
    id BIGSERIAL PRIMARY KEY,
    subject_id VARCHAR(32) NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
    grade SMALLINT NOT NULL CHECK (grade BETWEEN 10 AND 12),
    term_number SMALLINT NOT NULL CHECK (term_number IN (1, 2)),
    lesson_no SMALLINT NOT NULL CHECK (lesson_no > 0),
    chapter_title VARCHAR(200) NOT NULL,
    lesson_title VARCHAR(300) NOT NULL,
    notes VARCHAR(500),
    UNIQUE (subject_id, grade, term_number, lesson_no)
);
CREATE INDEX idx_curriculum_lessons_lookup ON curriculum_lessons(subject_id, grade, term_number, lesson_no);

-- Khởi tạo danh mục PPCT tham chiếu đầu sách giáo khoa đang dùng trong thư viện số (lib_textbooks series='thong-nhat');
-- ghi rõ nhãn "minh họa — cần tổ chuyên môn cập nhật PPCT" và không chép nội dung sách.
INSERT INTO curriculum_lessons (subject_id, grade, term_number, lesson_no, chapter_title, lesson_title, notes)
SELECT
    s.id,
    g.grade::smallint,
    t.term_no::smallint,
    n.seq::smallint,
    LEFT(
        'Chủ đề ' || (((n.seq - 1) / 6) + 1) || ' — '
        || COALESCE(tb.title, s.name || ' ' || g.grade),
        200
    ),
    LEFT(
        'Tiết ' || n.seq || ': ' || COALESCE(tb.title, s.name || ' lớp ' || g.grade)
        || ' — Bài ' || (((n.seq - 1) % 6) + 1)
        || ' (minh họa — cần tổ chuyên môn cập nhật PPCT)',
        300
    ),
    CASE
        WHEN tb.title IS NOT NULL THEN LEFT('Theo đầu sách thư viện: ' || tb.title || ' (' || tb.publisher || ') — minh họa, cần tổ chuyên môn cập nhật PPCT.', 500)
        ELSE 'Tên bài minh họa — cần tổ chuyên môn cập nhật PPCT.'
    END
FROM subjects s
CROSS JOIN (VALUES (10), (11), (12)) AS g(grade)
CROSS JOIN (VALUES (1), (2)) AS t(term_no)
LEFT JOIN LATERAL (
    SELECT lt.title, lt.publisher
    FROM lib_textbooks lt
    WHERE lt.subject_id = s.id
      AND lt.grade = g.grade
      AND lt.series = 'thong-nhat'
    ORDER BY lt.ordinal ASC, lt.id ASC
    LIMIT 1
) tb ON TRUE
CROSS JOIN LATERAL generate_series(1, GREATEST(18, COALESCE(s.periods_per_week, 2) * 18)) AS n(seq)
WHERE s.id <> 'CHUYEN_DE'
ON CONFLICT (subject_id, grade, term_number, lesson_no) DO NOTHING;

CREATE TABLE lesson_log_weeks (
    id BIGSERIAL PRIMARY KEY,
    class_id BIGINT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    term_id BIGINT NOT NULL REFERENCES terms(id) ON DELETE CASCADE,
    week_number SMALLINT NOT NULL CHECK (week_number BETWEEN 1 AND 45),
    week_start DATE NOT NULL,
    week_end DATE NOT NULL CHECK (week_end >= week_start),
    status VARCHAR(16) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'APPROVED')),
    homeroom_note VARCHAR(1000),
    approved_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    approved_at TIMESTAMPTZ,
    review_notes VARCHAR(1000),
    reopened_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    reopened_at TIMESTAMPTZ,
    reopen_reason VARCHAR(1000),
    version BIGINT NOT NULL DEFAULT 0,
    UNIQUE (class_id, week_start),
    UNIQUE (class_id, term_id, week_number)
);
CREATE INDEX idx_lesson_log_weeks_term ON lesson_log_weeks(term_id, status, week_start);

CREATE TABLE lesson_logs (
    id BIGSERIAL PRIMARY KEY,
    term_id BIGINT NOT NULL REFERENCES terms(id) ON DELETE CASCADE,
    class_id BIGINT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    week_id BIGINT NOT NULL REFERENCES lesson_log_weeks(id) ON DELETE CASCADE,
    lesson_date DATE NOT NULL,
    day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 1 AND 6),
    session VARCHAR(10) NOT NULL CHECK (session IN ('MORNING', 'AFTERNOON')),
    period_no SMALLINT NOT NULL CHECK (period_no BETWEEN 1 AND 5),
    timetable_entry_id BIGINT REFERENCES timetable_entries(id) ON DELETE SET NULL,
    subject_id VARCHAR(32) NOT NULL REFERENCES subjects(id),
    kind VARCHAR(12) NOT NULL DEFAULT 'LESSON' CHECK (kind IN ('LESSON', 'SALUTE', 'HOMEROOM')),
    lesson_mode VARCHAR(16) NOT NULL DEFAULT 'REGULAR' CHECK (lesson_mode IN ('REGULAR', 'SUBSTITUTE', 'MAKEUP')),
    scheduled_teacher_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    actual_teacher_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    room_id BIGINT REFERENCES rooms(id) ON DELETE SET NULL,
    ppct_lesson_no SMALLINT CHECK (ppct_lesson_no IS NULL OR ppct_lesson_no > 0),
    planned_title VARCHAR(300),
    teaching_aids VARCHAR(500),
    lesson_title VARCHAR(300),
    comment VARCHAR(2000),
    rating VARCHAR(2) CHECK (rating IS NULL OR rating IN ('A', 'B', 'C', 'D')),
    absent_count SMALLINT NOT NULL DEFAULT 0 CHECK (absent_count >= 0),
    substitute_reason VARCHAR(500),
    status VARCHAR(16) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'RECORDED', 'SIGNED')),
    signed_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    signed_at TIMESTAMPTZ,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (session, period_no) REFERENCES timetable_periods(session, period_no),
    UNIQUE (class_id, lesson_date, session, period_no),
    UNIQUE (timetable_entry_id, lesson_date)
);
CREATE INDEX idx_lesson_logs_actual_teacher_date ON lesson_logs(actual_teacher_id, lesson_date, session, period_no);
CREATE INDEX idx_lesson_logs_scheduled_teacher_date ON lesson_logs(scheduled_teacher_id, lesson_date);
CREATE INDEX idx_lesson_logs_week_grid ON lesson_logs(week_id, day_of_week, session, period_no);
CREATE INDEX idx_lesson_logs_term_stats ON lesson_logs(term_id, status, lesson_mode);

CREATE TABLE lesson_log_absences (
    lesson_log_id BIGINT NOT NULL REFERENCES lesson_logs(id) ON DELETE CASCADE,
    student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    absence_status VARCHAR(24) NOT NULL CHECK (absence_status IN ('EXCUSED_ABSENCE', 'UNEXCUSED_ABSENCE', 'LATE')),
    reason VARCHAR(500),
    PRIMARY KEY (lesson_log_id, student_id)
);
CREATE INDEX idx_lesson_log_absences_student ON lesson_log_absences(student_id);

-- Theo dõi các dòng attendance_records do sổ đầu bài tự động đồng bộ (khi HS vắng TẤT CẢ các tiết đã ghi của buổi),
-- đảm bảo tuyệt đối không ghi đè điểm danh buổi đã có sẵn của GVCN và tự rút lại nếu tiết khác trong buổi ghi HS có mặt.
CREATE TABLE lesson_log_synced_session_absences (
    session_id BIGINT NOT NULL REFERENCES attendance_sessions(id) ON DELETE CASCADE,
    student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    synced_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (session_id, student_id)
);

CREATE TABLE lesson_log_unlock_requests (
    id BIGSERIAL PRIMARY KEY,
    week_id BIGINT NOT NULL REFERENCES lesson_log_weeks(id) ON DELETE CASCADE,
    lesson_log_id BIGINT REFERENCES lesson_logs(id) ON DELETE CASCADE,
    requester_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reason VARCHAR(1000) NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
    reviewer_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    review_notes VARCHAR(1000),
    reviewed_at TIMESTAMPTZ,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX uq_lesson_log_unlock_pending ON lesson_log_unlock_requests(week_id, requester_id) WHERE status = 'PENDING';
CREATE INDEX idx_lesson_log_unlock_status ON lesson_log_unlock_requests(status, created_at DESC);
