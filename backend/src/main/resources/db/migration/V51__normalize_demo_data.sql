-- Normalize seeded demonstration labels, codes, emails and names into standard school data.
-- Idempotent: safe on fresh databases (updates 0 rows) and existing databases.

-- 1. Academic years
UPDATE academic_years y
SET name = regexp_replace(y.name, '^DEMO(?:-SCHOOL| M10)?\s+', '')
WHERE y.name ~ '^DEMO(?:-SCHOOL| M10)?\s+'
  AND NOT EXISTS (
      SELECT 1 FROM academic_years other
      WHERE other.id <> y.id
        AND other.name = regexp_replace(y.name, '^DEMO(?:-SCHOOL| M10)?\s+', '')
  );

-- 2. Terms
UPDATE terms t
SET name = 'HK' || t.term_number || ' ' || y.name
FROM academic_years y
WHERE y.id = t.academic_year_id
  AND (t.name ILIKE '%demo%' OR t.name ILIKE '%mô phỏng%');

-- 3. Classes
UPDATE classes c
SET name = '12A5',
    room_number = CASE WHEN c.room_number ILIKE '%demo%' THEN 'P.305' ELSE c.room_number END
WHERE c.name = 'DEMO-12A1'
  AND NOT EXISTS (
      SELECT 1 FROM classes other
      WHERE other.academic_year_id = c.academic_year_id AND other.name = '12A5'
  );

UPDATE classes c
SET name = '12A6',
    room_number = CASE WHEN c.room_number ILIKE '%demo%' THEN 'P.306' ELSE c.room_number END
WHERE c.name = 'DEMO-12A2'
  AND NOT EXISTS (
      SELECT 1 FROM classes other
      WHERE other.academic_year_id = c.academic_year_id AND other.name = '12A6'
  );

UPDATE classes
SET room_number = 'P.301'
WHERE room_number ILIKE '%demo%';

-- 4. Base 18 operator/staff/student/guardian accounts (keep login usernames intact)
WITH base_map(username, full_name, code, email) AS (
    VALUES
        ('admin',             'Quản trị hệ thống',       'QT-001',    'admin@thptphanvanhon.edu.vn'),
        ('principal',         'Nguyễn Văn Hùng',         'CB-BGH-01', 'principal@thptphanvanhon.edu.vn'),
        ('giao_vu',           'Trần Thị Minh Hạnh',      'CB-GVU-01', 'giao_vu@thptphanvanhon.edu.vn'),
        ('giam_thi',          'Lê Quốc Bảo',             'CB-GTH-01', 'giam_thi@thptphanvanhon.edu.vn'),
        ('van_phong',         'Phạm Thị Thu Hà',         'CB-VPH-01', 'van_phong@thptphanvanhon.edu.vn'),
        ('thu_thu',           'Võ Ngọc Lan',             'CB-TVN-01', 'thu_thu@thptphanvanhon.edu.vn'),
        ('doan_truong',       'Đặng Hoàng Nam',          'CB-DTN-01', 'doan_truong@thptphanvanhon.edu.vn'),
        ('gv_chunhiem',       'Nguyễn Thị Kim Dung',     'CB-GV-01',  'gv_chunhiem@thptphanvanhon.edu.vn'),
        ('gv_bomon',          'Trần Quốc Huy',           'CB-GV-02',  'gv_bomon@thptphanvanhon.edu.vn'),
        ('gv_van',            'Lê Thị Thanh Tâm',        'CB-GV-03',  'gv_van@thptphanvanhon.edu.vn'),
        ('gv_lop_khac',       'Phạm Văn Dũng',           'CB-GV-04',  'gv_lop_khac@thptphanvanhon.edu.vn'),
        ('gv_to_toan',        'Hoàng Minh Tuấn',         'CB-GV-05',  'gv_to_toan@thptphanvanhon.edu.vn'),
        ('student',           'Nguyễn Gia Bảo',          'HS26-001',  'student@thptphanvanhon.edu.vn'),
        ('student_other',     'Trần Minh Khôi',          'HS26-041',  'student_other@thptphanvanhon.edu.vn'),
        ('guardian',          'Nguyễn Văn Thành',        'PH26-001',  'guardian@thptphanvanhon.edu.vn'),
        ('guardian_other',    'Trần Thị Bích Ngọc',      'PH26-002',  'guardian_other@thptphanvanhon.edu.vn'),
        ('guardian_pending',  'Lê Minh Hải',             'PH26-003',  'guardian_pending@thptphanvanhon.edu.vn'),
        ('guardian_rejected', 'Phạm Thị Hoa',            'PH26-004',  'guardian_rejected@thptphanvanhon.edu.vn')
)
UPDATE users u
SET full_name = CASE WHEN u.full_name ILIKE 'DEMO — %' THEN m.full_name ELSE u.full_name END,
    code      = CASE WHEN u.code ILIKE 'DEMO-%' THEN m.code ELSE u.code END,
    email     = CASE WHEN u.email ILIKE '%@demo.example.test' OR u.email ILIKE '%@demo.invalid' THEN m.email ELSE u.email END
