-- Constraints back up service validation under concurrent requests.
CREATE UNIQUE INDEX uq_current_academic_year ON academic_years (is_current) WHERE is_current;
CREATE UNIQUE INDEX uq_current_term ON terms (is_current) WHERE is_current;
ALTER TABLE academic_years ADD CONSTRAINT ck_year_dates CHECK (start_date < end_date);
ALTER TABLE terms ADD CONSTRAINT ck_term_dates CHECK (start_date < end_date);
ALTER TABLE terms ADD CONSTRAINT ck_term_number CHECK (term_number IN (1, 2));
ALTER TABLE classes ADD CONSTRAINT ck_class_grade CHECK (grade_level BETWEEN 10 AND 12);
ALTER TABLE classes ADD CONSTRAINT uq_class_year UNIQUE (id, academic_year_id);
ALTER TABLE terms ADD CONSTRAINT uq_term_year UNIQUE (id, academic_year_id);
ALTER TABLE enrollments ADD CONSTRAINT fk_enrollment_class_year FOREIGN KEY (class_id, academic_year_id) REFERENCES classes (id, academic_year_id);
ALTER TABLE enrollments ADD CONSTRAINT ck_enrollment_status CHECK (status IN ('STUDYING', 'TRANSFERRED', 'GRADUATED', 'DROPPED'));
ALTER TABLE teaching_assignments ADD CONSTRAINT fk_assignment_class_year FOREIGN KEY (class_id, academic_year_id) REFERENCES classes (id, academic_year_id);
ALTER TABLE teaching_assignments ADD CONSTRAINT fk_assignment_term_year FOREIGN KEY (term_id, academic_year_id) REFERENCES terms (id, academic_year_id);
CREATE UNIQUE INDEX uq_teaching_assignment_period ON teaching_assignments (academic_year_id, term_id, class_id, subject_id) NULLS NOT DISTINCT;
CREATE UNIQUE INDEX uq_student_identity ON students (identity_number) WHERE identity_number IS NOT NULL;
ALTER TABLE guardian_student_links ADD COLUMN relationship VARCHAR(16) NOT NULL DEFAULT 'OTHER';
ALTER TABLE guardian_student_links ADD CONSTRAINT ck_guardian_link_state CHECK (status IN ('PENDING', 'VERIFIED', 'REJECTED'));
CREATE UNIQUE INDEX uq_username_case ON users (lower(username));
CREATE UNIQUE INDEX uq_email_case ON users (lower(email));

INSERT INTO role_permissions (role_id, permission_id)
SELECT r, p FROM (VALUES ('giao_vu'), ('gv_chunhiem'), ('gv_bomon'), ('teacher')) AS roles(r)
CROSS JOIN (VALUES ('STUDENT_RECORD_READ')) AS permissions(p)
ON CONFLICT DO NOTHING;
INSERT INTO role_permissions (role_id, permission_id) VALUES
('giao_vu', 'STUDENT_RECORD_WRITE'), ('principal', 'STUDENT_RECORD_WRITE'),
('giam_thi', 'ATTENDANCE_READ'), ('giam_thi', 'ATTENDANCE_WRITE'),
('gv_chunhiem', 'ATTENDANCE_READ'), ('gv_chunhiem', 'ATTENDANCE_WRITE'),
('principal', 'ATTENDANCE_WRITE'), ('giao_vu', 'ATTENDANCE_READ')
ON CONFLICT DO NOTHING;
