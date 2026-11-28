-- M13: Real-school student & parent accounts (login by student_code / phone + legacy aliases,
-- one-time activation codes/links without plain-text passwords, parent OTP self-registration,
-- link source tracking & phone lookup indexes).

CREATE TABLE IF NOT EXISTS user_login_aliases (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    alias VARCHAR(128) NOT NULL,
    alias_type VARCHAR(32) NOT NULL DEFAULT 'LEGACY_DEMO'
        CHECK (alias_type IN ('LEGACY_DEMO', 'STUDENT_CODE', 'PHONE', 'OTHER')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_user_login_aliases_lower
    ON user_login_aliases (lower(alias));
CREATE INDEX IF NOT EXISTS idx_user_login_aliases_user
    ON user_login_aliases (user_id);

CREATE TABLE IF NOT EXISTS account_activation_tokens (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    short_code VARCHAR(32),
    channel VARCHAR(32) NOT NULL DEFAULT 'HANDOVER'
        CHECK (channel IN ('EMAIL', 'SMS_SIMULATED', 'HANDOVER')),
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_account_activation_short_code
    ON account_activation_tokens (upper(short_code))
    WHERE short_code IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_account_activation_tokens_user
    ON account_activation_tokens (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS parent_registration_otps (
    id BIGSERIAL PRIMARY KEY,
    phone VARCHAR(20) NOT NULL,
    otp_hash VARCHAR(64) NOT NULL,
    simulated_code VARCHAR(10),
    attempts INT NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    expires_at TIMESTAMPTZ NOT NULL,
    verified_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_parent_registration_otps_phone
    ON parent_registration_otps (phone, created_at DESC);

ALTER TABLE guardian_student_links
    ADD COLUMN IF NOT EXISTS source VARCHAR(32) NOT NULL DEFAULT 'AUTO_FAMILY_RECORD';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'ck_guardian_link_source'
    ) THEN
        ALTER TABLE guardian_student_links
            ADD CONSTRAINT ck_guardian_link_source
            CHECK (source IN ('AUTO_FAMILY_RECORD', 'PHONE_REGISTRATION', 'MANUAL_STAFF'));
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_users_phone_lookup
    ON users (phone)
    WHERE phone IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_student_family_phone_lookup
    ON student_family_members (phone)
    WHERE phone IS NOT NULL;
