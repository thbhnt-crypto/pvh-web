ALTER TABLE assessments DROP CONSTRAINT IF EXISTS assessments_assessment_type_check;
ALTER TABLE assessments ADD COLUMN legacy_assessment_type VARCHAR(16),
    ADD COLUMN ordinal SMALLINT,
    ADD COLUMN scheduled_date DATE;

UPDATE assessments
SET legacy_assessment_type=assessment_type,
    assessment_type=CASE WHEN assessment_type IN ('ORAL','QUIZ15','TEST1') THEN 'TX' ELSE assessment_type END;

WITH numbered AS (
    SELECT id,row_number() OVER (PARTITION BY class_id,term_id,subject_id,assessment_type ORDER BY id) AS position
    FROM assessments
)
UPDATE assessments a SET ordinal=n.position FROM numbered n WHERE n.id=a.id;

ALTER TABLE assessments ALTER COLUMN ordinal SET NOT NULL,
    ADD CONSTRAINT ck_assessments_tt22_type CHECK (assessment_type IN ('TX','MIDTERM','FINAL')),
    ADD CONSTRAINT ck_assessments_ordinal CHECK (ordinal>0),
    ADD CONSTRAINT uq_assessment_gradebook_slot UNIQUE (class_id,term_id,subject_id,assessment_type,ordinal);

ALTER TABLE scores DROP CONSTRAINT IF EXISTS scores_assessment_id_student_id_key,
    ALTER COLUMN value DROP NOT NULL,
    ADD COLUMN attempt SMALLINT NOT NULL DEFAULT 1 CHECK (attempt IN (1,2)),
    ADD COLUMN absence_type VARCHAR(16) NOT NULL DEFAULT 'NONE' CHECK (absence_type IN ('NONE','EXCUSED','UNEXCUSED')),
    ADD COLUMN absence_reason VARCHAR(500),
    ADD COLUMN comment_value VARCHAR(16) CHECK (comment_value IN ('DAT','CHUA_DAT')),
    ADD COLUMN entered_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN entered_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    ADD CONSTRAINT uq_score_attempt UNIQUE (assessment_id,student_id,attempt),
    ADD CONSTRAINT ck_score_modes CHECK (value IS NULL OR comment_value IS NULL),
    ADD CONSTRAINT ck_score_absent CHECK (absence_type='NONE' OR (value IS NULL AND comment_value IS NULL));
CREATE INDEX idx_score_student ON scores(student_id,assessment_id);

ALTER TABLE score_change_requests ALTER COLUMN old_value DROP NOT NULL,
    ALTER COLUMN new_value DROP NOT NULL,
    ADD COLUMN old_comment_value VARCHAR(16) CHECK (old_comment_value IN ('DAT','CHUA_DAT')),
    ADD COLUMN new_comment_value VARCHAR(16) CHECK (new_comment_value IN ('DAT','CHUA_DAT')),
    ADD CONSTRAINT ck_score_change_new_value CHECK ((new_value IS NULL) <> (new_comment_value IS NULL));

CREATE TABLE gradebooks (
    class_id BIGINT NOT NULL REFERENCES classes(id),
    term_id BIGINT NOT NULL REFERENCES terms(id),
    subject_id VARCHAR(32) NOT NULL REFERENCES subjects(id),
    status VARCHAR(16) NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN','LOCKED','PUBLISHED')),
    version BIGINT NOT NULL DEFAULT 0 CHECK(version>=0),
    locked_at TIMESTAMPTZ,
    published_at TIMESTAMPTZ,
    PRIMARY KEY (class_id,term_id,subject_id)
);
CREATE INDEX idx_gradebooks_term_class ON gradebooks(term_id,class_id,status);

INSERT INTO gradebooks (class_id,term_id,subject_id,status,locked_at,published_at)
SELECT class_id,term_id,subject_id,
    CASE WHEN bool_and(is_published) THEN 'PUBLISHED' ELSE 'OPEN' END,
    CASE WHEN bool_and(is_published) THEN max(updated_at) END,
    CASE WHEN bool_and(is_published) THEN max(updated_at) END
FROM assessments
GROUP BY class_id,term_id,subject_id
ON CONFLICT (class_id,term_id,subject_id) DO NOTHING;

