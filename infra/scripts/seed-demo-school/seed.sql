CREATE TEMP TABLE ds_input ON COMMIT DROP AS SELECT {{payload}}::jsonb AS data;

CREATE TEMP TABLE ds_staff ON COMMIT DROP AS
SELECT x.* FROM ds_input, jsonb_to_recordset(data->'staff') AS x(
    username text, email text, last_name text, middle_name text, first_name text, full_name text,
    birth date, gender text, address text, phone text, number int, department text, subject text,
    position text, role text, department_role text
);
CREATE TEMP TABLE ds_students ON COMMIT DROP AS
SELECT x.* FROM ds_input, jsonb_to_recordset(data->'students') AS x(
    username text, email text, last_name text, middle_name text, first_name text, full_name text,
    birth date, gender text, address text, phone text, number int, cohort int, status text
);
CREATE TEMP TABLE ds_guardians ON COMMIT DROP AS
SELECT x.* FROM ds_input, jsonb_to_recordset(data->'guardians') AS x(
    username text, email text, full_name text, address text, phone text, student text
);
CREATE TEMP TABLE ds_people ON COMMIT DROP AS
SELECT username,email,full_name,phone FROM ds_staff
UNION ALL SELECT username,email,full_name,phone FROM ds_students
UNION ALL SELECT username,email,full_name,phone FROM ds_guardians;
CREATE TEMP TABLE ds_classes ON COMMIT DROP AS
SELECT x.* FROM ds_input, jsonb_to_recordset(data->'classes') AS x(
    year int, name text, grade int, teacher text, number int, session text, room_code text, combination_code text
);

DO $identity_guard$
BEGIN
    IF EXISTS (
        SELECT FROM users u JOIN ds_people p ON lower(u.username)=p.username OR lower(u.email)=p.email
        WHERE u.username<>p.username OR u.email<>p.email OR u.code IS DISTINCT FROM 'DS-'||p.username
    ) THEN
        RAISE EXCEPTION 'Định danh demo-school bị trùng với tài khoản khác' USING ERRCODE='P2502';
    END IF;
END
$identity_guard$;

INSERT INTO departments(id,code,name,type)
SELECT x.id,x.id,x.name,x.type FROM ds_input, jsonb_to_recordset(data->'departments') AS x(id text,name text,type text)
ON CONFLICT(id) DO NOTHING;

CREATE TEMP TABLE ds_years ON COMMIT DROP AS
SELECT y, 'DEMO-SCHOOL '||y||'–'||(y+1) AS name
FROM generate_series(2024,2026) y;

INSERT INTO academic_years(name,start_date,end_date,is_current)
SELECT dy.name,make_date(y,9,5),make_date(y+1,5,31),
    y=2026 AND NOT EXISTS (SELECT FROM academic_years WHERE is_current)
FROM ds_years dy
WHERE NOT EXISTS (SELECT FROM academic_years WHERE name='DEMO '||y||'–'||(y+1))
ON CONFLICT(name) DO NOTHING;

CREATE TEMP TABLE ds_year_map ON COMMIT DROP AS
SELECT dy.y, ay.id
FROM ds_years dy CROSS JOIN LATERAL (
    SELECT id FROM academic_years WHERE name IN (dy.name, 'DEMO '||dy.y||'–'||(dy.y+1))
    ORDER BY is_current DESC, (name=dy.name) DESC LIMIT 1
) ay;

DO $class_guard$
BEGIN
    IF NOT EXISTS (SELECT FROM ds_year_map m JOIN academic_years ay ON ay.id=m.id WHERE m.y=2026 AND ay.is_current)
       OR EXISTS (
        SELECT FROM ds_classes p JOIN ds_year_map m ON m.y=p.year
        JOIN classes c ON c.academic_year_id=m.id AND c.name=p.name
        WHERE c.room_number IS DISTINCT FROM 'DS-R'||lpad(p.number::text,2,'0')
    ) THEN
        RAISE EXCEPTION 'Năm hiện tại hoặc lớp có sẵn không thuộc bộ demo-school' USING ERRCODE='P2503';
    END IF;
END
$class_guard$;

{{reset}}

INSERT INTO users(username,email,password_hash,full_name,phone,code)
SELECT username,email,{{bcrypt}},full_name,phone,'DS-'||username FROM ds_people ORDER BY username
ON CONFLICT(username) DO UPDATE
SET password_hash = EXCLUDED.password_hash;

