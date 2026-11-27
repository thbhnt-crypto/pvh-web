-- V34: Sách giấy, bản sách, thẻ thư viện, đăng ký mượn và mượn/trả tại quầy (Giai đoạn 6, Kế hoạch 2)

CREATE TABLE book_titles (
    id BIGSERIAL PRIMARY KEY,
    external_id VARCHAR(64) UNIQUE,
    isbn VARCHAR(32),
    title VARCHAR(300) NOT NULL,
    authors VARCHAR(300) NOT NULL DEFAULT '',
    publisher VARCHAR(160) NOT NULL DEFAULT '',
    publish_year SMALLINT,
    category VARCHAR(80) NOT NULL DEFAULT 'THAM_KHAO',
    subject_id VARCHAR(32) REFERENCES subjects(id) ON DELETE SET NULL,
    grade SMALLINT CHECK (grade IS NULL OR grade IN (10, 11, 12)),
    shelf_location VARCHAR(64),
    cover_url VARCHAR(500),
    description TEXT,
    deleted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    version BIGINT NOT NULL DEFAULT 0
);

CREATE INDEX idx_book_titles_active ON book_titles (category, grade, id) WHERE deleted_at IS NULL;
CREATE INDEX idx_book_titles_fts ON book_titles USING gin (to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(authors, '') || ' ' || coalesce(isbn, '')));

CREATE TABLE book_copies (
    id BIGSERIAL PRIMARY KEY,
    title_id BIGINT NOT NULL REFERENCES book_titles(id) ON DELETE CASCADE,
    barcode VARCHAR(64) NOT NULL UNIQUE,
    acquired_at DATE NOT NULL DEFAULT CURRENT_DATE,
    source VARCHAR(16) NOT NULL DEFAULT 'MUA' CHECK (source IN ('MUA', 'TANG', 'KHAC')),
    condition VARCHAR(16) NOT NULL DEFAULT 'GOOD' CHECK (condition IN ('NEW', 'GOOD', 'WORN', 'DAMAGED')),
    status VARCHAR(16) NOT NULL DEFAULT 'AVAILABLE'
        CHECK (status IN ('AVAILABLE', 'RESERVED', 'BORROWED', 'LOST', 'RETIRED')),
    retired_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    version BIGINT NOT NULL DEFAULT 0
);

CREATE INDEX idx_book_copies_title_status ON book_copies (title_id, status);

CREATE TABLE library_rules (
    card_type VARCHAR(16) PRIMARY KEY CHECK (card_type IN ('STUDENT', 'TEACHER', 'STAFF')),
    max_loans SMALLINT NOT NULL CHECK (max_loans > 0),
    loan_days SMALLINT NOT NULL CHECK (loan_days > 0),
    max_renewals SMALLINT NOT NULL DEFAULT 1 CHECK (max_renewals >= 0),
    renewal_days SMALLINT NOT NULL DEFAULT 7 CHECK (renewal_days > 0),
    card_valid_months SMALLINT NOT NULL DEFAULT 12 CHECK (card_valid_months > 0)
);

INSERT INTO library_rules (card_type, max_loans, loan_days, max_renewals, renewal_days, card_valid_months) VALUES
    ('STUDENT', 3, 14, 1, 7, 12),
    ('TEACHER', 5, 30, 2, 14, 36),
    ('STAFF',   4, 21, 1, 7, 36)
ON CONFLICT (card_type) DO NOTHING;

CREATE TABLE library_cards (
    id BIGSERIAL PRIMARY KEY,
    card_no VARCHAR(40) NOT NULL UNIQUE,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    card_type VARCHAR(16) NOT NULL CHECK (card_type IN ('STUDENT', 'TEACHER', 'STAFF')),
    status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('PENDING', 'ACTIVE', 'EXPIRED', 'LOCKED', 'REPLACED')),
    issued_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMPTZ NOT NULL,
    locked_at TIMESTAMPTZ,
    locked_reason VARCHAR(500),
    replaced_card_id BIGINT REFERENCES library_cards(id) ON DELETE SET NULL,
    issued_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    version BIGINT NOT NULL DEFAULT 0
);

-- Ràng buộc DB: mỗi người dùng chỉ có tối đa 1 thẻ chưa bị thay thế
CREATE UNIQUE INDEX uq_library_cards_one_unreplaced_per_user
    ON library_cards (user_id)
    WHERE status <> 'REPLACED';

CREATE INDEX idx_library_cards_status_expires ON library_cards (status, expires_at);

CREATE TABLE loan_requests (
    id BIGSERIAL PRIMARY KEY,
    card_id BIGINT NOT NULL REFERENCES library_cards(id) ON DELETE CASCADE,
    title_id BIGINT NOT NULL REFERENCES book_titles(id) ON DELETE CASCADE,
    requested_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    status VARCHAR(16) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'FULFILLED')),
    reviewer_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    notes VARCHAR(1000),
    version BIGINT NOT NULL DEFAULT 0
);

CREATE INDEX idx_loan_requests_status_time ON loan_requests (status, requested_at DESC);
CREATE INDEX idx_loan_requests_card ON loan_requests (card_id, requested_at DESC);

CREATE TABLE loans (
    id BIGSERIAL PRIMARY KEY,
    card_id BIGINT NOT NULL REFERENCES library_cards(id) ON DELETE CASCADE,
    copy_id BIGINT NOT NULL REFERENCES book_copies(id) ON DELETE RESTRICT,
    request_id BIGINT REFERENCES loan_requests(id) ON DELETE SET NULL,
    borrowed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    due_at TIMESTAMPTZ NOT NULL,
    returned_at TIMESTAMPTZ,
    renew_count SMALLINT NOT NULL DEFAULT 0 CHECK (renew_count >= 0),
    return_condition VARCHAR(16) CHECK (return_condition IS NULL OR return_condition IN ('NEW', 'GOOD', 'WORN', 'DAMAGED')),
    late_days INT NOT NULL DEFAULT 0 CHECK (late_days >= 0),
    status VARCHAR(16) NOT NULL DEFAULT 'BORROWED'
        CHECK (status IN ('BORROWED', 'RETURNED', 'OVERDUE', 'LOST')),
    handled_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    notes VARCHAR(1000),
    reminder_sent_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    version BIGINT NOT NULL DEFAULT 0
);

-- Ràng buộc DB: mỗi bản sách chỉ có tối đa 1 lượt mượn chưa trả
CREATE UNIQUE INDEX uq_loans_one_open_per_copy
    ON loans (copy_id)
    WHERE status IN ('BORROWED', 'OVERDUE');

CREATE INDEX idx_loans_card_status ON loans (card_id, status, borrowed_at DESC);
CREATE INDEX idx_loans_due_borrowed ON loans (due_at) WHERE status = 'BORROWED';

INSERT INTO role_permissions (role_id, permission_id) VALUES
    ('principal', 'LIBRARY_CIRCULATION'),
    ('principal', 'LIBRARY_CARD_MANAGE'),
    ('hieu_truong', 'LIBRARY_CIRCULATION'),
    ('hieu_truong', 'LIBRARY_CARD_MANAGE'),
    ('pho_hieu_truong', 'LIBRARY_CIRCULATION'),
    ('pho_hieu_truong', 'LIBRARY_CARD_MANAGE')
ON CONFLICT (role_id, permission_id) DO NOTHING;
