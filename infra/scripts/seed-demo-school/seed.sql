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

DELETE FROM subject_combination_study_topics
WHERE combination_id IN (SELECT id FROM ds_combo_map);

INSERT INTO subject_combination_study_topics(combination_id,subject_id,ordinal)
SELECT cm.id,st.subject_id,st.ord::smallint
FROM ds_combo_map cm
JOIN LATERAL jsonb_to_recordset((SELECT data->'combinations' FROM ds_input)) AS x(code text,study_topics jsonb) ON x.code=cm.code
CROSS JOIN LATERAL jsonb_array_elements_text(x.study_topics) WITH ORDINALITY AS st(subject_id,ord)
ORDER BY cm.id,st.ord;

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

-- 1b. Enrich full school-day attendance sessions for current year 2026-2027 (05/09..28/11/2026, Mon-Sat = 73 days/class)
-- Deterministic and idempotent; existing SeedM3Engine rows stay untouched via ON CONFLICT DO NOTHING,
-- and M8 lesson_log_absences sync (below) will automatically mirror every session absence.
INSERT INTO attendance_sessions(class_id, session_date, session_type, is_locked, updated_at)
SELECT c.id,
       d::date,
       c.session,
       (d::date < DATE '2026-11-27'),
       ((d::date::timestamp + time '17:00') AT TIME ZONE 'Asia/Ho_Chi_Minh')
FROM ds_class_map cm
JOIN classes c ON c.id = cm.id
CROSS JOIN generate_series(DATE '2026-09-05', DATE '2026-11-28', interval '1 day') AS d
WHERE cm.year = 2026
  AND extract(isodow FROM d) BETWEEN 1 AND 6
ORDER BY c.id, d::date
ON CONFLICT(class_id, session_date, session_type) DO NOTHING;

INSERT INTO attendance_records(session_id, student_id, status, reason)
SELECT s.id,
       e.student_id,
       CASE
           WHEN s.session_date <= DATE '2026-11-26' AND h.bucket < 9 THEN 'EXCUSED_ABSENCE'
           WHEN s.session_date <= DATE '2026-11-26' AND h.bucket < 12 THEN 'UNEXCUSED_ABSENCE'
           WHEN s.session_date <= DATE '2026-11-26' AND h.bucket < 17 THEN 'LATE'
           ELSE 'PRESENT'
       END,
       CASE
           WHEN s.session_date <= DATE '2026-11-26' AND h.bucket < 9 THEN 'Nghỉ học có đơn xin phép của phụ huynh'
           WHEN s.session_date <= DATE '2026-11-26' AND h.bucket < 12 THEN 'Nghỉ học không phép'
           WHEN s.session_date <= DATE '2026-11-26' AND h.bucket < 17 THEN 'Đi học muộn đầu buổi'
           ELSE NULL
       END
FROM attendance_sessions s
JOIN ds_class_map cm ON cm.id = s.class_id AND cm.year = 2026
JOIN enrollments e ON e.class_id = s.class_id AND e.status = 'STUDYING'
JOIN users u ON u.id = e.student_id
CROSS JOIN LATERAL (
    SELECT abs(('x' || substr(md5('DS-ATT-2026:' || cm.name || ':' || s.session_date::text || ':' || u.username), 1, 8))::bit(32)::int) % 1000 AS bucket
) h
WHERE s.session_date BETWEEN DATE '2026-09-05' AND DATE '2026-11-28'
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
SELECT t.id, dc.ckey, dc.pjson::jsonb, dc.is_hard, dc.weight
FROM ds_term_map t
CROSS JOIN (VALUES
    ('CLASS_OVERLAP', '{}', true, 100),
    ('TEACHER_OVERLAP', '{}', true, 100),
    ('ROOM_OVERLAP', '{}', true, 100),
    ('TEACHER_UNAVAILABLE', '{}', true, 100),
    ('FIXED_PERIODS', '{}', true, 100),
    ('MAX_PERIODS_PER_SESSION', '{}', true, 100),
    ('SPLIT_TWO', '{}', false, 3),
    ('DOUBLE_PERIOD', '{}', false, 3),
    ('TEACHER_GAP', '{}', false, 2),
    ('TEACHER_MAX_PER_DAY', '{"maxPerDay":7,"maxPerSession":5}', false, 2),
    ('BALANCE_DAYS', '{}', false, 1)
) AS dc(ckey, pjson, is_hard, weight)
WHERE t.y = 2026
ON CONFLICT(term_id, constraint_key) DO UPDATE
SET params_json = EXCLUDED.params_json, weight = EXCLUDED.weight;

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

-- 4. Ensure TT22 study-topic term rule & Điều 9 khoản 3 single-subject adjustment (oneSubjectAdjustmentGap = 2)
INSERT INTO grading_rules(rule_key, effective_from, value_json)
VALUES ('chuyen_de_tx_terms', DATE '2021-09-05', '[1, 2]'::jsonb)
ON CONFLICT (rule_key, effective_from) DO NOTHING;

UPDATE grading_rules
SET value_json = jsonb_set(value_json, '{oneSubjectAdjustmentGap}', '2'::jsonb)
WHERE lower(rule_key) = 'learning_thresholds'
  AND effective_from = DATE '2021-09-05'
  AND COALESCE((value_json->>'oneSubjectAdjustmentGap')::int, 2) <> 2;

INSERT INTO lib_settings (key, value_json, updated_at)
VALUES ('circulation_policy', '{"sgkDueMode":"ACADEMIC_YEAR_END","studentCardExpiryMode":"ACADEMIC_YEAR_END"}'::jsonb, TIMESTAMPTZ '2026-11-28 00:00:00+07')
ON CONFLICT (key) DO UPDATE SET value_json = EXCLUDED.value_json, updated_at = EXCLUDED.updated_at;

-- 5. Persist M4 V33 Digital Library Catalogue (190 GDL books, 219 SGK, 8 OpenStax resources)
INSERT INTO lib_categories (id, name, ordinal)
SELECT x.id, x.name, x.ordinal
FROM ds_input, jsonb_to_recordset(data->'m4'->'v33'->'categories') AS x(id text, name text, ordinal int)
ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, ordinal = EXCLUDED.ordinal;

INSERT INTO lib_books (
    source, external_id, post_id, h5p_id, book_code, ordinal, title, authors, illustrators,
    language, level, categories, summary, publisher, reader_publisher, reader_type,
    license, license_url, license_slug, license_source, license_evidence, updated_text,
    source_url, cover_url, epub_url, has_epub, has_audio, page_count, credits_json, pages_json, published
)
SELECT
    'GDL', x.external_id, x.post_id, x.h5p_id, x.book_code, x.ordinal, x.title, x.authors, x.illustrators,
    x.language, x.level, x.categories, x.summary, x.publisher, x.reader_publisher, x.reader_type,
    x.license, x.license_url, x.license_slug, x.license_source, x.license_evidence, x.updated_text,
    x.source_url, x.cover_url, x.epub_url, x.has_epub, x.has_audio, x.page_count, x.credits, x.pages, TRUE
FROM ds_input, jsonb_to_recordset(data->'m4'->'v33'->'books') AS x(
    ordinal int, external_id text, post_id int, h5p_id int, book_code text, title text,
    authors text, illustrators text, language text, level text, categories text, summary text,
    publisher text, reader_publisher text, reader_type text, license text, license_url text,
    license_slug text, license_source text, license_evidence text, updated_text text,
    source_url text, cover_url text, epub_url text, has_epub boolean, has_audio boolean,
    page_count int, credits jsonb, pages jsonb
)
ON CONFLICT (source, external_id) DO UPDATE SET
    post_id = EXCLUDED.post_id,
    h5p_id = EXCLUDED.h5p_id,
    book_code = EXCLUDED.book_code,
    ordinal = EXCLUDED.ordinal,
    title = EXCLUDED.title,
    authors = EXCLUDED.authors,
    illustrators = EXCLUDED.illustrators,
    language = EXCLUDED.language,
    level = EXCLUDED.level,
    categories = EXCLUDED.categories,
    summary = EXCLUDED.summary,
    publisher = EXCLUDED.publisher,
    reader_publisher = EXCLUDED.reader_publisher,
    reader_type = EXCLUDED.reader_type,
    license = EXCLUDED.license,
    license_url = EXCLUDED.license_url,
    license_slug = EXCLUDED.license_slug,
    license_source = EXCLUDED.license_source,
    license_evidence = EXCLUDED.license_evidence,
    updated_text = EXCLUDED.updated_text,
    source_url = EXCLUDED.source_url,
    cover_url = EXCLUDED.cover_url,
    epub_url = EXCLUDED.epub_url,
    has_epub = EXCLUDED.has_epub,
    has_audio = EXCLUDED.has_audio,
    page_count = EXCLUDED.page_count,
    credits_json = EXCLUDED.credits_json,
    pages_json = EXCLUDED.pages_json,
    published = TRUE,
    deleted_at = NULL;

INSERT INTO lib_textbooks (
    id, grade, subject_id, subject_label, series, collection_name, ordinal,
    publisher, language, title, external_ref, cover_url, cover_source,
    page_count, source_url, pages_json, reader_source_url
)
SELECT
    x.id, x.grade::smallint,
    CASE WHEN EXISTS (SELECT 1 FROM subjects s WHERE s.id = x.subject_id) THEN x.subject_id ELSE NULL END,
    x.subject_label, x.series, x.collection_name, x.ordinal,
    x.publisher, x.language, x.title, x.external_ref, x.cover_url, x.cover_source,
    x.page_count, x.source_url, x.pages, x.reader_source_url
FROM ds_input, jsonb_to_recordset(data->'m4'->'v33'->'textbooks') AS x(
    id text, grade int, subject_id text, subject_label text, series text, collection_name text,
    ordinal int, publisher text, language text, title text, external_ref text,
    cover_url text, cover_source text, page_count int, source_url text,
    pages jsonb, reader_source_url text
)
ON CONFLICT (id) DO UPDATE SET
    grade = EXCLUDED.grade,
    subject_id = EXCLUDED.subject_id,
    subject_label = EXCLUDED.subject_label,
    series = EXCLUDED.series,
    collection_name = EXCLUDED.collection_name,
    ordinal = EXCLUDED.ordinal,
    publisher = EXCLUDED.publisher,
    language = EXCLUDED.language,
    title = EXCLUDED.title,
    external_ref = EXCLUDED.external_ref,
    cover_url = EXCLUDED.cover_url,
    cover_source = EXCLUDED.cover_source,
    page_count = COALESCE(EXCLUDED.page_count, lib_textbooks.page_count),
    source_url = EXCLUDED.source_url,
    pages_json = COALESCE(EXCLUDED.pages_json, lib_textbooks.pages_json),
    reader_source_url = COALESCE(EXCLUDED.reader_source_url, lib_textbooks.reader_source_url);

INSERT INTO lib_resources (
    slug, ordinal, title, original_title, subject, language, provider, publisher,
    source_url, license, license_url, cover_url, pdf_url, online_reader,
    updated_text, authors_json, metadata_checked_at, page_count, summary
)
SELECT
    x.slug, x.ordinal, x.title, x.original_title, x.subject, x.language, x.provider, x.publisher,
    x.source_url, x.license, x.license_url, x.cover_url, x.pdf_url, x.online_reader,
    x.updated_text, x.authors, x.metadata_checked_at, x.page_count, x.summary
FROM ds_input, jsonb_to_recordset(data->'m4'->'v33'->'resources') AS x(
    slug text, ordinal int, title text, original_title text, subject text, language text,
    provider text, publisher text, source_url text, license text, license_url text,
    cover_url text, pdf_url text, online_reader text, updated_text text,
    authors jsonb, metadata_checked_at double precision, page_count int, summary text
)
ON CONFLICT (slug) DO UPDATE SET
    ordinal = EXCLUDED.ordinal,
    title = EXCLUDED.title,
    original_title = EXCLUDED.original_title,
    subject = EXCLUDED.subject,
    language = EXCLUDED.language,
    provider = EXCLUDED.provider,
    publisher = EXCLUDED.publisher,
    source_url = EXCLUDED.source_url,
    license = EXCLUDED.license,
    license_url = EXCLUDED.license_url,
    cover_url = EXCLUDED.cover_url,
    pdf_url = EXCLUDED.pdf_url,
    online_reader = EXCLUDED.online_reader,
    updated_text = EXCLUDED.updated_text,
    authors_json = EXCLUDED.authors_json,
    metadata_checked_at = EXCLUDED.metadata_checked_at,
    page_count = EXCLUDED.page_count,
    summary = EXCLUDED.summary;

INSERT INTO lib_settings (key, value_json, updated_at)
SELECT 'catalog_meta', jsonb_build_object(
    'fetchedAt', data->'m4'->'v33'->>'fetchedAt',
    'cached', false,
    'capturedRoutes', (data->'m4'->'v33'->>'capturedRoutes')::int
), TIMESTAMPTZ '2026-11-28 00:00:00+07'
FROM ds_input
ON CONFLICT (key) DO UPDATE SET value_json = EXCLUDED.value_json, updated_at = EXCLUDED.updated_at;

-- 6. Persist M4 V32 Department Plans (64), Meetings (24) & Attendees (126)
INSERT INTO dept_plans (
    department_id, academic_year_id, plan_type, period, period_value, title, content,
    status, author_id, head_reviewer_id, head_reviewed_at, reviewer_id, reviewed_at,
    review_notes, progress_percent, created_at, updated_at, version
)
SELECT
    x.department_id, ym.id, x.plan_type, x.period, x.period_value, x.title, x.content,
    x.status, au.id, hu.id,
    CASE WHEN hu.id IS NOT NULL THEN x.created_at::timestamptz + interval '1 day' END,
    ru.id, x.reviewed_at::timestamptz, x.review_notes, x.progress_percent::smallint,
    x.created_at::timestamptz, COALESCE(x.reviewed_at::timestamptz, x.created_at::timestamptz), x.version
FROM ds_input,
     jsonb_to_recordset(data->'m4'->'dept_plans') AS x(
         department_id text, plan_no int, plan_type text, period text, period_value text,
         title text, content text, status text, author text, head_reviewer text, reviewer text,
         review_notes text, progress_percent int, version bigint, created_at text, reviewed_at text
     )
JOIN ds_year_map ym ON ym.y = 2026
JOIN ds_user_map au ON au.username = x.author
LEFT JOIN ds_user_map hu ON hu.username = x.head_reviewer
LEFT JOIN ds_user_map ru ON ru.username = x.reviewer
WHERE NOT EXISTS (
    SELECT 1 FROM dept_plans ex
    WHERE ex.department_id = x.department_id AND ex.academic_year_id = ym.id AND ex.title = x.title
)
ORDER BY x.department_id, x.plan_no;

INSERT INTO dept_meetings (
    department_id, title, scheduled_at, location, agenda, minutes, status,
    secretary_id, created_by, created_at, updated_at
)
SELECT
    x.department_id, x.title, x.scheduled_at::timestamptz, x.location, x.agenda, x.minutes, x.status,
    sec.id, cr.id, x.scheduled_at::timestamptz - interval '3 days', x.scheduled_at::timestamptz
FROM ds_input,
     jsonb_to_recordset(data->'m4'->'dept_meetings') AS x(
         department_id text, meeting_no int, scheduled_at text, location text,
         title text, agenda text, minutes text, status text, secretary text, created_by text
     )
