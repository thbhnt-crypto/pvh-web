-- Historical M11 illustrations. Keep the M3 outcomes, semester results and signoffs intact.
CREATE TEMP TABLE m11_retest_roster ON COMMIT DROP AS
WITH eligible AS (
    SELECT y.y,c.grade_level,u.username,student.student_code,a.*,
        c.homeroom_teacher_id,to_jsonb(a) AS original_annual,
        'M11-RETEST'::varchar(32) AS source
    FROM ds_year_map y JOIN student_year_results a ON a.academic_year_id=y.id
    JOIN ds_class_map m ON m.id=a.class_id AND m.year=y.y
    JOIN classes c ON c.id=a.class_id JOIN students student ON student.id=a.student_id
    JOIN users u ON u.id=a.student_id JOIN ds_students p ON p.username=u.username
    WHERE y.y IN (2024,2025) AND a.locked_at IS NOT NULL
      AND a.promotion_status='KIEM_TRA_LAI' AND a.learning_result='CHUA_DAT'
      AND a.conduct_result IN ('DAT','KHA','TOT')
), training AS (
    SELECT y.y,c.grade_level,u.username,student.student_code,a.*,
        c.homeroom_teacher_id,
        to_jsonb(a)||jsonb_build_object('conduct_result','CHUA_DAT','promotion_status','REN_LUYEN_HE'),
        'M11-TRAINING'::varchar(32)
    FROM ds_year_map y JOIN student_year_results a ON a.academic_year_id=y.id
    JOIN ds_class_map m ON m.id=a.class_id AND m.year=y.y
    JOIN classes c ON c.id=a.class_id JOIN students student ON student.id=a.student_id
    JOIN users u ON u.id=a.student_id JOIN ds_students p ON p.username=u.username
    WHERE y.y=2025 AND a.locked_at IS NOT NULL AND c.grade_level IN (10,11)
      AND a.learning_result IN ('DAT','KHA','TOT') AND a.conduct_result='DAT' AND a.promotion_status='LEN_LOP'
    ORDER BY c.name,u.username
    LIMIT 3
)
SELECT *,row_number() OVER (ORDER BY y,username)::int AS n FROM (
    SELECT * FROM eligible UNION ALL SELECT * FROM training
) cases;

INSERT INTO retest_cases(academic_year_id,student_id,class_id,original_learning,original_conduct,
    original_promotion,absence_sessions,requires_training,training_result,training_notes,guardian_confirmed,
    training_by,training_at,version,status,created_at,seed_key)
SELECT r.academic_year_id,r.student_id,r.class_id,r.learning_result,r.original_annual->>'conduct_result',
    r.original_annual->>'promotion_status',r.excused_absences+r.unexcused_absences,r.source='M11-TRAINING',
    CASE WHEN r.source='M11-TRAINING' THEN 'DAT' END,
    CASE WHEN r.source='M11-TRAINING' THEN 'Minh họa: GVCN xác nhận hoàn thành kế hoạch rèn luyện hè.' END,
    r.source='M11-TRAINING',
    CASE WHEN r.source='M11-TRAINING' THEN r.homeroom_teacher_id END,
    CASE WHEN r.source='M11-TRAINING' THEN make_timestamptz(r.y+1,7,10,8,0,0,'Asia/Ho_Chi_Minh') END,
    1,'FINALIZED',make_timestamptz(r.y+1,6,2,8,0,0,'Asia/Ho_Chi_Minh'),r.source
FROM m11_retest_roster r
ORDER BY r.y,r.username
ON CONFLICT (academic_year_id,student_id) DO NOTHING;

