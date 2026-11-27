-- M03 Schema: Academic Structure, Classes, Subjects, Teaching Assignments, Students, and Enrollments
-- Pinned to PostgreSQL 17

CREATE TABLE IF NOT EXISTS academic_years (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(64) UNIQUE NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    is_current BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_academic_years_current ON academic_years (is_current);

CREATE TABLE IF NOT EXISTS terms (
    id BIGSERIAL PRIMARY KEY,
    academic_year_id BIGINT NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
    name VARCHAR(64) NOT NULL,
    term_number INT NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    is_current BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (academic_year_id, term_number)
);

CREATE INDEX IF NOT EXISTS idx_terms_year ON terms (academic_year_id);
CREATE INDEX IF NOT EXISTS idx_terms_current ON terms (is_current);

CREATE TABLE IF NOT EXISTS classes (
    id BIGSERIAL PRIMARY KEY,
    academic_year_id BIGINT NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
    name VARCHAR(32) NOT NULL,
    grade_level INT NOT NULL,
    homeroom_teacher_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    room_number VARCHAR(32),
    student_count INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (academic_year_id, name)
);

CREATE INDEX IF NOT EXISTS idx_classes_year ON classes (academic_year_id);
CREATE INDEX IF NOT EXISTS idx_classes_grade ON classes (grade_level);
CREATE INDEX IF NOT EXISTS idx_classes_teacher ON classes (homeroom_teacher_id);

CREATE TABLE IF NOT EXISTS subjects (
    id VARCHAR(32) PRIMARY KEY,
    name VARCHAR(64) NOT NULL,
    department_id VARCHAR(32) REFERENCES departments(id) ON DELETE SET NULL,
    credits INT NOT NULL DEFAULT 1,
    weekly_periods INT NOT NULL DEFAULT 2,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_subjects_dept ON subjects (department_id);

CREATE TABLE IF NOT EXISTS students (
    id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    student_code VARCHAR(32) UNIQUE NOT NULL,
    date_of_birth DATE NOT NULL,
    gender VARCHAR(10) NOT NULL,
    ethnicity VARCHAR(32) NOT NULL DEFAULT 'Kinh',
    birth_place VARCHAR(128),
    address TEXT,
    enrollment_year INT NOT NULL,
    identity_number VARCHAR(20),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_students_code ON students (student_code);

CREATE TABLE IF NOT EXISTS enrollments (
    id BIGSERIAL PRIMARY KEY,
    student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    class_id BIGINT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    academic_year_id BIGINT NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
    status VARCHAR(32) NOT NULL DEFAULT 'STUDYING',
    enroll_date DATE NOT NULL DEFAULT CURRENT_DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (student_id, academic_year_id)
);

CREATE INDEX IF NOT EXISTS idx_enrollments_student ON enrollments (student_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_class ON enrollments (class_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_year ON enrollments (academic_year_id);

CREATE TABLE IF NOT EXISTS teaching_assignments (
    id BIGSERIAL PRIMARY KEY,
    academic_year_id BIGINT NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
    term_id BIGINT REFERENCES terms(id) ON DELETE CASCADE,
    class_id BIGINT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    subject_id VARCHAR(32) NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
    teacher_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (academic_year_id, term_id, class_id, subject_id)
);

CREATE INDEX IF NOT EXISTS idx_teaching_assign_teacher ON teaching_assignments (teacher_id);
CREATE INDEX IF NOT EXISTS idx_teaching_assign_class ON teaching_assignments (class_id);

-- Standard Vietnamese High School Curriculum Subjects (GDPT)
INSERT INTO departments (id, code, name, type) VALUES
    ('TO_TOAN_TIN', 'TO_TOAN_TIN', 'Tổ Toán - Tin', 'ACADEMIC'),
    ('TO_VAN', 'TO_VAN', 'Tổ Ngữ văn', 'ACADEMIC'),
    ('TO_NGOAI_NGU', 'TO_NGOAI_NGU', 'Tổ Ngoại ngữ', 'ACADEMIC'),
    ('TO_LY_HOA_SINH', 'TO_LY_HOA_SINH', 'Tổ Khoa học tự nhiên', 'ACADEMIC'),
    ('TO_SU_DIA_CD', 'TO_SU_DIA_CD', 'Tổ Khoa học xã hội', 'ACADEMIC'),
    ('GIAM_THI', 'GIAM_THI', 'Giám thị', 'ADMINISTRATIVE')
ON CONFLICT (id) DO NOTHING;

INSERT INTO subjects (id, name, department_id, credits, weekly_periods) VALUES
    ('TOAN', 'Toán Học', 'TO_TOAN_TIN', 1, 4),
    ('VAN', 'Ngữ Văn', 'TO_VAN', 1, 4),
    ('ANH', 'Tiếng Anh', 'TO_NGOAI_NGU', 1, 3),
    ('LY', 'Vật Lý', 'TO_LY_HOA_SINH', 1, 2),
    ('HOA', 'Hóa Học', 'TO_LY_HOA_SINH', 1, 2),
    ('SINH', 'Sinh Học', 'TO_LY_HOA_SINH', 1, 2),
    ('SU', 'Lịch Sử', 'TO_SU_DIA_CD', 1, 2),
    ('DIA', 'Địa Lý', 'TO_SU_DIA_CD', 1, 2),
    ('GDCD', 'Giáo Dục Kinh Tế & Pháp Luật', 'TO_SU_DIA_CD', 1, 1),
    ('TIN_HOC', 'Tin Học', 'TO_TOAN_TIN', 1, 2),
    ('CONG_NGHE', 'Công Nghệ', 'TO_LY_HOA_SINH', 1, 1),
    ('THE_DUC', 'Giáo Dục Thể Chất', 'GIAM_THI', 1, 2),
    ('QPAN', 'Giáo Dục Quốc Phòng & An Ninh', 'GIAM_THI', 1, 1)
    ON CONFLICT (id) DO NOTHING;
