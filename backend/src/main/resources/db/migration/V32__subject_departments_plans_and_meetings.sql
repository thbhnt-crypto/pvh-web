-- V32: Tổ chuyên môn, kế hoạch giảng dạy/sinh hoạt và biên bản họp (Giai đoạn 5, Kế hoạch 2)

ALTER TABLE departments
    ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

-- 8 tổ chuyên môn CT 2018 + 3 bộ phận hành chính/lãnh đạo chuẩn
INSERT INTO departments (id, code, name, type, is_active) VALUES
    ('TO_TOAN', 'TO_TOAN', 'Tổ Toán', 'ACADEMIC', TRUE),
    ('TO_VAN', 'TO_VAN', 'Tổ Ngữ văn', 'ACADEMIC', TRUE),
    ('TO_NGOAI_NGU', 'TO_NGOAI_NGU', 'Tổ Ngoại ngữ', 'ACADEMIC', TRUE),
    ('TO_TIN_HOC', 'TO_TIN_HOC', 'Tổ Tin học', 'ACADEMIC', TRUE),
    ('TO_LY_CONG_NGHE', 'TO_LY_CONG_NGHE', 'Tổ Vật lí – Công nghệ', 'ACADEMIC', TRUE),
    ('TO_HOA_SINH', 'TO_HOA_SINH', 'Tổ Hóa – Sinh', 'ACADEMIC', TRUE),
    ('TO_SU_DIA_KTPL', 'TO_SU_DIA_KTPL', 'Tổ Sử – Địa – GDKT&PL', 'ACADEMIC', TRUE),
    ('TO_GDTC_GDQP', 'TO_GDTC_GDQP', 'Tổ GDTC – GDQP-AN', 'ACADEMIC', TRUE),
    ('VAN_PHONG', 'VAN_PHONG', 'Văn phòng', 'ADMINISTRATIVE', TRUE),
    ('GIAM_THI', 'GIAM_THI', 'Giám thị', 'ADMINISTRATIVE', TRUE),
    ('BGH', 'BGH', 'Ban Giám hiệu', 'ADMINISTRATIVE', TRUE)
ON CONFLICT (id) DO UPDATE
    SET name = EXCLUDED.name,
        type = EXCLUDED.type,
        is_active = TRUE,
        updated_at = CURRENT_TIMESTAMP;

-- Đánh dấu các tổ gộp cũ không còn hoạt động (giữ dòng để không gãy FK của fixture cũ)
UPDATE departments
SET is_active = FALSE,
    updated_at = CURRENT_TIMESTAMP
WHERE id NOT IN (
    'TO_TOAN', 'TO_VAN', 'TO_NGOAI_NGU', 'TO_TIN_HOC',
    'TO_LY_CONG_NGHE', 'TO_HOA_SINH', 'TO_SU_DIA_KTPL', 'TO_GDTC_GDQP',
    'VAN_PHONG', 'GIAM_THI', 'BGH'
);

-- Ánh xạ môn học CT 2018 về đúng 8 tổ chuyên môn
UPDATE subjects SET department_id = 'TO_TOAN' WHERE id = 'TOAN';
UPDATE subjects SET department_id = 'TO_VAN' WHERE id = 'VAN';
UPDATE subjects SET department_id = 'TO_NGOAI_NGU' WHERE id = 'ANH';
UPDATE subjects SET department_id = 'TO_TIN_HOC' WHERE id = 'TIN_HOC';
UPDATE subjects SET department_id = 'TO_LY_CONG_NGHE' WHERE id IN ('LY', 'CONG_NGHE');
UPDATE subjects SET department_id = 'TO_HOA_SINH' WHERE id IN ('HOA', 'SINH');
UPDATE subjects SET department_id = 'TO_SU_DIA_KTPL' WHERE id IN ('SU', 'DIA', 'GDCD', 'GD_DIA_PHUONG');
UPDATE subjects SET department_id = 'TO_GDTC_GDQP' WHERE id IN ('THE_DUC', 'QPAN', 'AM_NHAC', 'MI_THUAT');

