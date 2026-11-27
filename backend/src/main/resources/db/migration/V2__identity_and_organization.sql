-- M02 Schema: Identity, Organization, Scoped RBAC, and Security Tokens
-- Strictly preserves V1 Flyway baseline and adheres to PostgreSQL 17

CREATE TABLE IF NOT EXISTS users (
    id BIGSERIAL PRIMARY KEY,
    username VARCHAR(64) UNIQUE NOT NULL,
    email VARCHAR(128) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(128) NOT NULL,
    phone VARCHAR(20),
    code VARCHAR(32) UNIQUE,
    status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
    must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
    failed_login_attempts INT NOT NULL DEFAULT 0,
    locked_until TIMESTAMPTZ,
    security_version BIGINT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_users_username ON users (username);
CREATE INDEX IF NOT EXISTS idx_users_email ON users (email);
CREATE INDEX IF NOT EXISTS idx_users_status ON users (status);
CREATE INDEX IF NOT EXISTS idx_users_code ON users (code);

CREATE TABLE IF NOT EXISTS roles (
    id VARCHAR(32) PRIMARY KEY,
    name VARCHAR(64) NOT NULL,
    description TEXT
);

CREATE TABLE IF NOT EXISTS permissions (
    id VARCHAR(64) PRIMARY KEY,
    module VARCHAR(32) NOT NULL,
    action VARCHAR(32) NOT NULL,
    description TEXT
);

CREATE TABLE IF NOT EXISTS role_permissions (
    role_id VARCHAR(32) NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_id VARCHAR(64) NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE IF NOT EXISTS user_role_scopes (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id VARCHAR(32) NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    scope_type VARCHAR(32) NOT NULL,
    scope_id VARCHAR(64) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (user_id, role_id, scope_type, scope_id)
);

CREATE INDEX IF NOT EXISTS idx_user_role_scopes_user ON user_role_scopes (user_id);
CREATE INDEX IF NOT EXISTS idx_user_role_scopes_role ON user_role_scopes (role_id);

CREATE TABLE IF NOT EXISTS departments (
    id VARCHAR(32) PRIMARY KEY,
    name VARCHAR(128) NOT NULL,
    code VARCHAR(32) NOT NULL UNIQUE,
    type VARCHAR(32) NOT NULL,
    leader_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    description TEXT,
    contact_email VARCHAR(128),
    contact_phone VARCHAR(20),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS department_members (
    department_id VARCHAR(32) NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_in_dept VARCHAR(32) NOT NULL DEFAULT 'MEMBER',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (department_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_dept_members_dept ON department_members (department_id);
CREATE INDEX IF NOT EXISTS idx_dept_members_user ON department_members (user_id);

CREATE TABLE IF NOT EXISTS guardians (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    relationship VARCHAR(32) NOT NULL DEFAULT 'OTHER',
    id_card_number VARCHAR(20),
    occupation VARCHAR(128),
    address TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS guardian_student_links (
    id BIGSERIAL PRIMARY KEY,
    guardian_id BIGINT NOT NULL REFERENCES guardians(id) ON DELETE CASCADE,
    student_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status VARCHAR(32) NOT NULL DEFAULT 'PENDING',
    verified_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    verified_at TIMESTAMPTZ,
    verification_notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (guardian_id, student_id)
);

CREATE TABLE IF NOT EXISTS email_verification_tokens (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_email_verif_hash ON email_verification_tokens (token_hash);
CREATE INDEX IF NOT EXISTS idx_email_verif_user ON email_verification_tokens (user_id);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_pwd_reset_hash ON password_reset_tokens (token_hash);
CREATE INDEX IF NOT EXISTS idx_pwd_reset_user ON password_reset_tokens (user_id);

-- System baseline standard roles
INSERT INTO roles (id, name, description) VALUES
    ('admin', 'Quản trị viên kỹ thuật', 'Quản trị tài khoản, danh mục hệ thống và cấu hình hạ tầng')
    ON CONFLICT (id) DO NOTHING;
INSERT INTO roles (id, name, description) VALUES
    ('principal', 'Ban Giám Hiệu', 'Hiệu trưởng và Phó Hiệu trưởng phụ trách quản lý tổng thể')
    ON CONFLICT (id) DO NOTHING;
INSERT INTO roles (id, name, description) VALUES
    ('giao_vu', 'Cán bộ Giáo vụ', 'Quản lý lịch giảng dạy, danh mục học vụ và phân công chuyên môn')
    ON CONFLICT (id) DO NOTHING;
INSERT INTO roles (id, name, description) VALUES
    ('giam_thi', 'Cán bộ Giám thị', 'Theo dõi nền nếp, kiểm tra chuyên cần và kỷ luật học sinh')
    ON CONFLICT (id) DO NOTHING;
INSERT INTO roles (id, name, description) VALUES
    ('gv_chunhiem', 'Giáo viên Chủ nhiệm', 'Quản lý lớp chủ nhiệm, sổ nhận xét, liên lạc phụ huynh')
    ON CONFLICT (id) DO NOTHING;
INSERT INTO roles (id, name, description) VALUES
    ('gv_bomon', 'Giáo viên Bộ môn', 'Nhập điểm môn học, bài tập về nhà, giáo án điện tử')
    ON CONFLICT (id) DO NOTHING;
INSERT INTO roles (id, name, description) VALUES
    ('teacher', 'Giáo viên', 'Giáo viên trong hội đồng sư phạm nhà trường')
    ON CONFLICT (id) DO NOTHING;
INSERT INTO roles (id, name, description) VALUES
    ('doan_truong', 'Bí thư Đoàn trường', 'Quản lý công tác thanh niên, hoạt động phong trào và thi đua chi đoàn')
    ON CONFLICT (id) DO NOTHING;
INSERT INTO roles (id, name, description) VALUES
    ('thu_thu', 'Cán bộ Thư viện', 'Quản lý thư viện số, tài liệu học tập điện tử và mượn trả sách')
    ON CONFLICT (id) DO NOTHING;
INSERT INTO roles (id, name, description) VALUES
    ('van_phong', 'Văn phòng / Hành chính', 'Xử lý thủ tục một cửa, đơn thư trực tuyến và văn thư')
    ON CONFLICT (id) DO NOTHING;
INSERT INTO roles (id, name, description) VALUES
    ('student', 'Học sinh', 'Tra cứu kết quả học tập, thời khóa biểu, làm bài tập và hỏi đáp AI')
    ON CONFLICT (id) DO NOTHING;
INSERT INTO roles (id, name, description) VALUES
    ('guardian', 'Phụ huynh học sinh', 'Theo dõi điểm số, chuyên cần và nộp đơn xin nghỉ học cho con')
    ON CONFLICT (id) DO NOTHING;
INSERT INTO roles (id, name, description) VALUES
    ('guest', 'Khách vãng lai', 'Xem tin tức công khai và gửi câu hỏi tư vấn tuyển sinh')
    ON CONFLICT (id) DO NOTHING;

-- Granular permissions
INSERT INTO permissions (id, module, action, description) VALUES
    ('USER_READ', 'USER', 'READ', 'Xem danh sách và chi tiết tài khoản'),
    ('USER_WRITE', 'USER', 'WRITE', 'Tạo và cập nhật thông tin tài khoản'),
    ('USER_DELETE', 'USER', 'DELETE', 'Vô hiệu hóa tài khoản'),
    ('ROLE_READ', 'ROLE', 'READ', 'Xem danh mục vai trò và quyền hạn'),
    ('ROLE_WRITE', 'ROLE', 'WRITE', 'Cập nhật phân quyền người dùng'),
    ('DEPT_READ', 'ORGANIZATION', 'READ', 'Xem danh sách phòng ban và thành viên'),
    ('DEPT_WRITE', 'ORGANIZATION', 'WRITE', 'Tạo và cập nhật phòng ban'),
    ('STUDENT_RECORD_READ', 'ACADEMIC', 'READ', 'Xem học bạ và điểm số cá nhân học sinh'),
    ('STUDENT_RECORD_WRITE', 'ACADEMIC', 'WRITE', 'Nhập và chỉnh sửa hồ sơ học bạ'),
    ('ATTENDANCE_READ', 'ATTENDANCE', 'READ', 'Xem sổ điểm danh'),
    ('ATTENDANCE_WRITE', 'ATTENDANCE', 'WRITE', 'Thực hiện điểm danh và duyệt đơn nghỉ'),
    ('AI_CHAT', 'AI', 'USE', 'Sử dụng trợ lý ảo AI của nhà trường') ON CONFLICT (id) DO NOTHING;

-- Map admin permissions: strictly technical administrative permissions (no STUDENT_RECORD_READ)
INSERT INTO role_permissions (role_id, permission_id) VALUES
    ('admin', 'USER_READ'),
    ('admin', 'USER_WRITE'),
    ('admin', 'USER_DELETE'),
    ('admin', 'ROLE_READ'),
    ('admin', 'ROLE_WRITE'),
    ('admin', 'DEPT_READ'),
    ('admin', 'DEPT_WRITE')
    ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Map principal permissions: administrative + academic oversight
INSERT INTO role_permissions (role_id, permission_id) VALUES
    ('principal', 'USER_READ'),
    ('principal', 'ROLE_READ'),
    ('principal', 'DEPT_READ'),
    ('principal', 'DEPT_WRITE'),
    ('principal', 'STUDENT_RECORD_READ'),
    ('principal', 'ATTENDANCE_READ'),
    ('principal', 'AI_CHAT')
    ON CONFLICT (role_id, permission_id) DO NOTHING;
