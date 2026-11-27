CREATE TABLE assessments (
    id BIGSERIAL PRIMARY KEY,
    term_id BIGINT NOT NULL REFERENCES terms(id),
    class_id BIGINT NOT NULL REFERENCES classes(id),
    subject_id VARCHAR(32) NOT NULL REFERENCES subjects(id),
    title VARCHAR(128) NOT NULL,
    assessment_type VARCHAR(16) NOT NULL CHECK (assessment_type IN ('ORAL','QUIZ15','TEST1','MIDTERM','FINAL')),
    is_published BOOLEAN NOT NULL DEFAULT FALSE,
    version BIGINT NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_assessment_class_term ON assessments(class_id,term_id,subject_id);
CREATE TABLE scores (
    id BIGSERIAL PRIMARY KEY,
    assessment_id BIGINT NOT NULL REFERENCES assessments(id),
    student_id BIGINT NOT NULL REFERENCES students(id),
    value NUMERIC(3,1) NOT NULL CHECK (value BETWEEN 0 AND 10),
    version BIGINT NOT NULL DEFAULT 0,
    UNIQUE (assessment_id,student_id)
);
CREATE TABLE score_change_requests (
    id BIGSERIAL PRIMARY KEY,
    score_id BIGINT NOT NULL REFERENCES scores(id),
    score_version BIGINT NOT NULL,
    old_value NUMERIC(3,1) NOT NULL,
    new_value NUMERIC(3,1) NOT NULL CHECK (new_value BETWEEN 0 AND 10),
    reason VARCHAR(2000) NOT NULL,
    requester_id BIGINT NOT NULL REFERENCES users(id),
    status VARCHAR(16) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED','REJECTED')),
    reviewer_id BIGINT REFERENCES users(id),
    review_notes VARCHAR(2000),
    reviewed_at TIMESTAMPTZ,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX uq_pending_score_change ON score_change_requests(score_id) WHERE status='PENDING';
CREATE TABLE school_schedules (
    id BIGSERIAL PRIMARY KEY,
    kind VARCHAR(16) NOT NULL CHECK (kind IN ('TEACHING','LESSON_PLAN','PROCTORING','EXECUTIVE')),
    title VARCHAR(128) NOT NULL,
    class_id BIGINT REFERENCES classes(id),
    subject_id VARCHAR(32) REFERENCES subjects(id),
    teacher_id BIGINT REFERENCES users(id),
    start_at TIMESTAMPTZ NOT NULL,
    end_at TIMESTAMPTZ NOT NULL,
    period_number INT,
    location VARCHAR(128),
    notes VARCHAR(4000),
    file_id UUID REFERENCES stored_files(id),
    version BIGINT NOT NULL DEFAULT 0,
    CHECK (start_at < end_at)
);
CREATE INDEX idx_schedule_teacher_time ON school_schedules(teacher_id,start_at,end_at);
CREATE INDEX idx_schedule_class_time ON school_schedules(class_id,start_at);
