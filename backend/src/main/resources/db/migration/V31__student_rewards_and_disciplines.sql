-- V31: Khen thưởng và kỷ luật học sinh (Giai đoạn 5, Kế hoạch 2)

CREATE TABLE student_rewards (
    id BIGSERIAL PRIMARY KEY,
    student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    academic_year_id BIGINT NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
    level VARCHAR(24) NOT NULL CHECK (level IN ('LOP', 'TRUONG', 'PHUONG_XA', 'THANH_PHO', 'QUOC_GIA')),
    title VARCHAR(255) NOT NULL,
    content TEXT,
    decision_no VARCHAR(64),
    decided_at DATE,
    status VARCHAR(20) NOT NULL DEFAULT 'APPROVED'
        CHECK (status IN ('PROPOSED', 'APPROVED', 'REJECTED')),
    proposed_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    decided_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    review_notes VARCHAR(1000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    version BIGINT NOT NULL DEFAULT 0
);

CREATE INDEX idx_student_rewards_student_year
    ON student_rewards (student_id, academic_year_id, decided_at DESC, id DESC);

CREATE TABLE student_disciplines (
    id BIGSERIAL PRIMARY KEY,
    student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    academic_year_id BIGINT NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
    form VARCHAR(24) NOT NULL CHECK (form IN ('KHIEN_TRACH', 'CANH_CAO', 'TAM_DINH_CHI')),
    reason TEXT NOT NULL,
    decision_no VARCHAR(64),
    decided_at DATE,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('PROPOSED', 'ACTIVE', 'REJECTED', 'REVOKED')),
    revoked_at DATE,
    revoked_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    revoke_reason VARCHAR(1000),
    proposed_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    decided_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    version BIGINT NOT NULL DEFAULT 0
);

CREATE INDEX idx_student_disciplines_student_year
    ON student_disciplines (student_id, academic_year_id, decided_at DESC, id DESC);

INSERT INTO role_permissions (role_id, permission_id) VALUES
    ('principal', 'REWARD_DISCIPLINE_WRITE'),
    ('hieu_truong', 'REWARD_DISCIPLINE_WRITE'),
    ('pho_hieu_truong', 'REWARD_DISCIPLINE_WRITE')
ON CONFLICT (role_id, permission_id) DO NOTHING;
