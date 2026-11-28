-- Synthetic M12B records, keyed to the base-school maps and fixed business dates.
CREATE TEMP TABLE m12b_staff ON COMMIT DROP AS
SELECT p.*,u.id,sp.professional_rank FROM ds_staff p JOIN ds_user_map u USING(username)
JOIN staff_profiles sp ON sp.user_id=u.id;

CREATE TEMP TABLE m12b_actors ON COMMIT DROP AS
SELECT (SELECT id FROM m12b_staff WHERE role='hieu_truong') AS principal_id,
       (SELECT id FROM m12b_staff WHERE number=1) AS counselor_id;

WITH added AS (
    INSERT INTO user_role_scopes(user_id,role_id,scope_type,scope_id)
    SELECT counselor_id,'tu_van_tam_ly','GLOBAL','*' FROM m12b_actors ON CONFLICT DO NOTHING RETURNING user_id
)
UPDATE users SET security_version=security_version+1 WHERE id IN (SELECT user_id FROM added);

WITH teacher_ratings AS (
    SELECT s.id,s.number,s.professional_rank,
        (SELECT jsonb_object_agg('TC'||lpad(n::text,2,'0'),
          CASE WHEN s.number%4=0 THEN 'TOT' WHEN s.number%4=1 THEN 'KHA' ELSE 'DAT' END)
         FROM generate_series(1,15) n) AS ratings
    FROM m12b_staff s WHERE s.subject IS NOT NULL
)
INSERT INTO staff_evaluations(academic_year_id,teacher_id,framework,professional_rank,self_ratings,self_note,
    submitted_at,principal_ratings,principal_note,final_level,reviewed_by,reviewed_at,version,seed_key)
SELECT y.id,s.id,'TT20_2018',s.professional_rank,s.ratings,'Tự đánh giá theo minh chứng mô phỏng.',
    '2026-05-18T08:00:00+07',s.ratings,'Đã đối chiếu ý kiến tổ chuyên môn và minh chứng mô phỏng.',
    CASE WHEN s.number%4=0 THEN 'TOT' WHEN s.number%4=1 THEN 'KHA' ELSE 'DAT' END,
    a.principal_id,'2026-05-25T08:00:00+07',2,'M12B-EVAL'
FROM teacher_ratings s JOIN ds_year_map y ON y.y=2025 CROSS JOIN m12b_actors a
ON CONFLICT(academic_year_id,teacher_id) DO NOTHING;

-- The head teacher's own evaluation awaits the competent external authority.
INSERT INTO staff_evaluations(academic_year_id,teacher_id,framework,self_ratings,self_note,submitted_at,version,seed_key)
SELECT y.id,a.principal_id,'TT20_2018',
    (SELECT jsonb_object_agg('TC'||lpad(n::text,2,'0'),'KHA') FROM generate_series(1,15) n),
    'Minh họa tự đánh giá; chờ cấp có thẩm quyền, ngoài phạm vi hệ thống.',
    '2026-05-18T08:00:00+07',1,'M12B-EVAL'
FROM ds_year_map y CROSS JOIN m12b_actors a WHERE y.y=2025
ON CONFLICT DO NOTHING;

INSERT INTO staff_training_entries(academic_year_id,teacher_id,program,title,completed_on,periods,
    evidence_name,entered_by,seed_key)
SELECT y.id,s.id,p.program,'Bồi dưỡng '||p.label||' mô phỏng',make_date(y.y,10,2+s.number%20),
    CASE WHEN y.y=2025 THEN 40 ELSE 10+(s.number%3)*5 END,'minh-chung-m12b.pdf',s.id,'M12B-TRAIN'
FROM m12b_staff s JOIN ds_year_map y ON y.y IN (2025,2026)
CROSS JOIN (VALUES ('P1','nhiệm vụ năm học'),('P2','giáo dục địa phương'),('P3','phát triển chuyên môn')) p(program,label)
WHERE s.subject IS NOT NULL
ON CONFLICT(academic_year_id,teacher_id,program,completed_on,title) DO NOTHING;

CREATE TEMP TABLE m12b_students ON COMMIT DROP AS
SELECT u.id AS student_id,p.username,e.class_id,y.id AS year_id,
    row_number() OVER (ORDER BY p.username)::int AS number
FROM ds_students p JOIN ds_user_map u USING(username)
JOIN ds_year_map y ON y.y=2026 JOIN enrollments e ON e.student_id=u.id AND e.academic_year_id=y.id
WHERE e.status='STUDYING';

INSERT INTO counseling_appointments(academic_year_id,student_id,class_id,counselor_id,created_by,
    starts_at,ends_at,location,status,version,created_at,seed_key)
