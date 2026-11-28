-- V40: Y tế học đường — Hồ sơ sức khỏe, Khám định kỳ, Sổ lượt đến phòng y tế & BHYT giả lập (AGY-BE-M9)
-- Căn cứ: Thông tư liên tịch 13/2016/TTLT-BYT-BGDĐT về công tác y tế trường học.

CREATE TABLE student_health_profiles (
    student_id BIGINT PRIMARY KEY REFERENCES students(id) ON DELETE CASCADE,
    blood_type VARCHAR(8),
    height_cm NUMERIC(5,1) CHECK (height_cm IS NULL OR height_cm BETWEEN 80 AND 230),
    weight_kg NUMERIC(5,1) CHECK (weight_kg IS NULL OR weight_kg BETWEEN 15 AND 200),
    bmi NUMERIC(4,1) CHECK (bmi IS NULL OR bmi BETWEEN 8 AND 60),
    bmi_category VARCHAR(16) CHECK (bmi_category IS NULL OR bmi_category IN ('UNDERWEIGHT', 'NORMAL', 'OVERWEIGHT', 'OBESE')),
    vision_left NUMERIC(3,1) CHECK (vision_left IS NULL OR vision_left BETWEEN 0 AND 10),
    vision_right NUMERIC(3,1) CHECK (vision_right IS NULL OR vision_right BETWEEN 0 AND 10),
    has_myopia BOOLEAN NOT NULL DEFAULT FALSE,
    allergies VARCHAR(500),
    chronic_conditions VARCHAR(500),
    special_care_note VARCHAR(500),
    emergency_contact_name VARCHAR(120),
    emergency_contact_phone VARCHAR(32),
    insurance_card_no VARCHAR(32) UNIQUE,
    insurance_valid_from DATE,
    insurance_valid_to DATE,
    insurance_provider VARCHAR(160),
    updated_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    version BIGINT NOT NULL DEFAULT 0
);
CREATE INDEX idx_health_profiles_bmi ON student_health_profiles(bmi_category, has_myopia);
CREATE INDEX idx_health_profiles_insurance_exp ON student_health_profiles(insurance_valid_to);

CREATE TABLE health_checkups (
    id BIGSERIAL PRIMARY KEY,
    student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    academic_year_id BIGINT NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
    checkup_date DATE NOT NULL,
    height_cm NUMERIC(5,1) NOT NULL CHECK (height_cm BETWEEN 80 AND 230),
    weight_kg NUMERIC(5,1) NOT NULL CHECK (weight_kg BETWEEN 15 AND 200),
    bmi NUMERIC(4,1) NOT NULL CHECK (bmi BETWEEN 8 AND 60),
    bmi_category VARCHAR(16) NOT NULL CHECK (bmi_category IN ('UNDERWEIGHT', 'NORMAL', 'OVERWEIGHT', 'OBESE')),
    vision_left NUMERIC(3,1) CHECK (vision_left IS NULL OR vision_left BETWEEN 0 AND 10),
    vision_right NUMERIC(3,1) CHECK (vision_right IS NULL OR vision_right BETWEEN 0 AND 10),
    has_myopia BOOLEAN NOT NULL DEFAULT FALSE,
    dental_note VARCHAR(300),
    general_note VARCHAR(500),
    conclusion VARCHAR(300),
    examiner_name VARCHAR(120),
    recorded_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (student_id, academic_year_id, checkup_date)
);
CREATE INDEX idx_health_checkups_year_stu ON health_checkups(academic_year_id, student_id, checkup_date DESC);

CREATE TABLE medical_room_visits (
    id BIGSERIAL PRIMARY KEY,
    student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    class_id BIGINT REFERENCES classes(id) ON DELETE SET NULL,
    visit_time TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    symptoms VARCHAR(500) NOT NULL,
    temperature_c NUMERIC(3,1) CHECK (temperature_c IS NULL OR temperature_c BETWEEN 34.0 AND 43.0),
    treatment VARCHAR(1000) NOT NULL,
    medication_given VARCHAR(300),
    notified_guardian BOOLEAN NOT NULL DEFAULT FALSE,
    sent_home BOOLEAN NOT NULL DEFAULT FALSE,
    follow_up_note VARCHAR(500),
    status VARCHAR(16) NOT NULL DEFAULT 'TREATED' CHECK (status IN ('TREATED', 'SENT_HOME', 'REFERRED', 'MONITORING')),
    handled_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_medical_visits_time ON medical_room_visits(visit_time DESC);
CREATE INDEX idx_medical_visits_student ON medical_room_visits(student_id, visit_time DESC);
CREATE INDEX idx_medical_visits_class ON medical_room_visits(class_id, visit_time DESC);
