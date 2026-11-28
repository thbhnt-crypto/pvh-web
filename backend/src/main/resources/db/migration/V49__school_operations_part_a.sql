-- V49: Vận hành nhà trường Phần A (AGY-BE-M12A)
-- Gồm 4 phân hệ: 2.1 Thi đua nề nếp lớp, 2.2 Văn thư & Lịch công tác tuần,
-- 2.3 Nghỉ phép giáo viên -> Dạy thay, 2.4 Họp phụ huynh.

-- 2.1 Thi đua nề nếp lớp
CREATE TABLE class_emulation_entries (
    id BIGSERIAL PRIMARY KEY,
    academic_year_id BIGINT NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
    week_number SMALLINT NOT NULL CHECK (week_number BETWEEN 1 AND 45),
    entry_date DATE NOT NULL,
    class_id BIGINT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    criteria_code VARCHAR(32) NOT NULL CHECK (criteria_code IN (
        'LATE_ARRIVAL', 'UNIFORM_VIOLATION', 'HYGIENE_ISSUE', 'DISORDER',
        'GOOD_DEED', 'CLEAN_CLASS', 'ACTIVITY_BONUS'
    )),
    points SMALLINT NOT NULL CHECK (points BETWEEN -20 AND 20 AND points <> 0),
    note VARCHAR(500),
    recorded_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    seed_key VARCHAR(64),
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_emulation_year_week_cls ON class_emulation_entries(academic_year_id, week_number, class_id);
CREATE INDEX idx_emulation_date_cls ON class_emulation_entries(entry_date DESC, class_id);

-- 2.2 Văn thư (sổ công văn đi/đến gộp) & Lịch công tác tuần
CREATE TABLE correspondence_documents (
    id BIGSERIAL PRIMARY KEY,
    direction VARCHAR(8) NOT NULL CHECK (direction IN ('DEN', 'DI')),
    register_year SMALLINT NOT NULL CHECK (register_year BETWEEN 2000 AND 2100),
    register_seq INTEGER NOT NULL CHECK (register_seq >= 1),
    register_no VARCHAR(64) NOT NULL,
    document_code VARCHAR(80) NOT NULL,
    agency VARCHAR(200) NOT NULL,
    summary VARCHAR(1000) NOT NULL,
    document_date DATE NOT NULL,
    received_date DATE,
    due_date DATE,
    assignee_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    attachment_name VARCHAR(255),
    status VARCHAR(16) NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW', 'IN_PROGRESS', 'COMPLETED')),
    resolution_note VARCHAR(1000),
    completed_at TIMESTAMPTZ,
    created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    seed_key VARCHAR(64),
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (register_year, direction, register_no),
    UNIQUE (register_year, direction, register_seq)
);
CREATE INDEX idx_correspondence_dir_status ON correspondence_documents(direction, status, due_date);
CREATE INDEX idx_correspondence_assignee ON correspondence_documents(assignee_id, status);

CREATE TABLE work_calendar_events (
    id BIGSERIAL PRIMARY KEY,
    week_start DATE NOT NULL,
    event_date DATE NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL CHECK (end_time >= start_time),
    title VARCHAR(250) NOT NULL,
    location VARCHAR(200),
    lead_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    participants VARCHAR(500),
    scope VARCHAR(20) NOT NULL DEFAULT 'WHOLE_SCHOOL' CHECK (scope IN ('BGH', 'WHOLE_SCHOOL', 'DEPARTMENT')),
    notes VARCHAR(1000),
    created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    seed_key VARCHAR(64),
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_work_calendar_week ON work_calendar_events(week_start DESC, event_date ASC, start_time ASC);

-- 2.3 Nghỉ phép giáo viên -> Dạy thay
CREATE TABLE staff_leave_requests (
    id BIGSERIAL PRIMARY KEY,
    teacher_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    department_id VARCHAR(32) REFERENCES departments(id) ON DELETE SET NULL,
    leave_type VARCHAR(24) NOT NULL CHECK (leave_type IN ('SICK', 'PERSONAL', 'OFFICIAL_DUTY', 'MATERNITY', 'OTHER')),
    from_date DATE NOT NULL,
    to_date DATE NOT NULL CHECK (to_date >= from_date),
    session VARCHAR(16) NOT NULL DEFAULT 'ALL_DAY' CHECK (session IN ('MORNING', 'AFTERNOON', 'ALL_DAY')),
    reason VARCHAR(1000) NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
    reviewer_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    review_note VARCHAR(500),
    reviewed_at TIMESTAMPTZ,
    seed_key VARCHAR(64),
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_staff_leaves_teacher ON staff_leave_requests(teacher_id, from_date DESC);
CREATE INDEX idx_staff_leaves_status ON staff_leave_requests(status, from_date DESC);
CREATE INDEX idx_staff_leaves_dept ON staff_leave_requests(department_id, status);

CREATE TABLE staff_substitutions (
    id BIGSERIAL PRIMARY KEY,
    leave_request_id BIGINT NOT NULL REFERENCES staff_leave_requests(id) ON DELETE CASCADE,
    lesson_date DATE NOT NULL,
    session VARCHAR(10) NOT NULL CHECK (session IN ('MORNING', 'AFTERNOON')),
    period_no SMALLINT NOT NULL CHECK (period_no BETWEEN 1 AND 5),
    class_id BIGINT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    subject_id VARCHAR(32) NOT NULL REFERENCES subjects(id) ON DELETE RESTRICT,
    original_teacher_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    substitute_teacher_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    lesson_log_id BIGINT REFERENCES lesson_logs(id) ON DELETE SET NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'ASSIGNED' CHECK (status IN ('ASSIGNED', 'CANCELLED')),
    note VARCHAR(500),
    assigned_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    seed_key VARCHAR(64),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (original_teacher_id <> substitute_teacher_id)
);
CREATE UNIQUE INDEX uq_staff_sub_class_slot
    ON staff_substitutions(class_id, lesson_date, session, period_no)
    WHERE status = 'ASSIGNED';
CREATE UNIQUE INDEX uq_staff_sub_teacher_slot
    ON staff_substitutions(substitute_teacher_id, lesson_date, session, period_no)
    WHERE status = 'ASSIGNED';
CREATE INDEX idx_staff_sub_leave ON staff_substitutions(leave_request_id);
CREATE INDEX idx_staff_sub_date ON staff_substitutions(lesson_date, session, period_no);

-- 2.4 Họp phụ huynh
CREATE TABLE parent_meetings (
    id BIGSERIAL PRIMARY KEY,
    academic_year_id BIGINT NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
    class_id BIGINT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    phase VARCHAR(24) NOT NULL CHECK (phase IN ('START_OF_YEAR', 'MID_TERM_1', 'END_TERM_1', 'END_OF_YEAR', 'SPECIAL')),
    title VARCHAR(250) NOT NULL,
    meeting_date DATE NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL CHECK (end_time >= start_time),
    location VARCHAR(200) NOT NULL,
    agenda VARCHAR(2000),
    minutes TEXT,
    status VARCHAR(16) NOT NULL DEFAULT 'SCHEDULED' CHECK (status IN ('SCHEDULED', 'COMPLETED', 'CANCELLED')),
    invitations_sent_at TIMESTAMPTZ,
    created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    seed_key VARCHAR(64),
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_parent_meetings_year_cls ON parent_meetings(academic_year_id, class_id, meeting_date DESC);

CREATE TABLE parent_meeting_participants (
    id BIGSERIAL PRIMARY KEY,
    meeting_id BIGINT NOT NULL REFERENCES parent_meetings(id) ON DELETE CASCADE,
    student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    guardian_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    rsvp_status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (rsvp_status IN ('PENDING', 'ATTENDING', 'NOT_ATTENDING', 'DELEGATED')),
    rsvp_note VARCHAR(500),
    rsvp_at TIMESTAMPTZ,
    attendance_status VARCHAR(16) NOT NULL DEFAULT 'PENDING' CHECK (attendance_status IN ('PENDING', 'PRESENT', 'ABSENT', 'EXCUSED')),
    attendee_name VARCHAR(128),
    attendance_note VARCHAR(500),
    UNIQUE (meeting_id, student_id)
);
CREATE INDEX idx_pm_participants_meeting ON parent_meeting_participants(meeting_id, rsvp_status, attendance_status);
CREATE INDEX idx_pm_participants_guardian ON parent_meeting_participants(guardian_user_id);