JOIN ds_user_map sec ON sec.username = x.secretary
JOIN ds_user_map cr ON cr.username = x.created_by
WHERE NOT EXISTS (
    SELECT 1 FROM dept_meetings ex
    WHERE ex.department_id = x.department_id AND ex.title = x.title AND ex.scheduled_at = x.scheduled_at::timestamptz
)
ORDER BY x.department_id, x.meeting_no;

INSERT INTO dept_meeting_attendees (meeting_id, user_id, attendance, note)
SELECT dm.id, u.id, x.attendance, x.note
FROM ds_input,
     jsonb_to_recordset(data->'m4'->'dept_attendees') AS x(
         department_id text, meeting_no int, username text, attendance text, note text
     )
JOIN LATERAL (
    SELECT m_spec.title, m_spec.scheduled_at
    FROM ds_input i2, jsonb_to_recordset(i2.data->'m4'->'dept_meetings') AS m_spec(
        department_id text, meeting_no int, scheduled_at text, title text
    )
    WHERE m_spec.department_id = x.department_id AND m_spec.meeting_no = x.meeting_no
    LIMIT 1
) ms ON TRUE
JOIN dept_meetings dm ON dm.department_id = x.department_id
                     AND dm.title = ms.title
                     AND dm.scheduled_at = ms.scheduled_at::timestamptz
JOIN ds_user_map u ON u.username = x.username
ON CONFLICT (meeting_id, user_id) DO NOTHING;

