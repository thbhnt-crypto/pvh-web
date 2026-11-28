-- M9 Deterministic Demo School Seed (V40 Health, V41 Simulated Fees, V42 Facilities, V43 Multichannel Notifications)
-- Runs inside seed_demo_school.py's transaction after seed.sql & seed_m10.sql.
-- Strictly deterministic: ZERO now(), CURRENT_TIMESTAMP, or random().

CREATE TEMP TABLE m9_active_students ON COMMIT DROP AS
SELECT
    row_number() OVER (ORDER BY c.grade_level, c.name, st.student_code COLLATE "C")::int AS rn,
    st.id AS student_id,
    st.student_code,
    u.username,
    u.full_name,
    st.gender,
    c.id AS class_id,
    c.name AS class_name,
    c.grade_level,
    ym.id AS year_id,
    (SELECT fm.full_name FROM student_family_members fm WHERE fm.student_id = st.id ORDER BY fm.is_primary_contact DESC, fm.id ASC LIMIT 1) AS emg_name,
    (SELECT fm.phone FROM student_family_members fm WHERE fm.student_id = st.id ORDER BY fm.is_primary_contact DESC, fm.id ASC LIMIT 1) AS emg_phone
FROM ds_year_map ym
JOIN classes c ON c.academic_year_id = ym.id AND c.room_number LIKE 'DS-R%'
JOIN enrollments e ON e.class_id = c.id AND e.status = 'STUDYING'
JOIN students st ON st.id = e.student_id
JOIN users u ON u.id = st.id
JOIN ds_students ds ON ds.username = u.username
WHERE ym.y = 2026;

CREATE TEMP TABLE m9_actors ON COMMIT DROP AS
SELECT
    (SELECT u.id FROM users u JOIN user_role_scopes g ON g.user_id = u.id WHERE u.username LIKE 'demo_school_staff_%' AND g.role_id = 'y_te' ORDER BY u.id LIMIT 1) AS yte_id,
    (SELECT u.id FROM users u JOIN user_role_scopes g ON g.user_id = u.id WHERE u.username LIKE 'demo_school_staff_%' AND g.role_id = 'ke_toan' ORDER BY u.id LIMIT 1) AS ketoan_id,
    (SELECT u.id FROM users u JOIN user_role_scopes g ON g.user_id = u.id WHERE u.username LIKE 'demo_school_staff_%' AND g.role_id = 'van_phong' ORDER BY u.id LIMIT 1) AS vanphong_id,
    (SELECT u.id FROM users u JOIN user_role_scopes g ON g.user_id = u.id WHERE u.username LIKE 'demo_school_staff_%' AND g.role_id = 'hieu_truong' ORDER BY u.id LIMIT 1) AS ht_id,
    (SELECT id FROM ds_year_map WHERE y = 2026) AS year_2026_id,
    (SELECT id FROM ds_year_map WHERE y = 2025) AS year_2025_id;

-- ============================================================================
-- 1. Y TẾ HỌC ĐƯỜNG (V40): 504 hồ sơ + 504 khám định kỳ + 300 lượt phòng y tế
-- ============================================================================
INSERT INTO student_health_profiles (
    student_id, blood_type, height_cm, weight_kg, bmi, bmi_category,
    vision_left, vision_right, has_myopia, allergies, chronic_conditions, special_care_note,
    emergency_contact_name, emergency_contact_phone,
    insurance_card_no, insurance_valid_from, insurance_valid_to, insurance_provider,
    updated_by, updated_at, version
)
SELECT
    s.student_id,
    (ARRAY['O+','A+','B+','AB+'])[1 + (s.rn % 4)],
    m.height_cm,
    m.weight_kg,
    m.bmi,
    CASE
        WHEN m.bmi < 18.5 THEN 'UNDERWEIGHT'
        WHEN m.bmi < 25.0 THEN 'NORMAL'
        WHEN m.bmi < 30.0 THEN 'OVERWEIGHT'
        ELSE 'OBESE'
    END,
    m.v_left,
    m.v_right,
    (m.v_left < 7.0 OR m.v_right < 7.0),
    CASE
        WHEN s.rn % 14 = 0 THEN 'Dị ứng hải sản (tôm, cua)'
        WHEN s.rn % 19 = 0 THEN 'Dị ứng phấn hoa và bụi mịn theo mùa'
        ELSE NULL
    END,
    CASE
        WHEN s.rn % 23 = 0 THEN 'Hen phế quản nhẹ (mang ống xịt dự phòng)'
        WHEN s.rn % 37 = 0 THEN 'Viêm mũi dị ứng mạn tính'
        ELSE NULL
    END,
    CASE
        WHEN s.rn % 23 = 0 THEN 'Miễn chạy cự ly dài môn GDTC khi thời tiết lạnh'
        WHEN s.rn % 14 = 0 THEN 'Cần lưu ý khẩu phần ăn khi đi dã ngoại / ngoại khóa'
        ELSE NULL
    END,
    COALESCE(s.emg_name, 'Phụ huynh ' || s.full_name),
    COALESCE(s.emg_phone, '0003000' || lpad(s.rn::text, 3, '0')),
    'DS-BHYT-2026-' || lpad(s.rn::text, 4, '0'),
    DATE '2026-01-01',
    CASE WHEN s.rn % 19 = 0 THEN DATE '2026-12-31' ELSE DATE '2027-06-30' END,
    'BHXH Huyện Hóc Môn — TP.HCM (thẻ BHYT giả lập)',
    a.yte_id,
    TIMESTAMPTZ '2026-09-26 16:00:00+07',
    0
