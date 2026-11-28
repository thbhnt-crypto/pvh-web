-- V43: Thông báo phụ huynh đa kênh — Tùy chọn kênh, Hàng đợi & Nhật ký gửi (IN_APP, EMAIL, SMS/Zalo giả lập) (AGY-BE-M9)

CREATE TABLE notification_preferences (
    user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    in_app_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    email_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    sms_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    zalo_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    notify_grades BOOLEAN NOT NULL DEFAULT TRUE,
    notify_attendance BOOLEAN NOT NULL DEFAULT TRUE,
    notify_library BOOLEAN NOT NULL DEFAULT TRUE,
    notify_fees BOOLEAN NOT NULL DEFAULT TRUE,
    notify_health BOOLEAN NOT NULL DEFAULT TRUE,
    phone_for_sms VARCHAR(32),
    zalo_contact VARCHAR(64),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE multichannel_deliveries (
    id BIGSERIAL PRIMARY KEY,
    dedup_key VARCHAR(200) NOT NULL UNIQUE,
    event_type VARCHAR(32) NOT NULL CHECK (event_type IN ('GRADE_PUBLISHED', 'ABSENCE_ALERT', 'LIBRARY_OVERDUE', 'FEE_DUE', 'MEDICAL_VISIT', 'SCHOOL_NOTICE')),
    student_id BIGINT REFERENCES students(id) ON DELETE SET NULL,
    recipient_user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    channel VARCHAR(24) NOT NULL CHECK (channel IN ('IN_APP', 'EMAIL', 'SMS_SIMULATED', 'ZALO_SIMULATED')),
    destination VARCHAR(255),
    title VARCHAR(200) NOT NULL,
    body VARCHAR(2000) NOT NULL,
    target_path VARCHAR(300) NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'SENT' CHECK (status IN ('QUEUED', 'SENT', 'DELIVERED_SIMULATED', 'READ', 'SKIPPED_OPT_OUT', 'FAILED')),
    simulated BOOLEAN NOT NULL DEFAULT FALSE,
    provider_note VARCHAR(300),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    sent_at TIMESTAMPTZ,
    read_at TIMESTAMPTZ
);
CREATE INDEX idx_mc_deliveries_recipient ON multichannel_deliveries(recipient_user_id, created_at DESC);
CREATE INDEX idx_mc_deliveries_event_channel ON multichannel_deliveries(event_type, channel, status);
CREATE INDEX idx_mc_deliveries_student ON multichannel_deliveries(student_id, created_at DESC);
