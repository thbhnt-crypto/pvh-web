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

-- M9 cleanup (health, simulated fees, facilities & multichannel notifications)
DELETE FROM multichannel_deliveries
WHERE dedup_key LIKE 'DS-MC-%'
   OR recipient_user_id IN (SELECT id FROM ds_old_users)
   OR student_id IN (SELECT id FROM ds_old_users);
DELETE FROM notification_preferences WHERE user_id IN (SELECT id FROM ds_old_users);

DELETE FROM facility_inventory_items
WHERE inventory_id IN (
    SELECT id FROM facility_inventories
    WHERE code LIKE 'DS-KK-%' OR conducted_by IN (SELECT id FROM ds_old_users)
) OR asset_id IN (SELECT id FROM facility_assets WHERE asset_code LIKE 'DS-TB-%');
DELETE FROM facility_inventories
WHERE code LIKE 'DS-KK-%' OR conducted_by IN (SELECT id FROM ds_old_users);
DELETE FROM facility_maintenance_tickets
WHERE ticket_code LIKE 'DS-BH-%'
   OR reported_by IN (SELECT id FROM ds_old_users)
   OR assigned_to IN (SELECT id FROM ds_old_users)
   OR asset_id IN (SELECT id FROM facility_assets WHERE asset_code LIKE 'DS-TB-%')
   OR room_id IN (SELECT id FROM rooms WHERE code LIKE 'DS-%');
DELETE FROM facility_bookings
WHERE booked_by IN (SELECT id FROM ds_old_users)
   OR class_id IN (SELECT id FROM ds_old_classes)
   OR room_id IN (SELECT id FROM rooms WHERE code LIKE 'DS-%')
   OR asset_id IN (SELECT id FROM facility_assets WHERE asset_code LIKE 'DS-TB-%');
DELETE FROM facility_assets
WHERE asset_code LIKE 'DS-TB-%'
   OR room_id IN (SELECT id FROM rooms WHERE code LIKE 'DS-%');

DELETE FROM fee_invoice_items
WHERE invoice_id IN (
    SELECT id FROM fee_invoices
    WHERE student_id IN (SELECT id FROM ds_old_users)
       OR class_id IN (SELECT id FROM ds_old_classes)
       OR invoice_no LIKE 'DS-PT-%'
) OR category_id IN (SELECT id FROM fee_categories WHERE code LIKE 'DS-%');
DELETE FROM fee_invoices
WHERE student_id IN (SELECT id FROM ds_old_users)
   OR class_id IN (SELECT id FROM ds_old_classes)
   OR invoice_no LIKE 'DS-PT-%';
DELETE FROM student_fee_exemptions
WHERE student_id IN (SELECT id FROM ds_old_users)
   OR approved_by IN (SELECT id FROM ds_old_users);
DELETE FROM fee_categories
WHERE code LIKE 'DS-%'
   OR created_by IN (SELECT id FROM ds_old_users);

DELETE FROM medical_room_visits
WHERE student_id IN (SELECT id FROM ds_old_users)
   OR class_id IN (SELECT id FROM ds_old_classes)
   OR handled_by IN (SELECT id FROM ds_old_users);
DELETE FROM health_checkups
WHERE student_id IN (SELECT id FROM ds_old_users)
   OR recorded_by IN (SELECT id FROM ds_old_users);
DELETE FROM student_health_profiles
WHERE student_id IN (SELECT id FROM ds_old_users)
   OR updated_by IN (SELECT id FROM ds_old_users)
   OR insurance_card_no LIKE 'DS-BHYT-%';

-- M8 cleanup (centralized exam sessions, seating, proctoring, lesson logs, synced absences & unlock requests)
UPDATE exam_candidates SET entered_by = NULL WHERE entered_by IN (SELECT id FROM ds_old_users);
DELETE FROM exam_room_proctors
WHERE teacher_id IN (SELECT id FROM ds_old_users)
   OR exam_room_id IN (
       SELECT id FROM exam_rooms
       WHERE room_id IN (SELECT id FROM rooms WHERE code LIKE 'DS-%')
          OR session_id IN (
              SELECT id FROM exam_sessions
              WHERE code LIKE 'DS-KT-%'
                 OR academic_year_id IN (SELECT id FROM ds_year_map)
                 OR created_by IN (SELECT id FROM ds_old_users)
          )
   );
DELETE FROM exam_candidates
WHERE student_id IN (SELECT id FROM ds_old_users)
   OR class_id IN (SELECT id FROM ds_old_classes)
   OR exam_room_id IN (SELECT id FROM exam_rooms WHERE room_id IN (SELECT id FROM rooms WHERE code LIKE 'DS-%'))
   OR session_id IN (
       SELECT id FROM exam_sessions
       WHERE code LIKE 'DS-KT-%'
          OR academic_year_id IN (SELECT id FROM ds_year_map)
          OR created_by IN (SELECT id FROM ds_old_users)
   );