FROM m9_active_students s
CROSS JOIN m9_actors a
CROSS JOIN LATERAL (
    SELECT
        round((CASE WHEN s.gender = 'MALE' THEN 162.0 ELSE 153.0 END + ((s.rn * 7) % 17))::numeric, 1) AS height_cm,
        round((CASE WHEN s.gender = 'MALE' THEN 48.0 ELSE 42.0 END + ((s.rn * 11) % 29))::numeric, 1) AS weight_kg,
        CASE WHEN (s.rn * 5) % 100 < 28 THEN round((4.0 + ((s.rn * 3) % 25) / 10.0)::numeric, 1) ELSE 10.0::numeric END AS v_left,
        CASE WHEN (s.rn * 5) % 100 < 28 THEN round((4.5 + ((s.rn * 7) % 24) / 10.0)::numeric, 1) ELSE 10.0::numeric END AS v_right
) raw_m
CROSS JOIN LATERAL (
    SELECT
        raw_m.height_cm,
        raw_m.weight_kg,
        raw_m.v_left,
        raw_m.v_right,
        round(raw_m.weight_kg / ((raw_m.height_cm / 100.0) * (raw_m.height_cm / 100.0)), 1) AS bmi
) m
ORDER BY s.rn
ON CONFLICT (student_id) DO NOTHING;

INSERT INTO health_checkups (
    student_id, academic_year_id, checkup_date, height_cm, weight_kg, bmi, bmi_category,
    vision_left, vision_right, has_myopia, dental_note, general_note, conclusion,
    examiner_name, recorded_by, created_at
)
SELECT
    s.student_id,
    a.year_2026_id,
    DATE '2026-09-21' + ((s.grade_level - 10) * 1 + ((s.rn - 1) % 3)),
    hp.height_cm,
    hp.weight_kg,
    hp.bmi,
    hp.bmi_category,
    hp.vision_left,
    hp.vision_right,
    hp.has_myopia,
    CASE WHEN s.rn % 9 = 0 THEN 'Phát hiện sâu răng hàm nhẹ, khuyên khám nha khoa' ELSE 'Răng miệng bình thường' END,
    CASE WHEN hp.has_myopia THEN 'Cận thị học đường — khuyến nghị đeo kính đúng số và kiểm tra định kỳ 6 tháng'
         ELSE 'Thể lực ổn định, đủ điều kiện tham gia học tập và GDTC' END,
    CASE
        WHEN hp.bmi_category = 'UNDERWEIGHT' THEN 'Sức khỏe loại II — cần tăng cường dinh dưỡng'
        WHEN hp.bmi_category IN ('OVERWEIGHT', 'OBESE') THEN 'Sức khỏe loại II — cần điều chỉnh vận động & dinh dưỡng'
        WHEN hp.has_myopia THEN 'Sức khỏe loại II — tật khúc xạ học đường'
        ELSE 'Sức khỏe loại I — bình thường'
    END,
    'BS. Trần Minh Tâm — Trạm Y tế Xã Bà Điểm',
    a.yte_id,
    ((DATE '2026-09-21' + ((s.grade_level - 10) + ((s.rn - 1) % 3)))::timestamp + time '16:30') AT TIME ZONE 'Asia/Ho_Chi_Minh'
FROM m9_active_students s
JOIN student_health_profiles hp ON hp.student_id = s.student_id
CROSS JOIN m9_actors a
ORDER BY s.rn
ON CONFLICT (student_id, academic_year_id, checkup_date) DO NOTHING;

WITH visit_days AS (
    SELECT row_number() OVER (ORDER BY d)::int AS day_ord, d::date AS visit_date
    FROM generate_series(DATE '2026-09-07', DATE '2026-11-28', interval '1 day') d
    WHERE extract(isodow FROM d) BETWEEN 1 AND 6
),
visit_day_cnt AS (SELECT count(*)::int AS cnt FROM visit_days),
visit_specs AS (
    SELECT
        n,
        1 + ((n * 17) % 504) AS stu_rn,
        1 + ((n * 7) % (SELECT cnt FROM visit_day_cnt)) AS day_ord,
        CASE
            WHEN n % 10 = 0 THEN 'SENT_HOME'
            WHEN n % 29 = 0 THEN 'REFERRED'
            WHEN n % 12 = 0 THEN 'MONITORING'
            ELSE 'TREATED'
        END AS v_status
    FROM generate_series(1, 300) n
)
INSERT INTO medical_room_visits (
    student_id, class_id, visit_time, symptoms, temperature_c, treatment, medication_given,
    notified_guardian, sent_home, follow_up_note, status, handled_by, created_at
)
SELECT
    s.student_id,
    s.class_id,
    (vd.visit_date::timestamp + make_interval(hours => CASE WHEN s.grade_level = 10 THEN 13 + (vs.n % 4) ELSE 8 + (vs.n % 3) END, mins => (vs.n * 7) % 50)) AT TIME ZONE 'Asia/Ho_Chi_Minh',
    (ARRAY[
        'Đau đầu nhẹ, mệt mỏi trong giờ học',
        'Sốt nhẹ, ớn lạnh đầu buổi',
        'Đau bụng nhẹ sau giờ ra chơi',
        'Trầy xước nhẹ đầu gối trong tiết GDTC',
        'Chóng mặt do chưa ăn sáng đầy đủ',
        'Ho khan, đau rát họng'
    ])[1 + (vs.n % 6)],
    CASE
        WHEN vs.v_status IN ('SENT_HOME', 'REFERRED') THEN round((37.8 + ((vs.n % 12) / 10.0))::numeric, 1)
        WHEN vs.n % 6 = 1 THEN 37.5
        ELSE 36.7
    END,
    CASE
        WHEN vs.v_status = 'SENT_HOME' THEN 'Đo thân nhiệt, chườm ấm, cho nghỉ tại phòng y tế và liên hệ phụ huynh đón về theo dõi'
        WHEN vs.v_status = 'REFERRED' THEN 'Sơ cứu ban đầu, theo dõi dấu hiệu sinh tồn và phối hợp phụ huynh chuyển Trạm Y tế kiểm tra'
        WHEN vs.v_status = 'MONITORING' THEN 'Nghỉ ngơi tại giường y tế 30 phút, uống nước ấm, tiếp tục theo dõi trong buổi học'
        ELSE 'Chăm sóc ban đầu, sát khuẩn / nghỉ ngơi 15 phút, sức khỏe ổn định và quay lại lớp học'
    END,
    CASE
        WHEN vs.n % 6 = 3 THEN 'Nước muối sinh lý 0,9%, băng cá nhân vô trùng'
        WHEN vs.v_status IN ('SENT_HOME', 'REFERRED') THEN 'Oresol bù nước (theo hướng dẫn y tế trường học)'
        ELSE 'Nước ấm / dầu gió'
    END,
    (vs.v_status IN ('SENT_HOME', 'REFERRED') OR vs.n % 15 = 0),
    (vs.v_status = 'SENT_HOME'),
    CASE WHEN vs.v_status = 'SENT_HOME' THEN 'Đã gọi phụ huynh xác nhận đón học sinh về nghỉ ngơi' ELSE NULL END,
    vs.v_status,
    a.yte_id,
    (vd.visit_date::timestamp + make_interval(hours => CASE WHEN s.grade_level = 10 THEN 13 + (vs.n % 4) ELSE 8 + (vs.n % 3) END, mins => ((vs.n * 7) % 50) + 5)) AT TIME ZONE 'Asia/Ho_Chi_Minh'
