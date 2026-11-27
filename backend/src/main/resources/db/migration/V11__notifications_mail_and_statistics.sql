CREATE TABLE notifications (id BIGSERIAL PRIMARY KEY,event_id UUID NOT NULL REFERENCES outbox_events(id),recipient_id BIGINT NOT NULL REFERENCES users(id),title VARCHAR(200) NOT NULL,body VARCHAR(2000) NOT NULL,target_path VARCHAR(300) NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),read_at TIMESTAMPTZ,UNIQUE(event_id,recipient_id));
CREATE INDEX notifications_inbox ON notifications(recipient_id,created_at DESC);
CREATE TABLE notification_event_receipts (event_id UUID PRIMARY KEY REFERENCES outbox_events(id),processed_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE mail_deliveries (id UUID PRIMARY KEY,recipient VARCHAR(255) NOT NULL,subject VARCHAR(200) NOT NULL,encrypted_body TEXT NOT NULL,status VARCHAR(16) NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','RETRY','SENT','DEAD','EXPIRED')),attempts INT NOT NULL DEFAULT 0,next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),expires_at TIMESTAMPTZ NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),sent_at TIMESTAMPTZ,last_error VARCHAR(100));
CREATE INDEX mail_ready ON mail_deliveries(status,next_attempt_at);
CREATE TABLE site_daily_statistics (visit_date DATE PRIMARY KEY,visits BIGINT NOT NULL DEFAULT 0);
