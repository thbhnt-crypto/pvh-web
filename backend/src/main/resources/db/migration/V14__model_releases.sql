CREATE UNIQUE INDEX ai_feedback_receipt_user ON ai_feedback(receipt_id,user_id) WHERE receipt_id IS NOT NULL;
CREATE TABLE ai_model_releases (
 version VARCHAR(150) PRIMARY KEY, checkpoint_sha256 CHAR(64) NOT NULL,
 report JSONB NOT NULL, active BOOLEAN NOT NULL DEFAULT FALSE,
 activated_by BIGINT NOT NULL REFERENCES users(id), activated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX ai_model_single_active ON ai_model_releases((active)) WHERE active;