FROM visit_specs vs
JOIN m9_active_students s ON s.rn = vs.stu_rn
JOIN visit_days vd ON vd.day_ord = vs.day_ord
CROSS JOIN m9_actors a
ORDER BY vs.n;

-- ============================================================================
-- 2. KHOẢN THU MÔ PHỎNG (V41): Học phí công lập MIỄN theo NQ 217/2025/QH15 (0 đ)
--    + BHYT & dịch vụ minh họa + 45 hỗ trợ/miễn giảm + 504 phiếu thu
-- ============================================================================
INSERT INTO fee_categories (
    code, academic_year_id, name, fee_group, amount_vnd, due_date,
    is_mandatory, is_illustrative, description, status, created_by, version, created_at
)
SELECT
    v.code, a.year_2026_id, v.name, v.fee_group, v.amount_vnd, v.due_date,
    v.is_mandatory, TRUE, v.description, 'ACTIVE', a.ketoan_id, 0, TIMESTAMPTZ '2026-09-05 08:00:00+07'
FROM m9_actors a
CROSS JOIN (VALUES
    ('DS-HP-2026',   'Học phí công lập — Miễn theo Nghị quyết 217/2025/QH15',              'TUITION',        0::bigint,      DATE '2026-10-15', TRUE,  'Miễn học phí đối với học sinh phổ thông công lập từ năm học 2025–2026 (Điều 2 khoản 1 Nghị quyết 217/2025/QH15 ngày 26/06/2025 của Quốc hội).'),
    ('DS-BHYT-2026', 'Bảo hiểm y tế học sinh 12 tháng (minh họa)',                        'INSURANCE',      884520::bigint, DATE '2026-10-15', TRUE,  'Khoản thu BHYT bắt buộc (minh họa); học sinh hộ nghèo/cận nghèo được ngân sách nhà nước hỗ trợ theo quy định.'),
    ('DS-DV-2026',   'Nước uống, vệ sinh & học liệu dùng chung (minh họa — cần kế toán xác nhận)', 'SHARED_SERVICE', 350000::bigint, DATE '2026-10-30', TRUE,  'Khoản thu dịch vụ phục vụ học sinh (minh họa — cần kế toán xác nhận thực tế).'),
    ('DS-TN-2026',   'Quỹ khuyến học tự nguyện (minh họa — cần kế toán xác nhận)',        'VOLUNTARY',      100000::bigint, DATE '2026-11-15', FALSE, 'Khoản đóng góp tự nguyện minh họa, không bắt buộc — cần kế toán xác nhận.')
) AS v(code, name, fee_group, amount_vnd, due_date, is_mandatory, description)
ON CONFLICT (academic_year_id, code) DO NOTHING;

INSERT INTO student_fee_exemptions (
    student_id, academic_year_id, exemption_type, discount_percent, reason, decision_no, approved_by, created_at
)
SELECT
    s.student_id,
    a.year_2026_id,
    CASE
        WHEN s.rn % 3 = 1 THEN 'EXEMPT_100'
        WHEN s.rn % 3 = 2 THEN 'REDUCE_70'
        ELSE 'REDUCE_50'
    END,
    CASE
        WHEN s.rn % 3 = 1 THEN 100
        WHEN s.rn % 3 = 2 THEN 70
        ELSE 50
    END,
    CASE
        WHEN s.rn % 3 = 1 THEN 'Học sinh hộ nghèo / diện chính sách — ngân sách hỗ trợ 100% BHYT & miễn khoản dịch vụ (minh họa)'
        WHEN s.rn % 3 = 2 THEN 'Học sinh hộ cận nghèo — ngân sách hỗ trợ 70% BHYT & giảm 70% khoản dịch vụ (minh họa)'
        ELSE 'Học sinh hoàn cảnh khó khăn — hỗ trợ giảm 50% BHYT & khoản dịch vụ (minh họa)'
    END,
    'QĐ-HT-2026/' || lpad(row_number() OVER (ORDER BY s.rn)::text, 3, '0'),
    a.ht_id,
    TIMESTAMPTZ '2026-09-12 09:00:00+07'
FROM m9_active_students s
CROSS JOIN m9_actors a
WHERE s.rn <= 45
ORDER BY s.rn
ON CONFLICT (student_id, academic_year_id) DO NOTHING;