CREATE TEMP TABLE ds_user_map ON COMMIT DROP AS
SELECT p.username,u.id FROM ds_people p JOIN users u USING(username);
CREATE UNIQUE INDEX ON ds_user_map(username);

INSERT INTO rooms(code,name,type,capacity)
SELECT x.code,x.name,x.type,x.capacity
FROM ds_input, jsonb_to_recordset(data->'rooms') AS x(code text,name text,type text,capacity int)
ORDER BY x.code
ON CONFLICT(code) DO UPDATE SET name=EXCLUDED.name,type=EXCLUDED.type,capacity=EXCLUDED.capacity;

CREATE TEMP TABLE ds_room_map ON COMMIT DROP AS
SELECT code,id FROM rooms WHERE code LIKE 'DS-%';
CREATE UNIQUE INDEX ON ds_room_map(code);

INSERT INTO subject_combinations(code,name,academic_year_id)
SELECT x.code,x.name,ym.id
FROM ds_year_map ym
CROSS JOIN LATERAL jsonb_to_recordset((SELECT data->'combinations' FROM ds_input)) AS x(code text,name text,subjects jsonb)
ORDER BY ym.y,x.code
ON CONFLICT(academic_year_id,code) DO UPDATE SET name=EXCLUDED.name;

CREATE TEMP TABLE ds_combo_map ON COMMIT DROP AS
SELECT ym.y,sc.code,sc.id,sc.academic_year_id
FROM subject_combinations sc JOIN ds_year_map ym ON ym.id=sc.academic_year_id
WHERE sc.code LIKE 'DS-%';

INSERT INTO subject_combination_items(combination_id,subject_id)
SELECT cm.id,sub.value
FROM ds_combo_map cm
JOIN LATERAL jsonb_to_recordset((SELECT data->'combinations' FROM ds_input)) AS x(code text,name text,subjects jsonb) ON x.code=cm.code
CROSS JOIN LATERAL jsonb_array_elements_text(x.subjects) AS sub(value)
ON CONFLICT(combination_id,subject_id) DO NOTHING;

INSERT INTO classes(academic_year_id,name,grade_level,homeroom_teacher_id,room_number,student_count,combination_id,session,room_id)
SELECT y.id,c.name,c.grade,u.id,'DS-R'||lpad(c.number::text,2,'0'),42,cm.id,c.session,rm.id
FROM ds_classes c
JOIN ds_year_map y ON y.y=c.year
JOIN ds_user_map u ON u.username=c.teacher
JOIN ds_combo_map cm ON cm.y=c.year AND cm.code=c.combination_code
JOIN ds_room_map rm ON rm.code=c.room_code
ORDER BY c.year,c.name
ON CONFLICT(academic_year_id,name) DO UPDATE
SET combination_id = COALESCE(classes.combination_id, EXCLUDED.combination_id),
    room_id = COALESCE(classes.room_id, EXCLUDED.room_id),
    session = EXCLUDED.session;

CREATE TEMP TABLE ds_class_map ON COMMIT DROP AS
SELECT p.year,p.name,c.id,c.academic_year_id,c.combination_id
FROM ds_classes p JOIN ds_year_map m ON m.y=p.year
JOIN classes c ON c.academic_year_id=m.id AND c.name=p.name;
CREATE UNIQUE INDEX ON ds_class_map(year,name);

INSERT INTO terms(academic_year_id,name,term_number,start_date,end_date,is_current)
SELECT id,'HK1 '||y||'–'||(y+1),1,make_date(y,9,5),make_date(y+1,1,15),
    y=2026 AND NOT EXISTS (SELECT FROM terms WHERE is_current)
FROM ds_year_map
UNION ALL
SELECT id,'HK2 '||y||'–'||(y+1),2,make_date(y+1,1,16),make_date(y+1,5,31),false
FROM ds_year_map
ON CONFLICT(academic_year_id,term_number) DO NOTHING;

CREATE TEMP TABLE ds_term_map ON COMMIT DROP AS
SELECT ym.y,t.term_number,t.id,t.academic_year_id
FROM ds_year_map ym JOIN terms t ON t.academic_year_id=ym.id AND t.term_number IN (1,2);
CREATE UNIQUE INDEX ON ds_term_map(y,term_number);

CREATE TEMP TABLE ds_assign_input ON COMMIT DROP AS
SELECT x.* FROM ds_input, jsonb_to_recordset(data->'assignments') AS x(year int,class_name text,subject text,teacher text);