-- Retest subjects and simulated results are overlays. A few individual results
-- remain below 5 while the full profile still meets the annual assessment rule.
WITH subjects AS (
    SELECT r.y,r.n,r.class_id,r.grade_level,s.*,
        row_number() OVER (PARTITION BY s.academic_year_id,s.student_id ORDER BY
            (s.avg_score IS NULL),s.subject_id)::int AS subject_n,
        (SELECT count(*) FROM subject_year_results x WHERE x.academic_year_id=s.academic_year_id
            AND x.student_id=s.student_id AND x.is_complete AND x.avg_score IS NOT NULL
            AND x.subject_id<>'CHUYEN_DE') AS numeric_subjects
    FROM m11_retest_roster r JOIN retest_cases k USING(academic_year_id,student_id)
    JOIN subject_year_results s USING(academic_year_id,student_id)
    WHERE k.seed_key='M11-RETEST' AND s.subject_id<>'CHUYEN_DE' AND s.is_complete
      AND (s.avg_score<5 OR s.comment_value='CHUA_DAT')
)
INSERT INTO retest_subjects(academic_year_id,student_id,subject_id,original_score,original_comment,
    starts_at,location,score,comment_result,notes,evaluated_by,evaluated_at)
SELECT academic_year_id,student_id,subject_id,avg_score,comment_value,
    make_timestamptz(y+1,CASE WHEN grade_level=12 THEN 6 ELSE 7 END,
        (CASE WHEN grade_level=12 THEN 4 ELSE 11 END)+(subject_n-1)/4,
        7+(subject_n-1)%4*2,30,0,'Asia/Ho_Chi_Minh'),
    'Phòng kiểm tra hè '||lpad((1+n%4)::text,2,'0'),
    CASE WHEN avg_score IS NOT NULL THEN CASE WHEN n%6=0 AND subject_n=1 AND numeric_subjects>=7 THEN 4.5
        ELSE (55+(n*7+subject_n*3)%11)/10.0 END END,
    CASE WHEN comment_value IS NOT NULL THEN 'DAT' END,
    'Minh họa: kết quả kiểm tra lại dùng để xét tổng kết sau hè.',
    (SELECT a.teacher_id FROM teaching_assignments a WHERE a.academic_year_id=subjects.academic_year_id
        AND a.class_id=subjects.class_id AND a.subject_id=subjects.subject_id
        ORDER BY a.term_id NULLS LAST,a.id LIMIT 1),
    make_timestamptz(y+1,CASE WHEN grade_level=12 THEN 6 ELSE 7 END,
        CASE WHEN grade_level=12 THEN 8 ELSE 16 END,15,0,0,'Asia/Ho_Chi_Minh')
FROM subjects
ORDER BY y,n,subject_n
ON CONFLICT (academic_year_id,student_id,subject_id) DO NOTHING;

CREATE TEMP TABLE m11_retest_outcomes ON COMMIT DROP AS
WITH adjusted AS (
    SELECT r.academic_year_id,r.student_id,g.subject_id,to_jsonb(g) AS original_subject,
        to_jsonb(g)||jsonb_build_object('avg_score',coalesce(s.score,g.avg_score),
            'comment_value',coalesce(s.comment_result,g.comment_value)) AS effective_subject,
        coalesce(s.score,g.avg_score) AS score,coalesce(s.comment_result,g.comment_value) AS comment_result
    FROM m11_retest_roster r JOIN subject_year_results g USING(academic_year_id,student_id)
    LEFT JOIN retest_subjects s USING(academic_year_id,student_id,subject_id)
), aggregate AS (
    SELECT academic_year_id,student_id,
        jsonb_agg(original_subject ORDER BY subject_id) AS prior_subjects,
        jsonb_agg(effective_subject ORDER BY subject_id) AS effective_subjects,
        count(*) FILTER (WHERE comment_result='CHUA_DAT') AS comment_failures,
        count(*) FILTER (WHERE score<6.5) AS below_65,
        count(*) FILTER (WHERE score<5) AS below_5,
        count(*) FILTER (WHERE score<3.5) AS below_35,
        count(*) FILTER (WHERE score>=8) AS scores_8,
        count(*) FILTER (WHERE score>=6.5) AS scores_65,
        count(*) FILTER (WHERE score>=5) AS scores_5
    FROM adjusted
    GROUP BY academic_year_id,student_id
)
SELECT r.y,r.student_id,r.academic_year_id,r.source,r.grade_level,r.username,
       r.original_annual,combined.prior_subjects,combined.effective_subjects,
       CASE WHEN r.source='M11-TRAINING' THEN r.learning_result
            WHEN comment_failures=0 AND below_65=0 AND scores_8>=6 THEN 'TOT'
            WHEN comment_failures=0 AND below_5=0 AND scores_65>=6 THEN 'KHA'
            WHEN comment_failures<=1 AND below_35=0 AND scores_5>=6 THEN
                CASE WHEN comment_failures+below_65<=1
                       AND (scores_8>=6 OR (comment_failures=0 AND scores_8=5)) THEN 'KHA' ELSE 'DAT' END
            ELSE 'CHUA_DAT' END AS effective_learning