FROM base_map m
WHERE u.username = m.username
  AND NOT EXISTS (SELECT 1 FROM users other WHERE other.id <> u.id AND lower(other.email) = lower(m.email))
  AND NOT EXISTS (SELECT 1 FROM users other WHERE other.id <> u.id AND other.code = m.code);

-- 5. 39 student accounts (demo_student_02 .. demo_student_40)
WITH student_map(old_username, new_username, full_name, code, email) AS (
    VALUES
        ('demo_student_02', 'hs26002', 'Lê Ngọc Anh',        'HS26-002', 'hs26002@thptphanvanhon.edu.vn'),
        ('demo_student_03', 'hs26003', 'Phạm Minh Khoa',     'HS26-003', 'hs26003@thptphanvanhon.edu.vn'),
        ('demo_student_04', 'hs26004', 'Hoàng Thảo Vy',      'HS26-004', 'hs26004@thptphanvanhon.edu.vn'),
        ('demo_student_05', 'hs26005', 'Võ Đức Anh',         'HS26-005', 'hs26005@thptphanvanhon.edu.vn'),
        ('demo_student_06', 'hs26006', 'Đặng Quỳnh Như',     'HS26-006', 'hs26006@thptphanvanhon.edu.vn'),
        ('demo_student_07', 'hs26007', 'Bùi Hoàng Phúc',     'HS26-007', 'hs26007@thptphanvanhon.edu.vn'),
        ('demo_student_08', 'hs26008', 'Đỗ Minh Thư',        'HS26-008', 'hs26008@thptphanvanhon.edu.vn'),
        ('demo_student_09', 'hs26009', 'Hồ Quốc Khánh',      'HS26-009', 'hs26009@thptphanvanhon.edu.vn'),
        ('demo_student_10', 'hs26010', 'Ngô Thanh Trúc',     'HS26-010', 'hs26010@thptphanvanhon.edu.vn'),
        ('demo_student_11', 'hs26011', 'Dương Gia Huy',      'HS26-011', 'hs26011@thptphanvanhon.edu.vn'),
        ('demo_student_12', 'hs26012', 'Lý Bảo Ngọc',        'HS26-012', 'hs26012@thptphanvanhon.edu.vn'),
        ('demo_student_13', 'hs26013', 'Trương Tấn Phát',    'HS26-013', 'hs26013@thptphanvanhon.edu.vn'),
        ('demo_student_14', 'hs26014', 'Huỳnh Phương Linh',  'HS26-014', 'hs26014@thptphanvanhon.edu.vn'),
        ('demo_student_15', 'hs26015', 'Phan Nhật Hào',      'HS26-015', 'hs26015@thptphanvanhon.edu.vn'),
        ('demo_student_16', 'hs26016', 'Vũ Mỹ Duyên',        'HS26-016', 'hs26016@thptphanvanhon.edu.vn'),
        ('demo_student_17', 'hs26017', 'Mai Trọng Nghĩa',    'HS26-017', 'hs26017@thptphanvanhon.edu.vn'),
        ('demo_student_18', 'hs26018', 'Đinh Khánh Linh',    'HS26-018', 'hs26018@thptphanvanhon.edu.vn'),
        ('demo_student_19', 'hs26019', 'Cao Tuấn Kiệt',      'HS26-019', 'hs26019@thptphanvanhon.edu.vn'),
        ('demo_student_20', 'hs26020', 'Tạ Ngọc Hân',        'HS26-020', 'hs26020@thptphanvanhon.edu.vn'),
        ('demo_student_21', 'hs26021', 'Lâm Hoàng Long',     'HS26-021', 'hs26021@thptphanvanhon.edu.vn'),
        ('demo_student_22', 'hs26022', 'Nguyễn Bảo Trâm',    'HS26-022', 'hs26022@thptphanvanhon.edu.vn'),
        ('demo_student_23', 'hs26023', 'Trần Chí Thiện',     'HS26-023', 'hs26023@thptphanvanhon.edu.vn'),
        ('demo_student_24', 'hs26024', 'Lê Thị Yến Nhi',     'HS26-024', 'hs26024@thptphanvanhon.edu.vn'),
        ('demo_student_25', 'hs26025', 'Phạm Gia Thịnh',     'HS26-025', 'hs26025@thptphanvanhon.edu.vn'),
        ('demo_student_26', 'hs26026', 'Hoàng Kim Ngân',     'HS26-026', 'hs26026@thptphanvanhon.edu.vn'),
        ('demo_student_27', 'hs26027', 'Võ Minh Trí',        'HS26-027', 'hs26027@thptphanvanhon.edu.vn'),
        ('demo_student_28', 'hs26028', 'Đặng Phương Uyên',   'HS26-028', 'hs26028@thptphanvanhon.edu.vn'),
        ('demo_student_29', 'hs26029', 'Bùi Duy Khang',      'HS26-029', 'hs26029@thptphanvanhon.edu.vn'),
        ('demo_student_30', 'hs26030', 'Đỗ Hải Yến',         'HS26-030', 'hs26030@thptphanvanhon.edu.vn'),
        ('demo_student_31', 'hs26031', 'Hồ Quang Vinh',      'HS26-031', 'hs26031@thptphanvanhon.edu.vn'),
        ('demo_student_32', 'hs26032', 'Ngô Gia Hân',        'HS26-032', 'hs26032@thptphanvanhon.edu.vn'),
        ('demo_student_33', 'hs26033', 'Dương Khắc Việt',    'HS26-033', 'hs26033@thptphanvanhon.edu.vn'),
        ('demo_student_34', 'hs26034', 'Lý Thúy Quỳnh',      'HS26-034', 'hs26034@thptphanvanhon.edu.vn'),
        ('demo_student_35', 'hs26035', 'Trương Hữu Đạt',     'HS26-035', 'hs26035@thptphanvanhon.edu.vn'),
        ('demo_student_36', 'hs26036', 'Huỳnh Lan Anh',      'HS26-036', 'hs26036@thptphanvanhon.edu.vn'),
        ('demo_student_37', 'hs26037', 'Phan Thành Đạt',     'HS26-037', 'hs26037@thptphanvanhon.edu.vn'),
        ('demo_student_38', 'hs26038', 'Vũ Thảo Nguyên',     'HS26-038', 'hs26038@thptphanvanhon.edu.vn'),
        ('demo_student_39', 'hs26039', 'Mai Anh Kiệt',       'HS26-039', 'hs26039@thptphanvanhon.edu.vn'),
        ('demo_student_40', 'hs26040', 'Đinh Minh Châu',     'HS26-040', 'hs26040@thptphanvanhon.edu.vn')
)
UPDATE users u
SET username  = m.new_username,
    full_name = m.full_name,
    code      = m.code,
    email     = m.email
