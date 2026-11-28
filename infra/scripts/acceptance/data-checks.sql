-- Independent Data Integrity & Business Logic Audit (KH4 Section 7 / AGY-BE-M6 Part B)
-- Recomputes TT22 grades, study-topic columns, timetable overlaps/quotas, library late_days,
-- and Exam Bank VNHSGE counts + MCQ/TRUE_FALSE_4/total score accuracy from raw rows.
WITH
people AS (
    SELECT * FROM users WHERE starts_with(username,'demo_school_') AND code='DS-'||username
),
school_students AS (
    SELECT s.*, p.username FROM students s JOIN people p ON p.id=s.id WHERE starts_with(s.student_code,'DS-HS-')
),
school_classes AS (
    SELECT c.*, extract(year FROM y.start_date)::int AS year, y.is_current
    FROM classes c JOIN academic_years y ON y.id=c.academic_year_id
    WHERE c.room_number ~ '^DS-R(0[1-9]|1[0-2])$' AND c.name ~ '^(10|11|12)A[1-4]$'
),
cd_terms_cfg AS (
    SELECT COALESCE(
        (SELECT array_agg((el)::int)
         FROM grading_rules gr, jsonb_array_elements_text(gr.value_json) AS el
         WHERE lower(gr.rule_key) = 'chuyen_de_tx_terms'
         LIMIT 1),
        ARRAY[1, 2]
    ) AS term_arr
),
-- 1. Independent TT22 Semester & Annual Recomputation
effective_cell AS (
    SELECT a.term_id, a.class_id, c.year, t.term_number, a.subject_id, s.evaluation_mode,
           (CASE WHEN s.evaluation_mode = 'COMMENT' OR s.periods_per_year <= 35 THEN 2
                 WHEN s.periods_per_year <= 70 THEN 3 ELSE 4 END)
           + (CASE WHEN s.evaluation_mode = 'SCORE'
                    AND EXISTS (SELECT 1 FROM subject_combination_study_topics scst WHERE scst.combination_id = c.combination_id AND scst.subject_id = s.id)
                    AND EXISTS (SELECT 1 FROM cd_terms_cfg WHERE t.term_number = ANY(term_arr))
                   THEN 1 ELSE 0 END) AS tx_count,
           a.assessment_type, sc1.student_id,
           CASE
               WHEN sc2.id IS NOT NULL AND sc2.absence_type = 'NONE' AND (sc2.value IS NOT NULL OR sc2.comment_value IS NOT NULL) THEN sc2.value
               WHEN sc1.absence_type = 'EXCUSED' THEN NULL
               WHEN sc1.absence_type = 'UNEXCUSED' AND s.evaluation_mode = 'SCORE' THEN 0.0
               ELSE sc1.value
           END AS eff_score,
           CASE
               WHEN sc2.id IS NOT NULL AND sc2.absence_type = 'NONE' AND (sc2.value IS NOT NULL OR sc2.comment_value IS NOT NULL) THEN sc2.comment_value
               WHEN sc1.absence_type = 'EXCUSED' THEN NULL
               WHEN sc1.absence_type = 'UNEXCUSED' AND s.evaluation_mode = 'COMMENT' THEN 'CHUA_DAT'
               ELSE sc1.comment_value
           END AS eff_comment,
           CASE
               WHEN sc2.id IS NOT NULL AND sc2.absence_type = 'NONE' AND (sc2.value IS NOT NULL OR sc2.comment_value IS NOT NULL) THEN true
               WHEN sc1.absence_type = 'EXCUSED' THEN false
               WHEN sc1.absence_type = 'UNEXCUSED' THEN true
               ELSE (sc1.value IS NOT NULL OR sc1.comment_value IS NOT NULL)
           END AS cell_complete
    FROM assessments a
    JOIN school_classes c ON c.id = a.class_id AND c.year < 2026
    JOIN terms t ON t.id = a.term_id
    JOIN subjects s ON s.id = a.subject_id
    JOIN scores sc1 ON sc1.assessment_id = a.id AND sc1.attempt = 1
    LEFT JOIN scores sc2 ON sc2.assessment_id = a.id AND sc2.student_id = sc1.student_id AND sc2.attempt = 2
),
recomputed_term AS (
    SELECT student_id, subject_id, term_id,
           bool_and(cell_complete) AND count(*) = tx_count + 2 AS calc_complete,
           CASE WHEN bool_and(cell_complete) AND count(*) = tx_count + 2 AND evaluation_mode = 'SCORE' THEN
               round((sum(eff_score) FILTER (WHERE assessment_type = 'TX')
                    + 2 * max(eff_score) FILTER (WHERE assessment_type = 'MIDTERM')
                    + 3 * max(eff_score) FILTER (WHERE assessment_type = 'FINAL')) / (tx_count + 5), 1)
           END AS calc_avg,
           CASE WHEN bool_and(cell_complete) AND count(*) = tx_count + 2 AND evaluation_mode = 'COMMENT' THEN
               CASE WHEN bool_and(eff_comment = 'DAT') THEN 'DAT' ELSE 'CHUA_DAT' END
           END AS calc_comment
    FROM effective_cell
    GROUP BY student_id, subject_id, term_id, evaluation_mode, tx_count
),
recomputed_year AS (
    SELECT e.student_id, r2.subject_id, e.academic_year_id,
           CASE WHEN s.evaluation_mode = 'COMMENT' THEN r2.is_complete
                ELSE COALESCE(r1.is_complete, false) AND r2.is_complete END AS calc_complete,
           CASE WHEN s.evaluation_mode = 'SCORE' AND COALESCE(r1.is_complete, false) AND r2.is_complete
                THEN round((r1.avg_score + 2 * r2.avg_score) / 3.0, 1) END AS calc_avg,
           CASE WHEN s.evaluation_mode = 'COMMENT' AND r2.is_complete
                THEN r2.comment_value END AS calc_comment
    FROM enrollments e
    JOIN school_classes c ON c.id = e.class_id AND c.year < 2026
    JOIN terms t1 ON t1.academic_year_id = e.academic_year_id AND t1.term_number = 1
    JOIN terms t2 ON t2.academic_year_id = e.academic_year_id AND t2.term_number = 2
    JOIN subject_term_results r2 ON r2.student_id = e.student_id AND r2.term_id = t2.id
    LEFT JOIN subject_term_results r1 ON r1.student_id = e.student_id AND r1.term_id = t1.id AND r1.subject_id = r2.subject_id
    JOIN subjects s ON s.id = r2.subject_id
),
qc01_term AS (
    SELECT count(*) AS total_checked,
           count(*) FILTER (
               WHERE st.student_id IS NULL
                  OR st.is_complete IS DISTINCT FROM rc.calc_complete
                  OR st.avg_score IS DISTINCT FROM rc.calc_avg
                  OR st.comment_value IS DISTINCT FROM rc.calc_comment
           ) AS mismatches
    FROM recomputed_term rc
    LEFT JOIN subject_term_results st ON st.student_id = rc.student_id AND st.subject_id = rc.subject_id AND st.term_id = rc.term_id
),
qc02_year AS (
    SELECT count(*) AS total_checked,
           count(*) FILTER (
               WHERE sy.student_id IS NULL
                  OR sy.is_complete IS DISTINCT FROM rc.calc_complete
                  OR sy.avg_score IS DISTINCT FROM rc.calc_avg
                  OR sy.comment_value IS DISTINCT FROM rc.calc_comment
           ) AS mismatches
    FROM recomputed_year rc
    LEFT JOIN subject_year_results sy ON sy.student_id = rc.student_id AND sy.subject_id = rc.subject_id AND sy.academic_year_id = rc.academic_year_id
),
-- 2. Study-Topic Combination Configuration Check
qc03_study_topics AS (
    SELECT
        (SELECT count(*) FROM subject_combinations WHERE code LIKE 'DS-%') AS combinations_checked,
        (SELECT count(*) FROM subject_combinations sc WHERE sc.code LIKE 'DS-%'
         AND (SELECT array_agg(scst.subject_id ORDER BY scst.ordinal) FROM subject_combination_study_topics scst WHERE scst.combination_id = sc.id)
             IS DISTINCT FROM (CASE sc.code
                 WHEN 'DS-KHTN-1' THEN ARRAY['TOAN','LY','HOA']::varchar[]
                 WHEN 'DS-KHTN-2' THEN ARRAY['TOAN','LY','HOA']::varchar[]
                 WHEN 'DS-KHXH-1' THEN ARRAY['VAN','DIA','GDCD']::varchar[]
                 WHEN 'DS-KHXH-2' THEN ARRAY['VAN','SU','DIA']::varchar[]
             END)) AS combo_config_mismatches,
        (SELECT count(*) FROM assessments a JOIN school_classes c ON c.id = a.class_id
         WHERE a.assessment_type = 'TX' AND a.title = 'CĐ'
           AND NOT EXISTS (SELECT 1 FROM subject_combination_study_topics scst WHERE scst.combination_id = c.combination_id AND scst.subject_id = a.subject_id)) AS wrong_cd_columns,
        (SELECT count(*) FROM gradebooks g JOIN school_classes c ON c.id = g.class_id WHERE g.subject_id = 'CHUYEN_DE') AS standalone_chuyen_de_gradebooks
),
-- 3. Timetable Overlaps & Weekly Quota Verification
pub_tkb AS (
    SELECT tv.id, tv.term_id
    FROM timetable_versions tv
    JOIN terms t ON t.id = tv.term_id
    JOIN academic_years ay ON ay.id = t.academic_year_id
    WHERE tv.name LIKE 'DS-TKB-%' AND tv.status = 'PUBLISHED' AND ay.is_current
),
qc05_tkb AS (
    SELECT
        (SELECT count(*) FROM timetable_entries WHERE version_id IN (SELECT id FROM pub_tkb)) AS total_entries,
        (SELECT count(*) FROM (
            SELECT version_id, teacher_id, day_of_week, session, period_no
            FROM timetable_entries WHERE version_id IN (SELECT id FROM pub_tkb) AND teacher_id IS NOT NULL
            GROUP BY version_id, teacher_id, day_of_week, session, period_no HAVING count(*) > 1
        ) x) AS teacher_overlaps,
        (SELECT count(*) FROM (
            SELECT version_id, class_id, day_of_week, session, period_no
            FROM timetable_entries WHERE version_id IN (SELECT id FROM pub_tkb)
            GROUP BY version_id, class_id, day_of_week, session, period_no HAVING count(*) > 1
        ) x) AS class_overlaps,
        (SELECT count(*) FROM (
            SELECT version_id, room_id, day_of_week, session, period_no
            FROM timetable_entries WHERE version_id IN (SELECT id FROM pub_tkb) AND room_id IS NOT NULL
            GROUP BY version_id, room_id, day_of_week, session, period_no HAVING count(*) > 1
        ) x) AS room_overlaps,
        (SELECT count(*) FROM timetable_violations WHERE version_id IN (SELECT id FROM pub_tkb) AND severity = 'HARD') AS hard_violations,
        (SELECT count(*) FROM pub_tkb pv
         JOIN timetable_requirements tr ON tr.term_id = pv.term_id
         JOIN school_classes c ON c.id = tr.class_id
         WHERE (SELECT count(*) FROM timetable_entries te WHERE te.version_id = pv.id AND te.class_id = tr.class_id AND te.subject_id = tr.subject_id) <> tr.periods_per_week
        ) AS quota_mismatches
),
-- 4. Library Circulation & late_days Verification
demo_loans AS (
    SELECT l.* FROM loans l JOIN library_cards lc ON lc.id = l.card_id WHERE lc.card_no LIKE 'DS-TV-%'
),
qc06_library AS (
    SELECT
        (SELECT count(*) FROM demo_loans) AS total_loans_checked,
        (SELECT count(*) FROM demo_loans WHERE status IN ('RETURNED','OVERDUE')) AS returned_and_overdue_checked,
        (SELECT count(*) FROM (SELECT user_id FROM library_cards WHERE status <> 'REPLACED' GROUP BY user_id HAVING count(*) > 1) x) AS duplicate_active_cards,
        (SELECT count(*) FROM (SELECT copy_id FROM loans WHERE status IN ('BORROWED','OVERDUE') GROUP BY copy_id HAVING count(*) > 1) x) AS duplicate_open_copy_loans,
        (SELECT count(*) FROM demo_loans
         WHERE (status = 'RETURNED' AND late_days <> GREATEST(0, ((returned_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - (due_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)))
            OR (status = 'OVERDUE' AND (late_days <= 0 OR late_days <> (DATE '2026-11-28' - (due_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)))
            OR (status = 'BORROWED' AND late_days <> 0)
        ) AS late_days_mismatches,
        (SELECT count(*) FROM lib_media_cache) AS media_cache_rows,
        (SELECT count(*) FROM dept_meeting_attendees dma JOIN dept_meetings dm ON dm.id = dma.meeting_id WHERE dm.status <> 'DONE') AS scheduled_meeting_attendees,
        (SELECT min(cnt)::int FROM (SELECT count(*) AS cnt FROM departments d LEFT JOIN dept_meetings dm ON dm.department_id = d.id AND dm.status = 'DONE' AND dm.scheduled_at <= TIMESTAMPTZ '2026-11-28 23:59:59+07' WHERE d.type = 'ACADEMIC' AND d.is_active GROUP BY d.id) m) AS min_done_meetings_per_dept,
        COALESCE((SELECT (value_json->>'oneSubjectAdjustmentGap')::int FROM grading_rules WHERE lower(rule_key) = 'learning_thresholds' ORDER BY effective_from DESC LIMIT 1), 2) AS one_subject_adjustment_gap,
        (SELECT max(cnt)::int FROM (SELECT count(*) AS cnt FROM timetable_entries WHERE version_id IN (SELECT id FROM pub_tkb) AND teacher_id IS NOT NULL GROUP BY version_id, teacher_id, day_of_week) td) AS max_teacher_periods_per_day
),
-- 5. Exam Bank VNHSGE Counts, MCQ & TF4 Auto-Grading, Score Sums & Official Score Isolation
mcq_audit AS (
    SELECT count(*) AS total_mcq_answers,
           count(*) FILTER (
               WHERE aa.is_correct IS DISTINCT FROM (upper(trim(COALESCE(aa.answer,''))) = upper(trim(COALESCE(q.answer_key,''))))
                  OR aa.score IS DISTINCT FROM (CASE WHEN upper(trim(COALESCE(aa.answer,''))) = upper(trim(COALESCE(q.answer_key,''))) THEN round(eq.points, 2) ELSE 0.00 END)
           ) AS mcq_mismatches
    FROM qb_attempt_answers aa
    JOIN qb_attempts att ON att.id = aa.attempt_id
    JOIN qb_exams ex ON ex.id = att.exam_id AND ex.external_code LIKE 'DS-EXAM-%'
    JOIN qb_exam_questions eq ON eq.exam_id = ex.id AND eq.question_id = aa.question_id
    JOIN qb_questions q ON q.id = aa.question_id
    WHERE q.type = 'MCQ' AND att.status IN ('SUBMITTED', 'GRADED')
),
tf4_calc AS (
    SELECT aa.attempt_id, aa.question_id, aa.score AS actual_score, aa.is_correct AS actual_ok, eq.points,
           (CASE WHEN substring(q.answer_key FROM 'a:([TF])') = substring(COALESCE(aa.answer,'') FROM 'a:([TF])') THEN 1 ELSE 0 END
          + CASE WHEN substring(q.answer_key FROM 'b:([TF])') = substring(COALESCE(aa.answer,'') FROM 'b:([TF])') THEN 1 ELSE 0 END
          + CASE WHEN substring(q.answer_key FROM 'c:([TF])') = substring(COALESCE(aa.answer,'') FROM 'c:([TF])') THEN 1 ELSE 0 END
          + CASE WHEN substring(q.answer_key FROM 'd:([TF])') = substring(COALESCE(aa.answer,'') FROM 'd:([TF])') THEN 1 ELSE 0 END) AS corr_cnt
    FROM qb_attempt_answers aa
    JOIN qb_attempts att ON att.id = aa.attempt_id
    JOIN qb_exams ex ON ex.id = att.exam_id AND ex.external_code LIKE 'DS-EXAM-%'
    JOIN qb_exam_questions eq ON eq.exam_id = ex.id AND eq.question_id = aa.question_id
    JOIN qb_questions q ON q.id = aa.question_id
    WHERE q.type = 'TRUE_FALSE_4' AND att.status IN ('SUBMITTED', 'GRADED')
),
tf4_audit AS (
    SELECT count(*) AS total_tf4_answers,
           count(*) FILTER (
               WHERE actual_ok IS DISTINCT FROM (corr_cnt = 4)
                  OR actual_score IS DISTINCT FROM round(points * (CASE corr_cnt WHEN 1 THEN 0.10 WHEN 2 THEN 0.25 WHEN 3 THEN 0.50 WHEN 4 THEN 1.00 ELSE 0.00 END), 2)
           ) AS tf4_mismatches
    FROM tf4_calc
),
attempt_sum_audit AS (
    SELECT count(*) AS total_attempts_checked,
           count(*) FILTER (
               WHERE att.auto_score IS DISTINCT FROM COALESCE((SELECT sum(aa.score) FROM qb_attempt_answers aa JOIN qb_questions q ON q.id = aa.question_id WHERE aa.attempt_id = att.id AND q.type <> 'ESSAY'), 0.00)
                  OR (att.status = 'GRADED' AND att.final_score IS DISTINCT FROM (att.auto_score + COALESCE(att.manual_score, 0.00)))
           ) AS score_sum_mismatches,
           count(*) FILTER (
               WHERE NOT EXISTS (
                   SELECT 1 FROM qb_exam_assignments asg
                   JOIN enrollments en ON en.class_id = asg.class_id AND en.student_id = att.student_id
                   WHERE asg.exam_id = att.exam_id
               )
           ) AS unauthorized_class_attempts
    FROM qb_attempts att
    JOIN qb_exams ex ON ex.id = att.exam_id AND ex.external_code LIKE 'DS-EXAM-%'
),
vnhsge_counts AS (
    SELECT jsonb_object_agg(subject_id, cnt ORDER BY subject_id) AS by_subject,
           sum(cnt)::int AS total
    FROM (SELECT subject_id, count(*)::int AS cnt FROM qb_questions WHERE source = 'VNHSGE' AND deleted_at IS NULL GROUP BY subject_id) s
)
SELECT jsonb_build_object(
    'qc01_tt22_semester_recomputation', (SELECT to_jsonb(qc01_term) FROM qc01_term),
    'qc02_tt22_annual_recomputation', (SELECT to_jsonb(qc02_year) FROM qc02_year),
    'qc03_study_topic_combinations', (SELECT to_jsonb(qc03_study_topics) FROM qc03_study_topics),
    'qc05_timetable_integrity', (SELECT to_jsonb(qc05_tkb) FROM qc05_tkb),
    'qc06_library_circulation_and_late_days', (SELECT to_jsonb(qc06_library) FROM qc06_library),
    'qc07_exambank_and_grading', jsonb_build_object(
        'vnhsgeTotal', (SELECT total FROM vnhsge_counts),
        'vnhsgeBySubject', (SELECT by_subject FROM vnhsge_counts),
        'vnhsgeStoredFilesDuplicated', (SELECT count(*) FROM qb_questions WHERE source = 'VNHSGE' AND jsonb_array_length(media_file_ids) > 0),
        'mcqAnswersChecked', (SELECT total_mcq_answers FROM mcq_audit),
        'mcqGradingMismatches', (SELECT mcq_mismatches FROM mcq_audit),
        'tf4AnswersChecked', (SELECT total_tf4_answers FROM tf4_audit),
        'tf4GradingMismatches', (SELECT tf4_mismatches FROM tf4_audit),
        'attemptsChecked', (SELECT total_attempts_checked FROM attempt_sum_audit),
        'attemptScoreSumMismatches', (SELECT score_sum_mismatches FROM attempt_sum_audit),
        'unauthorizedClassAttempts', (SELECT unauthorized_class_attempts FROM attempt_sum_audit),
        'practiceInOfficialAssessments', (SELECT count(*) FROM assessments WHERE assessment_type NOT IN ('TX','MIDTERM','FINAL'))
    ),
    'allIndependentQcPassed', (
        (SELECT mismatches = 0 AND total_checked = 24192 FROM qc01_term)
        AND (SELECT mismatches = 0 AND total_checked = 12096 FROM qc02_year)
        AND (SELECT combo_config_mismatches = 0 AND wrong_cd_columns = 0 AND standalone_chuyen_de_gradebooks = 0 FROM qc03_study_topics)
        AND (SELECT teacher_overlaps = 0 AND class_overlaps = 0 AND room_overlaps = 0 AND hard_violations = 0 AND quota_mismatches = 0 FROM qc05_tkb)
        AND (SELECT duplicate_active_cards = 0 AND duplicate_open_copy_loans = 0 AND late_days_mismatches = 0 AND media_cache_rows = 0 AND scheduled_meeting_attendees = 0 AND min_done_meetings_per_dept >= 6 AND one_subject_adjustment_gap = 2 FROM qc06_library)
        AND (SELECT total = 17054 FROM vnhsge_counts)
        AND (SELECT mcq_mismatches = 0 AND total_mcq_answers > 20000 FROM mcq_audit)
        AND (SELECT tf4_mismatches = 0 AND total_tf4_answers > 2000 FROM tf4_audit)
        AND (SELECT score_sum_mismatches = 0 AND unauthorized_class_attempts = 0 AND total_attempts_checked = 1512 FROM attempt_sum_audit)
    )
);
