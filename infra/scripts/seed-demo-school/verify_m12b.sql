WITH school_staff AS (
    SELECT s.*,u.username FROM staff_profiles s JOIN users u ON u.id=s.user_id
    WHERE u.code='DS-'||u.username AND u.username LIKE 'demo_school_staff_%'
), evaluation AS (
    SELECT e.*,y.name AS year_name,u.username,reviewer.username AS reviewer_name,s.position
    FROM staff_evaluations e JOIN academic_years y ON y.id=e.academic_year_id
    JOIN school_staff s ON s.user_id=e.teacher_id JOIN users u ON u.id=e.teacher_id
    LEFT JOIN users reviewer ON reviewer.id=e.reviewed_by WHERE e.seed_key='M12B-EVAL'
), counseling AS (
    SELECT a.*,u.username AS student_name,c.username AS counselor_name,s.username AS creator_name
    FROM counseling_appointments a JOIN users u ON u.id=a.student_id JOIN users c ON c.id=a.counselor_id
    LEFT JOIN users s ON s.id=a.created_by WHERE a.seed_key LIKE 'M12B-COUNSEL-%'
), clubs AS (
    SELECT c.*,u.username AS leader_name,y.name AS year_name FROM school_clubs c JOIN users u ON u.id=c.leader_id
    JOIN academic_years y ON y.id=c.academic_year_id WHERE c.seed_key LIKE 'M12B-CLUB-%'
), reports AS (
    SELECT p.*,y.name AS year_name,creator.username AS creator_name,locker.username AS locker_name
    FROM sdo_reporting_periods p JOIN academic_years y ON y.id=p.academic_year_id
    LEFT JOIN users creator ON creator.id=p.created_by LEFT JOIN users locker ON locker.id=p.locked_by
    WHERE p.seed_key IN ('M12B-START-2026','M12B-END-2025')
), checks AS (
    SELECT 'DL-M12B-01' AS code,
      (SELECT count(*) FROM evaluation WHERE position<>'HIEU_TRUONG' AND reviewed_at IS NOT NULL)=42
      AND (SELECT count(*) FROM evaluation WHERE position='HIEU_TRUONG' AND reviewed_at IS NULL)=1
      AND NOT EXISTS(SELECT FROM evaluation WHERE framework<>'TT20_2018'
          OR (SELECT count(*) FROM jsonb_object_keys(self_ratings))<>15)
      AND (SELECT count(*) FROM staff_training_entries WHERE seed_key='M12B-TRAIN')=252 AS passed
    UNION ALL SELECT 'DL-M12B-02',
      NOT EXISTS (SELECT FROM school_staff s WHERE s.main_subject_id IS NOT NULL
         AND (SELECT sum(periods) FROM staff_training_entries t JOIN academic_years y ON y.id=t.academic_year_id
           WHERE t.teacher_id=s.user_id AND t.seed_key='M12B-TRAIN' AND extract(year FROM y.start_date)=2025) IS DISTINCT FROM 120)
    UNION ALL SELECT 'DL-M12B-03',
      (SELECT count(*) FROM counseling)=30 AND (SELECT count(*) FROM counseling WHERE status='COMPLETED')=24
      AND (SELECT count(*) FROM counseling_records r JOIN counseling c ON c.id=r.appointment_id)=24
      AND NOT EXISTS(SELECT FROM counseling c WHERE NOT EXISTS(SELECT FROM user_role_scopes g WHERE g.user_id=c.counselor_id
           AND g.role_id='tu_van_tam_ly' AND g.scope_type='GLOBAL' AND g.scope_id='*'))
    UNION ALL SELECT 'DL-M12B-04',
      NOT EXISTS(SELECT FROM counseling a JOIN counseling b ON a.id<b.id
           AND a.status<>'CANCELLED' AND b.status<>'CANCELLED'
           AND (a.student_id=b.student_id OR a.counselor_id=b.counselor_id)
           AND a.starts_at<b.ends_at AND a.ends_at>b.starts_at)
      AND NOT EXISTS(SELECT FROM counseling a WHERE NOT EXISTS(SELECT FROM enrollments e WHERE e.student_id=a.student_id
            AND e.class_id=a.class_id AND e.academic_year_id=a.academic_year_id AND e.status='STUDYING'))
    UNION ALL SELECT 'DL-M12B-05',
      (SELECT count(*) FROM clubs)=8
      AND (SELECT count(*) FROM school_club_memberships m JOIN clubs c ON c.id=m.club_id WHERE m.left_at IS NULL)=250
      AND NOT EXISTS(SELECT FROM clubs c WHERE (SELECT count(*) FROM school_club_memberships m WHERE m.club_id=c.id AND m.left_at IS NULL)>c.capacity)
    UNION ALL SELECT 'DL-M12B-06',
      (SELECT count(*) FROM school_club_meetings b JOIN clubs c ON c.id=b.club_id)=16
      AND (SELECT count(*) FROM school_club_attendance a JOIN school_club_meetings b ON b.id=a.meeting_id JOIN clubs c ON c.id=b.club_id)=500
      AND NOT EXISTS(SELECT FROM school_club_attendance a JOIN school_club_meetings b ON b.id=a.meeting_id JOIN clubs c ON c.id=b.club_id
          WHERE NOT EXISTS(SELECT FROM school_club_memberships m WHERE m.club_id=b.club_id AND m.student_id=a.student_id
              AND m.joined_at<=b.starts_at AND (m.left_at IS NULL OR m.left_at>b.starts_at)))
    UNION ALL SELECT 'DL-M12B-07',
      (SELECT count(*) FROM reports)=2
      AND (SELECT count(*) FROM reports WHERE seed_key='M12B-END-2025' AND locked_at IS NOT NULL AND snapshot IS NOT NULL)=1
      AND (SELECT count(*) FROM reports WHERE seed_key='M12B-START-2026' AND locked_at IS NULL)=1
      AND NOT EXISTS(SELECT FROM reports p WHERE (SELECT count(*) FROM jsonb_object_keys(
            coalesce(p.snapshot,sdo_report_data(p.academic_year_id,p.as_of_date))))<>4)
    UNION ALL SELECT 'DL-M12B-08',
      NOT EXISTS(SELECT FROM reports p WHERE (SELECT sum((r->>'students')::int) FROM jsonb_array_elements(
          coalesce(p.snapshot,sdo_report_data(p.academic_year_id,p.as_of_date))->'ENROLLMENT') r)<>504)
), canonical AS (
    SELECT 'evaluations' AS section,
      (to_jsonb(e)-ARRAY['academic_year_id','teacher_id','reviewed_by'])::text AS row_value FROM evaluation e
    UNION ALL SELECT 'training',
      ((to_jsonb(t)-ARRAY['id','academic_year_id','teacher_id','entered_by'])||
       jsonb_build_object('teacher',u.username,'year',y.name,'entered_by',a.username))::text
      FROM staff_training_entries t JOIN users u ON u.id=t.teacher_id JOIN academic_years y ON y.id=t.academic_year_id
      LEFT JOIN users a ON a.id=t.entered_by WHERE t.seed_key='M12B-TRAIN'
    UNION ALL SELECT 'counseling',
      (to_jsonb(a)-ARRAY['id','academic_year_id','student_id','class_id','counselor_id','created_by'])::text FROM counseling a
    UNION ALL SELECT 'counseling_records',
      jsonb_build_array(c.seed_key,r.notes,r.follow_up,u.username,r.recorded_at)::text
      FROM counseling_records r JOIN counseling c ON c.id=r.appointment_id LEFT JOIN users u ON u.id=r.recorded_by
    UNION ALL SELECT 'clubs',
      (to_jsonb(c)-ARRAY['id','academic_year_id','leader_id'])::text FROM clubs c
    UNION ALL SELECT 'club_memberships',
      jsonb_build_array(c.seed_key,u.username,m.joined_at,m.left_at)::text FROM school_club_memberships m
      JOIN clubs c ON c.id=m.club_id JOIN users u ON u.id=m.student_id
    UNION ALL SELECT 'club_meetings',
      (to_jsonb(b)-ARRAY['id','club_id']||jsonb_build_object('club',c.seed_key))::text
      FROM school_club_meetings b JOIN clubs c ON c.id=b.club_id
    UNION ALL SELECT 'club_attendance',
      jsonb_build_array(c.seed_key,b.starts_at,u.username,a.status,r.username,a.recorded_at)::text
      FROM school_club_attendance a JOIN school_club_meetings b ON b.id=a.meeting_id JOIN clubs c ON c.id=b.club_id
      JOIN users u ON u.id=a.student_id LEFT JOIN users r ON r.id=a.recorded_by
    UNION ALL SELECT 'report_periods',
      (to_jsonb(p)-ARRAY['id','academic_year_id','locked_by','created_by'])::text FROM reports p
), hashes AS (
    SELECT section,count(*) AS rows,encode(sha256(convert_to(string_agg(row_value,E'\n' ORDER BY row_value COLLATE "C"),'UTF8')),'hex') AS sha256
    FROM canonical GROUP BY section
)
SELECT jsonb_build_object('checks',(SELECT jsonb_object_agg(code,passed) FROM checks),
    'tables',(SELECT jsonb_object_agg(section,jsonb_build_object('rows',rows,'sha256',sha256)) FROM hashes),
    'overallSha256',(SELECT encode(sha256(convert_to(string_agg(section||':'||sha256,E'\n' ORDER BY section COLLATE "C"),'UTF8')),'hex') FROM hashes));