FROM student_map m
WHERE u.username = m.old_username
  AND NOT EXISTS (SELECT 1 FROM users other WHERE other.id <> u.id AND lower(other.username) = lower(m.new_username))
  AND NOT EXISTS (SELECT 1 FROM users other WHERE other.id <> u.id AND lower(other.email) = lower(m.email))
  AND NOT EXISTS (SELECT 1 FROM users other WHERE other.id <> u.id AND other.code = m.code);

-- 6. Staff accounts (demo_school_staff_XXXX -> cbXXXX)
UPDATE users u
SET username = regexp_replace(u.username, '^demo_school_staff_', 'cb'),
    code     = regexp_replace(u.code, '^DS-demo_school_staff_', 'CB-'),
    email    = regexp_replace(u.email, '^demo_school_staff_([^@]+)@demo\.example\.test$', 'cb\1@thptphanvanhon.edu.vn')
WHERE u.username LIKE 'demo_school_staff_%'
  AND NOT EXISTS (
      SELECT 1 FROM users other
      WHERE other.id <> u.id
        AND (lower(other.username) = lower(regexp_replace(u.username, '^demo_school_staff_', 'cb'))
          OR lower(other.email) = lower(regexp_replace(u.email, '^demo_school_staff_([^@]+)@demo\.example\.test$', 'cb\1@thptphanvanhon.edu.vn'))
          OR other.code = regexp_replace(u.code, '^DS-demo_school_staff_', 'CB-'))
  );