CREATE TEMP TABLE m9_fee_calc ON COMMIT DROP AS
SELECT
    s.rn,
    s.student_id,
    s.student_code,
    s.class_id,
    a.year_2026_id,
    a.ketoan_id,
    COALESCE(ex.discount_percent, 0) AS discount_pct,
    (s.rn <= 45 AND s.rn % 3 = 1) AS is_full_waiver,
    (NOT (s.rn <= 45 AND s.rn % 3 = 1) AND s.rn % 10 < 7) AS has_voluntary,
    CASE
        WHEN s.rn <= 45 AND s.rn % 3 = 1 THEN 'EXEMPT'
        WHEN s.rn BETWEEN 479 AND 504 THEN 'PARTIAL'
        WHEN s.rn BETWEEN 457 AND 478 THEN 'OVERDUE'
        WHEN s.rn BETWEEN 439 AND 456 THEN 'UNPAID'
        ELSE 'PAID'
    END AS target_status
FROM m9_active_students s
CROSS JOIN m9_actors a
LEFT JOIN student_fee_exemptions ex ON ex.student_id = s.student_id AND ex.academic_year_id = a.year_2026_id;

WITH item_calc AS (
    SELECT
        fc.rn,
        fc.student_id,
        cat.id AS category_id,
        cat.name AS category_name,
        cat.fee_group,
        cat.amount_vnd AS orig_vnd,
        CASE
            WHEN fc.is_full_waiver THEN cat.amount_vnd
            WHEN cat.fee_group IN ('INSURANCE', 'SHARED_SERVICE') AND fc.discount_pct > 0 THEN round(cat.amount_vnd * fc.discount_pct / 100.0)::bigint
            ELSE 0::bigint
        END AS disc_vnd
    FROM m9_fee_calc fc
    JOIN fee_categories cat ON cat.academic_year_id = fc.year_2026_id AND cat.code LIKE 'DS-%'
    WHERE cat.is_mandatory OR fc.has_voluntary
),
inv_totals AS (
    SELECT
        rn,
        student_id,
        sum(orig_vnd)::bigint AS total_vnd,
        sum(disc_vnd)::bigint AS disc_vnd,
        sum(orig_vnd - disc_vnd)::bigint AS pay_vnd
    FROM item_calc
    GROUP BY rn, student_id
)
INSERT INTO fee_invoices (
    invoice_no, student_id, class_id, academic_year_id,
    total_amount_vnd, discount_amount_vnd, payable_amount_vnd, paid_amount_vnd,
    due_date, status, payment_method, payment_note, paid_at, recorded_by,
    version, created_at, updated_at
)
SELECT
    'DS-PT-2026-' || lpad(fc.rn::text, 4, '0'),
    fc.student_id,
    fc.class_id,
    fc.year_2026_id,
    it.total_vnd,
    it.disc_vnd,
    it.pay_vnd,
    CASE
        WHEN fc.target_status = 'EXEMPT' THEN 0::bigint
        WHEN fc.target_status = 'PAID' THEN it.pay_vnd
        WHEN fc.target_status = 'PARTIAL' THEN round(it.pay_vnd * 0.5)::bigint
        ELSE 0::bigint
    END,
    CASE WHEN fc.target_status = 'UNPAID' THEN DATE '2026-12-15' ELSE DATE '2026-10-30' END,
    fc.target_status,
    CASE
        WHEN fc.target_status = 'EXEMPT' THEN 'EXEMPT'
        WHEN fc.target_status IN ('PAID', 'PARTIAL') THEN CASE WHEN fc.rn % 3 = 0 THEN 'CASH' ELSE 'BANK_TRANSFER_RECORDED' END
        ELSE NULL
    END,
    CASE
        WHEN fc.target_status = 'EXEMPT' THEN 'Miễn/hỗ trợ 100% BHYT & khoản dịch vụ (học phí 0 đ theo NQ 217/2025/QH15 — minh họa)'
        WHEN fc.target_status = 'PAID' THEN 'Đã ghi nhận thu đủ BHYT & khoản dịch vụ (học phí 0 đ theo NQ 217/2025/QH15 — minh họa)'
        WHEN fc.target_status = 'PARTIAL' THEN 'Đã ghi nhận đợt 1 — còn lại thu tiếp trong tháng 12 (minh họa)'
        ELSE NULL
    END,
    CASE
        WHEN fc.target_status IN ('PAID', 'PARTIAL') THEN (DATE '2026-09-20' + (fc.rn % 45))::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'
        ELSE NULL
    END,
    CASE WHEN fc.target_status IN ('PAID', 'PARTIAL', 'EXEMPT') THEN fc.ketoan_id ELSE NULL END,
    0,
    TIMESTAMPTZ '2026-09-15 08:30:00+07',
    TIMESTAMPTZ '2026-11-20 16:00:00+07'
FROM m9_fee_calc fc
JOIN inv_totals it ON it.student_id = fc.student_id
ORDER BY fc.rn
ON CONFLICT (student_id, academic_year_id) DO NOTHING;

INSERT INTO fee_invoice_items (
    invoice_id, category_id, category_name, fee_group,
    original_amount_vnd, discount_amount_vnd, payable_amount_vnd
)
SELECT
    fi.id,
    cat.id,
    cat.name,
    cat.fee_group,
    cat.amount_vnd,
    CASE
        WHEN fc.is_full_waiver THEN cat.amount_vnd
        WHEN cat.fee_group IN ('INSURANCE', 'SHARED_SERVICE') AND fc.discount_pct > 0 THEN round(cat.amount_vnd * fc.discount_pct / 100.0)::bigint
        ELSE 0::bigint
    END,
    cat.amount_vnd - CASE
        WHEN fc.is_full_waiver THEN cat.amount_vnd
        WHEN cat.fee_group IN ('INSURANCE', 'SHARED_SERVICE') AND fc.discount_pct > 0 THEN round(cat.amount_vnd * fc.discount_pct / 100.0)::bigint
        ELSE 0::bigint
    END