INSERT INTO user_role_scopes(user_id,role_id,scope_type,scope_id)
SELECT u.id,'student','SELF','self' FROM ds_students p JOIN ds_user_map u USING(username)
UNION ALL
SELECT u.id,'guardian','GLOBAL','*' FROM ds_guardians p JOIN ds_user_map u USING(username)
UNION ALL
SELECT u.id,p.role,
    CASE WHEN p.role IN ('to_truong','to_pho') THEN 'DEPARTMENT' ELSE 'GLOBAL' END,
    CASE WHEN p.role IN ('to_truong','to_pho') THEN p.department ELSE '*' END
FROM ds_staff p JOIN ds_user_map u USING(username)
UNION ALL
SELECT u.id,'teacher','GLOBAL','*' FROM ds_staff p JOIN ds_user_map u USING(username)
WHERE p.role IN ('to_truong','to_pho')
UNION ALL
SELECT u.id,'gv_bomon','SUBJECT',p.subject FROM ds_staff p JOIN ds_user_map u USING(username)
WHERE p.subject IS NOT NULL
UNION ALL
SELECT DISTINCT u.id,'gv_bomon','SUBJECT',a.subject
FROM ds_assign_input a JOIN ds_user_map u ON u.username=a.teacher
UNION ALL
SELECT c.homeroom_teacher_id,'gv_chunhiem','CLASS',c.id::text FROM ds_class_map m JOIN classes c ON c.id=m.id
UNION ALL
SELECT u.id,'pho_hieu_truong','DOMAIN',
    CASE WHEN p.number % 2 = 0 THEN 'CHUYEN_MON' ELSE 'NE_NEP' END
FROM ds_staff p JOIN ds_user_map u USING(username) WHERE p.role='pho_hieu_truong'
ON CONFLICT(user_id,role_id,scope_type,scope_id) DO NOTHING;

INSERT INTO students(id,student_code,date_of_birth,gender,enrollment_year,identity_number,moet_student_id,last_name,
    middle_name,first_name,birth_place,hometown,permanent_address,current_address,phone,personal_email,previous_school,
    admission_year_score,admission_method,health_insurance_no,youth_union_joined_at,policy_flags,status)
SELECT u.id,'DS-HS-'||lpad(p.number::text,4,'0'),p.birth,p.gender,p.cohort,'0799999'||lpad(p.number::text,5,'0'),
    '79999'||lpad(p.number::text,5,'0'),p.last_name,p.middle_name,p.first_name,'TP. Hồ Chí Minh',
    p.address,p.address,p.address,p.phone,p.email,'THCS Mô Phỏng', CAST(28+(p.number%90)*0.13 AS numeric(5,2)),
    'THI_TUYEN','DS-BHYT-'||lpad(p.number::text,4,'0'),
    CASE WHEN p.cohort<2026 THEN make_date(p.cohort+1,3,26) END,
    CASE WHEN p.number%37=0 THEN 'HO_CAN_NGHEO' END,p.status
FROM ds_students p JOIN ds_user_map u USING(username)
ON CONFLICT(id) DO NOTHING;

INSERT INTO guardians(user_id,relationship,occupation,address)
SELECT u.id,'MOTHER','Nhân viên',p.address FROM ds_guardians p JOIN ds_user_map u USING(username)
ON CONFLICT(user_id) DO NOTHING;

INSERT INTO guardian_student_links(guardian_id,student_id,status,relationship,verified_by,verified_at,verification_notes)
SELECT g.id,s.id,'VERIFIED','MOTHER',
    (SELECT u.id FROM ds_staff p JOIN ds_user_map u USING(username) WHERE p.role='hieu_truong'),
    TIMESTAMPTZ '2026-09-05 08:00:00+07','Dữ liệu demo-school'
FROM ds_guardians p JOIN ds_user_map u USING(username) JOIN guardians g ON g.user_id=u.id
JOIN ds_user_map s ON s.username=p.student
ON CONFLICT(guardian_id,student_id) DO NOTHING;

INSERT INTO student_family_members(student_id,relation,full_name,birth_year,occupation,phone,email,is_primary_contact,guardian_user_id)
SELECT u.id,x.relation,x.full_name,x.birth_year,x.occupation,x.phone,x.email,x."primary",g.id
FROM ds_input, jsonb_to_recordset(data->'families') AS x(
    student text,relation text,full_name text,birth_year int,occupation text,phone text,email text,"primary" boolean,guardian text
)
JOIN ds_user_map u ON u.username=x.student
LEFT JOIN ds_user_map g ON g.username=x.guardian
WHERE NOT EXISTS (SELECT FROM student_family_members f WHERE f.student_id=u.id AND f.relation=x.relation);

