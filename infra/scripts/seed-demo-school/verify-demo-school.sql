-- Only reads synthetic rows in the reserved demo-school namespace.
WITH
people AS (
    SELECT * FROM users WHERE starts_with(username,'demo_school_') AND code='DS-'||username
),
school_students AS (
    SELECT s.*,p.username,p.full_name FROM students s JOIN people p ON p.id=s.id
    WHERE starts_with(s.student_code,'DS-HS-')
),
school_staff AS (
    SELECT s.*,p.username,p.full_name FROM staff_profiles s JOIN people p ON p.id=s.user_id
    WHERE starts_with(s.staff_code,'DS-CB-')
),
school_classes AS (
    SELECT c.*,extract(year FROM y.start_date)::int AS year,y.is_current
    FROM classes c JOIN academic_years y ON y.id=c.academic_year_id
    WHERE c.room_number ~ '^DS-R(0[1-9]|1[0-2])$'
        AND c.name ~ '^(10|11|12)A[1-4]$'
        AND y.name ~ '^DEMO(-SCHOOL)? 202[456]–202[567]$'
),
school_enrollments AS (
    SELECT e.*,s.username,c.name AS class_name,c.year,c.is_current,c.grade_level
    FROM enrollments e JOIN school_students s ON s.id=e.student_id JOIN school_classes c ON c.id=e.class_id
),
seat_counts AS (
    SELECT c.id,count(e.id) AS seats,c.student_count FROM school_classes c
    LEFT JOIN school_enrollments e ON e.class_id=c.id AND e.status='STUDYING'
    WHERE c.is_current GROUP BY c.id,c.student_count
),
family AS (
    SELECT f.*,s.username AS student_username,p.username AS guardian_username FROM student_family_members f
    JOIN school_students s ON s.id=f.student_id LEFT JOIN people p ON p.id=f.guardian_user_id
),
cohort_groups AS (
    SELECT s.department_id,count(*) FILTER (WHERE dm.role_in_dept='HEAD') AS heads,
        count(*) FILTER (WHERE dm.role_in_dept='DEPUTY') AS deputies
    FROM school_staff s LEFT JOIN department_members dm ON dm.user_id=s.user_id AND dm.department_id=s.department_id
    WHERE s.main_subject_id IS NOT NULL GROUP BY s.department_id
),
link_snapshot AS (
    SELECT g_user.username AS guardian_username, s.username AS student_username, l.relationship, l.status
    FROM guardian_student_links l JOIN guardians g ON g.id=l.guardian_id
    JOIN people g_user ON g_user.id=g.user_id JOIN school_students s ON s.id=l.student_id
),
school_history AS (
    SELECT h.*,s.username,old.name AS old_name,next.name AS next_name
    FROM student_status_history h JOIN school_students s ON s.id=h.student_id
    LEFT JOIN school_classes old ON old.id=h.from_class_id LEFT JOIN school_classes next ON next.id=h.to_class_id
),
teaching AS (
    SELECT a.*, c.year,c.name AS class_name, t.term_number, teacher.username
    FROM teaching_assignments a JOIN school_classes c ON c.id=a.class_id
    JOIN terms t ON t.id=a.term_id JOIN school_staff teacher ON teacher.user_id=a.teacher_id
),
canonical AS (
    SELECT 'users' AS name, jsonb_build_array(username,email,full_name,phone,code)::text AS value FROM people
    UNION ALL SELECT 'students', (to_jsonb(s) - ARRAY['id','photo_file_id','created_at','updated_at'])::text FROM school_students s
    UNION ALL SELECT 'staff_profiles', (to_jsonb(s) - ARRAY['user_id','photo_file_id'])::text FROM school_staff s
    UNION ALL SELECT 'families', (to_jsonb(f) - ARRAY['id','student_id','guardian_user_id'])::text FROM family f
    UNION ALL SELECT 'enrollments', (to_jsonb(e) - ARRAY['id','student_id','class_id','academic_year_id','created_at','updated_at'])::text
        FROM school_enrollments e
    UNION ALL SELECT 'student_status_history', (to_jsonb(h) - ARRAY['id','student_id','from_class_id','to_class_id','actor_id'])::text
        FROM school_history h
    UNION ALL SELECT 'classes', jsonb_build_array(c.year,c.name,c.grade_level,c.room_number,c.student_count,p.username)::text
        FROM school_classes c JOIN people p ON p.id=c.homeroom_teacher_id
    UNION ALL SELECT 'academic_years', jsonb_build_array(start_date,end_date,is_current)::text FROM academic_years
        WHERE id IN (SELECT academic_year_id FROM school_classes)
    UNION ALL SELECT 'terms', jsonb_build_array(ay.start_date,t.term_number,t.start_date,t.end_date)::text
        FROM terms t JOIN academic_years ay ON ay.id=t.academic_year_id
        WHERE ay.id IN (SELECT academic_year_id FROM school_classes)
    UNION ALL SELECT 'department_members', jsonb_build_array(s.username,dm.department_id,dm.role_in_dept)::text
        FROM department_members dm JOIN school_staff s ON s.user_id=dm.user_id
    UNION ALL SELECT 'staff_work_history', jsonb_build_array(s.username,h.from_date,h.to_date,h.unit,h.position,h.notes)::text
        FROM staff_work_history h JOIN school_staff s ON s.user_id=h.user_id
    UNION ALL SELECT 'staff_rewards', jsonb_build_array(s.username,r.year,r.title,r.level,r.decision_no)::text
        FROM staff_rewards r JOIN school_staff s ON s.user_id=r.user_id
    UNION ALL SELECT 'guardian_links', to_jsonb(g)::text FROM link_snapshot g
    UNION ALL SELECT 'guardians', jsonb_build_array(p.username,g.relationship,g.occupation,g.address)::text
        FROM guardians g JOIN people p ON p.id=g.user_id
    UNION ALL SELECT 'role_scopes', jsonb_build_array(p.username,g.role_id,g.scope_type,
        CASE WHEN c.id IS NULL THEN g.scope_id ELSE c.year||'/'||c.name END)::text
        FROM user_role_scopes g JOIN people p ON p.id=g.user_id
        LEFT JOIN school_classes c ON g.scope_type='CLASS' AND g.scope_id=c.id::text
    UNION ALL SELECT 'teaching_assignments', jsonb_build_array(year,class_name,term_number,subject_id,username)::text FROM teaching
),
checks AS (
    SELECT 'DL-01' AS code,
        (SELECT count(*) FROM school_students WHERE status='STUDYING')=504
        AND (SELECT count(*) FROM school_classes)=36
        AND (SELECT count(*) FROM seat_counts)=12
        AND NOT EXISTS (SELECT FROM seat_counts WHERE seats NOT BETWEEN 38 AND 45 OR seats<>student_count) AS passed
    UNION ALL SELECT 'DL-02', NOT EXISTS (
        SELECT FROM school_students s WHERE nullif(trim(s.full_name),'') IS NULL OR s.date_of_birth IS NULL
            OR s.moet_student_id IS NULL OR s.identity_number IS NULL OR s.current_address IS NULL
            OR NOT EXISTS (SELECT FROM family f WHERE f.student_id=s.id AND f.relation='FATHER')
            OR NOT EXISTS (SELECT FROM family f WHERE f.student_id=s.id AND f.relation='MOTHER')
    ) AND (SELECT count(*) FROM family)=2*(SELECT count(*) FROM school_students)
    UNION ALL SELECT 'DL-03', NOT EXISTS (
        SELECT FROM school_enrollments e JOIN school_students s ON s.id=e.student_id
        WHERE extract(year FROM s.date_of_birth)<>e.year-e.grade_level-5
    )
    UNION ALL SELECT 'DL-04', NOT EXISTS (
        SELECT identifier FROM (
            SELECT student_code AS identifier FROM school_students UNION ALL SELECT moet_student_id FROM school_students
            UNION ALL SELECT identity_number FROM school_students UNION ALL SELECT identity_number FROM school_staff
            UNION ALL SELECT email FROM people
        ) x GROUP BY identifier HAVING count(*)>1
    )
    UNION ALL SELECT 'DL-05', (SELECT count(*) FROM school_staff WHERE position='HIEU_TRUONG')=1
        AND (SELECT count(*) FROM school_staff WHERE position='PHO_HIEU_TRUONG')=2
        AND (SELECT count(*) FROM school_staff WHERE position='NHAN_VIEN')=7
        AND (SELECT count(*) FROM school_staff WHERE main_subject_id IS NOT NULL)=42
        AND (SELECT count(*) FROM cohort_groups)=8
        AND NOT EXISTS (SELECT FROM cohort_groups WHERE heads<>1 OR deputies<>1)
        AND NOT EXISTS (SELECT FROM school_staff s WHERE s.main_subject_id IS NOT NULL
            AND (SELECT count(*) FROM department_members d WHERE d.user_id=s.user_id)<>1)
    UNION ALL SELECT 'DL-06', (SELECT count(*) FROM teaching)=36*13*2
        AND NOT EXISTS (
            SELECT FROM school_classes c CROSS JOIN generate_series(1,2) term
            CROSS JOIN (VALUES ('TOAN'),('VAN'),('ANH'),('LY'),('HOA'),('SINH'),('SU'),('DIA'),
                ('GDCD'),('TIN_HOC'),('CONG_NGHE'),('THE_DUC'),('QPAN')) s(id)
            WHERE NOT EXISTS (SELECT FROM teaching t JOIN school_staff teacher ON teacher.user_id=t.teacher_id
                WHERE t.class_id=c.id AND t.term_number=term AND t.subject_id=s.id AND teacher.main_subject_id=s.id)
        )
    UNION ALL SELECT 'DL-12', NOT EXISTS (
        SELECT FROM people WHERE email !~ '@demo\.example\.test$' OR phone !~ '^000[1-3][0-9]{6}$'
    ) AND NOT EXISTS (
        SELECT FROM school_students WHERE identity_number !~ '^0799999[0-9]{5}$'
    ) AND NOT EXISTS (
        SELECT FROM school_staff WHERE identity_number !~ '^0799998[0-9]{5}$'
    ) AND NOT EXISTS (
        SELECT FROM family WHERE email !~ '@demo\.example\.test$' OR phone !~ '^000[34][0-9]{6}$'
    ) AND (SELECT count(*) FROM link_snapshot WHERE status='VERIFIED')=252
    UNION ALL SELECT 'DL-13', (SELECT count(DISTINCT name) FROM canonical)=16
)
SELECT jsonb_build_object(
    'checks', (SELECT jsonb_object_agg(code,passed ORDER BY code) FROM checks),
    'tables', (SELECT jsonb_object_agg(name,jsonb_build_object('count',n,'sha256',digest) ORDER BY name) FROM (
        SELECT name,count(*) AS n,encode(sha256(convert_to(string_agg(value,E'\n' ORDER BY value COLLATE "C"),'UTF8')),'hex') AS digest
        FROM canonical GROUP BY name
    ) totals));
