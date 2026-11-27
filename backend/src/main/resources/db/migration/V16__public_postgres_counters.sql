CREATE TABLE public_rate_limits (
    operation VARCHAR(100) NOT NULL,
    client_hash CHAR(64) NOT NULL,
    hits BIGINT NOT NULL CHECK (hits > 0),
    expires_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (operation, client_hash)
);
CREATE INDEX public_rate_limits_expiry ON public_rate_limits(expires_at);

CREATE TABLE site_visitors (
    visit_date DATE NOT NULL,
    fingerprint CHAR(64) NOT NULL,
    last_seen TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (visit_date, fingerprint)
);
CREATE INDEX site_visitors_seen ON site_visitors(last_seen);