FROM m11_retest_roster r JOIN aggregate combined USING(academic_year_id,student_id);

DO $m11_guard$
BEGIN
    IF EXISTS (SELECT FROM m11_retest_outcomes WHERE effective_learning='CHUA_DAT') THEN
        RAISE EXCEPTION 'M11: kết quả minh họa không khớp lịch sử đã lên lớp/tốt nghiệp' USING ERRCODE='P2531';
    END IF;
END
$m11_guard$;

-- Reuse the existing signed version for these historical illustrations. This
-- stores a reference to the transcript that was archived, without issuing it again.
INSERT INTO retest_revisions(academic_year_id,student_id,revision,case_version,before_snapshot,after_snapshot,
    outcome,reason,reviewed_at,reviewed_by)
SELECT r.academic_year_id,r.student_id,signoff.revision,0,
    jsonb_build_object('annual',r.original_annual,'subjects',r.prior_subjects),
    jsonb_build_object('annual',r.original_annual||jsonb_build_object(
        'learning_result',r.effective_learning,'conduct_result',CASE WHEN r.source='M11-TRAINING' THEN 'DAT'
            ELSE r.original_annual->>'conduct_result' END,
        'promotion_status','LEN_LOP'),'subjects',r.effective_subjects),
    'LEN_LOP',CASE WHEN r.source='M11-TRAINING' THEN 'Minh họa: đánh giá lại sau rèn luyện hè đạt.'
        ELSE 'Minh họa: xét kết quả kiểm tra lại theo hồ sơ lịch sử.' END,
    make_timestamptz(r.y+1,CASE WHEN r.grade_level=12 THEN 6 ELSE 7 END,
        CASE WHEN r.grade_level=12 THEN 9 ELSE 18 END,8,0,0,'Asia/Ho_Chi_Minh'),signoff.signed_by
FROM m11_retest_outcomes r JOIN retest_cases k USING(academic_year_id,student_id)
JOIN LATERAL (SELECT s.revision,s.signed_by FROM transcript_signoffs s
    WHERE s.academic_year_id=r.academic_year_id AND s.student_id=r.student_id AND s.signed_by IS NOT NULL
    ORDER BY s.revision DESC LIMIT 1) signoff ON true
WHERE k.seed_key=r.source
ORDER BY r.y,r.username
ON CONFLICT (academic_year_id,student_id,revision) DO NOTHING;

INSERT INTO graduation_exams(academic_year_id,name,registration_opens,registration_closes,exam_date,
    technology_track,demo,created_by,created_at,seed_key)
SELECT y.id,x.name,x.opens,x.closes,x.exam_date,'CONG_NGHE_CN',true,
    (SELECT u.id FROM ds_staff p JOIN ds_user_map u USING(username) WHERE p.role='hieu_truong'),x.created_at,x.seed_key
FROM ds_year_map y JOIN (VALUES
    (2025,'Thi tốt nghiệp THPT 2026 — mô phỏng',date '2026-04-24',date '2026-05-07',date '2026-06-11',
        timestamptz '2026-04-20 08:00+07','M11-GRAD-2026'),
    (2026,'Thi tốt nghiệp THPT 2027 — mô phỏng',date '2026-11-18',date '2027-05-10',date '2027-06-24',
        timestamptz '2026-11-15 08:00+07','M11-GRAD-2027')
) x(y,name,opens,closes,exam_date,created_at,seed_key) ON y.y=x.y
ON CONFLICT DO NOTHING;

CREATE TEMP TABLE m11_graduation_roster ON COMMIT DROP AS
SELECT g.id AS exam_id,g.seed_key,g.created_by,g.academic_year_id,e.student_id,c.id AS class_id,
    c.combination_id,student.student_code,u.username,
    row_number() OVER (PARTITION BY g.id ORDER BY c.name,u.username)::int AS n
