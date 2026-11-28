-- M12A Deterministic Demo School Seed (V49: Emulation, Correspondence & Work Calendar, Staff Leave & Substitutions, Parent Meetings)
-- Runs inside seed_demo_school.py's transaction after seed.sql, seed_m10.sql, seed_m9.sql, seed_m11.sql.
-- Strictly deterministic: ZERO now(), CURRENT_TIMESTAMP, or random().

CREATE TEMP TABLE m12a_actors ON COMMIT DROP AS
SELECT
    (SELECT id FROM ds_year_map WHERE y = 2026) AS year_2026_id,
    (SELECT u.id FROM users u JOIN user_role_scopes g ON g.user_id = u.id WHERE u.username LIKE 'demo_school_staff_%' AND g.role_id = 'giam_thi' ORDER BY u.id LIMIT 1) AS giamthi_id,
    (SELECT u.id FROM users u JOIN user_role_scopes g ON g.user_id = u.id WHERE u.username LIKE 'demo_school_staff_%' AND g.role_id = 'van_phong' ORDER BY u.id LIMIT 1) AS vanphong_id,
    (SELECT u.id FROM users u JOIN user_role_scopes g ON g.user_id = u.id WHERE u.username LIKE 'demo_school_staff_%' AND g.role_id = 'giao_vu' ORDER BY u.id LIMIT 1) AS giaovu_id,
    (SELECT u.id FROM users u JOIN user_role_scopes g ON g.user_id = u.id WHERE u.username LIKE 'demo_school_staff_%' AND g.role_id = 'hieu_truong' ORDER BY u.id LIMIT 1) AS ht_id,
    (SELECT u.id FROM users u JOIN user_role_scopes g ON g.user_id = u.id WHERE u.username LIKE 'demo_school_staff_%' AND g.role_id = 'pho_hieu_truong' ORDER BY u.id LIMIT 1) AS pht1_id,
    (SELECT u.id FROM users u JOIN user_role_scopes g ON g.user_id = u.id WHERE u.username LIKE 'demo_school_staff_%' AND g.role_id = 'pho_hieu_truong' ORDER BY u.id DESC LIMIT 1) AS pht2_id;

CREATE TEMP TABLE m12a_classes_2026 ON COMMIT DROP AS
SELECT
    row_number() OVER (ORDER BY c.grade_level, c.name COLLATE "C")::int AS c_ord,
    c.id AS class_id,
    c.name AS class_name,
    c.grade_level,
    c.homeroom_teacher_id,
    r.name AS room_name
FROM ds_year_map ym
JOIN classes c ON c.academic_year_id = ym.id AND c.room_number LIKE 'DS-R%'
LEFT JOIN rooms r ON r.id = c.room_id
WHERE ym.y = 2026;

-- ============================================================================
-- 2.1 THI ĐUA NỀ NẾP LỚP: 12 tuần x 12 lớp x 3 phiếu/tuần = 432 phiếu
-- ============================================================================
WITH wk_slots AS (
    SELECT
        c.c_ord,
        c.class_id,
        c.class_name,
        w.week_number,
        w.week_start,
        w.week_end,
        slot_idx
    FROM m12a_classes_2026 c
    JOIN lesson_log_weeks w ON w.class_id = c.class_id AND w.week_number BETWEEN 1 AND 12
    CROSS JOIN generate_series(1, 3) AS slot_idx
),
criteria_catalog(idx, code, pts, note_tpl) AS (
    VALUES
    (0, 'GOOD_DEED',         3, 'Học sinh nhặt được của rơi trả lại người mất, tích cực hỗ trợ bạn học'),
    (1, 'CLEAN_CLASS',       2, 'Lớp giữ gìn vệ sinh hành lang, bàn ghế gọn gàng suốt tuần'),
    (2, 'ACTIVITY_BONUS',    5, 'Tham gia đầy đủ và đạt thành tích tốt phong trào văn nghệ / Đoàn trường'),
    (3, 'LATE_ARRIVAL',     -2, 'Ghi nhận 01 lượt học sinh đi học trễ giờ truy bài đầu buổi'),
    (4, 'UNIFORM_VIOLATION',-2, 'Nhắc nhở tác phong đồng phục và thẻ học sinh đầu giờ'),
    (5, 'HYGIENE_ISSUE',    -3, 'Trực nhật cuối buổi chưa sạch bảng và khu vực hành lang'),
    (6, 'DISORDER',         -4, 'Mất trật tự đầu giờ chuyển tiết, Giám thị đã nhắc nhở lớp trưởng')
)
INSERT INTO class_emulation_entries (
    academic_year_id, week_number, entry_date, class_id, criteria_code, points, note, recorded_by, seed_key, version, created_at
)
SELECT
    a.year_2026_id,
    ws.week_number,
    LEAST(ws.week_end, ws.week_start + ((ws.slot_idx * 2 - 1) % GREATEST(1, (ws.week_end - ws.week_start + 1)))),
    ws.class_id,
    cc.code,
    cc.pts,
    cc.note_tpl || ' (Tuần ' || ws.week_number || ' — ' || ws.class_name || ')',
    a.giamthi_id,
    'M12A-TD',
    0,
    (LEAST(ws.week_end, ws.week_start + ((ws.slot_idx * 2 - 1) % GREATEST(1, (ws.week_end - ws.week_start + 1))))::timestamp + time '16:45') AT TIME ZONE 'Asia/Ho_Chi_Minh'
