-- Only reads synthetic rows in the reserved demo-school namespace + V33 library catalogue.
WITH
people AS (
    SELECT * FROM users WHERE starts_with(code, 'DS-demo_school_') AND code NOT LIKE 'DS-demo_school_pending_ph_%'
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
expected_class_subjects AS (
    SELECT c.id AS class_id, s.id AS subject_id
    FROM school_classes c
    JOIN subjects s ON s.is_compulsory OR s.id = 'CHUYEN_DE'
        OR EXISTS (SELECT 1 FROM subject_combination_items sci WHERE sci.combination_id = c.combination_id AND sci.subject_id = s.id)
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
class_cd_subjects AS (
    SELECT c.id AS class_id, scst.subject_id
    FROM school_classes c
    JOIN subject_combination_study_topics scst ON scst.combination_id = c.combination_id
),
active_gradebook_slots AS (
    SELECT ta.class_id, ta.term_id, ta.subject_id, c.year, t.term_number
    FROM teaching ta
    JOIN school_classes c ON c.id = ta.class_id
    JOIN terms t ON t.id = ta.term_id
    WHERE ta.subject_id <> 'CHUYEN_DE'
      AND t.start_date <= DATE '2026-11-28'
),
tx_checks AS (
    SELECT ag.class_id, ag.term_id, ag.subject_id, ag.year, ag.term_number, s.evaluation_mode,
           (CASE WHEN s.evaluation_mode = 'COMMENT' OR s.periods_per_year <= 35 THEN 2
                 WHEN s.periods_per_year <= 70 THEN 3 ELSE 4 END)
           + (CASE WHEN s.evaluation_mode = 'SCORE'
                    AND EXISTS (SELECT 1 FROM class_cd_subjects cd WHERE cd.class_id = ag.class_id AND cd.subject_id = ag.subject_id)
                    AND EXISTS (SELECT 1 FROM cd_terms_cfg WHERE ag.term_number = ANY(term_arr))
                   THEN 1 ELSE 0 END) AS expected_tx,
           count(a.id) FILTER (WHERE a.assessment_type = 'TX') AS actual_tx,
           count(a.id) FILTER (WHERE a.assessment_type = 'TX' AND a.title = 'CĐ') AS actual_cd,
           count(a.id) FILTER (WHERE a.assessment_type = 'MIDTERM') AS actual_gk,
           count(a.id) FILTER (WHERE a.assessment_type = 'FINAL') AS actual_ck
    FROM active_gradebook_slots ag
    JOIN subjects s ON s.id = ag.subject_id
    LEFT JOIN assessments a ON a.class_id = ag.class_id AND a.term_id = ag.term_id AND a.subject_id = ag.subject_id
    GROUP BY ag.class_id, ag.term_id, ag.subject_id, ag.year, ag.term_number, s.evaluation_mode, s.periods_per_year
),
effective_cell AS (
    SELECT a.term_id, a.class_id, c.year, t.term_number, a.subject_id, s.evaluation_mode,
           (CASE WHEN s.evaluation_mode = 'COMMENT' OR s.periods_per_year <= 35 THEN 2
                 WHEN s.periods_per_year <= 70 THEN 3 ELSE 4 END)
           + (CASE WHEN s.evaluation_mode = 'SCORE'
                    AND EXISTS (SELECT 1 FROM class_cd_subjects cd WHERE cd.class_id = c.id AND cd.subject_id = s.id)
                    AND EXISTS (SELECT 1 FROM cd_terms_cfg WHERE t.term_number = ANY(term_arr))
                   THEN 1 ELSE 0 END) AS tx_count,
           a.assessment_type, a.ordinal, sc1.student_id,
           CASE
               WHEN sc2.id IS NOT NULL AND sc2.absence_type = 'NONE' AND (sc2.value IS NOT NULL OR sc2.comment_value IS NOT NULL)
                   THEN sc2.value
               WHEN sc1.absence_type = 'EXCUSED' THEN NULL
               WHEN sc1.absence_type = 'UNEXCUSED' AND s.evaluation_mode = 'SCORE' THEN 0.0
               ELSE sc1.value
           END AS eff_score,
           CASE
               WHEN sc2.id IS NOT NULL AND sc2.absence_type = 'NONE' AND (sc2.value IS NOT NULL OR sc2.comment_value IS NOT NULL)
                   THEN sc2.comment_value
               WHEN sc1.absence_type = 'EXCUSED' THEN NULL
               WHEN sc1.absence_type = 'UNEXCUSED' AND s.evaluation_mode = 'COMMENT' THEN 'CHUA_DAT'
               ELSE sc1.comment_value
           END AS eff_comment,
           CASE
               WHEN sc2.id IS NOT NULL AND sc2.absence_type = 'NONE' AND (sc2.value IS NOT NULL OR sc2.comment_value IS NOT NULL)
                   THEN true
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
recomputed_subj_term AS (
    SELECT student_id, subject_id, term_id, evaluation_mode, tx_count,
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
recomputed_subj_year AS (
    SELECT e.student_id, r2.subject_id, e.academic_year_id, s.evaluation_mode,
           CASE WHEN s.evaluation_mode = 'COMMENT' THEN r2.is_complete
                ELSE COALESCE(r1.is_complete, false) AND r2.is_complete END AS calc_complete,
           CASE WHEN s.evaluation_mode = 'SCORE' AND COALESCE(r1.is_complete, false) AND r2.is_complete
                THEN round((r1.avg_score + 2 * r2.avg_score) / 3.0, 1) END AS calc_avg,
           CASE WHEN s.evaluation_mode = 'COMMENT' AND r2.is_complete
                THEN r2.comment_value END AS calc_comment
    FROM school_enrollments e
    JOIN terms t1 ON t1.academic_year_id = e.academic_year_id AND t1.term_number = 1
    JOIN terms t2 ON t2.academic_year_id = e.academic_year_id AND t2.term_number = 2
    JOIN subject_term_results r2 ON r2.student_id = e.student_id AND r2.term_id = t2.id
    LEFT JOIN subject_term_results r1 ON r1.student_id = e.student_id AND r1.term_id = t1.id AND r1.subject_id = r2.subject_id
    JOIN subjects s ON s.id = r2.subject_id
    WHERE e.year < 2026
),
demo_tkb_versions AS (
    SELECT tv.*, t.term_number
    FROM timetable_versions tv
    JOIN terms t ON t.id = tv.term_id
    JOIN academic_years ay ON ay.id = t.academic_year_id
    WHERE tv.name LIKE 'DS-TKB-%' AND tv.status = 'PUBLISHED' AND ay.is_current
),
demo_cards AS (
    SELECT lc.*, p.username, old_c.card_no AS replaced_card_no
    FROM library_cards lc
    JOIN people p ON p.id = lc.user_id
    LEFT JOIN library_cards old_c ON old_c.id = lc.replaced_card_id
    WHERE lc.card_no LIKE 'DS-TV-%'
),
demo_loans AS (
    SELECT l.*, dc.card_no, bc.barcode, bc.status AS copy_status
    FROM loans l
    JOIN demo_cards dc ON dc.id = l.card_id
    JOIN book_copies bc ON bc.id = l.copy_id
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
    UNION ALL SELECT 'classes', jsonb_build_array(c.year,c.name,c.grade_level,c.room_number,c.student_count,c.session,sc.code,rm.code,p.username)::text
        FROM school_classes c JOIN people p ON p.id=c.homeroom_teacher_id
        LEFT JOIN subject_combinations sc ON sc.id=c.combination_id
        LEFT JOIN rooms rm ON rm.id=c.room_id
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
    UNION ALL SELECT 'rooms', jsonb_build_array(code,name,type,capacity)::text FROM rooms WHERE code LIKE 'DS-%'
    UNION ALL SELECT 'subject_combinations', jsonb_build_array(extract(year FROM ay.start_date)::int,sc.code,sc.name,sci.subject_id)::text
        FROM subject_combinations sc JOIN academic_years ay ON ay.id=sc.academic_year_id
        JOIN subject_combination_items sci ON sci.combination_id=sc.id WHERE sc.code LIKE 'DS-%'
    UNION ALL SELECT 'student_subject_choices', jsonb_build_array(s.username,extract(year FROM ay.start_date)::int,sc.code)::text
        FROM student_subject_choices ch JOIN school_students s ON s.id=ch.student_id
        JOIN academic_years ay ON ay.id=ch.academic_year_id JOIN subject_combinations sc ON sc.id=ch.combination_id
    UNION ALL SELECT 'gradebooks', jsonb_build_array(c.year,c.name,t.term_number,g.subject_id,g.status)::text
        FROM gradebooks g JOIN school_classes c ON c.id=g.class_id JOIN terms t ON t.id=g.term_id
    UNION ALL SELECT 'assessments', jsonb_build_array(c.year,c.name,t.term_number,a.subject_id,a.assessment_type,a.ordinal,a.title,a.is_published)::text
        FROM assessments a JOIN school_classes c ON c.id=a.class_id JOIN terms t ON t.id=a.term_id
    UNION ALL SELECT 'scores', jsonb_build_array(c.year,c.name,t.term_number,a.subject_id,a.assessment_type,a.ordinal,st.username,sc.attempt,sc.value,sc.absence_type,sc.comment_value)::text
        FROM scores sc JOIN assessments a ON a.id=sc.assessment_id JOIN school_classes c ON c.id=a.class_id
        JOIN terms t ON t.id=a.term_id JOIN school_students st ON st.id=sc.student_id
    UNION ALL SELECT 'subject_term_results', jsonb_build_array(st.username,extract(year FROM ay.start_date)::int,t.term_number,r.subject_id,r.avg_score,r.comment_value,r.is_complete)::text
        FROM subject_term_results r JOIN school_students st ON st.id=r.student_id
        JOIN terms t ON t.id=r.term_id JOIN academic_years ay ON ay.id=t.academic_year_id
    UNION ALL SELECT 'subject_year_results', jsonb_build_array(st.username,extract(year FROM ay.start_date)::int,r.subject_id,r.avg_score,r.comment_value,r.is_complete)::text
        FROM subject_year_results r JOIN school_students st ON st.id=r.student_id JOIN academic_years ay ON ay.id=r.academic_year_id
    UNION ALL SELECT 'student_term_results', jsonb_build_array(st.username,c.year,t.term_number,c.name,r.learning_result,r.conduct_result,r.excused_absences,r.unexcused_absences,r.title)::text
        FROM student_term_results r JOIN school_students st ON st.id=r.student_id JOIN school_classes c ON c.id=r.class_id JOIN terms t ON t.id=r.term_id
    UNION ALL SELECT 'student_year_results', jsonb_build_array(st.username,c.year,c.name,r.learning_result,r.conduct_result,r.excused_absences,r.unexcused_absences,r.title,r.promotion_status)::text
        FROM student_year_results r JOIN school_students st ON st.id=r.student_id JOIN school_classes c ON c.id=r.class_id
    UNION ALL SELECT 'transcript_signoffs', jsonb_build_array(st.username,extract(year FROM ay.start_date)::int,sg.revision,sg.signed_by IS NOT NULL)::text
        FROM transcript_signoffs sg JOIN school_students st ON st.id=sg.student_id JOIN academic_years ay ON ay.id=sg.academic_year_id
    UNION ALL SELECT 'attendance_records', jsonb_build_array(c.year,c.name,s.session_date,s.session_type,st.username,r.status)::text
        FROM attendance_records r JOIN attendance_sessions s ON s.id=r.session_id JOIN school_classes c ON c.id=s.class_id JOIN school_students st ON st.id=r.student_id
    UNION ALL SELECT 'timetable_entries', jsonb_build_array(tv.term_number,c.name,te.day_of_week,te.session,te.period_no,te.subject_id,p.username,rm.code,te.kind)::text
        FROM timetable_entries te JOIN demo_tkb_versions tv ON tv.id=te.version_id
        JOIN school_classes c ON c.id=te.class_id LEFT JOIN people p ON p.id=te.teacher_id LEFT JOIN rooms rm ON rm.id=te.room_id
    UNION ALL SELECT 'dept_plans', jsonb_build_array(dp.department_id,extract(year FROM ay.start_date)::int,dp.plan_type,dp.period,dp.period_value,dp.title,dp.status,au.username,dp.progress_percent,dp.version)::text
        FROM dept_plans dp JOIN academic_years ay ON ay.id=dp.academic_year_id JOIN people au ON au.id=dp.author_id
    UNION ALL SELECT 'dept_meetings', jsonb_build_array(dm.department_id,dm.title,dm.scheduled_at,dm.location,dm.status,cr.username)::text
        FROM dept_meetings dm JOIN people cr ON cr.id=dm.created_by
    UNION ALL SELECT 'dept_meeting_attendees', jsonb_build_array(dm.department_id,dm.title,p.username,dma.attendance,dma.note)::text
        FROM dept_meeting_attendees dma JOIN dept_meetings dm ON dm.id=dma.meeting_id JOIN people p ON p.id=dma.user_id
    UNION ALL SELECT 'student_rewards', jsonb_build_array(st.username,extract(year FROM ay.start_date)::int,sr.level,sr.title,sr.decision_no,sr.decided_at,sr.status)::text
        FROM student_rewards sr JOIN school_students st ON st.id=sr.student_id JOIN academic_years ay ON ay.id=sr.academic_year_id
    UNION ALL SELECT 'student_disciplines', jsonb_build_array(st.username,extract(year FROM ay.start_date)::int,sd.form,sd.decision_no,sd.decided_at,sd.status,sd.revoked_at)::text
        FROM student_disciplines sd JOIN school_students st ON st.id=sd.student_id JOIN academic_years ay ON ay.id=sd.academic_year_id
    UNION ALL SELECT 'lib_books', jsonb_build_array(source,external_id,post_id,h5p_id,book_code,ordinal,title,license_slug,page_count)::text
        FROM lib_books WHERE deleted_at IS NULL
    UNION ALL SELECT 'lib_textbooks', jsonb_build_array(id,grade,subject_id,series,ordinal,title,publisher)::text
        FROM lib_textbooks
    UNION ALL SELECT 'lib_resources', jsonb_build_array(slug,ordinal,title,provider,license,pdf_url)::text
        FROM lib_resources
    UNION ALL SELECT 'book_titles', jsonb_build_array(external_id,isbn,title,authors,publisher,publish_year,category,subject_id,grade,shelf_location)::text
        FROM book_titles WHERE external_id LIKE 'DS-BT-%'
    UNION ALL SELECT 'book_copies', jsonb_build_array(bc.barcode,bt.external_id,bc.acquired_at,bc.source,bc.condition,bc.status)::text
        FROM book_copies bc JOIN book_titles bt ON bt.id=bc.title_id WHERE bc.barcode LIKE 'DS-BC-%'
    UNION ALL SELECT 'library_cards', jsonb_build_array(card_no,username,card_type,status,issued_at,expires_at,replaced_card_no)::text
        FROM demo_cards
    UNION ALL SELECT 'loan_requests', jsonb_build_array(dc.card_no,bt.external_id,lr.requested_at,lr.status,lr.reviewed_at)::text
        FROM loan_requests lr JOIN demo_cards dc ON dc.id=lr.card_id JOIN book_titles bt ON bt.id=lr.title_id
    UNION ALL SELECT 'loans', jsonb_build_array(card_no,barcode,borrowed_at,due_at,returned_at,renew_count,return_condition,late_days,status)::text
        FROM demo_loans
    UNION ALL SELECT 'lib_digital_loans', jsonb_build_array(p.username,lb.post_id,dl.borrowed_at,dl.due_at,dl.returned_at,dl.status)::text
        FROM lib_digital_loans dl JOIN people p ON p.id=dl.user_id JOIN lib_books lb ON lb.id=dl.book_id
    UNION ALL SELECT 'lib_reading_progress', jsonb_build_array(p.username,lb.post_id,rp.page_index,rp.location,rp.percent,rp.updated_at)::text
        FROM lib_reading_progress rp JOIN people p ON p.id=rp.user_id JOIN lib_books lb ON lb.id=rp.book_id
    UNION ALL SELECT 'subject_combination_study_topics', jsonb_build_array(extract(year FROM ay.start_date)::int,sc.code,scst.ordinal,scst.subject_id)::text
        FROM subject_combination_study_topics scst JOIN subject_combinations sc ON sc.id=scst.combination_id
        JOIN academic_years ay ON ay.id=sc.academic_year_id WHERE sc.code LIKE 'DS-%'
    UNION ALL SELECT 'qb_questions_vnhsge', jsonb_build_array(subject_id,count(*),count(*) FILTER (WHERE status='APPROVED'))::text
        FROM qb_questions WHERE source='VNHSGE' AND deleted_at IS NULL GROUP BY subject_id
    UNION ALL SELECT 'qb_questions_teacher', jsonb_build_array(q.source_ref,q.subject_id,q.grade,q.type,q.difficulty,q.status,q.department_id,u.username)::text
        FROM qb_questions q JOIN people u ON u.id=q.owner_id WHERE q.source_ref LIKE 'DS-Q-%' AND q.deleted_at IS NULL
    UNION ALL SELECT 'qb_exams', jsonb_build_array(e.external_code,e.subject_id,e.grade,e.exam_type,e.duration_min,e.total_points,e.visibility,e.status,e.department_id,u.username,(SELECT count(*) FROM qb_exam_questions eq WHERE eq.exam_id=e.id))::text
        FROM qb_exams e JOIN people u ON u.id=e.owner_id WHERE e.external_code LIKE 'DS-EXAM-%' AND e.deleted_at IS NULL
    UNION ALL SELECT 'qb_exam_assignments', jsonb_build_array(e.external_code,c.year,c.name,a.open_at,a.close_at,a.max_attempts)::text
        FROM qb_exam_assignments a JOIN qb_exams e ON e.id=a.exam_id JOIN school_classes c ON c.id=a.class_id WHERE e.external_code LIKE 'DS-EXAM-%'
    UNION ALL SELECT 'qb_attempts', jsonb_build_array(e.external_code,st.username,att.attempt_no,att.auto_score,att.manual_score,att.final_score,att.status)::text
        FROM qb_attempts att JOIN qb_exams e ON e.id=att.exam_id JOIN school_students st ON st.id=att.student_id WHERE e.external_code LIKE 'DS-EXAM-%'
    UNION ALL SELECT 'qb_attempt_answers', jsonb_build_array(e.external_code,st.username,att.attempt_no,q.source,q.source_ref,ans.answer,ans.is_correct,ans.score)::text
        FROM qb_attempt_answers ans JOIN qb_attempts att ON att.id=ans.attempt_id JOIN qb_exams e ON e.id=att.exam_id
        JOIN school_students st ON st.id=att.student_id JOIN qb_questions q ON q.id=ans.question_id WHERE e.external_code LIKE 'DS-EXAM-%'
    UNION ALL SELECT 'curriculum_lessons', jsonb_build_array(subject_id,grade,term_number,lesson_no,chapter_title,lesson_title,notes)::text
        FROM curriculum_lessons
    UNION ALL SELECT 'lesson_log_weeks', jsonb_build_array(c.year,c.name,t.term_number,w.week_number,w.week_start,w.week_end,w.status,ap.username,w.approved_at,w.homeroom_note)::text
        FROM lesson_log_weeks w JOIN school_classes c ON c.id=w.class_id JOIN terms t ON t.id=w.term_id
        LEFT JOIN people ap ON ap.id=w.approved_by
    UNION ALL SELECT 'lesson_logs', jsonb_build_array(c.year,c.name,t.term_number,w.week_number,ll.lesson_date,ll.day_of_week,ll.session,ll.period_no,ll.subject_id,ll.kind,ll.lesson_mode,st_u.username,ac_u.username,rm.code,ll.ppct_lesson_no,ll.planned_title,ll.lesson_title,ll.comment,ll.rating,ll.absent_count,ll.status,sg_u.username,ll.signed_at)::text
        FROM lesson_logs ll JOIN lesson_log_weeks w ON w.id=ll.week_id JOIN school_classes c ON c.id=ll.class_id
        JOIN terms t ON t.id=ll.term_id LEFT JOIN people st_u ON st_u.id=ll.scheduled_teacher_id
        LEFT JOIN people ac_u ON ac_u.id=ll.actual_teacher_id LEFT JOIN rooms rm ON rm.id=ll.room_id
        LEFT JOIN people sg_u ON sg_u.id=ll.signed_by
    UNION ALL SELECT 'lesson_log_absences', jsonb_build_array(c.year,c.name,ll.lesson_date,ll.session,ll.period_no,st.username,lla.absence_status,lla.reason)::text
        FROM lesson_log_absences lla JOIN lesson_logs ll ON ll.id=lla.lesson_log_id
        JOIN school_classes c ON c.id=ll.class_id JOIN school_students st ON st.id=lla.student_id
    UNION ALL SELECT 'lesson_log_synced_session_absences', jsonb_build_array(c.year,c.name,ats.session_date,ats.session_type,st.username,sa.synced_at)::text
        FROM lesson_log_synced_session_absences sa JOIN attendance_sessions ats ON ats.id=sa.session_id
        JOIN school_classes c ON c.id=ats.class_id JOIN school_students st ON st.id=sa.student_id
    UNION ALL SELECT 'lesson_log_unlock_requests', jsonb_build_array(c.year,c.name,w.week_number,ll.lesson_date,ll.session,ll.period_no,rq.username,ur.status,rv.username,ur.reason)::text
        FROM lesson_log_unlock_requests ur JOIN lesson_log_weeks w ON w.id=ur.week_id
        JOIN school_classes c ON c.id=w.class_id LEFT JOIN lesson_logs ll ON ll.id=ur.lesson_log_id
        JOIN people rq ON rq.id=ur.requester_id LEFT JOIN people rv ON rv.id=ur.reviewer_id
    UNION ALL SELECT 'exam_sessions', jsonb_build_array(es.code,es.name,es.exam_type,extract(year FROM ay.start_date)::int,t.term_number,es.start_date,es.end_date,es.max_students_per_room,es.status,cr.username)::text
        FROM exam_sessions es JOIN academic_years ay ON ay.id=es.academic_year_id
        JOIN terms t ON t.id=es.term_id LEFT JOIN people cr ON cr.id=es.created_by WHERE es.code LIKE 'DS-KT-%'
    UNION ALL SELECT 'exam_schedules', jsonb_build_array(es.code,sch.grade,sch.subject_id,sch.exam_date,sch.shift,sch.start_time,sch.end_time,sch.duration_min)::text
        FROM exam_schedules sch JOIN exam_sessions es ON es.id=sch.session_id WHERE es.code LIKE 'DS-KT-%'
    UNION ALL SELECT 'exam_registrations', jsonb_build_array(es.code,er.grade,er.registration_no,st.username,c.name)::text
        FROM exam_registrations er JOIN exam_sessions es ON es.id=er.session_id
        JOIN school_students st ON st.id=er.student_id JOIN school_classes c ON c.id=er.class_id WHERE es.code LIKE 'DS-KT-%'
    UNION ALL SELECT 'exam_rooms', jsonb_build_array(es.code,sch.grade,sch.subject_id,rm_er.room_order,rm.code,rm_er.room_label,rm_er.max_capacity,rm_er.seat_cols,rm_er.seat_rows)::text
        FROM exam_rooms rm_er JOIN exam_sessions es ON es.id=rm_er.session_id
        JOIN exam_schedules sch ON sch.id=rm_er.schedule_id JOIN rooms rm ON rm.id=rm_er.room_id WHERE es.code LIKE 'DS-KT-%'
    UNION ALL SELECT 'exam_room_proctors', jsonb_build_array(es.code,sch.grade,sch.subject_id,rm_er.room_order,erp.proctor_slot,p.username,erp.is_manual)::text
        FROM exam_room_proctors erp JOIN exam_rooms rm_er ON rm_er.id=erp.exam_room_id
        JOIN exam_schedules sch ON sch.id=rm_er.schedule_id JOIN exam_sessions es ON es.id=rm_er.session_id
        JOIN people p ON p.id=erp.teacher_id WHERE es.code LIKE 'DS-KT-%'
    UNION ALL SELECT 'exam_candidates', jsonb_build_array(es.code,sch.grade,sch.subject_id,rm_er.room_order,ec.seat_no,ec.seat_row,ec.seat_col,ec.seat_label,ec.registration_no,st.username,c.name,ec.attendance_status,ec.score_value,ec.comment_value,ec.makeup_needed,ec.synced_to_gradebook)::text
        FROM exam_candidates ec JOIN exam_sessions es ON es.id=ec.session_id
        JOIN exam_schedules sch ON sch.id=ec.schedule_id JOIN exam_rooms rm_er ON rm_er.id=ec.exam_room_id
        JOIN school_students st ON st.id=ec.student_id JOIN school_classes c ON c.id=ec.class_id WHERE es.code LIKE 'DS-KT-%'
    UNION ALL SELECT 'student_health_profiles', jsonb_build_array(st.username,hp.blood_type,hp.height_cm,hp.weight_kg,hp.bmi,hp.bmi_category,hp.vision_left,hp.vision_right,hp.has_myopia,hp.allergies,hp.chronic_conditions,hp.insurance_card_no,hp.insurance_valid_to)::text
        FROM student_health_profiles hp JOIN school_students st ON st.id=hp.student_id WHERE hp.insurance_card_no LIKE 'DS-BHYT-%'
    UNION ALL SELECT 'health_checkups', jsonb_build_array(st.username,extract(year FROM ay.start_date)::int,hc.checkup_date,hc.height_cm,hc.weight_kg,hc.bmi,hc.bmi_category,hc.has_myopia,hc.conclusion)::text
        FROM health_checkups hc JOIN school_students st ON st.id=hc.student_id JOIN academic_years ay ON ay.id=hc.academic_year_id
    UNION ALL SELECT 'medical_room_visits', jsonb_build_array(st.username,c.name,v.visit_time,v.symptoms,v.temperature_c,v.notified_guardian,v.sent_home,v.status)::text
        FROM medical_room_visits v JOIN school_students st ON st.id=v.student_id LEFT JOIN school_classes c ON c.id=v.class_id
    UNION ALL SELECT 'fee_categories', jsonb_build_array(extract(year FROM ay.start_date)::int,fc.code,fc.name,fc.fee_group,fc.amount_vnd,fc.due_date,fc.is_mandatory,fc.is_illustrative,fc.status)::text
        FROM fee_categories fc JOIN academic_years ay ON ay.id=fc.academic_year_id WHERE fc.code LIKE 'DS-%'
    UNION ALL SELECT 'student_fee_exemptions', jsonb_build_array(st.username,extract(year FROM ay.start_date)::int,ex.exemption_type,ex.discount_percent,ex.decision_no)::text
        FROM student_fee_exemptions ex JOIN school_students st ON st.id=ex.student_id JOIN academic_years ay ON ay.id=ex.academic_year_id
    UNION ALL SELECT 'fee_invoices', jsonb_build_array(fi.invoice_no,st.username,c.name,fi.total_amount_vnd,fi.discount_amount_vnd,fi.payable_amount_vnd,fi.paid_amount_vnd,fi.due_date,fi.status,fi.payment_method)::text
        FROM fee_invoices fi JOIN school_students st ON st.id=fi.student_id JOIN school_classes c ON c.id=fi.class_id WHERE fi.invoice_no LIKE 'DS-PT-%'
    UNION ALL SELECT 'fee_invoice_items', jsonb_build_array(fi.invoice_no,fc.code,fii.original_amount_vnd,fii.discount_amount_vnd,fii.payable_amount_vnd)::text
        FROM fee_invoice_items fii JOIN fee_invoices fi ON fi.id=fii.invoice_id JOIN fee_categories fc ON fc.id=fii.category_id WHERE fi.invoice_no LIKE 'DS-PT-%'
    UNION ALL SELECT 'facility_assets', jsonb_build_array(fa.asset_code,fa.name,fa.category,r.code,fa.quantity,fa.year_in_use,fa.unit_value_vnd,fa.condition_status,fa.bookable)::text
        FROM facility_assets fa LEFT JOIN rooms r ON r.id=fa.room_id WHERE fa.asset_code LIKE 'DS-TB-%'
    UNION ALL SELECT 'facility_bookings', jsonb_build_array(r.code,fb.booking_date,fb.session,fb.start_period,fb.end_period,c.name,u.username,fb.status)::text
        FROM facility_bookings fb LEFT JOIN rooms r ON r.id=fb.room_id LEFT JOIN school_classes c ON c.id=fb.class_id JOIN people u ON u.id=fb.booked_by
    UNION ALL SELECT 'facility_maintenance_tickets', jsonb_build_array(mt.ticket_code,r.code,fa.asset_code,mt.priority,mt.status,rep.username,asg.username)::text
        FROM facility_maintenance_tickets mt LEFT JOIN rooms r ON r.id=mt.room_id LEFT JOIN facility_assets fa ON fa.id=mt.asset_id JOIN people rep ON rep.id=mt.reported_by LEFT JOIN people asg ON asg.id=mt.assigned_to WHERE mt.ticket_code LIKE 'DS-BH-%'
    UNION ALL SELECT 'facility_inventories', jsonb_build_array(fi.code,extract(year FROM ay.start_date)::int,fi.inventory_date,fi.status,u.username)::text
        FROM facility_inventories fi JOIN academic_years ay ON ay.id=fi.academic_year_id LEFT JOIN people u ON u.id=fi.conducted_by WHERE fi.code LIKE 'DS-KK-%'
    UNION ALL SELECT 'facility_inventory_items', jsonb_build_array(fi.code,fa.asset_code,ii.expected_qty,ii.actual_qty,ii.observed_condition)::text
        FROM facility_inventory_items ii JOIN facility_inventories fi ON fi.id=ii.inventory_id JOIN facility_assets fa ON fa.id=ii.asset_id WHERE fi.code LIKE 'DS-KK-%'
    UNION ALL SELECT 'notification_preferences', jsonb_build_array(u.username,np.in_app_enabled,np.email_enabled,np.sms_enabled,np.zalo_enabled,np.notify_grades,np.notify_attendance,np.notify_library,np.notify_fees,np.notify_health)::text
        FROM notification_preferences np JOIN people u ON u.id=np.user_id
    UNION ALL SELECT 'multichannel_deliveries', jsonb_build_array(d.dedup_key,d.event_type,st.username,ru.username,d.channel,d.status,d.simulated,d.created_at,d.read_at)::text
        FROM multichannel_deliveries d LEFT JOIN school_students st ON st.id=d.student_id JOIN people ru ON ru.id=d.recipient_user_id WHERE d.dedup_key LIKE 'DS-MC-%'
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
        AND NOT EXISTS (SELECT FROM school_classes WHERE combination_id IS NULL OR room_id IS NULL)
        AND (SELECT count(DISTINCT code) FROM subject_combinations WHERE code LIKE 'DS-%')=4
        AND NOT EXISTS (
            SELECT FROM expected_class_subjects ecs CROSS JOIN generate_series(1,2) term_no
            WHERE NOT EXISTS (
                SELECT FROM teaching t WHERE t.class_id=ecs.class_id AND t.term_number=term_no AND t.subject_id=ecs.subject_id
            )
        )
    UNION ALL SELECT 'DL-07', (SELECT count(*) FROM tx_checks)=(24*12*2 + 12*12)
        AND NOT EXISTS (
            SELECT FROM tx_checks WHERE actual_tx<>expected_tx OR actual_gk<>1 OR actual_ck<>1
        )
        AND (SELECT count(*) FROM scores sc JOIN assessments a ON a.id=sc.assessment_id JOIN school_classes c ON c.id=a.class_id) > 140000
    UNION ALL SELECT 'DL-08', (SELECT count(*) FROM recomputed_subj_term)=24*12*2*42
        AND NOT EXISTS (
            SELECT FROM recomputed_subj_term rc
            LEFT JOIN subject_term_results st ON st.student_id=rc.student_id AND st.subject_id=rc.subject_id AND st.term_id=rc.term_id
            WHERE st.student_id IS NULL
               OR st.is_complete IS DISTINCT FROM rc.calc_complete
               OR st.avg_score IS DISTINCT FROM rc.calc_avg
               OR st.comment_value IS DISTINCT FROM rc.calc_comment
        )
        AND NOT EXISTS (
            SELECT FROM recomputed_subj_year rc
            LEFT JOIN subject_year_results sy ON sy.student_id=rc.student_id AND sy.subject_id=rc.subject_id AND sy.academic_year_id=rc.academic_year_id
            WHERE sy.student_id IS NULL
               OR sy.is_complete IS DISTINCT FROM rc.calc_complete
               OR sy.avg_score IS DISTINCT FROM rc.calc_avg
               OR sy.comment_value IS DISTINCT FROM rc.calc_comment
        )
        AND (SELECT count(*) FROM transcript_signoffs sg JOIN school_students s ON s.id=sg.student_id
             JOIN academic_years ay ON ay.id=sg.academic_year_id
             WHERE NOT ay.is_current AND sg.signed_by IS NOT NULL)=24*42
    UNION ALL SELECT 'DL-09', (SELECT count(*) FROM demo_tkb_versions)=2
        AND NOT EXISTS (
            SELECT FROM demo_tkb_versions tv
            WHERE (SELECT count(*) FROM timetable_entries te WHERE te.version_id=tv.id)<>12*29
               OR EXISTS (SELECT FROM timetable_violations v WHERE v.version_id=tv.id AND v.severity='HARD')
        )
        AND NOT EXISTS (
            SELECT version_id, class_id, day_of_week, session, period_no
            FROM timetable_entries WHERE version_id IN (SELECT id FROM demo_tkb_versions)
            GROUP BY version_id, class_id, day_of_week, session, period_no HAVING count(*)>1
        )
        AND NOT EXISTS (
            SELECT version_id, teacher_id, day_of_week, session, period_no
            FROM timetable_entries WHERE version_id IN (SELECT id FROM demo_tkb_versions) AND teacher_id IS NOT NULL
            GROUP BY version_id, teacher_id, day_of_week, session, period_no HAVING count(*)>1
        )
    UNION ALL SELECT 'DL-10',
        NOT EXISTS (
            SELECT copy_id FROM loans WHERE status IN ('BORROWED','OVERDUE') GROUP BY copy_id HAVING count(*)>1
        )
        AND NOT EXISTS (
            SELECT user_id FROM library_cards WHERE status <> 'REPLACED' GROUP BY user_id HAVING count(*)>1
        )
        AND (SELECT count(*) FROM lib_books WHERE deleted_at IS NULL)=190
        AND (SELECT count(*) FROM lib_textbooks)=219
        AND (SELECT count(*) FROM lib_textbooks WHERE series='thong-nhat')=139
        AND (SELECT count(*) FROM lib_textbooks WHERE series='khac')=80
        AND (SELECT count(*) FROM lib_resources)=8
        AND (SELECT count(*) FROM lib_media_cache)=0
        AND (SELECT count(*) FROM book_titles WHERE external_id LIKE 'DS-BT-%' AND deleted_at IS NULL)=300
        AND (SELECT count(*) FROM book_copies WHERE barcode LIKE 'DS-BC-%')=1000
        AND (SELECT count(*) FROM demo_cards WHERE status <> 'REPLACED')=556
        AND (SELECT count(*) FROM demo_cards)=562
        AND (SELECT count(*) FROM demo_loans)=420
        AND (SELECT count(*) FROM lib_digital_loans dl JOIN people p ON p.id=dl.user_id)=600
    UNION ALL SELECT 'DL-11',
        NOT EXISTS (
            SELECT FROM demo_loans
            WHERE status='RETURNED'
              AND late_days <> GREATEST(0, ((returned_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - (due_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date))
        )
        AND NOT EXISTS (
            SELECT FROM demo_loans WHERE status='BORROWED' AND late_days <> 0
        )
        AND NOT EXISTS (
            SELECT FROM demo_loans
            WHERE status='OVERDUE'
              AND (late_days <= 0 OR late_days <> (DATE '2026-11-28' - (due_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date))
        )
        AND (SELECT count(*) FROM demo_loans WHERE status='RETURNED' AND late_days > 0) >= 30
        AND (SELECT count(*) FROM demo_loans WHERE status='OVERDUE') >= 25
        AND (SELECT count(*) FROM demo_loans WHERE status='LOST') >= 5
        AND NOT EXISTS (
            SELECT FROM book_copies bc
            WHERE bc.barcode LIKE 'DS-BC-%'
              AND (
                  (bc.status='BORROWED') <> EXISTS (SELECT 1 FROM loans l WHERE l.copy_id=bc.id AND l.status IN ('BORROWED','OVERDUE'))
                  OR (bc.status='LOST') <> EXISTS (SELECT 1 FROM loans l WHERE l.copy_id=bc.id AND l.status='LOST')
              )
        )
        AND (SELECT count(DISTINCT dp.department_id) FROM dept_plans dp JOIN departments d ON d.id=dp.department_id WHERE d.type='ACADEMIC')=8
        AND (SELECT count(DISTINCT dm.department_id) FROM dept_meetings dm JOIN departments d ON d.id=dm.department_id WHERE d.type='ACADEMIC')=8
        AND NOT EXISTS (
            SELECT FROM dept_meeting_attendees dma
            JOIN dept_meetings dm ON dm.id=dma.meeting_id
            WHERE dm.status <> 'DONE'
        )
        AND NOT EXISTS (
            SELECT FROM dept_meetings dm
            WHERE dm.status='SCHEDULED' AND dm.minutes IS NOT NULL
        )
        AND NOT EXISTS (
            SELECT d.id FROM departments d
            WHERE d.type='ACADEMIC' AND d.is_active
              AND (SELECT count(*) FROM dept_meetings dm WHERE dm.department_id=d.id AND dm.status='DONE' AND dm.scheduled_at <= TIMESTAMPTZ '2026-11-28 23:59:59+07') < 6
        )
        AND (SELECT count(*) FROM student_disciplines sd JOIN school_students st ON st.id=sd.student_id WHERE sd.status='REVOKED') >= 5
    UNION ALL SELECT 'DL-12', NOT EXISTS (
        SELECT FROM people WHERE email !~ '@demo\.example\.test$' OR phone !~ '^(000[1-3][0-9]{6}|09000[0-9]{5})$'
    ) AND NOT EXISTS (
        SELECT FROM school_students WHERE identity_number !~ '^0799999[0-9]{5}$'
    ) AND NOT EXISTS (
        SELECT FROM school_staff WHERE identity_number !~ '^0799998[0-9]{5}$'
    ) AND NOT EXISTS (
        SELECT FROM family WHERE email !~ '@demo\.example\.test$' OR phone !~ '^09000[0-9]{5}$'
    ) AND (SELECT count(*) FROM link_snapshot WHERE status='VERIFIED')=504
    UNION ALL SELECT 'DL-13', (SELECT count(DISTINCT name) FROM canonical)=77
    UNION ALL SELECT 'DL-14',
        -- Môn nhận xét (Điều 6 khoản 2 điểm a TT22): đúng 2 cột TX/HK, không có điểm số
        NOT EXISTS (
            SELECT FROM tx_checks WHERE evaluation_mode='COMMENT' AND actual_tx <> 2
        )
        AND NOT EXISTS (
            SELECT FROM scores sc JOIN assessments a ON a.id=sc.assessment_id
            JOIN school_classes c ON c.id=a.class_id JOIN subjects s ON s.id=a.subject_id
            WHERE s.evaluation_mode='COMMENT' AND sc.value IS NOT NULL
        )
    UNION ALL SELECT 'DL-15',
        -- Cụm chuyên đề học tập (Điều 6 khoản 3 & Điều 7 khoản 1 TT22): không có sổ/điểm/kết quả CHUYEN_DE riêng; 3 môn tổ hợp có cột CĐ; TKB vẫn xếp 3 tiết CHUYEN_DE/tuần
        NOT EXISTS (SELECT FROM gradebooks g JOIN school_classes c ON c.id=g.class_id WHERE g.subject_id='CHUYEN_DE')
        AND NOT EXISTS (SELECT FROM assessments a JOIN school_classes c ON c.id=a.class_id WHERE a.subject_id='CHUYEN_DE')
        AND NOT EXISTS (SELECT FROM subject_term_results r JOIN school_students s ON s.id=r.student_id WHERE r.subject_id='CHUYEN_DE')
        AND NOT EXISTS (SELECT FROM subject_year_results r JOIN school_students s ON s.id=r.student_id WHERE r.subject_id='CHUYEN_DE')
        AND NOT EXISTS (
            SELECT FROM school_classes c
            JOIN terms t ON t.academic_year_id=c.academic_year_id AND t.start_date <= DATE '2026-11-28'
            WHERE EXISTS (SELECT 1 FROM cd_terms_cfg WHERE t.term_number = ANY(term_arr))
              AND (SELECT count(*) FROM assessments a WHERE a.class_id=c.id AND a.term_id=t.id AND a.assessment_type='TX' AND a.title='CĐ') <> 3
        )
        AND NOT EXISTS (
            SELECT FROM demo_tkb_versions tv CROSS JOIN (SELECT id FROM school_classes WHERE year=2026) c
            WHERE (SELECT count(*) FROM timetable_entries te WHERE te.version_id=tv.id AND te.class_id=c.id AND te.subject_id='CHUYEN_DE') <> 3
        )
    UNION ALL SELECT 'DL-16',
        -- Năm học hiện tại 2026–2027 đang học HK1 tại mốc 28/11/2026: sổ HK1 OPEN, có TX & GK (một phần công bố), chưa có điểm CK HK1, chưa có HK2, chưa có kết quả tổng kết/ký học bạ
        (SELECT count(*) FROM gradebooks g JOIN school_classes c ON c.id=g.class_id JOIN terms t ON t.id=g.term_id WHERE c.year=2026 AND t.term_number=1 AND g.status='OPEN') = 12*12
        AND NOT EXISTS (SELECT FROM gradebooks g JOIN school_classes c ON c.id=g.class_id JOIN terms t ON t.id=g.term_id WHERE c.year=2026 AND (t.term_number=2 OR g.status <> 'OPEN'))
        AND (SELECT count(*) FROM assessments a JOIN school_classes c ON c.id=a.class_id WHERE c.year=2026 AND a.is_published=true) > 0
        AND (SELECT count(*) FROM assessments a JOIN school_classes c ON c.id=a.class_id WHERE c.year=2026 AND a.is_published=false) > 0
        AND (SELECT count(*) FROM scores sc JOIN assessments a ON a.id=sc.assessment_id JOIN school_classes c ON c.id=a.class_id WHERE c.year=2026 AND a.assessment_type IN ('TX','MIDTERM')) > 10000
        AND NOT EXISTS (SELECT FROM scores sc JOIN assessments a ON a.id=sc.assessment_id JOIN school_classes c ON c.id=a.class_id WHERE c.year=2026 AND a.assessment_type='FINAL')
        AND NOT EXISTS (SELECT FROM assessments a JOIN school_classes c ON c.id=a.class_id JOIN terms t ON t.id=a.term_id WHERE c.year=2026 AND t.term_number=2)
        AND NOT EXISTS (SELECT FROM subject_term_results r JOIN school_students s ON s.id=r.student_id JOIN terms t ON t.id=r.term_id JOIN academic_years ay ON ay.id=t.academic_year_id WHERE ay.is_current)
        AND NOT EXISTS (SELECT FROM subject_year_results r JOIN school_students s ON s.id=r.student_id JOIN academic_years ay ON ay.id=r.academic_year_id WHERE ay.is_current)
        AND NOT EXISTS (SELECT FROM student_term_results r JOIN school_classes c ON c.id=r.class_id WHERE c.year=2026)
        AND NOT EXISTS (SELECT FROM student_year_results r JOIN school_classes c ON c.id=r.class_id WHERE c.year=2026)
        AND NOT EXISTS (SELECT FROM transcript_signoffs sg JOIN school_students s ON s.id=sg.student_id JOIN academic_years ay ON ay.id=sg.academic_year_id WHERE ay.is_current)
        AND NOT EXISTS (SELECT FROM attendance_sessions s JOIN school_classes c ON c.id=s.class_id WHERE c.year=2026 AND s.session_date > DATE '2026-11-28')
    UNION ALL SELECT 'DL-17',
        -- Ngân hàng đề V35 (NHD-01..06): 17.054 câu VNHSGE khớp nguồn 9 môn 100%, >=30 đề GV đủ trạng thái, >=1.500 lượt làm bài (có cả tự luận đã chấm & chờ chấm), điểm ôn tập không ghi vào assessments/scores
        (SELECT count(*) FROM qb_questions WHERE source='VNHSGE' AND deleted_at IS NULL) = 17054
        AND (SELECT count(*) FROM qb_questions WHERE source='VNHSGE' AND subject_id='TOAN' AND deleted_at IS NULL) = 2550
        AND (SELECT count(*) FROM qb_questions WHERE source='VNHSGE' AND subject_id='ANH' AND deleted_at IS NULL) = 2500
        AND (SELECT count(*) FROM qb_questions WHERE source='VNHSGE' AND subject_id='LY' AND deleted_at IS NULL) = 2000
        AND (SELECT count(*) FROM qb_questions WHERE source='VNHSGE' AND subject_id='SU' AND deleted_at IS NULL) = 2000
        AND (SELECT count(*) FROM qb_questions WHERE source='VNHSGE' AND subject_id='DIA' AND deleted_at IS NULL) = 2000
        AND (SELECT count(*) FROM qb_questions WHERE source='VNHSGE' AND subject_id='GDCD' AND deleted_at IS NULL) = 1997
        AND (SELECT count(*) FROM qb_questions WHERE source='VNHSGE' AND subject_id='SINH' AND deleted_at IS NULL) = 1990
        AND (SELECT count(*) FROM qb_questions WHERE source='VNHSGE' AND subject_id='HOA' AND deleted_at IS NULL) = 1987
        AND (SELECT count(*) FROM qb_questions WHERE source='VNHSGE' AND subject_id='VAN' AND deleted_at IS NULL) = 30
        AND (SELECT count(*) FROM qb_exams WHERE external_code LIKE 'DS-EXAM-%' AND deleted_at IS NULL) = 32
        AND (SELECT count(DISTINCT status) FROM qb_exams WHERE external_code LIKE 'DS-EXAM-%' AND deleted_at IS NULL) = 3
        AND (SELECT count(*) FROM qb_attempts att JOIN qb_exams e ON e.id=att.exam_id WHERE e.external_code LIKE 'DS-EXAM-%') = 1512
        AND (SELECT count(*) FROM qb_attempts att JOIN qb_exams e ON e.id=att.exam_id WHERE e.external_code LIKE 'DS-EXAM-%' AND att.status='GRADED') > 1400
        AND (SELECT count(*) FROM qb_attempts att JOIN qb_exams e ON e.id=att.exam_id WHERE e.external_code LIKE 'DS-EXAM-%' AND att.status='SUBMITTED') >= 80
        AND (SELECT count(*) FROM qb_exam_questions eq JOIN qb_exams e ON e.id=eq.exam_id WHERE e.external_code='DS-EXAM-001') = 40
        AND NOT EXISTS (SELECT FROM assessments a JOIN school_classes c ON c.id=a.class_id WHERE a.assessment_type NOT IN ('TX','MIDTERM','FINAL'))
    UNION ALL SELECT 'DL-18',
        -- Cấu hình 3 môn chuyên đề học tập từng tổ hợp (QC đợt 4): đọc từ subject_combination_study_topics thay vì xếp chữ cái
        NOT EXISTS (
            SELECT FROM subject_combinations sc
            WHERE sc.code LIKE 'DS-%'
              AND (SELECT array_agg(scst.subject_id ORDER BY scst.ordinal) FROM subject_combination_study_topics scst WHERE scst.combination_id=sc.id)
                  IS DISTINCT FROM (CASE sc.code
                      WHEN 'DS-KHTN-1' THEN ARRAY['TOAN','LY','HOA']::varchar[]
                      WHEN 'DS-KHTN-2' THEN ARRAY['TOAN','LY','HOA']::varchar[]
                      WHEN 'DS-KHXH-1' THEN ARRAY['VAN','DIA','GDCD']::varchar[]
                      WHEN 'DS-KHXH-2' THEN ARRAY['VAN','SU','DIA']::varchar[]
                  END)
        )
        AND NOT EXISTS (
            SELECT FROM assessments a JOIN school_classes c ON c.id=a.class_id
            WHERE c.name IN ('10A4','11A4','12A4') AND a.assessment_type='TX' AND a.title='CĐ'
              AND a.subject_id NOT IN ('VAN','SU','DIA')
        )
    UNION ALL SELECT 'DL-19',
        -- Sổ đầu bài điện tử & Lịch báo giảng V36: 156 tuần (12 lớp 2026 x 13 tuần 05/09..28/11, tuần 1..11 APPROVED, 12..13 OPEN),
        -- 4.247 tiết (4.235 tiết TKB + 12 tiết MAKEUP ở tiết 5 trống), 36 tiết SUBSTITUTE cùng tổ không trùng tiết,
        -- 16 tiết PENDING & 12 tiết RECORDED chưa ký ngày 27..28/11, HĐTN cho Chào cờ/SHL, PPCT tham chiếu SGK thống nhất,
        -- vắng buổi khớp attendance_records + >= 12 vắng 1 tiết không sinh bản ghi nghỉ buổi
        (SELECT count(*) FROM curriculum_lessons) >= 1500
        AND NOT EXISTS (
            SELECT FROM curriculum_lessons
            WHERE lesson_title NOT LIKE '%minh họa — cần tổ chuyên môn cập nhật PPCT%'
        )
        AND (SELECT count(*) FROM lesson_log_weeks w JOIN school_classes c ON c.id=w.class_id WHERE c.year=2026) = 12*13
        AND (SELECT count(*) FROM lesson_log_weeks w JOIN school_classes c ON c.id=w.class_id WHERE c.year=2026 AND w.week_number BETWEEN 1 AND 11 AND w.status='APPROVED' AND w.approved_by IS NOT NULL AND w.approved_at IS NOT NULL) = 12*11
        AND (SELECT count(*) FROM lesson_log_weeks w JOIN school_classes c ON c.id=w.class_id WHERE c.year=2026 AND w.week_number IN (12,13) AND w.status='OPEN' AND w.approved_by IS NULL) = 12*2
        AND (SELECT min(w.week_start) FROM lesson_log_weeks w JOIN school_classes c ON c.id=w.class_id WHERE c.year=2026) = DATE '2026-09-05'
        AND (SELECT max(w.week_end) FROM lesson_log_weeks w JOIN school_classes c ON c.id=w.class_id WHERE c.year=2026) = DATE '2026-11-28'
        AND (SELECT min(ll.lesson_date) FROM lesson_logs ll JOIN school_classes c ON c.id=ll.class_id WHERE c.year=2026) = DATE '2026-09-05'
        AND (SELECT max(ll.lesson_date) FROM lesson_logs ll JOIN school_classes c ON c.id=ll.class_id WHERE c.year=2026) = DATE '2026-11-28'
        AND (SELECT count(*) FROM lesson_logs ll JOIN school_classes c ON c.id=ll.class_id WHERE c.year=2026) = 4247
        AND (SELECT count(*) FROM lesson_logs ll JOIN school_classes c ON c.id=ll.class_id WHERE c.year=2026 AND ll.lesson_mode IN ('REGULAR','SUBSTITUTE')) = 4235
        AND (SELECT count(*) FROM lesson_logs ll JOIN lesson_log_weeks w ON w.id=ll.week_id JOIN school_classes c ON c.id=ll.class_id WHERE c.year=2026 AND ll.lesson_mode='MAKEUP' AND ll.period_no=5 AND ll.timetable_entry_id IS NULL AND w.week_number BETWEEN 3 AND 12 AND ll.status='SIGNED') = 12
        AND (SELECT count(DISTINCT ll.class_id) FROM lesson_logs ll JOIN school_classes c ON c.id=ll.class_id WHERE c.year=2026 AND ll.lesson_mode='MAKEUP') = 12
        AND (SELECT count(*) FROM lesson_logs ll JOIN lesson_log_weeks w ON w.id=ll.week_id JOIN school_classes c ON c.id=ll.class_id WHERE c.year=2026 AND ll.lesson_mode='SUBSTITUTE' AND w.week_number BETWEEN 2 AND 13) = 36
        AND NOT EXISTS (
            SELECT FROM lesson_logs ll
            JOIN school_classes c ON c.id=ll.class_id
            LEFT JOIN staff_profiles sp_s ON sp_s.user_id=ll.scheduled_teacher_id
            LEFT JOIN staff_profiles sp_a ON sp_a.user_id=ll.actual_teacher_id
            WHERE c.year=2026 AND ll.lesson_mode='SUBSTITUTE'
              AND (ll.scheduled_teacher_id IS NULL OR ll.actual_teacher_id IS NULL
                   OR ll.scheduled_teacher_id = ll.actual_teacher_id
                   OR sp_s.department_id IS DISTINCT FROM sp_a.department_id
                   OR nullif(trim(ll.substitute_reason),'') IS NULL)
        )
        AND NOT EXISTS (
            SELECT ll.actual_teacher_id, ll.lesson_date, ll.session, ll.period_no
            FROM lesson_logs ll JOIN school_classes c ON c.id=ll.class_id
            WHERE c.year=2026 AND ll.actual_teacher_id IS NOT NULL
            GROUP BY ll.actual_teacher_id, ll.lesson_date, ll.session, ll.period_no
            HAVING count(*) > 1
        )
        AND NOT EXISTS (
            SELECT ll.room_id, ll.lesson_date, ll.session, ll.period_no
            FROM lesson_logs ll JOIN school_classes c ON c.id=ll.class_id
            WHERE c.year=2026 AND ll.room_id IS NOT NULL
            GROUP BY ll.room_id, ll.lesson_date, ll.session, ll.period_no
            HAVING count(*) > 1
        )
        AND NOT EXISTS (
            SELECT FROM lesson_logs ll
            JOIN school_classes c ON c.id=ll.class_id
            JOIN teacher_unavailability tu
              ON tu.term_id=ll.term_id AND tu.teacher_id=ll.actual_teacher_id
             AND tu.day_of_week=ll.day_of_week AND tu.session=ll.session AND tu.period_no=ll.period_no
            WHERE c.year=2026
        )
        AND NOT EXISTS (
            SELECT FROM lesson_logs ll JOIN lesson_log_weeks w ON w.id=ll.week_id JOIN school_classes c ON c.id=ll.class_id
            WHERE c.year=2026 AND w.week_number <= 11 AND ll.status <> 'SIGNED'
        )
        AND (SELECT count(*) FROM lesson_logs ll JOIN school_classes c ON c.id=ll.class_id WHERE c.year=2026 AND ll.status='PENDING') = 16
        AND NOT EXISTS (
            SELECT FROM lesson_logs ll JOIN lesson_log_weeks w ON w.id=ll.week_id JOIN school_classes c ON c.id=ll.class_id
            WHERE c.year=2026 AND ll.status='PENDING'
              AND (w.week_number <> 13
                   OR ll.lesson_date NOT IN (DATE '2026-11-27', DATE '2026-11-28')
                   OR ll.signed_by IS NOT NULL OR ll.signed_at IS NOT NULL
                   OR ll.lesson_title IS NOT NULL OR ll.comment IS NOT NULL OR ll.rating IS NOT NULL OR ll.absent_count <> 0)
        )
        AND (SELECT count(*) FROM lesson_logs ll JOIN school_classes c ON c.id=ll.class_id WHERE c.year=2026 AND ll.status='RECORDED') = 12
        AND NOT EXISTS (
            SELECT FROM lesson_logs ll JOIN lesson_log_weeks w ON w.id=ll.week_id JOIN school_classes c ON c.id=ll.class_id
            WHERE c.year=2026 AND ll.status='RECORDED'
              AND (w.week_number <> 13
                   OR ll.lesson_title IS NULL OR ll.comment IS NULL OR ll.rating NOT IN ('A','B','C','D')
                   OR ll.signed_by IS NOT NULL OR ll.signed_at IS NOT NULL)
        )
        AND (SELECT count(*) FROM lesson_logs ll JOIN school_classes c ON c.id=ll.class_id WHERE c.year=2026 AND ll.status='SIGNED' AND ll.signed_by=ll.actual_teacher_id AND ll.signed_at IS NOT NULL AND ll.lesson_title IS NOT NULL AND ll.comment IS NOT NULL AND ll.rating IN ('A','B','C','D')) = 4219
        AND NOT EXISTS (
            SELECT FROM lesson_logs ll JOIN school_classes c ON c.id=ll.class_id
            WHERE c.year=2026 AND ll.kind IN ('SALUTE','HOMEROOM')
              AND (ll.planned_title NOT LIKE '%HĐTN%' OR (ll.status <> 'PENDING' AND ll.lesson_title NOT LIKE '%HĐTN%'))
        )
        AND NOT EXISTS (
            SELECT FROM lesson_logs ll JOIN school_classes c ON c.id=ll.class_id
            WHERE c.year=2026
              AND ll.absent_count <> (SELECT count(*) FROM lesson_log_absences lla WHERE lla.lesson_log_id=ll.id)
        )
        AND (SELECT count(*) FROM lesson_log_absences lla JOIN lesson_logs ll ON ll.id=lla.lesson_log_id JOIN school_classes c ON c.id=ll.class_id WHERE c.year=2026) > 0
        AND NOT EXISTS (
            SELECT FROM lesson_logs ll
            JOIN school_classes c ON c.id=ll.class_id
            JOIN attendance_sessions ats ON ats.class_id=ll.class_id AND ats.session_date=ll.lesson_date AND ats.session_type=ll.session
            JOIN attendance_records ar ON ar.session_id=ats.id AND ar.status IN ('EXCUSED_ABSENCE','UNEXCUSED_ABSENCE')
            WHERE c.year=2026 AND ll.status <> 'PENDING'
              AND (
                  NOT EXISTS (
                      SELECT 1 FROM lesson_log_absences lla
                      WHERE lla.lesson_log_id=ll.id AND lla.student_id=ar.student_id AND lla.absence_status=ar.status
                  )
                  OR NOT EXISTS (
                      SELECT 1 FROM lesson_log_synced_session_absences sa
                      WHERE sa.session_id=ats.id AND sa.student_id=ar.student_id
                  )
              )
        )
        AND (SELECT count(*) FROM lesson_log_synced_session_absences sa JOIN attendance_sessions ats ON ats.id=sa.session_id JOIN school_classes c ON c.id=ats.class_id WHERE c.year=2026) > 0
        AND (
            SELECT count(*)
            FROM lesson_log_absences lla
            JOIN lesson_logs ll ON ll.id=lla.lesson_log_id
            JOIN school_classes c ON c.id=ll.class_id
            WHERE c.year=2026
              AND NOT EXISTS (
                  SELECT 1 FROM attendance_sessions ats
                  JOIN attendance_records ar ON ar.session_id=ats.id
                  WHERE ats.class_id=ll.class_id AND ats.session_date=ll.lesson_date AND ats.session_type=ll.session
                    AND ar.student_id=lla.student_id AND ar.status IN ('EXCUSED_ABSENCE','UNEXCUSED_ABSENCE')
              )
              AND (
                  SELECT count(*) FROM lesson_logs ll2
                  WHERE ll2.class_id=ll.class_id AND ll2.lesson_date=ll.lesson_date AND ll2.session=ll.session
                    AND ll2.status IN ('RECORDED','SIGNED')
              ) >= 3
              AND (
                  SELECT count(*) FROM lesson_log_absences lla2
                  JOIN lesson_logs ll2 ON ll2.id=lla2.lesson_log_id
                  WHERE ll2.class_id=ll.class_id AND ll2.lesson_date=ll.lesson_date AND ll2.session=ll.session
                    AND lla2.student_id=lla.student_id
              ) = 1
        ) >= 12
        AND (SELECT count(*) FROM lesson_log_unlock_requests ur JOIN lesson_log_weeks w ON w.id=ur.week_id JOIN school_classes c ON c.id=w.class_id WHERE c.year=2026) = 3
        AND (SELECT count(*) FROM lesson_log_unlock_requests ur JOIN lesson_log_weeks w ON w.id=ur.week_id JOIN school_classes c ON c.id=w.class_id WHERE c.year=2026 AND ur.status='PENDING' AND w.status='APPROVED') = 2
        AND (SELECT count(*) FROM lesson_log_unlock_requests ur JOIN lesson_log_weeks w ON w.id=ur.week_id JOIN school_classes c ON c.id=w.class_id WHERE c.year=2026 AND ur.status='REJECTED' AND w.status='APPROVED') = 1
    UNION ALL SELECT 'DL-20',
        -- Kỳ thi tập trung V37: DS-KT-GK1-2026 (MIDTERM COMPLETED 02..07/11/2026, khớp 1-1 scores MIDTERM attempt=1)
        -- & DS-KT-CK1-2026 (FINAL PLANNED 21..26/12/2026, score_value IS NULL); 1 khối/ca (<=7 phòng/ca <=12 phòng DS-P*),
        -- SBD 100001..120168, <=24 HS/phòng (4x6 B01..B24), 2 giám thị/phòng (0 cùng môn mọi khối, 2 GT không cùng môn dạy, 0 trùng TKB/ca, chênh <=1 ca)
        (SELECT count(*) FROM exam_sessions WHERE code LIKE 'DS-KT-%') = 2
        AND EXISTS (
            SELECT FROM exam_sessions
            WHERE code='DS-KT-GK1-2026' AND exam_type='MIDTERM' AND status='COMPLETED'
              AND start_date=DATE '2026-11-02' AND end_date=DATE '2026-11-07' AND max_students_per_room=24
        )
        AND EXISTS (
            SELECT FROM exam_sessions
            WHERE code='DS-KT-CK1-2026' AND exam_type='FINAL' AND status='PLANNED'
              AND start_date=DATE '2026-12-21' AND end_date=DATE '2026-12-26' AND max_students_per_room=24
        )
        AND (SELECT count(*) FROM exam_schedules sch JOIN exam_sessions es ON es.id=sch.session_id WHERE es.code='DS-KT-GK1-2026') = 24
        AND (SELECT count(*) FROM exam_schedules sch JOIN exam_sessions es ON es.id=sch.session_id WHERE es.code='DS-KT-CK1-2026') = 24
        AND NOT EXISTS (
            SELECT sch.session_id, sch.exam_date, sch.shift
            FROM exam_schedules sch JOIN exam_sessions es ON es.id=sch.session_id
            WHERE es.code LIKE 'DS-KT-%'
            GROUP BY sch.session_id, sch.exam_date, sch.shift
            HAVING count(DISTINCT sch.grade) > 1 OR count(*) > 1
        )
        AND NOT EXISTS (
            SELECT sch.session_id, sch.exam_date, sch.shift
            FROM exam_rooms er JOIN exam_schedules sch ON sch.id=er.schedule_id JOIN exam_sessions es ON es.id=er.session_id
            WHERE es.code LIKE 'DS-KT-%'
            GROUP BY sch.session_id, sch.exam_date, sch.shift
            HAVING count(*) > 7 OR count(*) > 12 OR count(*) <> count(DISTINCT er.room_id)
        )
        AND NOT EXISTS (
            SELECT FROM exam_sessions es CROSS JOIN (VALUES (10,'100001','100168'),(11,'110001','110168'),(12,'120001','120168')) AS g(grade,min_no,max_no)
            WHERE es.code LIKE 'DS-KT-%'
              AND (
                  (SELECT count(*) FROM exam_registrations er WHERE er.session_id=es.id AND er.grade=g.grade) <> 168
                  OR (SELECT min(er.registration_no) FROM exam_registrations er WHERE er.session_id=es.id AND er.grade=g.grade) <> g.min_no
                  OR (SELECT max(er.registration_no) FROM exam_registrations er WHERE er.session_id=es.id AND er.grade=g.grade) <> g.max_no
              )
        )
        AND NOT EXISTS (
            SELECT FROM exam_rooms er
            JOIN exam_sessions es ON es.id=er.session_id
            JOIN rooms rm ON rm.id=er.room_id
            WHERE es.code LIKE 'DS-KT-%'
              AND (rm.code NOT LIKE 'DS-P%' OR rm.type <> 'CLASSROOM'
                   OR er.max_capacity <> 24 OR er.seat_cols <> 4 OR er.seat_rows <> 6
                   OR (SELECT count(*) FROM exam_candidates ec WHERE ec.exam_room_id=er.id) NOT BETWEEN 1 AND 24)
        )
        AND NOT EXISTS (
            SELECT FROM exam_candidates ec JOIN exam_sessions es ON es.id=ec.session_id
            WHERE es.code LIKE 'DS-KT-%'
              AND (ec.seat_no NOT BETWEEN 1 AND 24
                   OR ec.seat_row <> ((ec.seat_no - 1) / 4) + 1
                   OR ec.seat_col <> ((ec.seat_no - 1) % 4) + 1
                   OR ec.seat_label <> 'B' || lpad(ec.seat_no::text, 2, '0'))
        )
        AND NOT EXISTS (
            SELECT FROM exam_candidates ec
            JOIN exam_sessions es ON es.id=ec.session_id
            JOIN exam_schedules sch ON sch.id=ec.schedule_id
            LEFT JOIN assessments a
              ON a.class_id=ec.class_id AND a.term_id=es.term_id AND a.subject_id=sch.subject_id
             AND a.assessment_type='MIDTERM' AND a.ordinal=1
            LEFT JOIN scores sc
              ON sc.assessment_id=a.id AND sc.student_id=ec.student_id AND sc.attempt=1
            WHERE es.code='DS-KT-GK1-2026'
              AND (sc.id IS NULL
                   OR ec.score_value IS DISTINCT FROM sc.value
                   OR ec.comment_value IS DISTINCT FROM sc.comment_value
                   OR ec.absence_reason IS DISTINCT FROM sc.absence_reason
                   OR ec.attendance_status <> (CASE sc.absence_type WHEN 'EXCUSED' THEN 'EXCUSED' WHEN 'UNEXCUSED' THEN 'UNEXCUSED' ELSE 'PRESENT' END)
                   OR ec.makeup_needed <> (sc.absence_type = 'EXCUSED')
                   OR NOT ec.synced_to_gradebook)
        )
        AND NOT EXISTS (
            SELECT FROM exam_candidates ec JOIN exam_sessions es ON es.id=ec.session_id
            WHERE es.code='DS-KT-CK1-2026'
              AND (ec.score_value IS NOT NULL OR ec.comment_value IS NOT NULL
                   OR ec.attendance_status <> 'PRESENT' OR ec.makeup_needed OR ec.synced_to_gradebook)
        )
        AND NOT EXISTS (
            SELECT FROM exam_rooms er JOIN exam_sessions es ON es.id=er.session_id
            WHERE es.code LIKE 'DS-KT-%'
              AND (
                  (SELECT count(*) FROM exam_room_proctors erp WHERE erp.exam_room_id=er.id) <> 2
                  OR (SELECT count(DISTINCT erp.teacher_id) FROM exam_room_proctors erp WHERE erp.exam_room_id=er.id) <> 2
              )
        )
        AND NOT EXISTS (
            SELECT FROM exam_room_proctors erp
            JOIN exam_rooms er ON er.id=erp.exam_room_id
            JOIN exam_schedules sch ON sch.id=er.schedule_id
            JOIN exam_sessions es ON es.id=er.session_id
            LEFT JOIN staff_profiles sp ON sp.user_id=erp.teacher_id
            WHERE es.code LIKE 'DS-KT-%'
              AND (
                  sp.main_subject_id = sch.subject_id
                  OR EXISTS (
                      SELECT 1 FROM teaching_assignments ta JOIN classes c ON c.id=ta.class_id
                      WHERE c.academic_year_id=es.academic_year_id
                        AND ta.subject_id=sch.subject_id AND ta.teacher_id=erp.teacher_id
                  )
                  OR EXISTS (
                      SELECT 1 FROM timetable_entries te
                      JOIN timetable_versions tv ON tv.id=te.version_id
                      JOIN timetable_periods tp ON tp.session=te.session AND tp.period_no=te.period_no
                      WHERE tv.term_id=es.term_id AND tv.status='PUBLISHED'
                        AND te.teacher_id=erp.teacher_id
                        AND te.day_of_week=extract(isodow FROM sch.exam_date)::int
                        AND te.session=(CASE WHEN sch.shift LIKE 'MORNING%' THEN 'MORNING' ELSE 'AFTERNOON' END)
                        AND tp.start_time <= sch.end_time AND tp.end_time >= sch.start_time
                  )
              )
        )
        AND NOT EXISTS (
            SELECT FROM exam_room_proctors erp1
            JOIN exam_room_proctors erp2 ON erp2.exam_room_id=erp1.exam_room_id AND erp2.proctor_slot=2
            JOIN exam_rooms er ON er.id=erp1.exam_room_id
            JOIN exam_sessions es ON es.id=er.session_id
            LEFT JOIN staff_profiles sp1 ON sp1.user_id=erp1.teacher_id
            LEFT JOIN staff_profiles sp2 ON sp2.user_id=erp2.teacher_id
            WHERE es.code LIKE 'DS-KT-%'
              AND erp1.proctor_slot=1
              AND (
                  sp1.main_subject_id IS NOT DISTINCT FROM sp2.main_subject_id
                  OR EXISTS (
                      SELECT 1
                      FROM teaching_assignments ta1
                      JOIN classes c1 ON c1.id=ta1.class_id
                      JOIN teaching_assignments ta2 ON ta2.subject_id=ta1.subject_id
                      JOIN classes c2 ON c2.id=ta2.class_id
                      WHERE c1.academic_year_id=es.academic_year_id
                        AND c2.academic_year_id=es.academic_year_id
                        AND ta1.teacher_id=erp1.teacher_id
                        AND ta2.teacher_id=erp2.teacher_id
                  )
              )
        )
        AND NOT EXISTS (
            SELECT sch.session_id, sch.exam_date, sch.shift, erp.teacher_id
            FROM exam_room_proctors erp
            JOIN exam_rooms er ON er.id=erp.exam_room_id
            JOIN exam_schedules sch ON sch.id=er.schedule_id
            JOIN exam_sessions es ON es.id=er.session_id
            WHERE es.code LIKE 'DS-KT-%'
            GROUP BY sch.session_id, sch.exam_date, sch.shift, erp.teacher_id
            HAVING count(*) > 1
        )
        AND NOT EXISTS (
            SELECT es.id
            FROM exam_sessions es
            WHERE es.code LIKE 'DS-KT-%'
              AND (
                  SELECT max(cnt) - min(cnt)
                  FROM (
                      SELECT sp.user_id, count(erp.exam_room_id) AS cnt
                      FROM school_staff sp
                      LEFT JOIN exam_room_proctors erp ON erp.teacher_id=sp.user_id
                        AND erp.exam_room_id IN (SELECT id FROM exam_rooms WHERE session_id=es.id)
                      WHERE sp.main_subject_id IS NOT NULL
                      GROUP BY sp.user_id
                  ) loads
              ) > 1
        )
    UNION ALL SELECT 'DL-21',
        -- Y tế học đường V40: 504 hồ sơ sức khỏe BHYT giả lập (DS-BHYT-*), 504 lượt khám định kỳ đầu năm, 300 lượt phòng y tế, BMI khớp công thức
        (SELECT count(*) FROM student_health_profiles hp JOIN school_students st ON st.id=hp.student_id WHERE hp.insurance_card_no LIKE 'DS-BHYT-%') = 504
        AND (SELECT count(*) FROM health_checkups hc JOIN school_students st ON st.id=hc.student_id) = 504
        AND (SELECT count(*) FROM medical_room_visits v JOIN school_students st ON st.id=v.student_id) = 300
        AND NOT EXISTS (
            SELECT FROM student_health_profiles hp JOIN school_students st ON st.id=hp.student_id
            WHERE hp.bmi IS NULL OR hp.bmi <> round(hp.weight_kg / ((hp.height_cm / 100.0) * (hp.height_cm / 100.0)), 1)
        )
    UNION ALL SELECT 'DL-22',
        -- Khoản thu mô phỏng V41: học phí công lập = 0đ (miễn theo NQ 217/2025/QH15), 4 danh mục minh họa, 45 hỗ trợ/miễn giảm BHYT/dịch vụ, 504 phiếu thu đủ 5 trạng thái
        (SELECT count(*) FROM fee_categories WHERE code LIKE 'DS-%' AND is_illustrative = TRUE) = 4
        AND EXISTS (SELECT FROM fee_categories WHERE code = 'DS-HP-2026' AND fee_group = 'TUITION' AND amount_vnd = 0)
        AND (SELECT count(*) FROM student_fee_exemptions ex JOIN school_students st ON st.id=ex.student_id) = 45
        AND (SELECT count(*) FROM fee_invoices WHERE invoice_no LIKE 'DS-PT-%') = 504
        AND (SELECT count(DISTINCT status) FROM fee_invoices WHERE invoice_no LIKE 'DS-PT-%') = 5
        AND NOT EXISTS (
            SELECT FROM fee_invoices fi
            WHERE fi.invoice_no LIKE 'DS-PT-%'
              AND (fi.paid_amount_vnd > fi.payable_amount_vnd
                   OR fi.payable_amount_vnd <> (SELECT COALESCE(sum(i.payable_amount_vnd), 0) FROM fee_invoice_items i WHERE i.invoice_id = fi.id))
        )
    UNION ALL SELECT 'DL-23',
        -- Cơ sở vật chất V42: 400 tài sản, 150 đặt phòng (0 trùng TKB PUBLISHED, 0 trùng exam_rooms, 0 trùng nhau), 40 báo hỏng, 2 đợt kiểm kê
        (SELECT count(*) FROM facility_assets WHERE asset_code LIKE 'DS-TB-%') = 400
        AND (SELECT count(*) FROM facility_bookings fb JOIN people u ON u.id=fb.booked_by) = 150
        AND (SELECT count(*) FROM facility_maintenance_tickets WHERE ticket_code LIKE 'DS-BH-%') = 40
        AND (SELECT count(*) FROM facility_inventories WHERE code LIKE 'DS-KK-%') = 2
        AND NOT EXISTS (
            SELECT FROM facility_bookings fb
            JOIN timetable_entries te ON te.room_id=fb.room_id AND te.day_of_week=extract(isodow FROM fb.booking_date)::smallint
                AND te.session=fb.session AND te.period_no BETWEEN fb.start_period AND fb.end_period
            JOIN timetable_versions tv ON tv.id=te.version_id AND tv.status='PUBLISHED'
            JOIN terms t ON t.id=tv.term_id AND fb.booking_date BETWEEN t.start_date AND t.end_date
            WHERE fb.status <> 'CANCELLED'
        )
        AND NOT EXISTS (
            SELECT FROM facility_bookings fb
            JOIN exam_rooms er ON er.room_id=fb.room_id
            JOIN exam_schedules sch ON sch.id=er.schedule_id AND sch.exam_date=fb.booking_date
                AND sch.shift LIKE (CASE WHEN fb.session='MORNING' THEN 'MORNING%' ELSE 'AFTERNOON%' END)
            JOIN exam_sessions es ON es.id=er.session_id AND es.status <> 'CANCELLED'
            WHERE fb.status <> 'CANCELLED'
        )
        AND NOT EXISTS (
            SELECT FROM facility_bookings b1
            JOIN facility_bookings b2 ON b1.id < b2.id AND b1.room_id=b2.room_id
                AND b1.booking_date=b2.booking_date AND b1.session=b2.session
                AND b1.start_period <= b2.end_period AND b1.end_period >= b2.start_period
            WHERE b1.status='CONFIRMED' AND b2.status='CONFIRMED'
        )
    UNION ALL SELECT 'DL-24',
        -- Thông báo đa kênh V43 & Chuyên cần đầy đủ 2026-2027 (73 ngày học/lớp): 479 cấu hình PH (M13, IN_APP luôn bật), 400 nhật ký đủ 5 sự kiện & 4 kênh, kênh ngoài không lộ chi tiết cá nhân
        (SELECT count(*) FROM notification_preferences np JOIN people u ON u.id=np.user_id WHERE np.in_app_enabled = TRUE) = 479
        AND (SELECT count(*) FROM multichannel_deliveries WHERE dedup_key LIKE 'DS-MC-%') = 400
        AND (SELECT count(DISTINCT event_type) FROM multichannel_deliveries WHERE dedup_key LIKE 'DS-MC-%') = 5
        AND (SELECT count(DISTINCT channel) FROM multichannel_deliveries WHERE dedup_key LIKE 'DS-MC-%') = 4
        AND NOT EXISTS (
            SELECT FROM multichannel_deliveries d
            WHERE d.dedup_key LIKE 'DS-MC-%'
              AND d.channel IN ('EMAIL', 'SMS_SIMULATED', 'ZALO_SIMULATED')
              AND d.body NOT LIKE '%đăng nhập Cổng nội bộ%'
        )
        AND NOT EXISTS (
            SELECT FROM school_classes c
            WHERE c.year = 2026
              AND (SELECT count(*) FROM attendance_sessions s WHERE s.class_id=c.id AND s.session_date BETWEEN DATE '2026-09-05' AND DATE '2026-11-28') < 73
        )
)
SELECT jsonb_build_object(
    'checks', (SELECT jsonb_object_agg(code,passed ORDER BY code) FROM checks),
    'tables', (SELECT jsonb_object_agg(name,jsonb_build_object('count',n,'sha256',digest) ORDER BY name) FROM (
        SELECT name,count(*) AS n,encode(sha256(convert_to(string_agg(value,E'\n' ORDER BY value COLLATE "C"),'UTF8')),'hex') AS digest
        FROM canonical GROUP BY name
    ) totals));