FROM graduation_exams g JOIN enrollments e ON e.academic_year_id=g.academic_year_id
JOIN ds_year_map y ON y.id=e.academic_year_id
JOIN ds_class_map m ON m.id=e.class_id AND m.year=y.y
JOIN classes c ON c.id=e.class_id AND c.grade_level=12
JOIN students student ON student.id=e.student_id JOIN users u ON u.id=student.id
JOIN ds_students p ON p.username=u.username
WHERE (g.seed_key='M11-GRAD-2026' AND e.status='GRADUATED')
   OR (g.seed_key='M11-GRAD-2027' AND e.status='STUDYING');

WITH choices AS (
    SELECT p.*,ARRAY(SELECT exam_code FROM (
              SELECT CASE WHEN s.subject_id='CONG_NGHE' THEN 'CONG_NGHE_CN' ELSE s.subject_id END AS exam_code
              FROM subject_combination_items s WHERE s.combination_id=p.combination_id
                AND s.subject_id IN ('LY','HOA','SINH','DIA','GDCD','TIN_HOC','CONG_NGHE')
              UNION SELECT 'SU' UNION SELECT 'ANH'
            ) electives ORDER BY CASE WHEN exam_code='ANH' THEN 2 WHEN exam_code='SU' THEN 1 ELSE 0 END, exam_code) AS options
    FROM m11_graduation_roster p
), selected AS (
    SELECT c.*,
        c.options[1+(c.n%cardinality(c.options))] AS first,
        c.options[1+((c.n+1)%cardinality(c.options))] AS second
    FROM choices c
)
INSERT INTO graduation_candidates(exam_id,academic_year_id,student_id,class_id,elective_first,elective_second,
    has_application,has_photo,identity_verified,verified_at,reviewed_by,version,status)
SELECT exam_id,academic_year_id,student_id,class_id,
    CASE WHEN seed_key='M11-GRAD-2026' OR n>24 THEN first END,
    CASE WHEN seed_key='M11-GRAD-2026' OR n>24 THEN second END,
    seed_key='M11-GRAD-2026' OR n>132,seed_key='M11-GRAD-2026' OR n>132,seed_key='M11-GRAD-2026' OR n>132,
    CASE WHEN seed_key='M11-GRAD-2026' THEN timestamptz '2026-05-05 08:00+07'
        WHEN n>132 THEN timestamptz '2026-11-24 08:00+07' END,
    CASE WHEN seed_key='M11-GRAD-2026' OR n>132 THEN created_by END,
    CASE WHEN seed_key='M11-GRAD-2026' OR n>132 THEN 2 WHEN n>24 THEN 1 ELSE 0 END,
    CASE WHEN seed_key='M11-GRAD-2026' OR n>132 THEN 'VERIFIED' WHEN n>24 THEN 'REGISTERED' ELSE 'NOT_REGISTERED' END
FROM selected
ORDER BY seed_key,n
ON CONFLICT (exam_id,student_id) DO NOTHING;

-- 2023–2024 grade 10 predates the demo activity dataset. Keep this illustrative
-- transcript summary in the graduation module; it does not synthesize detail grades.
INSERT INTO graduation_archive_years(exam_id,student_id,grade_level,year_label,average,learning_result,
    conduct_result,absence_sessions,promotion_status,source_note)
SELECT p.exam_id,p.student_id,10,'2023–2024',(620+((p.n*17)%201))/100.0,
    CASE WHEN (620+((p.n*17)%201))>=800 THEN 'TOT' ELSE 'KHA' END,
    CASE WHEN p.n%5=0 THEN 'KHA' ELSE 'TOT' END,p.n%9,'LEN_LOP','Minh họa — dữ liệu trước năm seed'
FROM m11_graduation_roster p
WHERE p.seed_key='M11-GRAD-2026' AND NOT EXISTS (SELECT FROM enrollments e JOIN classes c ON c.id=e.class_id
    JOIN academic_years y ON y.id=e.academic_year_id
    WHERE e.student_id=p.student_id AND c.grade_level=10 AND y.start_date<date '2025-09-01')
ORDER BY p.n
ON CONFLICT DO NOTHING;