FROM wk_slots ws
CROSS JOIN m12a_actors a
JOIN criteria_catalog cc ON cc.idx = ((ws.c_ord * 3 + ws.week_number * 5 + ws.slot_idx * 2) % 7)
ORDER BY ws.week_number, ws.c_ord, ws.slot_idx;

-- ============================================================================
-- 2.2 VĂN THƯ (120 công văn đến + 50 công văn đi) & LỊCH CÔNG TÁC TUẦN (12 tuần = 72 sự kiện)
-- ============================================================================
WITH assignees AS (
    SELECT row_number() OVER (ORDER BY u.username COLLATE "C")::int AS a_ord, u.id AS user_id
    FROM users u
    JOIN user_role_scopes g ON g.user_id = u.id
    WHERE u.username LIKE 'demo_school_staff_%'
      AND g.role_id IN ('pho_hieu_truong', 'giao_vu', 'to_truong', 'ke_toan', 'van_phong', 'giam_thi')
    GROUP BY u.id, u.username
),
assignee_cnt AS (SELECT count(*)::int AS cnt FROM assignees),
den_rows AS (
    SELECT
        n AS seq_no,
        'DEN' AS dir,
        (DATE '2026-08-20' + ((n * 4) % 98)) AS doc_date,
        (ARRAY[
            'Sở GD&ĐT TP. Hồ Chí Minh',
            'UBND huyện Hóc Môn',
            'Bộ Giáo dục và Đào tạo',
            'Công đoàn Ngành Giáo dục TP.HCM',
            'Trung tâm Y tế huyện Hóc Môn',
            'Đoàn TNCS Hồ Chí Minh huyện Hóc Môn'
        ])[1 + (n % 6)] AS agency,
        (ARRAY[
            'Hướng dẫn triển khai nhiệm vụ năm học 2026–2027 cấp THPT',
            'Kế hoạch tổ chức kỳ thi chọn học sinh giỏi cấp Thành phố',
            'Công văn tăng cường công tác y tế học đường và phòng chống dịch bệnh',
            'Triển khai chuyển đổi số học bạ số và sổ điểm điện tử',
            'Hướng dẫn thực hiện chế độ miễn học phí theo Nghị quyết 217/2025/QH15',
            'Kế hoạch kiểm tra chuyên môn và hội giảng cấp trường học kỳ I'
        ])[1 + (n % 6)] AS summary_base,
        CASE
            WHEN n <= 82 THEN 'COMPLETED'
            WHEN n <= 106 THEN 'IN_PROGRESS'
            ELSE 'NEW'
        END AS st
    FROM generate_series(1, 120) n
),
di_rows AS (
    SELECT
        n AS seq_no,
        'DI' AS dir,
        (DATE '2026-08-25' + ((n * 5) % 93)) AS doc_date,
        (ARRAY[
            'Sở GD&ĐT TP. Hồ Chí Minh',
            'UBND xã Bà Điểm — Hóc Môn',
            'Phòng Khảo thí & Kiểm định chất lượng',
            'Ban Đại diện Cha mẹ học sinh trường',
            'Toàn thể cán bộ, giáo viên, nhân viên'
        ])[1 + (n % 5)] AS agency,
        (ARRAY[
            'Báo cáo tình hình sĩ số và tổ hợp môn lựa chọn đầu năm học 2026–2027',
            'Tờ trình phê duyệt kế hoạch giáo dục nhà trường năm học 2026–2027',
            'Thông báo lịch kiểm tra giữa Học kỳ I các khối 10, 11, 12',
            'Quyết định thành lập Hội đồng thi đua khen thưởng và kiểm kê tài sản',
            'Công văn phối hợp đảm bảo an toàn giao thông cổng trường'
        ])[1 + (n % 5)] AS summary_base,
        CASE
            WHEN n <= 35 THEN 'COMPLETED'
            WHEN n <= 44 THEN 'IN_PROGRESS'
            ELSE 'NEW'
        END AS st
    FROM generate_series(1, 50) n
),
all_docs AS (
    SELECT * FROM den_rows
    UNION ALL
    SELECT * FROM di_rows
)
INSERT INTO correspondence_documents (
    direction, register_year, register_seq, register_no, document_code,
    agency, summary, document_date, received_date, due_date,
    assignee_id, attachment_name, status, resolution_note, completed_at,
    created_by, seed_key, version, created_at, updated_at
)
SELECT
    d.dir,
    2026,
    d.seq_no,
    d.dir || '-2026-' || lpad(d.seq_no::text, 4, '0'),
    CASE d.dir
        WHEN 'DEN' THEN lpad((100 + d.seq_no)::text, 3, '0') || '/SGDĐT-GDTrH'
        ELSE lpad((10 + d.seq_no)::text, 3, '0') || '/THPTPVH-VP'
    END,
    d.agency,
    d.summary_base || ' (số hồ sơ ' || d.dir || '-2026-' || lpad(d.seq_no::text, 4, '0') || ')',
    d.doc_date,
    d.doc_date + CASE WHEN d.dir = 'DEN' THEN 1 ELSE 0 END,
    CASE
        WHEN d.st = 'IN_PROGRESS' AND d.seq_no % 2 = 0 THEN DATE '2026-11-20'
        WHEN d.st = 'IN_PROGRESS' THEN DATE '2026-12-12'
        WHEN d.st = 'NEW' THEN DATE '2026-12-18'
        ELSE d.doc_date + 7
    END,
    CASE WHEN d.st = 'NEW' THEN NULL ELSE asg.user_id END,
    d.dir || '-2026-' || lpad(d.seq_no::text, 4, '0') || '.pdf',
    d.st,
    CASE WHEN d.st = 'COMPLETED' THEN 'Đã hoàn thành xử lý, lưu hồ sơ văn thư theo quy định.' ELSE NULL END,
    CASE WHEN d.st = 'COMPLETED' THEN ((d.doc_date + 5)::timestamp + time '16:00') AT TIME ZONE 'Asia/Ho_Chi_Minh' ELSE NULL END,
    a.vanphong_id,
    'M12A-VT',
    0,
    (d.doc_date::timestamp + time '08:30') AT TIME ZONE 'Asia/Ho_Chi_Minh',
    (d.doc_date::timestamp + time '08:30') AT TIME ZONE 'Asia/Ho_Chi_Minh'
