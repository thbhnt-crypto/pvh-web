-- M13 verification: real-school student/parent accounts, sibling sharing, activation tokens & pending GVCN links.
WITH
studying_students AS (
    SELECT s.id, s.student_code, u.username, u.code, u.status
    FROM students s
    JOIN users u ON u.id = s.id
    WHERE u.code LIKE 'DS-demo_school_student_%' AND s.status = 'STUDYING'
),
m13_verified_links AS (
    SELECT gl.id, gl.guardian_id, g.user_id AS guardian_user_id, gu.username AS guardian_login,
           gu.phone AS guardian_phone, gl.student_id, st.student_code, gl.status, gl.source
    FROM guardian_student_links gl
    JOIN guardians g ON g.id = gl.guardian_id
    JOIN users gu ON gu.id = g.user_id
    JOIN studying_students st ON st.id = gl.student_id
    WHERE gl.status = 'VERIFIED'
),
sibling_parents AS (
    SELECT guardian_user_id, count(DISTINCT student_id) AS child_count
    FROM m13_verified_links
    GROUP BY guardian_user_id
    HAVING count(DISTINCT student_id) >= 2
),
m13_canonical AS (
    SELECT 'user_login_aliases' AS tbl, jsonb_build_array(u.username, a.alias, a.alias_type)::text AS val
    FROM user_login_aliases a
    JOIN users u ON u.id = a.user_id
    WHERE u.code LIKE 'DS-demo_school_%'
    UNION ALL
    SELECT 'account_activation_tokens', jsonb_build_array(u.username, t.short_code, t.channel, t.expires_at, t.used_at IS NOT NULL)::text
    FROM account_activation_tokens t
    JOIN users u ON u.id = t.user_id
    WHERE u.code LIKE 'DS-demo_school_%'
    UNION ALL
    SELECT 'm13_guardian_links', jsonb_build_array(gu.username, st.student_code, gl.status, gl.relationship, gl.source)::text
    FROM guardian_student_links gl
    JOIN guardians g ON g.id = gl.guardian_id
    JOIN users gu ON gu.id = g.user_id
    JOIN students st ON st.id = gl.student_id
    WHERE gu.code LIKE 'DS-demo_school_%'
),
m13_checks AS (
    -- DL-M13-01: Every studying student (504/504) has login name == student_code + legacy demo_school_student_* alias
    SELECT 'DL-M13-01' AS code,
        (SELECT count(*) FROM studying_students) = 504
        AND NOT EXISTS (SELECT 1 FROM studying_students WHERE username <> student_code)
        AND (SELECT count(*) FROM studying_students st
             WHERE EXISTS (SELECT 1 FROM user_login_aliases a WHERE a.user_id = st.id AND a.alias_type = 'LEGACY_DEMO' AND a.alias LIKE 'demo_school_student_%')) = 504 AS passed
    UNION ALL
    -- DL-M13-02: Every studying student (504/504) has >= 1 VERIFIED parent account whose login name is a valid fake 09000xxxxx phone
    SELECT 'DL-M13-02',
        (SELECT count(DISTINCT student_id) FROM m13_verified_links) = 504
        AND NOT EXISTS (SELECT 1 FROM m13_verified_links WHERE guardian_login !~ '^09000[0-9]{5}$' OR guardian_phone IS DISTINCT FROM guardian_login)
    UNION ALL
    -- DL-M13-03: Siblings share 1 parent account (25 sibling pairs across grades -> 479 distinct parent accounts covering 504 students)
    SELECT 'DL-M13-03',
        (SELECT count(*) FROM sibling_parents) = 25
        AND (SELECT count(DISTINCT guardian_user_id) FROM m13_verified_links) = 479
    UNION ALL
    -- DL-M13-04: 0 VERIFIED links pointing to a student outside that student's family record
    SELECT 'DL-M13-04',
        NOT EXISTS (
            SELECT 1 FROM m13_verified_links l
            WHERE NOT EXISTS (
                SELECT 1 FROM student_family_members fm
                WHERE fm.student_id = l.student_id
                  AND fm.phone = l.guardian_phone
                  AND fm.guardian_user_id = l.guardian_user_id
            )
        )
    UNION ALL
    -- DL-M13-05: 10 unactivated demo accounts (6 HS + 4 PH) with valid unused activation codes + 6 PENDING link requests for GVCN
    SELECT 'DL-M13-05',
        (SELECT count(*) FROM users u
         WHERE u.code LIKE 'DS-demo_school_%' AND u.status = 'PENDING_VERIFICATION'
           AND EXISTS (SELECT 1 FROM account_activation_tokens t WHERE t.user_id = u.id AND t.used_at IS NULL AND t.short_code IS NOT NULL)) = 10
        AND (SELECT count(*) FROM guardian_student_links gl
             JOIN guardians g ON g.id = gl.guardian_id
             JOIN users gu ON gu.id = g.user_id
             WHERE gu.code LIKE 'DS-demo_school_pending_ph_%' AND gl.status = 'PENDING' AND gl.source = 'PHONE_REGISTRATION') = 6
)
SELECT jsonb_build_object(
    'checks', (SELECT jsonb_object_agg(code, passed ORDER BY code) FROM m13_checks),
    'sha256', (SELECT encode(sha256(convert_to(string_agg(tbl || ':' || val, E'\n' ORDER BY tbl COLLATE "C", val COLLATE "C"), 'UTF8')), 'hex') FROM m13_canonical),
    'counts', jsonb_build_object(
        'studyingStudents', (SELECT count(*) FROM studying_students),
        'verifiedParentAccounts', (SELECT count(DISTINCT guardian_user_id) FROM m13_verified_links),
        'siblingParentAccounts', (SELECT count(*) FROM sibling_parents),
        'unactivatedDemoAccounts', (SELECT count(*) FROM users WHERE code LIKE 'DS-demo_school_%' AND status = 'PENDING_VERIFICATION'),
        'pendingGvcnLinks', (SELECT count(*) FROM guardian_student_links gl JOIN guardians g ON g.id = gl.guardian_id JOIN users gu ON gu.id = g.user_id WHERE gu.code LIKE 'DS-demo_school_pending_ph_%' AND gl.status = 'PENDING')
    )
);
