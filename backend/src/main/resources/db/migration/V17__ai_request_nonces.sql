CREATE TABLE ai_request_nonces (
    jti UUID PRIMARY KEY,
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (clock_timestamp() + interval '65 seconds')
);
CREATE INDEX ai_request_nonces_expiry ON ai_request_nonces(expires_at);
