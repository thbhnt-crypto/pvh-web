-- Read-only checks and deterministic checksums for M12A (Part A: Emulation, Correspondence & Work Calendar, Staff Leave/Substitutions, Parent Meetings).
WITH
m12a_classes AS (
    SELECT c.id, c.name, c.grade_level
    FROM classes c
    JOIN academic_years ay ON ay.id = c.academic_year_id
    WHERE ay.is_current AND c.room_number LIKE 'DS-R%'
),
emul AS (
    SELECT e.*, c.name AS class_name, u.username AS recorder_username
    FROM class_emulation_entries e
    JOIN m12a_classes c ON c.id = e.class_id
    LEFT JOIN users u ON u.id = e.recorded_by
    WHERE e.seed_key = 'M12A-TD'
),
docs AS (
    SELECT d.*, au.username AS assignee_username
    FROM correspondence_documents d
    LEFT JOIN users au ON au.id = d.assignee_id
    WHERE d.seed_key = 'M12A-VT'
),
cal AS (
    SELECT e.*, lu.username AS lead_username
    FROM work_calendar_events e
    LEFT JOIN users lu ON lu.id = e.lead_user_id
    WHERE e.seed_key = 'M12A-LCT'
),
leaves AS (
    SELECT l.*, tu.username AS teacher_username, ru.username AS reviewer_username
    FROM staff_leave_requests l
    JOIN users tu ON tu.id = l.teacher_id
    LEFT JOIN users ru ON ru.id = l.reviewer_id
    WHERE l.seed_key = 'M12A-NP'
),
subs AS (
    SELECT s.*, c.name AS class_name, ou.username AS orig_username, su.username AS sub_username
    FROM staff_substitutions s
    JOIN m12a_classes c ON c.id = s.class_id
    JOIN users ou ON ou.id = s.original_teacher_id
    JOIN users su ON su.id = s.substitute_teacher_id
    WHERE s.seed_key = 'M12A-NP'
),
meetings AS (
    SELECT pm.*, c.name AS class_name
    FROM parent_meetings pm
    JOIN m12a_classes c ON c.id = pm.class_id
    WHERE pm.seed_key = 'M12A-HP'
),
participants AS (
    SELECT pp.*, pm.phase, c.name AS class_name, st.student_code
    FROM parent_meeting_participants pp
    JOIN parent_meetings pm ON pm.id = pp.meeting_id
    JOIN m12a_classes c ON c.id = pm.class_id
    JOIN students st ON st.id = pp.student_id
    WHERE pm.seed_key = 'M12A-HP'
),
canonical AS (
    SELECT 'class_emulation_entries' AS name,
           jsonb_build_array(week_number, entry_date, class_name, criteria_code, points, note, recorder_username)::text AS value
    FROM emul
    UNION ALL SELECT 'correspondence_documents',
           jsonb_build_array(direction, register_year, register_seq, register_no, document_code, agency, document_date, due_date, assignee_username, attachment_name, status)::text
    FROM docs
    UNION ALL SELECT 'work_calendar_events',
           jsonb_build_array(week_start, event_date, start_time, end_time, title, location, lead_username, scope)::text
    FROM cal
    UNION ALL SELECT 'staff_leave_requests',
           jsonb_build_array(teacher_username, department_id, leave_type, from_date, to_date, session, status, reviewer_username, reason)::text
    FROM leaves
    UNION ALL SELECT 'staff_substitutions',
           jsonb_build_array(lesson_date, session, period_no, class_name, subject_id, orig_username, sub_username, status, lesson_log_id IS NOT NULL)::text
    FROM subs
    UNION ALL SELECT 'parent_meetings',
           jsonb_build_array(class_name, phase, meeting_date, start_time, end_time, location, status, minutes IS NOT NULL)::text
    FROM meetings
    UNION ALL SELECT 'parent_meeting_participants',
           jsonb_build_array(class_name, phase, student_code, rsvp_status, attendance_status, attendee_name)::text
    FROM participants
),
checks AS (
    SELECT 'DL-M12A-01' AS code,
        -- 2.1 Thi đua nề nếp: 12 tuần x 12 lớp x 3 phiếu = 432, đủ 7 tiêu chí
        (SELECT count(*) FROM emul) = 432
        AND (SELECT count(DISTINCT week_number) FROM emul) = 12
        AND (SELECT count(DISTINCT class_id) FROM emul) = 12
        AND (SELECT count(DISTINCT criteria_code) FROM emul) = 7 AS passed
    UNION ALL SELECT 'DL-M12A-02',
        -- 2.2 Văn thư (120 đến + 50 đi, số duy nhất, có quá hạn) + Lịch công tác (12 tuần = 72 sự kiện)
        (SELECT count(*) FROM docs WHERE direction = 'DEN') = 120
        AND (SELECT count(*) FROM docs WHERE direction = 'DI') = 50
        AND (SELECT count(DISTINCT status) FROM docs) = 3
        AND (SELECT count(*) FROM docs WHERE status <> 'COMPLETED' AND due_date < DATE '2026-11-28') >= 10
        AND (SELECT count(*) FROM cal) = 72
        AND (SELECT count(DISTINCT week_start) FROM cal) = 12
    UNION ALL SELECT 'DL-M12A-03',
        -- 2.3 Nghỉ phép & Dạy thay: >=40 đơn đủ 3 trạng thái, 0 tiết SUBSTITUTE mồ côi trong lesson_logs M8!
        (SELECT count(*) FROM leaves) >= 40
        AND (SELECT count(DISTINCT status) FROM leaves) = 3
        AND (SELECT count(*) FROM subs WHERE status = 'ASSIGNED' AND lesson_log_id IS NOT NULL) = 36
        AND NOT EXISTS (
            SELECT FROM lesson_logs ll
            JOIN m12a_classes c ON c.id = ll.class_id
            WHERE ll.lesson_mode = 'SUBSTITUTE'
              AND NOT EXISTS (
                  SELECT 1 FROM staff_substitutions s
                  JOIN staff_leave_requests l ON l.id = s.leave_request_id
                  WHERE s.lesson_log_id = ll.id
                    AND s.status = 'ASSIGNED'
                    AND l.status = 'APPROVED'
                    AND s.original_teacher_id = ll.scheduled_teacher_id
                    AND s.substitute_teacher_id = ll.actual_teacher_id
              )
        )
        AND NOT EXISTS (
            SELECT FROM subs s
            JOIN timetable_entries te ON te.teacher_id = s.substitute_teacher_id
                AND te.day_of_week = extract(isodow FROM s.lesson_date)::smallint
                AND te.session = s.session AND te.period_no = s.period_no
            JOIN timetable_versions tv ON tv.id = te.version_id AND tv.status = 'PUBLISHED'
            JOIN terms t ON t.id = tv.term_id AND s.lesson_date BETWEEN t.start_date AND t.end_date
        )
    UNION ALL SELECT 'DL-M12A-04',
        -- 2.4 Họp phụ huynh: 24 buổi (12 đầu năm COMPLETED có biên bản + 12 giữa HK1 SCHEDULED đã gửi mời) & 1.008 người tham dự
        (SELECT count(*) FROM meetings) = 24
        AND (SELECT count(*) FROM meetings WHERE phase = 'START_OF_YEAR' AND status = 'COMPLETED' AND minutes IS NOT NULL) = 12
        AND (SELECT count(*) FROM meetings WHERE phase = 'MID_TERM_1' AND status = 'SCHEDULED' AND invitations_sent_at IS NOT NULL) = 12
        AND (SELECT count(*) FROM participants) = 24 * 42
        AND (SELECT count(*) FROM participants WHERE phase = 'START_OF_YEAR' AND attendance_status = 'PRESENT') > 400
        AND (SELECT count(*) FROM participants WHERE phase = 'MID_TERM_1' AND rsvp_status IN ('ATTENDING', 'DELEGATED')) > 300
)
SELECT jsonb_build_object(
    'checks', (SELECT jsonb_object_agg(code, passed ORDER BY code) FROM checks),
    'tables', (SELECT jsonb_object_agg(name, jsonb_build_object('rows', n, 'sha256', digest) ORDER BY name) FROM (
        SELECT name, count(*) AS n, encode(sha256(convert_to(string_agg(value, E'\n' ORDER BY value COLLATE "C"), 'UTF8')), 'hex') AS digest
        FROM canonical GROUP BY name
    ) totals),
    'overallSha256', (
        SELECT encode(sha256(convert_to(string_agg(name || ':' || digest, E'\n' ORDER BY name COLLATE "C"), 'UTF8')), 'hex')
        FROM (
            SELECT name, encode(sha256(convert_to(string_agg(value, E'\n' ORDER BY value COLLATE "C"), 'UTF8')), 'hex') AS digest
            FROM canonical GROUP BY name
        ) t
    )
);
