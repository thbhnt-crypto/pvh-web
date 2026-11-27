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
    year int, name text, grade int, teacher text, number int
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
ON CONFLICT(username) DO NOTHING;

CREATE TEMP TABLE ds_user_map ON COMMIT DROP AS
SELECT p.username,u.id FROM ds_people p JOIN users u USING(username);
CREATE UNIQUE INDEX ON ds_user_map(username);

INSERT INTO classes(academic_year_id,name,grade_level,homeroom_teacher_id,room_number,student_count)
SELECT y.id,c.name,c.grade,u.id,'DS-R'||lpad(c.number::text,2,'0'),42
FROM ds_classes c JOIN ds_year_map y ON y.y=c.year JOIN ds_user_map u ON u.username=c.teacher
ORDER BY c.year,c.name
ON CONFLICT(academic_year_id,name) DO NOTHING;

CREATE TEMP TABLE ds_class_map ON COMMIT DROP AS
SELECT p.year,p.name,c.id,c.academic_year_id
FROM ds_classes p JOIN ds_year_map m ON m.y=p.year
JOIN classes c ON c.academic_year_id=m.id AND c.name=p.name;

INSERT INTO terms(academic_year_id,name,term_number,start_date,end_date)
SELECT id,'HK1 '||y||'–'||(y+1),1,make_date(y,9,5),make_date(y+1,1,15) FROM ds_year_map
UNION ALL
SELECT id,'HK2 '||y||'–'||(y+1),2,make_date(y+1,1,16),make_date(y+1,5,31) FROM ds_year_map
ON CONFLICT(academic_year_id,term_number) DO NOTHING;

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

INSERT INTO teaching_assignments(academic_year_id,term_id,class_id,subject_id,teacher_id)
SELECT c.academic_year_id,t.id,c.id,x.subject,u.id
FROM ds_input, jsonb_to_recordset(data->'assignments') AS x(year int,class_name text,subject text,teacher text)
JOIN ds_class_map c ON c.year=x.year AND c.name=x.class_name JOIN ds_user_map u ON u.username=x.teacher
JOIN terms t ON t.academic_year_id=c.academic_year_id AND t.term_number IN (1,2)
ON CONFLICT(academic_year_id,term_id,class_id,subject_id) DO NOTHING;

SELECT 'demo-school: '||(SELECT count(*) FROM ds_students WHERE status='STUDYING')||' học sinh đang học, '
    ||(SELECT count(*) FROM ds_students WHERE status='GRADUATED')||' đã tốt nghiệp, '
    ||(SELECT count(*) FROM ds_staff)||' cán bộ, '||(SELECT count(*) FROM ds_guardians)||' tài khoản phụ huynh';