DELETE FROM exam_rooms
WHERE room_id IN (SELECT id FROM rooms WHERE code LIKE 'DS-%')
   OR session_id IN (
       SELECT id FROM exam_sessions
       WHERE code LIKE 'DS-KT-%'
          OR academic_year_id IN (SELECT id FROM ds_year_map)
          OR created_by IN (SELECT id FROM ds_old_users)
   );
DELETE FROM exam_registrations
WHERE student_id IN (SELECT id FROM ds_old_users)
   OR class_id IN (SELECT id FROM ds_old_classes)
   OR session_id IN (
       SELECT id FROM exam_sessions
       WHERE code LIKE 'DS-KT-%'
          OR academic_year_id IN (SELECT id FROM ds_year_map)
          OR created_by IN (SELECT id FROM ds_old_users)
   );
DELETE FROM exam_schedules
WHERE session_id IN (
    SELECT id FROM exam_sessions
    WHERE code LIKE 'DS-KT-%'
       OR academic_year_id IN (SELECT id FROM ds_year_map)
       OR created_by IN (SELECT id FROM ds_old_users)
);
DELETE FROM exam_sessions
WHERE code LIKE 'DS-KT-%'
   OR academic_year_id IN (SELECT id FROM ds_year_map)
   OR created_by IN (SELECT id FROM ds_old_users);

UPDATE lesson_log_unlock_requests SET reviewer_id = NULL WHERE reviewer_id IN (SELECT id FROM ds_old_users);
DELETE FROM lesson_log_unlock_requests
WHERE requester_id IN (SELECT id FROM ds_old_users)
   OR week_id IN (SELECT id FROM lesson_log_weeks WHERE class_id IN (SELECT id FROM ds_old_classes))
   OR lesson_log_id IN (SELECT id FROM lesson_logs WHERE class_id IN (SELECT id FROM ds_old_classes));
DELETE FROM lesson_log_absences
WHERE student_id IN (SELECT id FROM ds_old_users)
   OR lesson_log_id IN (SELECT id FROM lesson_logs WHERE class_id IN (SELECT id FROM ds_old_classes));
DELETE FROM lesson_log_synced_session_absences
WHERE session_id IN (SELECT id FROM attendance_sessions WHERE class_id IN (SELECT id FROM ds_old_classes))
   OR student_id IN (SELECT id FROM ds_old_users);
UPDATE lesson_logs SET scheduled_teacher_id = NULL WHERE scheduled_teacher_id IN (SELECT id FROM ds_old_users);
UPDATE lesson_logs SET actual_teacher_id = NULL WHERE actual_teacher_id IN (SELECT id FROM ds_old_users);
UPDATE lesson_logs SET signed_by = NULL WHERE signed_by IN (SELECT id FROM ds_old_users);
DELETE FROM lesson_logs
WHERE class_id IN (SELECT id FROM ds_old_classes)
   OR room_id IN (SELECT id FROM rooms WHERE code LIKE 'DS-%');
UPDATE lesson_log_weeks SET approved_by = NULL WHERE approved_by IN (SELECT id FROM ds_old_users);
UPDATE lesson_log_weeks SET reopened_by = NULL WHERE reopened_by IN (SELECT id FROM ds_old_users);
DELETE FROM lesson_log_weeks WHERE class_id IN (SELECT id FROM ds_old_classes);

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

DELETE FROM timetable_versions WHERE name LIKE 'DS-TKB-%' OR approved_by IN (SELECT id FROM ds_old_users) OR id IN (
    SELECT DISTINCT version_id FROM timetable_entries WHERE class_id IN (SELECT id FROM ds_old_classes) OR teacher_id IN (SELECT id FROM ds_old_users)
);
DELETE FROM timetable_requirements WHERE class_id IN (SELECT id FROM ds_old_classes) OR teacher_id IN (SELECT id FROM ds_old_users);
DELETE FROM teacher_unavailability WHERE teacher_id IN (SELECT id FROM ds_old_users);

-- Dọn các bản ghi phát sinh từ kiểm thử CRUD / E2E dùng tài khoản demo_school_* (FK không ON DELETE CASCADE)
UPDATE external_news_items SET hidden = FALSE, hidden_by = NULL, hidden_reason = NULL WHERE hidden_by IN (SELECT id FROM ds_old_users);
UPDATE public_questions SET answered_by = NULL WHERE answered_by IN (SELECT id FROM ds_old_users);
DELETE FROM administrative_request_messages WHERE actor_id IN (SELECT id FROM ds_old_users) OR assigned_to IN (SELECT id FROM ds_old_users)
    OR request_id IN (SELECT id FROM administrative_requests WHERE assigned_to IN (SELECT id FROM ds_old_users));