-- 7. Remaining student/guardian user codes and emails
UPDATE users u
SET code = regexp_replace(u.code, '^DS-demo_school_student_', 'HS-')
WHERE u.code LIKE 'DS-demo_school_student_%'
  AND NOT EXISTS (SELECT 1 FROM users other WHERE other.id <> u.id AND other.code = regexp_replace(u.code, '^DS-demo_school_student_', 'HS-'));

UPDATE users u
SET code = regexp_replace(u.code, '^DS-demo_school_guardian_', 'PH-')
WHERE u.code LIKE 'DS-demo_school_guardian_%'
  AND NOT EXISTS (SELECT 1 FROM users other WHERE other.id <> u.id AND other.code = regexp_replace(u.code, '^DS-demo_school_guardian_', 'PH-'));

UPDATE users u
SET code = regexp_replace(u.code, '^DS-demo_school_pending_ph_', 'PH-DK-')
WHERE u.code LIKE 'DS-demo_school_pending_ph_%'
  AND NOT EXISTS (SELECT 1 FROM users other WHERE other.id <> u.id AND other.code = regexp_replace(u.code, '^DS-demo_school_pending_ph_', 'PH-DK-'));

UPDATE users u
SET email = regexp_replace(u.email, '^demo_school_student_([^@]+)@demo\.example\.test$', 'hs\1@thptphanvanhon.edu.vn')
WHERE u.email LIKE 'demo_school_student_%@demo.example.test'
  AND NOT EXISTS (SELECT 1 FROM users other WHERE other.id <> u.id AND lower(other.email) = lower(regexp_replace(u.email, '^demo_school_student_([^@]+)@demo\.example\.test$', 'hs\1@thptphanvanhon.edu.vn')));

UPDATE users u
SET email = regexp_replace(u.email, '^demo_school_guardian_([^@]+)@demo\.example\.test$', 'ph\1@thptphanvanhon.edu.vn')
WHERE u.email LIKE 'demo_school_guardian_%@demo.example.test'
  AND NOT EXISTS (SELECT 1 FROM users other WHERE other.id <> u.id AND lower(other.email) = lower(regexp_replace(u.email, '^demo_school_guardian_([^@]+)@demo\.example\.test$', 'ph\1@thptphanvanhon.edu.vn')));

