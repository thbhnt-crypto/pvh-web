CREATE TABLE content_categories (
    id VARCHAR(32) PRIMARY KEY,
    name VARCHAR(128) NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE
);
INSERT INTO content_categories(id,name) VALUES ('TIN_TUC','Tin tức'),('THONG_BAO','Thông báo'),('HOAT_DONG','Hoạt động'),('TUYEN_SINH','Tuyển sinh'),('DOAN_THE','Đoàn thể');
CREATE TABLE content_posts (
    id BIGSERIAL PRIMARY KEY,
    author_id BIGINT NOT NULL REFERENCES users(id),
    category_id VARCHAR(32) NOT NULL REFERENCES content_categories(id),
    channel VARCHAR(32) NOT NULL CHECK (channel IN ('ARTICLE','ANNOUNCEMENT','DEPARTMENT_FEED','CULTURE')),
    title VARCHAR(200) NOT NULL,
    slug VARCHAR(240) NOT NULL UNIQUE,
    summary VARCHAR(2000) NOT NULL,
    content TEXT NOT NULL,
    source_url VARCHAR(512),
    image_file_id UUID REFERENCES stored_files(id),
    is_featured BOOLEAN NOT NULL DEFAULT FALSE,
    urgency VARCHAR(16) NOT NULL DEFAULT 'NORMAL',
    status VARCHAR(32) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','IN_REVIEW','CHANGES_REQUESTED','REJECTED','SCHEDULED','PUBLISHED','WITHDRAWN')),
    revision INT NOT NULL DEFAULT 1,
    approved_revision INT,
    scheduled_at TIMESTAMPTZ,
    published_at TIMESTAMPTZ,
    version BIGINT NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_public_posts ON content_posts(status,published_at DESC);
CREATE INDEX idx_scheduled_posts ON content_posts(scheduled_at) WHERE status='SCHEDULED';
CREATE TABLE content_revisions (
    id BIGSERIAL PRIMARY KEY,
    post_id BIGINT NOT NULL REFERENCES content_posts(id),
    revision INT NOT NULL,
    actor_id BIGINT NOT NULL REFERENCES users(id),
    title VARCHAR(200) NOT NULL,
    summary VARCHAR(2000) NOT NULL,
    content TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(post_id,revision)
);
CREATE TABLE content_approval_actions (
    id BIGSERIAL PRIMARY KEY,
    post_id BIGINT NOT NULL REFERENCES content_posts(id),
    revision INT NOT NULL,
    actor_id BIGINT NOT NULL REFERENCES users(id),
    action VARCHAR(32) NOT NULL,
    notes VARCHAR(2000) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE content_gallery (
    id BIGSERIAL PRIMARY KEY,
    post_id BIGINT NOT NULL REFERENCES content_posts(id),
    file_id UUID REFERENCES stored_files(id),
    video_url VARCHAR(512),
    caption VARCHAR(500) NOT NULL,
    CHECK ((file_id IS NULL) <> (video_url IS NULL))
);
