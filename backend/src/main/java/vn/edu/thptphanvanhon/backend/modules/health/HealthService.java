package vn.edu.thptphanvanhon.backend.modules.health;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.common.PageMeta;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.health.HealthDtos.*;
import vn.edu.thptphanvanhon.backend.modules.notification.service.MultichannelNotificationService;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Date;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.*;

@Service
@Transactional(readOnly = true)
public class HealthService {
    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final String LEGAL_REF_NOTE =
            "Căn cứ Thông tư liên tịch 13/2016/TTLT-BYT-BGDĐT về công tác y tế trường học. Hồ sơ sức khỏe là dữ liệu nhạy cảm, mọi lượt đọc chi tiết đều ghi nhật ký kiểm toán; mã thẻ BHYT trong bản minh họa là mã giả lập (DS-BHYT-*).";
    private static final String PRIVACY_ALERT_NOTICE =
            "Chế độ cảnh báo an toàn cho GVCN: chỉ hiển thị dị ứng, lưu ý chăm sóc đặc biệt do cán bộ y tế chọn lọc (careAlerts) và liên hệ khẩn cấp; ẩn toàn bộ chẩn đoán bệnh mãn tính, khám định kỳ và lượt điều trị.";
    private static final Set<String> VALID_VISIT_STATUSES = Set.of("TREATED", "SENT_HOME", "REFERRED", "MONITORING");

    private final JdbcTemplate jdbc;
    private final NamedParameterJdbcTemplate namedJdbc;
    private final AcademicAccess access;
    private final AuditService audit;
    private final MultichannelNotificationService notifications;

    public HealthService(
            JdbcTemplate jdbc,
            NamedParameterJdbcTemplate namedJdbc,
            AcademicAccess access,
            AuditService audit,
            MultichannelNotificationService notifications) {
        this.jdbc = jdbc;
        this.namedJdbc = namedJdbc;
        this.access = access;
        this.audit = audit;
        this.notifications = notifications;
    }

    public record ProfilePage(List<HealthProfileSummaryDto> items, PageMeta meta) {}

    public ProfilePage listProfiles(Long classId, Integer grade, String search, int page, int size, UserPrincipal p) {
        requireHealthStaff(p);
        if (page < 1 || size < 1 || size > 100) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_PAGINATION", "Tham số phân trang không hợp lệ.");
        }
        Long curYearId = findCurrentAcademicYearId();
        StringBuilder where = new StringBuilder(" WHERE st.status = 'STUDYING' ");
        MapSqlParameterSource params = new MapSqlParameterSource("yearId", curYearId);
        if (classId != null) {
            where.append(" AND c.id = :classId ");
            params.addValue("classId", classId);
        }
        if (grade != null) {
            where.append(" AND c.grade_level = :grade ");
            params.addValue("grade", grade);
        }
        if (search != null && !search.isBlank()) {
            where.append(" AND (lower(u.full_name) LIKE :q OR lower(st.student_code) LIKE :q OR lower(COALESCE(hp.insurance_card_no, '')) LIKE :q) ");
            params.addValue("q", "%" + search.trim().toLowerCase(Locale.ROOT) + "%");
        }

        String baseFrom = """
                FROM students st
                JOIN users u ON u.id = st.id
                LEFT JOIN enrollments e ON e.student_id = st.id AND e.academic_year_id = :yearId AND e.status = 'STUDYING'
                LEFT JOIN classes c ON c.id = e.class_id
                LEFT JOIN student_health_profiles hp ON hp.student_id = st.id
                """;
        Long totalObj = namedJdbc.queryForObject("SELECT count(*) " + baseFrom + where, params, Long.class);
        long total = totalObj == null ? 0L : totalObj;

        params.addValue("limit", size);
        params.addValue("offset", (long) (page - 1) * size);
        LocalDate today = LocalDate.now(VN_ZONE);
        List<HealthProfileSummaryDto> items = namedJdbc.query("""
                SELECT st.id AS student_id, st.student_code, u.full_name,
                       c.id AS class_id, c.name AS class_name, c.grade_level,
                       hp.blood_type, hp.height_cm, hp.weight_kg, hp.bmi, hp.bmi_category,
                       hp.vision_left, hp.vision_right, COALESCE(hp.has_myopia, FALSE) AS has_myopia,
                       hp.allergies, hp.chronic_conditions, hp.special_care_note,
                       hp.emergency_contact_name, hp.emergency_contact_phone,
                       hp.insurance_card_no, hp.insurance_valid_from, hp.insurance_valid_to, hp.insurance_provider,
                       hp.updated_at, COALESCE(hp.version, 0) AS version
                """ + baseFrom + where + " ORDER BY c.name NULLS LAST, st.student_code ASC LIMIT :limit OFFSET :offset",
                params, (rs, i) -> mapProfile(rs, today));