FROM all_docs d
CROSS JOIN m12a_actors a
JOIN assignees asg ON asg.a_ord = 1 + ((d.seq_no * 3) % (SELECT cnt FROM assignee_cnt))
ORDER BY d.dir, d.seq_no;

-- 12 tuần lịch công tác tuần (07/09/2026 .. 28/11/2026), mỗi tuần 6 sự kiện = 72 sự kiện
WITH cal_weeks AS (
    SELECT
        w_idx,
        (DATE '2026-09-07' + ((w_idx - 1) * 7))::date AS wk_mon
    FROM generate_series(1, 12) w_idx
),
event_tpl(day_off, st_t, en_t, title_tpl, loc, scope_val, lead_pick, participants) AS (
    VALUES
    (0, TIME '07:00', TIME '07:45', 'Chào cờ đầu tuần và triển khai kế hoạch công tác tuần',   'Sân trường',       'WHOLE_SCHOOL', 1, 'Ban Giám hiệu, toàn thể GVCN và học sinh toàn trường'),
    (0, TIME '08:00', TIME '09:30', 'Giao ban Ban Giám hiệu & Văn phòng đầu tuần',             'Phòng họp BGH',    'BGH',          1, 'Hiệu trưởng, các Phó Hiệu trưởng, Văn phòng, Giáo vụ'),
    (1, TIME '14:00', TIME '15:30', 'Rà soát tiến độ sổ đầu bài, chuyên cần và nề nếp',        'Phòng Giáo vụ',    'BGH',          2, 'Phó Hiệu trưởng chuyên môn, Giáo vụ, Giám thị'),
    (2, TIME '15:00', TIME '16:30', 'Sinh hoạt tổ chuyên môn và dự giờ thao giảng định kỳ',    'Phòng tổ CM',      'DEPARTMENT',   3, 'Các Tổ trưởng, Tổ phó và giáo viên bộ môn'),
    (3, TIME '09:00', TIME '10:30', 'Kiểm tra công tác cơ sở vật chất, y tế và thư viện',      'Khu phòng học',    'WHOLE_SCHOOL', 2, 'Phó Hiệu trưởng CSVC, Văn phòng, Y tế, Thủ thư'),
    (5, TIME '10:35', TIME '11:20', 'Sinh hoạt lớp cuối tuần & tổng kết thi đua nề nếp',       'Các phòng học',    'WHOLE_SCHOOL', 4, 'Giáo viên chủ nhiệm 12 lớp và Giám thị')
)
INSERT INTO work_calendar_events (
    week_start, event_date, start_time, end_time, title, location,
    lead_user_id, participants, scope, notes, created_by, seed_key, version, created_at, updated_at
)
SELECT
    cw.wk_mon,
    cw.wk_mon + et.day_off,
    et.st_t,
    et.en_t,
    et.title_tpl || ' (Tuần ' || cw.w_idx || ')',
    et.loc,
    CASE et.lead_pick
        WHEN 1 THEN a.ht_id
        WHEN 2 THEN a.pht1_id
        WHEN 3 THEN a.pht2_id
        ELSE a.giaovu_id
    END,
    et.participants,
    et.scope_val,
    'Lịch công tác tuần chính thức đã được Ban Giám hiệu duyệt.',
    a.vanphong_id,
    'M12A-LCT',
    0,
    ((cw.wk_mon - 2)::timestamp + time '16:00') AT TIME ZONE 'Asia/Ho_Chi_Minh',
    ((cw.wk_mon - 2)::timestamp + time '16:00') AT TIME ZONE 'Asia/Ho_Chi_Minh'