INSERT INTO enrollments(student_id,class_id,academic_year_id,status,enroll_date)
SELECT u.id,c.id,c.academic_year_id,x.status,make_date(x.year,9,5)
FROM ds_input, jsonb_to_recordset(data->'enrollments') AS x(student text,year int,class_name text,status text)
JOIN ds_user_map u ON u.username=x.student JOIN ds_class_map c ON c.year=x.year AND c.name=x.class_name
ON CONFLICT(student_id,academic_year_id) DO NOTHING;

INSERT INTO student_subject_choices(student_id,academic_year_id,combination_id)
SELECT u.id,c.academic_year_id,c.combination_id
FROM ds_input, jsonb_to_recordset(data->'enrollments') AS x(student text,year int,class_name text,status text)
JOIN ds_user_map u ON u.username=x.student JOIN ds_class_map c ON c.year=x.year AND c.name=x.class_name
ON CONFLICT(student_id,academic_year_id) DO NOTHING;

INSERT INTO student_status_history(student_id,from_status,to_status,from_class_id,to_class_id,effective_date,decision_no,reason)
SELECT u.id,x.from_status,x.to_status,previous.id,next.id,x.effective,'DS-HS-'||x.year,x.reason
FROM ds_input, jsonb_to_recordset(data->'history') AS x(
    student text,year int,from_year int,from_class text,to_class text,effective date,from_status text,to_status text,reason text
)
JOIN ds_user_map u ON u.username=x.student
LEFT JOIN ds_class_map previous ON previous.year=x.from_year AND previous.name=x.from_class
LEFT JOIN ds_class_map next ON next.year=x.year AND next.name=x.to_class
WHERE NOT EXISTS (SELECT FROM student_status_history h WHERE h.student_id=u.id AND h.effective_date=x.effective);

INSERT INTO department_members(department_id,user_id,role_in_dept)
SELECT p.department,u.id,p.department_role FROM ds_staff p JOIN ds_user_map u USING(username)
ON CONFLICT(department_id,user_id) DO NOTHING;

UPDATE departments d SET leader_id=u.id
FROM ds_staff p JOIN ds_user_map u USING(username)
WHERE d.id=p.department AND d.leader_id IS NULL AND p.department_role='HEAD';

INSERT INTO staff_profiles(user_id,staff_code,last_name,middle_name,first_name,gender,date_of_birth,identity_number,
    ethnicity,religion,hometown,permanent_address,current_address,phone,position,department_id,main_subject_id,
    degree,major,training_institution,professional_rank,political_theory,joined_sector_at,joined_school_at,
    foreign_language_cert,it_cert,employment_type)
SELECT u.id,'DS-CB-'||lpad(p.number::text,3,'0'),p.last_name,p.middle_name,p.first_name,p.gender,p.birth,
    '0799998'||lpad(p.number::text,5,'0'),'Kinh','Không',p.address,p.address,p.address,p.phone,p.position,
    p.department,p.subject,CASE WHEN p.number%3=0 THEN 'THAC_SI' ELSE 'CU_NHAN' END,
    COALESCE(s.name,'Quản trị trường học'),'Cơ sở đào tạo mô phỏng',
    CASE WHEN p.subject IS NOT NULL THEN CASE WHEN p.number%3=0 THEN 'HANG_II' ELSE 'HANG_III' END END,
    CASE WHEN p.position IN ('HIEU_TRUONG','PHO_HIEU_TRUONG','TO_TRUONG') THEN 'TRUNG_CAP' END,
    make_date(extract(year FROM p.birth)::int+23,9,1), DATE '2024-08-15','B2','CNTT cơ bản','BIEN_CHE'
FROM ds_staff p JOIN ds_user_map u USING(username) LEFT JOIN subjects s ON s.id=p.subject
ON CONFLICT(user_id) DO NOTHING;

INSERT INTO staff_work_history(user_id,from_date,to_date,unit,position,notes)
SELECT u.id,p.joined_sector_at,DATE '2024-08-14','THPT Mô Phỏng',
    CASE WHEN p.main_subject_id IS NULL THEN 'Nhân viên' ELSE 'Giáo viên' END,'Dữ liệu demo-school'
FROM ds_user_map u JOIN staff_profiles p ON p.user_id=u.id
WHERE p.joined_sector_at<DATE '2024-08-15'
    AND NOT EXISTS (SELECT FROM staff_work_history h WHERE h.user_id=u.id AND h.notes='Dữ liệu demo-school');

