-- Delete only M12A-owned synthetic rows (and any M12A rows referencing demo_school_* users/classes), before base school reset.
DELETE FROM parent_meeting_participants
WHERE meeting_id IN (
    SELECT id FROM parent_meetings
    WHERE seed_key = 'M12A-HP'
       OR class_id IN (SELECT id FROM classes WHERE room_number LIKE 'DS-R%')
)
   OR student_id IN (SELECT id FROM users WHERE username LIKE 'demo_school_%')
   OR guardian_user_id IN (SELECT id FROM users WHERE username LIKE 'demo_school_%');
DELETE FROM parent_meetings
WHERE seed_key = 'M12A-HP'
   OR class_id IN (SELECT id FROM classes WHERE room_number LIKE 'DS-R%')
   OR created_by IN (SELECT id FROM users WHERE username LIKE 'demo_school_%');

DELETE FROM staff_substitutions
WHERE seed_key = 'M12A-NP'
   OR leave_request_id IN (
       SELECT id FROM staff_leave_requests
       WHERE seed_key = 'M12A-NP' OR teacher_id IN (SELECT id FROM users WHERE username LIKE 'demo_school_%')
   )
   OR original_teacher_id IN (SELECT id FROM users WHERE username LIKE 'demo_school_%')
   OR substitute_teacher_id IN (SELECT id FROM users WHERE username LIKE 'demo_school_%')
   OR class_id IN (SELECT id FROM classes WHERE room_number LIKE 'DS-R%');
DELETE FROM staff_leave_requests
WHERE seed_key = 'M12A-NP'
   OR teacher_id IN (SELECT id FROM users WHERE username LIKE 'demo_school_%')
   OR reviewer_id IN (SELECT id FROM users WHERE username LIKE 'demo_school_%');

DELETE FROM work_calendar_events
WHERE seed_key = 'M12A-LCT'
   OR lead_user_id IN (SELECT id FROM users WHERE username LIKE 'demo_school_%')
   OR created_by IN (SELECT id FROM users WHERE username LIKE 'demo_school_%');
DELETE FROM correspondence_documents
WHERE seed_key = 'M12A-VT'
   OR assignee_id IN (SELECT id FROM users WHERE username LIKE 'demo_school_%')
   OR created_by IN (SELECT id FROM users WHERE username LIKE 'demo_school_%');

DELETE FROM class_emulation_entries
WHERE seed_key = 'M12A-TD'
   OR class_id IN (SELECT id FROM classes WHERE room_number LIKE 'DS-R%')
   OR recorded_by IN (SELECT id FROM users WHERE username LIKE 'demo_school_%');