FROM cal_weeks cw
CROSS JOIN event_tpl et
CROSS JOIN m12a_actors a
ORDER BY cw.w_idx, et.day_off, et.st_t;

-- ============================================================================
-- 2.3 NGHỈ PHÉP GIÁO VIÊN -> DẠY THAY (KHỚP 100% 36 TIẾT SUBSTITUTE TRONG lesson_logs M8: 0 MỒ CÔI!)
-- ============================================================================
CREATE TEMP TABLE m12a_m8_subs ON COMMIT DROP AS
SELECT
    row_number() OVER (ORDER BY ll.lesson_date, ll.session, ll.period_no, c.class_name COLLATE "C")::int AS sub_rn,
    ll.id AS lesson_log_id,
    ll.lesson_date,
    ll.session,
    ll.period_no,
    ll.class_id,
    ll.subject_id,
    ll.scheduled_teacher_id AS original_teacher_id,
    ll.actual_teacher_id AS substitute_teacher_id,
    COALESCE(nullif(trim(ll.substitute_reason), ''), 'Phân công dạy thay cùng tổ chuyên môn') AS substitute_reason,
    sp.department_id
FROM lesson_logs ll
JOIN m12a_classes_2026 c ON c.class_id = ll.class_id
LEFT JOIN staff_profiles sp ON sp.user_id = ll.scheduled_teacher_id
WHERE ll.lesson_mode = 'SUBSTITUTE';

