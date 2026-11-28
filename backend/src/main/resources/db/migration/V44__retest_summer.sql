CREATE TABLE retest_cases (
    academic_year_id bigint NOT NULL,
    student_id bigint NOT NULL,
    class_id bigint NOT NULL,
    original_learning varchar(16) NOT NULL CHECK (original_learning IN ('TOT','KHA','DAT','CHUA_DAT')),
    original_conduct varchar(16) NOT NULL CHECK (original_conduct IN ('TOT','KHA','DAT','CHUA_DAT')),
    original_promotion varchar(24) NOT NULL,
    absence_sessions int NOT NULL CHECK (absence_sessions >= 0),
    requires_training boolean NOT NULL,
    training_result varchar(16) CHECK (training_result IN ('DAT','CHUA_DAT')),
    training_notes varchar(1000),
    guardian_confirmed boolean NOT NULL DEFAULT false,
    training_by bigint REFERENCES users(id) ON DELETE SET NULL,
    training_at timestamptz,
    version bigint NOT NULL DEFAULT 0 CHECK (version >= 0),
    status varchar(16) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','FINALIZED')),
    created_at timestamptz NOT NULL DEFAULT now(),
    seed_key varchar(32),
    PRIMARY KEY (academic_year_id,student_id),
    FOREIGN KEY (student_id,academic_year_id) REFERENCES student_year_results(student_id,academic_year_id) ON DELETE CASCADE,
    FOREIGN KEY (class_id,academic_year_id) REFERENCES classes(id,academic_year_id)
);
CREATE INDEX retest_cases_class ON retest_cases(academic_year_id,class_id,status);

CREATE TABLE retest_subjects (
    academic_year_id bigint NOT NULL,
    student_id bigint NOT NULL,
    subject_id varchar(32) NOT NULL REFERENCES subjects(id),
    original_score numeric(3,1),
    original_comment varchar(16) CHECK (original_comment IN ('DAT','CHUA_DAT')),
    starts_at timestamptz,
    location varchar(160),
    score numeric(3,1) CHECK (score BETWEEN 0 AND 10),
    comment_result varchar(16) CHECK (comment_result IN ('DAT','CHUA_DAT')),
    notes varchar(1000),
    evaluated_by bigint REFERENCES users(id) ON DELETE SET NULL,
    evaluated_at timestamptz,
    PRIMARY KEY (academic_year_id,student_id,subject_id),
    FOREIGN KEY (academic_year_id,student_id) REFERENCES retest_cases(academic_year_id,student_id) ON DELETE CASCADE,
    CHECK ((original_score IS NOT NULL) <> (original_comment IS NOT NULL)),
    CHECK (score IS NULL OR comment_result IS NULL),
    CHECK ((starts_at IS NULL) = (location IS NULL))
);
CREATE INDEX retest_subject_schedule ON retest_subjects(academic_year_id,starts_at,subject_id) WHERE starts_at IS NOT NULL;

CREATE TABLE retest_revisions (
    academic_year_id bigint NOT NULL,
    student_id bigint NOT NULL,
    revision int NOT NULL,
    case_version bigint NOT NULL CHECK (case_version >= 0),
    before_snapshot jsonb NOT NULL,
    after_snapshot jsonb NOT NULL,
    outcome varchar(10) NOT NULL CHECK (outcome IN ('LEN_LOP','O_LAI')),
    reason varchar(1000) NOT NULL,
    reviewed_at timestamptz NOT NULL DEFAULT now(),
    reviewed_by bigint REFERENCES users(id) ON DELETE SET NULL,
    PRIMARY KEY (academic_year_id,student_id,revision),
    FOREIGN KEY (academic_year_id,student_id) REFERENCES retest_cases(academic_year_id,student_id) ON DELETE CASCADE,
    FOREIGN KEY (student_id,academic_year_id,revision) REFERENCES transcript_signoffs(student_id,academic_year_id,revision)
        ON DELETE CASCADE
);

CREATE TRIGGER retest_cases_read_only BEFORE INSERT OR UPDATE OR DELETE ON retest_cases
FOR EACH ROW EXECUTE FUNCTION year_rollover_guard_closed_year();
CREATE TRIGGER retest_subjects_read_only BEFORE INSERT OR UPDATE OR DELETE ON retest_subjects
FOR EACH ROW EXECUTE FUNCTION year_rollover_guard_closed_year();
CREATE TRIGGER retest_revisions_read_only BEFORE INSERT OR UPDATE OR DELETE ON retest_revisions
FOR EACH ROW EXECUTE FUNCTION year_rollover_guard_closed_year();

-- Track exact mail ownership for the seeded M10 campaign while reusing the encrypted mail queue.
CREATE TABLE admission_demo_deliveries (
    campaign_id bigint NOT NULL REFERENCES admission_campaigns(id) ON DELETE CASCADE,
    delivery_id uuid PRIMARY KEY REFERENCES mail_deliveries(id) ON DELETE CASCADE
);
CREATE INDEX admission_demo_delivery_campaign ON admission_demo_deliveries(campaign_id);

CREATE FUNCTION remember_admission_demo_delivery() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE campaign text := nullif(current_setting('app.admission_seed_campaign',true),'');
BEGIN
    IF campaign IS NOT NULL THEN
        INSERT INTO admission_demo_deliveries(campaign_id,delivery_id)
        SELECT a.id,NEW.id FROM admission_campaigns a
        WHERE a.id=campaign::bigint AND a.seed_key='M10-2027' AND a.demo;
    END IF;
    RETURN NEW;
END
$$;

CREATE TRIGGER track_admission_demo_delivery AFTER INSERT ON mail_deliveries
FOR EACH ROW WHEN (NEW.subject='Mã xác nhận nhập học lớp 10'
    OR NEW.subject LIKE 'Tiếp nhận học sinh lớp 10 — lớp %'
    OR NEW.subject LIKE 'Danh sách lớp % đã công bố')
EXECUTE FUNCTION remember_admission_demo_delivery();