INSERT INTO staff_rewards(user_id,year,title,level,decision_no)
SELECT u.id,2025,'Lao động tiên tiến','TRUONG','DS-CB-2025'
FROM ds_staff p JOIN ds_user_map u USING(username)
WHERE p.number%5=0 AND NOT EXISTS (SELECT FROM staff_rewards r WHERE r.user_id=u.id AND r.decision_no='DS-CB-2025');

-- Upgrade M2 teaching_assignments cleanly to CT 2018 combination assignments if no assessments exist yet
DELETE FROM teaching_assignments ta
USING ds_class_map cm
WHERE ta.class_id = cm.id
  AND NOT EXISTS (SELECT 1 FROM assessments a WHERE a.class_id = ta.class_id AND a.subject_id = ta.subject_id)
  AND NOT EXISTS (SELECT 1 FROM ds_assign_input x WHERE x.year = cm.year AND x.class_name = cm.name AND x.subject = ta.subject_id);

INSERT INTO teaching_assignments(academic_year_id,term_id,class_id,subject_id,teacher_id)
SELECT c.academic_year_id,t.id,c.id,x.subject,u.id
FROM ds_assign_input x
JOIN ds_class_map c ON c.year=x.year AND c.name=x.class_name
JOIN ds_user_map u ON u.username=x.teacher
JOIN ds_term_map t ON t.y=c.year AND t.term_number IN (1,2)
ON CONFLICT(academic_year_id,term_id,class_id,subject_id) DO NOTHING;

-- Staging tables for M3 (Attendance, Leave, Gradebooks, Scores, TT22 Results, Signoffs, Timetables)
CREATE TEMP TABLE ds_stage_att_sessions(
    seq int PRIMARY KEY, year int, class_name text, session_date date, session_type text, is_locked boolean, updated_at timestamptz
) ON COMMIT DROP;
CREATE TEMP TABLE ds_stage_att_records(
    session_seq int, student text, status text, reason text
) ON COMMIT DROP;
CREATE TEMP TABLE ds_stage_leaves(
    seq int PRIMARY KEY, student text, year int, class_name text, applicant text, request_type text,
    from_date date, to_date date, session_type text, reason text, status text,
    review_notes text, reviewer text, reviewed_at timestamptz
) ON COMMIT DROP;
CREATE TEMP TABLE ds_stage_gradebooks(
    year int, class_name text, term_no int, subject_id text, status text, locked_at timestamptz, published_at timestamptz
) ON COMMIT DROP;
CREATE TEMP TABLE ds_stage_assessments(
    seq int PRIMARY KEY, year int, class_name text, term_no int, subject_id text,
    title text, assessment_type text, ordinal smallint, scheduled_date date, is_published boolean, updated_at timestamptz
) ON COMMIT DROP;
CREATE TEMP TABLE ds_stage_scores(
    ass_seq int, student text, attempt smallint, val numeric(3,1),
    absence_type text, absence_reason text, comment_val text, teacher text, entered_at timestamptz
) ON COMMIT DROP;
CREATE TEMP TABLE ds_stage_subj_term(
    student text, subject_id text, year int, term_no int, avg_score numeric(3,1), comment_val text, is_complete boolean, locked_at timestamptz
) ON COMMIT DROP;
CREATE TEMP TABLE ds_stage_subj_year(
    student text, subject_id text, year int, avg_score numeric(3,1), comment_val text, is_complete boolean
) ON COMMIT DROP;
CREATE TEMP TABLE ds_stage_stu_term(
    student text, year int, term_no int, class_name text, learning_result text, conduct_result text,
    excused int, unexcused int, homeroom_comment text, title text, locked_at timestamptz
) ON COMMIT DROP;
CREATE TEMP TABLE ds_stage_stu_year(
    student text, year int, class_name text, learning_result text, conduct_result text,
    excused int, unexcused int, homeroom_comment text, title text, promotion_status text, locked_at timestamptz
) ON COMMIT DROP;
CREATE TEMP TABLE ds_stage_signoffs(
    student text, year int, revision int, state text, signed_at timestamptz
) ON COMMIT DROP;
CREATE TEMP TABLE ds_stage_unavail(
    teacher text, term_no int, day_of_week smallint, session text, period_no smallint, reason text
) ON COMMIT DROP;
CREATE TEMP TABLE ds_stage_tkb_versions(
    term_no int, name text, seed int, violation_count int,
    generated_at timestamptz, submitted_at timestamptz, approved_at timestamptz, published_at timestamptz
) ON COMMIT DROP;
CREATE TEMP TABLE ds_stage_tkb_entries(
    term_no int, class_name text, day_of_week smallint, session text, period_no smallint,
    subject_id text, teacher text, room_code text, kind text, is_locked boolean
) ON COMMIT DROP;
CREATE TEMP TABLE ds_stage_tkb_violations(
    term_no int, constraint_key text, severity text, detail_json text
) ON COMMIT DROP;