-- Nhóm theo (original_teacher_id, lesson_date) tạo đúng 1 đơn nghỉ APPROVED cho mỗi ngày nghỉ có tiết dạy thay
WITH leave_groups AS (
    SELECT
        row_number() OVER (ORDER BY lesson_date, original_teacher_id)::int AS grp_no,
        original_teacher_id AS teacher_id,
        max(department_id) AS department_id,
        lesson_date,
        CASE WHEN count(DISTINCT session) > 1 THEN 'ALL_DAY' ELSE max(session) END AS leave_session,
        string_agg(DISTINCT substitute_reason, '; ' ORDER BY substitute_reason) AS agg_reason
    FROM m12a_m8_subs
    GROUP BY original_teacher_id, lesson_date
)
INSERT INTO staff_leave_requests (
    teacher_id, department_id, leave_type, from_date, to_date, session, reason,
    status, reviewer_id, review_note, reviewed_at, seed_key, version, created_at, updated_at
)
SELECT
    lg.teacher_id,
    lg.department_id,
    (ARRAY['SICK', 'OFFICIAL_DUTY', 'PERSONAL'])[1 + (lg.grp_no % 3)],
    lg.lesson_date,
    lg.lesson_date,
    lg.leave_session,
    lg.agg_reason,
    'APPROVED',
    CASE WHEN lg.grp_no % 2 = 0 THEN a.pht1_id ELSE a.pht2_id END,
    'Đã duyệt nghỉ và phân công giáo viên cùng tổ chuyên môn dạy thay.',
    ((lg.lesson_date - 1)::timestamp + time '15:00') AT TIME ZONE 'Asia/Ho_Chi_Minh',
    'M12A-NP',
    1,
    ((lg.lesson_date - 2)::timestamp + time '09:00') AT TIME ZONE 'Asia/Ho_Chi_Minh',
    ((lg.lesson_date - 1)::timestamp + time '15:00') AT TIME ZONE 'Asia/Ho_Chi_Minh'
FROM leave_groups lg
CROSS JOIN m12a_actors a
ORDER BY lg.grp_no;

-- Liên kết 100% 36 tiết SUBSTITUTE của M8 vào staff_substitutions
INSERT INTO staff_substitutions (
    leave_request_id, lesson_date, session, period_no, class_id, subject_id,
    original_teacher_id, substitute_teacher_id, lesson_log_id, status, note, assigned_by, seed_key, created_at
)
SELECT
    sl.id,
    ms.lesson_date,
    ms.session,
    ms.period_no,
    ms.class_id,
    ms.subject_id,
    ms.original_teacher_id,
    ms.substitute_teacher_id,
    ms.lesson_log_id,
    'ASSIGNED',
    ms.substitute_reason,
    sl.reviewer_id,
    'M12A-NP',
    sl.reviewed_at + interval '15 minutes'
FROM m12a_m8_subs ms
JOIN staff_leave_requests sl
  ON sl.seed_key = 'M12A-NP'
 AND sl.teacher_id = ms.original_teacher_id
 AND sl.from_date = ms.lesson_date
 AND sl.status = 'APPROVED'
ORDER BY ms.sub_rn;

-- Bổ sung thêm 8 đơn nghỉ phép (5 PENDING sắp tới đầu tháng 12 + 3 REJECTED) để đủ >= 40 đơn & đủ 3 trạng thái
WITH extra_teachers AS (
    SELECT row_number() OVER (ORDER BY u.username COLLATE "C")::int AS t_ord, u.id AS teacher_id, sp.department_id
    FROM staff_profiles sp
    JOIN users u ON u.id = sp.user_id
    WHERE sp.staff_code LIKE 'DS-CB-%' AND sp.main_subject_id IS NOT NULL
),
extra_specs(ord, t_ord, l_type, f_date, t_date, sess, st, reason, rev_note) AS (
    VALUES
    (1,  2, 'PERSONAL',      DATE '2026-12-02', DATE '2026-12-02', 'MORNING',   'PENDING',  'Xin nghỉ buổi sáng giải quyết thủ tục giấy tờ gia đình.', NULL),
    (2,  5, 'OFFICIAL_DUTY', DATE '2026-12-03', DATE '2026-12-04', 'ALL_DAY',   'PENDING',  'Tham dự lớp tập huấn chuyên môn cấp Sở GD&ĐT.', NULL),
    (3,  9, 'SICK',          DATE '2026-12-05', DATE '2026-12-05', 'AFTERNOON', 'PENDING',  'Tái khám sức khỏe định kỳ theo lịch hẹn bệnh viện.', NULL),
    (4, 14, 'PERSONAL',      DATE '2026-12-07', DATE '2026-12-07', 'MORNING',   'PENDING',  'Xin nghỉ việc riêng gia đình có việc hiếu hỉ.', NULL),
    (5, 19, 'OFFICIAL_DUTY', DATE '2026-12-09', DATE '2026-12-09', 'ALL_DAY',   'PENDING',  'Dự hội thảo xây dựng ngân hàng câu hỏi kiểm tra cụm chuyên môn.', NULL),
    (6, 24, 'PERSONAL',      DATE '2026-11-04', DATE '2026-11-04', 'MORNING',   'REJECTED', 'Xin nghỉ sáng ngày thi tập trung giữa Học kỳ I.', 'Trùng lịch coi thi tập trung giữa HK1, đề nghị sắp xếp thời gian khác.'),
    (7, 29, 'PERSONAL',      DATE '2026-11-06', DATE '2026-11-06', 'AFTERNOON', 'REJECTED', 'Xin nghỉ chiều có tiết kiểm tra tập trung khối 10.', 'Không bố trí kịp giáo viên cùng môn trong đợt thi tập trung.'),
    (8, 34, 'OTHER',         DATE '2026-11-18', DATE '2026-11-18', 'ALL_DAY',   'REJECTED', 'Xin đổi lịch trực chuyên môn sang tuần sau.', 'Cần có mặt dự họp hội đồng sư phạm tháng 11.')
)
INSERT INTO staff_leave_requests (
    teacher_id, department_id, leave_type, from_date, to_date, session, reason,
    status, reviewer_id, review_note, reviewed_at, seed_key, version, created_at, updated_at
)
SELECT
    et.teacher_id,
    et.department_id,
    es.l_type,
    es.f_date,
    es.t_date,
    es.sess,
    es.reason,
    es.st,
    CASE WHEN es.st = 'REJECTED' THEN a.pht1_id ELSE NULL END,
    es.rev_note,
    CASE WHEN es.st = 'REJECTED' THEN ((es.f_date - 2)::timestamp + time '16:00') AT TIME ZONE 'Asia/Ho_Chi_Minh' ELSE NULL END,
    'M12A-NP',
    CASE WHEN es.st = 'REJECTED' THEN 1 ELSE 0 END,
    TIMESTAMPTZ '2026-11-26 09:00:00+07',
    TIMESTAMPTZ '2026-11-26 09:00:00+07'
