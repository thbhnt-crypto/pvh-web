-- V37: Kỳ thi tập trung — Lịch thi, Xếp phòng tự động, Sơ đồ chỗ ngồi, Phân công coi thi & Đồng bộ sổ điểm (AGY-BE-M8)

CREATE TABLE exam_sessions (
    id BIGSERIAL PRIMARY KEY,
    code VARCHAR(64) UNIQUE,
    name VARCHAR(200) NOT NULL,
    exam_type VARCHAR(16) NOT NULL CHECK (exam_type IN ('MIDTERM', 'FINAL')),
    academic_year_id BIGINT NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
    term_id BIGINT NOT NULL REFERENCES terms(id) ON DELETE CASCADE,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL CHECK (end_date >= start_date),
    max_students_per_room SMALLINT NOT NULL DEFAULT 24 CHECK (max_students_per_room BETWEEN 1 AND 60),
    status VARCHAR(16) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'PLANNED', 'ARRANGED', 'PUBLISHED', 'COMPLETED', 'LOCKED')),
    notes VARCHAR(1000),
    created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_exam_sessions_year_term ON exam_sessions(academic_year_id, term_id, id DESC);

CREATE TABLE exam_schedules (
    id BIGSERIAL PRIMARY KEY,
    session_id BIGINT NOT NULL REFERENCES exam_sessions(id) ON DELETE CASCADE,
    grade SMALLINT NOT NULL CHECK (grade BETWEEN 10 AND 12),
    subject_id VARCHAR(32) NOT NULL REFERENCES subjects(id),
    exam_date DATE NOT NULL,
    shift VARCHAR(16) NOT NULL CHECK (shift IN ('MORNING_1', 'MORNING_2', 'AFTERNOON_1', 'AFTERNOON_2', 'MORNING', 'AFTERNOON', 'CA_1', 'CA_2')),
    start_time TIME NOT NULL,
    end_time TIME NOT NULL CHECK (end_time > start_time),
    duration_min SMALLINT NOT NULL CHECK (duration_min BETWEEN 15 AND 240),
    version BIGINT NOT NULL DEFAULT 0,
    UNIQUE (session_id, grade, subject_id)
);
CREATE INDEX idx_exam_schedules_session_date ON exam_schedules(session_id, exam_date, start_time, grade);

CREATE TABLE exam_registrations (
    session_id BIGINT NOT NULL REFERENCES exam_sessions(id) ON DELETE CASCADE,
    student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    class_id BIGINT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    grade SMALLINT NOT NULL CHECK (grade BETWEEN 10 AND 12),
    registration_no VARCHAR(20) NOT NULL,
    PRIMARY KEY (session_id, student_id),
    UNIQUE (session_id, registration_no)
);
CREATE INDEX idx_exam_registrations_grade ON exam_registrations(session_id, grade, registration_no);

CREATE TABLE exam_rooms (
    id BIGSERIAL PRIMARY KEY,
    session_id BIGINT NOT NULL REFERENCES exam_sessions(id) ON DELETE CASCADE,
    schedule_id BIGINT NOT NULL REFERENCES exam_schedules(id) ON DELETE CASCADE,
    room_id BIGINT NOT NULL REFERENCES rooms(id),
    room_order SMALLINT NOT NULL CHECK (room_order >= 1),
    room_label VARCHAR(80) NOT NULL,
    max_capacity SMALLINT NOT NULL DEFAULT 24 CHECK (max_capacity BETWEEN 1 AND 60),
    seat_cols SMALLINT NOT NULL DEFAULT 4 CHECK (seat_cols BETWEEN 1 AND 10),
    seat_rows SMALLINT NOT NULL DEFAULT 6 CHECK (seat_rows BETWEEN 1 AND 15),
    version BIGINT NOT NULL DEFAULT 0,
    UNIQUE (schedule_id, room_id),
    UNIQUE (schedule_id, room_order)
);
CREATE INDEX idx_exam_rooms_session_schedule ON exam_rooms(session_id, schedule_id, room_order);

CREATE TABLE exam_room_proctors (
    exam_room_id BIGINT NOT NULL REFERENCES exam_rooms(id) ON DELETE CASCADE,
    proctor_slot SMALLINT NOT NULL CHECK (proctor_slot IN (1, 2)),
    teacher_id BIGINT NOT NULL REFERENCES users(id),
    is_manual BOOLEAN NOT NULL DEFAULT FALSE,
    notes VARCHAR(500),
    PRIMARY KEY (exam_room_id, proctor_slot),
    UNIQUE (exam_room_id, teacher_id)
);
CREATE INDEX idx_exam_room_proctors_teacher ON exam_room_proctors(teacher_id);

CREATE TABLE exam_candidates (
    id BIGSERIAL PRIMARY KEY,
    session_id BIGINT NOT NULL REFERENCES exam_sessions(id) ON DELETE CASCADE,
    schedule_id BIGINT NOT NULL REFERENCES exam_schedules(id) ON DELETE CASCADE,
    exam_room_id BIGINT NOT NULL REFERENCES exam_rooms(id) ON DELETE CASCADE,
    student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    class_id BIGINT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    registration_no VARCHAR(20) NOT NULL,
    seat_no SMALLINT NOT NULL CHECK (seat_no >= 1),
    seat_row SMALLINT NOT NULL CHECK (seat_row >= 1),
    seat_col SMALLINT NOT NULL CHECK (seat_col >= 1),
    seat_label VARCHAR(16) NOT NULL,
    attendance_status VARCHAR(16) NOT NULL DEFAULT 'PRESENT' CHECK (attendance_status IN ('PRESENT', 'EXCUSED', 'UNEXCUSED')),
    absence_reason VARCHAR(500),
    score_value NUMERIC(3,1) CHECK (score_value IS NULL OR score_value BETWEEN 0 AND 10),
    comment_value VARCHAR(16) CHECK (comment_value IS NULL OR comment_value IN ('DAT', 'CHUA_DAT')),
    makeup_needed BOOLEAN NOT NULL DEFAULT FALSE,
    synced_to_gradebook BOOLEAN NOT NULL DEFAULT FALSE,
    synced_at TIMESTAMPTZ,
    entered_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    entered_at TIMESTAMPTZ,
    version BIGINT NOT NULL DEFAULT 0,
    UNIQUE (schedule_id, student_id),
    UNIQUE (exam_room_id, seat_no),
    UNIQUE (exam_room_id, seat_row, seat_col)
);
CREATE INDEX idx_exam_candidates_student ON exam_candidates(student_id, session_id);
CREATE INDEX idx_exam_candidates_room_seat ON exam_candidates(exam_room_id, seat_no);
