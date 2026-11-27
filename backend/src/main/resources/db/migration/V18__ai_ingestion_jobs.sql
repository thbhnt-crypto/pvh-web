-- No source FK: enqueue runs while the backend holds the source row lock.
-- Workers validate the source and revision under that lock before committing chunks.
CREATE TABLE ai_ingestion_jobs (
 id UUID PRIMARY KEY,
 source_id BIGINT NOT NULL,
 revision INT NOT NULL CHECK (revision > 0),
 data TEXT,
 mime VARCHAR(160) NOT NULL,
 status VARCHAR(16) NOT NULL DEFAULT 'QUEUED'
   CHECK (status IN ('QUEUED','RUNNING','DONE','FAILED','STALE','CANCELLED')),
 attempts INT NOT NULL DEFAULT 0,
 available_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
 lease_token UUID,
 lease_until TIMESTAMPTZ,
 last_error VARCHAR(128),
 created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
 UNIQUE (source_id, revision)
);
CREATE INDEX ai_ingestion_jobs_poll ON ai_ingestion_jobs(status, available_at, lease_until);
