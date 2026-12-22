-- V54 — Trạng thái bản nháp bài viết đang soạn trong Trợ lý AI (Chatbot tự động đăng bài).
CREATE TABLE ai_content_drafts (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    linked_post_id BIGINT REFERENCES content_posts(id) ON DELETE SET NULL,
    title VARCHAR(200) NOT NULL,
    slug VARCHAR(240) NOT NULL,
    summary VARCHAR(2000) NOT NULL,
    content TEXT NOT NULL,
    category_id VARCHAR(32) NOT NULL REFERENCES content_categories(id),
    channel VARCHAR(32) NOT NULL DEFAULT 'ARTICLE'
        CHECK (channel IN ('ARTICLE', 'ANNOUNCEMENT', 'DEPARTMENT_FEED', 'CULTURE')),
    urgency VARCHAR(16) NOT NULL DEFAULT 'NORMAL'
        CHECK (urgency IN ('NORMAL', 'URGENT', 'CRITICAL')),
    is_featured BOOLEAN NOT NULL DEFAULT FALSE,
    source_url VARCHAR(512),
    image_file_id UUID REFERENCES stored_files(id) ON DELETE SET NULL,
    gallery_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    scheduled_at TIMESTAMPTZ,
    draft_state VARCHAR(32) NOT NULL DEFAULT 'EDITING'
        CHECK (draft_state IN ('EDITING', 'SAVED_DRAFT', 'SUBMITTED', 'SCHEDULED', 'PUBLISHED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_ai_content_drafts_linked_post
    ON ai_content_drafts(linked_post_id)
    WHERE linked_post_id IS NOT NULL;
