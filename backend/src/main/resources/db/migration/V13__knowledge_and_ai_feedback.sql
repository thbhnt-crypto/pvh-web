CREATE TABLE knowledge_sources (
 id BIGSERIAL PRIMARY KEY, source_type VARCHAR(16) NOT NULL CHECK(source_type IN ('DOCUMENT','CONTENT')),
 source_id BIGINT NOT NULL, revision INT NOT NULL, title VARCHAR(200) NOT NULL,
 classification VARCHAR(24) NOT NULL CHECK(classification='SCHOOL_KNOWLEDGE'),
 enabled BOOLEAN NOT NULL DEFAULT TRUE, approved_by BIGINT NOT NULL REFERENCES users(id),
 approved_at TIMESTAMPTZ NOT NULL DEFAULT now(), ingest_status VARCHAR(24) NOT NULL DEFAULT 'PENDING',
 ingest_error VARCHAR(128), UNIQUE(source_type,source_id,revision)
);
CREATE TABLE knowledge_chunks (
 id UUID PRIMARY KEY, source_id BIGINT NOT NULL REFERENCES knowledge_sources(id), revision INT NOT NULL,
 ordinal INT NOT NULL, content TEXT NOT NULL, embedding vector(384) NOT NULL,
 token_count INT NOT NULL CHECK(token_count BETWEEN 1 AND 256), content_sha256 CHAR(64) NOT NULL,
 UNIQUE(source_id,revision,ordinal)
);
CREATE INDEX knowledge_chunks_source ON knowledge_chunks(source_id,revision);
CREATE TABLE ai_answer_receipts (
 id UUID PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id), created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 mode VARCHAR(24) NOT NULL, source_revisions JSONB NOT NULL, outcome VARCHAR(24) NOT NULL
);
CREATE TABLE ai_feedback (
 id BIGSERIAL PRIMARY KEY, receipt_id UUID REFERENCES ai_answer_receipts(id), user_id BIGINT NOT NULL REFERENCES users(id),
 helpful BOOLEAN NOT NULL, notes VARCHAR(2000), training_text VARCHAR(1000), consent BOOLEAN NOT NULL DEFAULT FALSE,
 label VARCHAR(64), group_id VARCHAR(128), status VARCHAR(16) NOT NULL DEFAULT 'PENDING',
 reviewer_id BIGINT REFERENCES users(id), review_notes VARCHAR(2000), created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK(status IN ('PENDING','APPROVED','REJECTED')), CHECK(training_text IS NULL OR consent)
);
