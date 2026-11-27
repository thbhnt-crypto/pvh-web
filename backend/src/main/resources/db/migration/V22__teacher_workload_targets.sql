CREATE TABLE teacher_workload_targets (
    teacher_id BIGINT NOT NULL REFERENCES users(id),
    academic_year_id BIGINT NOT NULL REFERENCES academic_years(id),
    target_periods NUMERIC(4,1) CHECK (target_periods BETWEEN 0 AND 200),
    minutes_per_period INT CHECK (minutes_per_period BETWEEN 1 AND 240),
    version BIGINT NOT NULL DEFAULT 1,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (teacher_id,academic_year_id),
    CHECK ((target_periods IS NULL) = (minutes_per_period IS NULL))
);
