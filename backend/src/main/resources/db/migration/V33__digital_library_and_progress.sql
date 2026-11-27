-- V33: Thư viện số trên PostgreSQL, mượn sách số và tiến độ đọc theo tài khoản trường (Giai đoạn 6, Kế hoạch 2)

CREATE TABLE lib_categories (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    parent_id VARCHAR(64) REFERENCES lib_categories(id) ON DELETE SET NULL,
    ordinal INT NOT NULL DEFAULT 0
);

CREATE TABLE lib_books (
    id BIGSERIAL PRIMARY KEY,
    source VARCHAR(24) NOT NULL DEFAULT 'GDL' CHECK (source IN ('GDL', 'OPEN_LIBRARY', 'OTHER')),
    external_id VARCHAR(64) NOT NULL,
    post_id INT,
    h5p_id INT,
    book_code VARCHAR(80) NOT NULL,
    ordinal INT NOT NULL DEFAULT 0,
    title VARCHAR(300) NOT NULL,
    authors VARCHAR(500),
    illustrators VARCHAR(500),
    language VARCHAR(24) NOT NULL DEFAULT 'vi',
    level VARCHAR(100) NOT NULL DEFAULT '',
    categories VARCHAR(200),
    summary TEXT NOT NULL DEFAULT '',
    publisher VARCHAR(160) NOT NULL DEFAULT '',
    reader_publisher VARCHAR(160) NOT NULL DEFAULT '',
    reader_type VARCHAR(64) NOT NULL DEFAULT '',
    license VARCHAR(80) NOT NULL DEFAULT '',
    license_url VARCHAR(255) NOT NULL DEFAULT '',
    license_slug VARCHAR(64) NOT NULL DEFAULT '',
    license_source VARCHAR(32) NOT NULL DEFAULT '',
    license_evidence VARCHAR(64) NOT NULL DEFAULT '',
    updated_text VARCHAR(64) NOT NULL DEFAULT '',
    source_url VARCHAR(500) NOT NULL,
    cover_url VARCHAR(500) NOT NULL DEFAULT '',
    epub_url VARCHAR(500) NOT NULL DEFAULT '',
    has_epub BOOLEAN NOT NULL DEFAULT TRUE,
    has_audio BOOLEAN NOT NULL DEFAULT FALSE,
    page_count INT NOT NULL DEFAULT 0,
    credits_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    pages_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    published BOOLEAN NOT NULL DEFAULT TRUE,
    deleted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (source, external_id)
);

CREATE UNIQUE INDEX uq_lib_books_gdl_post_id ON lib_books (post_id) WHERE post_id IS NOT NULL;
CREATE INDEX idx_lib_books_ordinal ON lib_books (ordinal) WHERE published = TRUE AND deleted_at IS NULL;
CREATE INDEX idx_lib_books_fts ON lib_books USING gin (to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(authors, '')));

CREATE TABLE lib_textbooks (
    id VARCHAR(32) PRIMARY KEY,
    grade SMALLINT NOT NULL CHECK (grade IN (10, 11, 12)),
    subject_id VARCHAR(32) REFERENCES subjects(id) ON DELETE SET NULL,
    subject_label VARCHAR(100) NOT NULL,
    series VARCHAR(32) NOT NULL CHECK (series IN ('thong-nhat', 'khac')),
    collection_name VARCHAR(100) NOT NULL,
    ordinal INT NOT NULL DEFAULT 0,
    publisher VARCHAR(160) NOT NULL,
    language VARCHAR(40) NOT NULL DEFAULT 'Tiếng Việt',
    title VARCHAR(300) NOT NULL,
    external_ref VARCHAR(255) NOT NULL,
    cover_url VARCHAR(500) NOT NULL,
    cover_source VARCHAR(500) NOT NULL DEFAULT '',
    page_count INT,
    source_url VARCHAR(500) NOT NULL,
    pages_json JSONB,
    reader_source_url VARCHAR(500)
);