        int totalPages = total == 0 ? 0 : (int) Math.ceil((double) total / size);
        return new ProfilePage(items, new PageMeta(page, size, total, totalPages));
    }

    @Transactional
    public StudentHealthDetailDto getStudentDetail(Long studentId, UserPrincipal p) {
        requireDetailReadAccess(studentId, p);
        HealthProfileSummaryDto profile = loadSingleProfile(studentId);
        List<HealthCheckupDto> checkups = queryCheckups(null, null, studentId);
        List<MedicalVisitDto> visits = queryVisits(null, null, null, studentId, null);

        audit.record(p.getId().toString(), "USER", "HEALTH_RECORD_READ", "STUDENT_HEALTH",
                studentId.toString(), null, null, "{\"scope\":\"DETAIL\"}", "SUCCESS");
        return new StudentHealthDetailDto(profile, checkups, visits, LEGAL_REF_NOTE);
    }

    @Transactional
    public StudentHealthDetailDto getMyHealth(Long requestedStudentId, UserPrincipal p) {
        Long studentId = resolvePersonalStudentId(requestedStudentId, p);
        HealthProfileSummaryDto profile = loadSingleProfile(studentId);
        List<HealthCheckupDto> checkups = queryCheckups(null, null, studentId);
        List<MedicalVisitDto> visits = queryVisits(null, null, null, studentId, null);

        audit.record(p.getId().toString(), "USER", "HEALTH_RECORD_READ", "STUDENT_HEALTH",
                studentId.toString(), null, null, "{\"scope\":\"PERSONAL\"}", "SUCCESS");
        return new StudentHealthDetailDto(profile, checkups, visits, LEGAL_REF_NOTE);
    }

    @Transactional
    public HealthProfileSummaryDto upsertProfile(Long studentId, UpsertHealthProfileRequest req, UserPrincipal p) {
        requireHealthStaff(p);
        ensureStudentExists(studentId);
        if (req == null) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_HEALTH_DATA", "Thiếu dữ liệu hồ sơ sức khỏe.");
        }

        validateMeasurements(req.heightCm(), req.weightKg(), req.visionLeft(), req.visionRight());
        BigDecimal bmi = computeBmi(req.heightCm(), req.weightKg());
        String bmiCat = computeBmiCategory(bmi);
        boolean myopia = req.hasMyopia() != null ? req.hasMyopia() : inferMyopia(req.visionLeft(), req.visionRight());

        List<Long> existingVersions = jdbc.queryForList(
                "SELECT version FROM student_health_profiles WHERE student_id = ?", Long.class, studentId);
        if (existingVersions.isEmpty()) {
            jdbc.update("""
                    INSERT INTO student_health_profiles (
                        student_id, blood_type, height_cm, weight_kg, bmi, bmi_category,
                        vision_left, vision_right, has_myopia, allergies, chronic_conditions, special_care_note,
                        emergency_contact_name, emergency_contact_phone,
                        insurance_card_no, insurance_valid_from, insurance_valid_to, insurance_provider,
                        updated_by, updated_at, version
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, 0)
                    """,
                    studentId, trimToNull(req.bloodType(), 8), req.heightCm(), req.weightKg(), bmi, bmiCat,
                    req.visionLeft(), req.visionRight(), myopia,
                    trimToNull(req.allergies(), 500), trimToNull(req.chronicConditions(), 500),
                    trimToNull(req.specialCareNote(), 500),
                    trimToNull(req.emergencyContactName(), 120), trimToNull(req.emergencyContactPhone(), 32),
                    trimToNull(req.insuranceCardNo(), 32), req.insuranceValidFrom(), req.insuranceValidTo(),
                    trimToNull(req.insuranceProvider(), 160), p.getId());
        } else {
            if (req.version() != null && !req.version().equals(existingVersions.getFirst())) {
                throw new AppException(HttpStatus.CONFLICT, "VERSION_CONFLICT",
                        "Hồ sơ sức khỏe đã được cập nhật bởi phiên khác. Vui lòng tải lại trước khi lưu.");
            }
            jdbc.update("""
                    UPDATE student_health_profiles
                    SET blood_type = ?, height_cm = ?, weight_kg = ?, bmi = ?, bmi_category = ?,
                        vision_left = ?, vision_right = ?, has_myopia = ?,
                        allergies = ?, chronic_conditions = ?, special_care_note = ?,
                        emergency_contact_name = ?, emergency_contact_phone = ?,
                        insurance_card_no = ?, insurance_valid_from = ?, insurance_valid_to = ?, insurance_provider = ?,
                        updated_by = ?, updated_at = CURRENT_TIMESTAMP, version = version + 1
                    WHERE student_id = ?
                    """,
                    trimToNull(req.bloodType(), 8), req.heightCm(), req.weightKg(), bmi, bmiCat,
                    req.visionLeft(), req.visionRight(), myopia,
                    trimToNull(req.allergies(), 500), trimToNull(req.chronicConditions(), 500),
                    trimToNull(req.specialCareNote(), 500),
                    trimToNull(req.emergencyContactName(), 120), trimToNull(req.emergencyContactPhone(), 32),
                    trimToNull(req.insuranceCardNo(), 32), req.insuranceValidFrom(), req.insuranceValidTo(),
                    trimToNull(req.insuranceProvider(), 160), p.getId(), studentId);
        }

        audit.record(p.getId().toString(), "USER", "HEALTH_PROFILE_UPDATED", "STUDENT_HEALTH",
                studentId.toString(), null, null, null, "SUCCESS");
        return loadSingleProfile(studentId);
    }

    public ClassHealthAlertsResponse getClassAlerts(Long classId, UserPrincipal p) {
        if (!isHealthStaff(p) && !access.homeroom(p, classId)) {
            throw new AppException(HttpStatus.FORBIDDEN, "HEALTH_ALERT_FORBIDDEN",
                    "Chỉ cán bộ y tế, Ban Giám hiệu hoặc GVCN đúng lớp mới được xem cảnh báo an toàn sức khỏe của lớp.");
        }
        List<Map<String, Object>> clsRows = jdbc.queryForList("SELECT id, name FROM classes WHERE id = ?", classId);
        if (clsRows.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "CLASS_NOT_FOUND", "Không tìm thấy lớp học.");
        }
        String className = String.valueOf(clsRows.getFirst().get("name"));
        List<ClassHealthAlertDto> rows = jdbc.query("""
                SELECT st.id AS student_id, st.student_code, u.full_name,
                       hp.allergies, hp.special_care_note,
                       hp.emergency_contact_name, hp.emergency_contact_phone
                FROM enrollments e
                JOIN students st ON st.id = e.student_id
                JOIN users u ON u.id = st.id
                LEFT JOIN student_health_profiles hp ON hp.student_id = st.id
                WHERE e.class_id = ? AND e.status = 'STUDYING'
                ORDER BY st.student_code ASC
                """, (rs, i) -> {
            String allergies = rs.getString("allergies");
            String careAlerts = rs.getString("special_care_note");
            boolean hasAlert = notBlank(allergies) || notBlank(careAlerts);
            return new ClassHealthAlertDto(
                    rs.getLong("student_id"),
                    rs.getString("student_code"),
                    rs.getString("full_name"),
                    allergies,
                    careAlerts,
                    rs.getString("emergency_contact_name"),
                    rs.getString("emergency_contact_phone"),
                    hasAlert
            );
        }, classId);
        int alertCount = (int) rows.stream().filter(ClassHealthAlertDto::hasAlert).count();
        return new ClassHealthAlertsResponse(classId, className, rows.size(), alertCount, PRIVACY_ALERT_NOTICE, rows);
    }

    public List<HealthCheckupDto> listCheckups(Long academicYearId, Long classId, Long studentId, UserPrincipal p) {
        if (isHealthStaff(p)) {
            return queryCheckups(academicYearId, classId, studentId);
        }
        Set<Long> personal = access.personalStudents(p);
        if (!personal.isEmpty()) {
            Long targetId = studentId != null ? studentId : resolvePersonalStudentId(null, p);
            if (!personal.contains(targetId)) {
                throw new AppException(HttpStatus.FORBIDDEN, "HEALTH_PRIVACY_FORBIDDEN",
                        "Bạn chỉ được xem lịch sử khám sức khỏe của bản thân hoặc con em mình.");
            }
            return queryCheckups(academicYearId, null, targetId);
        }
        throw new AppException(HttpStatus.FORBIDDEN, "HEALTH_PRIVACY_FORBIDDEN",
                "Hồ sơ khám sức khỏe định kỳ là dữ liệu nhạy cảm, chỉ cán bộ y tế, BGH hoặc chính HS/PH được xem.");
    }

    @Transactional
    public HealthCheckupDto createCheckup(CreateHealthCheckupRequest req, UserPrincipal p) {
        requireHealthStaff(p);
        if (req == null || req.studentId() == null || req.heightCm() == null || req.weightKg() == null) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_HEALTH_DATA",
                    "Cần nhập đầy đủ học sinh, chiều cao và cân nặng cho phiếu khám định kỳ.");
        }
        ensureStudentExists(req.studentId());
        validateMeasurements(req.heightCm(), req.weightKg(), req.visionLeft(), req.visionRight());
        Long yearId = req.academicYearId() != null ? req.academicYearId() : findCurrentAcademicYearId();
        LocalDate checkDate = req.checkupDate() != null ? req.checkupDate() : LocalDate.now(VN_ZONE);
        BigDecimal bmi = computeBmi(req.heightCm(), req.weightKg());
        String bmiCat = computeBmiCategory(bmi);
        boolean myopia = req.hasMyopia() != null ? req.hasMyopia() : inferMyopia(req.visionLeft(), req.visionRight());

        Long id = jdbc.queryForObject("""
                INSERT INTO health_checkups (
                    student_id, academic_year_id, checkup_date, height_cm, weight_kg, bmi, bmi_category,
                    vision_left, vision_right, has_myopia, dental_note, general_note, conclusion, examiner_name, recorded_by
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT (student_id, academic_year_id, checkup_date) DO UPDATE SET
                    height_cm = EXCLUDED.height_cm,
                    weight_kg = EXCLUDED.weight_kg,
                    bmi = EXCLUDED.bmi,
                    bmi_category = EXCLUDED.bmi_category,
                    vision_left = EXCLUDED.vision_left,
                    vision_right = EXCLUDED.vision_right,
                    has_myopia = EXCLUDED.has_myopia,
                    dental_note = EXCLUDED.dental_note,
                    general_note = EXCLUDED.general_note,
                    conclusion = EXCLUDED.conclusion,
                    examiner_name = EXCLUDED.examiner_name,
                    recorded_by = EXCLUDED.recorded_by
                RETURNING id
                """, Long.class,
                req.studentId(), yearId, checkDate, req.heightCm(), req.weightKg(), bmi, bmiCat,
                req.visionLeft(), req.visionRight(), myopia,
                trimToNull(req.dentalNote(), 300), trimToNull(req.generalNote(), 500),
                trimToNull(req.conclusion(), 300), trimToNull(req.examinerName(), 120), p.getId());

        // Đồng bộ chỉ số mới nhất lên student_health_profiles
        jdbc.update("""
                INSERT INTO student_health_profiles (
                    student_id, height_cm, weight_kg, bmi, bmi_category,
                    vision_left, vision_right, has_myopia, updated_by, updated_at, version
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, 0)
                ON CONFLICT (student_id) DO UPDATE SET
                    height_cm = EXCLUDED.height_cm,
                    weight_kg = EXCLUDED.weight_kg,
                    bmi = EXCLUDED.bmi,
                    bmi_category = EXCLUDED.bmi_category,
                    vision_left = COALESCE(EXCLUDED.vision_left, student_health_profiles.vision_left),
                    vision_right = COALESCE(EXCLUDED.vision_right, student_health_profiles.vision_right),
                    has_myopia = EXCLUDED.has_myopia,
                    updated_by = EXCLUDED.updated_by,
                    updated_at = CURRENT_TIMESTAMP,
                    version = student_health_profiles.version + 1
                """, req.studentId(), req.heightCm(), req.weightKg(), bmi, bmiCat,
                req.visionLeft(), req.visionRight(), myopia, p.getId());

        audit.record(p.getId().toString(), "USER", "HEALTH_CHECKUP_RECORDED", "HEALTH_CHECKUP",
                String.valueOf(id), null, null, null, "SUCCESS");
        return queryCheckupById(id);
    }

    public List<MedicalVisitDto> listVisits(LocalDate fromDate, LocalDate toDate, Long classId, Long studentId, String status, UserPrincipal p) {
        if (isHealthStaff(p)) {
            return queryVisits(fromDate, toDate, classId, studentId, status);
        }
        Set<Long> personal = access.personalStudents(p);
        if (!personal.isEmpty()) {
            Long targetId = studentId != null ? studentId : resolvePersonalStudentId(null, p);
            if (!personal.contains(targetId)) {
                throw new AppException(HttpStatus.FORBIDDEN, "HEALTH_PRIVACY_FORBIDDEN",
                        "Bạn chỉ được xem lượt đến phòng y tế của bản thân hoặc con em mình.");
            }
            return queryVisits(fromDate, toDate, null, targetId, status);
        }
        throw new AppException(HttpStatus.FORBIDDEN, "HEALTH_PRIVACY_FORBIDDEN",
                "Sổ phòng y tế là dữ liệu nhạy cảm, chỉ cán bộ y tế, BGH hoặc chính HS/PH được xem.");
    }

    @Transactional
    public MedicalVisitDto createVisit(CreateMedicalVisitRequest req, UserPrincipal p) {
        requireHealthStaff(p);
        if (req == null || req.studentId() == null || !notBlank(req.symptoms()) || !notBlank(req.treatment())) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_HEALTH_DATA",
                    "Cần nhập học sinh, triệu chứng và hướng xử lý ban đầu.");
        }
        ensureStudentExists(req.studentId());
        if (req.temperatureC() != null && (req.temperatureC().compareTo(new BigDecimal("34.0")) < 0
                || req.temperatureC().compareTo(new BigDecimal("43.0")) > 0)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_HEALTH_DATA",
                    "Nhiệt độ cơ thể hợp lệ nằm trong khoảng 34.0 – 43.0°C.");
        }
        boolean sentHome = Boolean.TRUE.equals(req.sentHome());
        boolean notifiedGuardian = Boolean.TRUE.equals(req.notifiedGuardian()) || sentHome;
        String status = notBlank(req.status()) ? req.status().trim().toUpperCase(Locale.ROOT) : (sentHome ? "SENT_HOME" : "TREATED");
        if (!VALID_VISIT_STATUSES.contains(status)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_HEALTH_DATA", "Trạng thái lượt y tế không hợp lệ: " + status);
        }
        Long classId = req.classId() != null ? req.classId() : findCurrentClassId(req.studentId());
        Instant visitTime = req.visitTime() != null ? req.visitTime() : Instant.now();

        Long id = jdbc.queryForObject("""
                INSERT INTO medical_room_visits (
                    student_id, class_id, visit_time, symptoms, temperature_c, treatment, medication_given,
                    notified_guardian, sent_home, follow_up_note, status, handled_by
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                RETURNING id
                """, Long.class,
                req.studentId(), classId, Timestamp.from(visitTime),
                trimToNull(req.symptoms(), 500), req.temperatureC(),
                trimToNull(req.treatment(), 1000), trimToNull(req.medicationGiven(), 300),
                notifiedGuardian, sentHome, trimToNull(req.followUpNote(), 500), status, p.getId());

        MedicalVisitDto dto = queryVisitById(id);
        if (notifiedGuardian || sentHome) {
            String title = sentHome
                    ? "Thông báo phòng y tế: học sinh cần đón về nghỉ ngơi"
                    : "Thông báo lượt chăm sóc tại phòng y tế";
            String body = "Học sinh " + dto.studentName() + " (" + dto.studentCode() + ") đã đến phòng y tế với biểu hiện: "
                    + dto.symptoms() + ". Xử lý: " + dto.treatment()
                    + (sentHome ? " Cán bộ y tế đề nghị phụ huynh liên hệ đón học sinh về nghỉ ngơi." : "");
            notifications.dispatchParentEvent(
                    "MEDICAL_VISIT",
                    "MEDICAL_VISIT:V:" + id + ":S:" + req.studentId(),
                    req.studentId(),
                    title,
                    body,
                    "/portal/y-te");
        }

        audit.record(p.getId().toString(), "USER", "MEDICAL_VISIT_RECORDED", "MEDICAL_ROOM_VISIT",
                String.valueOf(id), null, null, null, "SUCCESS");
        return dto;
    }

    public HealthStatsDto getStats(Long academicYearId, UserPrincipal p) {
        requireHealthStaff(p);
        Long yearId = academicYearId != null ? academicYearId : findCurrentAcademicYearId();
        String yearName = yearId == null ? "" : jdbc.queryForObject(
                "SELECT name FROM academic_years WHERE id = ?", String.class, yearId);

        long totalStudents = countLong("""
                SELECT count(DISTINCT e.student_id)
                FROM enrollments e
                WHERE e.academic_year_id = ? AND e.status = 'STUDYING'
                """, yearId);
        long profilesCount = countLong("""
                SELECT count(*)
                FROM student_health_profiles hp
                JOIN enrollments e ON e.student_id = hp.student_id
                WHERE e.academic_year_id = ? AND e.status = 'STUDYING'
                """, yearId);
        long checkupsCount = countLong(
                "SELECT count(*) FROM health_checkups WHERE academic_year_id = ?", yearId);
        long myopiaCount = countLong("""
                SELECT count(*)
                FROM student_health_profiles hp
                JOIN enrollments e ON e.student_id = hp.student_id
                WHERE e.academic_year_id = ? AND e.status = 'STUDYING' AND hp.has_myopia = TRUE
                """, yearId);
        long alertCount = countLong("""
                SELECT count(*)
                FROM student_health_profiles hp
                JOIN enrollments e ON e.student_id = hp.student_id
                WHERE e.academic_year_id = ? AND e.status = 'STUDYING'
                  AND (nullif(trim(COALESCE(hp.allergies, '')), '') IS NOT NULL
                       OR nullif(trim(COALESCE(hp.chronic_conditions, '')), '') IS NOT NULL
                       OR nullif(trim(COALESCE(hp.special_care_note, '')), '') IS NOT NULL)
                """, yearId);

        LocalDate today = LocalDate.now(VN_ZONE);
        LocalDate soon = today.plusDays(60);
        Map<String, Object> ins = jdbc.queryForMap("""
                SELECT count(*) FILTER (WHERE hp.insurance_card_no IS NOT NULL AND (hp.insurance_valid_to IS NULL OR hp.insurance_valid_to > ?)) AS valid_cnt,
                       count(*) FILTER (WHERE hp.insurance_card_no IS NOT NULL AND hp.insurance_valid_to >= ? AND hp.insurance_valid_to <= ?) AS soon_cnt,
                       count(*) FILTER (WHERE hp.insurance_card_no IS NOT NULL AND hp.insurance_valid_to < ?) AS expired_cnt,
                       count(*) FILTER (WHERE hp.insurance_card_no IS NULL) AS missing_cnt
                FROM enrollments e
                LEFT JOIN student_health_profiles hp ON hp.student_id = e.student_id
                WHERE e.academic_year_id = ? AND e.status = 'STUDYING'
                """, soon, today, soon, today, yearId);

        List<GradeBmiStatDto> bmiByGrade = jdbc.query("""
                SELECT c.grade_level,
                       count(hp.student_id) AS total_checked,
                       count(*) FILTER (WHERE hp.bmi_category = 'UNDERWEIGHT') AS underweight,
                       count(*) FILTER (WHERE hp.bmi_category = 'NORMAL') AS normal,
                       count(*) FILTER (WHERE hp.bmi_category = 'OVERWEIGHT') AS overweight,
                       count(*) FILTER (WHERE hp.bmi_category = 'OBESE') AS obese,
                       count(*) FILTER (WHERE hp.has_myopia = TRUE) AS myopia_cnt
                FROM enrollments e
                JOIN classes c ON c.id = e.class_id
                LEFT JOIN student_health_profiles hp ON hp.student_id = e.student_id
                WHERE e.academic_year_id = ? AND e.status = 'STUDYING'
                GROUP BY c.grade_level
                ORDER BY c.grade_level ASC
                """, (rs, i) -> {
            long tc = rs.getLong("total_checked");
            long myo = rs.getLong("myopia_cnt");
            return new GradeBmiStatDto(
                    rs.getInt("grade_level"),
                    tc,
                    rs.getLong("underweight"),
                    rs.getLong("normal"),
                    rs.getLong("overweight"),
                    rs.getLong("obese"),
                    myo,
                    ratePercent(myo, tc));
        }, yearId);

        List<VisitStatusStatDto> visitsByStatus = jdbc.query("""
                SELECT status, count(*) AS cnt
                FROM medical_room_visits
                GROUP BY status
                ORDER BY status
                """, (rs, i) -> new VisitStatusStatDto(
                rs.getString("status"), visitStatusLabel(rs.getString("status")), rs.getLong("cnt")));

        List<VisitMonthStatDto> visitsByMonth = jdbc.query("""
                SELECT to_char(visit_time AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM') AS ym, count(*) AS cnt
                FROM medical_room_visits
                GROUP BY ym
                ORDER BY ym ASC
                """, (rs, i) -> new VisitMonthStatDto(rs.getString("ym"), rs.getLong("cnt")));

        return new HealthStatsDto(
                yearId, yearName, totalStudents, profilesCount, checkupsCount,
                myopiaCount, ratePercent(myopiaCount, Math.max(profilesCount, 1)),
                alertCount,
                ((Number) ins.get("valid_cnt")).longValue(),
                ((Number) ins.get("soon_cnt")).longValue(),
                ((Number) ins.get("expired_cnt")).longValue(),
                ((Number) ins.get("missing_cnt")).longValue(),
                bmiByGrade, visitsByStatus, visitsByMonth, LEGAL_REF_NOTE);
    }

    private void requireHealthStaff(UserPrincipal p) {
        if (!isHealthStaff(p)) {
            throw new AppException(HttpStatus.FORBIDDEN, "HEALTH_PRIVACY_FORBIDDEN",
                    "Chỉ cán bộ y tế trường học hoặc Ban Giám hiệu mới có quyền truy cập chức năng này.");
        }
    }

    private boolean isHealthStaff(UserPrincipal p) {
        return access.role(p, "y_te") || access.global(p, "principal");
    }

    private void requireDetailReadAccess(Long studentId, UserPrincipal p) {
        if (isHealthStaff(p)) return;
        if (access.personalStudents(p).contains(studentId)) return;
        if (access.role(p, "gv_chunhiem")) {
            throw new AppException(HttpStatus.FORBIDDEN, "HEALTH_PRIVACY_FORBIDDEN",
                    "Hồ sơ sức khỏe chi tiết là dữ liệu nhạy cảm. GVCN chỉ được xem cảnh báo dị ứng/lưu ý lớp tại /api/v1/health/classes/{classId}/alerts.");
        }
        throw new AppException(HttpStatus.FORBIDDEN, "HEALTH_PRIVACY_FORBIDDEN",
                "Bạn không có quyền xem hồ sơ sức khỏe chi tiết của học sinh này.");
    }

    private Long resolvePersonalStudentId(Long requestedStudentId, UserPrincipal p) {
        Set<Long> personal = access.personalStudents(p);
        if (personal.isEmpty()) {
            throw new AppException(HttpStatus.FORBIDDEN, "HEALTH_PRIVACY_FORBIDDEN",
                    "Chỉ học sinh hoặc phụ huynh đã xác minh mới có thể tra cứu hồ sơ sức khỏe cá nhân.");
        }
        if (requestedStudentId != null) {
            if (!personal.contains(requestedStudentId)) {
                throw new AppException(HttpStatus.FORBIDDEN, "HEALTH_PRIVACY_FORBIDDEN",
                        "Bạn không có quyền xem hồ sơ sức khỏe của học sinh được chọn.");
            }
            return requestedStudentId;
        }
        return personal.stream().min(Long::compareTo).orElseThrow();
    }

    private HealthProfileSummaryDto loadSingleProfile(Long studentId) {
        Long curYearId = findCurrentAcademicYearId();
        LocalDate today = LocalDate.now(VN_ZONE);
        List<HealthProfileSummaryDto> rows = jdbc.query("""
                SELECT st.id AS student_id, st.student_code, u.full_name,
                       c.id AS class_id, c.name AS class_name, c.grade_level,
                       hp.blood_type, hp.height_cm, hp.weight_kg, hp.bmi, hp.bmi_category,
                       hp.vision_left, hp.vision_right, COALESCE(hp.has_myopia, FALSE) AS has_myopia,
                       hp.allergies, hp.chronic_conditions, hp.special_care_note,
                       hp.emergency_contact_name, hp.emergency_contact_phone,
                       hp.insurance_card_no, hp.insurance_valid_from, hp.insurance_valid_to, hp.insurance_provider,
                       hp.updated_at, COALESCE(hp.version, 0) AS version
                FROM students st
                JOIN users u ON u.id = st.id
                LEFT JOIN enrollments e ON e.student_id = st.id AND e.academic_year_id = ? AND e.status = 'STUDYING'
                LEFT JOIN classes c ON c.id = e.class_id
                LEFT JOIN student_health_profiles hp ON hp.student_id = st.id
                WHERE st.id = ?
                """, (rs, i) -> mapProfile(rs, today), curYearId, studentId);
        if (rows.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "STUDENT_NOT_FOUND", "Không tìm thấy hồ sơ học sinh.");
        }
        return rows.getFirst();
    }

    private List<HealthCheckupDto> queryCheckups(Long academicYearId, Long classId, Long studentId) {
        StringBuilder where = new StringBuilder(" WHERE 1=1 ");
        MapSqlParameterSource params = new MapSqlParameterSource();
        if (academicYearId != null) {
            where.append(" AND hc.academic_year_id = :yearId ");
            params.addValue("yearId", academicYearId);
        }
        if (classId != null) {
            where.append(" AND e.class_id = :classId ");
            params.addValue("classId", classId);
        }
        if (studentId != null) {
            where.append(" AND hc.student_id = :studentId ");
            params.addValue("studentId", studentId);
        }
        return namedJdbc.query("""
                SELECT hc.id, hc.student_id, st.student_code, u.full_name AS student_name, c.name AS class_name,
                       hc.academic_year_id, ay.name AS year_name, hc.checkup_date,
                       hc.height_cm, hc.weight_kg, hc.bmi, hc.bmi_category,
                       hc.vision_left, hc.vision_right, hc.has_myopia,
                       hc.dental_note, hc.general_note, hc.conclusion, hc.examiner_name, hc.created_at
                FROM health_checkups hc
                JOIN students st ON st.id = hc.student_id
                JOIN users u ON u.id = st.id
                JOIN academic_years ay ON ay.id = hc.academic_year_id
                LEFT JOIN enrollments e ON e.student_id = hc.student_id AND e.academic_year_id = hc.academic_year_id
                LEFT JOIN classes c ON c.id = e.class_id
                """ + where + " ORDER BY hc.checkup_date DESC, hc.id DESC LIMIT 500",
                params, (rs, i) -> mapCheckup(rs));
    }

    private HealthCheckupDto queryCheckupById(Long id) {
        return jdbc.queryForObject("""
                SELECT hc.id, hc.student_id, st.student_code, u.full_name AS student_name, c.name AS class_name,
                       hc.academic_year_id, ay.name AS year_name, hc.checkup_date,
                       hc.height_cm, hc.weight_kg, hc.bmi, hc.bmi_category,
                       hc.vision_left, hc.vision_right, hc.has_myopia,
                       hc.dental_note, hc.general_note, hc.conclusion, hc.examiner_name, hc.created_at
                FROM health_checkups hc
                JOIN students st ON st.id = hc.student_id
                JOIN users u ON u.id = st.id
                JOIN academic_years ay ON ay.id = hc.academic_year_id
                LEFT JOIN enrollments e ON e.student_id = hc.student_id AND e.academic_year_id = hc.academic_year_id
                LEFT JOIN classes c ON c.id = e.class_id
                WHERE hc.id = ?
                """, (rs, i) -> mapCheckup(rs), id);
    }

    private List<MedicalVisitDto> queryVisits(LocalDate fromDate, LocalDate toDate, Long classId, Long studentId, String status) {
        StringBuilder where = new StringBuilder(" WHERE 1=1 ");
        MapSqlParameterSource params = new MapSqlParameterSource();
        if (fromDate != null) {
            where.append(" AND (v.visit_time AT TIME ZONE 'Asia/Ho_Chi_Minh')::date >= :fromDate ");
            params.addValue("fromDate", fromDate);
        }
        if (toDate != null) {
            where.append(" AND (v.visit_time AT TIME ZONE 'Asia/Ho_Chi_Minh')::date <= :toDate ");
            params.addValue("toDate", toDate);
        }
        if (classId != null) {
            where.append(" AND v.class_id = :classId ");
            params.addValue("classId", classId);
        }
        if (studentId != null) {
            where.append(" AND v.student_id = :studentId ");
            params.addValue("studentId", studentId);
        }
        if (status != null && !status.isBlank()) {
            where.append(" AND v.status = :status ");
            params.addValue("status", status.trim().toUpperCase(Locale.ROOT));
        }
        return namedJdbc.query("""
                SELECT v.id, v.student_id, st.student_code, su.full_name AS student_name,
                       v.class_id, c.name AS class_name, v.visit_time, v.symptoms, v.temperature_c,
                       v.treatment, v.medication_given, v.notified_guardian, v.sent_home,
                       v.follow_up_note, v.status, v.handled_by, hu.full_name AS handled_by_name, v.created_at
                FROM medical_room_visits v
                JOIN students st ON st.id = v.student_id
                JOIN users su ON su.id = st.id
                LEFT JOIN classes c ON c.id = v.class_id
                LEFT JOIN users hu ON hu.id = v.handled_by
                """ + where + " ORDER BY v.visit_time DESC, v.id DESC LIMIT 500",
                params, (rs, i) -> mapVisit(rs));
    }

    private MedicalVisitDto queryVisitById(Long id) {
        return jdbc.queryForObject("""
                SELECT v.id, v.student_id, st.student_code, su.full_name AS student_name,
                       v.class_id, c.name AS class_name, v.visit_time, v.symptoms, v.temperature_c,
                       v.treatment, v.medication_given, v.notified_guardian, v.sent_home,
                       v.follow_up_note, v.status, v.handled_by, hu.full_name AS handled_by_name, v.created_at
                FROM medical_room_visits v
                JOIN students st ON st.id = v.student_id
                JOIN users su ON su.id = st.id
                LEFT JOIN classes c ON c.id = v.class_id
                LEFT JOIN users hu ON hu.id = v.handled_by
                WHERE v.id = ?
                """, (rs, i) -> mapVisit(rs), id);
    }

    private void ensureStudentExists(Long studentId) {
        Long cnt = jdbc.queryForObject("SELECT count(*) FROM students WHERE id = ?", Long.class, studentId);
        if (cnt == null || cnt == 0) {
            throw new AppException(HttpStatus.NOT_FOUND, "STUDENT_NOT_FOUND", "Không tìm thấy học sinh.");
        }
    }

    private Long findCurrentAcademicYearId() {
        List<Long> ids = jdbc.queryForList(
                "SELECT id FROM academic_years WHERE is_current = TRUE ORDER BY id DESC LIMIT 1", Long.class);
        if (!ids.isEmpty()) return ids.getFirst();
        ids = jdbc.queryForList("SELECT id FROM academic_years ORDER BY start_date DESC LIMIT 1", Long.class);
        return ids.isEmpty() ? null : ids.getFirst();
    }

    private Long findCurrentClassId(Long studentId) {
        Long yearId = findCurrentAcademicYearId();
        if (yearId == null) return null;
        List<Long> ids = jdbc.queryForList(
                "SELECT class_id FROM enrollments WHERE student_id = ? AND academic_year_id = ? ORDER BY id DESC LIMIT 1",
                Long.class, studentId, yearId);
        return ids.isEmpty() ? null : ids.getFirst();
    }

    private long countLong(String sql, Object... args) {
        Long v = jdbc.queryForObject(sql, Long.class, args);
        return v == null ? 0L : v;
    }

    private static void validateMeasurements(BigDecimal heightCm, BigDecimal weightKg, BigDecimal vLeft, BigDecimal vRight) {
        if (heightCm != null && (heightCm.compareTo(new BigDecimal("80")) < 0 || heightCm.compareTo(new BigDecimal("230")) > 0)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_HEALTH_DATA", "Chiều cao phải nằm trong khoảng 80 – 230 cm.");
        }
        if (weightKg != null && (weightKg.compareTo(new BigDecimal("15")) < 0 || weightKg.compareTo(new BigDecimal("200")) > 0)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_HEALTH_DATA", "Cân nặng phải nằm trong khoảng 15 – 200 kg.");
        }
        if (vLeft != null && (vLeft.compareTo(BigDecimal.ZERO) < 0 || vLeft.compareTo(BigDecimal.TEN) > 0)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_HEALTH_DATA", "Thị lực mắt trái phải nằm trong thang 0 – 10.");
        }
        if (vRight != null && (vRight.compareTo(BigDecimal.ZERO) < 0 || vRight.compareTo(BigDecimal.TEN) > 0)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_HEALTH_DATA", "Thị lực mắt phải phải nằm trong thang 0 – 10.");
        }
    }

    public static BigDecimal computeBmi(BigDecimal heightCm, BigDecimal weightKg) {
        if (heightCm == null || weightKg == null || heightCm.compareTo(BigDecimal.ZERO) <= 0) return null;
        BigDecimal heightM = heightCm.divide(new BigDecimal("100"), 4, RoundingMode.HALF_UP);
        BigDecimal denom = heightM.multiply(heightM);
        return weightKg.divide(denom, 1, RoundingMode.HALF_UP);
    }

    public static String computeBmiCategory(BigDecimal bmi) {
        if (bmi == null) return null;
        if (bmi.compareTo(new BigDecimal("18.5")) < 0) return "UNDERWEIGHT";
        if (bmi.compareTo(new BigDecimal("25.0")) < 0) return "NORMAL";
        if (bmi.compareTo(new BigDecimal("30.0")) < 0) return "OVERWEIGHT";
        return "OBESE";
    }

    private static boolean inferMyopia(BigDecimal vLeft, BigDecimal vRight) {
        BigDecimal threshold = new BigDecimal("7.0");
        return (vLeft != null && vLeft.compareTo(threshold) < 0)
                || (vRight != null && vRight.compareTo(threshold) < 0);
    }

    private static HealthProfileSummaryDto mapProfile(ResultSet rs, LocalDate today) throws SQLException {
        String bmiCat = rs.getString("bmi_category");
        String allergies = rs.getString("allergies");
        String chronic = rs.getString("chronic_conditions");
        String care = rs.getString("special_care_note");
        boolean hasAlert = notBlank(allergies) || notBlank(chronic) || notBlank(care);
        String cardNo = rs.getString("insurance_card_no");
        LocalDate validFrom = toLocalDate(rs.getDate("insurance_valid_from"));
        LocalDate validTo = toLocalDate(rs.getDate("insurance_valid_to"));
        String insStatus = computeInsuranceStatus(cardNo, validTo, today);
        return new HealthProfileSummaryDto(
                rs.getLong("student_id"),
                rs.getString("student_code"),
                rs.getString("full_name"),
                rs.getObject("class_id") == null ? null : rs.getLong("class_id"),
                rs.getString("class_name"),
                rs.getObject("grade_level") == null ? null : rs.getInt("grade_level"),
                rs.getString("blood_type"),
                rs.getBigDecimal("height_cm"),
                rs.getBigDecimal("weight_kg"),
                rs.getBigDecimal("bmi"),
                bmiCat,
                bmiCategoryLabel(bmiCat),
                rs.getBigDecimal("vision_left"),
                rs.getBigDecimal("vision_right"),
                rs.getBoolean("has_myopia"),
                allergies,
                chronic,
                care,
                hasAlert,
                rs.getString("emergency_contact_name"),
                rs.getString("emergency_contact_phone"),
                cardNo,
                validFrom,
                validTo,
                rs.getString("insurance_provider"),
                insStatus,
                insuranceStatusLabel(insStatus),
                toInstant(rs.getTimestamp("updated_at")),
                rs.getLong("version")
        );
    }

    private static HealthCheckupDto mapCheckup(ResultSet rs) throws SQLException {
        String cat = rs.getString("bmi_category");
        return new HealthCheckupDto(
                rs.getLong("id"),
                rs.getLong("student_id"),
                rs.getString("student_code"),
                rs.getString("student_name"),
                rs.getString("class_name"),
                rs.getLong("academic_year_id"),
                rs.getString("year_name"),
                toLocalDate(rs.getDate("checkup_date")),
                rs.getBigDecimal("height_cm"),
                rs.getBigDecimal("weight_kg"),
                rs.getBigDecimal("bmi"),
                cat,
                bmiCategoryLabel(cat),
                rs.getBigDecimal("vision_left"),
                rs.getBigDecimal("vision_right"),
                rs.getBoolean("has_myopia"),
                rs.getString("dental_note"),
                rs.getString("general_note"),
                rs.getString("conclusion"),
                rs.getString("examiner_name"),
                toInstant(rs.getTimestamp("created_at"))
        );
    }

    private static MedicalVisitDto mapVisit(ResultSet rs) throws SQLException {
        String st = rs.getString("status");
        return new MedicalVisitDto(
                rs.getLong("id"),
                rs.getLong("student_id"),
                rs.getString("student_code"),
                rs.getString("student_name"),
                rs.getObject("class_id") == null ? null : rs.getLong("class_id"),
                rs.getString("class_name"),
                toInstant(rs.getTimestamp("visit_time")),
                rs.getString("symptoms"),
                rs.getBigDecimal("temperature_c"),
                rs.getString("treatment"),
                rs.getString("medication_given"),
                rs.getBoolean("notified_guardian"),
                rs.getBoolean("sent_home"),
                rs.getString("follow_up_note"),
                st,
                visitStatusLabel(st),
                rs.getObject("handled_by") == null ? null : rs.getLong("handled_by"),
                rs.getString("handled_by_name"),
                toInstant(rs.getTimestamp("created_at"))
        );
    }

    public static String bmiCategoryLabel(String cat) {
        if (cat == null) return "Chưa đánh giá";
        return switch (cat) {
            case "UNDERWEIGHT" -> "Thiếu cân";
            case "NORMAL" -> "Bình thường";
            case "OVERWEIGHT" -> "Thừa cân";
            case "OBESE" -> "Béo phì";
            default -> cat;
        };
    }

    public static String visitStatusLabel(String st) {
        if (st == null) return "";
        return switch (st) {
            case "TREATED" -> "Đã xử lý tại trường";
            case "SENT_HOME" -> "Cho về nghỉ ngơi";
            case "REFERRED" -> "Chuyển cơ sở y tế";
            case "MONITORING" -> "Đang theo dõi";
            default -> st;
        };
    }

    private static String computeInsuranceStatus(String cardNo, LocalDate validTo, LocalDate today) {
        if (!notBlank(cardNo)) return "MISSING";
        if (validTo != null && validTo.isBefore(today)) return "EXPIRED";
        if (validTo != null && !validTo.isAfter(today.plusDays(60))) return "EXPIRING_SOON";
        return "VALID";
    }

    public static String insuranceStatusLabel(String status) {
        return switch (status) {
            case "VALID" -> "Còn hiệu lực";
            case "EXPIRING_SOON" -> "Sắp hết hạn";
            case "EXPIRED" -> "Hết hạn";
            case "MISSING" -> "Chưa cập nhật";
            default -> status;
        };
    }

    private static double ratePercent(long part, long total) {
        if (total <= 0) return 0.0;
        return Math.round(part * 1000.0 / total) / 10.0;
    }

    private static boolean notBlank(String s) {
        return s != null && !s.trim().isEmpty();
    }

    private static String trimToNull(String s, int maxLen) {
        if (s == null) return null;
        String t = s.trim();
        if (t.isEmpty()) return null;
        return t.length() <= maxLen ? t : t.substring(0, maxLen);
    }

    private static LocalDate toLocalDate(Date d) {
        return d == null ? null : d.toLocalDate();
    }

    private static Instant toInstant(Timestamp ts) {
        return ts == null ? null : ts.toInstant();
    }
}