CREATE TABLE subject_term_results (
    student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    subject_id VARCHAR(32) NOT NULL REFERENCES subjects(id),
    term_id BIGINT NOT NULL REFERENCES terms(id) ON DELETE CASCADE,
    avg_score NUMERIC(3,1) CHECK(avg_score BETWEEN 0 AND 10),
    comment_value VARCHAR(16) CHECK(comment_value IN ('DAT','CHUA_DAT')),
    is_complete BOOLEAN NOT NULL,
    locked_at TIMESTAMPTZ,
    PRIMARY KEY(student_id,subject_id,term_id),
    CHECK(avg_score IS NULL OR comment_value IS NULL)
);
CREATE INDEX idx_subject_term_lookup ON subject_term_results(term_id,subject_id,student_id);

CREATE TABLE subject_year_results (
    student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    subject_id VARCHAR(32) NOT NULL REFERENCES subjects(id),
    academic_year_id BIGINT NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
    avg_score NUMERIC(3,1) CHECK(avg_score BETWEEN 0 AND 10),
    comment_value VARCHAR(16) CHECK(comment_value IN ('DAT','CHUA_DAT')),
    is_complete BOOLEAN NOT NULL,
    PRIMARY KEY(student_id,subject_id,academic_year_id),
    CHECK(avg_score IS NULL OR comment_value IS NULL)
);

CREATE TABLE student_term_results (
    student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    term_id BIGINT NOT NULL REFERENCES terms(id) ON DELETE CASCADE,
    class_id BIGINT NOT NULL REFERENCES classes(id),
    learning_result VARCHAR(16) CHECK(learning_result IN ('TOT','KHA','DAT','CHUA_DAT')),
    conduct_result VARCHAR(16) CHECK(conduct_result IN ('TOT','KHA','DAT','CHUA_DAT')),
    excused_absences INTEGER CHECK(excused_absences>=0),
    unexcused_absences INTEGER CHECK(unexcused_absences>=0),
    homeroom_comment VARCHAR(2000),
    title VARCHAR(16) CHECK(title IN ('HS_XUAT_SAC','HS_GIOI')),
    rank_in_class INTEGER,
    locked_at TIMESTAMPTZ,
    version BIGINT NOT NULL DEFAULT 0 CHECK(version>=0),
    PRIMARY KEY(student_id,term_id)
);
CREATE INDEX idx_student_term_class ON student_term_results(class_id,term_id,student_id);

CREATE TABLE student_year_results (
    student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    academic_year_id BIGINT NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
    class_id BIGINT NOT NULL REFERENCES classes(id),
    learning_result VARCHAR(16) CHECK(learning_result IN ('TOT','KHA','DAT','CHUA_DAT')),
    conduct_result VARCHAR(16) CHECK(conduct_result IN ('TOT','KHA','DAT','CHUA_DAT')),
    excused_absences INTEGER CHECK(excused_absences>=0),
    unexcused_absences INTEGER CHECK(unexcused_absences>=0),
    homeroom_comment VARCHAR(2000),
    title VARCHAR(16) CHECK(title IN ('HS_XUAT_SAC','HS_GIOI')),
    rank_in_class INTEGER,
    promotion_status VARCHAR(20) CHECK(promotion_status IN ('LEN_LOP','REN_LUYEN_HE','KIEM_TRA_LAI','O_LAI')),
    locked_at TIMESTAMPTZ,
    PRIMARY KEY(student_id,academic_year_id)
);

CREATE TABLE transcript_signoffs (
    student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    academic_year_id BIGINT NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
    revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>=1),
    signed_by BIGINT REFERENCES users(id),
    signed_at TIMESTAMPTZ,
    PRIMARY KEY(student_id,academic_year_id,revision),
    CHECK ((signed_by IS NULL) = (signed_at IS NULL))
);

CREATE TABLE grading_rules (
    rule_key VARCHAR(64) NOT NULL,
    effective_from DATE NOT NULL,
    value_json JSONB NOT NULL,
    PRIMARY KEY(rule_key,effective_from)
);

-- Ngưỡng demo theo TT22; cần thầy cô đối chiếu khi nghiệm thu nghiệp vụ.
INSERT INTO grading_rules(rule_key,effective_from,value_json) VALUES
    ('LEARNING_THRESHOLDS','2021-09-05',
        '{"scoreSubjectsRequired":6,"totMinEach":6.5,"totAtLeast":8.0,"khaMinEach":5.0,"khaAtLeast":6.5,"datMinEach":3.5,"datAtLeast":5.0,"datMaxCommentFailures":1,"oneSubjectAdjustmentGap":2}'),
    ('AWARDS','2021-09-05','{"excellenceScore":9.0,"excellenceSubjectsRequired":6}'),
    ('PROMOTION','2021-09-05','{"maxAbsences":45}');