CREATE INDEX idx_lib_textbooks_grade_series ON lib_textbooks (grade, series, ordinal);

CREATE TABLE lib_resources (
    slug VARCHAR(100) PRIMARY KEY,
    ordinal INT NOT NULL DEFAULT 0,
    title VARCHAR(255) NOT NULL,
    original_title VARCHAR(255) NOT NULL DEFAULT '',
    subject VARCHAR(100) NOT NULL,
    language VARCHAR(40) NOT NULL DEFAULT 'Tiếng Anh',
    provider VARCHAR(32) NOT NULL DEFAULT 'OPENSTAX' CHECK (provider IN ('OPENSTAX', 'OTHER')),
    publisher VARCHAR(100) NOT NULL DEFAULT 'OpenStax',
    source_url VARCHAR(500) NOT NULL DEFAULT '',
    license VARCHAR(100) NOT NULL,
    license_url VARCHAR(255) NOT NULL DEFAULT '',
    cover_url VARCHAR(500) NOT NULL,
    pdf_url VARCHAR(500) NOT NULL,
    online_reader VARCHAR(500) NOT NULL DEFAULT '',
    updated_text VARCHAR(64) NOT NULL DEFAULT '',
    authors_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    metadata_checked_at DOUBLE PRECISION,
    page_count INT,
    summary TEXT NOT NULL
);

CREATE TABLE lib_digital_loans (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    book_id BIGINT NOT NULL REFERENCES lib_books(id) ON DELETE CASCADE,
    borrowed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    due_at TIMESTAMPTZ NOT NULL,
    returned_at TIMESTAMPTZ,
    status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('ACTIVE', 'RETURNED', 'EXPIRED'))
);

CREATE UNIQUE INDEX uq_lib_digital_loans_active
    ON lib_digital_loans (user_id, book_id) WHERE status = 'ACTIVE';
CREATE INDEX idx_lib_digital_loans_user
    ON lib_digital_loans (user_id, status, borrowed_at DESC);

CREATE TABLE lib_reading_progress (
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    book_id BIGINT NOT NULL REFERENCES lib_books(id) ON DELETE CASCADE,
    page_index INT NOT NULL DEFAULT 0,
    location VARCHAR(120) NOT NULL DEFAULT 'page:1',
    percent NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (percent >= 0 AND percent <= 100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, book_id)
);

CREATE TABLE lib_settings (
    key VARCHAR(64) PRIMARY KEY,
    value_json JSONB NOT NULL,
    updated_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE lib_media_cache (
    hash VARCHAR(64) PRIMARY KEY,
    source_url VARCHAR(1000) NOT NULL,
    content_type VARCHAR(120) NOT NULL,
    bytes BIGINT NOT NULL DEFAULT 0,
    stored_file_id UUID REFERENCES stored_files(id) ON DELETE SET NULL,
    fetched_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMPTZ
);

INSERT INTO lib_settings (key, value_json) VALUES
    ('contact', '{
        "address": "Khu tái định cư 38ha, phường Đông Hưng Thuận, Thành phố Hồ Chí Minh",
        "phone": "",
        "email": "",
        "website": "https://thptphanvanhon.hcm.edu.vn/",
        "contactUrl": "https://thptphanvanhon.hcm.edu.vn/lienhe",
        "source": "https://baocaonhanh.hcm.edu.vn/csgd/phuong/so",
        "sourceTitle": "Cổng Báo cáo nhanh · Sở GD&ĐT TP.HCM"
    }'::jsonb),
    ('opening_hours', '{
        "weekdays": "Thứ Hai – Thứ Sáu: 07:00 – 11:30, 13:00 – 16:30",
        "saturday": "Thứ Bảy: 07:00 – 11:00",
        "sunday": "Nghỉ Chủ nhật và các ngày lễ",
        "digitalLoanDays": 14
    }'::jsonb),
    ('catalog_meta', '{"fetchedAt": "2026-11-27T15:34:33Z", "cached": false}'::jsonb)
ON CONFLICT (key) DO NOTHING;
