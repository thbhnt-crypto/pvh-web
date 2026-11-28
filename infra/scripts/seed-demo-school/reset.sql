-- Only clear rows owned by the staged synthetic identities/classes. Keep departments, years and terms
-- because those reference shared academic catalog entries.
CREATE TEMP TABLE ds_old_users ON COMMIT DROP AS
SELECT u.id FROM users u JOIN ds_people p USING(username) WHERE u.code='DS-'||p.username;
CREATE TEMP TABLE ds_old_classes ON COMMIT DROP AS
SELECT c.id FROM classes c JOIN ds_year_map y ON y.id=c.academic_year_id
JOIN ds_classes p ON p.year=y.y AND p.name=c.name WHERE c.room_number='DS-R'||lpad(p.number::text,2,'0');

DO $reset_guard$
BEGIN
    IF EXISTS (
        SELECT FROM enrollments e WHERE (e.class_id IN (SELECT id FROM ds_old_classes))
            <> (e.student_id IN (SELECT id FROM ds_old_users))
    ) OR EXISTS (
        SELECT FROM teaching_assignments a WHERE (a.class_id IN (SELECT id FROM ds_old_classes))
            <> (a.teacher_id IN (SELECT id FROM ds_old_users))
    ) OR EXISTS (
        SELECT FROM guardian_student_links l JOIN guardians g ON g.id=l.guardian_id
        WHERE (g.user_id IN (SELECT id FROM ds_old_users)) <> (l.student_id IN (SELECT id FROM ds_old_users))
    ) THEN
        RAISE EXCEPTION 'Bộ demo-school có liên kết sang dữ liệu khác' USING ERRCODE='P2504';
    END IF;
END
$reset_guard$;

-- M5 cleanup (exam bank attempts, assignments, exams, synthetic/demo-user questions, study-topic config)
UPDATE qb_attempt_answers SET graded_by = NULL WHERE graded_by IN (SELECT id FROM ds_old_users);
DELETE FROM qb_attempt_answers WHERE attempt_id IN (
    SELECT id FROM qb_attempts
    WHERE student_id IN (SELECT id FROM ds_old_users)
       OR exam_id IN (SELECT id FROM qb_exams WHERE external_code LIKE 'DS-EXAM-%' OR owner_id IN (SELECT id FROM ds_old_users))
) OR question_id IN (
    SELECT id FROM qb_questions WHERE source_ref LIKE 'DS-Q-%' OR owner_id IN (SELECT id FROM ds_old_users)
);
DELETE FROM qb_attempts
WHERE student_id IN (SELECT id FROM ds_old_users)
   OR exam_id IN (SELECT id FROM qb_exams WHERE external_code LIKE 'DS-EXAM-%' OR owner_id IN (SELECT id FROM ds_old_users));
DELETE FROM qb_exam_assignments
WHERE class_id IN (SELECT id FROM ds_old_classes)
   OR assigned_by IN (SELECT id FROM ds_old_users)
   OR exam_id IN (SELECT id FROM qb_exams WHERE external_code LIKE 'DS-EXAM-%' OR owner_id IN (SELECT id FROM ds_old_users));
UPDATE qb_exams SET reviewer_id = NULL WHERE reviewer_id IN (SELECT id FROM ds_old_users);
DELETE FROM qb_exams WHERE external_code LIKE 'DS-EXAM-%' OR owner_id IN (SELECT id FROM ds_old_users);
UPDATE qb_questions SET reviewer_id = NULL WHERE reviewer_id IN (SELECT id FROM ds_old_users);
DELETE FROM qb_questions WHERE source_ref LIKE 'DS-Q-%' OR owner_id IN (SELECT id FROM ds_old_users);
UPDATE qb_questions SET deleted_at = NULL WHERE source = 'VNHSGE' AND deleted_at IS NOT NULL;
DELETE FROM subject_combination_study_topics WHERE combination_id IN (
    SELECT id FROM subject_combinations WHERE code LIKE 'DS-%'
);

-- M4 cleanup (library, student affairs, department plans & meetings)
DELETE FROM loans WHERE card_id IN (SELECT id FROM library_cards WHERE user_id IN (SELECT id FROM ds_old_users))
    OR copy_id IN (SELECT id FROM book_copies WHERE barcode LIKE 'DS-BC-%');
DELETE FROM loan_requests WHERE card_id IN (SELECT id FROM library_cards WHERE user_id IN (SELECT id FROM ds_old_users))
    OR title_id IN (SELECT id FROM book_titles WHERE external_id LIKE 'DS-BT-%');
