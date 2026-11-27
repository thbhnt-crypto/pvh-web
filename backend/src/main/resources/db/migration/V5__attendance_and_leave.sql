CREATE TABLE attendance_sessions (
    id BIGSERIAL PRIMARY KEY,
    class_id BIGINT NOT NULL REFERENCES classes(id),
    session_date DATE NOT NULL,
    session_type VARCHAR(16) NOT NULL CHECK (session_type IN ('MORNING','AFTERNOON')),
    is_locked BOOLEAN NOT NULL DEFAULT FALSE,
    version BIGINT NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (class_id, session_date, session_type)
);
CREATE TABLE attendance_records (
    id BIGSERIAL PRIMARY KEY,
    session_id BIGINT NOT NULL REFERENCES attendance_sessions(id),
    student_id BIGINT NOT NULL REFERENCES students(id),
    status VARCHAR(32) CHECK (status IN ('PRESENT','EXCUSED_ABSENCE','UNEXCUSED_ABSENCE','LATE')),
    reason VARCHAR(2000),
    version BIGINT NOT NULL DEFAULT 0,
    UNIQUE (session_id, student_id)
);
CREATE INDEX idx_attendance_student ON attendance_records(student_id);
CREATE TABLE attendance_changes (
    id BIGSERIAL PRIMARY KEY,
    record_id BIGINT NOT NULL REFERENCES attendance_records(id),
    actor_id BIGINT NOT NULL REFERENCES users(id),
    old_status VARCHAR(32),
    new_status VARCHAR(32) NOT NULL,
    reason VARCHAR(2000) NOT NULL,
    changed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE leave_requests (
    id BIGSERIAL PRIMARY KEY,
    student_id BIGINT NOT NULL REFERENCES students(id),
    class_id BIGINT NOT NULL REFERENCES classes(id),
    applicant_id BIGINT NOT NULL REFERENCES users(id),
    request_type VARCHAR(16) NOT NULL CHECK (request_type IN ('ABSENCE','LATE')),
    from_date DATE NOT NULL,
    to_date DATE NOT NULL,
    session_type VARCHAR(16) NOT NULL CHECK (session_type IN ('MORNING','AFTERNOON','ALL_DAY')),
    reason VARCHAR(2000) NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED','REJECTED')),
    review_notes VARCHAR(2000),
    reviewer_id BIGINT REFERENCES users(id),
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    version BIGINT NOT NULL DEFAULT 0,
    CHECK (from_date <= to_date)
);
CREATE INDEX idx_leave_student_dates ON leave_requests(student_id, from_date, to_date);
CREATE INDEX idx_leave_class_status ON leave_requests(class_id, status);
CREATE TABLE leave_request_attachments (
    leave_request_id BIGINT NOT NULL REFERENCES leave_requests(id),
    file_id UUID NOT NULL REFERENCES stored_files(id),
    PRIMARY KEY (leave_request_id, file_id)
);
CREATE TABLE leave_reviews (
    id BIGSERIAL PRIMARY KEY,
    leave_request_id BIGINT NOT NULL REFERENCES leave_requests(id),
    reviewer_id BIGINT NOT NULL REFERENCES users(id),
    status VARCHAR(16) NOT NULL,
    notes VARCHAR(2000) NOT NULL,
    reviewed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