{{m3_copy}}

-- 1. Persist Attendance & Leave Requests (idempotent)
INSERT INTO attendance_sessions(class_id, session_date, session_type, is_locked, updated_at)
SELECT c.id, s.session_date, s.session_type, s.is_locked, s.updated_at
FROM ds_stage_att_sessions s
JOIN ds_class_map c ON c.year = s.year AND c.name = s.class_name
ORDER BY s.seq
ON CONFLICT(class_id, session_date, session_type) DO NOTHING;

CREATE TEMP TABLE ds_att_session_map ON COMMIT DROP AS
SELECT st.seq, a.id
FROM ds_stage_att_sessions st
JOIN ds_class_map c ON c.year = st.year AND c.name = st.class_name
JOIN attendance_sessions a ON a.class_id = c.id AND a.session_date = st.session_date AND a.session_type = st.session_type;
CREATE UNIQUE INDEX ON ds_att_session_map(seq);

INSERT INTO attendance_records(session_id, student_id, status, reason)
SELECT m.id, u.id, r.status, r.reason
FROM ds_stage_att_records r
JOIN ds_att_session_map m ON m.seq = r.session_seq
JOIN ds_user_map u ON u.username = r.student
ON CONFLICT(session_id, student_id) DO NOTHING;

INSERT INTO leave_requests(
    student_id, class_id, applicant_id, request_type, from_date, to_date, session_type,
    reason, status, review_notes, reviewer_id, reviewed_at, created_at
)
SELECT stu.id, c.id, app.id, l.request_type, l.from_date, l.to_date, l.session_type,
       l.reason, l.status, l.review_notes, rev.id, l.reviewed_at,
       (l.from_date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh') - interval '12 hours'
FROM ds_stage_leaves l
JOIN ds_user_map stu ON stu.username = l.student
JOIN ds_class_map c ON c.year = l.year AND c.name = l.class_name
JOIN ds_user_map app ON app.username = l.applicant
LEFT JOIN ds_user_map rev ON rev.username = l.reviewer
WHERE NOT EXISTS (
    SELECT 1 FROM leave_requests ex
    WHERE ex.student_id = stu.id AND ex.class_id = c.id AND ex.from_date = l.from_date AND ex.request_type = l.request_type
)
ORDER BY l.seq;

INSERT INTO leave_reviews(leave_request_id, reviewer_id, status, notes, reviewed_at)
SELECT lr.id, lr.reviewer_id, lr.status, lr.review_notes, lr.reviewed_at
FROM leave_requests lr
JOIN ds_class_map c ON c.id = lr.class_id
WHERE lr.status IN ('APPROVED', 'REJECTED')
  AND lr.reviewer_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM leave_reviews rv WHERE rv.leave_request_id = lr.id);

-- 2. Persist Gradebooks, Assessments, Scores & TT22 Results (idempotent)
INSERT INTO gradebooks(class_id, term_id, subject_id, status, locked_at, published_at)
SELECT c.id, t.id, g.subject_id, g.status, g.locked_at, g.published_at
FROM ds_stage_gradebooks g
JOIN ds_class_map c ON c.year = g.year AND c.name = g.class_name
JOIN ds_term_map t ON t.y = g.year AND t.term_number = g.term_no
ON CONFLICT(class_id, term_id, subject_id) DO NOTHING;

INSERT INTO assessments(term_id, class_id, subject_id, title, assessment_type, ordinal, scheduled_date, is_published, updated_at)
SELECT t.id, c.id, a.subject_id, a.title, a.assessment_type, a.ordinal, a.scheduled_date, a.is_published, a.updated_at
FROM ds_stage_assessments a
JOIN ds_class_map c ON c.year = a.year AND c.name = a.class_name
JOIN ds_term_map t ON t.y = a.year AND t.term_number = a.term_no
ORDER BY a.seq
ON CONFLICT(class_id, term_id, subject_id, assessment_type, ordinal) DO NOTHING;