FROM extra_specs es
JOIN extra_teachers et ON et.t_ord = es.t_ord
CROSS JOIN m12a_actors a
ORDER BY es.ord;

-- ============================================================================
-- 2.4 HỌP PHỤ HUYNH: 2 đợt (Đầu năm COMPLETED có biên bản + Giữa HK1 SCHEDULED đã gửi mời) x 12 lớp = 24 buổi
-- ============================================================================
WITH phases(p_ord, phase_code, title_prefix, m_date, st_time, en_time, m_status, sent_ts, agenda_text, minutes_tpl) AS (
    VALUES
    (1, 'START_OF_YEAR', 'Họp Cha mẹ học sinh đầu năm học 2026–2027', DATE '2026-09-13', TIME '08:00', TIME '10:00', 'COMPLETED',
     TIMESTAMPTZ '2026-09-08 09:00:00+07',
     '1. Thông qua kế hoạch năm học 2026–2027, Chương trình GDPT 2018 & tổ hợp môn lựa chọn.\n2. Phổ biến nội quy học sinh, Thông tư 22/2021/TT-BGDĐT và quy định miễn học phí theo NQ 217/2025/QH15.\n3. Bầu Ban Đại diện Cha mẹ học sinh lớp.',
     'BIÊN BẢN HỌP PHỤ HUYNH ĐẦU NĂM HỌC 2026–2027 — Lớp %s: Phụ huynh thống nhất kế hoạch học tập, nội quy chuyên cần (ngưỡng <= 45 buổi nghỉ/năm theo Thông tư 22), triển khai kênh liên lạc điện tử cổng trường và bầu Ban Đại diện CMHS lớp gồm 03 thành viên.'),
    (2, 'MID_TERM_1', 'Họp Cha mẹ học sinh sơ kết giữa Học kỳ I năm học 2026–2027', DATE '2026-11-29', TIME '08:00', TIME '09:45', 'SCHEDULED',
     TIMESTAMPTZ '2026-11-24 10:00:00+07',
     '1. Báo cáo kết quả học tập giữa Học kỳ I, tình hình chuyên cần và thi đua nề nếp lớp.\n2. Trao đổi giải pháp ôn tập chuẩn bị kỳ thi cuối Học kỳ I (21–26/12/2026).\n3. Phối hợp gia đình – nhà trường hỗ trợ học sinh.',
     NULL)
)
INSERT INTO parent_meetings (
    academic_year_id, class_id, phase, title, meeting_date, start_time, end_time,
    location, agenda, minutes, status, invitations_sent_at, created_by, seed_key, version, created_at, updated_at
)
SELECT
    a.year_2026_id,
    c.class_id,
    ph.phase_code,
    ph.title_prefix || ' — Lớp ' || c.class_name,
    ph.m_date,
    ph.st_time,
    ph.en_time,
    COALESCE(c.room_name, 'Phòng học lớp ' || c.class_name),
    ph.agenda_text,
    CASE WHEN ph.minutes_tpl IS NOT NULL THEN format(ph.minutes_tpl, c.class_name) ELSE NULL END,
    ph.m_status,
    ph.sent_ts,
    c.homeroom_teacher_id,
    'M12A-HP',
    CASE WHEN ph.m_status = 'COMPLETED' THEN 2 ELSE 1 END,
    ph.sent_ts - interval '1 day',
    ph.sent_ts
