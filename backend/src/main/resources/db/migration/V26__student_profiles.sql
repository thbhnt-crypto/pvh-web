ALTER TABLE students
    ADD COLUMN moet_student_id VARCHAR(20) UNIQUE,
    ADD COLUMN last_name VARCHAR(64),
    ADD COLUMN middle_name VARCHAR(64),
    ADD COLUMN first_name VARCHAR(64),
    ADD COLUMN religion VARCHAR(32) NOT NULL DEFAULT 'Không',
    ADD COLUMN nationality VARCHAR(32) NOT NULL DEFAULT 'Việt Nam',
    ADD COLUMN hometown VARCHAR(200),
    ADD COLUMN permanent_address VARCHAR(300),
    ADD COLUMN current_address VARCHAR(300),
    ADD COLUMN phone VARCHAR(32),
    ADD COLUMN personal_email VARCHAR(160),
    ADD COLUMN photo_file_id UUID REFERENCES stored_files(id) ON DELETE SET NULL,
    ADD COLUMN previous_school VARCHAR(200),
    ADD COLUMN admission_year_score NUMERIC(5,2),
    ADD COLUMN admission_method VARCHAR(32),
    ADD COLUMN health_insurance_no VARCHAR(20),
    ADD COLUMN youth_union_joined_at DATE,
    ADD COLUMN policy_flags VARCHAR(200),
    ADD COLUMN notes_private TEXT,
    ADD COLUMN status VARCHAR(16) NOT NULL DEFAULT 'STUDYING'
        CHECK (status IN ('STUDYING', 'RESERVED', 'TRANSFERRED_OUT', 'DROPPED', 'GRADUATED')),
    ADD COLUMN version BIGINT NOT NULL DEFAULT 0 CHECK (version >= 0);

UPDATE students AS s
SET last_name = CASE WHEN cardinality(source.parts) > 1 THEN left(source.parts[1],64) END,
    middle_name = CASE WHEN cardinality(source.parts) > 2
        THEN left(array_to_string(source.parts[2:cardinality(source.parts)-1], ' '),64) END,
    first_name = left(source.parts[cardinality(source.parts)],64),
    status = CASE source.enrollment_status
        WHEN 'TRANSFERRED' THEN 'TRANSFERRED_OUT'
        WHEN 'DROPPED' THEN 'DROPPED'
        WHEN 'GRADUATED' THEN 'GRADUATED'
        ELSE 'STUDYING'
    END
FROM (
    SELECT u.id, regexp_split_to_array(trim(u.full_name), '\s+') AS parts,
        (SELECT e.status FROM enrollments e JOIN academic_years ay ON ay.id=e.academic_year_id
         WHERE e.student_id=u.id ORDER BY ay.start_date DESC, e.id DESC LIMIT 1) AS enrollment_status
    FROM users u JOIN students s ON s.id=u.id
) source
WHERE source.id=s.id;

CREATE INDEX idx_students_profile_sort ON students (first_name, last_name, id);

CREATE TABLE student_family_members (
    id BIGSERIAL PRIMARY KEY,
    student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    relation VARCHAR(16) NOT NULL CHECK (relation IN ('FATHER','MOTHER','GUARDIAN','OTHER')),
    full_name VARCHAR(128) NOT NULL,
    birth_year SMALLINT CHECK (birth_year BETWEEN 1900 AND 2100),
    occupation VARCHAR(128),
    workplace VARCHAR(200),
    phone VARCHAR(32),
    email VARCHAR(160),
    is_primary_contact BOOLEAN NOT NULL DEFAULT FALSE,
    guardian_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX idx_student_family_student ON student_family_members (student_id, id);

CREATE TABLE student_status_history (
    id BIGSERIAL PRIMARY KEY,
    student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    from_status VARCHAR(16) CHECK (from_status IN ('STUDYING','RESERVED','TRANSFERRED_OUT','DROPPED','GRADUATED')),
    to_status VARCHAR(16) NOT NULL CHECK (to_status IN ('STUDYING','RESERVED','TRANSFERRED_OUT','DROPPED','GRADUATED')),
    from_class_id BIGINT REFERENCES classes(id) ON DELETE SET NULL,
    to_class_id BIGINT REFERENCES classes(id) ON DELETE SET NULL,
    effective_date DATE NOT NULL,
    decision_no VARCHAR(64),
    reason VARCHAR(500),
    actor_id BIGINT REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX idx_student_status_history_student ON student_status_history (student_id, effective_date DESC, id DESC);