UPDATE administrative_requests SET assigned_to = NULL WHERE assigned_to IN (SELECT id FROM ds_old_users);
DELETE FROM content_approval_actions WHERE actor_id IN (SELECT id FROM ds_old_users)
    OR post_id IN (SELECT id FROM content_posts WHERE author_id IN (SELECT id FROM ds_old_users));
DELETE FROM content_revisions WHERE actor_id IN (SELECT id FROM ds_old_users)
    OR post_id IN (SELECT id FROM content_posts WHERE author_id IN (SELECT id FROM ds_old_users));
DELETE FROM content_posts WHERE author_id IN (SELECT id FROM ds_old_users);
DELETE FROM document_revisions WHERE actor_id IN (SELECT id FROM ds_old_users)
    OR document_id IN (SELECT id FROM documents WHERE author_id IN (SELECT id FROM ds_old_users));
UPDATE documents SET reviewer_id = NULL WHERE reviewer_id IN (SELECT id FROM ds_old_users);
DELETE FROM documents WHERE author_id IN (SELECT id FROM ds_old_users);
DELETE FROM public_leadership_profiles WHERE user_id IN (SELECT id FROM ds_old_users);
DELETE FROM school_achievements WHERE author_id IN (SELECT id FROM ds_old_users);
DELETE FROM honor_nominees WHERE student_id IN (SELECT id FROM ds_old_users)
    OR period_id IN (SELECT id FROM honor_periods WHERE author_id IN (SELECT id FROM ds_old_users));
UPDATE honor_periods SET reviewer_id = NULL WHERE reviewer_id IN (SELECT id FROM ds_old_users);
DELETE FROM honor_periods WHERE author_id IN (SELECT id FROM ds_old_users);
DELETE FROM youth_activity_attendance WHERE actor_id IN (SELECT id FROM ds_old_users)
    OR activity_id IN (SELECT id FROM youth_activities WHERE author_id IN (SELECT id FROM ds_old_users));
UPDATE youth_activities SET secretary_reviewer = NULL WHERE secretary_reviewer IN (SELECT id FROM ds_old_users);
UPDATE youth_activities SET principal_reviewer = NULL WHERE principal_reviewer IN (SELECT id FROM ds_old_users);
DELETE FROM youth_activities WHERE author_id IN (SELECT id FROM ds_old_users);
DELETE FROM youth_emulation_logs WHERE class_id IN (SELECT id FROM ds_old_classes) OR actor_id IN (SELECT id FROM ds_old_users);
DELETE FROM youth_members WHERE student_id IN (SELECT id FROM ds_old_users)
    OR branch_id IN (SELECT id FROM youth_branches WHERE class_id IN (SELECT id FROM ds_old_classes) OR secretary_id IN (SELECT id FROM ds_old_users));
DELETE FROM youth_branches WHERE class_id IN (SELECT id FROM ds_old_classes) OR secretary_id IN (SELECT id FROM ds_old_users);
DELETE FROM score_change_requests WHERE requester_id IN (SELECT id FROM ds_old_users) OR reviewer_id IN (SELECT id FROM ds_old_users);
DELETE FROM transcript_signoffs WHERE signed_by IN (SELECT id FROM ds_old_users);
DELETE FROM attendance_changes WHERE actor_id IN (SELECT id FROM ds_old_users);
DELETE FROM leave_reviews WHERE reviewer_id IN (SELECT id FROM ds_old_users)
    OR leave_request_id IN (SELECT id FROM leave_requests WHERE student_id IN (SELECT id FROM ds_old_users) OR applicant_id IN (SELECT id FROM ds_old_users) OR reviewer_id IN (SELECT id FROM ds_old_users));
DELETE FROM leave_requests WHERE student_id IN (SELECT id FROM ds_old_users) OR applicant_id IN (SELECT id FROM ds_old_users) OR reviewer_id IN (SELECT id FROM ds_old_users);
DELETE FROM ai_answer_receipts WHERE user_id IN (SELECT id FROM ds_old_users);
DELETE FROM public_rate_limits;
UPDATE ai_feedback SET reviewer_id = NULL WHERE reviewer_id IN (SELECT id FROM ds_old_users);
DELETE FROM ai_feedback WHERE user_id IN (SELECT id FROM ds_old_users);
DELETE FROM knowledge_chunks WHERE source_id IN (
    SELECT id FROM knowledge_sources
    WHERE approved_by IN (SELECT id FROM ds_old_users)
       OR (source_type = 'CONTENT' AND source_id IN (SELECT id FROM content_posts WHERE slug LIKE 'hoi-dap-%'))
);
DELETE FROM ai_ingestion_jobs WHERE source_id IN (
    SELECT id FROM knowledge_sources
    WHERE approved_by IN (SELECT id FROM ds_old_users)
       OR (source_type = 'CONTENT' AND source_id IN (SELECT id FROM content_posts WHERE slug LIKE 'hoi-dap-%'))
);
DELETE FROM knowledge_sources
WHERE approved_by IN (SELECT id FROM ds_old_users)
   OR (source_type = 'CONTENT' AND source_id IN (SELECT id FROM content_posts WHERE slug LIKE 'hoi-dap-%'));