SELECT s.year_id,s.student_id,s.class_id,a.counselor_id,s.student_id,
    (CASE WHEN s.number<=24 THEN timestamptz '2026-10-02T09:00:00+07'+(s.number-1)*interval '1 day'
          ELSE timestamptz '2026-12-02T09:00:00+07'+(s.number-25)*interval '1 day' END),
    (CASE WHEN s.number<=24 THEN timestamptz '2026-10-02T09:30:00+07'+(s.number-1)*interval '1 day'
          ELSE timestamptz '2026-12-02T09:30:00+07'+(s.number-25)*interval '1 day' END),
    'Phòng tư vấn học đường',CASE WHEN s.number<=24 THEN 'COMPLETED' ELSE 'BOOKED' END,
    CASE WHEN s.number<=24 THEN 1 ELSE 0 END,'2026-09-28T08:00:00+07','M12B-COUNSEL-'||s.number
FROM m12b_students s CROSS JOIN m12b_actors a WHERE s.number<=30
ON CONFLICT(seed_key) DO NOTHING;

INSERT INTO counseling_records(appointment_id,notes,follow_up,recorded_by,recorded_at)
SELECT id,'Minh họa trao đổi về kế hoạch học tập và thích nghi môi trường.',
    'Hẹn trao đổi tiến độ theo nhu cầu học sinh.',counselor_id,ends_at
FROM counseling_appointments WHERE seed_key LIKE 'M12B-COUNSEL-%' AND status='COMPLETED'
ON CONFLICT DO NOTHING;

WITH data(n,name) AS (VALUES
    (1,'STEM và Robot'),(2,'Bóng đá'),(3,'Cầu lông'),(4,'Âm nhạc'),
    (5,'Tiếng Anh'),(6,'Nhiếp ảnh'),(7,'Sách và Tranh biện'),(8,'Tình nguyện'))
INSERT INTO school_clubs(academic_year_id,name,description,leader_id,schedule_text,capacity,status,seed_key)
SELECT y.id,d.name,'Hoạt động trải nghiệm mô phỏng có người phụ trách.',s.id,
    'Thứ Bảy 08:00–10:00',45,'OPEN','M12B-CLUB-'||d.n
FROM data d JOIN m12b_staff s ON s.number=d.n
JOIN ds_year_map y ON y.y=2026
ON CONFLICT(seed_key) DO NOTHING;

-- 250 distinct active memberships distributed among eight clubs.
INSERT INTO school_club_memberships(club_id,student_id,joined_at)
SELECT c.id,s.student_id,'2026-09-20T08:00:00+07'
FROM m12b_students s JOIN school_clubs c ON c.seed_key='M12B-CLUB-'||(1+(s.number-1)%8)
WHERE s.number<=250 AND NOT EXISTS(
    SELECT FROM school_club_memberships m WHERE m.club_id=c.id AND m.student_id=s.student_id AND m.left_at IS NULL);

INSERT INTO school_club_meetings(club_id,title,starts_at,ends_at,location)
SELECT c.id,'Sinh hoạt tháng '||d.month,
    make_timestamptz(2026,d.month,10,8,0,0,'Asia/Ho_Chi_Minh'),
    make_timestamptz(2026,d.month,10,10,0,0,'Asia/Ho_Chi_Minh'),'Phòng hoạt động CLB'
FROM school_clubs c CROSS JOIN (VALUES (10),(11)) d(month)
WHERE c.seed_key LIKE 'M12B-CLUB-%'
ON CONFLICT(club_id,starts_at) DO NOTHING;

INSERT INTO school_club_attendance(meeting_id,student_id,status,recorded_by,recorded_at)
SELECT b.id,m.student_id,CASE WHEN s.number%11=0 THEN 'ABSENT' WHEN s.number%7=0 THEN 'EXCUSED' ELSE 'PRESENT' END,
    c.leader_id,b.ends_at
FROM school_club_meetings b JOIN school_clubs c ON c.id=b.club_id AND c.seed_key LIKE 'M12B-CLUB-%'
JOIN school_club_memberships m ON m.club_id=b.club_id AND m.joined_at<=b.starts_at
JOIN m12b_students s ON s.student_id=m.student_id
ON CONFLICT DO NOTHING;

INSERT INTO sdo_reporting_periods(academic_year_id,title,kind,as_of_date,created_by,seed_key)
SELECT y.id,'Đầu năm học 2026–2027','START_YEAR','2026-10-01',a.principal_id,'M12B-START-2026'
FROM ds_year_map y CROSS JOIN m12b_actors a WHERE y.y=2026 ON CONFLICT(seed_key) DO NOTHING;

INSERT INTO sdo_reporting_periods(academic_year_id,title,kind,as_of_date,snapshot,locked_at,locked_by,version,created_by,seed_key)
SELECT y.id,'Cuối năm học 2025–2026','END_YEAR','2026-07-31',sdo_report_data(y.id,'2026-07-31'),
    '2026-08-05T08:00:00+07',a.principal_id,1,a.principal_id,'M12B-END-2025'
FROM ds_year_map y CROSS JOIN m12b_actors a WHERE y.y=2025 ON CONFLICT(seed_key) DO NOTHING;