CREATE TEMP TABLE ds_ass_map ON COMMIT DROP AS
SELECT sa.seq, a.id
FROM ds_stage_assessments sa
JOIN ds_class_map c ON c.year = sa.year AND c.name = sa.class_name
JOIN ds_term_map t ON t.y = sa.year AND t.term_number = sa.term_no
JOIN assessments a ON a.class_id = c.id AND a.term_id = t.id AND a.subject_id = sa.subject_id
                  AND a.assessment_type = sa.assessment_type AND a.ordinal = sa.ordinal;
CREATE UNIQUE INDEX ON ds_ass_map(seq);

INSERT INTO scores(assessment_id, student_id, attempt, value, absence_type, absence_reason, comment_value, entered_by, entered_at)
SELECT m.id, stu.id, sc.attempt, sc.val, sc.absence_type, sc.absence_reason, sc.comment_val, tea.id, sc.entered_at
FROM ds_stage_scores sc
JOIN ds_ass_map m ON m.seq = sc.ass_seq
JOIN ds_user_map stu ON stu.username = sc.student
JOIN ds_user_map tea ON tea.username = sc.teacher
ON CONFLICT(assessment_id, student_id, attempt) DO NOTHING;

INSERT INTO subject_term_results(student_id, subject_id, term_id, avg_score, comment_value, is_complete, locked_at)
SELECT stu.id, r.subject_id, t.id, r.avg_score, r.comment_val, r.is_complete, r.locked_at
FROM ds_stage_subj_term r
JOIN ds_user_map stu ON stu.username = r.student
JOIN ds_term_map t ON t.y = r.year AND t.term_number = r.term_no
ON CONFLICT(student_id, subject_id, term_id) DO NOTHING;

INSERT INTO subject_year_results(student_id, subject_id, academic_year_id, avg_score, comment_value, is_complete)
SELECT stu.id, r.subject_id, ym.id, r.avg_score, r.comment_val, r.is_complete
FROM ds_stage_subj_year r
JOIN ds_user_map stu ON stu.username = r.student
JOIN ds_year_map ym ON ym.y = r.year
ON CONFLICT(student_id, subject_id, academic_year_id) DO NOTHING;

INSERT INTO student_term_results(
    student_id, term_id, class_id, learning_result, conduct_result,
    excused_absences, unexcused_absences, homeroom_comment, title, locked_at
)
SELECT stu.id, t.id, c.id, r.learning_result, r.conduct_result,
       r.excused, r.unexcused, r.homeroom_comment, r.title, r.locked_at
FROM ds_stage_stu_term r
JOIN ds_user_map stu ON stu.username = r.student
JOIN ds_term_map t ON t.y = r.year AND t.term_number = r.term_no
JOIN ds_class_map c ON c.year = r.year AND c.name = r.class_name
ON CONFLICT(student_id, term_id) DO NOTHING;

INSERT INTO student_year_results(
    student_id, academic_year_id, class_id, learning_result, conduct_result,
    excused_absences, unexcused_absences, homeroom_comment, title, promotion_status, locked_at
)
SELECT stu.id, ym.id, c.id, r.learning_result, r.conduct_result,
       r.excused, r.unexcused, r.homeroom_comment, r.title, r.promotion_status, r.locked_at
FROM ds_stage_stu_year r
JOIN ds_user_map stu ON stu.username = r.student
JOIN ds_year_map ym ON ym.y = r.year
JOIN ds_class_map c ON c.year = r.year AND c.name = r.class_name
ON CONFLICT(student_id, academic_year_id) DO NOTHING;

INSERT INTO transcript_signoffs(student_id, academic_year_id, revision, signed_by, signed_at)
SELECT stu.id, ym.id, sg.revision,
       CASE WHEN sg.state = 'SIGNED' THEN (SELECT u.id FROM ds_staff p JOIN ds_user_map u USING(username) WHERE p.role = 'hieu_truong') END,
       sg.signed_at
FROM ds_stage_signoffs sg
JOIN ds_user_map stu ON stu.username = sg.student
JOIN ds_year_map ym ON ym.y = sg.year
ON CONFLICT(student_id, academic_year_id, revision) DO NOTHING;

-- 3. Persist Timetable Constraints, Requirements, Unavailability & Solver Versions for 2026–2027 HK1 & HK2
INSERT INTO timetable_constraints(term_id, constraint_key, params_json, is_hard, weight)
SELECT t.id, dc.ckey, '{}'::jsonb, dc.is_hard, dc.weight
FROM ds_term_map t
CROSS JOIN (VALUES
    ('CLASS_OVERLAP', true, 100),
    ('TEACHER_OVERLAP', true, 100),
    ('ROOM_OVERLAP', true, 100),
    ('TEACHER_UNAVAILABLE', true, 100),
    ('FIXED_PERIODS', true, 100),
    ('MAX_PERIODS_PER_SESSION', true, 100),
    ('SPLIT_TWO', false, 3),
    ('DOUBLE_PERIOD', false, 3),
    ('TEACHER_GAP', false, 2),
    ('BALANCE_DAYS', false, 1)
) AS dc(ckey, is_hard, weight)
WHERE t.y = 2026
ON CONFLICT(term_id, constraint_key) DO NOTHING;