FROM m9_fee_calc fc
JOIN fee_invoices fi ON fi.student_id = fc.student_id AND fi.academic_year_id = fc.year_2026_id
JOIN fee_categories cat ON cat.academic_year_id = fc.year_2026_id AND cat.code LIKE 'DS-%'
WHERE cat.is_mandatory OR fc.has_voluntary
ORDER BY fi.id, cat.id
ON CONFLICT (invoice_id, category_id) DO NOTHING;

-- ============================================================================
-- 3. CƠ SỞ VẬT CHẤT (V42): 400 tài sản + 150 đặt phòng (0 trùng TKB/thi) + 40 báo hỏng + 2 kiểm kê
-- ============================================================================
CREATE TEMP TABLE m9_rooms ON COMMIT DROP AS
SELECT row_number() OVER (ORDER BY code COLLATE "C")::int AS r_ord, id, code, name, type
FROM rooms
WHERE code LIKE 'DS-%';

WITH asset_specs AS (
    SELECT
        n,
        CASE
            WHEN n <= 100 THEN 'COMPUTER'
            WHEN n <= 128 THEN 'PROJECTOR'
            WHEN n <= 208 THEN 'LAB_EQUIPMENT'
            WHEN n <= 328 THEN 'FURNITURE'
            WHEN n <= 368 THEN 'AUDIO_VISUAL'
            ELSE 'SPORTS'
        END AS cat,
        CASE
            WHEN n <= 80 THEN 'DS-LAB01'
            WHEN n <= 100 THEN (SELECT code FROM m9_rooms WHERE code LIKE 'DS-P%' ORDER BY code LIMIT 1 OFFSET ((n - 81) % 12))
            WHEN n <= 128 THEN (SELECT code FROM m9_rooms ORDER BY code LIMIT 1 OFFSET ((n - 101) % 16))
            WHEN n <= 208 THEN 'DS-LAB02'
            WHEN n <= 328 THEN (SELECT code FROM m9_rooms WHERE code LIKE 'DS-P%' ORDER BY code LIMIT 1 OFFSET ((n - 209) % 12))
            WHEN n <= 368 THEN (SELECT code FROM m9_rooms ORDER BY code LIMIT 1 OFFSET ((n - 329) % 16))
            WHEN n % 2 = 0 THEN 'DS-GYM01'
            ELSE 'DS-GYM02'
        END AS room_code,
        CASE
            WHEN n % 33 = 0 THEN 'BROKEN'
            WHEN n % 14 = 0 THEN 'NEEDS_REPAIR'
            WHEN n % 7 = 0 THEN 'FAIR'
            ELSE 'GOOD'
        END AS cond
    FROM generate_series(1, 400) n
)
INSERT INTO facility_assets (
    asset_code, name, category, room_id, quantity, year_in_use, unit_value_vnd,
    condition_status, bookable, notes, version, created_at, updated_at
)
SELECT
    'DS-TB-' || lpad(s.n::text, 4, '0'),
    CASE s.cat
        WHEN 'COMPUTER' THEN 'Bộ máy tính học sinh #' || lpad(s.n::text, 3, '0')
        WHEN 'PROJECTOR' THEN 'Máy chiếu đa năng Epson #' || lpad((s.n - 100)::text, 2, '0')
        WHEN 'LAB_EQUIPMENT' THEN 'Bộ dụng cụ thí nghiệm Vật lí – Hóa – Sinh #' || lpad((s.n - 128)::text, 2, '0')
        WHEN 'FURNITURE' THEN 'Bộ bàn ghế học sinh 2 chỗ chuẩn THPT #' || lpad((s.n - 208)::text, 3, '0')
        WHEN 'AUDIO_VISUAL' THEN 'Hệ thống loa – micro trợ giảng #' || lpad((s.n - 328)::text, 2, '0')
        ELSE 'Bộ dụng cụ thể thao học đường #' || lpad((s.n - 368)::text, 2, '0')
    END,
    s.cat,
    r.id,
    CASE s.cat WHEN 'FURNITURE' THEN 2 WHEN 'SPORTS' THEN 4 ELSE 1 END,
    2020 + (s.n % 7),
    CASE s.cat
        WHEN 'COMPUTER' THEN 11500000::bigint
        WHEN 'PROJECTOR' THEN 14200000::bigint
        WHEN 'LAB_EQUIPMENT' THEN 3800000::bigint
        WHEN 'FURNITURE' THEN 2100000::bigint
        WHEN 'AUDIO_VISUAL' THEN 4500000::bigint
        ELSE 1600000::bigint
    END,
    s.cond,
    (s.cat IN ('PROJECTOR', 'LAB_EQUIPMENT', 'AUDIO_VISUAL', 'SPORTS') AND s.cond IN ('GOOD', 'FAIR') AND s.n % 2 = 0),
    'Tài sản quản lý định kỳ theo phòng — Trường THPT Phan Văn Hớn',
    0,
    TIMESTAMPTZ '2026-09-05 08:00:00+07',
    TIMESTAMPTZ '2026-09-05 08:00:00+07'
FROM asset_specs s
JOIN m9_rooms r ON r.code = s.room_code
ORDER BY s.n
ON CONFLICT (asset_code) DO NOTHING;