UPDATE users u
SET email = regexp_replace(u.email, '^demo_school_pending_ph_([^@]+)@demo\.example\.test$', 'phdk\1@thptphanvanhon.edu.vn')
WHERE u.email LIKE 'demo_school_pending_ph_%@demo.example.test'
  AND NOT EXISTS (SELECT 1 FROM users other WHERE other.id <> u.id AND lower(other.email) = lower(regexp_replace(u.email, '^demo_school_pending_ph_([^@]+)@demo\.example\.test$', 'phdk\1@thptphanvanhon.edu.vn')));

UPDATE users u
SET email = regexp_replace(u.email, '@(?:demo\.example\.test|demo\.invalid)$', '@thptphanvanhon.edu.vn')
WHERE u.email ~ '@(?:demo\.example\.test|demo\.invalid)$'
  AND NOT EXISTS (SELECT 1 FROM users other WHERE other.id <> u.id AND lower(other.email) = lower(regexp_replace(u.email, '@(?:demo\.example\.test|demo\.invalid)$', '@thptphanvanhon.edu.vn')));

UPDATE users u
SET email = regexp_replace(u.email, '@parent\.demo\.invalid$', '@phuhuynh.thptphanvanhon.edu.vn')
WHERE u.email LIKE '%@parent.demo.invalid'
  AND NOT EXISTS (SELECT 1 FROM users other WHERE other.id <> u.id AND lower(other.email) = lower(regexp_replace(u.email, '@parent\.demo\.invalid$', '@phuhuynh.thptphanvanhon.edu.vn')));

-- 8. Students (codes and personal_email)
UPDATE students s
SET student_code = CASE
        WHEN s.student_code = 'DEMO-HS-OTHER' THEN 'HS26-041'
        ELSE regexp_replace(s.student_code, '^DEMO-HS-', 'HS26-')
    END
WHERE s.student_code LIKE 'DEMO-HS-%'
  AND NOT EXISTS (
      SELECT 1 FROM students other
      WHERE other.id <> s.id
        AND other.student_code = CASE
            WHEN s.student_code = 'DEMO-HS-OTHER' THEN 'HS26-041'
            ELSE regexp_replace(s.student_code, '^DEMO-HS-', 'HS26-')
        END
  );

UPDATE students
SET personal_email = regexp_replace(
        regexp_replace(personal_email, '^demo_school_student_', 'hs'),
        '@(?:demo\.example\.test|demo\.invalid)$',
        '@thptphanvanhon.edu.vn'
    )
WHERE personal_email ILIKE '%demo%';

UPDATE students
SET previous_school = 'THCS Nguyễn Ảnh Thủ'
WHERE previous_school ILIKE '%mô phỏng%' OR previous_school ILIKE '%demo%';

-- 9. Guardians, links, family members, staff profiles/history/training/evaluations
UPDATE guardians
SET occupation = CASE WHEN occupation ILIKE '%demo%' OR occupation ILIKE '%synthetic%' THEN 'Nhân viên văn phòng' ELSE occupation END,
    address    = CASE WHEN address ILIKE '%demo%' OR address ILIKE '%synthetic%' THEN 'Huyện Hóc Môn, TP. Hồ Chí Minh' ELSE address END
WHERE occupation ILIKE '%demo%' OR occupation ILIKE '%synthetic%'
   OR address ILIKE '%demo%' OR address ILIKE '%synthetic%';

UPDATE guardian_student_links
SET verification_notes = 'Đã xác minh hồ sơ phụ huynh'
WHERE verification_notes ILIKE '%demo%' OR verification_notes ILIKE '%synthetic%';

UPDATE student_family_members
SET email = regexp_replace(
        regexp_replace(
            regexp_replace(
                regexp_replace(email, '^demo_school_guardian_', 'ph'),
                '^demo_school_parent_', 'ph'
            ),
            '^demo_school_pending_ph_', 'phdk'
        ),
        '@(?:demo\.example\.test|demo\.invalid)$',
        '@thptphanvanhon.edu.vn'
    )
