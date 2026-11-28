-- V35: Ngân hàng đề ôn tập & thi trực tuyến (giai đoạn 7, KH2 V35)
--      + Cấu hình 3 môn có cụm chuyên đề học tập cho từng tổ hợp môn (QC đợt 4).

CREATE TABLE subject_combination_study_topics (
    combination_id BIGINT NOT NULL REFERENCES subject_combinations(id) ON DELETE CASCADE,
    subject_id VARCHAR(32) NOT NULL REFERENCES subjects(id),
    ordinal SMALLINT NOT NULL CHECK (ordinal BETWEEN 1 AND 3),
    PRIMARY KEY (combination_id, subject_id),
    UNIQUE (combination_id, ordinal)
);

-- Điền sẵn 3 môn chuyên đề hợp lý theo kế hoạch giáo dục CT 2018 cho các tổ hợp đã có trên DB
INSERT INTO subject_combination_study_topics (combination_id, subject_id, ordinal)
SELECT sc.id, v.subject_id, v.ordinal
FROM subject_combinations sc
JOIN (
    VALUES
        ('DS-KHTN-1', 'TOAN', 1), ('DS-KHTN-1', 'LY', 2),   ('DS-KHTN-1', 'HOA', 3),
        ('DS-KHTN-2', 'TOAN', 1), ('DS-KHTN-2', 'LY', 2),   ('DS-KHTN-2', 'HOA', 3),
        ('DS-KHXH-1', 'VAN', 1),  ('DS-KHXH-1', 'DIA', 2),  ('DS-KHXH-1', 'GDCD', 3),
        ('DS-KHXH-2', 'VAN', 1),  ('DS-KHXH-2', 'SU', 2),   ('DS-KHXH-2', 'DIA', 3)
) AS v(code, subject_id, ordinal) ON sc.code = v.code
WHERE EXISTS (SELECT 1 FROM subjects s WHERE s.id = v.subject_id)
ON CONFLICT DO NOTHING;