-- Chuyển thành viên từ các tổ gộp cũ sang 8 tổ chuyên môn + 3 bộ phận chuẩn an toàn
DO $migrate_departments$
DECLARE
    rec RECORD;
    target_dept VARCHAR(32);
    effective_role VARCHAR(32);
BEGIN
    FOR rec IN
        SELECT dm.user_id, dm.department_id AS old_dept, dm.role_in_dept,
               sp.main_subject_id,
               (SELECT s.department_id
                FROM teaching_assignments ta
                JOIN subjects s ON s.id = ta.subject_id
                WHERE ta.teacher_id = dm.user_id AND s.department_id IS NOT NULL
                ORDER BY ta.id DESC LIMIT 1) AS taught_dept
        FROM department_members dm
        JOIN departments d ON d.id = dm.department_id
        LEFT JOIN staff_profiles sp ON sp.user_id = dm.user_id
        WHERE d.is_active = FALSE
        ORDER BY (dm.role_in_dept = 'HEAD') DESC, dm.user_id
    LOOP
        SELECT s.department_id INTO target_dept
        FROM subjects s
        WHERE s.id = rec.main_subject_id AND s.department_id IS NOT NULL;

        IF target_dept IS NULL THEN
            target_dept := rec.taught_dept;
        END IF;

        IF target_dept IS NULL THEN
            target_dept := CASE rec.old_dept
                WHEN 'TO_TOAN_TIN' THEN 'TO_TOAN'
                WHEN 'TO_LY_HOA_SINH' THEN 'TO_LY_CONG_NGHE'
                WHEN 'TO_SU_DIA_CD' THEN 'TO_SU_DIA_KTPL'
                WHEN 'GIAO_VU' THEN 'VAN_PHONG'
                WHEN 'THU_VIEN' THEN 'VAN_PHONG'
                WHEN 'DOAN_TRUONG' THEN 'VAN_PHONG'
                ELSE 'VAN_PHONG'
            END;
        END IF;

        effective_role := rec.role_in_dept;
        IF effective_role = 'HEAD' AND EXISTS (
            SELECT 1 FROM department_members
            WHERE department_id = target_dept AND role_in_dept = 'HEAD' AND user_id <> rec.user_id
        ) THEN
            effective_role := 'MEMBER';
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM department_members dm2
            JOIN departments d2 ON d2.id = dm2.department_id
            WHERE dm2.user_id = rec.user_id AND d2.is_active = TRUE
        ) THEN
            INSERT INTO department_members (department_id, user_id, role_in_dept)
            VALUES (target_dept, rec.user_id, effective_role)
            ON CONFLICT (department_id, user_id) DO NOTHING;
        END IF;

        DELETE FROM department_members
        WHERE department_id = rec.old_dept AND user_id = rec.user_id;
    END LOOP;

    -- Cập nhật staff_profiles đang trỏ vào tổ cũ sang tổ hoạt động
    UPDATE staff_profiles sp
    SET department_id = COALESCE(
        (SELECT dm.department_id
         FROM department_members dm
         JOIN departments d ON d.id = dm.department_id
         WHERE dm.user_id = sp.user_id AND d.is_active = TRUE
         ORDER BY (d.type = 'ACADEMIC') DESC, dm.department_id
         LIMIT 1),
        (SELECT s.department_id FROM subjects s WHERE s.id = sp.main_subject_id),
        CASE sp.department_id
            WHEN 'TO_TOAN_TIN' THEN 'TO_TOAN'
            WHEN 'TO_LY_HOA_SINH' THEN 'TO_LY_CONG_NGHE'
            WHEN 'TO_SU_DIA_CD' THEN 'TO_SU_DIA_KTPL'
            ELSE 'VAN_PHONG'
        END
    )
    WHERE sp.department_id IS NOT NULL
      AND EXISTS (SELECT 1 FROM departments d WHERE d.id = sp.department_id AND d.is_active = FALSE);

    -- Bảo đảm mỗi giáo viên có môn chính trong staff_profiles chỉ thuộc đúng 1 tổ chuyên môn
    DELETE FROM department_members dm
    USING departments d
    WHERE dm.department_id = d.id
      AND d.type = 'ACADEMIC'
      AND EXISTS (
          SELECT 1 FROM staff_profiles sp
          WHERE sp.user_id = dm.user_id
            AND sp.department_id IS NOT NULL
            AND sp.department_id <> dm.department_id
            AND EXISTS (SELECT 1 FROM departments d2 WHERE d2.id = sp.department_id AND d2.is_active = TRUE AND d2.type = 'ACADEMIC')
      );

    INSERT INTO department_members (department_id, user_id, role_in_dept)
    SELECT sp.department_id, sp.user_id,
           CASE sp.position
               WHEN 'TO_TRUONG' THEN 'HEAD'
               WHEN 'TO_PHO' THEN 'DEPUTY'
               ELSE 'MEMBER'
           END
    FROM staff_profiles sp
    JOIN departments d ON d.id = sp.department_id AND d.is_active = TRUE
    WHERE NOT EXISTS (
        SELECT 1 FROM department_members dm
        JOIN departments d2 ON d2.id = dm.department_id AND d2.is_active = TRUE
        WHERE dm.user_id = sp.user_id
    )
    ON CONFLICT (department_id, user_id) DO NOTHING;

    -- Đồng bộ leader_id trên bảng departments theo thành viên HEAD
    UPDATE departments d
    SET leader_id = (
        SELECT dm.user_id FROM department_members dm
        WHERE dm.department_id = d.id AND dm.role_in_dept = 'HEAD'
        ORDER BY dm.user_id LIMIT 1
    )
    WHERE d.is_active = TRUE;
