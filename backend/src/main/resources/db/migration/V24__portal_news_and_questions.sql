-- V24 — Trang chính: tin tự động từ nguồn ngoài, hỏi đáp công khai (giai đoạn 0b).
-- Thiết kế: docs/implementation/KE-HOACH-2-THIET-KE-CSDL.md mục V24.
-- Nguồn và chuyên mục khớp phan-van-hon-local/web-chinh/worker/official-updates.js
-- (officialSources, updateFeeds, supplementedSections) và thu-vien-so/news_source.py (SOURCES).
-- Bài trường tự đăng vẫn ở content_posts; bảng ở đây chỉ chứa tin lấy tự động.

CREATE TABLE news_sources (
    key VARCHAR(40) PRIMARY KEY,
    name VARCHAR(200) NOT NULL,
    url VARCHAR(512) NOT NULL,
    kind VARCHAR(8) NOT NULL CHECK (kind IN ('RSS','HTML')),
    parser_key VARCHAR(40) NOT NULL,
    consumer VARCHAR(16) NOT NULL DEFAULT 'PORTAL' CHECK (consumer IN ('PORTAL','LIBRARY')),
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    refresh_seconds INT NOT NULL DEFAULT 180 CHECK (refresh_seconds BETWEEN 60 AND 86400),
    last_checked_at TIMESTAMPTZ,
    last_success_at TIMESTAMPTZ,
    last_status VARCHAR(8) CHECK (last_status IN ('OK','FAILED')),
    last_error VARCHAR(500),
    failure_count INT NOT NULL DEFAULT 0 CHECK (failure_count >= 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    version BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE news_sections (
    key VARCHAR(24) PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    filter_rule VARCHAR(24) NOT NULL CHECK (filter_rule IN ('NEWS','DOCUMENTS','VIDEO','UNIONS','AWARENESS','LEGAL','PREVENTION','ADMISSIONS','INVITATIONS','CULTURE','LIBRARY')),
    ordinal INT NOT NULL DEFAULT 0
);

-- Đường dẫn chuyên mục trên trang chính (một chuyên mục có thể có nhiều đường dẫn).
CREATE TABLE news_section_paths (
    portal_path VARCHAR(200) PRIMARY KEY,
    section_key VARCHAR(24) NOT NULL REFERENCES news_sections(key)
);

-- Một chuyên mục gộp nhiều nguồn; cùng một nguồn có thể được đọc theo nhiều "mode" (ví dụ city:news, city:documents).
CREATE TABLE news_section_sources (
    section_key VARCHAR(24) NOT NULL REFERENCES news_sections(key),
    source_key VARCHAR(40) NOT NULL REFERENCES news_sources(key),
    mode VARCHAR(24) NOT NULL DEFAULT 'default',
    ordinal INT NOT NULL DEFAULT 0,
    PRIMARY KEY (section_key, source_key, mode)
);

CREATE TABLE external_news_items (
    id BIGSERIAL PRIMARY KEY,
    source_key VARCHAR(40) NOT NULL REFERENCES news_sources(key),
    external_url VARCHAR(1024) NOT NULL UNIQUE,
    title VARCHAR(500) NOT NULL,
    summary VARCHAR(2000),
    published_at TIMESTAMPTZ,
    listed_date_text VARCHAR(40),
    cover_url VARCHAR(1024),
    cover_source VARCHAR(16) CHECK (cover_source IN ('FEED','ARTICLE','NONE')),
    document_type VARCHAR(80),
    document_number VARCHAR(80),
    topic VARCHAR(80),
    first_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    hidden BOOLEAN NOT NULL DEFAULT FALSE,
    hidden_by BIGINT REFERENCES users(id),
    hidden_reason VARCHAR(500),
    version BIGINT NOT NULL DEFAULT 0
);
CREATE INDEX external_news_source_published ON external_news_items(source_key, published_at DESC);
CREATE INDEX external_news_visible ON external_news_items(published_at DESC) WHERE hidden = FALSE;

-- Ảnh chụp danh sách tin của từng nguồn/mode ở lần đồng bộ gần nhất (thứ tự + biến thể title/date/photo/id riêng
-- của nguồn đó). Một URL có thể xuất hiện ở nhiều nguồn/mode (ví dụ trang chính và thư viện cùng đọc RSS của trường);
-- external_news_items vẫn giữ một bản ghi chung theo URL để upsert và ẩn tin. (Đề xuất của Codex, CODEX-M1-Q1.)
CREATE TABLE news_source_feed_items (
    source_key VARCHAR(40) NOT NULL REFERENCES news_sources(key),
    mode VARCHAR(24) NOT NULL DEFAULT 'default',
    external_url VARCHAR(1024) NOT NULL REFERENCES external_news_items(external_url) ON DELETE CASCADE,
    ordinal INT NOT NULL,
    payload JSONB NOT NULL,
    synced_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (source_key, mode, external_url)
);
CREATE INDEX news_source_feed_items_order ON news_source_feed_items(source_key, mode, ordinal);

CREATE TABLE news_sync_runs (
    id BIGSERIAL PRIMARY KEY,
    source_key VARCHAR(40) NOT NULL REFERENCES news_sources(key),
    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    finished_at TIMESTAMPTZ,
    status VARCHAR(8) NOT NULL DEFAULT 'RUNNING' CHECK (status IN ('RUNNING','OK','FAILED')),
    items_found INT NOT NULL DEFAULT 0,
    items_new INT NOT NULL DEFAULT 0,
    error VARCHAR(500)
);
CREATE INDEX news_sync_runs_recent ON news_sync_runs(source_key, started_at DESC);

-- Hộp hỏi đáp ở trang Liên hệ. Dữ liệu cá nhân: chỉ văn phòng/BGH được xem (kiểm ở service).
CREATE TABLE public_questions (
    id BIGSERIAL PRIMARY KEY,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    full_name VARCHAR(120) NOT NULL,
    address VARCHAR(300) NOT NULL,
    email VARCHAR(160) NOT NULL,
    phone VARCHAR(32) NOT NULL,
    subject VARCHAR(200) NOT NULL,
    content VARCHAR(4000) NOT NULL,
    status VARCHAR(12) NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW','ANSWERED','SPAM')),
    answered_by BIGINT REFERENCES users(id),
    answer VARCHAR(4000),
    answered_at TIMESTAMPTZ,
    client_ip_hash CHAR(64),
    version BIGINT NOT NULL DEFAULT 0
);
CREATE INDEX public_questions_status ON public_questions(status, created_at DESC);

-- Mã chống spam dùng một lần (thay question_challenges của SQLite cũ); chỉ lưu băm đáp án.
CREATE TABLE public_question_challenges (
    token VARCHAR(64) PRIMARY KEY,
    answer_hash CHAR(64) NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX public_question_challenges_expiry ON public_question_challenges(expires_at);

-- ---------- Dữ liệu danh mục: 14 nguồn trang chính + 3 nguồn thư viện ----------
INSERT INTO news_sources (key, name, url, kind, parser_key, consumer, refresh_seconds) VALUES
 ('schoolNews',      'Trường THPT Phan Văn Hớn', 'https://thptphanvanhon.hcm.edu.vn/rsskhoitruong.aspx?kt=1', 'RSS',  'hcmEduRss',     'PORTAL', 180),
 ('schoolDocuments', 'Trường THPT Phan Văn Hớn', 'https://thptphanvanhon.hcm.edu.vn/rsskhoitruong.aspx?kt=2', 'RSS',  'hcmEduRss',     'PORTAL', 180),
 ('city',            'Sở GD&ĐT TP.HCM và các đơn vị trực thuộc', 'https://thptphanvanhon.hcm.edu.vn/', 'HTML', 'hcmEduHomeWidgets', 'PORTAL', 180),
 ('cityDocuments',   'Sở GD&ĐT TP.HCM và các đơn vị trực thuộc', 'https://thptphanvanhon.hcm.edu.vn/tinsogd/rss/vb', 'HTML', 'hcmEduDocumentTable', 'PORTAL', 180),
 ('ministry',        'Cục Quản lý chất lượng · Bộ GD&ĐT', 'https://vqa.moet.gov.vn/vi/news/rss/', 'RSS', 'moetRss', 'PORTAL', 180),
 ('nguyenDu',        'Trường THPT Nguyễn Du', 'https://thptnguyendu.hcm.edu.vn/tin-video/c/62774', 'HTML', 'hcmEduCategory', 'PORTAL', 180),
 ('namSaiGon',       'Trường TH, THCS và THPT Nam Sài Gòn', 'https://thptnamsaigon.hcm.edu.vn/tin-video/c/71884/1', 'HTML', 'hcmEduCategory', 'PORTAL', 180),
 ('namSaiGonYouth',  'Đoàn trường Nam Sài Gòn', 'https://thptnamsaigon.hcm.edu.vn/doan-truong/c/100335', 'HTML', 'hcmEduCategory', 'PORTAL', 180),
 ('youth',           'Trung ương Đoàn TNCS Hồ Chí Minh', 'https://doanthanhnien.vn/danh-muc/chuyen-muc-938', 'HTML', 'doanThanhNien', 'PORTAL', 180),
 ('youthCity',       'Thành Đoàn TP.HCM', 'https://dtn01.myportal.vn/tin-tuc/chuyen-muc/phong-trao-chuong-trinh-3963', 'HTML', 'myPortal', 'PORTAL', 180),
 ('schoolSafety',    'Phòng Học sinh, sinh viên · Sở GD&ĐT TP.HCM', 'https://hssv.hcm.edu.vn/', 'HTML', 'hcmEduHomeWidgets', 'PORTAL', 180),
 ('truongChinhLaw',  'Trường THPT Trường Chinh', 'https://thpttruongchinh.hcm.edu.vn/nam-hoc-2026-2027/c/100060', 'HTML', 'hcmEduCategory', 'PORTAL', 180),
 ('healthEducation', 'Trung tâm Kiểm soát bệnh tật TP.HCM', 'https://hcdc.vn/category/van-de-suc-khoe/hivaids/', 'HTML', 'hcdc', 'PORTAL', 180),
 ('culture',         'Trang thông tin điện tử Hồ Chí Minh', 'https://hochiminh.vn/tin-tuc', 'HTML', 'hochiminhVn', 'PORTAL', 180),
 ('libMinistry',     'Cục Quản lý chất lượng · Bộ GD&ĐT', 'https://vqa.moet.gov.vn/vi/news/rss/', 'RSS', 'moetRss', 'LIBRARY', 600),
 ('libSchool',       'Trường THPT Phan Văn Hớn', 'https://thptphanvanhon.hcm.edu.vn/rsskhoitruong.aspx?kt=1', 'RSS', 'hcmEduRss', 'LIBRARY', 600),
 ('libTruongChinh',  'Trường THPT Trường Chinh', 'https://thpttruongchinh.hcm.edu.vn/rsskhoitruong.aspx?kt=1', 'RSS', 'hcmEduRss', 'LIBRARY', 600);

INSERT INTO news_sections (key, title, filter_rule, ordinal) VALUES
 ('news',        'Tin tức sự kiện',                     'NEWS',        1),
 ('documents',   'Văn bản',                             'DOCUMENTS',   2),
 ('video',       'Tin video',                           'VIDEO',       3),
 ('unions',      'Hoạt động đoàn thể',                  'UNIONS',      4),
 ('awareness',   'Tuyên truyền học đường',              'AWARENESS',   5),
 ('legal',       'Công tác pháp chế',                   'LEGAL',       6),
 ('prevention',  'Phòng chống ma túy, HIV/AIDS',        'PREVENTION',  7),
 ('admissions',  'Tuyển sinh lớp 10',                   'ADMISSIONS',  8),
 ('invitations', 'Thư mời',                             'INVITATIONS', 9),
 ('culture',     'Không gian văn hóa Hồ Chí Minh',      'CULTURE',     10),
 ('library',     'Tin tức thư viện',                    'LIBRARY',     11);

INSERT INTO news_section_paths (portal_path, section_key) VALUES
 ('/tin-tuc-su-kien/c/99750', 'news'),
 ('/van-ban/vbplus/99751/0/0/0', 'documents'),
 ('/van-ban/vbplus/0/0/0/0', 'documents'),
 ('/tin-video/c/99752', 'video'),
 ('/videocate', 'video'),
 ('/hoat-dong-doan-the/c/99755', 'unions'),
 ('/tuyen-truyen-hoc-duong', 'awareness'),
 ('/cong-tac-phap-che/c/99812', 'legal'),
 ('/phong-chong-ma-tuy-hiv-aids/c/99813', 'prevention'),
 ('/tuyen-sinh-lop-10/c/99766', 'admissions'),
 ('/thumoi', 'invitations'),
 ('/khong-gian-van-hoa-ho-chi-minh/c/99809', 'culture');

INSERT INTO news_section_sources (section_key, source_key, mode, ordinal) VALUES
 ('news', 'schoolNews', 'default', 1), ('news', 'city', 'news', 2), ('news', 'ministry', 'default', 3),
 ('documents', 'schoolDocuments', 'default', 1), ('documents', 'city', 'documents', 2), ('documents', 'cityDocuments', 'default', 3),
 ('video', 'nguyenDu', 'default', 1), ('video', 'namSaiGon', 'default', 2),
 ('unions', 'namSaiGonYouth', 'default', 1), ('unions', 'youth', 'default', 2), ('unions', 'youthCity', 'default', 3),
 ('awareness', 'schoolSafety', 'default', 1), ('awareness', 'truongChinhLaw', 'default', 2), ('awareness', 'healthEducation', 'default', 3),
 ('awareness', 'city', 'awareness', 4), ('awareness', 'namSaiGonYouth', 'default', 5),
 ('legal', 'truongChinhLaw', 'default', 1), ('legal', 'schoolSafety', 'default', 2), ('legal', 'city', 'awareness', 3),
 ('prevention', 'healthEducation', 'default', 1), ('prevention', 'schoolSafety', 'default', 2), ('prevention', 'city', 'awareness', 3),
 ('admissions', 'schoolNews', 'default', 1), ('admissions', 'city', 'news', 2), ('admissions', 'ministry', 'default', 3),
 ('invitations', 'city', 'invitations', 1),
 ('culture', 'culture', 'default', 1),
 ('library', 'libMinistry', 'default', 1), ('library', 'libSchool', 'default', 2), ('library', 'libTruongChinh', 'default', 3);