DELETE FROM content_posts WHERE slug LIKE 'hoi-dap-%';
UPDATE departments SET leader_id = NULL WHERE leader_id IN (SELECT id FROM ds_old_users);

-- Dọn các bản ghi tồn dư kiểm thử tự động mang tiền tố kt_/KT-/[M*-E2E] (chỉ xóa dữ liệu thử, không đụng dữ liệu thật hay mã hạt giống DS-KT-*)
DELETE FROM administrative_attachments WHERE request_id IN (
    SELECT id FROM administrative_requests WHERE full_name LIKE 'KT-%' OR reason LIKE '%KT-%'
);
DELETE FROM administrative_request_messages WHERE request_id IN (
    SELECT id FROM administrative_requests WHERE full_name LIKE 'KT-%' OR reason LIKE '%KT-%'
);
DELETE FROM administrative_requests WHERE full_name LIKE 'KT-%' OR reason LIKE '%KT-%';
DELETE FROM student_submissions WHERE assignment_id IN (
    SELECT id FROM class_assignments WHERE title LIKE 'KT-%'
);
DELETE FROM assignment_students WHERE assignment_id IN (
    SELECT id FROM class_assignments WHERE title LIKE 'KT-%'
);
DELETE FROM class_assignments WHERE title LIKE 'KT-%';
DELETE FROM game_responses WHERE room_id IN (
    SELECT room_id FROM game_questions WHERE question LIKE 'KT-%'
);
DELETE FROM game_questions WHERE question LIKE 'KT-%';
DELETE FROM question_bank WHERE question LIKE 'KT-%';
DELETE FROM leave_reviews WHERE notes LIKE '%KT-%' OR leave_request_id IN (
    SELECT id FROM leave_requests WHERE reason LIKE 'KT-%' OR review_notes LIKE '%KT-%'
);
DELETE FROM leave_request_attachments WHERE leave_request_id IN (
    SELECT id FROM leave_requests WHERE reason LIKE 'KT-%' OR review_notes LIKE '%KT-%'
);
DELETE FROM leave_requests WHERE reason LIKE 'KT-%' OR review_notes LIKE '%KT-%';
DELETE FROM youth_activity_attendance WHERE activity_id IN (
    SELECT id FROM youth_activities WHERE title LIKE 'KT-%' OR review_notes LIKE '%KT-%'
);
DELETE FROM youth_activity_branches WHERE activity_id IN (
    SELECT id FROM youth_activities WHERE title LIKE 'KT-%' OR review_notes LIKE '%KT-%'
);
DELETE FROM youth_activities WHERE title LIKE 'KT-%' OR review_notes LIKE '%KT-%';
DELETE FROM mail_deliveries WHERE recipient LIKE 'kt_%' OR recipient LIKE 'KT-%';

DELETE FROM student_subject_choices WHERE student_id IN (SELECT id FROM ds_old_users);
-- Xóa tường minh enrollments và teaching_assignments trước khi xóa classes (tránh lỗi 23503 fk_enrollment_class_year / fk_assignment_class_year NO ACTION sau pg_restore khi thứ tự trigger thay đổi)
DELETE FROM teaching_assignments WHERE class_id IN (SELECT id FROM ds_old_classes) OR teacher_id IN (SELECT id FROM ds_old_users);
DELETE FROM enrollments WHERE class_id IN (SELECT id FROM ds_old_classes) OR student_id IN (SELECT id FROM ds_old_users);
DELETE FROM classes WHERE id IN (SELECT id FROM ds_old_classes);
DELETE FROM subject_combinations WHERE code LIKE 'DS-%';
DELETE FROM rooms WHERE code LIKE 'DS-%';
-- Thông báo sinh ra khi dùng giao diện/e2e trên bản demo (FK không cascade) — dọn để reset chạy lại được.
DELETE FROM notifications WHERE recipient_id IN (SELECT id FROM ds_old_users);
DELETE FROM users WHERE id IN (SELECT id FROM ds_old_users);