END
$migrate_departments$;

CREATE TABLE dept_plans (
    id BIGSERIAL PRIMARY KEY,
    department_id VARCHAR(32) NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
    academic_year_id BIGINT NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
    plan_type VARCHAR(20) NOT NULL CHECK (plan_type IN ('TEACHING', 'MEETING')),
    period VARCHAR(16) NOT NULL CHECK (period IN ('YEAR', 'MONTH', 'WEEK')),
    period_value VARCHAR(32) NOT NULL,
    title VARCHAR(255) NOT NULL,
    content TEXT NOT NULL,
    file_id UUID REFERENCES stored_files(id) ON DELETE SET NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT', 'SUBMITTED', 'APPROVED_BY_HEAD', 'APPROVED_BY_VP', 'REJECTED')),
    author_id BIGINT NOT NULL REFERENCES users(id),
    head_reviewer_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    head_reviewed_at TIMESTAMPTZ,
    reviewer_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    review_notes VARCHAR(2000),
    progress_percent SMALLINT NOT NULL DEFAULT 0 CHECK (progress_percent BETWEEN 0 AND 100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    version BIGINT NOT NULL DEFAULT 0
);

CREATE INDEX idx_dept_plans_dept_year
    ON dept_plans (department_id, academic_year_id, status, id DESC);

CREATE TABLE dept_meetings (
    id BIGSERIAL PRIMARY KEY,
    department_id VARCHAR(32) NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    scheduled_at TIMESTAMPTZ NOT NULL,
    location VARCHAR(200),
    agenda TEXT NOT NULL,
    minutes TEXT,
    minutes_file_id UUID REFERENCES stored_files(id) ON DELETE SET NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'SCHEDULED'
        CHECK (status IN ('SCHEDULED', 'DONE', 'CANCELLED')),
    secretary_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    version BIGINT NOT NULL DEFAULT 0
);

CREATE INDEX idx_dept_meetings_dept_time
    ON dept_meetings (department_id, scheduled_at DESC, id DESC);

CREATE TABLE dept_meeting_attendees (
    meeting_id BIGINT NOT NULL REFERENCES dept_meetings(id) ON DELETE CASCADE,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    attendance VARCHAR(16) NOT NULL DEFAULT 'PRESENT'
        CHECK (attendance IN ('PRESENT', 'EXCUSED', 'ABSENT')),
    note VARCHAR(500),
    PRIMARY KEY (meeting_id, user_id)
);

INSERT INTO role_permissions (role_id, permission_id) VALUES
    ('teacher', 'DEPT_PLAN_WRITE'),
    ('gv_bomon', 'DEPT_PLAN_WRITE'),
    ('gv_chunhiem', 'DEPT_PLAN_WRITE')
ON CONFLICT (role_id, permission_id) DO NOTHING;
