INSERT INTO roles (id, name, description) VALUES
    ('hieu_truong', 'Hiệu trưởng', 'Quản lý toàn trường và phê duyệt cuối'),
    ('pho_hieu_truong', 'Phó hiệu trưởng', 'Quản lý toàn trường và phụ trách theo mảng'),
    ('to_truong', 'Tổ trưởng chuyên môn', 'Quản lý công việc trong tổ chuyên môn'),
    ('to_pho', 'Tổ phó chuyên môn', 'Hỗ trợ công việc trong tổ chuyên môn'),
    ('ke_toan', 'Kế toán', 'Quản lý nghiệp vụ tài chính của trường'),
    ('y_te', 'Cán bộ y tế', 'Quản lý hồ sơ sức khỏe học sinh');

INSERT INTO permissions (id, module, action, description) VALUES
    ('STAFF_PROFILE_READ', 'PROFILE', 'READ', 'Xem hồ sơ cán bộ theo phạm vi'),
    ('STAFF_PROFILE_WRITE', 'PROFILE', 'WRITE', 'Cập nhật hồ sơ cán bộ theo phạm vi'),
    ('TRANSCRIPT_READ', 'ACADEMIC', 'READ', 'Đọc học bạ theo phạm vi'),
    ('TRANSCRIPT_SIGN', 'ACADEMIC', 'SIGN', 'Ký học bạ'),
    ('CONDUCT_WRITE', 'ACADEMIC', 'WRITE', 'Ghi kết quả rèn luyện'),
    ('REWARD_DISCIPLINE_WRITE', 'ACADEMIC', 'WRITE', 'Ghi khen thưởng và kỷ luật'),
    ('TIMETABLE_GENERATE', 'TIMETABLE', 'GENERATE', 'Sinh thời khóa biểu'),
    ('TIMETABLE_PUBLISH', 'TIMETABLE', 'PUBLISH', 'Công bố thời khóa biểu'),
    ('DEPT_PLAN_WRITE', 'ORGANIZATION', 'WRITE', 'Soạn kế hoạch tổ'),
    ('DEPT_PLAN_APPROVE', 'ORGANIZATION', 'APPROVE', 'Duyệt kế hoạch tổ theo phạm vi'),
    ('LIBRARY_CIRCULATION', 'LIBRARY', 'CIRCULATE', 'Quản lý mượn trả sách'),
    ('LIBRARY_CARD_MANAGE', 'LIBRARY', 'MANAGE', 'Quản lý thẻ thư viện'),
    ('EXAM_BANK_WRITE', 'EXAM_BANK', 'WRITE', 'Soạn đề và câu hỏi'),
    ('EXAM_BANK_APPROVE', 'EXAM_BANK', 'APPROVE', 'Duyệt đề và câu hỏi theo phạm vi'),
    ('HEALTH_RECORD_READ', 'HEALTH', 'READ', 'Xem hồ sơ sức khỏe theo phạm vi'),
    ('HEALTH_RECORD_WRITE', 'HEALTH', 'WRITE', 'Cập nhật hồ sơ sức khỏe theo phạm vi');

INSERT INTO role_permissions (role_id, permission_id) VALUES
    ('principal','STAFF_PROFILE_READ'), ('principal','TRANSCRIPT_READ'), ('principal','DEPT_PLAN_APPROVE'),
    ('hieu_truong','STAFF_PROFILE_WRITE'), ('hieu_truong','TRANSCRIPT_SIGN'),
    ('pho_hieu_truong','TRANSCRIPT_SIGN'),
    ('giao_vu','STAFF_PROFILE_READ'), ('giao_vu','STAFF_PROFILE_WRITE'), ('giao_vu','TRANSCRIPT_READ'),
    ('giao_vu','REWARD_DISCIPLINE_WRITE'), ('giao_vu','TIMETABLE_GENERATE'), ('giao_vu','TIMETABLE_PUBLISH'),
    ('gv_chunhiem','TRANSCRIPT_READ'), ('gv_chunhiem','CONDUCT_WRITE'),
    ('student','TRANSCRIPT_READ'), ('guardian','TRANSCRIPT_READ'),
    ('to_truong','STAFF_PROFILE_READ'), ('to_truong','DEPT_PLAN_WRITE'), ('to_truong','DEPT_PLAN_APPROVE'),
    ('to_truong','EXAM_BANK_WRITE'), ('to_truong','EXAM_BANK_APPROVE'),
    ('to_pho','STAFF_PROFILE_READ'), ('to_pho','DEPT_PLAN_WRITE'), ('to_pho','EXAM_BANK_WRITE'),
    ('teacher','STAFF_PROFILE_READ'), ('teacher','EXAM_BANK_WRITE'),
    ('gv_bomon','STAFF_PROFILE_READ'), ('gv_bomon','EXAM_BANK_WRITE'),
    ('thu_thu','LIBRARY_CIRCULATION'), ('thu_thu','LIBRARY_CARD_MANAGE'),
    ('y_te','HEALTH_RECORD_READ'), ('y_te','HEALTH_RECORD_WRITE');

INSERT INTO role_permissions (role_id, permission_id)
SELECT leader.role_id, principal.permission_id
FROM (VALUES ('hieu_truong'), ('pho_hieu_truong')) AS leader(role_id)
CROSS JOIN role_permissions AS principal
WHERE principal.role_id = 'principal'
ON CONFLICT DO NOTHING;

ALTER TABLE user_role_scopes ADD CONSTRAINT ck_school_scope_type
    CHECK (scope_type IN ('GLOBAL', 'CLASS', 'SUBJECT', 'DEPARTMENT', 'STUDENT', 'GRADE', 'SELF', 'DOMAIN'));

UPDATE department_members
SET role_in_dept = CASE
    WHEN upper(trim(role_in_dept)) IN ('HEAD', 'LEADER') THEN 'HEAD'
    WHEN upper(trim(role_in_dept)) IN ('DEPUTY', 'VICE_HEAD', 'DEPUTY_HEAD') THEN 'DEPUTY'
    ELSE 'MEMBER'
END
WHERE role_in_dept NOT IN ('HEAD','DEPUTY','MEMBER');

ALTER TABLE department_members ADD CONSTRAINT ck_department_member_role
    CHECK (role_in_dept IN ('HEAD', 'DEPUTY', 'MEMBER'));