-- 150 facility bookings strictly non-conflicting with PUBLISHED TKB, exam_rooms, and each other
WITH teachers_pool AS (
    SELECT row_number() OVER (ORDER BY u.username COLLATE "C")::int AS t_ord, u.id AS teacher_id
    FROM staff_profiles sp
    JOIN users u ON u.id = sp.user_id
    WHERE sp.staff_code LIKE 'DS-CB-%' AND sp.main_subject_id IS NOT NULL
),
classes_2026 AS (
    SELECT row_number() OVER (ORDER BY c.name COLLATE "C")::int AS c_ord, c.id AS class_id
    FROM ds_year_map ym
    JOIN classes c ON c.academic_year_id = ym.id AND c.room_number LIKE 'DS-R%'
    WHERE ym.y = 2026
),
func_rooms AS (
    SELECT id AS room_id, code AS room_code
    FROM m9_rooms
    WHERE type IN ('LAB', 'GYM')
),
candidate_slots AS (
    SELECT
        fr.room_id,
        fr.room_code,
        d::date AS b_date,
        sess.session,
        per.start_p,
        per.end_p
    FROM func_rooms fr
    CROSS JOIN generate_series(DATE '2026-09-07', DATE '2026-12-12', interval '1 day') d
    CROSS JOIN (VALUES ('MORNING'), ('AFTERNOON')) AS sess(session)
    CROSS JOIN (VALUES (1, 2), (3, 4)) AS per(start_p, end_p)
    WHERE extract(isodow FROM d) BETWEEN 1 AND 6
      AND NOT EXISTS (
          SELECT 1
          FROM timetable_entries te
          JOIN timetable_versions tv ON tv.id = te.version_id
          JOIN terms t ON t.id = tv.term_id
          WHERE tv.status = 'PUBLISHED'
            AND d::date BETWEEN t.start_date AND t.end_date
            AND te.room_id = fr.room_id
            AND te.day_of_week = extract(isodow FROM d)::smallint
            AND te.session = sess.session
            AND te.period_no BETWEEN per.start_p AND per.end_p
      )
      AND NOT EXISTS (
          SELECT 1
          FROM exam_rooms er
          JOIN exam_schedules sch ON sch.id = er.schedule_id
          JOIN exam_sessions es ON es.id = er.session_id
          WHERE er.room_id = fr.room_id
            AND sch.exam_date = d::date
            AND es.status <> 'CANCELLED'
            AND sch.shift LIKE (CASE WHEN sess.session = 'MORNING' THEN 'MORNING%' ELSE 'AFTERNOON%' END)
      )
),
picked_slots AS (
    SELECT
        row_number() OVER (ORDER BY md5('DS-BOOK:' || room_code || ':' || b_date::text || ':' || session || ':' || start_p::text) COLLATE "C")::int AS b_ord,
        room_id, b_date, session, start_p, end_p
    FROM candidate_slots
    LIMIT 150
)
INSERT INTO facility_bookings (
    room_id, asset_id, booking_date, session, start_period, end_period,
    purpose, class_id, booked_by, status, version, created_at
)
SELECT
    ps.room_id,
    NULL,
    ps.b_date,
    ps.session,
    ps.start_p,
    ps.end_p,
    (ARRAY[
        'Tiết thực hành chuyên đề ứng dụng CNTT',
        'Thí nghiệm thực hành môn Vật lí – Hóa học',
        'Ôn luyện đội tuyển học sinh giỏi cấp trường',
        'Tập luyện ngoại khóa thể dục thể thao',
        'Sinh hoạt câu lạc bộ khoa học kỹ thuật'
    ])[1 + (ps.b_ord % 5)],
    c.class_id,
    tp.teacher_id,
    CASE
        WHEN ps.b_ord % 13 = 0 THEN 'CANCELLED'
        WHEN ps.b_date < DATE '2026-11-28' THEN 'COMPLETED'
        ELSE 'CONFIRMED'
    END,
    0,
    ((ps.b_date - 3)::timestamp + time '09:00') AT TIME ZONE 'Asia/Ho_Chi_Minh'
FROM picked_slots ps
JOIN teachers_pool tp ON tp.t_ord = 1 + ((ps.b_ord * 5) % 42)
JOIN classes_2026 c ON c.c_ord = 1 + ((ps.b_ord * 3) % 12)
ORDER BY ps.b_ord;

-- 40 maintenance tickets across REPORTED / ASSIGNED / IN_PROGRESS / COMPLETED
WITH broken_assets AS (
    SELECT row_number() OVER (ORDER BY asset_code COLLATE "C")::int AS a_ord, id AS asset_id, room_id, name AS asset_name
    FROM facility_assets
    WHERE asset_code LIKE 'DS-TB-%'
      AND condition_status IN ('NEEDS_REPAIR', 'BROKEN', 'FAIR')
    LIMIT 40
),
teachers_pool AS (
    SELECT row_number() OVER (ORDER BY u.username COLLATE "C")::int AS t_ord, u.id AS teacher_id
    FROM staff_profiles sp
    JOIN users u ON u.id = sp.user_id
    WHERE sp.staff_code LIKE 'DS-CB-%' AND sp.main_subject_id IS NOT NULL
)
INSERT INTO facility_maintenance_tickets (
    ticket_code, room_id, asset_id, title, description, priority, status,
    reported_by, assigned_to, resolution_note, reported_at, assigned_at, completed_at, version
)
SELECT
    'DS-BH-' || lpad(ba.a_ord::text, 4, '0'),
    ba.room_id,
    ba.asset_id,
    'Báo kiểm tra/sửa chữa: ' || ba.asset_name,
    'Giáo viên ghi nhận thiết bị hoạt động không ổn định trong tiết dạy, đề nghị bộ phận Văn phòng kiểm tra khắc phục.',
    (ARRAY['LOW','NORMAL','HIGH','URGENT'])[1 + (ba.a_ord % 4)],
    st.ticket_status,
    tp.teacher_id,
    CASE WHEN st.ticket_status <> 'REPORTED' THEN a.vanphong_id ELSE NULL END,
    CASE WHEN st.ticket_status = 'COMPLETED' THEN 'Đã thay linh kiện/vệ sinh kỹ thuật và bàn giao hoạt động ổn định.' ELSE NULL END,
    (DATE '2026-09-12' + (ba.a_ord * 2 - 2))::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh',
    CASE WHEN st.ticket_status <> 'REPORTED' THEN (DATE '2026-09-12' + (ba.a_ord * 2 - 1))::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh' ELSE NULL END,
    CASE WHEN st.ticket_status = 'COMPLETED' THEN (DATE '2026-09-12' + (ba.a_ord * 2))::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh' ELSE NULL END,
    0
