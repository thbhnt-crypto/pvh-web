-- M13: Real-school Student & Parent Accounts seed (deterministic, 100% synthetic undialable 09000xxxxx phones).
-- Runs at the end of seed_demo_school.py after base + M9..M12A/B.
-- Preserves 100% backward compatibility via user_login_aliases (demo_school_student_* & demo_school_guardian_*).

-- 1. Assign readable synthetic fake phones (09000<3-digit-num>01 = mother, 09000<3-digit-num>02 = father)
--    to all 840 demo students' family records (10 digits, undialable 09000* range).
UPDATE student_family_members fm
SET phone = '09000' || lpad((substring(st.student_code FROM '([0-9]{4})$'))::int::text, 3, '0')
            || CASE fm.relation WHEN 'MOTHER' THEN '01' WHEN 'FATHER' THEN '02' ELSE '03' END
FROM students st
JOIN users su ON su.id = st.id
WHERE fm.student_id = st.id
  AND su.code LIKE 'DS-demo_school_student_%'
  AND (substring(st.student_code FROM '([0-9]{4})$'))::int BETWEEN 1 AND 840;

-- 2. Build 25 deterministic sibling pairs across Grade 12 (older odd: 0339..0387) & Grade 10 (younger even: 0674..0722).
--    Note: 0337 (12A1) stays single-child so legacy E2E & claude-qc on demo_school_guardian_0337 remain 100% deterministic.
CREATE TEMP TABLE m13_sibling_pairs ON COMMIT DROP AS
SELECT
    k,
    339 + 2 * k AS older_num,
    674 + 2 * k AS younger_num,
    'DS-HS-' || lpad((339 + 2 * k)::text, 4, '0') AS older_code,
    'DS-HS-' || lpad((674 + 2 * k)::text, 4, '0') AS younger_code
FROM generate_series(0, 24) AS k;

-- Sync younger sibling's family record (mother & father) to match older sibling's family record
UPDATE student_family_members yfm
SET full_name = ofm.full_name,
    birth_year = ofm.birth_year,
    occupation = ofm.occupation,
    phone = ofm.phone,
    email = ofm.email,
    guardian_user_id = ofm.guardian_user_id
FROM m13_sibling_pairs sp
JOIN students ost ON ost.student_code = sp.older_code
JOIN students yst ON yst.student_code = sp.younger_code
JOIN student_family_members ofm ON ofm.student_id = ost.id
WHERE yfm.student_id = yst.id
  AND yfm.relation = ofm.relation;

-- Link younger sibling directly to older sibling's existing guardian (1 shared parent account -> 2 VERIFIED children!)
INSERT INTO guardian_student_links(guardian_id, student_id, status, relationship, source, verified_by, verified_at, verification_notes)
SELECT
    g.id,
    yst.id,
    'VERIFIED',
    'MOTHER',
    'AUTO_FAMILY_RECORD',
    (SELECT u.id FROM users u WHERE u.code = 'DS-demo_school_staff_0043' LIMIT 1),
    TIMESTAMPTZ '2026-09-05 08:00:00+07',
    'Anh/chị em cùng SĐT hồ sơ gia đình (M13)'
FROM m13_sibling_pairs sp
JOIN students ost ON ost.student_code = sp.older_code
JOIN students yst ON yst.student_code = sp.younger_code
JOIN student_family_members ofm ON ofm.student_id = ost.id AND ofm.relation = 'MOTHER' AND ofm.guardian_user_id IS NOT NULL
JOIN guardians g ON g.user_id = ofm.guardian_user_id
ON CONFLICT (guardian_id, student_id) DO UPDATE
SET status = 'VERIFIED', source = 'AUTO_FAMILY_RECORD';

-- 3. Create mother parent accounts for ALL remaining 227 active even-numbered students (not in younger siblings)
--    Total active studying students = 504 -> covered 100% by 479 parent accounts (454 single-child + 25 sibling-pair).
CREATE TEMP TABLE m13_new_parents ON COMMIT DROP AS
SELECT
    (substring(st.student_code FROM '([0-9]{4})$'))::int AS stu_num,
    st.id AS student_id,
    st.student_code,
    fm.id AS family_id,
    fm.full_name,
    fm.phone,
    'demo_school_guardian_' || lpad((substring(st.student_code FROM '([0-9]{4})$'))::int::text, 4, '0') AS legacy_alias,
    'demo_school_guardian_' || lpad((substring(st.student_code FROM '([0-9]{4})$'))::int::text, 4, '0') || '@demo.example.test' AS email,
    COALESCE(st.current_address, st.address, 'Xã Bà Điểm, TP.HCM') AS address
FROM students st
JOIN users su ON su.id = st.id
JOIN student_family_members fm ON fm.student_id = st.id AND fm.relation = 'MOTHER'
WHERE su.code LIKE 'DS-demo_school_student_%'
  AND st.status = 'STUDYING'
  AND fm.guardian_user_id IS NULL
  AND NOT EXISTS (SELECT 1 FROM m13_sibling_pairs sp WHERE sp.younger_code = st.student_code)