WHERE email ILIKE '%demo%';

UPDATE staff_profiles
SET training_institution = 'Trường Đại học Sư phạm TP.HCM'
WHERE training_institution ILIKE '%mô phỏng%' OR training_institution ILIKE '%demo%';

UPDATE staff_training_entries
SET title = regexp_replace(title, '\s+mô phỏng', '', 'gi')
WHERE title ILIKE '%mô phỏng%' OR title ILIKE '%demo%';

UPDATE staff_evaluations
SET self_note      = regexp_replace(self_note, '\s+mô phỏng', '', 'gi'),
    principal_note = regexp_replace(principal_note, '\s+mô phỏng', '', 'gi')
WHERE self_note ILIKE '%mô phỏng%' OR principal_note ILIKE '%mô phỏng%';

UPDATE staff_work_history
SET notes = CASE WHEN notes ILIKE '%demo%' THEN 'Hồ sơ công tác được khởi tạo đầu năm học' ELSE notes END,
    unit  = CASE WHEN unit ILIKE '%mô phỏng%' OR unit ILIKE '%demo%' THEN 'Trường THPT Phan Văn Hớn' ELSE unit END
WHERE notes ILIKE '%demo%' OR unit ILIKE '%mô phỏng%' OR unit ILIKE '%demo%';

UPDATE school_clubs
SET description = regexp_replace(description, '\s+mô phỏng', '', 'gi')
WHERE description ILIKE '%mô phỏng%' OR description ILIKE '%demo%';

-- 10. Youth union branches & members
UPDATE youth_branches
SET rating = 'Vững mạnh'
WHERE rating ILIKE '%demo%';

UPDATE youth_members ym
SET card_code = regexp_replace(ym.card_code, '^DEMO-YOUTH-', 'DTN-2026-')
WHERE ym.card_code LIKE 'DEMO-YOUTH-%'
  AND NOT EXISTS (
      SELECT 1 FROM youth_members other
      WHERE other.id <> ym.id
        AND other.card_code = regexp_replace(ym.card_code, '^DEMO-YOUTH-', 'DTN-2026-')
  );

-- 11. Admission campaigns & applications
UPDATE admission_campaigns c
SET demo = false
WHERE c.demo = true
  AND NOT EXISTS (
      SELECT 1 FROM admission_campaigns other
      WHERE other.id <> c.id
        AND other.intake_year = c.intake_year
        AND other.demo = false
  );

UPDATE admission_applications a
SET application_code = regexp_replace(a.application_code, '^DEMO', 'TS')
WHERE a.application_code LIKE 'DEMO%'
  AND NOT EXISTS (
      SELECT 1 FROM admission_applications other
      WHERE other.campaign_id = a.campaign_id
        AND other.id <> a.id
        AND other.application_code = regexp_replace(a.application_code, '^DEMO', 'TS')
  );

UPDATE admission_applications
SET full_name     = regexp_replace(full_name, 'Học sinh mô phỏng', 'Thí sinh', 'gi'),
    middle_school = CASE
        WHEN middle_school ~* '^THCS Mô phỏng\s+1$' THEN 'THCS Phan Công Hớn'
        WHEN middle_school ~* '^THCS Mô phỏng\s+2$' THEN 'THCS Nguyễn Ảnh Thủ'
        WHEN middle_school ~* '^THCS Mô phỏng\s+3$' THEN 'THCS Xuân Thới Thượng'
        WHEN middle_school ~* '^THCS Mô phỏng\s+4$' THEN 'THCS Bà Điểm'
        WHEN middle_school ~* '^THCS Mô phỏng\s+5$' THEN 'THCS Đông Thạnh'
        WHEN middle_school ~* '^THCS Mô phỏng\s+6$' THEN 'THCS Trung Mỹ Tây 1'
        WHEN middle_school ILIKE '%mô phỏng%' THEN regexp_replace(middle_school, 'Mô phỏng', 'Hóc Môn', 'gi')
        ELSE middle_school
    END,
    reason        = CASE WHEN reason ILIKE '%mô phỏng%' THEN 'Thí sinh xin rút hồ sơ nhập học' ELSE reason END
