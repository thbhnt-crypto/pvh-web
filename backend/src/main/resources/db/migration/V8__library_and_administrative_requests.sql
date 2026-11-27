CREATE TABLE documents (
 id BIGSERIAL PRIMARY KEY, title VARCHAR(200) NOT NULL, category VARCHAR(100) NOT NULL,
 description VARCHAR(4000) NOT NULL, file_id UUID REFERENCES stored_files(id), author_id BIGINT NOT NULL REFERENCES users(id),
 status VARCHAR(32) NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT','IN_REVIEW','PUBLISHED','REJECTED','WITHDRAWN')),
 revision INT NOT NULL DEFAULT 1, approved_revision INT, reviewer_id BIGINT REFERENCES users(id), review_notes VARCHAR(2000),
 published_at TIMESTAMPTZ, expires_at TIMESTAMPTZ, updated_at TIMESTAMPTZ NOT NULL DEFAULT now(), version BIGINT NOT NULL DEFAULT 0
);
CREATE TABLE document_access_rules (
 document_id BIGINT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
 scope_type VARCHAR(24) NOT NULL CHECK(scope_type IN ('PUBLIC','AUTHENTICATED','ROLE','CLASS','DEPARTMENT')), scope_id VARCHAR(64) NOT NULL,
 PRIMARY KEY(document_id,scope_type,scope_id)
);
CREATE TABLE document_revisions (
 id BIGSERIAL PRIMARY KEY, document_id BIGINT NOT NULL REFERENCES documents(id), revision INT NOT NULL,
 title VARCHAR(200) NOT NULL, description VARCHAR(4000) NOT NULL, file_id UUID REFERENCES stored_files(id),
 access_snapshot TEXT NOT NULL, actor_id BIGINT NOT NULL REFERENCES users(id), created_at TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE(document_id,revision)
);
CREATE TABLE borrowing_requests (
 id BIGSERIAL PRIMARY KEY, document_id BIGINT NOT NULL REFERENCES documents(id), requester_id BIGINT NOT NULL REFERENCES users(id),
 requested_at TIMESTAMPTZ NOT NULL DEFAULT now(), status VARCHAR(24) NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','APPROVED','REJECTED','BORROWED','RETURNED','CANCELLED')),
 notes VARCHAR(2000), reviewer_id BIGINT REFERENCES users(id), due_date DATE, version BIGINT NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX borrowing_one_open ON borrowing_requests(document_id,requester_id) WHERE status IN ('PENDING','APPROVED','BORROWED');
CREATE TABLE administrative_requests (
 id BIGSERIAL PRIMARY KEY, secret_hash VARCHAR(64) NOT NULL UNIQUE, full_name VARCHAR(200) NOT NULL,
 student_code VARCHAR(32), student_class VARCHAR(32), phone VARCHAR(32) NOT NULL, email VARCHAR(255),
 procedure_type VARCHAR(40) NOT NULL, reason VARCHAR(4000) NOT NULL,
 status VARCHAR(24) NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','PROCESSING','APPROVED','REJECTED')),
 submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(), assigned_to BIGINT REFERENCES users(id), note VARCHAR(2000), version BIGINT NOT NULL DEFAULT 0
);
CREATE TABLE administrative_attachments (request_id BIGINT NOT NULL REFERENCES administrative_requests(id), file_id UUID NOT NULL REFERENCES stored_files(id), PRIMARY KEY(request_id,file_id));
CREATE TABLE administrative_request_messages (
 id BIGSERIAL PRIMARY KEY, request_id BIGINT NOT NULL REFERENCES administrative_requests(id),
 actor_id BIGINT NOT NULL REFERENCES users(id), action VARCHAR(32) NOT NULL, message VARCHAR(2000) NOT NULL,
 assigned_to BIGINT REFERENCES users(id), created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX administrative_pending ON administrative_requests(status,submitted_at);
CREATE INDEX documents_public ON documents(status,published_at);