WITH yearly AS (
    SELECT grade.grade_level,p.student_id,
        round(avg(coalesce((overlay.subject->>'avg_score')::numeric,base.avg_score)),2) AS average
    FROM m11_graduation_roster p
    JOIN enrollments e ON e.student_id=p.student_id
    JOIN classes grade ON grade.id=e.class_id AND grade.grade_level IN (11,12)
    JOIN ds_year_map y ON y.id=e.academic_year_id AND y.y=2025-(12-grade.grade_level)
    JOIN subject_year_results base ON base.academic_year_id=e.academic_year_id AND base.student_id=e.student_id
      AND base.avg_score IS NOT NULL AND base.subject_id<>'CHUYEN_DE'
    LEFT JOIN LATERAL (
      SELECT part AS subject FROM retest_revisions rv
      JOIN retest_cases k USING (academic_year_id,student_id)
      CROSS JOIN LATERAL jsonb_array_elements(rv.after_snapshot->'subjects') part
      WHERE rv.student_id=p.student_id AND rv.academic_year_id=e.academic_year_id
        AND k.seed_key IN ('M11-RETEST','M11-TRAINING') AND part->>'subject_id'=base.subject_id
      ORDER BY rv.revision DESC LIMIT 1
    ) overlay ON true
    WHERE p.seed_key='M11-GRAD-2026'
    GROUP BY p.student_id,grade.grade_level
), result AS (
    SELECT p.*,d.elective_first,d.elective_second,
        n1.score AS math,n2.score AS literature,n3.score AS elective_1,n4.score AS elective_2,
        round((a.average+b.average*2+c.average*3)/6,2) AS school_average,
        (n1.score+n2.score+n3.score+n4.score)/4 AS exam_average
    FROM m11_graduation_roster p JOIN graduation_candidates d USING (exam_id,student_id)
    JOIN graduation_archive_years a USING (exam_id,student_id)
    JOIN yearly b ON b.student_id=p.student_id AND b.grade_level=11
    JOIN yearly c ON c.student_id=p.student_id AND c.grade_level=12
    CROSS JOIN LATERAL (SELECT (58+p.n*7%34)/10.0 AS score) n1
    CROSS JOIN LATERAL (SELECT (62+p.n*11%27)/10.0 AS score) n2
    CROSS JOIN LATERAL (SELECT (56+p.n*13%39)/10.0 AS score) n3
    CROSS JOIN LATERAL (SELECT (60+p.n*19%33)/10.0 AS score) n4
    WHERE p.seed_key='M11-GRAD-2026' AND d.status='VERIFIED'
)
UPDATE graduation_candidates d
SET exam_number='TN26-'||lpad(r.n::text,4,'0'),
    exam_scores=jsonb_build_array(
        jsonb_build_object('subjectId','TOAN','score',r.math),
        jsonb_build_object('subjectId','VAN','score',r.literature),
        jsonb_build_object('subjectId',r.elective_first,'score',r.elective_1),
        jsonb_build_object('subjectId',r.elective_second,'score',r.elective_2)
    ),exam_average=round(r.exam_average,2),school_average=r.school_average,
    graduation_score=round((r.exam_average+r.school_average)/2,2),recommended_graduated=true,
    decision_reference='DEMO/M11/TN-2026',decision_date=date '2026-07-03',
    result_at=timestamptz '2026-07-01 08:00+07',decided_at=timestamptz '2026-07-03 08:00+07',version=4,status='DECIDED'
FROM result r WHERE r.exam_id=d.exam_id AND r.student_id=d.student_id;

INSERT INTO year_rollover_graduations(academic_year_id,student_id,graduated,decision_reference,recorded_by,recorded_at,seed_key)
SELECT c.academic_year_id,c.student_id,true,c.decision_reference,g.created_by,c.decided_at,'M11-GRAD-2026'
FROM graduation_candidates c JOIN graduation_exams g ON g.id=c.exam_id
WHERE g.seed_key='M11-GRAD-2026' AND c.status='DECIDED' AND c.decision_reference='DEMO/M11/TN-2026'
ORDER BY c.student_id
ON CONFLICT (academic_year_id,student_id) DO NOTHING;