DELETE FROM library_cards WHERE user_id IN (SELECT id FROM ds_old_users) OR card_no LIKE 'DS-%';
DELETE FROM book_copies WHERE barcode LIKE 'DS-BC-%'
    OR title_id IN (SELECT id FROM book_titles WHERE external_id LIKE 'DS-BT-%');
DELETE FROM book_titles WHERE external_id LIKE 'DS-BT-%';

DELETE FROM lib_digital_loans WHERE user_id IN (SELECT id FROM ds_old_users);
DELETE FROM lib_reading_progress WHERE user_id IN (SELECT id FROM ds_old_users);
DELETE FROM lib_media_cache;

DELETE FROM student_rewards WHERE student_id IN (SELECT id FROM ds_old_users);
DELETE FROM student_disciplines WHERE student_id IN (SELECT id FROM ds_old_users);

DELETE FROM dept_meeting_attendees WHERE meeting_id IN (
    SELECT id FROM dept_meetings WHERE created_by IN (SELECT id FROM ds_old_users) OR secretary_id IN (SELECT id FROM ds_old_users)
);
DELETE FROM dept_meetings WHERE created_by IN (SELECT id FROM ds_old_users) OR secretary_id IN (SELECT id FROM ds_old_users);
DELETE FROM dept_plans WHERE author_id IN (SELECT id FROM ds_old_users);

-- M3 & M2 cleanup
DELETE FROM score_change_requests WHERE score_id IN (
    SELECT s.id FROM scores s JOIN assessments a ON a.id=s.assessment_id
    WHERE a.class_id IN (SELECT id FROM ds_old_classes)
);
DELETE FROM scores WHERE assessment_id IN (
    SELECT id FROM assessments WHERE class_id IN (SELECT id FROM ds_old_classes)
);
DELETE FROM assessments WHERE class_id IN (SELECT id FROM ds_old_classes);
DELETE FROM gradebooks WHERE class_id IN (SELECT id FROM ds_old_classes);
DELETE FROM subject_term_results WHERE student_id IN (SELECT id FROM ds_old_users);
DELETE FROM subject_year_results WHERE student_id IN (SELECT id FROM ds_old_users);
DELETE FROM student_term_results WHERE class_id IN (SELECT id FROM ds_old_classes) OR student_id IN (SELECT id FROM ds_old_users);
DELETE FROM student_year_results WHERE class_id IN (SELECT id FROM ds_old_classes) OR student_id IN (SELECT id FROM ds_old_users);
DELETE FROM transcript_signoffs WHERE student_id IN (SELECT id FROM ds_old_users);

DELETE FROM attendance_changes WHERE record_id IN (
    SELECT r.id FROM attendance_records r JOIN attendance_sessions s ON s.id=r.session_id
    WHERE s.class_id IN (SELECT id FROM ds_old_classes)
);
DELETE FROM attendance_records WHERE session_id IN (
    SELECT id FROM attendance_sessions WHERE class_id IN (SELECT id FROM ds_old_classes)
);
DELETE FROM attendance_sessions WHERE class_id IN (SELECT id FROM ds_old_classes);

DELETE FROM leave_reviews WHERE leave_request_id IN (
    SELECT id FROM leave_requests WHERE class_id IN (SELECT id FROM ds_old_classes)
);
DELETE FROM leave_request_attachments WHERE leave_request_id IN (
    SELECT id FROM leave_requests WHERE class_id IN (SELECT id FROM ds_old_classes)
);
DELETE FROM leave_requests WHERE class_id IN (SELECT id FROM ds_old_classes);

DELETE FROM timetable_versions WHERE name LIKE 'DS-TKB-%' OR id IN (
    SELECT DISTINCT version_id FROM timetable_entries WHERE class_id IN (SELECT id FROM ds_old_classes)
);
DELETE FROM timetable_requirements WHERE class_id IN (SELECT id FROM ds_old_classes);
DELETE FROM teacher_unavailability WHERE teacher_id IN (SELECT id FROM ds_old_users);

DELETE FROM student_subject_choices WHERE student_id IN (SELECT id FROM ds_old_users);
DELETE FROM classes WHERE id IN (SELECT id FROM ds_old_classes);
DELETE FROM subject_combinations WHERE code LIKE 'DS-%';
DELETE FROM rooms WHERE code LIKE 'DS-%';
-- Thông báo sinh ra khi dùng giao diện/e2e trên bản demo (FK không cascade) — dọn để reset chạy lại được.
DELETE FROM notifications WHERE recipient_id IN (SELECT id FROM ds_old_users);
DELETE FROM users WHERE id IN (SELECT id FROM ds_old_users);