CREATE TABLE qb_questions (
    id BIGSERIAL PRIMARY KEY,
    version BIGINT NOT NULL DEFAULT 0,
    subject_id VARCHAR(32) NOT NULL REFERENCES subjects(id),
    grade SMALLINT NOT NULL DEFAULT 12 CHECK (grade BETWEEN 10 AND 12),
    topic VARCHAR(200),
    type VARCHAR(20) NOT NULL CHECK (type IN ('MCQ', 'TRUE_FALSE_4', 'SHORT_ANSWER', 'ESSAY')),
    content TEXT NOT NULL,
    media_file_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    question_image_refs JSONB NOT NULL DEFAULT '[]'::jsonb,
    answer_image_refs JSONB NOT NULL DEFAULT '[]'::jsonb,
    answer_key TEXT,
    explanation TEXT,
    difficulty VARCHAR(8) CHECK (difficulty IS NULL OR difficulty IN ('NB', 'TH', 'VD', 'VDC')),
    source VARCHAR(16) NOT NULL CHECK (source IN ('VNHSGE', 'TEACHER', 'IMPORT')),
    source_ref VARCHAR(255),
    owner_id BIGINT REFERENCES users(id),
    department_id VARCHAR(50) REFERENCES departments(id),
    status VARCHAR(16) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'SHARED', 'APPROVED')),
    reviewer_id BIGINT REFERENCES users(id),
    reviewed_at TIMESTAMPTZ,
    review_notes VARCHAR(1000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX uq_qb_questions_source_ref
    ON qb_questions(source, source_ref)
    WHERE source_ref IS NOT NULL;

CREATE INDEX idx_qb_questions_filter
    ON qb_questions(subject_id, grade, type, status, difficulty)
    WHERE deleted_at IS NULL;

CREATE INDEX idx_qb_questions_dept
    ON qb_questions(department_id, status)
    WHERE deleted_at IS NULL;

CREATE INDEX idx_qb_questions_owner
    ON qb_questions(owner_id)
    WHERE deleted_at IS NULL;

CREATE TABLE qb_options (
    id BIGSERIAL PRIMARY KEY,
    question_id BIGINT NOT NULL REFERENCES qb_questions(id) ON DELETE CASCADE,
    ordinal SMALLINT NOT NULL DEFAULT 1,
    label VARCHAR(8) NOT NULL,
    content TEXT NOT NULL,
    is_correct BOOLEAN NOT NULL DEFAULT FALSE,
    UNIQUE (question_id, label)
);

CREATE INDEX idx_qb_options_question ON qb_options(question_id, ordinal);

CREATE TABLE qb_exams (
    id BIGSERIAL PRIMARY KEY,
    version BIGINT NOT NULL DEFAULT 0,
    external_code VARCHAR(64) UNIQUE,
    title VARCHAR(300) NOT NULL,
    description TEXT,
    subject_id VARCHAR(32) NOT NULL REFERENCES subjects(id),
    grade SMALLINT NOT NULL DEFAULT 12 CHECK (grade BETWEEN 10 AND 12),
    term_id BIGINT REFERENCES terms(id) ON DELETE SET NULL,
    exam_type VARCHAR(16) NOT NULL CHECK (exam_type IN ('QUIZ15', 'MIDTERM', 'FINAL', 'MOCK', 'PRACTICE')),
    duration_min INT NOT NULL DEFAULT 45 CHECK (duration_min BETWEEN 5 AND 300),
    total_points NUMERIC(5,2) NOT NULL DEFAULT 10.00 CHECK (total_points > 0),
    visibility VARCHAR(16) NOT NULL DEFAULT 'OWNER' CHECK (visibility IN ('OWNER', 'DEPARTMENT', 'STUDENTS')),
    status VARCHAR(16) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'SHARED', 'APPROVED')),
    file_id UUID REFERENCES stored_files(id) ON DELETE SET NULL,
    generator_seed BIGINT,
    matrix_json JSONB,
    owner_id BIGINT NOT NULL REFERENCES users(id),
    department_id VARCHAR(50) REFERENCES departments(id),
    reviewer_id BIGINT REFERENCES users(id),
    reviewed_at TIMESTAMPTZ,
    review_notes VARCHAR(1000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_qb_exams_filter
    ON qb_exams(subject_id, grade, exam_type, status)
    WHERE deleted_at IS NULL;

CREATE INDEX idx_qb_exams_dept
    ON qb_exams(department_id, status)
    WHERE deleted_at IS NULL;

CREATE TABLE qb_exam_questions (
    exam_id BIGINT NOT NULL REFERENCES qb_exams(id) ON DELETE CASCADE,
    question_id BIGINT NOT NULL REFERENCES qb_questions(id),
    ordinal SMALLINT NOT NULL CHECK (ordinal >= 1),
    points NUMERIC(5,2) NOT NULL CHECK (points > 0),
    PRIMARY KEY (exam_id, question_id),
    UNIQUE (exam_id, ordinal)
);

CREATE TABLE qb_exam_assignments (
    id BIGSERIAL PRIMARY KEY,
    exam_id BIGINT NOT NULL REFERENCES qb_exams(id) ON DELETE CASCADE,
    class_id BIGINT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    open_at TIMESTAMPTZ NOT NULL,
    close_at TIMESTAMPTZ NOT NULL,
    max_attempts SMALLINT NOT NULL DEFAULT 1 CHECK (max_attempts BETWEEN 1 AND 20),
    shuffle_questions BOOLEAN NOT NULL DEFAULT TRUE,
    shuffle_options BOOLEAN NOT NULL DEFAULT TRUE,
    assigned_by BIGINT REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (close_at > open_at),
    UNIQUE (exam_id, class_id)
);

CREATE INDEX idx_qb_assignments_class ON qb_exam_assignments(class_id, open_at, close_at);

CREATE TABLE qb_attempts (
    id BIGSERIAL PRIMARY KEY,
    exam_id BIGINT NOT NULL REFERENCES qb_exams(id) ON DELETE CASCADE,
    assignment_id BIGINT REFERENCES qb_exam_assignments(id) ON DELETE SET NULL,
    student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    attempt_no SMALLINT NOT NULL DEFAULT 1 CHECK (attempt_no >= 1),
    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ NOT NULL,
    submitted_at TIMESTAMPTZ,
    shuffle_seed BIGINT NOT NULL DEFAULT 1,
    auto_score NUMERIC(5,2),
    manual_score NUMERIC(5,2),
    final_score NUMERIC(5,2),
    status VARCHAR(16) NOT NULL DEFAULT 'IN_PROGRESS' CHECK (status IN ('IN_PROGRESS', 'SUBMITTED', 'GRADED')),
    UNIQUE (exam_id, student_id, attempt_no)
);

CREATE INDEX idx_qb_attempts_exam_student ON qb_attempts(exam_id, student_id);
CREATE INDEX idx_qb_attempts_student ON qb_attempts(student_id, submitted_at DESC);

CREATE TABLE qb_attempt_answers (
    attempt_id BIGINT NOT NULL REFERENCES qb_attempts(id) ON DELETE CASCADE,
    question_id BIGINT NOT NULL REFERENCES qb_questions(id),
    answer TEXT,
    is_correct BOOLEAN,
    score NUMERIC(5,2),
    teacher_comment VARCHAR(1000),
    graded_by BIGINT REFERENCES users(id),
    graded_at TIMESTAMPTZ,
    PRIMARY KEY (attempt_id, question_id)
);

CREATE INDEX idx_qb_attempt_answers_question ON qb_attempt_answers(question_id);