ORDER BY st.student_code;

INSERT INTO users(username, email, password_hash, full_name, phone, code, status, must_change_password)
SELECT
    np.phone,
    np.email,
    (SELECT password_hash FROM users WHERE code = 'DS-demo_school_staff_0043' LIMIT 1),
    np.full_name,
    np.phone,
    'DS-' || np.legacy_alias,
    'ACTIVE',
    FALSE
FROM m13_new_parents np
ORDER BY np.stu_num
ON CONFLICT (username) DO UPDATE
SET phone = EXCLUDED.phone, full_name = EXCLUDED.full_name, status = 'ACTIVE', must_change_password = FALSE;

INSERT INTO user_role_scopes(user_id, role_id, scope_type, scope_id)
SELECT u.id, 'guardian', 'GLOBAL', '*'
FROM m13_new_parents np
JOIN users u ON u.code = 'DS-' || np.legacy_alias
ON CONFLICT (user_id, role_id, scope_type, scope_id) DO NOTHING;

INSERT INTO guardians(user_id, relationship, occupation, address)
SELECT u.id, 'MOTHER', 'Nhân viên', np.address
FROM m13_new_parents np
JOIN users u ON u.code = 'DS-' || np.legacy_alias
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO guardian_student_links(guardian_id, student_id, status, relationship, source, verified_by, verified_at, verification_notes)
SELECT
    g.id,
    np.student_id,
    'VERIFIED',
    'MOTHER',
    'AUTO_FAMILY_RECORD',
    (SELECT u.id FROM users u WHERE u.code = 'DS-demo_school_staff_0043' LIMIT 1),
    TIMESTAMPTZ '2026-09-05 08:00:00+07',
    'Tự động liên kết theo SĐT hồ sơ gia đình (M13)'
FROM m13_new_parents np
JOIN users u ON u.code = 'DS-' || np.legacy_alias
JOIN guardians g ON g.user_id = u.id
ON CONFLICT (guardian_id, student_id) DO UPDATE
SET status = 'VERIFIED', source = 'AUTO_FAMILY_RECORD';

UPDATE student_family_members fm
SET guardian_user_id = u.id
FROM m13_new_parents np
JOIN users u ON u.code = 'DS-' || np.legacy_alias
WHERE fm.id = np.family_id;

INSERT INTO notification_preferences(user_id, in_app_enabled, email_enabled, sms_enabled, zalo_enabled,
    notify_grades, notify_attendance, notify_library, notify_fees, notify_health, phone_for_sms, zalo_contact, updated_at)
SELECT u.id, TRUE, TRUE, (np.stu_num % 5 IN (0, 2)), (np.stu_num % 7 <> 0),
    TRUE, TRUE, TRUE, TRUE, TRUE, np.phone, np.phone, TIMESTAMPTZ '2026-09-10 09:00:00+07'
FROM m13_new_parents np
JOIN users u ON u.code = 'DS-' || np.legacy_alias
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO user_login_aliases(user_id, alias, alias_type, created_at)
SELECT u.id, np.legacy_alias, 'LEGACY_DEMO', TIMESTAMPTZ '2026-09-05 08:00:00+07'
FROM m13_new_parents np
JOIN users u ON u.code = 'DS-' || np.legacy_alias
ON CONFLICT (lower(alias)) DO NOTHING;

-- 4. Switch primary users.username of ALL 840 demo students -> student_code (e.g. DS-HS-0350)
--    and ALL 252 legacy odd-numbered guardians -> mother's fake phone (e.g. 0900033701),
--    while storing their old demo_school_* usernames as LEGACY_DEMO aliases.
INSERT INTO user_login_aliases(user_id, alias, alias_type, created_at)
SELECT u.id, u.username, 'LEGACY_DEMO', TIMESTAMPTZ '2026-09-05 08:00:00+07'
FROM users u
WHERE u.code LIKE 'DS-demo_school_student_%'
   OR (u.code LIKE 'DS-demo_school_guardian_%' AND u.username LIKE 'demo_school_guardian_%')
ON CONFLICT (lower(alias)) DO NOTHING;

UPDATE users u
SET username = st.student_code
FROM students st
WHERE st.id = u.id
  AND u.code LIKE 'DS-demo_school_student_%';

UPDATE users gu
SET username = fm.phone,
    phone = fm.phone
FROM (
    SELECT DISTINCT ON (fm.guardian_user_id) fm.guardian_user_id, fm.phone
    FROM student_family_members fm
    WHERE fm.guardian_user_id IS NOT NULL AND fm.phone LIKE '09000%'
    ORDER BY fm.guardian_user_id, fm.student_id ASC
) fm
WHERE gu.id = fm.guardian_user_id
  AND gu.code LIKE 'DS-demo_school_guardian_%'
  AND gu.username LIKE 'demo_school_guardian_%';

