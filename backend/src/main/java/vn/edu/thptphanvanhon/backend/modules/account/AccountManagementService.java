package vn.edu.thptphanvanhon.backend.modules.account;

import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.common.PageMeta;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.outbox.OutboxService;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.account.AccountDtos.*;
import vn.edu.thptphanvanhon.backend.modules.account.AccountOnboardingService.IssuedActivation;

import java.math.BigDecimal;
import java.sql.Date;
import java.time.LocalDate;
import java.util.*;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AccountManagementService {

    private final JdbcTemplate jdbc;
    private final PasswordEncoder passwordEncoder;
    private final AcademicAccess access;
    private final AccountOnboardingService onboarding;
    private final AuditService auditService;
    private final OutboxService outboxService;

    public record PagedResult<T>(List<T> items, PageMeta meta) {}

    // =========================================================================
    // 1. Students & Family Accounts (Giáo vụ / BGH)
    // =========================================================================

    public PagedResult<StudentAccountRowDto> listStudents(
            Long academicYearId,
            Long classId,
            Integer gradeLevel,
            String q,
            String activationStatus,
            int page,
            int size,
            UserPrincipal p) {
        access.manage(p);
        if (page < 1 || size < 1 || size > 100) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_PAGINATION", "Phân trang không hợp lệ.");
        }
        Long effYearId = academicYearId != null ? academicYearId : findCurrentAcademicYearId();

        StringBuilder where = new StringBuilder(" WHERE 1=1 ");
        List<Object> params = new ArrayList<>();
        if (effYearId != null) {
            where.append(" AND e.academic_year_id = ? ");
            params.add(effYearId);
        }
        if (classId != null) {
            where.append(" AND e.class_id = ? ");
            params.add(classId);
        }
        if (gradeLevel != null) {
            where.append(" AND c.grade_level = ? ");
            params.add(gradeLevel);
        }
        if (q != null && !q.isBlank()) {
            String like = "%" + q.trim().toLowerCase(Locale.ROOT) + "%";
            String normPhone = PhoneNormalizer.normalize(q);
            where.append("""
                    AND (LOWER(s.student_code) LIKE ?
                         OR LOWER(u.full_name) LIKE ?
                         OR LOWER(u.username) LIKE ?
                         OR EXISTS (SELECT 1 FROM student_family_members fm
                                    WHERE fm.student_id = s.id
                                      AND (LOWER(fm.full_name) LIKE ? OR fm.phone LIKE ?)))
                    """);
            params.add(like);
            params.add(like);
            params.add(like);
            params.add(like);
            params.add("%" + (normPhone != null ? normPhone : q.trim()) + "%");
        }
        if (activationStatus != null && !activationStatus.isBlank() && !"ALL".equalsIgnoreCase(activationStatus)) {
            String st = activationStatus.trim().toUpperCase(Locale.ROOT);
            if ("PENDING_ACTIVATION".equals(st)) {
                where.append(" AND (u.status = 'PENDING_VERIFICATION' OR u.must_change_password = TRUE) ");
            } else if ("ACTIVE".equals(st)) {
                where.append(" AND u.status = 'ACTIVE' AND u.must_change_password = FALSE ");
            } else if ("LOCKED".equals(st)) {
                where.append(" AND u.status IN ('LOCKED', 'DISABLED') ");
            }
        }

        String fromClause = """
                FROM students s
                JOIN users u ON u.id = s.id
                LEFT JOIN enrollments e ON e.student_id = s.id
                    AND e.academic_year_id = COALESCE(?, (SELECT ay.id FROM academic_years ay WHERE ay.is_current = TRUE LIMIT 1))
                LEFT JOIN classes c ON c.id = e.class_id
                """;
        List<Object> countParams = new ArrayList<>();
        countParams.add(effYearId);
        countParams.addAll(params);

        Long totalObj = jdbc.queryForObject("SELECT count(DISTINCT s.id) " + fromClause + where, Long.class, countParams.toArray());
        long total = totalObj == null ? 0L : totalObj;
        int totalPages = total == 0 ? 0 : (int) Math.ceil((double) total / size);

        List<Object> queryParams = new ArrayList<>(countParams);
        queryParams.add(size);
        queryParams.add((page - 1) * size);

        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT s.id AS student_id, s.student_code, u.username AS login_name,
                       u.full_name, s.last_name, s.middle_name, s.first_name,
                       s.date_of_birth, s.gender, s.ethnicity, COALESCE(s.current_address, s.address) AS address,
                       e.academic_year_id, e.class_id, c.name AS class_name,
                       COALESCE(e.status, s.status) AS enrollment_status,
                       u.status AS account_status, u.must_change_password,
                       (SELECT count(*) FROM guardian_student_links gl WHERE gl.student_id = s.id AND gl.status = 'VERIFIED') AS verified_cnt,
                       (SELECT count(*) FROM guardian_student_links gl WHERE gl.student_id = s.id AND gl.status = 'PENDING') AS pending_cnt
                """ + fromClause + where + """
                ORDER BY c.name NULLS LAST, s.first_name NULLS LAST, s.last_name NULLS LAST, s.student_code ASC
                LIMIT ? OFFSET ?
                """, queryParams.toArray());

        List<Long> studentIds = rows.stream().map(r -> ((Number) r.get("student_id")).longValue()).toList();
        Map<Long, List<FamilyMemberRowDto>> familyMap = loadFamilyMembersMap(studentIds);

        List<StudentAccountRowDto> items = rows.stream().map(r -> {
            Long sid = ((Number) r.get("student_id")).longValue();
            String acctStatus = String.valueOf(r.get("account_status"));
            boolean mustChange = Boolean.TRUE.equals(r.get("must_change_password"));
            return new StudentAccountRowDto(
                    sid,
                    str(r.get("student_code")),
                    str(r.get("login_name")),
                    str(r.get("full_name")),
                    str(r.get("last_name")),
                    str(r.get("middle_name")),
                    str(r.get("first_name")),
                    toLocalDate(r.get("date_of_birth")),
                    normalizeGenderDisplay(str(r.get("gender"))),
                    str(r.get("ethnicity")),
                    str(r.get("address")),
                    toLong(r.get("academic_year_id")),
                    toLong(r.get("class_id")),
                    str(r.get("class_name")),
                    str(r.get("enrollment_status")),
                    acctStatus,
                    computeActivationStatus(acctStatus, mustChange),
                    mustChange,
                    familyMap.getOrDefault(sid, List.of()),
                    ((Number) r.get("verified_cnt")).intValue(),
                    ((Number) r.get("pending_cnt")).intValue()
            );
        }).toList();

        return new PagedResult<>(items, new PageMeta(page, size, total, totalPages));
    }

    @Transactional
    public StudentAccountRowDto createStudentWithFamily(UpsertStudentWithFamilyRequest req, UserPrincipal p) {
        access.manage(p);
        validateFamilyPhones(req.father(), req.mother(), req.otherGuardian());

        Long yearId = req.academicYearId() != null ? req.academicYearId() : findCurrentAcademicYearId();
        int enrollYear = resolveAcademicStartYear(yearId);
        if (req.classId() != null) {
            verifyClassBelongsToYear(req.classId(), yearId);
        }

        String studentCode = (req.studentCode() == null || req.studentCode().isBlank())
                ? generateNextStudentCode(enrollYear)
                : req.studentCode().trim().toUpperCase(Locale.ROOT);

        Integer codeExists = jdbc.queryForObject(
                "SELECT count(*) FROM students WHERE LOWER(student_code) = LOWER(?)", Integer.class, studentCode);
        Integer userExists = jdbc.queryForObject(
                "SELECT count(*) FROM users WHERE LOWER(username) = LOWER(?)", Integer.class, studentCode);
        if ((codeExists != null && codeExists > 0) || (userExists != null && userExists > 0)) {
            throw new AppException(HttpStatus.CONFLICT, "DUPLICATE_STUDENT_CODE",
                    "Mã học sinh " + studentCode + " đã tồn tại trên hệ thống.");
        }

        String fullName = joinFullName(req.lastName(), req.middleName(), req.firstName());
        String gender = normalizeGenderForDb(req.gender());
        String ethnicity = (req.ethnicity() == null || req.ethnicity().isBlank()) ? "Kinh" : req.ethnicity().trim();
        String address = blankToNull(req.address());
        String studentEmail = onboarding.chooseUniqueEmail(null, studentCode.toLowerCase(Locale.ROOT) + "@students.invalid");
        String randomPw = passwordEncoder.encode(UUID.randomUUID().toString() + "!Aa1");

        Long studentId = jdbc.queryForObject("""
                INSERT INTO users(username, email, password_hash, full_name, status, must_change_password)
                VALUES (?, ?, ?, ?, 'PENDING_VERIFICATION', TRUE)
                RETURNING id
                """, Long.class, studentCode, studentEmail, randomPw, fullName);

        jdbc.update("""
                INSERT INTO user_role_scopes(user_id, role_id, scope_type, scope_id)
                VALUES (?, 'student', 'SELF', 'self')
                ON CONFLICT (user_id, role_id, scope_type, scope_id) DO NOTHING
                """, studentId);

        jdbc.update("""
                INSERT INTO students(id, student_code, date_of_birth, gender, ethnicity, address, current_address, permanent_address,
                                     enrollment_year, last_name, middle_name, first_name, status)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'STUDYING')
                """, studentId, studentCode, Date.valueOf(req.dateOfBirth()), gender, ethnicity,
                address, address, address, enrollYear,
                req.lastName().trim(), blankToNull(req.middleName()), req.firstName().trim());

        if (req.classId() != null && yearId != null) {
            jdbc.update("""
                    INSERT INTO enrollments(student_id, class_id, academic_year_id, status, enroll_date)
                    VALUES (?, ?, ?, 'STUDYING', CURRENT_DATE)
                    ON CONFLICT (student_id, academic_year_id) DO UPDATE
                    SET class_id = EXCLUDED.class_id, status = 'STUDYING', updated_at = NOW()
                    """, studentId, req.classId(), yearId);
            jdbc.update("""
                    INSERT INTO student_status_history(student_id, from_status, to_status, from_class_id, to_class_id, effective_date, reason, actor_id)
                    VALUES (?, NULL, 'STUDYING', NULL, ?, CURRENT_DATE, 'Tiếp nhận & tạo tài khoản thủ công (M13)', ?)
                    """, studentId, req.classId(), p.getId());
        }

        boolean sendAct = !Boolean.FALSE.equals(req.sendActivation());
        onboarding.issueActivationToken(studentId, "HANDOVER", p.getId(), sendAct);

        syncStudentFamilyAndParents(studentId, req.father(), req.mother(), req.otherGuardian(), p.getId(), sendAct);

        auditService.record(String.valueOf(p.getId()), "USER", "STUDENT_ACCOUNT_CREATED", "STUDENT",
                String.valueOf(studentId), null, null,
                "{\"studentCode\":\"" + studentCode + "\"}", "SUCCESS");
        outboxService.publishEvent("STUDENT_CREATED", "ACADEMIC", String.valueOf(studentId), "{}");

        return loadSingleStudentRow(studentId, yearId);
    }

    @Transactional
    public StudentAccountRowDto updateStudentWithFamily(Long studentId, UpsertStudentWithFamilyRequest req, UserPrincipal p) {
        access.manage(p);
        validateFamilyPhones(req.father(), req.mother(), req.otherGuardian());

        Integer exists = jdbc.queryForObject("SELECT count(*) FROM students WHERE id = ?", Integer.class, studentId);
        if (exists == null || exists == 0) {
            throw new AppException(HttpStatus.NOT_FOUND, "STUDENT_NOT_FOUND", "Không tìm thấy hồ sơ học sinh.");
        }

        String fullName = joinFullName(req.lastName(), req.middleName(), req.firstName());
        String gender = normalizeGenderForDb(req.gender());
        String ethnicity = (req.ethnicity() == null || req.ethnicity().isBlank()) ? "Kinh" : req.ethnicity().trim();
        String address = blankToNull(req.address());

        jdbc.update("UPDATE users SET full_name = ?, updated_at = NOW() WHERE id = ?", fullName, studentId);
        jdbc.update("""
                UPDATE students
                SET date_of_birth = ?, gender = ?, ethnicity = ?,
                    address = ?, current_address = ?, permanent_address = ?,
                    last_name = ?, middle_name = ?, first_name = ?, updated_at = NOW()
                WHERE id = ?
                """, Date.valueOf(req.dateOfBirth()), gender, ethnicity,
                address, address, address,
                req.lastName().trim(), blankToNull(req.middleName()), req.firstName().trim(), studentId);

        Long yearId = req.academicYearId() != null ? req.academicYearId() : findCurrentAcademicYearId();
        if (req.classId() != null && yearId != null) {
            verifyClassBelongsToYear(req.classId(), yearId);
            jdbc.update("""
                    INSERT INTO enrollments(student_id, class_id, academic_year_id, status, enroll_date)
                    VALUES (?, ?, ?, 'STUDYING', CURRENT_DATE)
                    ON CONFLICT (student_id, academic_year_id) DO UPDATE
                    SET class_id = EXCLUDED.class_id, updated_at = NOW()
                    """, studentId, req.classId(), yearId);
        }

        boolean sendAct = !Boolean.FALSE.equals(req.sendActivation());
        syncStudentFamilyAndParents(studentId, req.father(), req.mother(), req.otherGuardian(), p.getId(), sendAct);

        auditService.record(String.valueOf(p.getId()), "USER", "STUDENT_ACCOUNT_UPDATED", "STUDENT",
                String.valueOf(studentId), null, null, null, "SUCCESS");

        return loadSingleStudentRow(studentId, yearId);
    }

    // =========================================================================
    // 2. Guardians & Manual Link Management (Giáo vụ / BGH)
    // =========================================================================

    public PagedResult<GuardianAccountRowDto> listGuardians(
            String q,
            Long classId,
            String activationStatus,
            Boolean onlyMultiChild,
            int page,
            int size,
            UserPrincipal p) {
        access.manage(p);
        if (page < 1 || size < 1 || size > 100) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_PAGINATION", "Phân trang không hợp lệ.");
        }
        StringBuilder where = new StringBuilder(" WHERE 1=1 ");
        List<Object> params = new ArrayList<>();
        if (q != null && !q.isBlank()) {
            String like = "%" + q.trim().toLowerCase(Locale.ROOT) + "%";
            String normPhone = PhoneNormalizer.normalize(q);
            where.append("""
                    AND (LOWER(u.username) LIKE ?
                         OR LOWER(u.full_name) LIKE ?
                         OR LOWER(u.email) LIKE ?
                         OR COALESCE(u.phone, '') LIKE ?
                         OR EXISTS (SELECT 1 FROM guardian_student_links gl
                                    JOIN students st ON st.id = gl.student_id
                                    JOIN users su ON su.id = st.id
                                    WHERE gl.guardian_id = g.id
                                      AND (LOWER(st.student_code) LIKE ? OR LOWER(su.full_name) LIKE ?)))
                    """);
            params.add(like);
            params.add(like);
            params.add(like);
            params.add("%" + (normPhone != null ? normPhone : q.trim()) + "%");
            params.add(like);
            params.add(like);
        }
        if (classId != null) {
            where.append("""
                    AND EXISTS (SELECT 1 FROM guardian_student_links gl
                                JOIN enrollments e ON e.student_id = gl.student_id
                                WHERE gl.guardian_id = g.id AND e.class_id = ? AND e.status = 'STUDYING')
                    """);
            params.add(classId);
        }
        if (activationStatus != null && !activationStatus.isBlank() && !"ALL".equalsIgnoreCase(activationStatus)) {
            String st = activationStatus.trim().toUpperCase(Locale.ROOT);
            if ("PENDING_ACTIVATION".equals(st)) {
                where.append(" AND (u.status = 'PENDING_VERIFICATION' OR u.must_change_password = TRUE) ");
            } else if ("ACTIVE".equals(st)) {
                where.append(" AND u.status = 'ACTIVE' AND u.must_change_password = FALSE ");
            } else if ("LOCKED".equals(st)) {
                where.append(" AND u.status IN ('LOCKED', 'DISABLED') ");
            }
        }
        if (Boolean.TRUE.equals(onlyMultiChild)) {
            where.append(" AND (SELECT count(*) FROM guardian_student_links gl WHERE gl.guardian_id = g.id AND gl.status = 'VERIFIED') >= 2 ");
        }

        String fromClause = " FROM guardians g JOIN users u ON u.id = g.user_id ";
        Long totalObj = jdbc.queryForObject("SELECT count(*) " + fromClause + where, Long.class, params.toArray());
        long total = totalObj == null ? 0L : totalObj;
        int totalPages = total == 0 ? 0 : (int) Math.ceil((double) total / size);

        List<Object> qParams = new ArrayList<>(params);
        qParams.add(size);
        qParams.add((page - 1) * size);

        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT g.id AS guardian_id, u.id AS user_id, u.username AS login_name, u.phone,
                       u.full_name, u.email, g.relationship, g.address,
                       u.status AS account_status, u.must_change_password
                """ + fromClause + where + """
                ORDER BY u.full_name ASC, u.username ASC
                LIMIT ? OFFSET ?
                """, qParams.toArray());

        List<Long> guardianIds = rows.stream().map(r -> ((Number) r.get("guardian_id")).longValue()).toList();
        Map<Long, List<LinkedChildDto>> childrenMap = loadLinkedChildrenMap(guardianIds);

        List<GuardianAccountRowDto> items = rows.stream().map(r -> {
            Long gid = ((Number) r.get("guardian_id")).longValue();
            String acctStatus = String.valueOf(r.get("account_status"));
            boolean mustChange = Boolean.TRUE.equals(r.get("must_change_password"));
            return new GuardianAccountRowDto(
                    ((Number) r.get("user_id")).longValue(),
                    gid,
                    str(r.get("login_name")),
                    str(r.get("phone")),
                    str(r.get("full_name")),
                    str(r.get("email")),
                    str(r.get("relationship")),
                    str(r.get("address")),
                    acctStatus,
                    computeActivationStatus(acctStatus, mustChange),
                    mustChange,
                    childrenMap.getOrDefault(gid, List.of())
            );
        }).toList();

        return new PagedResult<>(items, new PageMeta(page, size, total, totalPages));
    }

    @Transactional
    public GuardianAccountRowDto createGuardian(UpsertGuardianRequest req, UserPrincipal p) {
        access.manage(p);
        String phone = PhoneNormalizer.normalize(req.phone());
        if (!PhoneNormalizer.isValid(phone)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_PHONE",
                    "Số điện thoại phụ huynh phải gồm 10 chữ số bắt đầu bằng số 0.");
        }
        Integer exists = jdbc.queryForObject(
                "SELECT count(*) FROM users WHERE LOWER(username) = LOWER(?) OR phone = ?",
                Integer.class, phone, phone);
        if (exists != null && exists > 0) {
            throw new AppException(HttpStatus.CONFLICT, "DUPLICATE_PHONE",
                    "Số điện thoại " + phone + " đã tồn tại trên hệ thống.");
        }
        String email = onboarding.chooseUniqueEmail(blankToNull(req.email()), phone + "@phuhuynh.thptphanvanhon.edu.vn");
        String rel = AccountOnboardingService.normalizeRelation(req.relationship());
        String pwHash = passwordEncoder.encode(UUID.randomUUID().toString() + "!Aa1");

        Long userId = jdbc.queryForObject("""
                INSERT INTO users(username, email, password_hash, full_name, phone, status, must_change_password)
                VALUES (?, ?, ?, ?, ?, 'PENDING_VERIFICATION', TRUE)
                RETURNING id
                """, Long.class, phone, email, pwHash, req.fullName().trim(), phone);

        jdbc.update("""
                INSERT INTO user_role_scopes(user_id, role_id, scope_type, scope_id)
                VALUES (?, 'guardian', 'GLOBAL', '*')
                ON CONFLICT (user_id, role_id, scope_type, scope_id) DO NOTHING
                """, userId);

        Long guardianId = jdbc.queryForObject("""
                INSERT INTO guardians(user_id, relationship, address)
                VALUES (?, ?, ?)
                RETURNING id
                """, Long.class, userId, rel, blankToNull(req.address()));

        onboarding.ensureNotificationPreference(userId);
        boolean sendAct = !Boolean.FALSE.equals(req.sendActivation());
        onboarding.issueActivationToken(userId, req.email() != null && !req.email().isBlank() ? "EMAIL" : "SMS_SIMULATED", p.getId(), sendAct);

        // Auto-link any studying students whose family record already contains this phone
        List<Long> matchingStudents = jdbc.queryForList(
                "SELECT DISTINCT student_id FROM student_family_members WHERE phone = ?",
                Long.class, phone);
        for (Long sid : matchingStudents) {
            onboarding.upsertGuardianLink(guardianId, sid, rel, "VERIFIED", "AUTO_FAMILY_RECORD", p.getId(),
                    "Tự động liên kết khớp SĐT hồ sơ gia đình khi tạo tài khoản PH");
            jdbc.update("UPDATE student_family_members SET guardian_user_id = ? WHERE student_id = ? AND phone = ?",
                    userId, sid, phone);
        }

        auditService.record(String.valueOf(p.getId()), "USER", "GUARDIAN_ACCOUNT_CREATED", "USER",
                String.valueOf(userId), null, null, "{\"phone\":\"" + phone + "\"}", "SUCCESS");

        return loadSingleGuardianRow(userId);
    }

    @Transactional
    public GuardianAccountRowDto updateGuardian(Long userId, UpsertGuardianRequest req, UserPrincipal p) {
        access.manage(p);
        List<Map<String, Object>> rows = jdbc.queryForList(
                "SELECT g.id AS guardian_id, u.username, u.phone FROM guardians g JOIN users u ON u.id = g.user_id WHERE u.id = ? FOR UPDATE OF u",
                userId);
        if (rows.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "GUARDIAN_NOT_FOUND", "Không tìm thấy tài khoản phụ huynh.");
        }
        String phone = PhoneNormalizer.normalize(req.phone());
        if (!PhoneNormalizer.isValid(phone)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_PHONE",
                    "Số điện thoại phụ huynh phải gồm 10 chữ số bắt đầu bằng số 0.");
        }
        Integer phoneConflict = jdbc.queryForObject(
                "SELECT count(*) FROM users WHERE id <> ? AND (LOWER(username) = LOWER(?) OR phone = ?)",
                Integer.class, userId, phone, phone);
        if (phoneConflict != null && phoneConflict > 0) {
            throw new AppException(HttpStatus.CONFLICT, "DUPLICATE_PHONE",
                    "Số điện thoại " + phone + " đã được sử dụng cho tài khoản khác.");
        }
        String cleanEmail = blankToNull(req.email());
        if (cleanEmail != null) {
            Integer emailConflict = jdbc.queryForObject(
                    "SELECT count(*) FROM users WHERE id <> ? AND LOWER(email) = LOWER(?)",
                    Integer.class, userId, cleanEmail);
            if (emailConflict != null && emailConflict > 0) {
                throw new AppException(HttpStatus.CONFLICT, "DUPLICATE_EMAIL", "Email đã được sử dụng cho tài khoản khác.");
            }
        }
        String oldPhone = str(rows.getFirst().get("phone"));
        String rel = req.relationship() == null || req.relationship().isBlank()
                ? null : AccountOnboardingService.normalizeRelation(req.relationship());

        jdbc.update("""
                UPDATE users
                SET username = ?, phone = ?, full_name = ?,
                    email = COALESCE(?, email), updated_at = NOW()
                WHERE id = ?
                """, phone, phone, req.fullName().trim(), cleanEmail, userId);
        jdbc.update("""
                UPDATE guardians
                SET relationship = COALESCE(?, relationship),
                    address = ?
                WHERE user_id = ?
                """, rel, blankToNull(req.address()), userId);
        if (oldPhone != null && !oldPhone.equals(phone)) {
            jdbc.update("""
                    UPDATE student_family_members
                    SET phone = ?, full_name = ?
                    WHERE guardian_user_id = ?
                    """, phone, req.fullName().trim(), userId);
        }

        auditService.record(String.valueOf(p.getId()), "USER", "GUARDIAN_ACCOUNT_UPDATED", "USER",
                String.valueOf(userId), null, null, "{\"phone\":\"" + phone + "\"}", "SUCCESS");
        return loadSingleGuardianRow(userId);
    }

    @Transactional
    public LinkedChildDto createManualLink(ManualLinkRequest req, UserPrincipal p) {
        access.manage(p);
        List<Map<String, Object>> gRows = jdbc.queryForList(
                "SELECT g.id AS guardian_id, u.full_name, u.phone, u.email FROM guardians g JOIN users u ON u.id = g.user_id WHERE u.id = ?",
                req.guardianUserId());
        if (gRows.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "GUARDIAN_NOT_FOUND", "Không tìm thấy tài khoản phụ huynh.");
        }
        List<Map<String, Object>> sRows = jdbc.queryForList(
                "SELECT s.id, s.student_code, u.full_name FROM students s JOIN users u ON u.id = s.id WHERE s.id = ?",
                req.studentId());
        if (sRows.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "STUDENT_NOT_FOUND", "Không tìm thấy hồ sơ học sinh.");
        }
        Long guardianId = ((Number) gRows.getFirst().get("guardian_id")).longValue();
        String rel = AccountOnboardingService.normalizeRelation(req.relationship());
        String note = (req.note() == null || req.note().isBlank()) ? "Giáo vụ gắn liên kết thủ công" : req.note().trim();

        Long linkId = onboarding.upsertGuardianLink(
                guardianId, req.studentId(), rel, "VERIFIED", "MANUAL_STAFF", p.getId(), note);

        // Keep family record aligned with verified link
        String gPhone = PhoneNormalizer.normalize(str(gRows.getFirst().get("phone")));
        String gName = str(gRows.getFirst().get("full_name"));
        String gEmail = str(gRows.getFirst().get("email"));
        if (gPhone != null) {
            Integer familyMatch = jdbc.queryForObject(
                    "SELECT count(*) FROM student_family_members WHERE student_id = ? AND phone = ?",
                    Integer.class, req.studentId(), gPhone);
            if (familyMatch != null && familyMatch > 0) {
                jdbc.update("UPDATE student_family_members SET guardian_user_id = ? WHERE student_id = ? AND phone = ?",
                        req.guardianUserId(), req.studentId(), gPhone);
            } else {
                String fmRelation = Set.of("FATHER", "MOTHER", "GUARDIAN", "OTHER").contains(rel) ? rel : "GUARDIAN";
                jdbc.update("""
                        INSERT INTO student_family_members(student_id, relation, full_name, phone, email, is_primary_contact, guardian_user_id)
                        VALUES (?, ?, ?, ?, ?, FALSE, ?)
                        """, req.studentId(), fmRelation, gName, gPhone, gEmail, req.guardianUserId());
            }
        }

        auditService.record(String.valueOf(p.getId()), "USER", "GUARDIAN_LINK_CREATED_MANUAL", "GUARDIAN_LINK",
                String.valueOf(linkId), null, null,
                "{\"guardianUserId\":" + req.guardianUserId() + ",\"studentId\":" + req.studentId() + ",\"relationship\":\"" + rel + "\"}",
                "SUCCESS");

        return loadLinkedChildrenMap(List.of(guardianId)).getOrDefault(guardianId, List.of()).stream()
                .filter(c -> c.linkId().equals(linkId))
                .findFirst()
                .orElseThrow();
    }

    @Transactional
    public void removeLink(Long linkId, String reason, UserPrincipal p) {
        access.manage(p);
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT gl.id, gl.student_id, g.user_id AS guardian_user_id, gl.status
                FROM guardian_student_links gl
                JOIN guardians g ON g.id = gl.guardian_id
                WHERE gl.id = ?
                FOR UPDATE OF gl
                """, linkId);
        if (rows.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "LINK_NOT_FOUND", "Không tìm thấy liên kết phụ huynh – học sinh.");
        }
        Long studentId = ((Number) rows.getFirst().get("student_id")).longValue();
        Long guardianUserId = ((Number) rows.getFirst().get("guardian_user_id")).longValue();

        jdbc.update("DELETE FROM guardian_student_links WHERE id = ?", linkId);
        jdbc.update("""
                UPDATE student_family_members
                SET guardian_user_id = NULL
                WHERE student_id = ? AND guardian_user_id = ?
                """, studentId, guardianUserId);

        String cleanReason = (reason == null || reason.isBlank()) ? "Giáo vụ gỡ liên kết" : reason.trim();
        auditService.record(String.valueOf(p.getId()), "USER", "GUARDIAN_LINK_REMOVED", "GUARDIAN_LINK",
                String.valueOf(linkId), null, null,
                "{\"guardianUserId\":" + guardianUserId + ",\"studentId\":" + studentId + ",\"reason\":\"" + cleanReason.replace("\"", "'") + "\"}",
                "SUCCESS");
    }

    @Transactional
    public ResendActivationResponse resendActivation(Long userId, UserPrincipal p) {
        access.manage(p);
        List<Map<String, Object>> rows = jdbc.queryForList(
                "SELECT id, username, full_name, email, status FROM users WHERE id = ? FOR UPDATE", userId);
        if (rows.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "Không tìm thấy tài khoản.");
        }
        Map<String, Object> u = rows.getFirst();
        if ("DISABLED".equalsIgnoreCase(str(u.get("status")))) {
            throw new AppException(HttpStatus.CONFLICT, "ACCOUNT_DISABLED", "Tài khoản đang bị vô hiệu hóa.");
        }
        String email = str(u.get("email"));
        String channel = (email != null && !email.toLowerCase(Locale.ROOT).endsWith(".invalid")) ? "EMAIL" : "SMS_SIMULATED";
        IssuedActivation issued = onboarding.issueActivationToken(userId, channel, p.getId(), true);

        auditService.record(String.valueOf(p.getId()), "USER", "ACTIVATION_LINK_RESENT", "USER",
                String.valueOf(userId), null, null,
                "{\"loginName\":\"" + str(u.get("username")) + "\",\"channel\":\"" + channel + "\"}", "SUCCESS");

        return new ResendActivationResponse(
                userId,
                str(u.get("username")),
                str(u.get("full_name")),
                issued.shortCode(),
                issued.activationUrl(),
                issued.expiresAt(),
                issued.channelsSent()
        );
    }

    // =========================================================================
    // 3. Parent Portal ("Con tôi" & Child Switcher)
    // =========================================================================

    public List<ChildSummaryDto> listVerifiedChildren(UserPrincipal p) {
        if (!access.role(p, "guardian")) {
            AcademicAccess.denied();
        }
        Long curYearId = findCurrentAcademicYearId();
        return jdbc.query("""
                SELECT s.id AS student_id, s.student_code, su.full_name, s.date_of_birth, s.gender,
                       e.academic_year_id, e.class_id, c.name AS class_name, c.grade_level,
                       ht.full_name AS homeroom_teacher_name, gl.relationship
                FROM guardian_student_links gl
                JOIN guardians g ON g.id = gl.guardian_id
                JOIN students s ON s.id = gl.student_id
                JOIN users su ON su.id = s.id
                LEFT JOIN enrollments e ON e.student_id = s.id
                    AND e.academic_year_id = COALESCE(?, (SELECT ay.id FROM academic_years ay WHERE ay.is_current = TRUE LIMIT 1))
                LEFT JOIN classes c ON c.id = e.class_id
                LEFT JOIN users ht ON ht.id = c.homeroom_teacher_id
                WHERE g.user_id = ? AND gl.status = 'VERIFIED'
                ORDER BY c.grade_level DESC NULLS LAST, c.name NULLS LAST, s.student_code ASC
                """, (rs, i) -> new ChildSummaryDto(
                rs.getLong("student_id"),
                rs.getString("student_code"),
                rs.getString("full_name"),
                rs.getDate("date_of_birth") == null ? null : rs.getDate("date_of_birth").toLocalDate(),
                normalizeGenderDisplay(rs.getString("gender")),
                rs.getObject("academic_year_id") == null ? null : rs.getLong("academic_year_id"),
                rs.getObject("class_id") == null ? null : rs.getLong("class_id"),
                rs.getString("class_name"),
                rs.getObject("grade_level") == null ? null : rs.getInt("grade_level"),
                rs.getString("homeroom_teacher_name"),
                rs.getString("relationship")
        ), curYearId, p.getId());
    }

    public ChildOverviewDto getChildOverview(Long studentId, UserPrincipal p) {
        if (!access.role(p, "guardian")) {
            AcademicAccess.denied();
        }
        Set<Long> verifiedChildren = access.personalStudents(p);
        if (!verifiedChildren.contains(studentId)) {
            AcademicAccess.denied();
        }
        ChildSummaryDto child = listVerifiedChildren(p).stream()
                .filter(c -> c.studentId().equals(studentId))
                .findFirst()
                .orElseThrow(() -> new AppException(HttpStatus.FORBIDDEN, "FORBIDDEN_STUDENT_RECORD",
                        "Bạn chỉ được xem thông tin của học sinh đã xác minh liên kết phụ huynh."));

        Map<String, Object> curTerm = jdbc.query("""
                SELECT t.id, t.name, t.academic_year_id
                FROM terms t
                ORDER BY t.is_current DESC, t.start_date DESC
                LIMIT 1
                """, rs -> rs.next()
                ? Map.<String, Object>of("id", rs.getLong("id"), "name", rs.getString("name"), "yearId", rs.getLong("academic_year_id"))
                : Map.of());
        Long termId = curTerm.isEmpty() ? null : ((Number) curTerm.get("id")).longValue();
        String termName = curTerm.isEmpty() ? null : String.valueOf(curTerm.get("name"));
        Long yearId = curTerm.isEmpty() ? child.academicYearId() : ((Number) curTerm.get("yearId")).longValue();

        // 1. Published grades only
        ChildGradesOverviewDto gradesOverview = loadPublishedGradesOverview(studentId, termId, yearId);

        // 2. Attendance counts in current academic year
        ChildAttendanceOverviewDto attOverview = loadAttendanceOverview(studentId, yearId);

        // 3. Upcoming exams (current academic year)
        ChildExamsOverviewDto examsOverview = loadExamsOverview(studentId, yearId);

        // 4. Fees summary (current academic year)
        ChildFeesOverviewDto feesOverview = loadFeesOverview(studentId, yearId);

        // 5. Leave requests summary
        ChildLeavesOverviewDto leavesOverview = loadLeavesOverview(studentId);

        // 6. Unread notifications for parent
        Long unread = jdbc.queryForObject(
                "SELECT count(*) FROM notifications WHERE recipient_id = ? AND read_at IS NULL",
                Long.class, p.getId());

        return new ChildOverviewDto(
                child,
                termId,
                termName,
                gradesOverview,
                attOverview,
                examsOverview,
                feesOverview,
                leavesOverview,
                unread == null ? 0L : unread
        );
    }

    // =========================================================================
    // Helpers
    // =========================================================================

    public String generateNextStudentCode(int enrollYear) {
        String prefix = "HS" + enrollYear;
        List<String> existing = jdbc.queryForList(
                "SELECT student_code FROM students WHERE student_code LIKE ? ORDER BY student_code DESC LIMIT 20",
                String.class, prefix + "%");
        int maxSeq = 0;
        for (String code : existing) {
            String tail = code.substring(prefix.length()).replaceAll("[^0-9]", "");
            if (!tail.isEmpty()) {
                try {
                    maxSeq = Math.max(maxSeq, Integer.parseInt(tail));
                } catch (NumberFormatException ignored) {}
            }
        }
        int next = maxSeq + 1;
        while (true) {
            String candidate = String.format("%s%04d", prefix, next++);
            Integer cnt = jdbc.queryForObject(
                    "SELECT count(*) FROM students WHERE LOWER(student_code) = LOWER(?)", Integer.class, candidate);
            Integer uCnt = jdbc.queryForObject(
                    "SELECT count(*) FROM users WHERE LOWER(username) = LOWER(?)", Integer.class, candidate);
            if ((cnt == null || cnt == 0) && (uCnt == null || uCnt == 0)) {
                return candidate;
            }
        }
    }

    private void syncStudentFamilyAndParents(
            Long studentId,
            FamilyMemberInput father,
            FamilyMemberInput mother,
            FamilyMemberInput otherGuardian,
            Long actorId,
            boolean sendActivation) {
        if (father != null && hasAnyFamilyData(father)) {
            onboarding.upsertFamilyMember(studentId, "FATHER", father.fullName(), father.phone(), father.email(), false);
            onboarding.ensureParentAccountAndLink(studentId, "FATHER", father.fullName(), father.phone(), father.email(), actorId, sendActivation);
        }
        if (mother != null && hasAnyFamilyData(mother)) {
            onboarding.upsertFamilyMember(studentId, "MOTHER", mother.fullName(), mother.phone(), mother.email(), true);
            onboarding.ensureParentAccountAndLink(studentId, "MOTHER", mother.fullName(), mother.phone(), mother.email(), actorId, sendActivation);
        }
        if (otherGuardian != null && hasAnyFamilyData(otherGuardian)) {
            onboarding.upsertFamilyMember(studentId, "GUARDIAN", otherGuardian.fullName(), otherGuardian.phone(), otherGuardian.email(),
                    (mother == null || !hasAnyFamilyData(mother)) && (father == null || !hasAnyFamilyData(father)));
            onboarding.ensureParentAccountAndLink(studentId, "GUARDIAN", otherGuardian.fullName(), otherGuardian.phone(), otherGuardian.email(), actorId, sendActivation);
        }
    }

    private static boolean hasAnyFamilyData(FamilyMemberInput fm) {
        return fm != null && ((fm.fullName() != null && !fm.fullName().isBlank())
                || (fm.phone() != null && !fm.phone().isBlank())
                || (fm.email() != null && !fm.email().isBlank()));
    }

    private static void validateFamilyPhones(FamilyMemberInput father, FamilyMemberInput mother, FamilyMemberInput other) {
        for (FamilyMemberInput fm : List.of(
                father == null ? new FamilyMemberInput(null, null, null) : father,
                mother == null ? new FamilyMemberInput(null, null, null) : mother,
                other == null ? new FamilyMemberInput(null, null, null) : other)) {
            if (fm.phone() != null && !fm.phone().isBlank()) {
                String norm = PhoneNormalizer.normalize(fm.phone());
                if (!PhoneNormalizer.isValid(norm)) {
                    throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_PHONE",
                            "Số điện thoại phụ huynh '" + fm.phone().trim() + "' không hợp lệ (cần 10 chữ số bắt đầu bằng 0).");
                }
            }
        }
    }

    private ChildGradesOverviewDto loadPublishedGradesOverview(Long studentId, Long termId, Long yearId) {
        if (termId == null) {
            return new ChildGradesOverviewDto(0, null, null, null);
        }
        // Only subjects whose gradebook is PUBLISHED for this student's class & term
        List<Map<String, Object>> subjRows = jdbc.queryForList("""
                SELECT str.subject_id, str.avg_score
                FROM subject_term_results str
                JOIN enrollments e ON e.student_id = str.student_id AND e.academic_year_id = ?
                JOIN gradebooks gb ON gb.class_id = e.class_id AND gb.term_id = str.term_id AND gb.subject_id = str.subject_id
                WHERE str.student_id = ? AND str.term_id = ? AND gb.status = 'PUBLISHED'
                """, yearId, studentId, termId);
        int publishedCnt = subjRows.size();
        List<BigDecimal> avgs = subjRows.stream()
                .map(r -> r.get("avg_score"))
                .filter(Objects::nonNull)
                .map(v -> v instanceof BigDecimal bd ? bd : new BigDecimal(String.valueOf(v)))
                .toList();
        BigDecimal mean = avgs.isEmpty() ? null
                : avgs.stream().reduce(BigDecimal.ZERO, BigDecimal::add)
                .divide(BigDecimal.valueOf(avgs.size()), 2, java.math.RoundingMode.HALF_UP);

        List<Map<String, Object>> termRes = jdbc.queryForList("""
                SELECT conduct_result, learning_result
                FROM student_term_results
                WHERE student_id = ? AND term_id = ?
                LIMIT 1
                """, studentId, termId);
        String conduct = termRes.isEmpty() ? null : str(termRes.getFirst().get("conduct_result"));
        String learning = termRes.isEmpty() ? null : str(termRes.getFirst().get("learning_result"));
        return new ChildGradesOverviewDto(publishedCnt, mean, conduct, learning);
    }

    private ChildAttendanceOverviewDto loadAttendanceOverview(Long studentId, Long yearId) {
        Map<String, Long> counts = new HashMap<>();
        jdbc.query("""
                SELECT COALESCE(ar.status, 'UNRECORDED') AS st, count(*) AS cnt
                FROM attendance_records ar
                JOIN attendance_sessions s ON s.id = ar.session_id
                JOIN classes c ON c.id = s.class_id
                WHERE ar.student_id = ? AND (?::bigint IS NULL OR c.academic_year_id = ?::bigint)
                GROUP BY COALESCE(ar.status, 'UNRECORDED')
                """, rs -> {
            counts.put(rs.getString("st"), rs.getLong("cnt"));
        }, studentId, yearId, yearId);
        long present = counts.getOrDefault("PRESENT", 0L);
        long excused = counts.getOrDefault("EXCUSED_ABSENCE", 0L);
        long unexcused = counts.getOrDefault("UNEXCUSED_ABSENCE", 0L);
        long late = counts.getOrDefault("LATE", 0L);
        return new ChildAttendanceOverviewDto(present, excused, unexcused, late, excused + unexcused);
    }

    private ChildExamsOverviewDto loadExamsOverview(Long studentId, Long yearId) {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT sch.exam_date, reg.registration_no
                FROM exam_candidates ec
                JOIN exam_rooms er ON er.id = ec.exam_room_id
                JOIN exam_schedules sch ON sch.id = er.schedule_id
                JOIN exam_sessions es ON es.id = ec.session_id
                LEFT JOIN exam_registrations reg ON reg.session_id = es.id AND reg.student_id = ec.student_id
                WHERE ec.student_id = ?
                  AND (?::bigint IS NULL OR es.academic_year_id = ?::bigint)
                  AND es.status <> 'CANCELLED'
                ORDER BY sch.exam_date ASC
                """, studentId, yearId, yearId);
        if (rows.isEmpty()) {
            return new ChildExamsOverviewDto(0, null, null);
        }
        LocalDate today = LocalDate.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh"));
        int upcoming = 0;
        LocalDate nextDate = null;
        String regNo = null;
        for (Map<String, Object> r : rows) {
            if (regNo == null && r.get("registration_no") != null) {
                regNo = String.valueOf(r.get("registration_no"));
            }
            LocalDate d = toLocalDate(r.get("exam_date"));
            if (d != null && !d.isBefore(today)) {
                upcoming++;
                if (nextDate == null || d.isBefore(nextDate)) {
                    nextDate = d;
                }
            }
        }
        return new ChildExamsOverviewDto(upcoming, nextDate, regNo);
    }

    private ChildFeesOverviewDto loadFeesOverview(Long studentId, Long yearId) {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT COALESCE(sum(payable_amount_vnd), 0) AS payable,
                       COALESCE(sum(paid_amount_vnd), 0) AS paid,
                       count(*) FILTER (WHERE payable_amount_vnd > paid_amount_vnd) AS unpaid_cnt
                FROM fee_invoices
                WHERE student_id = ? AND (?::bigint IS NULL OR academic_year_id = ?::bigint)
                """, studentId, yearId, yearId);
        if (rows.isEmpty()) {
            return new ChildFeesOverviewDto(0L, 0L, 0L, 0);
        }
        Map<String, Object> r = rows.getFirst();
        long payable = ((Number) r.get("payable")).longValue();
        long paid = ((Number) r.get("paid")).longValue();
        int unpaid = ((Number) r.get("unpaid_cnt")).intValue();
        return new ChildFeesOverviewDto(payable, paid, Math.max(0L, payable - paid), unpaid);
    }

    private ChildLeavesOverviewDto loadLeavesOverview(Long studentId) {
        Map<String, Long> counts = new HashMap<>();
        jdbc.query("SELECT status, count(*) AS cnt FROM leave_requests WHERE student_id = ? GROUP BY status", rs -> {
            counts.put(rs.getString("status"), rs.getLong("cnt"));
        }, studentId);
        return new ChildLeavesOverviewDto(
                counts.getOrDefault("PENDING", 0L),
                counts.getOrDefault("APPROVED", 0L),
                counts.getOrDefault("REJECTED", 0L)
        );
    }

    private StudentAccountRowDto loadSingleStudentRow(Long studentId, Long yearId) {
        Long effYearId = yearId != null ? yearId : findCurrentAcademicYearId();
        Map<String, Object> r = jdbc.queryForMap("""
                SELECT s.id AS student_id, s.student_code, u.username AS login_name,
                       u.full_name, s.last_name, s.middle_name, s.first_name,
                       s.date_of_birth, s.gender, s.ethnicity, COALESCE(s.current_address, s.address) AS address,
                       e.academic_year_id, e.class_id, c.name AS class_name,
                       COALESCE(e.status, s.status) AS enrollment_status,
                       u.status AS account_status, u.must_change_password,
                       (SELECT count(*) FROM guardian_student_links gl WHERE gl.student_id = s.id AND gl.status = 'VERIFIED') AS verified_cnt,
                       (SELECT count(*) FROM guardian_student_links gl WHERE gl.student_id = s.id AND gl.status = 'PENDING') AS pending_cnt
                FROM students s
                JOIN users u ON u.id = s.id
                LEFT JOIN enrollments e ON e.student_id = s.id AND e.academic_year_id = ?
                LEFT JOIN classes c ON c.id = e.class_id
                WHERE s.id = ?
                """, effYearId, studentId);
        String acctStatus = str(r.get("account_status"));
        boolean mustChange = Boolean.TRUE.equals(r.get("must_change_password"));
        return new StudentAccountRowDto(
                studentId,
                str(r.get("student_code")),
                str(r.get("login_name")),
                str(r.get("full_name")),
                str(r.get("last_name")),
                str(r.get("middle_name")),
                str(r.get("first_name")),
                toLocalDate(r.get("date_of_birth")),
                normalizeGenderDisplay(str(r.get("gender"))),
                str(r.get("ethnicity")),
                str(r.get("address")),
                toLong(r.get("academic_year_id")),
                toLong(r.get("class_id")),
                str(r.get("class_name")),
                str(r.get("enrollment_status")),
                acctStatus,
                computeActivationStatus(acctStatus, mustChange),
                mustChange,
                loadFamilyMembersMap(List.of(studentId)).getOrDefault(studentId, List.of()),
                ((Number) r.get("verified_cnt")).intValue(),
                ((Number) r.get("pending_cnt")).intValue()
        );
    }

    private GuardianAccountRowDto loadSingleGuardianRow(Long userId) {
        Map<String, Object> r = jdbc.queryForMap("""
                SELECT g.id AS guardian_id, u.id AS user_id, u.username AS login_name, u.phone,
                       u.full_name, u.email, g.relationship, g.address,
                       u.status AS account_status, u.must_change_password
                FROM guardians g
                JOIN users u ON u.id = g.user_id
                WHERE u.id = ?
                """, userId);
        Long gid = ((Number) r.get("guardian_id")).longValue();
        String acctStatus = str(r.get("account_status"));
        boolean mustChange = Boolean.TRUE.equals(r.get("must_change_password"));
        return new GuardianAccountRowDto(
                userId,
                gid,
                str(r.get("login_name")),
                str(r.get("phone")),
                str(r.get("full_name")),
                str(r.get("email")),
                str(r.get("relationship")),
                str(r.get("address")),
                acctStatus,
                computeActivationStatus(acctStatus, mustChange),
                mustChange,
                loadLinkedChildrenMap(List.of(gid)).getOrDefault(gid, List.of())
        );
    }

    private Map<Long, List<FamilyMemberRowDto>> loadFamilyMembersMap(List<Long> studentIds) {
        if (studentIds.isEmpty()) return Map.of();
        String placeholders = String.join(",", Collections.nCopies(studentIds.size(), "?"));
        Map<Long, List<FamilyMemberRowDto>> map = new HashMap<>();
        jdbc.query("""
                SELECT fm.id, fm.student_id, fm.relation, fm.full_name, fm.phone, fm.email,
                       fm.is_primary_contact, fm.guardian_user_id, gu.username AS guardian_login
                FROM student_family_members fm
                LEFT JOIN users gu ON gu.id = fm.guardian_user_id
                WHERE fm.student_id IN (""" + placeholders + ") ORDER BY fm.is_primary_contact DESC, fm.id ASC",
                rs -> {
                    Long sid = rs.getLong("student_id");
                    map.computeIfAbsent(sid, k -> new ArrayList<>()).add(new FamilyMemberRowDto(
                            rs.getLong("id"),
                            rs.getString("relation"),
                            rs.getString("full_name"),
                            rs.getString("phone"),
                            rs.getString("email"),
                            rs.getBoolean("is_primary_contact"),
                            rs.getObject("guardian_user_id") == null ? null : rs.getLong("guardian_user_id"),
                            rs.getString("guardian_login")
                    ));
                }, studentIds.toArray());
        return map;
    }

    private Map<Long, List<LinkedChildDto>> loadLinkedChildrenMap(List<Long> guardianIds) {
        if (guardianIds.isEmpty()) return Map.of();
        String placeholders = String.join(",", Collections.nCopies(guardianIds.size(), "?"));
        Long curYearId = findCurrentAcademicYearId();
        Map<Long, List<LinkedChildDto>> map = new HashMap<>();
        List<Object> args = new ArrayList<>();
        args.add(curYearId);
        args.addAll(guardianIds);
        jdbc.query("""
                SELECT gl.id AS link_id, gl.guardian_id, s.id AS student_id, s.student_code, su.full_name AS student_name,
                       e.class_id, c.name AS class_name, gl.relationship, gl.status, gl.source
                FROM guardian_student_links gl
                JOIN students s ON s.id = gl.student_id
                JOIN users su ON su.id = s.id
                LEFT JOIN enrollments e ON e.student_id = s.id
                    AND e.academic_year_id = COALESCE(?, (SELECT ay.id FROM academic_years ay WHERE ay.is_current = TRUE LIMIT 1))
                LEFT JOIN classes c ON c.id = e.class_id
                WHERE gl.guardian_id IN (""" + placeholders + ") ORDER BY gl.status DESC, s.student_code ASC",
                rs -> {
                    Long gid = rs.getLong("guardian_id");
                    map.computeIfAbsent(gid, k -> new ArrayList<>()).add(new LinkedChildDto(
                            rs.getLong("link_id"),
                            rs.getLong("student_id"),
                            rs.getString("student_code"),
                            rs.getString("student_name"),
                            rs.getObject("class_id") == null ? null : rs.getLong("class_id"),
                            rs.getString("class_name"),
                            rs.getString("relationship"),
                            rs.getString("status"),
                            rs.getString("source")
                    ));
                }, args.toArray());
        return map;
    }

    private Long findCurrentAcademicYearId() {
        List<Long> ids = jdbc.queryForList(
                "SELECT id FROM academic_years ORDER BY is_current DESC, start_date DESC LIMIT 1", Long.class);
        return ids.isEmpty() ? null : ids.getFirst();
    }

    private int resolveAcademicStartYear(Long yearId) {
        if (yearId == null) return LocalDate.now().getYear();
        List<Integer> yrs = jdbc.queryForList(
                "SELECT extract(year FROM start_date)::int FROM academic_years WHERE id = ?", Integer.class, yearId);
        return yrs.isEmpty() ? LocalDate.now().getYear() : yrs.getFirst();
    }

    private void verifyClassBelongsToYear(Long classId, Long yearId) {
        List<Long> yr = jdbc.queryForList("SELECT academic_year_id FROM classes WHERE id = ?", Long.class, classId);
        if (yr.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "CLASS_NOT_FOUND", "Không tìm thấy lớp học.");
        }
        if (yearId != null && !yearId.equals(yr.getFirst())) {
            throw new AppException(HttpStatus.BAD_REQUEST, "CLASS_YEAR_MISMATCH", "Lớp không thuộc năm học đã chọn.");
        }
    }

    public static String joinFullName(String last, String middle, String first) {
        List<String> parts = new ArrayList<>();
        if (last != null && !last.isBlank()) parts.add(last.trim());
        if (middle != null && !middle.isBlank()) parts.add(middle.trim());
        if (first != null && !first.isBlank()) parts.add(first.trim());
        return String.join(" ", parts);
    }

    public static String normalizeGenderForDb(String raw) {
        if (raw == null) return "NAM";
        String up = raw.trim().toUpperCase(Locale.ROOT);
        if (up.equals("NU") || up.equals("NỮ") || up.equals("FEMALE")) return "NU";
        return "NAM";
    }

    public static String normalizeGenderDisplay(String raw) {
        if (raw == null) return "NAM";
        String up = raw.trim().toUpperCase(Locale.ROOT);
        if (up.equals("FEMALE") || up.equals("NU") || up.equals("NỮ")) return "NU";
        return "NAM";
    }

    public static String computeActivationStatus(String accountStatus, boolean mustChangePassword) {
        if ("LOCKED".equalsIgnoreCase(accountStatus) || "DISABLED".equalsIgnoreCase(accountStatus)) {
            return "LOCKED";
        }
        if ("PENDING_VERIFICATION".equalsIgnoreCase(accountStatus) || mustChangePassword) {
            return "PENDING_ACTIVATION";
        }
        return "ACTIVE";
    }

    private static String blankToNull(String s) {
        return (s == null || s.isBlank()) ? null : s.trim();
    }

    private static String str(Object o) {
        return o == null ? null : String.valueOf(o);
    }

    private static Long toLong(Object o) {
        return o instanceof Number n ? n.longValue() : null;
    }

    private static LocalDate toLocalDate(Object o) {
        if (o instanceof LocalDate ld) return ld;
        if (o instanceof Date d) return d.toLocalDate();
        return null;
    }
}