FROM broken_assets ba
JOIN teachers_pool tp ON tp.t_ord = 1 + ((ba.a_ord * 3) % 42)
CROSS JOIN m9_actors a
CROSS JOIN LATERAL (
    SELECT CASE
        WHEN ba.a_ord <= 15 THEN 'COMPLETED'
        WHEN ba.a_ord <= 20 THEN 'IN_PROGRESS'
        WHEN ba.a_ord <= 30 THEN 'ASSIGNED'
        ELSE 'REPORTED'
    END AS ticket_status
) st
ORDER BY ba.a_ord
ON CONFLICT (ticket_code) DO NOTHING;

-- 2 inventories: 1 COMPLETED prior year (2025-2026) + 1 DRAFT current year (2026-2027)
INSERT INTO facility_inventories (
    code, academic_year_id, title, inventory_date, status, conducted_by, notes, created_at, completed_at
)
SELECT
    'DS-KK-2025', a.year_2025_id, 'Kiểm kê tài sản cuối năm học 2025–2026', DATE '2026-05-25',
    'COMPLETED', a.vanphong_id, 'Đã hoàn thành đối chiếu sổ tài sản cuối năm học 2025–2026.',
    TIMESTAMPTZ '2026-05-25 08:00:00+07', TIMESTAMPTZ '2026-05-28 16:00:00+07'
FROM m9_actors a
ON CONFLICT (code) DO NOTHING;

INSERT INTO facility_inventories (
    code, academic_year_id, title, inventory_date, status, conducted_by, notes, created_at, completed_at
)
SELECT
    'DS-KK-2026', a.year_2026_id, 'Kiểm kê tài sản định kỳ Học kỳ I năm học 2026–2027', DATE '2026-11-25',
    'DRAFT', a.vanphong_id, 'Đang kiểm kê đối chiếu thực tế các phòng học và phòng thực hành.',
    TIMESTAMPTZ '2026-11-25 08:30:00+07', NULL
FROM m9_actors a
ON CONFLICT (code) DO NOTHING;

INSERT INTO facility_inventory_items (inventory_id, asset_id, expected_qty, actual_qty, observed_condition, discrepancy_note)
SELECT
    inv.id,
    fa.id,
    fa.quantity,
    CASE WHEN inv.code = 'DS-KK-2025' AND right(fa.asset_code, 4)::int % 30 = 0 AND fa.quantity > 1 THEN fa.quantity - 1 ELSE fa.quantity END,
    fa.condition_status,
    CASE WHEN inv.code = 'DS-KK-2025' AND right(fa.asset_code, 4)::int % 30 = 0 AND fa.quantity > 1 THEN 'Hao hụt 01 đơn vị trong năm học, đã lập biên bản bổ sung' ELSE NULL END
FROM facility_inventories inv
JOIN facility_assets fa ON fa.asset_code LIKE 'DS-TB-%'
WHERE (inv.code = 'DS-KK-2025' AND right(fa.asset_code, 4)::int <= 120)
   OR inv.code = 'DS-KK-2026'
ORDER BY inv.code, fa.asset_code
ON CONFLICT (inventory_id, asset_id) DO NOTHING;

-- ============================================================================
-- 4. THÔNG BÁO PHỤ HUYNH ĐA KÊNH (V43): 252 tùy chọn + 400 nhật ký đa kênh
-- ============================================================================
CREATE TEMP TABLE m9_guardians ON COMMIT DROP AS
SELECT
    row_number() OVER (ORDER BY gu.username COLLATE "C")::int AS g_ord,
    gu.id AS guardian_user_id,
    gu.username,
    gu.email,
    gu.phone,
    gsl.student_id,
    su.full_name AS student_name
FROM guardian_student_links gsl
JOIN guardians g ON g.id = gsl.guardian_id
JOIN users gu ON gu.id = g.user_id
JOIN students st ON st.id = gsl.student_id
JOIN users su ON su.id = st.id
WHERE gu.username LIKE 'demo_school_guardian_%' AND gsl.status = 'VERIFIED';

INSERT INTO notification_preferences (
    user_id, in_app_enabled, email_enabled, sms_enabled, zalo_enabled,
    notify_grades, notify_attendance, notify_library, notify_fees, notify_health,
    phone_for_sms, zalo_contact, updated_at
)
SELECT
    mg.guardian_user_id,
    TRUE,
    (mg.g_ord % 10 <> 0),
    (mg.g_ord % 5 IN (0, 2)),
    (mg.g_ord % 7 <> 0),
    TRUE,
    TRUE,
    (mg.g_ord % 12 <> 0),
    TRUE,
    TRUE,
    mg.phone,
    mg.phone,
    TIMESTAMPTZ '2026-09-10 09:00:00+07'
FROM m9_guardians mg
ORDER BY mg.g_ord
ON CONFLICT (user_id) DO NOTHING;