UPDATE notification_preferences np
SET phone_for_sms = gu.phone, zalo_contact = gu.phone
FROM users gu
WHERE np.user_id = gu.id
  AND gu.code LIKE 'DS-demo_school_guardian_%'
  AND gu.phone LIKE '09000%';

-- 5. Mark 10 demo accounts (6 students DS-HS-0835..0840 + 4 parents 0900083501..0900083801) as NOT YET ACTIVATED
--    with deterministic one-time activation codes (KH-M13S-0835..0840 & KH-M13P-0835..0838) for live handover demo.
UPDATE users
SET status = 'PENDING_VERIFICATION',
    must_change_password = TRUE
WHERE username IN (
    'DS-HS-0835','DS-HS-0836','DS-HS-0837','DS-HS-0838','DS-HS-0839','DS-HS-0840',
    '0900083501','0900083601','0900083701','0900083801'
);

INSERT INTO account_activation_tokens(user_id, token_hash, short_code, channel, expires_at, created_by, created_at)
SELECT
    u.id,
    encode(sha256(convert_to(spec.code, 'UTF8')), 'hex'),
    spec.code,
    'HANDOVER',
    TIMESTAMPTZ '2027-05-31 23:59:59+07',
    (SELECT id FROM users WHERE code = 'DS-demo_school_staff_0046' LIMIT 1),
    TIMESTAMPTZ '2026-09-05 08:00:00+07'
FROM (VALUES
    ('DS-HS-0835', 'KH-M13S-0835'),
    ('DS-HS-0836', 'KH-M13S-0836'),
    ('DS-HS-0837', 'KH-M13S-0837'),
    ('DS-HS-0838', 'KH-M13S-0838'),
    ('DS-HS-0839', 'KH-M13S-0839'),
    ('DS-HS-0840', 'KH-M13S-0840'),
    ('0900083501', 'KH-M13P-0835'),
    ('0900083601', 'KH-M13P-0836'),
    ('0900083701', 'KH-M13P-0837'),
    ('0900083801', 'KH-M13P-0838')
) AS spec(login_name, code)
JOIN users u ON u.username = spec.login_name
ON CONFLICT (token_hash) DO NOTHING;

-- 6. Create 6 PENDING parent link requests (phones NOT in family record) awaiting GVCN confirmation across 6 classes
CREATE TEMP TABLE m13_pending_specs(seq int, phone text, full_name text, relation text, student_code text) ON COMMIT DROP;
INSERT INTO m13_pending_specs VALUES
    (1, '0900099101', 'Nguyễn Văn Hòa (Chờ duyệt)', 'FATHER', 'DS-HS-0340'),
    (2, '0900099102', 'Trần Thị Thu (Chờ duyệt)',   'MOTHER', 'DS-HS-0382'),
    (3, '0900099103', 'Lê Minh Tuấn (Chờ duyệt)',   'FATHER', 'DS-HS-0508'),
    (4, '0900099104', 'Phạm Thị Dung (Chờ duyệt)',  'MOTHER', 'DS-HS-0550'),
    (5, '0900099105', 'Võ Quốc Khánh (Chờ duyệt)',  'GUARDIAN', 'DS-HS-0675'),
    (6, '0900099106', 'Đặng Thị Hạnh (Chờ duyệt)',  'MOTHER', 'DS-HS-0717');

INSERT INTO users(username, email, password_hash, full_name, phone, code, status, must_change_password)
SELECT
    p.phone,
    'demo_school_pending_ph_' || lpad(p.seq::text, 2, '0') || '@demo.example.test',
    (SELECT password_hash FROM users WHERE code = 'DS-demo_school_staff_0043' LIMIT 1),
    p.full_name,
    p.phone,
    'DS-demo_school_pending_ph_' || lpad(p.seq::text, 2, '0'),
    'ACTIVE',
    FALSE
FROM m13_pending_specs p
ORDER BY p.seq
ON CONFLICT (username) DO NOTHING;

INSERT INTO user_role_scopes(user_id, role_id, scope_type, scope_id)
SELECT u.id, 'guardian', 'GLOBAL', '*'
FROM m13_pending_specs p
JOIN users u ON u.username = p.phone
ON CONFLICT (user_id, role_id, scope_type, scope_id) DO NOTHING;

INSERT INTO guardians(user_id, relationship, occupation, address)
SELECT u.id, p.relation, 'Kinh doanh tự do', 'Xã Hóc Môn, TP.HCM'
FROM m13_pending_specs p
JOIN users u ON u.username = p.phone
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO guardian_student_links(guardian_id, student_id, status, relationship, source, created_at)
SELECT g.id, st.id, 'PENDING', p.relation, 'PHONE_REGISTRATION', TIMESTAMPTZ '2026-11-25 09:00:00+07'
FROM m13_pending_specs p
JOIN users u ON u.username = p.phone
JOIN guardians g ON g.user_id = u.id
JOIN students st ON st.student_code = p.student_code
ON CONFLICT (guardian_id, student_id) DO NOTHING;
