-- Read-only acceptance and canonical checksums for the M10 demo seed.
WITH cohort AS (
    SELECT a.* FROM admission_applications a JOIN admission_campaigns c ON c.id=a.campaign_id
    WHERE c.seed_key='M10-2026'
), enrolled AS (
    SELECT e.student_id,e.class_id,s.code AS combination FROM admission_campaigns c
    JOIN enrollments e ON e.academic_year_id=c.academic_year_id AND e.status='STUDYING'
    JOIN classes cl ON cl.id=e.class_id AND cl.grade_level=10 AND cl.room_number LIKE 'DS-R%'
    JOIN subject_combinations s ON s.id=cl.combination_id WHERE c.seed_key='M10-2026'
), matched AS (
    SELECT a.id FROM cohort a JOIN admission_campaigns c ON c.id=a.campaign_id
    JOIN admission_placement_classes p ON p.campaign_id=c.id AND p.class_name=a.class_name
    JOIN enrolled e ON e.student_id=a.student_id AND e.class_id=p.published_class_id AND e.combination=a.assigned_combination
    JOIN student_subject_choices ch ON ch.student_id=e.student_id AND ch.academic_year_id=c.academic_year_id
    JOIN subject_combinations sc ON sc.id=ch.combination_id AND sc.code=e.combination
    WHERE a.status='DA_NHAP_HOC'
), checks AS (
    SELECT 'DL-M10-01' AS code, (SELECT count(*) FROM cohort)=185
        AND (SELECT count(*) FROM cohort WHERE status='DA_NHAP_HOC')=168
        AND (SELECT count(*) FROM cohort WHERE status='KHONG_NHAP_HOC' AND reason IS NOT NULL AND student_id IS NULL)=17 AS passed
    UNION ALL SELECT 'DL-M10-02',
        (SELECT count(*) FROM enrolled)=168 AND (SELECT count(*) FROM matched)=168
        AND (SELECT count(DISTINCT student_id) FROM cohort)=168 AND NOT EXISTS (SELECT FROM cohort WHERE lookup_hash IS NOT NULL)
    UNION ALL SELECT 'DL-M10-03',
        (SELECT count(*) FROM (SELECT class_name FROM cohort WHERE class_name IS NOT NULL
                             GROUP BY class_name HAVING count(*)=42 AND count(DISTINCT assigned_combination)=1) t)=4
    UNION ALL SELECT 'DL-M10-04',
        EXISTS (SELECT FROM admission_campaigns a JOIN academic_years y ON y.id=a.academic_year_id
                WHERE a.seed_key='M10-2027' AND a.status='OPEN' AND a.demo AND a.quota=180 AND NOT y.is_current
                  AND (SELECT count(*) FROM terms t WHERE t.academic_year_id=y.id)=2
                  AND (SELECT count(*) FROM admission_offers o WHERE o.campaign_id=a.id AND o.quota=45)=4)
    UNION ALL SELECT 'DL-M10-05',
        (SELECT count(*) FROM year_rollover_runs WHERE seed_key IN ('M10-2024-2025','M10-2025-2026')
            AND status='CONFIRMED' AND promoted>0 AND assignment_count>0 AND undo_deadline IS NULL)=2
        AND NOT EXISTS (SELECT FROM year_rollover_closed_years c JOIN year_rollover_runs r ON r.id=c.run_id
            WHERE r.seed_key IS NOT NULL)
        AND EXISTS (SELECT FROM admission_campaigns a JOIN academic_years y ON y.id=a.academic_year_id AND y.is_current
            WHERE a.seed_key='M10-2026')
    UNION ALL SELECT 'DL-M10-06',
        (SELECT count(DISTINCT type) FROM admission_public_news WHERE seed_key='M10-PUBLIC' AND year=2026)=4
        AND (SELECT count(DISTINCT year) FROM admission_public_news WHERE type='CUTOFF' AND seed_key='M10-PUBLIC')=3
    UNION ALL SELECT 'DL-M10-07',
        EXISTS(SELECT FROM admission_sync_logs l JOIN admission_campaigns a ON a.id=l.campaign_id
            WHERE a.seed_key='M10-2026' AND l.source='FILE' AND l.status='SUCCESS' AND l.inserted=185)
), canonical AS (
    SELECT 'campaigns' AS section, (to_jsonb(a)-ARRAY['id','academic_year_id','created_by'])::text AS row_value
    FROM admission_campaigns a WHERE a.seed_key IN ('M10-2026','M10-2027')
    UNION ALL
    SELECT 'offers',jsonb_build_array(a.seed_key,o.combination_code,o.quota,o.specialization_codes)::text
    FROM admission_offers o JOIN admission_campaigns a ON a.id=o.campaign_id WHERE a.seed_key IN ('M10-2026','M10-2027')
    UNION ALL
    SELECT 'placement',jsonb_build_array(a.seed_key,p.class_name,p.combination_code,u.username)::text
    FROM admission_placement_classes p JOIN admission_campaigns a ON a.id=p.campaign_id
    LEFT JOIN users u ON u.id=p.teacher_id WHERE a.seed_key='M10-2026'
    UNION ALL
    SELECT 'applications',((to_jsonb(a)-ARRAY['id','campaign_id','student_id','lookup_hash','lookup_queued_at'])
        || jsonb_build_object('student',s.student_code))::text
    FROM cohort a LEFT JOIN students s ON s.id=a.student_id
    UNION ALL
    SELECT 'sync_logs',(to_jsonb(l)-ARRAY['id','campaign_id'])::text FROM admission_sync_logs l
    JOIN admission_campaigns a ON a.id=l.campaign_id WHERE a.seed_key='M10-2026'
    UNION ALL
    SELECT 'history',(to_jsonb(r)-ARRAY['id','source_year_id','target_year_id'])::text
    FROM year_rollover_runs r WHERE seed_key IN ('M10-2024-2025','M10-2025-2026')
    UNION ALL
    SELECT 'public_news',(to_jsonb(n)-'id')::text FROM admission_public_news n WHERE seed_key='M10-PUBLIC'
), totals AS (
    SELECT section,count(*) AS rows,encode(sha256(convert_to(string_agg(row_value,E'\n'
         ORDER BY row_value COLLATE "C"),'UTF8')),'hex') AS checksum FROM canonical GROUP BY section
)
SELECT jsonb_build_object(
    'checks',(SELECT jsonb_object_agg(code,passed) FROM checks),
    'tables',(SELECT jsonb_object_agg(section,jsonb_build_object('rows',rows,'sha256',checksum)) FROM totals),
    'overallSha256',(SELECT encode(sha256(convert_to(string_agg(section||':'||checksum,E'\n'
        ORDER BY section COLLATE "C"),'UTF8')),'hex') FROM totals));