INSERT INTO timetable_requirements(term_id, class_id, subject_id, teacher_id, periods_per_week, prefer_double, room_type)
SELECT ta.term_id, ta.class_id, ta.subject_id, ta.teacher_id,
       COALESCE(s.periods_per_week, s.weekly_periods),
       s.id IN ('TOAN', 'VAN'),
       NULL
FROM teaching_assignments ta
JOIN ds_class_map c ON c.id = ta.class_id AND c.year = 2026
JOIN subjects s ON s.id = ta.subject_id
ON CONFLICT(term_id, class_id, subject_id) DO NOTHING;

INSERT INTO teacher_unavailability(teacher_id, term_id, day_of_week, session, period_no, reason)
SELECT u.id, t.id, un.day_of_week, un.session, un.period_no, un.reason
FROM ds_stage_unavail un
JOIN ds_user_map u ON u.username = un.teacher
JOIN ds_term_map t ON t.y = 2026 AND t.term_number = un.term_no
ON CONFLICT(teacher_id, term_id, day_of_week, session, period_no) DO NOTHING;

CREATE TEMP TABLE ds_new_tkb_versions ON COMMIT DROP AS
WITH inserted AS (
    INSERT INTO timetable_versions(
        term_id, name, status, generated_at, generator_seed, version, violation_count,
        submitted_at, approved_by, approved_at, published_at
    )
    SELECT t.id, v.name, 'PUBLISHED', v.generated_at, v.seed, 3, v.violation_count,
           v.submitted_at,
           (SELECT u.id FROM ds_staff p JOIN ds_user_map u USING(username) WHERE p.role = 'pho_hieu_truong' AND p.number % 2 = 0 LIMIT 1),
           v.approved_at, v.published_at
    FROM ds_stage_tkb_versions v
    JOIN ds_term_map t ON t.y = 2026 AND t.term_number = v.term_no
    WHERE NOT EXISTS (
        SELECT 1 FROM timetable_versions ex WHERE ex.term_id = t.id AND ex.status = 'PUBLISHED'
    )
    ORDER BY v.term_no
    RETURNING id, term_id
)
SELECT t.term_number AS term_no, ins.id AS version_id
FROM inserted ins JOIN terms t ON t.id = ins.term_id;

INSERT INTO timetable_entries(
    version_id, class_id, day_of_week, session, period_no, subject_id, teacher_id, room_id, kind, is_locked
)
SELECT nv.version_id, c.id, e.day_of_week, e.session, e.period_no, e.subject_id, u.id, r.id, e.kind, e.is_locked
FROM ds_stage_tkb_entries e
JOIN ds_new_tkb_versions nv ON nv.term_no = e.term_no
JOIN ds_class_map c ON c.year = 2026 AND c.name = e.class_name
LEFT JOIN ds_user_map u ON u.username = e.teacher
LEFT JOIN ds_room_map r ON r.code = e.room_code;

INSERT INTO timetable_violations(version_id, constraint_key, severity, detail_json)
SELECT nv.version_id, v.constraint_key, v.severity, v.detail_json::jsonb
FROM ds_stage_tkb_violations v
JOIN ds_new_tkb_versions nv ON nv.term_no = v.term_no;

SELECT 'demo-school: '||(SELECT count(*) FROM ds_students WHERE status='STUDYING')||' học sinh đang học, '
    ||(SELECT count(*) FROM ds_students WHERE status='GRADUATED')||' đã tốt nghiệp, '
    ||(SELECT count(*) FROM ds_staff)||' cán bộ, '
    ||(SELECT count(*) FROM ds_guardians)||' tài khoản phụ huynh, '
    ||(SELECT count(*) FROM scores s JOIN assessments a ON a.id=s.assessment_id JOIN ds_class_map c ON c.id=a.class_id)||' dòng điểm, '
    ||(SELECT count(*) FROM timetable_entries te JOIN timetable_versions tv ON tv.id=te.version_id WHERE tv.name LIKE 'DS-TKB-%')||' tiết TKB';
