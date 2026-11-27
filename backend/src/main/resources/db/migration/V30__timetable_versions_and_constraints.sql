CREATE TABLE rooms (
    id BIGSERIAL PRIMARY KEY,
    code VARCHAR(32) NOT NULL UNIQUE,
    name VARCHAR(128) NOT NULL,
    type VARCHAR(16) NOT NULL CHECK(type IN ('CLASSROOM','LAB','GYM','LIBRARY')),
    capacity INTEGER NOT NULL CHECK(capacity>0)
);
ALTER TABLE classes ADD CONSTRAINT fk_class_default_room FOREIGN KEY(room_id) REFERENCES rooms(id) ON DELETE SET NULL;

CREATE TABLE timetable_periods (
    session VARCHAR(10) NOT NULL CHECK(session IN ('MORNING','AFTERNOON')),
    period_no SMALLINT NOT NULL CHECK(period_no BETWEEN 1 AND 5),
    start_time TIME NOT NULL,
    end_time TIME NOT NULL CHECK(end_time>start_time),
    PRIMARY KEY(session,period_no)
);
INSERT INTO timetable_periods(session,period_no,start_time,end_time) VALUES
    ('MORNING',1,'07:00','07:45'),('MORNING',2,'07:50','08:35'),('MORNING',3,'08:50','09:35'),
    ('MORNING',4,'09:40','10:25'),('MORNING',5,'10:30','11:15'),
    ('AFTERNOON',1,'13:00','13:45'),('AFTERNOON',2,'13:50','14:35'),('AFTERNOON',3,'14:50','15:35'),
    ('AFTERNOON',4,'15:40','16:25'),('AFTERNOON',5,'16:30','17:15');

CREATE TABLE timetable_requirements (
    term_id BIGINT NOT NULL REFERENCES terms(id) ON DELETE CASCADE,
    class_id BIGINT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    subject_id VARCHAR(32) NOT NULL REFERENCES subjects(id),
    teacher_id BIGINT NOT NULL REFERENCES users(id),
    periods_per_week SMALLINT NOT NULL CHECK(periods_per_week BETWEEN 1 AND 30),
    prefer_double BOOLEAN NOT NULL DEFAULT FALSE,
    room_type VARCHAR(16) CHECK(room_type IN ('CLASSROOM','LAB','GYM','LIBRARY')),
    PRIMARY KEY(term_id,class_id,subject_id)
);
CREATE TABLE teacher_unavailability (
    teacher_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    term_id BIGINT NOT NULL REFERENCES terms(id) ON DELETE CASCADE,
    day_of_week SMALLINT NOT NULL CHECK(day_of_week BETWEEN 1 AND 6),
    session VARCHAR(10) NOT NULL,
    period_no SMALLINT NOT NULL,
    reason VARCHAR(500),
    PRIMARY KEY(teacher_id,term_id,day_of_week,session,period_no),
    FOREIGN KEY(session,period_no) REFERENCES timetable_periods(session,period_no)
);
CREATE TABLE timetable_constraints (
    term_id BIGINT NOT NULL REFERENCES terms(id) ON DELETE CASCADE,
    constraint_key VARCHAR(40) NOT NULL,
    params_json JSONB NOT NULL DEFAULT '{}',
    is_hard BOOLEAN NOT NULL,
    weight INTEGER NOT NULL DEFAULT 1 CHECK(weight BETWEEN 0 AND 100),
    PRIMARY KEY(term_id,constraint_key)
);
CREATE TABLE timetable_versions (
    id BIGSERIAL PRIMARY KEY,
    term_id BIGINT NOT NULL REFERENCES terms(id) ON DELETE CASCADE,
    name VARCHAR(128) NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT','SUBMITTED','APPROVED','PUBLISHED','ARCHIVED')),
    generated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    generator_seed INTEGER NOT NULL,
    version BIGINT NOT NULL DEFAULT 0,
    violation_count INTEGER NOT NULL DEFAULT 0,
    submitted_at TIMESTAMPTZ,
    approved_by BIGINT REFERENCES users(id),
    approved_at TIMESTAMPTZ,
    published_at TIMESTAMPTZ
);
CREATE INDEX idx_timetable_version_term ON timetable_versions(term_id,id DESC);
CREATE UNIQUE INDEX uq_timetable_current ON timetable_versions(term_id) WHERE status='PUBLISHED';

CREATE TABLE timetable_entries (
    id BIGSERIAL PRIMARY KEY,
    version_id BIGINT NOT NULL REFERENCES timetable_versions(id) ON DELETE CASCADE,
    class_id BIGINT NOT NULL REFERENCES classes(id),
    day_of_week SMALLINT NOT NULL CHECK(day_of_week BETWEEN 1 AND 6),
    session VARCHAR(10) NOT NULL,
    period_no SMALLINT NOT NULL,
    subject_id VARCHAR(32) NOT NULL REFERENCES subjects(id),
    teacher_id BIGINT REFERENCES users(id),
    room_id BIGINT REFERENCES rooms(id),
    kind VARCHAR(10) NOT NULL DEFAULT 'LESSON' CHECK(kind IN ('LESSON','SALUTE','HOMEROOM')),
    is_locked BOOLEAN NOT NULL DEFAULT FALSE,
    FOREIGN KEY(session,period_no) REFERENCES timetable_periods(session,period_no),
    CHECK(kind<>'LESSON' OR teacher_id IS NOT NULL),
    UNIQUE(version_id,class_id,day_of_week,session,period_no),
    UNIQUE(version_id,teacher_id,day_of_week,session,period_no),
    UNIQUE(version_id,room_id,day_of_week,session,period_no)
);
CREATE TABLE timetable_violations (
    id BIGSERIAL PRIMARY KEY,
    version_id BIGINT NOT NULL REFERENCES timetable_versions(id) ON DELETE CASCADE,
    constraint_key VARCHAR(40) NOT NULL,
    severity VARCHAR(8) NOT NULL CHECK(severity IN ('HARD','SOFT')),
    detail_json JSONB NOT NULL
);
CREATE INDEX idx_timetable_violations_version ON timetable_violations(version_id,id);