WITH specs AS (
    SELECT
        n,
        (ARRAY['GRADE_PUBLISHED','ABSENCE_ALERT','LIBRARY_OVERDUE','FEE_DUE','MEDICAL_VISIT'])[1 + ((n - 1) % 5)] AS ev_type,
        (ARRAY['IN_APP','EMAIL','SMS_SIMULATED','ZALO_SIMULATED'])[1 + (((n - 1) / 5) % 4)] AS ch,
        1 + ((n * 11) % (SELECT count(*)::int FROM m9_guardians)) AS g_ord
    FROM generate_series(1, 400) n
)
INSERT INTO multichannel_deliveries (
    dedup_key, event_type, student_id, recipient_user_id, channel, destination,
    title, body, target_path, status, simulated, provider_note, created_at, sent_at, read_at
)
SELECT
    'DS-MC-' || sp.ev_type || '-' || sp.ch || '-' || lpad(sp.n::text, 4, '0'),
    sp.ev_type,
    mg.student_id,
    mg.guardian_user_id,
    sp.ch,
    CASE sp.ch
        WHEN 'IN_APP' THEN 'user:' || mg.guardian_user_id
        WHEN 'EMAIL' THEN mg.email
        ELSE mg.phone
    END,
    CASE
        WHEN sp.ch = 'IN_APP' THEN
            CASE sp.ev_type
                WHEN 'GRADE_PUBLISHED' THEN 'Công bố điểm mới — ' || mg.student_name
                WHEN 'ABSENCE_ALERT' THEN 'Thông báo chuyên cần — ' || mg.student_name
                WHEN 'LIBRARY_OVERDUE' THEN 'Nhắc sách thư viện quá hạn — ' || mg.student_name
                WHEN 'FEE_DUE' THEN 'Nhắc khoản thu đến hạn (minh họa) — ' || mg.student_name
                ELSE 'Thông báo từ phòng y tế — ' || mg.student_name
            END
        ELSE
            'Thông báo từ Trường THPT Phan Văn Hớn: ' || CASE sp.ev_type
                WHEN 'GRADE_PUBLISHED' THEN 'Công bố điểm mới'
                WHEN 'ABSENCE_ALERT' THEN 'Cảnh báo chuyên cần'
                WHEN 'LIBRARY_OVERDUE' THEN 'Sách thư viện quá hạn'
                WHEN 'FEE_DUE' THEN 'Nhắc khoản thu đến hạn'
                ELSE 'Thông báo phòng y tế'
            END
    END,
    CASE
        WHEN sp.ch = 'IN_APP' THEN
            CASE sp.ev_type
                WHEN 'GRADE_PUBLISHED' THEN 'Học sinh ' || mg.student_name || ' đã có cột điểm kiểm tra mới được công bố trên sổ điểm điện tử.'
                WHEN 'ABSENCE_ALERT' THEN 'Học sinh ' || mg.student_name || ' có cập nhật điểm danh trong tuần học. Phụ huynh vui lòng theo dõi trên cổng trường.'
                WHEN 'LIBRARY_OVERDUE' THEN 'Học sinh ' || mg.student_name || ' có sách mượn thư viện đã đến/quá hạn trả. Đề nghị hoàn trả tại quầy Thủ thư.'
                WHEN 'FEE_DUE' THEN 'Phiếu thu BHYT/dịch vụ minh họa của học sinh ' || mg.student_name || ' còn số dư chưa hoàn tất (học phí 0 đ theo NQ 217/2025/QH15). Hệ thống chỉ ghi nhận thủ công nội bộ.'
                ELSE 'Học sinh ' || mg.student_name || ' đã được cán bộ y tế trường chăm sóc ban đầu tại phòng y tế.'
            END
        ELSE
            'Nhà trường có thông báo mới (' || CASE sp.ev_type
                WHEN 'GRADE_PUBLISHED' THEN 'Công bố điểm mới'
                WHEN 'ABSENCE_ALERT' THEN 'Cảnh báo chuyên cần'
                WHEN 'LIBRARY_OVERDUE' THEN 'Sách thư viện quá hạn'
                WHEN 'FEE_DUE' THEN 'Nhắc khoản thu đến hạn'
                ELSE 'Thông báo phòng y tế'
            END || '). Vui lòng đăng nhập Cổng nội bộ Trường THPT Phan Văn Hớn để xem chi tiết.'
    END,
    CASE sp.ev_type
        WHEN 'GRADE_PUBLISHED' THEN '/portal/so-diem'
        WHEN 'ABSENCE_ALERT' THEN '/portal/diem-danh'
        WHEN 'LIBRARY_OVERDUE' THEN '/portal/thu-vien'
        WHEN 'FEE_DUE' THEN '/portal/khoan-thu'
        ELSE '/portal/y-te'
    END,
    CASE
        WHEN sp.n % 3 <> 0 THEN 'READ'
        WHEN sp.ch IN ('SMS_SIMULATED', 'ZALO_SIMULATED') THEN 'DELIVERED_SIMULATED'
        ELSE 'SENT'
    END,
    (sp.ch IN ('SMS_SIMULATED', 'ZALO_SIMULATED')),
    CASE sp.ch
        WHEN 'IN_APP' THEN 'Thông báo trực tiếp trong cổng nhà trường'
        WHEN 'EMAIL' THEN 'Đã gửi qua hàng đợi email (MailQueue / Mailpit)'
        WHEN 'SMS_SIMULATED' THEN 'Hàng đợi SMS giả lập cục bộ — chưa kết nối nhà mạng'
        ELSE 'Hàng đợi Zalo OA giả lập cục bộ — chưa kết nối Zalo OA'
    END,
    (DATE '2026-09-15' + (sp.n % 72))::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh' + interval '9 hours',
    (DATE '2026-09-15' + (sp.n % 72))::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh' + interval '9 hours 1 minute',
    CASE
        WHEN sp.n % 3 <> 0 THEN (DATE '2026-09-15' + (sp.n % 72))::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh' + interval '11 hours'
        ELSE NULL
    END
FROM specs sp
JOIN m9_guardians mg ON mg.g_ord = sp.g_ord
ORDER BY sp.n
ON CONFLICT (dedup_key) DO NOTHING;
