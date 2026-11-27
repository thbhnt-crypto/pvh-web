CREATE TABLE staff_profiles (
    user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    staff_code VARCHAR(32) NOT NULL UNIQUE,
    last_name VARCHAR(64),
    middle_name VARCHAR(64),
    first_name VARCHAR(64),
    gender VARCHAR(10) CHECK (gender IN ('MALE','FEMALE')),
    date_of_birth DATE,
    identity_number VARCHAR(20),
    ethnicity VARCHAR(32),
    religion VARCHAR(32),
    hometown VARCHAR(200),
    permanent_address VARCHAR(300),
    current_address VARCHAR(300),
    phone VARCHAR(32),
    position VARCHAR(20) NOT NULL CHECK (position IN
        ('HIEU_TRUONG','PHO_HIEU_TRUONG','TO_TRUONG','TO_PHO','GIAO_VIEN','NHAN_VIEN')),
    department_id VARCHAR(32) REFERENCES departments(id) ON DELETE SET NULL,
    main_subject_id VARCHAR(32) REFERENCES subjects(id) ON DELETE SET NULL,
    degree VARCHAR(24) CHECK (degree IN ('CU_NHAN','THAC_SI','TIEN_SI')),
    major VARCHAR(160),
    training_institution VARCHAR(200),
    professional_rank VARCHAR(16) CHECK (professional_rank IN ('HANG_I','HANG_II','HANG_III')),
    political_theory VARCHAR(24) CHECK (political_theory IN ('SO_CAP','TRUNG_CAP','CAO_CAP')),
    party_joined_at DATE,
    joined_sector_at DATE,
    joined_school_at DATE,
    foreign_language_cert VARCHAR(80),
    it_cert VARCHAR(100),
    employment_type VARCHAR(16) CHECK (employment_type IN ('BIEN_CHE','HOP_DONG')),
    photo_file_id UUID REFERENCES stored_files(id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX uq_staff_identity ON staff_profiles (identity_number) WHERE identity_number IS NOT NULL;
CREATE INDEX idx_staff_profiles_department ON staff_profiles (department_id, position, user_id);

CREATE TABLE staff_work_history (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES staff_profiles(user_id) ON DELETE CASCADE,
    from_date DATE NOT NULL,
    to_date DATE,
    unit VARCHAR(200) NOT NULL,
    position VARCHAR(100) NOT NULL,
    notes VARCHAR(500),
    CHECK (to_date IS NULL OR to_date >= from_date)
);
CREATE INDEX idx_staff_work_history_user ON staff_work_history (user_id, from_date DESC, id DESC);

CREATE TABLE staff_rewards (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES staff_profiles(user_id) ON DELETE CASCADE,
    year SMALLINT NOT NULL CHECK (year BETWEEN 1900 AND 2100),
    title VARCHAR(200) NOT NULL,
    level VARCHAR(32) NOT NULL,
    decision_no VARCHAR(64)
);
CREATE INDEX idx_staff_rewards_user ON staff_rewards (user_id, year DESC, id DESC);