WHERE full_name ILIKE '%mô phỏng%' OR middle_school ILIKE '%mô phỏng%' OR reason ILIKE '%mô phỏng%';

UPDATE admission_sync_logs
SET message = regexp_replace(message, '\s+mô phỏng', ' trúng tuyển', 'gi')
WHERE message ILIKE '%mô phỏng%' OR message ILIKE '%demo%';

-- 12. Graduation exams, candidates & year rollover records
UPDATE graduation_exams
SET name = regexp_replace(name, '\s*[—–-]\s*mô phỏng$', '', 'i'),
    demo = false
WHERE demo = true OR name ILIKE '%mô phỏng%' OR name ILIKE '%demo%';

UPDATE graduation_candidates
SET decision_reference = 'QĐ-TN-' || regexp_replace(decision_reference, '^DEMO/M11/TN-', '') || '/PVH'
WHERE decision_reference LIKE 'DEMO/M11/TN-%';

UPDATE year_rollover_graduations
SET decision_reference = 'QĐ-TN-' || regexp_replace(decision_reference, '^DEMO/M11/TN-', '') || '/PVH'
WHERE decision_reference LIKE 'DEMO/M11/TN-%';

UPDATE year_rollover_runs
SET target_year_name = regexp_replace(target_year_name, '^DEMO(?:-SCHOOL| M10)?\s+', '')
WHERE target_year_name ~ '^DEMO(?:-SCHOOL| M10)?\s+';

-- 13. Exam bank student essay answers
UPDATE qb_attempt_answers a
SET answer = regexp_replace(a.answer, 'demo_school_student_[0-9]+', u.full_name, 'g')
FROM qb_attempts att
JOIN users u ON u.id = att.student_id
WHERE a.attempt_id = att.id
  AND a.answer ~ 'demo_school_student_[0-9]+';

-- 14. Delivery logs
UPDATE mail_deliveries
SET recipient = regexp_replace(
        regexp_replace(
            regexp_replace(
                regexp_replace(
                    regexp_replace(
                        regexp_replace(
                            regexp_replace(recipient, '^demo_school_guardian_', 'ph'),
                            '^demo_school_parent_', 'ph'
                        ),
                        '^demo_school_student_', 'hs'
                    ),
                    '^demo_student_', 'hs260'
                ),
                '^demo_school_staff_', 'cb'
            ),
            '^demo_school_pending_ph_', 'phdk'
        ),
        '@(?:demo\.example\.test|demo\.invalid)$',
        '@thptphanvanhon.edu.vn'
    )
WHERE recipient ILIKE '%demo%';

UPDATE multichannel_deliveries
SET destination = regexp_replace(
        regexp_replace(
            regexp_replace(
                regexp_replace(
                    regexp_replace(
                        regexp_replace(
                            regexp_replace(destination, '^demo_school_guardian_', 'ph'),
                            '^demo_school_parent_', 'ph'
                        ),
                        '^demo_school_student_', 'hs'
                    ),
                    '^demo_student_', 'hs260'
                ),
                '^demo_school_staff_', 'cb'
            ),
            '^demo_school_pending_ph_', 'phdk'
        ),
        '@(?:demo\.example\.test|demo\.invalid)$',
        '@thptphanvanhon.edu.vn'
    )
WHERE destination ILIKE '%demo%';

-- 15. Clean up legacy demo login aliases
DELETE FROM user_login_aliases
WHERE alias_type = 'LEGACY_DEMO' OR alias ILIKE '%demo%';