FROM m12a_classes_2026 c
CROSS JOIN phases ph
CROSS JOIN m12a_actors a
ORDER BY ph.p_ord, c.c_ord;

INSERT INTO parent_meeting_participants (
    meeting_id, student_id, guardian_user_id, rsvp_status, rsvp_note, rsvp_at,
    attendance_status, attendee_name, attendance_note
)
SELECT
    pm.id,
    e.student_id,
    g_pick.guardian_user_id,
    CASE
        WHEN pm.phase = 'START_OF_YEAR' THEN
            CASE WHEN h.b < 82 THEN 'ATTENDING' WHEN h.b < 92 THEN 'DELEGATED' ELSE 'NOT_ATTENDING' END
        ELSE
            CASE WHEN h.b < 68 THEN 'ATTENDING' WHEN h.b < 78 THEN 'DELEGATED' WHEN h.b < 85 THEN 'NOT_ATTENDING' ELSE 'PENDING' END
    END,
    CASE
        WHEN pm.phase = 'START_OF_YEAR' AND h.b >= 92 THEN 'Phụ huynh đi công tác xa, đã trao đổi riêng với GVCN'
        WHEN pm.phase = 'MID_TERM_1' AND h.b BETWEEN 68 AND 77 THEN 'Ủy quyền người thân trong gia đình tham dự'
        ELSE NULL
    END,
    CASE
        WHEN pm.phase = 'START_OF_YEAR' OR h.b < 85 THEN pm.invitations_sent_at + make_interval(hours => 4 + (h.b % 36))
        ELSE NULL
    END,
    CASE
        WHEN pm.phase = 'START_OF_YEAR' THEN
            CASE WHEN h.b < 90 THEN 'PRESENT' WHEN h.b < 97 THEN 'EXCUSED' ELSE 'ABSENT' END
        ELSE 'PENDING'
    END,
    CASE
        WHEN pm.phase = 'START_OF_YEAR' AND h.b < 90 THEN COALESCE(g_pick.guardian_name, fm_pick.full_name, 'Phụ huynh ' || su.full_name)
        ELSE NULL
    END,
    CASE
        WHEN pm.phase = 'START_OF_YEAR' AND h.b BETWEEN 90 AND 96 THEN 'Đã xin phép vắng mặt trước buổi họp'
        ELSE NULL
    END
FROM parent_meetings pm
JOIN enrollments e ON e.class_id = pm.class_id AND e.status = 'STUDYING'
JOIN students st ON st.id = e.student_id
JOIN users su ON su.id = st.id
LEFT JOIN LATERAL (
    SELECT g.user_id AS guardian_user_id, gu.full_name AS guardian_name
    FROM guardian_student_links gsl
    JOIN guardians g ON g.id = gsl.guardian_id
    JOIN users gu ON gu.id = g.user_id
    WHERE gsl.student_id = e.student_id AND gsl.status = 'VERIFIED'
    ORDER BY gsl.id ASC LIMIT 1
) g_pick ON TRUE
LEFT JOIN LATERAL (
    SELECT fm.full_name
    FROM student_family_members fm
    WHERE fm.student_id = e.student_id
    ORDER BY fm.is_primary_contact DESC, fm.id ASC LIMIT 1
) fm_pick ON TRUE
CROSS JOIN LATERAL (
    SELECT abs(('x' || substr(md5('M12A-HP:' || pm.phase || ':' || st.student_code), 1, 8))::bit(32)::int) % 100 AS b
) h
WHERE pm.seed_key = 'M12A-HP'
ORDER BY pm.id, st.student_code
ON CONFLICT (meeting_id, student_id) DO NOTHING;
