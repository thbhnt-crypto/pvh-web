-- Read-only checks and deterministic checksums for M11 demo fixtures.
WITH cases AS (
    SELECT k.*,a.learning_result AS base_learning,a.conduct_result AS base_conduct,
        a.promotion_status AS base_promotion,a.locked_at,s.student_code,c.grade_level,
        extract(year FROM y.start_date)::int AS start_year
    FROM retest_cases k JOIN student_year_results a USING (academic_year_id,student_id)
    JOIN students s ON s.id=k.student_id JOIN classes c ON c.id=k.class_id
    JOIN academic_years y ON y.id=k.academic_year_id
    WHERE k.seed_key IN ('M11-RETEST','M11-TRAINING')
), subject_rows AS (
    SELECT r.*,k.start_year,k.student_code,k.seed_key,base.avg_score,base.comment_value,
        m.evaluation_mode
    FROM retest_subjects r JOIN cases k USING (academic_year_id,student_id)
    JOIN subject_year_results base USING (academic_year_id,student_id,subject_id)
    JOIN subjects m ON m.id=r.subject_id
), revisions AS (
    SELECT r.*,k.student_code,k.start_year,k.seed_key,sg.signed_by,sg.signed_at
    FROM retest_revisions r JOIN cases k USING (academic_year_id,student_id)
    JOIN transcript_signoffs sg USING (academic_year_id,student_id,revision)
), candidates AS (
    SELECT c.*,g.seed_key,candidate.student_code,candidate.enrollment_year,
      e.status AS enrollment_status,k.grade_level,k.combination_id,g.technology_track,y.is_current
    FROM graduation_candidates c JOIN graduation_exams g ON g.id=c.exam_id
    JOIN students candidate ON candidate.id=c.student_id
    JOIN enrollments e ON e.academic_year_id=c.academic_year_id AND e.student_id=c.student_id AND e.class_id=c.class_id
    JOIN classes k ON k.id=c.class_id JOIN academic_years y ON y.id=c.academic_year_id
    WHERE g.seed_key IN ('M11-GRAD-2026','M11-GRAD-2027')
), historic AS (
    SELECT * FROM candidates WHERE seed_key='M11-GRAD-2026'
), current_cohort AS (
    SELECT * FROM candidates WHERE seed_key='M11-GRAD-2027'
), archives AS (
    SELECT a.*,c.student_code FROM graduation_archive_years a
    JOIN historic c USING (exam_id,student_id)
), decisions AS (
    SELECT d.*,c.student_code FROM year_rollover_graduations d JOIN historic c USING(academic_year_id,student_id)
    WHERE d.seed_key='M11-GRAD-2026'
), checks AS (
    SELECT 'DL-M11-01' AS code,
      (SELECT count(*) FROM cases WHERE seed_key='M11-RETEST' AND start_year=2024)=13
      AND (SELECT count(*) FROM cases WHERE seed_key='M11-RETEST' AND start_year=2025)=11
      AND NOT EXISTS (SELECT FROM cases WHERE locked_at IS NULL OR absence_sessions>45 OR
        (seed_key='M11-RETEST' AND (original_learning<>'CHUA_DAT' OR original_promotion<>'KIEM_TRA_LAI'
        OR original_learning IS DISTINCT FROM base_learning OR original_conduct IS DISTINCT FROM base_conduct
        OR original_promotion IS DISTINCT FROM base_promotion))) AS passed
    UNION ALL SELECT 'DL-M11-02',
      NOT EXISTS (SELECT FROM cases c WHERE c.seed_key='M11-RETEST' AND NOT EXISTS (
        SELECT FROM subject_rows s WHERE s.academic_year_id=c.academic_year_id AND s.student_id=c.student_id))
      AND EXISTS (SELECT FROM subject_rows WHERE score>=5)
      AND EXISTS (SELECT FROM subject_rows WHERE score<5)
      AND NOT EXISTS (SELECT FROM subject_rows WHERE seed_key<>'M11-RETEST' OR starts_at IS NULL OR evaluated_at<starts_at
        OR original_score IS DISTINCT FROM avg_score OR original_comment IS DISTINCT FROM comment_value
        OR (evaluation_mode='SCORE' AND (original_score IS NULL OR original_score>=5 OR score IS NULL OR comment_result IS NOT NULL))
        OR (evaluation_mode='COMMENT' AND (original_comment IS DISTINCT FROM 'CHUA_DAT' OR comment_result IS NULL OR score IS NOT NULL)))
    UNION ALL SELECT 'DL-M11-03',
      (SELECT count(*) FROM cases WHERE seed_key='M11-TRAINING') BETWEEN 2 AND 3
      AND NOT EXISTS (SELECT FROM cases WHERE seed_key='M11-TRAINING' AND (
          NOT requires_training OR original_conduct<>'CHUA_DAT' OR original_promotion<>'REN_LUYEN_HE'
          OR training_result IS DISTINCT FROM 'DAT' OR NOT guardian_confirmed OR base_conduct<>'DAT'
          OR base_promotion<>'LEN_LOP' OR training_notes NOT LIKE 'Minh họa:%'))
    UNION ALL SELECT 'DL-M11-04',
      (SELECT count(*) FROM revisions)=(SELECT count(*) FROM cases)
      AND NOT EXISTS (SELECT FROM cases WHERE status<>'FINALIZED')
      AND NOT EXISTS (SELECT FROM revisions v WHERE signed_at IS NULL OR outcome<>'LEN_LOP' OR reason NOT LIKE 'Minh họa:%'
        OR after_snapshot->'annual'->>'promotion_status' IS DISTINCT FROM 'LEN_LOP'
        OR after_snapshot->'annual'->>'learning_result' NOT IN ('DAT','KHA','TOT')
        OR before_snapshot->'subjects' IS DISTINCT FROM (
            SELECT jsonb_agg(to_jsonb(x) ORDER BY x.subject_id) FROM subject_year_results x
            WHERE x.academic_year_id=v.academic_year_id AND x.student_id=v.student_id))
      AND NOT EXISTS (SELECT FROM subject_rows s JOIN revisions v USING(academic_year_id,student_id)
        WHERE NOT EXISTS (
            SELECT FROM jsonb_array_elements(v.after_snapshot->'subjects') AS part
            WHERE part->>'subject_id'=s.subject_id AND (part->>'avg_score')::numeric IS NOT DISTINCT FROM s.score
              AND part->>'comment_value' IS NOT DISTINCT FROM s.comment_result))
    UNION ALL SELECT 'DL-M11-05',
      (SELECT count(*) FROM historic)=168 AND (SELECT count(*) FROM decisions)=168
      AND NOT EXISTS (SELECT FROM historic a LEFT JOIN decisions d USING(academic_year_id,student_id)
        WHERE a.grade_level<>12 OR a.is_current OR a.enrollment_status<>'GRADUATED' OR a.status<>'DECIDED'
          OR a.recommended_graduated IS DISTINCT FROM true OR d.graduated IS DISTINCT FROM true
          OR d.decision_reference IS DISTINCT FROM a.decision_reference OR a.exam_number IS NULL
          OR a.exam_scores IS NULL OR jsonb_array_length(a.exam_scores)<>4
          OR NOT (a.exam_scores @> jsonb_build_array(jsonb_build_object('subjectId','TOAN'),
                jsonb_build_object('subjectId','VAN'),jsonb_build_object('subjectId',a.elective_first),
                jsonb_build_object('subjectId',a.elective_second)))
          OR EXISTS (SELECT FROM jsonb_array_elements(a.exam_scores) score WHERE (score->>'score')::numeric NOT BETWEEN 1.01 AND 10)
          OR a.graduation_score IS NULL OR a.graduation_score<5
          OR a.graduation_score IS DISTINCT FROM (
            SELECT round((sum((s->>'score')::numeric)+a.incentive_points)/8+a.school_average/2+a.priority_points,2)
            FROM jsonb_array_elements(a.exam_scores) s))
    UNION ALL SELECT 'DL-M11-06',
      (SELECT count(*) FROM archives WHERE grade_level=10 AND year_label='2023–2024'
            AND source_note='Minh họa — dữ liệu trước năm seed')=168
      AND (SELECT count(*) FROM historic h JOIN cases c USING(academic_year_id,student_id)
           JOIN revisions r USING(academic_year_id,student_id)
           WHERE c.seed_key='M11-RETEST' AND r.outcome='LEN_LOP' AND c.base_promotion='KIEM_TRA_LAI')=5
    UNION ALL SELECT 'DL-M11-07',
      (SELECT count(*) FROM current_cohort)=168
      AND (SELECT count(*) FROM current_cohort WHERE status='NOT_REGISTERED')=24
      AND (SELECT count(*) FROM current_cohort WHERE status='REGISTERED')=108
      AND (SELECT count(*) FROM current_cohort WHERE status='VERIFIED')=36
      AND NOT EXISTS (SELECT FROM current_cohort WHERE grade_level<>12 OR enrollment_status<>'STUDYING'
         OR NOT is_current OR exam_scores IS NOT NULL OR decision_reference IS NOT NULL)
    UNION ALL SELECT 'DL-M11-08',
      NOT EXISTS (SELECT FROM candidates c CROSS JOIN LATERAL (VALUES (c.elective_first),(c.elective_second)) picks(subject_id)
          WHERE c.status<>'NOT_REGISTERED' AND (picks.subject_id IS NULL OR (picks.subject_id NOT IN ('ANH','SU')
            AND NOT EXISTS (SELECT FROM subject_combination_items k WHERE k.combination_id=c.combination_id
               AND (k.subject_id=picks.subject_id OR (k.subject_id='CONG_NGHE' AND picks.subject_id=c.technology_track))))))
), canonical AS (
    SELECT 'retest_cases' AS section,((to_jsonb(k)-ARRAY['academic_year_id','student_id','class_id','training_by'])
            ||jsonb_build_object('student',c.student_code,'year',c.start_year,'reviewer',u.username))::text AS row_value
    FROM retest_cases k JOIN cases c USING(academic_year_id,student_id) LEFT JOIN users u ON u.id=k.training_by
    UNION ALL
    SELECT 'retest_subjects',((to_jsonb(s)-ARRAY['academic_year_id','student_id','evaluated_by','avg_score','comment_value'])
            ||jsonb_build_object('reviewer',u.username))::text
    FROM subject_rows s LEFT JOIN users u ON u.id=s.evaluated_by
    UNION ALL
    SELECT 'retest_revisions',jsonb_build_object(
        'student',v.student_code,'year',v.start_year,'revision',v.revision,'case_version',v.case_version,
        'outcome',v.outcome,'reason',v.reason,'reviewed_at',v.reviewed_at,'reviewer',u.username,
        'original_annual',(v.before_snapshot->'annual')-ARRAY['academic_year_id','student_id','class_id'],
        'effective_annual',(v.after_snapshot->'annual')-ARRAY['academic_year_id','student_id','class_id'],
        'original_subjects',(SELECT jsonb_agg(p-ARRAY['academic_year_id','student_id'] ORDER BY p->>'subject_id')
            FROM jsonb_array_elements(v.before_snapshot->'subjects') p),
        'effective_subjects',(SELECT jsonb_agg(p-ARRAY['academic_year_id','student_id'] ORDER BY p->>'subject_id')
            FROM jsonb_array_elements(v.after_snapshot->'subjects') p))::text
    FROM revisions v LEFT JOIN users u ON u.id=v.reviewed_by
    UNION ALL
    SELECT 'exams',((to_jsonb(g)-ARRAY['id','academic_year_id','created_by'])||jsonb_build_object('author',u.username))::text
    FROM graduation_exams g LEFT JOIN users u ON u.id=g.created_by WHERE g.seed_key IN ('M11-GRAD-2026','M11-GRAD-2027')
    UNION ALL
    SELECT 'candidates',((to_jsonb(c)-ARRAY['exam_id','academic_year_id','student_id','class_id','reviewed_by','combination_id'])
           ||jsonb_build_object('class',cls.name,'reviewer',u.username))::text
    FROM candidates c JOIN classes cls ON cls.id=c.class_id LEFT JOIN users u ON u.id=c.reviewed_by
    UNION ALL
    SELECT 'archive_years',(to_jsonb(a)-ARRAY['exam_id','student_id'])::text FROM archives a
    UNION ALL
    SELECT 'graduation_decisions',((to_jsonb(d)-ARRAY['academic_year_id','student_id','recorded_by'])
           ||jsonb_build_object('author',u.username))::text
    FROM decisions d LEFT JOIN users u ON u.id=d.recorded_by
), totals AS (
    SELECT section,count(*) AS rows,encode(sha256(convert_to(string_agg(row_value,E'\n'
        ORDER BY row_value COLLATE "C"),'UTF8')),'hex') AS checksum
    FROM canonical GROUP BY section
)
SELECT jsonb_build_object(
    'checks',(SELECT jsonb_object_agg(code,passed) FROM checks),
    'tables',(SELECT jsonb_object_agg(section,jsonb_build_object('rows',rows,'sha256',checksum)) FROM totals),
    'overallSha256',(SELECT encode(sha256(convert_to(string_agg(section||':'||checksum,E'\n'
        ORDER BY section COLLATE "C"),'UTF8')),'hex') FROM totals));