-- 7. Persist M4 V31 Student Rewards (from past honors + current HK1 movement awards) & Disciplines (incl. REVOKED)
INSERT INTO student_rewards (
    student_id, academic_year_id, level, title, content, decision_no, decided_at,
    status, proposed_by, decided_by, created_at, updated_at
)
SELECT
    r.student_id, r.academic_year_id, 'TRUONG',
    CASE WHEN r.title = 'HS_XUAT_SAC'
         THEN 'Danh hiệu Học sinh Xuất sắc năm học '||cm.year||'–'||(cm.year+1)
         ELSE 'Danh hiệu Học sinh Giỏi năm học '||cm.year||'–'||(cm.year+1) END,
    'Đạt kết quả học tập và rèn luyện mức Tốt theo Thông tư 22/2021/TT-BGDĐT.',
    'DS-KT-'||cm.year||'-'||st.student_code,
    make_date(cm.year + 1, 5, 29),
    'APPROVED',
    cls.homeroom_teacher_id,
    (SELECT u.id FROM ds_staff p JOIN ds_user_map u USING(username) WHERE p.role = 'hieu_truong'),
    (make_date(cm.year + 1, 5, 29)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
    (make_date(cm.year + 1, 5, 29)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
FROM student_year_results r
JOIN ds_class_map cm ON cm.id = r.class_id
JOIN classes cls ON cls.id = r.class_id
JOIN students st ON st.id = r.student_id
WHERE r.title IN ('HS_XUAT_SAC', 'HS_GIOI')
  AND NOT EXISTS (
      SELECT 1 FROM student_rewards ex
      WHERE ex.student_id = r.student_id AND ex.decision_no = 'DS-KT-'||cm.year||'-'||st.student_code
  )
ORDER BY cm.year, st.student_code;

WITH current_candidates AS (
    SELECT row_number() OVER (ORDER BY st.student_code) AS rn,
           e.student_id, e.academic_year_id, st.student_code, cls.homeroom_teacher_id
    FROM enrollments e
    JOIN ds_class_map cm ON cm.id = e.class_id AND cm.year = 2026
    JOIN classes cls ON cls.id = e.class_id
    JOIN students st ON st.id = e.student_id
    WHERE e.status = 'STUDYING'
)
INSERT INTO student_rewards (
    student_id, academic_year_id, level, title, content, decision_no, decided_at,
    status, proposed_by, decided_by, created_at, updated_at
)
SELECT
    cc.student_id,
    cc.academic_year_id,
    CASE WHEN cc.rn <= 6 THEN 'THANH_PHO' WHEN cc.rn <= 16 THEN 'TRUONG' ELSE 'LOP' END,
    CASE WHEN cc.rn <= 6 THEN 'Giải phong trào Học sinh giỏi cụm chuyên đề cấp Thành phố'
         WHEN cc.rn <= 16 THEN 'Khen thưởng Hội thi Chào mừng Ngày Nhà giáo Việt Nam 20/11'
         ELSE 'Biểu dương Gương người tốt việc tốt tháng 10/2026' END,
    'Tích cực tham gia phong trào thi đua đợt 1 học kỳ I năm học 2026–2027.',
    CASE WHEN cc.rn <= 18 THEN 'DS-KT-2026-'||lpad(cc.rn::text, 3, '0') END,
    CASE WHEN cc.rn <= 18 THEN DATE '2026-11-20' END,
    CASE WHEN cc.rn <= 18 THEN 'APPROVED' ELSE 'PROPOSED' END,
    cc.homeroom_teacher_id,
    CASE WHEN cc.rn <= 18 THEN (SELECT u.id FROM ds_staff p JOIN ds_user_map u USING(username) WHERE p.role = 'hieu_truong') END,
    TIMESTAMPTZ '2026-11-18 09:00:00+07',
    TIMESTAMPTZ '2026-11-20 15:00:00+07'
FROM current_candidates cc
WHERE cc.rn <= 24
  AND NOT EXISTS (
      SELECT 1 FROM student_rewards ex
      WHERE ex.student_id = cc.student_id AND ex.academic_year_id = cc.academic_year_id
  )
ORDER BY cc.rn;

WITH disc_candidates AS (
    SELECT row_number() OVER (ORDER BY st.student_code DESC) AS rn,
           e.student_id, e.academic_year_id, st.student_code, cls.homeroom_teacher_id
    FROM enrollments e
    JOIN ds_class_map cm ON cm.id = e.class_id AND cm.year = 2026
    JOIN classes cls ON cls.id = e.class_id
    JOIN students st ON st.id = e.student_id
    WHERE e.status = 'STUDYING'
      AND NOT EXISTS (SELECT 1 FROM student_rewards sr WHERE sr.student_id = e.student_id)
)
INSERT INTO student_disciplines (
    student_id, academic_year_id, form, reason, decision_no, decided_at,
    status, revoked_at, revoked_by, revoke_reason, proposed_by, decided_by, created_at, updated_at
)
SELECT
    dc.student_id,
    dc.academic_year_id,
    CASE WHEN dc.rn IN (3, 9) THEN 'CANH_CAO' ELSE 'KHIEN_TRACH' END,
    CASE WHEN dc.rn % 2 = 0
         THEN 'Đi học trễ nhiều lần trong tháng và chưa hoàn thành bài tập đúng hạn.'
         ELSE 'Vi phạm nội quy nề nếp trực nhật lớp và quy định đồng phục.' END,
    CASE WHEN dc.rn <= 16 THEN 'DS-KL-2026-'||lpad(dc.rn::text, 3, '0') END,
    CASE WHEN dc.rn <= 16 THEN DATE '2026-10-15' END,
    CASE WHEN dc.rn <= 10 THEN 'ACTIVE' WHEN dc.rn <= 16 THEN 'REVOKED' ELSE 'PROPOSED' END,
    CASE WHEN dc.rn BETWEEN 11 AND 16 THEN DATE '2026-11-22' END,
    CASE WHEN dc.rn BETWEEN 11 AND 16 THEN (SELECT u.id FROM ds_staff p JOIN ds_user_map u USING(username) WHERE p.role = 'hieu_truong') END,
    CASE WHEN dc.rn BETWEEN 11 AND 16 THEN 'Học sinh đã khắc phục tốt khuyết điểm, tích cực rèn luyện trong tháng 11/2026.' END,
    dc.homeroom_teacher_id,
    CASE WHEN dc.rn <= 16 THEN (SELECT u.id FROM ds_staff p JOIN ds_user_map u USING(username) WHERE p.role = 'pho_hieu_truong' AND p.number % 2 = 1 LIMIT 1) END,
    TIMESTAMPTZ '2026-10-14 08:30:00+07',
    TIMESTAMPTZ '2026-11-22 16:00:00+07'
FROM disc_candidates dc
WHERE dc.rn <= 18
  AND NOT EXISTS (
      SELECT 1 FROM student_disciplines ex
      WHERE ex.student_id = dc.student_id AND ex.academic_year_id = dc.academic_year_id
  )
ORDER BY dc.rn;

-- 8. Persist M4 V34 Physical Library (300 titles, 1,000 copies, 562 cards, 48 requests, 420 loans)
INSERT INTO book_titles (
    external_id, isbn, title, authors, publisher, publish_year, category,
    subject_id, grade, shelf_location, cover_url, description
)
SELECT
    x.external_id, x.isbn, x.title, x.authors, x.publisher, x.publish_year::smallint, x.category,
    CASE WHEN EXISTS (SELECT 1 FROM subjects s WHERE s.id = x.subject_id) THEN x.subject_id ELSE NULL END,
    x.grade::smallint, x.shelf_location, x.cover_url, x.description
FROM ds_input, jsonb_to_recordset(data->'m4'->'book_titles') AS x(
    external_id text, isbn text, title text, authors text, publisher text,
    publish_year int, category text, subject_id text, grade int,
    shelf_location text, cover_url text, description text
)
ORDER BY x.external_id
ON CONFLICT (external_id) DO UPDATE SET
    isbn = EXCLUDED.isbn,
    title = EXCLUDED.title,
    authors = EXCLUDED.authors,
    publisher = EXCLUDED.publisher,
    publish_year = EXCLUDED.publish_year,
    category = EXCLUDED.category,
    subject_id = EXCLUDED.subject_id,
    grade = EXCLUDED.grade,
    shelf_location = EXCLUDED.shelf_location,
    cover_url = EXCLUDED.cover_url,
    description = EXCLUDED.description,
    deleted_at = NULL;

CREATE TEMP TABLE ds_title_map ON COMMIT DROP AS
SELECT external_id, id FROM book_titles WHERE external_id LIKE 'DS-BT-%';
CREATE UNIQUE INDEX ON ds_title_map(external_id);

INSERT INTO book_copies (
    title_id, barcode, acquired_at, source, condition, status, retired_at
)
SELECT
    tm.id, x.barcode, x.acquired_at::date, x.source, x.condition, x.status, x.retired_at::timestamptz
FROM ds_input, jsonb_to_recordset(data->'m4'->'book_copies') AS x(
    barcode text, title_ext_id text, acquired_at text, source text,
    condition text, status text, retired_at text
)
JOIN ds_title_map tm ON tm.external_id = x.title_ext_id
ORDER BY x.barcode
ON CONFLICT (barcode) DO UPDATE SET
    condition = EXCLUDED.condition,
    status = EXCLUDED.status,
    retired_at = EXCLUDED.retired_at;

CREATE TEMP TABLE ds_copy_map ON COMMIT DROP AS
SELECT barcode, id FROM book_copies WHERE barcode LIKE 'DS-BC-%';
CREATE UNIQUE INDEX ON ds_copy_map(barcode);

INSERT INTO library_cards (
    card_no, user_id, card_type, status, issued_at, expires_at, locked_at, locked_reason, issued_by
)
SELECT
    x.card_no, u.id, x.card_type, x.status,
    x.issued_at::timestamptz, x.expires_at::timestamptz,
    x.locked_at::timestamptz, x.locked_reason, ib.id
FROM ds_input, jsonb_to_recordset(data->'m4'->'old_cards') AS x(
    card_no text, username text, card_type text, status text,
    issued_at text, expires_at text, locked_at text, locked_reason text, issued_by text
)
JOIN ds_user_map u ON u.username = x.username
JOIN ds_user_map ib ON ib.username = x.issued_by
ORDER BY x.card_no
ON CONFLICT (card_no) DO NOTHING;

INSERT INTO library_cards (
    card_no, user_id, card_type, status, issued_at, expires_at,
    locked_at, locked_reason, replaced_card_id, issued_by
)
SELECT
    x.card_no, u.id, x.card_type, x.status,
    x.issued_at::timestamptz, x.expires_at::timestamptz,
    x.locked_at::timestamptz, x.locked_reason, old_c.id, ib.id
FROM ds_input, jsonb_to_recordset(data->'m4'->'current_cards') AS x(
    card_no text, username text, card_type text, status text,
    issued_at text, expires_at text, locked_at text, locked_reason text,
    replaced_old_card_no text, issued_by text
)
JOIN ds_user_map u ON u.username = x.username
JOIN ds_user_map ib ON ib.username = x.issued_by
LEFT JOIN library_cards old_c ON old_c.card_no = x.replaced_old_card_no
ORDER BY x.card_no
ON CONFLICT (card_no) DO NOTHING;

CREATE TEMP TABLE ds_card_map ON COMMIT DROP AS
SELECT card_no, id FROM library_cards WHERE card_no LIKE 'DS-TV-%';
CREATE UNIQUE INDEX ON ds_card_map(card_no);

CREATE TEMP TABLE ds_req_map (req_no int PRIMARY KEY, id bigint) ON COMMIT DROP;

WITH ins_reqs AS (
    INSERT INTO loan_requests (
        card_id, title_id, requested_at, status, reviewer_id, reviewed_at, notes
    )
    SELECT
        cm.id, tm.id, x.requested_at::timestamptz, x.status, rv.id, x.reviewed_at::timestamptz, x.notes
    FROM ds_input, jsonb_to_recordset(data->'m4'->'loan_requests') AS x(
        req_no int, card_no text, title_ext_id text, requested_at text,
        status text, reviewer text, reviewed_at text, notes text
    )
    JOIN ds_card_map cm ON cm.card_no = x.card_no
    JOIN ds_title_map tm ON tm.external_id = x.title_ext_id
    LEFT JOIN ds_user_map rv ON rv.username = x.reviewer
    WHERE NOT EXISTS (
        SELECT 1 FROM loan_requests ex
        WHERE ex.card_id = cm.id AND ex.title_id = tm.id AND ex.requested_at = x.requested_at::timestamptz
    )
    ORDER BY x.req_no
    RETURNING id, card_id, title_id, requested_at
)
INSERT INTO ds_req_map(req_no, id)
SELECT x.req_no, lr.id
FROM ds_input, jsonb_to_recordset(data->'m4'->'loan_requests') AS x(
    req_no int, card_no text, title_ext_id text, requested_at text
)
JOIN ds_card_map cm ON cm.card_no = x.card_no
JOIN ds_title_map tm ON tm.external_id = x.title_ext_id
JOIN loan_requests lr ON lr.card_id = cm.id AND lr.title_id = tm.id AND lr.requested_at = x.requested_at::timestamptz;

INSERT INTO loans (
    card_id, copy_id, request_id, borrowed_at, due_at, returned_at,
    renew_count, return_condition, late_days, status, handled_by, notes, created_at, updated_at
)
SELECT
    cm.id, cpm.id, rm.id, x.borrowed_at::timestamptz, x.due_at::timestamptz, x.returned_at::timestamptz,
    x.renew_count::smallint, x.return_condition, x.late_days, x.status, hb.id, x.notes,
    x.borrowed_at::timestamptz, COALESCE(x.returned_at::timestamptz, x.borrowed_at::timestamptz)
FROM ds_input, jsonb_to_recordset(data->'m4'->'loans') AS x(
    loan_no int, card_no text, barcode text, req_no int,
    borrowed_at text, due_at text, returned_at text,
    renew_count int, return_condition text, late_days int,
    status text, handled_by text, notes text
)
JOIN ds_card_map cm ON cm.card_no = x.card_no
JOIN ds_copy_map cpm ON cpm.barcode = x.barcode
LEFT JOIN ds_req_map rm ON rm.req_no = x.req_no
JOIN ds_user_map hb ON hb.username = x.handled_by
WHERE NOT EXISTS (
    SELECT 1 FROM loans ex
    WHERE ex.card_id = cm.id AND ex.copy_id = cpm.id AND ex.borrowed_at = x.borrowed_at::timestamptz
)
ORDER BY x.loan_no;

-- 9. Persist M4 V33 Digital Loans (600) & Reading Progress (480)
INSERT INTO lib_digital_loans (user_id, book_id, borrowed_at, due_at, returned_at, status)
SELECT u.id, lb.id, x.borrowed_at::timestamptz, x.due_at::timestamptz, x.returned_at::timestamptz, x.status
FROM ds_input, jsonb_to_recordset(data->'m4'->'digital_loans') AS x(
    loan_ord int, username text, post_id int, borrowed_at text, due_at text, returned_at text, status text
)
JOIN ds_user_map u ON u.username = x.username
JOIN lib_books lb ON lb.post_id = x.post_id
WHERE NOT EXISTS (
    SELECT 1 FROM lib_digital_loans ex
    WHERE ex.user_id = u.id AND ex.book_id = lb.id AND ex.borrowed_at = x.borrowed_at::timestamptz
)
ORDER BY x.loan_ord;

INSERT INTO lib_reading_progress (user_id, book_id, page_index, location, percent, updated_at)
SELECT u.id, lb.id, x.page_index, x.location, x.percent, x.updated_at::timestamptz
FROM ds_input, jsonb_to_recordset(data->'m4'->'reading_progress') AS x(
    username text, post_id int, page_index int, location text, percent numeric(5,2), updated_at text
)
JOIN ds_user_map u ON u.username = x.username
JOIN lib_books lb ON lb.post_id = x.post_id
ON CONFLICT (user_id, book_id) DO UPDATE SET
    page_index = EXCLUDED.page_index,
    location = EXCLUDED.location,
    percent = EXCLUDED.percent,
    updated_at = EXCLUDED.updated_at;

-- 10. Persist M5 V35 Exam Bank (80 teacher questions, 32 exams, Grade 12 assignments, 1,512 attempts)
CREATE TEMP TABLE ds_stage_qb_questions(
    source_ref text PRIMARY KEY, subject_id text, grade smallint, topic text, type text, difficulty text,
    content text, answer_key text, explanation text, owner text, department_id text, status text,
    reviewer text, reviewed_at timestamptz, review_notes text
) ON COMMIT DROP;
CREATE TEMP TABLE ds_stage_qb_options(
    source_ref text, ordinal smallint, label text, content text, is_correct boolean
) ON COMMIT DROP;
CREATE TEMP TABLE ds_stage_qb_exams(
    external_code text PRIMARY KEY, title text, description text, subject_id text, grade smallint,
    exam_type text, duration_min int, total_points numeric(5,2), visibility text, status text,
    generator_seed bigint, owner text, department_id text, reviewer text, reviewed_at timestamptz,
    review_notes text, created_at timestamptz
) ON COMMIT DROP;
CREATE TEMP TABLE ds_stage_qb_exam_questions(
    external_code text, q_source text, q_source_ref text, ordinal smallint, points numeric(5,2)
) ON COMMIT DROP;
CREATE TEMP TABLE ds_stage_qb_assignments(
    external_code text, class_name text, open_at timestamptz, close_at timestamptz,
    max_attempts smallint, assigned_by text
) ON COMMIT DROP;
CREATE TEMP TABLE ds_stage_qb_attempts(
    seq int PRIMARY KEY, external_code text, class_name text, student text, attempt_no smallint,
    started_at timestamptz, expires_at timestamptz, submitted_at timestamptz, shuffle_seed bigint,
    auto_score numeric(5,2), manual_score numeric(5,2), final_score numeric(5,2), status text
) ON COMMIT DROP;
CREATE TEMP TABLE ds_stage_qb_answers(
    att_seq int, q_source text, q_source_ref text, answer text, is_correct boolean,
    score numeric(5,2), teacher_comment text, graded_by text, graded_at timestamptz
) ON COMMIT DROP;

{{m5_copy}}

INSERT INTO qb_questions (
    subject_id, grade, topic, type, difficulty, content, answer_key, explanation,
    source, source_ref, owner_id, department_id, status, reviewer_id, reviewed_at, review_notes,
    created_at, updated_at
)
SELECT
    sq.subject_id, sq.grade, sq.topic, sq.type, sq.difficulty, sq.content, sq.answer_key, sq.explanation,
    'TEACHER', sq.source_ref, ou.id, sq.department_id, sq.status, ru.id, sq.reviewed_at, sq.review_notes,
    TIMESTAMPTZ '2026-10-10 08:00:00+07', COALESCE(sq.reviewed_at, TIMESTAMPTZ '2026-10-10 08:00:00+07')
FROM ds_stage_qb_questions sq
JOIN ds_user_map ou ON ou.username = sq.owner
LEFT JOIN ds_user_map ru ON ru.username = sq.reviewer
ORDER BY sq.source_ref
ON CONFLICT (source, source_ref) WHERE source_ref IS NOT NULL
DO UPDATE SET
    subject_id = EXCLUDED.subject_id,
    grade = EXCLUDED.grade,
    topic = EXCLUDED.topic,
    type = EXCLUDED.type,
    difficulty = EXCLUDED.difficulty,
    content = EXCLUDED.content,
    answer_key = EXCLUDED.answer_key,
    explanation = EXCLUDED.explanation,
    owner_id = EXCLUDED.owner_id,
    department_id = EXCLUDED.department_id,
    status = EXCLUDED.status,
    reviewer_id = EXCLUDED.reviewer_id,
    reviewed_at = EXCLUDED.reviewed_at,
    review_notes = EXCLUDED.review_notes,
    deleted_at = NULL;

DELETE FROM qb_options o
USING qb_questions q, ds_stage_qb_questions sq
WHERE o.question_id = q.id AND q.source = 'TEACHER' AND q.source_ref = sq.source_ref;

INSERT INTO qb_options (question_id, ordinal, label, content, is_correct)
SELECT q.id, so.ordinal, so.label, so.content, so.is_correct
FROM ds_stage_qb_options so
JOIN qb_questions q ON q.source = 'TEACHER' AND q.source_ref = so.source_ref
ORDER BY q.id, so.ordinal;

INSERT INTO qb_exams (
    external_code, title, description, subject_id, grade, term_id, exam_type, duration_min,
    total_points, visibility, status, generator_seed, owner_id, department_id,
    reviewer_id, reviewed_at, review_notes, created_at, updated_at
)
SELECT
    se.external_code, se.title, se.description, se.subject_id, se.grade, tm.id,
    se.exam_type, se.duration_min, se.total_points, se.visibility, se.status,
    se.generator_seed, ou.id, se.department_id, ru.id, se.reviewed_at, se.review_notes,
    se.created_at, COALESCE(se.reviewed_at, se.created_at)
FROM ds_stage_qb_exams se
JOIN ds_term_map tm ON tm.y = 2026 AND tm.term_number = 1
JOIN ds_user_map ou ON ou.username = se.owner
LEFT JOIN ds_user_map ru ON ru.username = se.reviewer
ORDER BY se.external_code
ON CONFLICT (external_code) DO UPDATE SET
    title = EXCLUDED.title,
    description = EXCLUDED.description,
    subject_id = EXCLUDED.subject_id,
    grade = EXCLUDED.grade,
    term_id = EXCLUDED.term_id,
    exam_type = EXCLUDED.exam_type,
    duration_min = EXCLUDED.duration_min,
    total_points = EXCLUDED.total_points,
    visibility = EXCLUDED.visibility,
    status = EXCLUDED.status,
    generator_seed = EXCLUDED.generator_seed,
    owner_id = EXCLUDED.owner_id,
    department_id = EXCLUDED.department_id,
    reviewer_id = EXCLUDED.reviewer_id,
    reviewed_at = EXCLUDED.reviewed_at,
    review_notes = EXCLUDED.review_notes,
    deleted_at = NULL;

CREATE TEMP TABLE ds_exam_map ON COMMIT DROP AS
SELECT external_code, id FROM qb_exams WHERE external_code LIKE 'DS-EXAM-%';
CREATE UNIQUE INDEX ON ds_exam_map(external_code);

DELETE FROM qb_exam_questions WHERE exam_id IN (SELECT id FROM ds_exam_map);

INSERT INTO qb_exam_questions (exam_id, question_id, ordinal, points)
SELECT em.id, q.id, seq_q.ordinal, seq_q.points
FROM ds_stage_qb_exam_questions seq_q
JOIN ds_exam_map em ON em.external_code = seq_q.external_code
JOIN qb_questions q ON q.source = seq_q.q_source AND q.source_ref = seq_q.q_source_ref
ORDER BY em.id, seq_q.ordinal;

INSERT INTO qb_exam_assignments (
    exam_id, class_id, open_at, close_at, max_attempts, shuffle_questions, shuffle_options, assigned_by, created_at
)
SELECT
    em.id, cm.id, sa.open_at, sa.close_at, sa.max_attempts, TRUE, TRUE, au.id, sa.open_at - interval '1 day'
FROM ds_stage_qb_assignments sa
JOIN ds_exam_map em ON em.external_code = sa.external_code
JOIN ds_class_map cm ON cm.year = 2026 AND cm.name = sa.class_name
JOIN ds_user_map au ON au.username = sa.assigned_by
ORDER BY em.id, cm.id
ON CONFLICT (exam_id, class_id) DO UPDATE SET
    open_at = EXCLUDED.open_at,
    close_at = EXCLUDED.close_at,
    max_attempts = EXCLUDED.max_attempts,
    assigned_by = EXCLUDED.assigned_by;

INSERT INTO qb_attempts (
    exam_id, assignment_id, student_id, attempt_no, started_at, expires_at, submitted_at,
    shuffle_seed, auto_score, manual_score, final_score, status
)
SELECT
    em.id, asg.id, stu.id, satt.attempt_no, satt.started_at, satt.expires_at, satt.submitted_at,
    satt.shuffle_seed, satt.auto_score, satt.manual_score, satt.final_score, satt.status
FROM ds_stage_qb_attempts satt
JOIN ds_exam_map em ON em.external_code = satt.external_code
JOIN ds_class_map cm ON cm.year = 2026 AND cm.name = satt.class_name
JOIN qb_exam_assignments asg ON asg.exam_id = em.id AND asg.class_id = cm.id
JOIN ds_user_map stu ON stu.username = satt.student
ORDER BY satt.seq
ON CONFLICT (exam_id, student_id, attempt_no) DO NOTHING;

CREATE TEMP TABLE ds_attempt_map ON COMMIT DROP AS
SELECT satt.seq, att.id
FROM ds_stage_qb_attempts satt
JOIN ds_exam_map em ON em.external_code = satt.external_code
JOIN ds_user_map stu ON stu.username = satt.student
JOIN qb_attempts att ON att.exam_id = em.id AND att.student_id = stu.id AND att.attempt_no = satt.attempt_no;
CREATE UNIQUE INDEX ON ds_attempt_map(seq);

INSERT INTO qb_attempt_answers (
    attempt_id, question_id, answer, is_correct, score, teacher_comment, graded_by, graded_at
)
SELECT
    am.id, q.id, sans.answer, sans.is_correct, sans.score, sans.teacher_comment, gu.id, sans.graded_at
FROM ds_stage_qb_answers sans
JOIN ds_attempt_map am ON am.seq = sans.att_seq
JOIN qb_questions q ON q.source = sans.q_source AND q.source_ref = sans.q_source_ref
LEFT JOIN ds_user_map gu ON gu.username = sans.graded_by
ON CONFLICT (attempt_id, question_id) DO NOTHING;

-- 11A. Persist M8 V36 PPCT (linked to lib_textbooks thong-nhat), 13 Lesson Log Weeks, Lesson Logs, Period Absences & Unlock Requests
INSERT INTO curriculum_lessons (subject_id, grade, term_number, lesson_no, chapter_title, lesson_title, notes)
SELECT
    s.id,
    g.grade::smallint,
    t.term_no::smallint,
    n.seq::smallint,
    LEFT(
        'Chủ đề ' || (((n.seq - 1) / 6) + 1) || ' — '
        || COALESCE(tb.title, s.name || ' ' || g.grade),
        200
    ),
    LEFT(
        'Tiết ' || n.seq || ': ' || COALESCE(tb.title, s.name || ' lớp ' || g.grade)
        || ' — Bài ' || (((n.seq - 1) % 6) + 1)
        || ' (minh họa — cần tổ chuyên môn cập nhật PPCT)',
        300
    ),
    CASE
        WHEN tb.title IS NOT NULL THEN LEFT('Theo đầu sách thư viện: ' || tb.title || ' (' || tb.publisher || ') — minh họa, cần tổ chuyên môn cập nhật PPCT.', 500)
        ELSE 'Tên bài minh họa — cần tổ chuyên môn cập nhật PPCT.'
    END
FROM subjects s
CROSS JOIN (VALUES (10), (11), (12)) AS g(grade)
CROSS JOIN (VALUES (1), (2)) AS t(term_no)
LEFT JOIN LATERAL (
    SELECT lt.title, lt.publisher
    FROM lib_textbooks lt
    WHERE lt.subject_id = s.id
      AND lt.grade = g.grade
      AND lt.series = 'thong-nhat'
    ORDER BY lt.ordinal ASC, lt.id ASC
    LIMIT 1
) tb ON TRUE
CROSS JOIN LATERAL generate_series(1, GREATEST(18, COALESCE(s.periods_per_week, 2) * 18)) AS n(seq)
WHERE s.id <> 'CHUYEN_DE'
ON CONFLICT (subject_id, grade, term_number, lesson_no) DO UPDATE SET
    chapter_title = EXCLUDED.chapter_title,
    lesson_title = EXCLUDED.lesson_title,
    notes = EXCLUDED.notes
WHERE curriculum_lessons.chapter_title IS DISTINCT FROM EXCLUDED.chapter_title
   OR curriculum_lessons.lesson_title IS DISTINCT FROM EXCLUDED.lesson_title
   OR curriculum_lessons.notes IS DISTINCT FROM EXCLUDED.notes;

CREATE TEMP TABLE m8_target_classes ON COMMIT DROP AS
SELECT
    (row_number() OVER (ORDER BY c.name COLLATE "C") - 1)::int AS cls_idx,
    c.id AS class_id,
    c.name AS class_name,
    c.grade_level,
    c.session AS class_session,
    c.room_id,
    c.academic_year_id,
    t.id AS term_id
FROM classes c
JOIN academic_years ay ON ay.id = c.academic_year_id
JOIN terms t ON t.academic_year_id = ay.id AND t.term_number = 1
WHERE extract(year FROM ay.start_date)::int = 2026
  AND c.room_number ~ '^DS-R(0[1-9]|1[0-2])$'
  AND c.name ~ '^(10|11|12)A[1-4]$';
CREATE UNIQUE INDEX ON m8_target_classes(class_id);

-- 13 ISO weeks per class (156 rows): Week 1 = Sat 2026-09-05; Weeks 2..13 = 2026-09-07..2026-11-28
INSERT INTO lesson_log_weeks (
    class_id, term_id, week_number, week_start, week_end, status,
    homeroom_note, approved_by, approved_at, review_notes,
    reopened_by, reopened_at, reopen_reason, version
)
SELECT
    tc.class_id,
    tc.term_id,
    w.wk::smallint,
    CASE WHEN w.wk = 1 THEN DATE '2026-09-05' ELSE DATE '2026-09-07' + ((w.wk - 2) * 7) END,
    CASE WHEN w.wk = 1 THEN DATE '2026-09-05' ELSE DATE '2026-09-07' + ((w.wk - 2) * 7) + 5 END,
    CASE WHEN w.wk <= 11 THEN 'APPROVED' ELSE 'OPEN' END,
    CASE
        WHEN w.wk <= 12 THEN 'Sĩ số và nề nếp học tập lớp ' || tc.class_name || ' tuần ' || w.wk || ' ổn định, thực hiện nghiêm nội quy.'
        ELSE NULL
    END,
    CASE WHEN w.wk <= 11 THEN (
        SELECT u.id
        FROM users u
        JOIN staff_profiles sp ON sp.user_id = u.id
        WHERE sp.staff_code LIKE 'DS-CB-%' AND sp.position = 'PHO_HIEU_TRUONG'
        ORDER BY u.username COLLATE "C"
        LIMIT 1
    ) END,
    CASE WHEN w.wk <= 11 THEN (
        ((CASE WHEN w.wk = 1 THEN DATE '2026-09-05' ELSE DATE '2026-09-07' + ((w.wk - 2) * 7) + 5 END + 2)::timestamp + time '09:00')
        AT TIME ZONE 'Asia/Ho_Chi_Minh'
    ) END,
    CASE WHEN w.wk <= 11 THEN 'Đủ chữ ký giáo viên bộ môn và nhận xét nề nếp tuần ' || w.wk || '.' END,
    NULL,
    NULL,
    NULL,
    CASE WHEN w.wk <= 11 THEN 1 ELSE 0 END
FROM m8_target_classes tc
CROSS JOIN generate_series(1, 13) AS w(wk)
ORDER BY tc.class_name COLLATE "C", w.wk
ON CONFLICT (class_id, term_id, week_number) DO UPDATE SET
    week_start = EXCLUDED.week_start,
    week_end = EXCLUDED.week_end,
    status = EXCLUDED.status,
    homeroom_note = EXCLUDED.homeroom_note,
    approved_by = EXCLUDED.approved_by,
    approved_at = EXCLUDED.approved_at,
    review_notes = EXCLUDED.review_notes,
    reopened_by = NULL,
    reopened_at = NULL,
    reopen_reason = NULL,
    version = EXCLUDED.version;

CREATE TEMP TABLE m8_stage_logs (
    term_id bigint NOT NULL,
    class_id bigint NOT NULL,
    class_name varchar(32) NOT NULL,
    grade_level int NOT NULL,
    week_id bigint NOT NULL,
    week_number smallint NOT NULL,
    week_start date NOT NULL,
    lesson_date date NOT NULL,
    day_of_week smallint NOT NULL,
    session varchar(10) NOT NULL,
    period_no smallint NOT NULL,
    timetable_entry_id bigint,
    subject_id varchar(32) NOT NULL,
    kind varchar(12) NOT NULL,
    lesson_mode varchar(16) NOT NULL,
    scheduled_teacher_id bigint,
    actual_teacher_id bigint,
    room_id bigint,
    substitute_reason varchar(500),
    status varchar(16) NOT NULL,
    PRIMARY KEY (class_id, lesson_date, session, period_no)
) ON COMMIT DROP;

-- Base 4,235 regular slots (59 on Sat 2026-09-05 + 12 full weeks * 12 classes * 29 periods = 4,176)
INSERT INTO m8_stage_logs (
    term_id, class_id, class_name, grade_level, week_id, week_number, week_start,
    lesson_date, day_of_week, session, period_no, timetable_entry_id, subject_id,
    kind, lesson_mode, scheduled_teacher_id, actual_teacher_id, room_id,
    substitute_reason, status
)
SELECT
    tc.term_id,
    tc.class_id,
    tc.class_name,
    tc.grade_level,
    w.id,
    w.week_number,
    w.week_start,
    (date_trunc('week', w.week_start)::date + (te.day_of_week - 1)),
    te.day_of_week,
    te.session,
    te.period_no,
    te.id,
    te.subject_id,
    te.kind,
    'REGULAR',
    te.teacher_id,
    te.teacher_id,
    te.room_id,
    NULL,
    'SIGNED'
FROM m8_target_classes tc
JOIN lesson_log_weeks w ON w.class_id = tc.class_id AND w.term_id = tc.term_id AND w.week_number BETWEEN 1 AND 13
JOIN timetable_versions tv ON tv.term_id = tc.term_id AND tv.name = 'DS-TKB-HK1-2026' AND tv.status = 'PUBLISHED'
JOIN timetable_entries te ON te.version_id = tv.id AND te.class_id = tc.class_id
WHERE (date_trunc('week', w.week_start)::date + (te.day_of_week - 1)) BETWEEN w.week_start AND w.week_end;

-- Add 12 deterministic MAKEUP slots in free period 5 (1 per class across Weeks 3..12, 12 distinct dates)
INSERT INTO m8_stage_logs (
    term_id, class_id, class_name, grade_level, week_id, week_number, week_start,
    lesson_date, day_of_week, session, period_no, timetable_entry_id, subject_id,
    kind, lesson_mode, scheduled_teacher_id, actual_teacher_id, room_id,
    substitute_reason, status
)
SELECT
    mk.term_id,
    mk.class_id,
    mk.class_name,
    mk.grade_level,
    mk.week_id,
    mk.week_number,
    mk.week_start,
    mk.lesson_date,
    mk.day_of_week,
    mk.session,
    5::smallint,
    NULL,
    mk.subject_id,
    'LESSON',
    'MAKEUP',
    NULL,
    mk.teacher_id,
    mk.room_id,
    'Dạy bù tiết nghỉ công tác chuyên môn theo kế hoạch tổ bộ môn',
    'SIGNED'
FROM m8_target_classes tc
CROSS JOIN LATERAL (
    SELECT
        tc.term_id,
        tc.class_id,
        tc.class_name,
        tc.grade_level,
        w.id AS week_id,
        w.week_number,
        w.week_start,
        (w.week_start + (d.dow - 1)) AS lesson_date,
        d.dow::smallint AS day_of_week,
        sess.session,
        ta.subject_id,
        ta.teacher_id,
        tc.room_id
    FROM lesson_log_weeks w
    CROSS JOIN generate_series(1, 5) AS d(dow)
    CROSS JOIN (VALUES ('MORNING'), ('AFTERNOON')) AS sess(session)
    JOIN teaching_assignments ta
      ON ta.class_id = tc.class_id
     AND ta.term_id = tc.term_id
     AND ta.subject_id NOT IN ('CHUYEN_DE', 'HDTN_HN')
    WHERE w.class_id = tc.class_id
      AND w.term_id = tc.term_id
      AND w.week_number = (3 + (tc.cls_idx % 10))
      AND ((tc.cls_idx < 10 AND d.dow IN (1, 2, 3)) OR (tc.cls_idx >= 10 AND d.dow IN (4, 5)))
      AND NOT EXISTS (
          SELECT 1 FROM m8_stage_logs sl
          WHERE sl.lesson_date = (w.week_start + (d.dow - 1))
            AND sl.session = sess.session
            AND sl.period_no = 5
            AND (sl.class_id = tc.class_id OR sl.actual_teacher_id = ta.teacher_id OR sl.room_id = tc.room_id)
      )
      AND NOT EXISTS (
          SELECT 1 FROM teacher_unavailability tu
          WHERE tu.term_id = tc.term_id
            AND tu.teacher_id = ta.teacher_id
            AND tu.day_of_week = d.dow
            AND tu.session = sess.session
            AND tu.period_no = 5
      )
    ORDER BY
        (sess.session = tc.class_session) DESC,
        md5('M8-MAKEUP:' || tc.class_name || ':' || d.dow::text || ':' || sess.session || ':' || ta.subject_id) COLLATE "C"
    LIMIT 1
) mk;

-- Mark 16 deterministic PENDING unrecorded slots in Week 13 (12 on Sat 28/11 + 4 on Fri 27/11)
WITH pending_sat AS (
    SELECT class_id, lesson_date, session, period_no
    FROM (
        SELECT
            sl.class_id, sl.lesson_date, sl.session, sl.period_no,
            row_number() OVER (
                PARTITION BY sl.class_id
                ORDER BY (sl.period_no = 4) DESC,
                         md5('M8-PEND28:' || sl.class_name || ':' || sl.session || ':' || sl.period_no::text) COLLATE "C"
            ) AS rn
        FROM m8_stage_logs sl
        WHERE sl.lesson_date = DATE '2026-11-28'
          AND sl.kind = 'LESSON'
          AND sl.lesson_mode = 'REGULAR'
    ) x
    WHERE x.rn = 1
),
pending_fri AS (
    SELECT class_id, lesson_date, session, period_no
    FROM (
        SELECT
            sl.class_id, sl.lesson_date, sl.session, sl.period_no,
            row_number() OVER (
                ORDER BY (sl.period_no >= 4) DESC,
                         md5('M8-PEND27:' || sl.class_name || ':' || sl.session || ':' || sl.period_no::text) COLLATE "C"
            ) AS rn
        FROM m8_stage_logs sl
        WHERE sl.lesson_date = DATE '2026-11-27'
          AND sl.kind = 'LESSON'
          AND sl.lesson_mode = 'REGULAR'
    ) x
    WHERE x.rn <= 4
),
all_pending AS (
    SELECT * FROM pending_sat
    UNION ALL
    SELECT * FROM pending_fri
)
UPDATE m8_stage_logs sl
SET status = 'PENDING'
FROM all_pending ap
WHERE sl.class_id = ap.class_id
  AND sl.lesson_date = ap.lesson_date
  AND sl.session = ap.session
  AND sl.period_no = ap.period_no;

-- Mark 12 deterministic RECORDED (recorded, unsigned) slots in Week 13 (2026-11-27..28, 1 per class)
WITH recorded_pick AS (
    SELECT class_id, lesson_date, session, period_no
    FROM (
        SELECT
            sl.class_id, sl.lesson_date, sl.session, sl.period_no,
            row_number() OVER (
                PARTITION BY sl.class_id
                ORDER BY (sl.lesson_date = DATE '2026-11-28') DESC,
                         (sl.period_no = 3) DESC,
                         md5('M8-REC13:' || sl.class_name || ':' || sl.lesson_date::text || ':' || sl.session || ':' || sl.period_no::text) COLLATE "C"
            ) AS rn
        FROM m8_stage_logs sl
        WHERE sl.week_number = 13
          AND sl.lesson_date IN (DATE '2026-11-27', DATE '2026-11-28')
          AND sl.kind = 'LESSON'
          AND sl.lesson_mode = 'REGULAR'
          AND sl.status = 'SIGNED'
    ) x
    WHERE x.rn = 1
)
UPDATE m8_stage_logs sl
SET status = 'RECORDED'
FROM recorded_pick rp
WHERE sl.class_id = rp.class_id
  AND sl.lesson_date = rp.lesson_date
  AND sl.session = rp.session
  AND sl.period_no = rp.period_no;

-- Assign 36 deterministic SUBSTITUTE slots (3 unique time-slots per week across Weeks 2..13) to free same-dept teachers
WITH sub_candidates AS (
    SELECT DISTINCT ON (sl.week_number, sl.lesson_date, sl.session, sl.period_no)
        sl.week_number,
        sl.class_id,
        sl.class_name,
        sl.lesson_date,
        sl.session,
        sl.period_no,
        cand.sub_teacher_id,
        cand.sub_username
    FROM m8_stage_logs sl
    JOIN staff_profiles sched_sp ON sched_sp.user_id = sl.scheduled_teacher_id
    JOIN LATERAL (
        SELECT sp.user_id AS sub_teacher_id, u.username AS sub_username
        FROM staff_profiles sp
        JOIN users u ON u.id = sp.user_id
        WHERE sp.staff_code LIKE 'DS-CB-%'
          AND sp.main_subject_id IS NOT NULL
          AND sp.department_id = sched_sp.department_id
          AND sp.user_id <> sl.scheduled_teacher_id
          AND NOT EXISTS (
              SELECT 1 FROM m8_stage_logs busy
              WHERE busy.lesson_date = sl.lesson_date
                AND busy.session = sl.session
                AND busy.period_no = sl.period_no
                AND (busy.actual_teacher_id = sp.user_id OR busy.scheduled_teacher_id = sp.user_id)
          )
          AND NOT EXISTS (
              SELECT 1 FROM teacher_unavailability tu
              WHERE tu.term_id = sl.term_id
                AND tu.teacher_id = sp.user_id
                AND tu.day_of_week = sl.day_of_week
                AND tu.session = sl.session
                AND tu.period_no = sl.period_no
          )
        ORDER BY
            (sp.main_subject_id = sl.subject_id) DESC,
            md5('M8-SUB-TEA:' || sl.class_name || ':' || sl.lesson_date::text || ':' || u.username) COLLATE "C"
        LIMIT 1
    ) cand ON TRUE
    WHERE sl.week_number BETWEEN 2 AND 13
      AND sl.kind = 'LESSON'
      AND sl.lesson_mode = 'REGULAR'
      AND sl.status = 'SIGNED'
      AND sl.subject_id <> 'CHUYEN_DE'
      AND sl.lesson_date < DATE '2026-11-27'
    ORDER BY
        sl.week_number,
        sl.lesson_date,
        sl.session,
        sl.period_no,
        md5('M8-SUB-CLS:' || sl.class_name || ':' || sl.lesson_date::text || ':' || sl.period_no::text) COLLATE "C"
),
chosen_subs AS (
    SELECT *
    FROM (
        SELECT
            sc.*,
            row_number() OVER (
                PARTITION BY sc.week_number
                ORDER BY md5('M8-SUB-PICK:' || sc.lesson_date::text || ':' || sc.session || ':' || sc.period_no::text) COLLATE "C"
            ) AS wk_rn
        FROM sub_candidates sc
    ) ranked
    WHERE ranked.wk_rn <= 3
)
UPDATE m8_stage_logs sl
SET lesson_mode = 'SUBSTITUTE',
    actual_teacher_id = cs.sub_teacher_id,
    substitute_reason = CASE (cs.wk_rn % 3)
        WHEN 1 THEN 'GV đi công tác coi thi / bồi dưỡng chuyên môn cụm trường'
        WHEN 2 THEN 'GV nghỉ phép việc gia đình có đơn được Ban Giám hiệu duyệt'
        ELSE 'GV tham gia hội thảo chuyên đề cấp Thành phố'
    END
FROM chosen_subs cs
WHERE sl.class_id = cs.class_id
  AND sl.lesson_date = cs.lesson_date
  AND sl.session = cs.session
  AND sl.period_no = cs.period_no;

-- Remove stale lesson_logs rows of target classes if re-running without --reset, then upsert all 4,247 rows
DELETE FROM lesson_logs ll
USING m8_target_classes tc
WHERE ll.class_id = tc.class_id
  AND NOT EXISTS (
      SELECT 1 FROM m8_stage_logs sl
      WHERE sl.class_id = ll.class_id
        AND sl.lesson_date = ll.lesson_date
        AND sl.session = ll.session
        AND sl.period_no = ll.period_no
  );

WITH numbered_logs AS (
    SELECT
        sl.*,
        row_number() OVER (
            PARTITION BY sl.class_id, sl.subject_id
            ORDER BY sl.lesson_date, CASE sl.session WHEN 'MORNING' THEN 1 ELSE 2 END, sl.period_no
        )::smallint AS ppct_no,
        (('x0' || substr(md5('M8-RATE:' || sl.class_name || ':' || sl.lesson_date::text || ':' || sl.session || ':' || sl.period_no::text), 1, 5))::bit(24)::int % 200) AS rate_bucket
    FROM m8_stage_logs sl
),
enriched_logs AS (
    SELECT
        nl.*,
        CASE
            WHEN nl.kind = 'SALUTE' THEN 'HĐTN - Sinh hoạt dưới cờ tuần ' || nl.week_number || ': Chủ điểm thanh niên học đường'
            WHEN nl.kind = 'HOMEROOM' THEN 'HĐTN - Sinh hoạt lớp tuần ' || nl.week_number || ': Sơ kết thi đua & phương hướng tuần tới'
            WHEN nl.subject_id = 'CHUYEN_DE' THEN 'Chuyên đề học tập lớp ' || nl.class_name || ' — Tiết ' || nl.ppct_no
            ELSE COALESCE(cl.lesson_title, 'Tiết ' || nl.ppct_no || ': ' || s.name || ' lớp ' || nl.grade_level)
        END AS resolved_title,
        CASE
            WHEN nl.kind = 'SALUTE' THEN 'Hệ thống âm thanh, cờ Tổ quốc, tài liệu sinh hoạt dưới cờ'
            WHEN nl.kind = 'HOMEROOM' THEN 'Sổ đầu bài điện tử, bảng tổng hợp thi đua tuần'
            WHEN nl.subject_id = 'TIN_HOC' THEN 'Phòng máy tính, máy chiếu, học liệu thực hành'
            WHEN nl.subject_id IN ('LY', 'HOA', 'SINH') THEN 'Máy chiếu, phiếu học tập, bộ học liệu trực quan KHTN'
            WHEN nl.subject_id IN ('THE_DUC', 'QPAN') THEN 'Còi, đồng hồ bấm giờ, dụng cụ tập luyện sân bãi'
            ELSE 'SGK, kế hoạch bài dạy, máy chiếu, phiếu học tập'
        END AS resolved_aids,
        CASE
            WHEN nl.status = 'PENDING' THEN NULL
            WHEN nl.rate_bucket < 164 THEN 'A'
            WHEN nl.rate_bucket < 194 THEN 'B'
            WHEN nl.rate_bucket < 199 THEN 'C'
            ELSE 'D'
        END AS resolved_rating,
        ((nl.week_start::timestamp + time '06:30') AT TIME ZONE 'Asia/Ho_Chi_Minh') AS created_ts,
        CASE
            WHEN nl.status = 'RECORDED' THEN ((nl.lesson_date + tp.end_time) AT TIME ZONE 'Asia/Ho_Chi_Minh')
            WHEN nl.status = 'SIGNED' THEN ((nl.lesson_date + tp.end_time) AT TIME ZONE 'Asia/Ho_Chi_Minh') + interval '2 minutes'
            ELSE NULL
        END AS action_ts
    FROM numbered_logs nl
    JOIN subjects s ON s.id = nl.subject_id
    JOIN timetable_periods tp ON tp.session = nl.session AND tp.period_no = nl.period_no
    LEFT JOIN curriculum_lessons cl
      ON cl.subject_id = nl.subject_id
     AND cl.grade = nl.grade_level
     AND cl.term_number = 1
     AND cl.lesson_no = nl.ppct_no
)
INSERT INTO lesson_logs (
    term_id, class_id, week_id, lesson_date, day_of_week, session, period_no,
    timetable_entry_id, subject_id, kind, lesson_mode, scheduled_teacher_id,
    actual_teacher_id, room_id, ppct_lesson_no, planned_title, teaching_aids,
    lesson_title, comment, rating, absent_count, substitute_reason,
    status, signed_by, signed_at, version, created_at, updated_at
)
SELECT
    el.term_id,
    el.class_id,
    el.week_id,
    el.lesson_date,
    el.day_of_week,
    el.session,
    el.period_no,
    el.timetable_entry_id,
    el.subject_id,
    el.kind,
    el.lesson_mode,
    el.scheduled_teacher_id,
    el.actual_teacher_id,
    el.room_id,
    el.ppct_no,
    el.resolved_title,
    el.resolved_aids,
    CASE WHEN el.status IN ('RECORDED', 'SIGNED') THEN el.resolved_title ELSE NULL END,
    CASE
        WHEN el.status = 'PENDING' THEN NULL
        WHEN el.resolved_rating = 'A' THEN (
            CASE (el.rate_bucket % 3)
                WHEN 0 THEN 'Lớp học tập nghiêm túc, hăng hái phát biểu xây dựng bài.'
                WHEN 1 THEN 'Học sinh chuẩn bị bài chu đáo, nắm vững kiến thức trọng tâm.'
                ELSE 'Tập thể lớp tích cực thảo luận nhóm, hoàn thành tốt bài luyện tập.'
            END
        )
        WHEN el.resolved_rating = 'B' THEN 'Đa số học sinh chú ý nghe giảng, cần chủ động hơn ở phần vận dụng.'
        WHEN el.resolved_rating = 'C' THEN 'Đầu giờ lớp còn ồn, giáo viên đã nhắc nhở ổn định trật tự.'
        ELSE 'Một số học sinh chưa chuẩn bị bài cũ, cần chấn chỉnh nề nếp học tập.'
    END,
    el.resolved_rating,
    0,
    el.substitute_reason,
    el.status,
    CASE WHEN el.status = 'SIGNED' THEN el.actual_teacher_id ELSE NULL END,
    CASE WHEN el.status = 'SIGNED' THEN el.action_ts ELSE NULL END,
    CASE WHEN el.status = 'SIGNED' THEN 1 ELSE 0 END,
    el.created_ts,
    COALESCE(el.action_ts, el.created_ts)
FROM enriched_logs el
ORDER BY el.class_name COLLATE "C", el.lesson_date, el.session, el.period_no
ON CONFLICT (class_id, lesson_date, session, period_no) DO UPDATE SET
    term_id = EXCLUDED.term_id,
    week_id = EXCLUDED.week_id,
    day_of_week = EXCLUDED.day_of_week,
    timetable_entry_id = EXCLUDED.timetable_entry_id,
    subject_id = EXCLUDED.subject_id,
    kind = EXCLUDED.kind,
    lesson_mode = EXCLUDED.lesson_mode,
    scheduled_teacher_id = EXCLUDED.scheduled_teacher_id,
    actual_teacher_id = EXCLUDED.actual_teacher_id,
    room_id = EXCLUDED.room_id,
    ppct_lesson_no = EXCLUDED.ppct_lesson_no,
    planned_title = EXCLUDED.planned_title,
    teaching_aids = EXCLUDED.teaching_aids,
    lesson_title = EXCLUDED.lesson_title,
    comment = EXCLUDED.comment,
    rating = EXCLUDED.rating,
    absent_count = 0,
    substitute_reason = EXCLUDED.substitute_reason,
    status = EXCLUDED.status,
    signed_by = EXCLUDED.signed_by,
    signed_at = EXCLUDED.signed_at,
    version = EXCLUDED.version,
    created_at = EXCLUDED.created_at,
    updated_at = EXCLUDED.updated_at;

-- Populate lesson_log_absences + lesson_log_synced_session_absences (NEVER modify attendance_sessions / attendance_records)
DELETE FROM lesson_log_absences lla
USING lesson_logs ll, m8_target_classes tc
WHERE lla.lesson_log_id = ll.id AND ll.class_id = tc.class_id;

DELETE FROM lesson_log_synced_session_absences sa
USING attendance_sessions ats, m8_target_classes tc
WHERE sa.session_id = ats.id AND ats.class_id = tc.class_id;

INSERT INTO lesson_log_absences (lesson_log_id, student_id, absence_status, reason)
SELECT
    ll.id,
    ar.student_id,
    ar.status,
    LEFT(ar.reason, 500)
FROM lesson_logs ll
JOIN m8_target_classes tc ON tc.class_id = ll.class_id
JOIN attendance_sessions ats
  ON ats.class_id = ll.class_id
 AND ats.session_date = ll.lesson_date
 AND ats.session_type = ll.session
JOIN attendance_records ar
  ON ar.session_id = ats.id
 AND ar.status IN ('EXCUSED_ABSENCE', 'UNEXCUSED_ABSENCE')
WHERE ll.status <> 'PENDING'
ORDER BY ll.id, ar.student_id
ON CONFLICT (lesson_log_id, student_id) DO UPDATE SET
    absence_status = EXCLUDED.absence_status,
    reason = EXCLUDED.reason;

INSERT INTO lesson_log_synced_session_absences (session_id, student_id, synced_at)
SELECT DISTINCT
    ats.id,
    ar.student_id,
    ((ats.session_date::timestamp + time '11:30') AT TIME ZONE 'Asia/Ho_Chi_Minh')
FROM attendance_sessions ats
JOIN m8_target_classes tc ON tc.class_id = ats.class_id
JOIN attendance_records ar
  ON ar.session_id = ats.id
 AND ar.status IN ('EXCUSED_ABSENCE', 'UNEXCUSED_ABSENCE')
WHERE EXISTS (
    SELECT 1 FROM lesson_logs ll
    WHERE ll.class_id = ats.class_id
      AND ll.lesson_date = ats.session_date
      AND ll.session = ats.session_type
      AND ll.status <> 'PENDING'
)
ON CONFLICT (session_id, student_id) DO UPDATE SET
    synced_at = EXCLUDED.synced_at;

-- 12 deterministic single-period absences in Week 12 (does NOT create attendance_records session absences)
INSERT INTO lesson_log_absences (lesson_log_id, student_id, absence_status, reason)
SELECT
    pick.lesson_log_id,
    pick.student_id,
    'EXCUSED_ABSENCE',
    'Học sinh xuống phòng Y tế kiểm tra sức khỏe đầu tiết'
FROM m8_target_classes tc
CROSS JOIN LATERAL (
    SELECT
        ll.id AS lesson_log_id,
        stu.student_id
    FROM lesson_logs ll
    JOIN lesson_log_weeks w ON w.id = ll.week_id
    JOIN LATERAL (
        SELECT e.student_id, u.username
        FROM enrollments e
        JOIN users u ON u.id = e.student_id
        WHERE e.class_id = tc.class_id
          AND e.status = 'STUDYING'
          AND NOT EXISTS (
              SELECT 1
              FROM attendance_sessions ats
              JOIN attendance_records ar ON ar.session_id = ats.id
              WHERE ats.class_id = tc.class_id
                AND ats.session_date = ll.lesson_date
                AND ats.session_type = ll.session
                AND ar.student_id = e.student_id
                AND ar.status IN ('EXCUSED_ABSENCE', 'UNEXCUSED_ABSENCE')
          )
          AND NOT EXISTS (
              SELECT 1
              FROM lesson_log_absences lla
              JOIN lesson_logs ll_ex ON ll_ex.id = lla.lesson_log_id
              WHERE ll_ex.class_id = tc.class_id
                AND ll_ex.lesson_date = ll.lesson_date
                AND ll_ex.session = ll.session
                AND lla.student_id = e.student_id
          )
        ORDER BY md5('M8-SP-ABS-STU:' || tc.class_name || ':' || u.username) COLLATE "C"
        LIMIT 1
    ) stu ON TRUE
    WHERE ll.class_id = tc.class_id
      AND w.week_number = 12
      AND ll.day_of_week BETWEEN 1 AND 5
      AND ll.kind = 'LESSON'
      AND ll.status IN ('RECORDED', 'SIGNED')
      AND (
          SELECT count(*)
          FROM lesson_logs ll2
          WHERE ll2.class_id = ll.class_id
            AND ll2.lesson_date = ll.lesson_date
            AND ll2.session = ll.session
            AND ll2.status IN ('RECORDED', 'SIGNED')
      ) >= 3
    ORDER BY md5('M8-SP-ABS-SLOT:' || tc.class_name || ':' || ll.lesson_date::text || ':' || ll.session || ':' || ll.period_no::text) COLLATE "C"
    LIMIT 1
) pick
ON CONFLICT (lesson_log_id, student_id) DO UPDATE SET
    absence_status = EXCLUDED.absence_status,
    reason = EXCLUDED.reason;

UPDATE lesson_logs ll
SET absent_count = COALESCE((
    SELECT count(*)::smallint
    FROM lesson_log_absences lla
    WHERE lla.lesson_log_id = ll.id
), 0)
WHERE ll.class_id IN (SELECT class_id FROM m8_target_classes);

-- Seed 3 deterministic unlock requests on APPROVED weeks (2 PENDING, 1 REJECTED)
DELETE FROM lesson_log_unlock_requests ur
USING lesson_log_weeks w, m8_target_classes tc
WHERE ur.week_id = w.id AND w.class_id = tc.class_id;

WITH unlock_specs(spec_ord, class_name, week_no, req_status, reason, review_notes, created_ts, reviewed_ts) AS (
    VALUES
    (1, '10A4', 9, 'PENDING',
     'Bổ sung ghi chú học sinh nộp bổ sung giấy xác nhận khám bệnh của bệnh viện.',
     NULL,
     TIMESTAMPTZ '2026-11-26 10:15:00+07', NULL::timestamptz),
    (2, '12A4', 10, 'PENDING',
     'Cập nhật bổ sung tên thiết bị thí nghiệm trực quan sử dụng trong tiết dạy.',
     NULL,
     TIMESTAMPTZ '2026-11-27 14:20:00+07', NULL::timestamptz),
    (3, '11A4', 8, 'REJECTED',
     'Xin điều chỉnh nhận xét tiết học sau khi đã chốt sổ thi đua tháng 10.',
     'Sổ thi đua tháng 10 đã khóa báo cáo Ban Giám hiệu, giữ nguyên bản ghi gốc.',
     TIMESTAMPTZ '2026-11-10 08:30:00+07', TIMESTAMPTZ '2026-11-10 15:00:00+07')
)
INSERT INTO lesson_log_unlock_requests (
    week_id, lesson_log_id, requester_id, reason, status,
    reviewer_id, review_notes, reviewed_at, version, created_at
)
SELECT
    w.id,
    picked.id,
    picked.actual_teacher_id,
    us.reason,
    us.req_status,
    CASE WHEN us.req_status = 'REJECTED' THEN (
        SELECT urs.user_id
        FROM user_role_scopes urs
        JOIN staff_profiles sp ON sp.user_id = urs.user_id
        JOIN users u ON u.id = urs.user_id
        WHERE sp.staff_code LIKE 'DS-CB-%' AND urs.role_id = 'giao_vu'
        ORDER BY u.username COLLATE "C"
        LIMIT 1
    ) END,
    us.review_notes,
    us.reviewed_ts,
    CASE WHEN us.req_status = 'PENDING' THEN 0 ELSE 1 END,
    us.created_ts
FROM unlock_specs us
JOIN m8_target_classes tc ON tc.class_name = us.class_name
JOIN lesson_log_weeks w ON w.class_id = tc.class_id AND w.term_id = tc.term_id AND w.week_number = us.week_no
JOIN LATERAL (
    SELECT ll.id, ll.actual_teacher_id
    FROM lesson_logs ll
    WHERE ll.week_id = w.id AND ll.kind = 'LESSON' AND ll.actual_teacher_id IS NOT NULL
    ORDER BY ll.lesson_date, ll.period_no
    LIMIT 1
) picked ON TRUE
ORDER BY us.spec_ord;

-- 11B. Persist M8 V37 Centralized Exam Sessions (DS-KT-GK1-2026 COMPLETED & DS-KT-CK1-2026 PLANNED)
INSERT INTO exam_sessions (
    code, name, exam_type, academic_year_id, term_id, start_date, end_date,
    max_students_per_room, status, notes, created_by, version, created_at, updated_at
)
SELECT
    v.code,
    v.name,
    v.exam_type,
    yr.academic_year_id,
    yr.term_id,
    v.start_date,
    v.end_date,
    24,
    v.status,
    v.notes,
    (
        SELECT urs.user_id
        FROM user_role_scopes urs
        JOIN staff_profiles sp ON sp.user_id = urs.user_id
        JOIN users u ON u.id = urs.user_id
        WHERE sp.staff_code LIKE 'DS-CB-%' AND urs.role_id = 'giao_vu'
        ORDER BY u.username COLLATE "C"
        LIMIT 1
    ),
    v.ver,
    v.created_ts,
    v.updated_ts
FROM (
    SELECT DISTINCT academic_year_id, term_id FROM m8_target_classes
) yr
CROSS JOIN (VALUES
    ('DS-KT-GK1-2026', 'Kiểm tra Giữa kỳ I năm học 2026–2027', 'MIDTERM',
     DATE '2026-11-02', DATE '2026-11-07', 'COMPLETED',
     'Kỳ kiểm tra tập trung Giữa kỳ I toàn trường — đã hoàn tất chấm và đồng bộ sổ điểm TT22.',
     3, TIMESTAMPTZ '2026-10-20 08:00:00+07', TIMESTAMPTZ '2026-11-12 16:00:00+07'),
    ('DS-KT-CK1-2026', 'Kiểm tra Cuối kỳ I năm học 2026–2027', 'FINAL',
     DATE '2026-12-21', DATE '2026-12-26', 'PLANNED',
     'Kỳ kiểm tra tập trung Cuối kỳ I toàn trường — đã lập kế hoạch, xếp phòng, sơ đồ chỗ ngồi và phân công giám thị (chưa thi).',
     2, TIMESTAMPTZ '2026-11-25 08:00:00+07', TIMESTAMPTZ '2026-11-28 09:00:00+07')
) AS v(code, name, exam_type, start_date, end_date, status, notes, ver, created_ts, updated_ts)
ORDER BY v.code COLLATE "C"
ON CONFLICT (code) DO UPDATE SET
    name = EXCLUDED.name,
    exam_type = EXCLUDED.exam_type,
    academic_year_id = EXCLUDED.academic_year_id,
    term_id = EXCLUDED.term_id,
    start_date = EXCLUDED.start_date,
    end_date = EXCLUDED.end_date,
    max_students_per_room = EXCLUDED.max_students_per_room,
    status = EXCLUDED.status,
    notes = EXCLUDED.notes,
    created_by = EXCLUDED.created_by,
    version = EXCLUDED.version,
    created_at = EXCLUDED.created_at,
    updated_at = EXCLUDED.updated_at;

-- Clear dependent children of DS-KT-GK1-2026 & DS-KT-CK1-2026 so repeat runs rebuild cleanly
DELETE FROM exam_room_proctors
WHERE exam_room_id IN (
    SELECT er.id FROM exam_rooms er
    JOIN exam_sessions es ON es.id = er.session_id
    WHERE es.code IN ('DS-KT-GK1-2026', 'DS-KT-CK1-2026')
);
DELETE FROM exam_candidates
WHERE session_id IN (SELECT id FROM exam_sessions WHERE code IN ('DS-KT-GK1-2026', 'DS-KT-CK1-2026'));
DELETE FROM exam_rooms
WHERE session_id IN (SELECT id FROM exam_sessions WHERE code IN ('DS-KT-GK1-2026', 'DS-KT-CK1-2026'));
DELETE FROM exam_registrations
WHERE session_id IN (SELECT id FROM exam_sessions WHERE code IN ('DS-KT-GK1-2026', 'DS-KT-CK1-2026'));
DELETE FROM exam_schedules
WHERE session_id IN (SELECT id FROM exam_sessions WHERE code IN ('DS-KT-GK1-2026', 'DS-KT-CK1-2026'));

-- 24 schedules per session (8 written subjects * 3 grades across 6 days * 4 shifts = strictly 1 grade per shift)
WITH subj_specs(subj_ord, subject_id, duration_min) AS (
    VALUES
    (0, 'TOAN', 90),
    (1, 'VAN', 90),
    (2, 'ANH', 60),
    (3, 'SU', 45),
    (4, 'LY', 45),
    (5, 'HOA', 45),
    (6, 'DIA', 45),
    (7, 'GDCD', 45)
),
grade_specs(grade_ord, grade) AS (
    VALUES (0, 12), (1, 11), (2, 10)
),
slot_grid AS (
    SELECT
        (ss.subj_ord * 3 + gs.grade_ord) AS slot_idx,
        gs.grade::smallint AS grade,
        ss.subject_id,
        ss.duration_min::smallint AS duration_min,
        ((ss.subj_ord * 3 + gs.grade_ord) / 4) AS day_offset,
        CASE ((ss.subj_ord * 3 + gs.grade_ord) % 4)
            WHEN 0 THEN 'MORNING_1'
            WHEN 1 THEN 'MORNING_2'
            WHEN 2 THEN 'AFTERNOON_1'
            ELSE 'AFTERNOON_2'
        END AS shift
    FROM subj_specs ss
    CROSS JOIN grade_specs gs
)
INSERT INTO exam_schedules (
    session_id, grade, subject_id, exam_date, shift, start_time, end_time, duration_min, version
)
SELECT
    es.id,
    sg.grade,
    sg.subject_id,
    es.start_date + sg.day_offset,
    sg.shift,
    CASE sg.shift
        WHEN 'MORNING_1' THEN (CASE sg.duration_min WHEN 90 THEN TIME '07:00' WHEN 60 THEN TIME '07:15' ELSE TIME '07:30' END)
        WHEN 'MORNING_2' THEN (CASE sg.duration_min WHEN 90 THEN TIME '09:00' WHEN 60 THEN TIME '09:15' ELSE TIME '09:30' END)
        WHEN 'AFTERNOON_1' THEN (CASE sg.duration_min WHEN 90 THEN TIME '13:00' WHEN 60 THEN TIME '13:15' ELSE TIME '13:30' END)
        ELSE (CASE sg.duration_min WHEN 90 THEN TIME '15:00' WHEN 60 THEN TIME '15:15' ELSE TIME '15:30' END)
    END AS start_time,
    CASE sg.shift
        WHEN 'MORNING_1' THEN (CASE sg.duration_min WHEN 90 THEN TIME '08:30' ELSE TIME '08:15' END)
        WHEN 'MORNING_2' THEN (CASE sg.duration_min WHEN 90 THEN TIME '10:30' ELSE TIME '10:15' END)
        WHEN 'AFTERNOON_1' THEN (CASE sg.duration_min WHEN 90 THEN TIME '14:30' ELSE TIME '14:15' END)
        ELSE (CASE sg.duration_min WHEN 90 THEN TIME '16:30' ELSE TIME '16:15' END)
    END AS end_time,
    sg.duration_min,
    0
FROM exam_sessions es
CROSS JOIN slot_grid sg
WHERE es.code IN ('DS-KT-GK1-2026', 'DS-KT-CK1-2026')
ORDER BY es.id, sg.slot_idx;

-- Deterministic OS-independent Vietnamese alphabetical registration numbers (100001..100168, 110001..110168, 120001..120168)
WITH student_vn_keys AS (
    SELECT
        e.student_id,
        tc.class_id,
        tc.grade_level::smallint AS grade,
        st.student_code,
        translate(
            replace(replace(replace(replace(replace(replace(replace(lower(COALESCE(st.first_name, '')),
                'đ', 'd~'),
                'ă', 'a{'), 'ằ', 'a{'), 'ắ', 'a{'), 'ẳ', 'a{'), 'ẵ', 'a{'), 'ặ', 'a{'),
            'àáảãạâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ',
            'aaaaaaaaaaaeeeeeeeeeeeiiiiioooooooooooooooooouuuuuuuuuuuyyyyy'
        ) AS vn_first,
        translate(
            replace(lower(COALESCE(st.last_name, '')), 'đ', 'd~'),
            'àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ',
            'aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiioooooooooooooooooouuuuuuuuuuuyyyyy'
        ) AS vn_last,
        translate(
            replace(lower(COALESCE(st.middle_name, '')), 'đ', 'd~'),
            'àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ',
            'aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiioooooooooooooooooouuuuuuuuuuuyyyyy'
        ) AS vn_mid
    FROM enrollments e
    JOIN m8_target_classes tc ON tc.class_id = e.class_id
    JOIN students st ON st.id = e.student_id
    WHERE e.status = 'STUDYING'
),
ranked_regs AS (
    SELECT
        svk.student_id,
        svk.class_id,
        svk.grade,
        svk.grade::text || lpad((
            row_number() OVER (
                PARTITION BY svk.grade
                ORDER BY svk.vn_first COLLATE "C", svk.vn_last COLLATE "C", svk.vn_mid COLLATE "C", svk.student_code COLLATE "C"
            )
        )::text, 4, '0') AS registration_no
    FROM student_vn_keys svk
)
INSERT INTO exam_registrations (session_id, student_id, class_id, grade, registration_no)
SELECT
    es.id,
    rr.student_id,
    rr.class_id,
    rr.grade,
    rr.registration_no
FROM exam_sessions es
CROSS JOIN ranked_regs rr
WHERE es.code IN ('DS-KT-GK1-2026', 'DS-KT-CK1-2026')
ORDER BY es.id, rr.grade, rr.registration_no COLLATE "C";

-- Arrange exam_rooms (<= 24 students/room from the 12 DS-P* classrooms, max 7 rooms/shift)
WITH ds_classrooms AS (
    SELECT
        row_number() OVER (ORDER BY r.code COLLATE "C")::smallint AS room_order,
        r.id AS room_id,
        r.code AS room_code,
        r.name AS room_name
    FROM rooms r
    WHERE r.code LIKE 'DS-P%' AND r.type = 'CLASSROOM'
),
schedule_counts AS (
    SELECT
        sch.id AS schedule_id,
        sch.session_id,
        ((count(er.student_id) + 23) / 24)::int AS needed_rooms
    FROM exam_schedules sch
    JOIN exam_sessions es ON es.id = sch.session_id
    JOIN exam_registrations er ON er.session_id = sch.session_id AND er.grade = sch.grade
    JOIN teaching_assignments ta
      ON ta.class_id = er.class_id
     AND ta.term_id = es.term_id
     AND ta.subject_id = sch.subject_id
    WHERE es.code IN ('DS-KT-GK1-2026', 'DS-KT-CK1-2026')
    GROUP BY sch.id, sch.session_id
)
INSERT INTO exam_rooms (
    session_id, schedule_id, room_id, room_order, room_label, max_capacity, seat_cols, seat_rows, version
)
SELECT
    sc.session_id,
    sc.schedule_id,
    dc.room_id,
    dc.room_order,
    'Phòng thi ' || lpad(dc.room_order::text, 2, '0') || ' (' || dc.room_name || ')',
    24,
    4,
    6,
    0
FROM schedule_counts sc
JOIN ds_classrooms dc ON dc.room_order <= sc.needed_rooms
ORDER BY sc.schedule_id, dc.room_order;

-- Populate exam_candidates (4x6 seating B01..B24; GK1 copied 1-to-1 from scores MIDTERM attempt=1; CK1 score_value = NULL)
WITH ranked_candidates AS (
    SELECT
        es.code AS session_code,
        es.term_id,
        sch.session_id,
        sch.id AS schedule_id,
        sch.subject_id,
        er.student_id,
        er.class_id,
        er.registration_no,
        row_number() OVER (
            PARTITION BY sch.id
            ORDER BY er.registration_no COLLATE "C"
        )::int AS cand_rn
    FROM exam_schedules sch
    JOIN exam_sessions es ON es.id = sch.session_id
    JOIN exam_registrations er ON er.session_id = sch.session_id AND er.grade = sch.grade
    JOIN teaching_assignments ta
      ON ta.class_id = er.class_id
     AND ta.term_id = es.term_id
     AND ta.subject_id = sch.subject_id
    WHERE es.code IN ('DS-KT-GK1-2026', 'DS-KT-CK1-2026')
),
seated_candidates AS (
    SELECT
        rc.*,
        (((rc.cand_rn - 1) / 24) + 1)::smallint AS room_order,
        (((rc.cand_rn - 1) % 24) + 1)::smallint AS seat_no,
        (((((rc.cand_rn - 1) % 24)) / 4) + 1)::smallint AS seat_row,
        (((((rc.cand_rn - 1) % 24)) % 4) + 1)::smallint AS seat_col,
        'B' || lpad((((rc.cand_rn - 1) % 24) + 1)::text, 2, '0') AS seat_label
    FROM ranked_candidates rc
)
INSERT INTO exam_candidates (
    session_id, schedule_id, exam_room_id, student_id, class_id, registration_no,
    seat_no, seat_row, seat_col, seat_label,
    attendance_status, absence_reason, score_value, comment_value,
    makeup_needed, synced_to_gradebook, synced_at, entered_by, entered_at, version
)
SELECT
    sc.session_id,
    sc.schedule_id,
    rm_er.id,
    sc.student_id,
    sc.class_id,
    sc.registration_no,
    sc.seat_no,
    sc.seat_row,
    sc.seat_col,
    sc.seat_label,
    CASE
        WHEN sc.session_code = 'DS-KT-GK1-2026' THEN (
            CASE gk_sc.absence_type
                WHEN 'EXCUSED' THEN 'EXCUSED'
                WHEN 'UNEXCUSED' THEN 'UNEXCUSED'
                ELSE 'PRESENT'
            END
        )
        ELSE 'PRESENT'
    END,
    CASE WHEN sc.session_code = 'DS-KT-GK1-2026' THEN gk_sc.absence_reason ELSE NULL END,
    CASE WHEN sc.session_code = 'DS-KT-GK1-2026' THEN gk_sc.value ELSE NULL END,
    CASE WHEN sc.session_code = 'DS-KT-GK1-2026' THEN gk_sc.comment_value ELSE NULL END,
    CASE WHEN sc.session_code = 'DS-KT-GK1-2026' THEN (gk_sc.absence_type = 'EXCUSED') ELSE FALSE END,
    (sc.session_code = 'DS-KT-GK1-2026'),
    CASE WHEN sc.session_code = 'DS-KT-GK1-2026' THEN TIMESTAMPTZ '2026-11-12 16:00:00+07' ELSE NULL END,
    CASE WHEN sc.session_code = 'DS-KT-GK1-2026' THEN gk_sc.entered_by ELSE NULL END,
    CASE WHEN sc.session_code = 'DS-KT-GK1-2026' THEN gk_sc.entered_at ELSE NULL END,
    CASE WHEN sc.session_code = 'DS-KT-GK1-2026' THEN 1 ELSE 0 END
FROM seated_candidates sc
JOIN exam_rooms rm_er ON rm_er.schedule_id = sc.schedule_id AND rm_er.room_order = sc.room_order
LEFT JOIN assessments gk_a
  ON sc.session_code = 'DS-KT-GK1-2026'
 AND gk_a.class_id = sc.class_id
 AND gk_a.term_id = sc.term_id
 AND gk_a.subject_id = sc.subject_id
 AND gk_a.assessment_type = 'MIDTERM'
 AND gk_a.ordinal = 1
LEFT JOIN scores gk_sc
  ON gk_sc.assessment_id = gk_a.id
 AND gk_sc.student_id = sc.student_id
 AND gk_sc.attempt = 1
ORDER BY sc.schedule_id, sc.seat_no, rm_er.room_order;

-- Assign 2 distinct proctors/room via deterministic load-balanced recursive solver:
--   (1) All-grade subject exclusion (main_subject_id + ALL grades in teaching_assignments)
--   (2) 2 proctors in the same room NEVER share main_subject_id OR ANY teaching_assignments.subject_id
--   (3) 0 TKB / teacher_unavailability / lesson_logs / shift overlap
--   (4) Globally balanced duty count across all 42 academic teachers (min=6, max=7; max-min = 1)
WITH RECURSIVE proctor_pool AS (
    SELECT
        sp.user_id AS teacher_id,
        u.username,
        sp.main_subject_id,
        CASE
            WHEN EXISTS (
                SELECT 1 FROM teaching_assignments ta JOIN classes c ON c.id = ta.class_id
                WHERE c.academic_year_id = (SELECT academic_year_id FROM m8_target_classes LIMIT 1)
                  AND ta.teacher_id = sp.user_id AND ta.subject_id = 'CHUYEN_DE'
            ) THEN '1_CD'
            WHEN sp.main_subject_id IN ('CONG_NGHE', 'HOA', 'SINH', 'SU', 'DIA', 'GDCD')
                 OR EXISTS (
                     SELECT 1 FROM teaching_assignments ta JOIN classes c ON c.id = ta.class_id
                     WHERE c.academic_year_id = (SELECT academic_year_id FROM m8_target_classes LIMIT 1)
                       AND ta.teacher_id = sp.user_id AND ta.subject_id IN ('HDTN_HN', 'GD_DIA_PHUONG', 'CONG_NGHE')
                 )
            THEN '2_HR_GD_CN'
            ELSE '3_' || sp.main_subject_id
        END AS conflict_class
    FROM staff_profiles sp
    JOIN users u ON u.id = sp.user_id
    WHERE sp.staff_code LIKE 'DS-CB-%'
      AND sp.main_subject_id IS NOT NULL
),
schedule_elig AS (
    SELECT
        es.id AS session_id,
        es.code AS session_code,
        es.academic_year_id,
        es.term_id,
        sch.id AS schedule_id,
        sch.grade,
        sch.subject_id,
        sch.exam_date,
        sch.shift,
        extract(isodow FROM sch.exam_date)::smallint AS dow,
        CASE WHEN sch.shift LIKE 'MORNING%' THEN 'MORNING' ELSE 'AFTERNOON' END AS shift_session,
        sch.start_time,
        sch.end_time,
        (SELECT count(*)::int FROM exam_rooms er WHERE er.schedule_id = sch.id) AS room_count,
        pp.teacher_id,
        pp.username,
        pp.main_subject_id,
        pp.conflict_class,
        EXISTS (
            SELECT 1 FROM timetable_entries te JOIN timetable_versions tv ON tv.id = te.version_id
            WHERE tv.term_id = es.term_id AND tv.status = 'PUBLISHED'
              AND te.teacher_id = pp.teacher_id
              AND te.day_of_week = extract(isodow FROM sch.exam_date)::smallint
              AND te.session = (CASE WHEN sch.shift LIKE 'MORNING%' THEN 'MORNING' ELSE 'AFTERNOON' END)
        ) AS busy_any_period_in_session
    FROM exam_schedules sch
    JOIN exam_sessions es ON es.id = sch.session_id
    CROSS JOIN proctor_pool pp
    WHERE es.code IN ('DS-KT-GK1-2026', 'DS-KT-CK1-2026')
      AND pp.main_subject_id <> sch.subject_id
      AND NOT EXISTS (
          SELECT 1
          FROM teaching_assignments ta
          JOIN classes c ON c.id = ta.class_id
          WHERE c.academic_year_id = es.academic_year_id
            AND ta.subject_id = sch.subject_id
            AND ta.teacher_id = pp.teacher_id
      )
      AND NOT EXISTS (
          SELECT 1
          FROM timetable_entries te
          JOIN timetable_versions tv ON tv.id = te.version_id
          JOIN timetable_periods tp ON tp.session = te.session AND tp.period_no = te.period_no
          WHERE tv.term_id = es.term_id
            AND tv.status = 'PUBLISHED'
            AND te.teacher_id = pp.teacher_id
            AND te.day_of_week = extract(isodow FROM sch.exam_date)::smallint
            AND te.session = (CASE WHEN sch.shift LIKE 'MORNING%' THEN 'MORNING' ELSE 'AFTERNOON' END)
            AND tp.start_time <= sch.end_time
            AND tp.end_time >= sch.start_time
      )
      AND NOT EXISTS (
          SELECT 1
          FROM teacher_unavailability tu
          JOIN timetable_periods tp ON tp.session = tu.session AND tp.period_no = tu.period_no
          WHERE tu.term_id = es.term_id
            AND tu.teacher_id = pp.teacher_id
            AND tu.day_of_week = extract(isodow FROM sch.exam_date)::smallint
            AND tu.session = (CASE WHEN sch.shift LIKE 'MORNING%' THEN 'MORNING' ELSE 'AFTERNOON' END)
            AND tp.start_time <= sch.end_time
            AND tp.end_time >= sch.start_time
      )
      AND NOT EXISTS (
          SELECT 1
          FROM lesson_logs ll
          JOIN timetable_periods tp ON tp.session = ll.session AND tp.period_no = ll.period_no
          WHERE ll.lesson_date = sch.exam_date
            AND ll.session = (CASE WHEN sch.shift LIKE 'MORNING%' THEN 'MORNING' ELSE 'AFTERNOON' END)
            AND (ll.actual_teacher_id = pp.teacher_id OR ll.scheduled_teacher_id = pp.teacher_id)
            AND tp.start_time <= sch.end_time
            AND tp.end_time >= sch.start_time
      )
),
teacher_elig_counts AS (
    SELECT session_id, teacher_id, count(*)::int AS teacher_avail_cnt
    FROM schedule_elig
    GROUP BY session_id, teacher_id
),
ordered_schedules AS (
    SELECT DISTINCT
        se.session_id,
        se.session_code,
        se.schedule_id,
        se.exam_date,
        se.start_time,
        se.grade,
        se.subject_id,
        se.room_count,
        count(*) OVER (PARTITION BY se.schedule_id)::int AS sched_avail_cnt
    FROM schedule_elig se
),
ranked_schedules AS (
    SELECT
        os.*,
        row_number() OVER (
            PARTITION BY os.session_id
            ORDER BY os.sched_avail_cnt ASC, os.exam_date, os.start_time, os.grade DESC, os.subject_id COLLATE "C"
        )::int AS step_no
    FROM ordered_schedules os
),
init_loads AS (
    SELECT jsonb_object_agg(pp.teacher_id::text, 0) AS loads
    FROM proctor_pool pp
),
proctor_allocation AS (
    SELECT
        es.id AS session_id,
        0::int AS step_no,
        il.loads AS loads,
        '[]'::jsonb AS step_pairs
    FROM exam_sessions es
    CROSS JOIN init_loads il
    WHERE es.code IN ('DS-KT-GK1-2026', 'DS-KT-CK1-2026')

    UNION ALL

    SELECT
        pa.session_id,
        rs.step_no,
        nxt.new_loads,
        nxt.pairs_json
    FROM proctor_allocation pa
    JOIN ranked_schedules rs
      ON rs.session_id = pa.session_id
     AND rs.step_no = pa.step_no + 1
    CROSS JOIN LATERAL (
        WITH capped_elig AS (
            SELECT
                se.*,
                tec.teacher_avail_cnt,
                row_number() OVER (
                    PARTITION BY se.conflict_class
                    ORDER BY
                        (pa.loads ->> se.teacher_id::text)::int ASC,
                        tec.teacher_avail_cnt ASC,
                        se.busy_any_period_in_session ASC,
                        md5('M8-PROCTOR:' || rs.session_code || ':' || rs.step_no::text || ':' || se.username) COLLATE "C" ASC
                )::int AS class_rn
            FROM schedule_elig se
            JOIN teacher_elig_counts tec ON tec.session_id = se.session_id AND tec.teacher_id = se.teacher_id
            WHERE se.schedule_id = rs.schedule_id
        ),
        picked AS (
            SELECT
                ce.teacher_id,
                ce.username,
                ce.conflict_class
            FROM capped_elig ce
            WHERE ce.class_rn <= rs.room_count
            ORDER BY
                (pa.loads ->> ce.teacher_id::text)::int ASC,
                ce.teacher_avail_cnt ASC,
                ce.busy_any_period_in_session ASC,
                md5('M8-PROCTOR:' || rs.session_code || ':' || rs.step_no::text || ':' || ce.username) COLLATE "C" ASC
            LIMIT (2 * rs.room_count)
        ),
        paired AS (
            SELECT
                p.teacher_id,
                row_number() OVER (
                    ORDER BY p.conflict_class COLLATE "C", p.username COLLATE "C"
                )::int AS sym_rn
            FROM picked p
        )
        SELECT
            (
                SELECT jsonb_object_agg(
                    pp.teacher_id::text,
                    (pa.loads ->> pp.teacher_id::text)::int
                    + (CASE WHEN EXISTS (SELECT 1 FROM paired pr WHERE pr.teacher_id = pp.teacher_id) THEN 1 ELSE 0 END)
                )
                FROM proctor_pool pp
            ) AS new_loads,
            (
                SELECT COALESCE(jsonb_agg(
                    jsonb_build_object(
                        'exam_room_id', er.id,
                        'proctor_slot', CASE WHEN pr.sym_rn <= rs.room_count THEN 1 ELSE 2 END,
                        'teacher_id', pr.teacher_id
                    )
                    ORDER BY er.room_order, CASE WHEN pr.sym_rn <= rs.room_count THEN 1 ELSE 2 END
                ), '[]'::jsonb)
                FROM paired pr
                JOIN exam_rooms er
                  ON er.schedule_id = rs.schedule_id
                 AND er.room_order = (CASE WHEN pr.sym_rn <= rs.room_count THEN pr.sym_rn ELSE pr.sym_rn - rs.room_count END)::smallint
            ) AS pairs_json
    ) nxt
)
INSERT INTO exam_room_proctors (exam_room_id, proctor_slot, teacher_id, is_manual, notes)
SELECT
    (elem ->> 'exam_room_id')::bigint,
    (elem ->> 'proctor_slot')::smallint,
    (elem ->> 'teacher_id')::bigint,
    FALSE,
    NULL
FROM proctor_allocation pa
CROSS JOIN LATERAL jsonb_array_elements(pa.step_pairs) AS elem
WHERE pa.step_no > 0
ORDER BY (elem ->> 'exam_room_id')::bigint, (elem ->> 'proctor_slot')::smallint;

-- MAI: Hỏi đáp Quy chế & Hướng dẫn cổng trường cho Trợ lý AI (trích dẫn đúng điều/khoản văn bản gốc)
INSERT INTO content_posts (
    author_id, category_id, channel, title, slug, summary, content,
    status, revision, approved_revision, published_at
)
SELECT
    (SELECT u.id FROM ds_staff p JOIN ds_user_map u USING(username) WHERE p.role = 'hieu_truong'),
    v.category_id, 'ARTICLE', v.title, v.slug, v.summary, v.content,
    'PUBLISHED', 1, 1, TIMESTAMPTZ '2026-09-05 07:30:00+07'
FROM (VALUES
    ('THONG_BAO',
     'Hỏi đáp Quy chế đánh giá, tính điểm và xếp loại học sinh theo Thông tư 22/2021/TT-BGDĐT (sửa đổi bởi Thông tư 89/2026/TT-BGDĐT)',
     'hoi-dap-quy-che-thong-tu-22',
     'Trích dẫn chính xác Điều 6, Điều 7 (nhập điểm kiểm tra bù / thi bù lần 2), Điều 8, Điều 9 (khoản 3), Điều 12, Điều 13 (rèn luyện hè), Điều 14 (kiểm tra lại; sửa đổi bởi Thông tư 89/2026/TT-BGDĐT từ 01/12/2026) và Điều 15 Thông tư số 22/2021/TT-BGDĐT.',
     'Căn cứ văn bản: Thông tư số 22/2021/TT-BGDĐT ngày 20/7/2021 của Bộ Giáo dục và Đào tạo quy định về đánh giá học sinh trung học cơ sở và học sinh trung học phổ thông; Thông tư số 89/2026/TT-BGDĐT (hiệu lực từ ngày 01/12/2026) sửa đổi, bổ sung Điều 13 và Điều 14 Thông tư 22/2021/TT-BGDĐT.' || E'\n\n'
     || '1. Đánh giá thường xuyên và số điểm đánh giá thường xuyên — ĐĐGtx (Điều 6): Môn đánh giá bằng nhận xét chọn 02 lần/học kỳ. Môn đánh giá bằng nhận xét kết hợp đánh giá bằng điểm số: từ 35 tiết/năm học trở xuống có 02 ĐĐGtx; trên 35 đến 70 tiết/năm học có 03 ĐĐGtx; trên 70 tiết/năm học có 04 ĐĐGtx. Cụm chuyên đề học tập cấp THPT chọn kết quả của 01 lần kiểm tra, đánh giá làm điểm đánh giá thường xuyên (01 ĐĐGtx) của môn học đó trong mỗi học kỳ (khoản 3 Điều 6).' || E'\n\n'
     || '2. Đánh giá định kỳ, nhập điểm kiểm tra bù (thi bù lần 2) và công thức tính ĐTB (Điều 7, Điều 8): ĐTBmhk = (TĐĐGtx + 2 × ĐĐGgk + 3 × ĐĐGck) / (Số ĐĐGtx + 5); ĐTBmcn = (ĐTBmhkI + 2 × ĐTBmhkII) / 3; làm tròn đến chữ số thập phân thứ nhất (khoản 2 Điều 7). Học sinh vắng có lý do chính đáng được thực hiện kiểm tra, đánh giá bù (nhập điểm thi bù lần 2 trên sổ điểm điện tử) tương đương lần kiểm tra trước đó trong từng học kỳ; vắng không có lý do chính đáng nhận 0 (không) điểm hoặc mức Chưa đạt (khoản 3, khoản 4 Điều 7). Kết quả rèn luyện (Điều 8) xếp 04 mức: Tốt, Khá, Đạt, Chưa đạt.' || E'\n\n'
     || '3. Đánh giá kết quả học tập và quy tắc điều chỉnh (Điều 9): Xếp 04 mức Tốt, Khá, Đạt, Chưa đạt. Theo khoản 3 Điều 9: Đối với mức Tốt và mức Khá, nếu kết quả học tập của một học kỳ hoặc cả năm học bị thấp xuống từ 02 (hai) mức trở lên chỉ do kết quả đánh giá của duy nhất 01 (một) môn học thì mức đánh giá kết quả học tập được điều chỉnh lên mức liền kề.' || E'\n\n'
     || '4. Lên lớp, rèn luyện trong kỳ nghỉ hè, kiểm tra lại và trường hợp không được lên lớp / ở lại lớp (Điều 12, Điều 13, Điều 14 Thông tư 22/2021/TT-BGDĐT; sửa đổi bởi Thông tư 89/2026/TT-BGDĐT):' || E'\n'
     || '- Khoản 1 Điều 12 (điểm a, b, c — Điều kiện được lên lớp): Học sinh được lên lớp hoặc được công nhận hoàn thành chương trình THPT khi đủ 03 điều kiện: (a) Kết quả rèn luyện cả năm học đạt từ mức Đạt trở lên; (b) Kết quả học tập cả năm học đạt từ mức Đạt trở lên; (c) Nghỉ học không quá 45 buổi trong một năm học (tính theo kế hoạch giáo dục 01 buổi/ngày, bao gồm nghỉ học có phép và không phép, nghỉ học liên tục hoặc không liên tục).' || E'\n'
     || '- Khoản 2 Điều 12 (Rèn luyện trong kỳ nghỉ hè theo Điều 13 và Kiểm tra, đánh giá lại theo Điều 14): Trường hợp học sinh chưa đủ điều kiện lên lớp thì thực hiện rèn luyện trong kỳ nghỉ hè theo Điều 13 (áp dụng với học sinh có kết quả rèn luyện cả năm học ở mức Chưa đạt) và/hoặc kiểm tra, đánh giá lại các môn học trong kỳ nghỉ hè theo Điều 14 (áp dụng với học sinh có kết quả học tập cả năm học ở mức Chưa đạt đối với các môn có ĐTBmcn dưới 5,0 hoặc xếp mức Chưa đạt; kết quả kiểm tra lại dùng thay thế để xét lên lớp).' || E'\n'
     || '- Khoản 3 Điều 12 (Không được lên lớp / phải ở lại lớp): Học sinh không đáp ứng điều kiện tại khoản 1 Điều 12 (như nghỉ học quá 45 buổi trong một năm học — tức từ 46 buổi trở lên tính cả có phép và không phép — hoặc sau khi rèn luyện theo Điều 13 và/hoặc kiểm tra, đánh giá lại theo Điều 14 vẫn không đủ điều kiện) thì không được lên lớp (phải ở lại lớp).' || E'\n'
     || '- Khoản 4 Điều 12 (Học sinh khuyết tật): Đối với học sinh khuyết tật, Hiệu trưởng căn cứ kết quả đánh giá theo kế hoạch giáo dục cá nhân để xét lên lớp hoặc công nhận hoàn thành chương trình.' || E'\n'
     || '- Thông tư 89/2026/TT-BGDĐT (hiệu lực từ ngày 01/12/2026): Sửa đổi, bổ sung Điều 13 và Điều 14 Thông tư 22/2021/TT-BGDĐT theo hướng làm rõ trình tự, thủ tục rèn luyện trong kỳ nghỉ hè và kiểm tra, đánh giá lại (kể cả thời gian linh hoạt với lớp cuối cấp và kiểm tra lại sau khi rèn luyện hè đạt), không thay đổi ngưỡng điểm 5,0 và ngưỡng 45 buổi nghỉ/năm học.' || E'\n\n'
     || '5. Điều kiện khen thưởng danh hiệu Học sinh Xuất sắc và Học sinh Giỏi cuối năm học (Điều 15 Thông tư 22/2021/TT-BGDĐT): Danh hiệu "Học sinh Xuất sắc" (điểm a khoản 1 Điều 15) đối với học sinh có kết quả rèn luyện cả năm học đạt mức Tốt, kết quả học tập cả năm học đạt mức Tốt và có ít nhất 06 (sáu) môn học được đánh giá bằng nhận xét kết hợp với đánh giá bằng điểm số có ĐTBmcn đạt từ 9,0 điểm trở lên. Danh hiệu "Học sinh Giỏi" (điểm b khoản 1 Điều 15) đối với học sinh có kết quả rèn luyện cả năm học đạt mức Tốt và kết quả học tập cả năm học đạt mức Tốt.'),
    ('THONG_BAO',
     'Hỏi đáp Điều lệ trường THPT (Thông tư 15/2026/TT-BGDĐT), Thủ tục hành chính một cửa và Quyền, nhiệm vụ học sinh',
     'hoi-dap-dieu-le-truong-thpt',
     'Trích dẫn Điều lệ trường phổ thông theo Thông tư 15/2026/TT-BGDĐT (thay Thông tư 32/2020/TT-BGDĐT): tổ chuyên môn (khoản 3 Điều 13), sĩ số tối đa 45 học sinh/lớp (khoản 3 Điều 16), quyền và nhiệm vụ học sinh, cùng quy trình hồ sơ hành chính một cửa (/dich-vu-cong).',
     'Căn cứ văn bản: Thông tư số 15/2026/TT-BGDĐT của Bộ Giáo dục và Đào tạo ban hành Điều lệ trường THCS, trường THPT và trường phổ thông có nhiều cấp học (thay thế Thông tư 32/2020/TT-BGDĐT).' || E'\n\n'
     || 'Theo khoản 3 Điều 13 Thông tư 15/2026/TT-BGDĐT, tổ chuyên môn xây dựng kế hoạch hoạt động và sinh hoạt chuyên môn ít nhất 01 lần trong 02 tuần. Theo khoản 3 Điều 16 Thông tư 15/2026/TT-BGDĐT, mỗi lớp học cấp THCS, THPT có không quá 45 học sinh. Điều lệ trường phổ thông cũng quy định nhiệm vụ, quyền bình đẳng thụ hưởng giáo dục – thư viện – cơ sở vật chất của học sinh và các hành vi học sinh không được làm.' || E'\n\n'
     || 'Thủ tục hành chính một cửa và quy trình tiếp nhận hồ sơ một cửa (/dich-vu-cong): Nhà trường tiếp nhận trực tuyến và tại quầy Văn phòng một cửa các thủ tục cấp giấy xác nhận học sinh đang theo học, trích sao học bạ từ sổ gốc, chuyển trường đi/đến, phúc khảo bài kiểm tra và cấp lại thẻ học sinh/thẻ thư viện. Người nộp nhận mã biên nhận tra cứu tiến độ; Bộ phận Văn phòng – Giáo vụ đối chiếu hồ sơ gốc, trình Ban Giám hiệu duyệt và trả kết quả đúng hẹn (thông lệ — cần thầy cô xác nhận hồ sơ gốc).'),
    ('HOAT_DONG',
     'Hỏi đáp Quy định mượn trả Thư viện sách giấy và Hướng dẫn tra cứu Thư viện số Trường THPT Phan Văn Hớn',
     'hoi-dap-quy-dinh-thu-vien-nha-truong',
     'Quy định mượn trả sách, thẻ thư viện, thời hạn mượn và gia hạn sách giáo khoa / sách tham khảo (03 cuốn / 14 ngày) cùng hướng dẫn tra cứu Thư viện số (/thu-vien-so).',
     'Căn cứ văn bản: Quy định vận hành phân hệ Thư viện Trường THPT Phan Văn Hớn (thông lệ — cần thầy cô Thủ thư xác nhận đối với trường hợp đặc biệt).' || E'\n\n'
     || 'Quy định mượn trả và gia hạn trên phần mềm thư viện (thông lệ — cần thầy cô Thủ thư xác nhận khi mượn số lượng lớn): Học sinh mượn tối đa 03 cuốn sách tham khảo trong 14 ngày (gia hạn 01 lần thêm 07 ngày nếu chưa quá hạn); sách giáo khoa áp dụng thời hạn mượn theo từng học kỳ hoặc cả năm học và được gia hạn đầu học kỳ II. Bạn đọc giữ sách quá hạn tạm thời bị khóa đăng ký mượn mới cho đến khi hoàn trả tại quầy Thủ thư. Truy cập Thư viện số (/thu-vien-so) để tra cứu học liệu số, đọc sách điện tử và đăng ký mượn trực tuyến.'),
    ('THONG_BAO',
     'Hỏi đáp Nội quy học sinh, Quy chế làm việc nhà trường và Khung giờ tiết học THPT Phan Văn Hớn',
     'hoi-dap-noi-quy-hoc-sinh-phan-van-hon',
     'Khung giờ 5 tiết buổi Sáng (07:00–11:20), 5 tiết buổi Chiều (13:00–17:20), lịch Chào cờ Thứ Hai, Sinh hoạt lớp Thứ Bảy cùng nội quy và quy chế làm việc của nhà trường.',
     'Căn cứ văn bản: Khung thời gian thời khóa biểu trên hệ thống, Nội quy học sinh và Quy chế làm việc Trường THPT Phan Văn Hớn (thông lệ — cần thầy cô Ban Giám hiệu / Giám thị xác nhận khi có lịch điều chỉnh đột xuất).' || E'\n\n'
     || 'Khung giờ tiết học: Buổi Sáng gồm 05 tiết từ 07:00 đến 11:20; Buổi Chiều gồm 05 tiết từ 13:00 đến 17:20. Chào cờ đầu tuần vào Tiết 1 sáng Thứ Hai; Sinh hoạt lớp vào Tiết 5 ngày Thứ Bảy.' || E'\n\n'
     || 'Nội quy và quy chế làm việc của nhà trường: Giáo viên giảng dạy đúng phân công chuyên môn và thời khóa biểu đã công bố, cập nhật sổ điểm danh và sổ điểm điện tử đúng hạn, tham gia sinh hoạt tổ chuyên môn định kỳ theo khoản 3 Điều 13 Thông tư 15/2026/TT-BGDĐT; cán bộ Văn phòng, Giáo vụ, Thư viện, Giám thị, Y tế trực hành chính từ Thứ Hai đến Thứ Bảy (Sáng 07:00–11:30, Chiều 13:00–17:00), thực hiện chuẩn mực ứng xử sư phạm và quy trình tiếp nhận hồ sơ một cửa.'),
    ('TUYEN_SINH',
     'Hỏi đáp Tuyển sinh lớp 10, Tổ hợp môn tự chọn CT 2018 và Thông tin liên hệ các bộ phận Trường THPT Phan Văn Hớn',
     'hoi-dap-tuyen-sinh-va-lien-he',
     'Địa chỉ trường tại xã Bà Điểm – huyện Hóc Môn – TP.HCM, tuyển sinh lớp 10 Chương trình GDPT 2018 và thông tin liên hệ các bộ phận trong trường.',
     'Căn cứ văn bản: Thông tư 32/2018/TT-BGDĐT, Thông tư 13/2022/TT-BGDĐT của Bộ GD&ĐT và thông tin giới thiệu Trường THPT Phan Văn Hớn.' || E'\n\n'
     || 'Địa chỉ và thông tin liên hệ các bộ phận trong trường: Trường THPT Phan Văn Hớn đặt tại xã Bà Điểm, huyện Hóc Môn, TP. Hồ Chí Minh. Các bộ phận chuyên trách gồm: Ban Giám hiệu, Văn phòng – Bộ phận hành chính một cửa (/dich-vu-cong), Bộ phận Giáo vụ, Bộ phận Giám thị – Công tác học sinh, Thư viện (/thu-vien-so), Kế toán – Tài vụ, Y tế học đường và Đoàn Thanh niên (tiếp nhận trực tuyến tại /lien-he).' || E'\n\n'
     || 'Tuyển sinh lớp 10 thực hiện theo kế hoạch hằng năm của Sở GD&ĐT TP.HCM (thông lệ chỉ tiêu — cần thầy cô Ban Tuyển sinh xác nhận theo năm tuyển sinh). Theo Thông tư 13/2022/TT-BGDĐT, học sinh học các môn bắt buộc kết hợp chọn 04 môn học lựa chọn và cụm 03 chuyên đề học tập.'),
    ('TIN_TUC',
     'Hướng dẫn sử dụng Cổng thông tin, Sổ điểm TT22, Học bạ số và Ngân hàng đề trực tuyến',
     'hoi-dap-huong-dan-su-dung-he-thong',
     'Hướng dẫn đăng nhập theo vai trò, phụ huynh xác minh liên kết học sinh, tra cứu điểm/TKB, làm đề ôn tập trực tuyến và nhập/xuất Excel.',
     'Căn cứ văn bản: Tài liệu hướng dẫn vận hành Hệ thống quản lý học vụ & cổng thông tin Trường THPT Phan Văn Hớn.' || E'\n\n'
     || 'Đăng nhập tại /login để truy cập Cổng nội bộ (/portal) và Trợ lý AI nội bộ (/portal/tro-ly-ai). Phụ huynh xem dữ liệu của con sau khi liên kết đã được Giáo vụ nhà trường xác minh. Học sinh làm đề trực tuyến tại /portal/ngan-hang-de; Giáo viên, Giáo vụ và Thủ thư hỗ trợ nhập/xuất Excel (.xlsx) có xem trước.')
) AS v(category_id, title, slug, summary, content)
ON CONFLICT (slug) DO UPDATE SET
    title = EXCLUDED.title,
    summary = EXCLUDED.summary,
    content = EXCLUDED.content,
    status = 'PUBLISHED',
    approved_revision = content_posts.revision;

INSERT INTO knowledge_sources (
    source_type, source_id, revision, title, classification, enabled, approved_by, ingest_status
)
SELECT
    'CONTENT', cp.id, cp.revision, cp.title, 'SCHOOL_KNOWLEDGE', TRUE, cp.author_id, 'READY'
FROM content_posts cp
WHERE cp.slug LIKE 'hoi-dap-%'
ON CONFLICT (source_type, source_id, revision) DO UPDATE SET
    title = EXCLUDED.title,
    enabled = TRUE,
    ingest_status = 'READY',
    ingest_error = NULL;

SELECT 'demo-school: '||(SELECT count(*) FROM ds_students WHERE status='STUDYING')||' học sinh đang học, '
    ||(SELECT count(*) FROM ds_students WHERE status='GRADUATED')||' đã tốt nghiệp, '
    ||(SELECT count(*) FROM ds_staff)||' cán bộ, '
    ||(SELECT count(*) FROM ds_guardians)||' tài khoản phụ huynh, '
    ||(SELECT count(*) FROM scores s JOIN assessments a ON a.id=s.assessment_id JOIN ds_class_map c ON c.id=a.class_id)||' dòng điểm, '
    ||(SELECT count(*) FROM timetable_entries te JOIN timetable_versions tv ON tv.id=te.version_id WHERE tv.name LIKE 'DS-TKB-%')||' tiết TKB, '
    ||(SELECT count(*) FROM book_titles WHERE external_id LIKE 'DS-BT-%')||' đầu sách giấy ('
    ||(SELECT count(*) FROM book_copies WHERE barcode LIKE 'DS-BC-%')||' bản), '
    ||(SELECT count(*) FROM library_cards WHERE card_no LIKE 'DS-TV-%')||' thẻ thư viện, '
    ||(SELECT count(*) FROM loans l JOIN ds_card_map cm ON cm.id=l.card_id)||' lượt mượn sách giấy, '
    ||(SELECT count(*) FROM lib_digital_loans dl JOIN ds_user_map u ON u.id=dl.user_id)||' lượt mượn sách số, '
    ||(SELECT count(*) FROM qb_questions WHERE source='VNHSGE' AND deleted_at IS NULL)||' câu VNHSGE, '
    ||(SELECT count(*) FROM qb_exams WHERE external_code LIKE 'DS-EXAM-%' AND deleted_at IS NULL)||' đề GV, '
    ||(SELECT count(*) FROM qb_attempts att JOIN ds_exam_map em ON em.id=att.exam_id)||' lượt làm bài';
