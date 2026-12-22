package vn.edu.thptphanvanhon.backend.modules.account;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.outbox.OutboxService;
import vn.edu.thptphanvanhon.backend.core.security.PublicRateLimiter;
import vn.edu.thptphanvanhon.backend.modules.account.AccountDtos.*;
import vn.edu.thptphanvanhon.backend.modules.auth.service.AuthService;
import vn.edu.thptphanvanhon.backend.modules.notification.service.MailQueue;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.sql.Date;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;

@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AccountOnboardingService {

    private static final String CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();
    private static final Duration ACTIVATION_TTL = Duration.ofDays(7);
    private static final Duration OTP_TTL = Duration.ofMinutes(5);
    private static final int MAX_OTP_ATTEMPTS = 5;

    private final JdbcTemplate jdbc;
    private final PasswordEncoder passwordEncoder;
    private final MailQueue mailQueue;
    private final AuditService auditService;
    private final OutboxService outboxService;
    private final PublicRateLimiter rateLimiter;
    private final Environment environment;
    private final jakarta.persistence.EntityManager entityManager;

    @Value("${app.public-base-url:http://127.0.0.1:5173}")
    private String publicBaseUrl;

    public record IssuedActivation(String shortCode, String activationUrl, Instant expiresAt, List<String> channelsSent) {}

    public record ParentLinkOutcome(Long parentUserId, Long guardianId, boolean parentCreated, boolean linkCreated) {}

    // =========================================================================
    // 1. Account Activation (one-time code/link, never plain-text password)
    // =========================================================================

    public ActivationInfoDto getActivationInfo(String rawCode) {
        if (rawCode == null || rawCode.isBlank()) {
            return new ActivationInfoDto(false, null, null, null, null);
        }
        String trimmed = rawCode.trim();
        String tokenHash = AuthService.hashSha256(trimmed);
        String upper = trimmed.toUpperCase(Locale.ROOT);

        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT t.id, t.expires_at, t.used_at, u.id AS user_id, u.username, u.full_name, u.status,
                       EXISTS (SELECT 1 FROM students s WHERE s.id = u.id) AS is_student,
                       EXISTS (SELECT 1 FROM guardians g WHERE g.user_id = u.id) AS is_guardian
                FROM account_activation_tokens t
                JOIN users u ON u.id = t.user_id
                WHERE (t.token_hash = ? OR (t.short_code IS NOT NULL AND upper(t.short_code) = ?))
                  AND t.used_at IS NULL
                  AND t.expires_at > NOW()
                ORDER BY t.id DESC
                LIMIT 1
                """, tokenHash, upper);
        if (rows.isEmpty()) {
            return new ActivationInfoDto(false, null, null, null, null);
        }
        Map<String, Object> row = rows.getFirst();
        if ("DISABLED".equalsIgnoreCase(String.valueOf(row.get("status")))) {
            return new ActivationInfoDto(false, null, null, null, null);
        }
        boolean isStudent = Boolean.TRUE.equals(row.get("is_student"));
        boolean isGuardian = Boolean.TRUE.equals(row.get("is_guardian"));
        String roleLabel = isStudent ? "Học sinh" : (isGuardian ? "Phụ huynh" : "Tài khoản nội bộ");
        Instant expiresAt = ((Timestamp) row.get("expires_at")).toInstant();
        return new ActivationInfoDto(
                true,
                String.valueOf(row.get("username")),
                String.valueOf(row.get("full_name")),
                roleLabel,
                expiresAt
        );
    }

    @Transactional
    public ActivateAccountResponse activate(ActivateAccountRequest request, String clientIp) {
        rateLimiter.check("M13_ACTIVATE", clientIp, 20, 300);
        String trimmed = request.code().trim();
        String tokenHash = AuthService.hashSha256(trimmed);
        String upper = trimmed.toUpperCase(Locale.ROOT);

        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT t.id AS token_id, t.user_id, u.username, u.status
                FROM account_activation_tokens t
                JOIN users u ON u.id = t.user_id
                WHERE (t.token_hash = ? OR (t.short_code IS NOT NULL AND upper(t.short_code) = ?))
                  AND t.used_at IS NULL
                  AND t.expires_at > NOW()
                ORDER BY t.id DESC
                LIMIT 1
                FOR UPDATE OF t, u
                """, tokenHash, upper);

        if (rows.isEmpty()) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_ACTIVATION_CODE",
                    "Mã hoặc liên kết kích hoạt không hợp lệ, đã được sử dụng hoặc đã hết hạn.");
        }
        Map<String, Object> row = rows.getFirst();
        String status = String.valueOf(row.get("status"));
        if ("DISABLED".equalsIgnoreCase(status)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_ACTIVATION_CODE",
                    "Tài khoản đang bị vô hiệu hóa, vui lòng liên hệ Văn phòng nhà trường.");
        }

        Long tokenId = ((Number) row.get("token_id")).longValue();
        Long userId = ((Number) row.get("user_id")).longValue();
        String username = String.valueOf(row.get("username"));

        jdbc.update("""
                UPDATE account_activation_tokens
                SET used_at = NOW(), short_code = NULL
                WHERE id = ?
                """, tokenId);
        // Invalidate any other outstanding activation codes for this user
        jdbc.update("""
                UPDATE account_activation_tokens
                SET used_at = COALESCE(used_at, NOW()), short_code = NULL
                WHERE user_id = ? AND id <> ? AND used_at IS NULL
                """, userId, tokenId);

        jdbc.update("""
                UPDATE users
                SET password_hash = ?,
                    status = 'ACTIVE',
                    must_change_password = FALSE,
                    failed_login_attempts = 0,
                    locked_until = NULL,
                    security_version = security_version + 1,
                    updated_at = NOW()
                WHERE id = ?
                """, passwordEncoder.encode(request.newPassword()), userId);

        auditService.record(String.valueOf(userId), "USER", "ACCOUNT_ACTIVATED", "USER",
                String.valueOf(userId), clientIp, null, "{\"loginName\":\"" + escapeJson(username) + "\"}", "SUCCESS");
        outboxService.publishEvent("ACCOUNT_ACTIVATED", "USER", String.valueOf(userId), "{\"userId\":" + userId + "}");
        entityManager.flush();
        entityManager.clear();

        return new ActivateAccountResponse(true, username);
    }

    // =========================================================================
    // 2. Parent Self-Registration with Simulated OTP + Student Code + Child DOB
    // =========================================================================

    @Transactional
    public ParentOtpResponse requestParentOtp(ParentOtpRequest request, String clientIp) {
        rateLimiter.check("M13_PARENT_OTP_REQ", clientIp, 15, 300);
        String phone = PhoneNormalizer.normalize(request.phone());
        if (!PhoneNormalizer.isValid(phone)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_PHONE",
                    "Số điện thoại phải gồm 10 chữ số bắt đầu bằng số 0 (ví dụ: 0900123456).");
        }
        rateLimiter.check("M13_PARENT_OTP_PHONE:" + phone, phone, 5, 300);

        String otp = String.format("%06d", SECURE_RANDOM.nextInt(1_000_000));
        String otpHash = AuthService.hashSha256(phone + ":" + otp);
        Instant expiresAt = Instant.now().plus(OTP_TTL);
        boolean exposeSimulated = isSimulatedOtpAllowed();

        jdbc.update("""
                INSERT INTO parent_registration_otps(phone, otp_hash, simulated_code, attempts, expires_at)
                VALUES (?, ?, ?, 0, ?)
                """, phone, otpHash, exposeSimulated ? otp : null, Timestamp.from(expiresAt));

        auditService.record("ANONYMOUS", "ANONYMOUS", "PARENT_OTP_REQUESTED", "PARENT_OTP",
                phone, clientIp, null, "{\"channel\":\"SMS_SIMULATED\"}", "SUCCESS");

        return new ParentOtpResponse(
                phone,
                (int) OTP_TTL.toSeconds(),
                true,
                exposeSimulated ? otp : null,
                "Mã OTP mô phỏng dùng để kiểm thử trên môi trường nội bộ (không gửi SMS thật)."
        );
    }

    @Transactional(noRollbackFor = AppException.class)
    public ParentRegisterVerifyResponse verifyParentRegistration(ParentRegisterVerifyRequest request, String clientIp) {
        rateLimiter.check("M13_PARENT_OTP_VERIFY", clientIp, 20, 300);
        String phone = PhoneNormalizer.normalize(request.phone());
        if (!PhoneNormalizer.isValid(phone)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_PHONE",
                    "Số điện thoại phải gồm 10 chữ số bắt đầu bằng số 0.");
        }

        // 1. Validate latest unverified OTP for this phone
        List<Map<String, Object>> otpRows = jdbc.queryForList("""
                SELECT id, otp_hash, attempts, expires_at
                FROM parent_registration_otps
                WHERE phone = ? AND verified_at IS NULL
                ORDER BY id DESC
                LIMIT 1
                FOR UPDATE
                """, phone);
        if (otpRows.isEmpty()) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_OTP",
                    "Mã OTP không hợp lệ hoặc đã hết hạn. Vui lòng yêu cầu gửi lại mã mới.");
        }
        Map<String, Object> otpRow = otpRows.getFirst();
        Long otpId = ((Number) otpRow.get("id")).longValue();
        int attempts = ((Number) otpRow.get("attempts")).intValue();
        Instant expiresAt = ((Timestamp) otpRow.get("expires_at")).toInstant();
        if (Instant.now().isAfter(expiresAt) || attempts >= MAX_OTP_ATTEMPTS) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_OTP",
                    "Mã OTP đã hết hạn hoặc vượt quá số lần thử. Vui lòng yêu cầu mã mới.");
        }
        String expectedHash = String.valueOf(otpRow.get("otp_hash"));
        String actualHash = AuthService.hashSha256(phone + ":" + request.otp().trim());
        if (!expectedHash.equals(actualHash)) {
            jdbc.update("UPDATE parent_registration_otps SET attempts = attempts + 1 WHERE id = ?", otpId);
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_OTP",
                    "Mã OTP không chính xác. Vui lòng kiểm tra lại.");
        }

        // 2. Match student by student_code + date_of_birth (uniform error to prevent enumeration)
        String code = request.studentCode().trim();
        List<Map<String, Object>> studentRows = jdbc.queryForList("""
                SELECT s.id, s.student_code, s.date_of_birth, u.full_name
                FROM students s
                JOIN users u ON u.id = s.id
                WHERE LOWER(s.student_code) = LOWER(?) AND s.date_of_birth = ?
                LIMIT 1
                """, code, Date.valueOf(request.studentDateOfBirth()));
        if (studentRows.isEmpty()) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_STUDENT_VERIFICATION",
                    "Thông tin mã học sinh và ngày sinh không khớp hồ sơ nhà trường.");
        }
        Long studentId = ((Number) studentRows.getFirst().get("id")).longValue();

        // 3. Ensure phone is not already an active account
        List<Map<String, Object>> existingUsers = jdbc.queryForList("""
                SELECT id, status FROM users
                WHERE LOWER(username) = LOWER(?) OR phone = ?
                ORDER BY id ASC
                LIMIT 1
                FOR UPDATE
                """, phone, phone);

        Long parentUserId;
        Long guardianId;
        if (!existingUsers.isEmpty()) {
            Map<String, Object> eu = existingUsers.getFirst();
            String existingStatus = String.valueOf(eu.get("status"));
            if ("ACTIVE".equalsIgnoreCase(existingStatus) || "LOCKED".equalsIgnoreCase(existingStatus)) {
                throw new AppException(HttpStatus.CONFLICT, "PHONE_ALREADY_REGISTERED",
                        "Số điện thoại này đã có tài khoản. Vui lòng đăng nhập hoặc dùng chức năng quên mật khẩu.");
            }
            if ("DISABLED".equalsIgnoreCase(existingStatus)) {
                throw new AppException(HttpStatus.CONFLICT, "ACCOUNT_DISABLED",
                        "Tài khoản gắn với số điện thoại này đang bị khóa. Vui lòng liên hệ Văn phòng nhà trường.");
            }
            // Pre-created unactivated account: activate it now with the parent's chosen password!
            parentUserId = ((Number) eu.get("id")).longValue();
            jdbc.update("""
                    UPDATE users
                    SET full_name = ?,
                        password_hash = ?,
                        status = 'ACTIVE',
                        must_change_password = FALSE,
                        security_version = security_version + 1,
                        updated_at = NOW()
                    WHERE id = ?
                    """, request.fullName().trim(), passwordEncoder.encode(request.password()), parentUserId);
            jdbc.update("""
                    UPDATE account_activation_tokens
                    SET used_at = COALESCE(used_at, NOW()), short_code = NULL
                    WHERE user_id = ? AND used_at IS NULL
                    """, parentUserId);
            guardianId = ensureGuardianProfile(parentUserId, request.relationship());
        } else {
            String effectiveEmail = (request.email() == null || request.email().isBlank())
                    ? phone + "@phuhuynh.thptphanvanhon.edu.vn"
                    : request.email().trim().toLowerCase(Locale.ROOT);
            Integer emailExists = jdbc.queryForObject(
                    "SELECT count(*) FROM users WHERE LOWER(email) = LOWER(?)", Integer.class, effectiveEmail);
            if (emailExists != null && emailExists > 0) {
                throw new AppException(HttpStatus.CONFLICT, "DUPLICATE_EMAIL",
                        "Địa chỉ email đã được sử dụng cho tài khoản khác.");
            }
            parentUserId = jdbc.queryForObject("""
                    INSERT INTO users(username, email, password_hash, full_name, phone, status, must_change_password)
                    VALUES (?, ?, ?, ?, ?, 'ACTIVE', FALSE)
                    RETURNING id
                    """, Long.class, phone, effectiveEmail, passwordEncoder.encode(request.password()),
                    request.fullName().trim(), phone);
            jdbc.update("""
                    INSERT INTO user_role_scopes(user_id, role_id, scope_type, scope_id)
                    VALUES (?, 'guardian', 'GLOBAL', '*')
                    ON CONFLICT (user_id, role_id, scope_type, scope_id) DO NOTHING
                    """, parentUserId);
            guardianId = ensureGuardianProfile(parentUserId, request.relationship());
            ensureNotificationPreference(parentUserId);
        }

        // Mark OTP verified
        jdbc.update("UPDATE parent_registration_otps SET verified_at = NOW() WHERE id = ?", otpId);

        // 4. Check whether phone already appears in student_family_members for this student
        boolean inFamilyRecord = isPhoneInFamilyRecord(studentId, phone);
        String linkStatus = inFamilyRecord ? "VERIFIED" : "PENDING";
        String source = inFamilyRecord ? "AUTO_FAMILY_RECORD" : "PHONE_REGISTRATION";

        Long linkId = upsertGuardianLink(guardianId, studentId, request.relationship(), linkStatus, source,
                inFamilyRecord ? null : null,
                inFamilyRecord ? "Tự động xác minh khớp SĐT trong hồ sơ gia đình" : null);

        if (inFamilyRecord) {
            jdbc.update("""
                    UPDATE student_family_members
                    SET guardian_user_id = ?
                    WHERE student_id = ? AND phone = ?
                    """, parentUserId, studentId, phone);
        }

        auditService.record(String.valueOf(parentUserId), "USER", "PARENT_REGISTERED_PHONE", "USER",
                String.valueOf(parentUserId), clientIp, null,
                "{\"phone\":\"" + phone + "\",\"studentId\":" + studentId + ",\"linkStatus\":\"" + linkStatus + "\"}",
                "SUCCESS");
        auditService.record(String.valueOf(parentUserId), "USER",
                inFamilyRecord ? "GUARDIAN_LINK_AUTO_VERIFIED" : "GUARDIAN_LINK_REQUESTED",
                "GUARDIAN_LINK", String.valueOf(linkId), clientIp, null,
                "{\"studentId\":" + studentId + ",\"source\":\"" + source + "\"}", "SUCCESS");
        outboxService.publishEvent("PARENT_REGISTERED_PHONE", "USER", String.valueOf(parentUserId),
                "{\"userId\":" + parentUserId + ",\"linkId\":" + linkId + "}");
        entityManager.flush();
        entityManager.clear();

        String msg = inFamilyRecord
                ? "Đăng ký và liên kết hồ sơ con thành công (khớp số điện thoại trong hồ sơ gia đình). Bạn có thể đăng nhập ngay."
                : "Đăng ký thành công. Yêu cầu liên kết con đã gửi tới giáo viên chủ nhiệm để xác nhận.";

        return new ParentRegisterVerifyResponse(parentUserId, phone, linkId, linkStatus, inFamilyRecord, msg);
    }

    // =========================================================================
    // 3. Shared Pre-Creation & Auto-Link Helpers (Manual, Excel Import, M10 Admission)
    // =========================================================================

    @Transactional
    public ParentLinkOutcome ensureParentAccountAndLink(
            Long studentId,
            String relation,
            String fullName,
            String rawPhone,
            String rawEmail,
            Long actorId,
            boolean sendActivation) {

        String phone = PhoneNormalizer.normalize(rawPhone);
        if (!PhoneNormalizer.isValid(phone)) {
            return new ParentLinkOutcome(null, null, false, false);
        }
        String cleanRelation = normalizeRelation(relation);
        String cleanName = (fullName == null || fullName.isBlank()) ? ("Phụ huynh (" + phone + ")") : fullName.trim();
        String cleanEmail = (rawEmail == null || rawEmail.isBlank()) ? null : rawEmail.trim().toLowerCase(Locale.ROOT);

        // Look up existing parent account by normalized phone (siblings share 1 account!)
        List<Map<String, Object>> existing = jdbc.queryForList("""
                SELECT u.id, u.email, u.status
                FROM users u
                WHERE LOWER(u.username) = LOWER(?)
                   OR (u.phone = ? AND EXISTS (SELECT 1 FROM guardians g WHERE g.user_id = u.id))
                ORDER BY u.id ASC
                LIMIT 1
                FOR UPDATE
                """, phone, phone);

        Long parentUserId;
        boolean parentCreated = false;
        if (!existing.isEmpty()) {
            parentUserId = ((Number) existing.getFirst().get("id")).longValue();
        } else {
            String effectiveEmail = chooseUniqueEmail(cleanEmail, phone + "@phuhuynh.thptphanvanhon.edu.vn");
            String randomPwHash = passwordEncoder.encode(UUID.randomUUID().toString() + "!Aa1");
            parentUserId = jdbc.queryForObject("""
                    INSERT INTO users(username, email, password_hash, full_name, phone, status, must_change_password)
                    VALUES (?, ?, ?, ?, ?, 'PENDING_VERIFICATION', TRUE)
                    RETURNING id
                    """, Long.class, phone, effectiveEmail, randomPwHash, cleanName, phone);
            jdbc.update("""
                    INSERT INTO user_role_scopes(user_id, role_id, scope_type, scope_id)
                    VALUES (?, 'guardian', 'GLOBAL', '*')
                    ON CONFLICT (user_id, role_id, scope_type, scope_id) DO NOTHING
                    """, parentUserId);
            ensureNotificationPreference(parentUserId);
            parentCreated = true;

            if (sendActivation) {
                issueActivationToken(parentUserId, cleanEmail != null ? "EMAIL" : "SMS_SIMULATED", actorId, true);
            } else {
                issueActivationToken(parentUserId, "HANDOVER", actorId, false);
            }
        }

        Long guardianId = ensureGuardianProfile(parentUserId, cleanRelation);

        // Check if link already exists
        List<Map<String, Object>> existingLinks = jdbc.queryForList("""
                SELECT id, status FROM guardian_student_links
                WHERE guardian_id = ? AND student_id = ?
                """, guardianId, studentId);
        boolean linkCreated = existingLinks.isEmpty();

        Long linkId = upsertGuardianLink(
                guardianId,
                studentId,
                cleanRelation,
                "VERIFIED",
                "AUTO_FAMILY_RECORD",
                actorId,
                "Tự động liên kết theo SĐT hồ sơ gia đình"
        );

        // Sync student_family_members.guardian_user_id
        jdbc.update("""
                UPDATE student_family_members
                SET guardian_user_id = ?
                WHERE student_id = ? AND phone = ?
                """, parentUserId, studentId, phone);

        if (linkCreated) {
            auditService.record(actorId == null ? "SYSTEM" : String.valueOf(actorId),
                    actorId == null ? "SYSTEM" : "USER",
                    "GUARDIAN_LINK_AUTO_CREATED", "GUARDIAN_LINK", String.valueOf(linkId),
                    null, null,
                    "{\"guardianUserId\":" + parentUserId + ",\"studentId\":" + studentId + ",\"phone\":\"" + phone + "\"}",
                    "SUCCESS");
        }
        return new ParentLinkOutcome(parentUserId, guardianId, parentCreated, linkCreated);
    }

    @Transactional
    public IssuedActivation issueActivationToken(Long userId, String channel, Long actorId, boolean sendNotification) {
        Map<String, Object> user = jdbc.queryForMap(
                "SELECT id, username, full_name, email, phone FROM users WHERE id = ?", userId);
        String username = String.valueOf(user.get("username"));
        String fullName = String.valueOf(user.get("full_name"));
        String email = user.get("email") == null ? null : String.valueOf(user.get("email"));
        String phone = user.get("phone") == null ? null : String.valueOf(user.get("phone"));

        // Invalidate previous unused activation tokens
        jdbc.update("""
                UPDATE account_activation_tokens
                SET used_at = NOW(), short_code = NULL
                WHERE user_id = ? AND used_at IS NULL
                """, userId);

        String shortCode = generateUniqueShortCode();
        String tokenHash = AuthService.hashSha256(shortCode);
        Instant expiresAt = Instant.now().plus(ACTIVATION_TTL);
        String effChannel = Set.of("EMAIL", "SMS_SIMULATED", "HANDOVER").contains(channel) ? channel : "HANDOVER";

        jdbc.update("""
                INSERT INTO account_activation_tokens(user_id, token_hash, short_code, channel, expires_at, created_by)
                VALUES (?, ?, ?, ?, ?, ?)
                """, userId, tokenHash, shortCode, effChannel, Timestamp.from(expiresAt), actorId);

        String base = publicBaseUrl.replaceAll("/+$", "");
        String url = base + "/kich-hoat-tai-khoan?code=" + URLEncoder.encode(shortCode, StandardCharsets.UTF_8);

        List<String> channelsSent = new ArrayList<>();
        if (sendNotification) {
            if (email != null && !email.isBlank() && !email.toLowerCase(Locale.ROOT).endsWith(".invalid")) {
                mailQueue.enqueue(
                        email,
                        "Kích hoạt tài khoản Cổng trường THPT Phan Văn Hớn",
                        "Xin chào " + fullName + ",\n"
                                + "Tài khoản của bạn đã được nhà trường khởi tạo.\n"
                                + "Tên đăng nhập: " + username + "\n"
                                + "Mã kích hoạt một lần (hiệu lực 7 ngày): " + shortCode + "\n"
                                + "Liên kết đặt mật khẩu lần đầu: " + url + "\n\n"
                                + "(Vì lý do bảo mật, nhà trường không gửi mật khẩu dạng văn bản thường.)",
                        ACTIVATION_TTL
                );
                channelsSent.add("EMAIL");
            }
            if (phone != null && !phone.isBlank()) {
                log.info("SMS_SIMULATED activation dispatched for login={} (code redacted)", username);
                channelsSent.add("SMS_SIMULATED");
            }
        }
        if (channelsSent.isEmpty()) {
            channelsSent.add("HANDOVER");
        }
        return new IssuedActivation(shortCode, url, expiresAt, List.copyOf(channelsSent));
    }

    @Transactional
    public void upsertFamilyMember(Long studentId, String relation, String fullName, String rawPhone, String rawEmail, boolean primary) {
        String cleanRelation = normalizeRelation(relation);
        String cleanPhone = PhoneNormalizer.normalize(rawPhone);
        String cleanName = fullName == null ? "" : fullName.trim();
        String cleanEmail = (rawEmail == null || rawEmail.isBlank()) ? null : rawEmail.trim().toLowerCase(Locale.ROOT);
        if (cleanName.isEmpty() && cleanPhone == null && cleanEmail == null) {
            return;
        }
        if (cleanName.isEmpty()) {
            cleanName = switch (cleanRelation) {
                case "FATHER" -> "Cha học sinh";
                case "MOTHER" -> "Mẹ học sinh";
                default -> "Người giám hộ";
            };
        }
        List<Long> existingIds = jdbc.queryForList("""
                SELECT id FROM student_family_members
                WHERE student_id = ? AND relation = ?
                ORDER BY id ASC LIMIT 1
                """, Long.class, studentId, cleanRelation);
        if (existingIds.isEmpty()) {
            jdbc.update("""
                    INSERT INTO student_family_members(student_id, relation, full_name, phone, email, is_primary_contact)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """, studentId, cleanRelation, cleanName, cleanPhone, cleanEmail, primary);
        } else {
            jdbc.update("""
                    UPDATE student_family_members
                    SET full_name = ?, phone = ?, email = ?, is_primary_contact = ?
                    WHERE id = ?
                    """, cleanName, cleanPhone, cleanEmail, primary, existingIds.getFirst());
        }
    }

    public boolean isPhoneInFamilyRecord(Long studentId, String normalizedPhone) {
        if (studentId == null || normalizedPhone == null || normalizedPhone.isBlank()) {
            return false;
        }
        List<String> phones = jdbc.queryForList(
                "SELECT phone FROM student_family_members WHERE student_id = ? AND phone IS NOT NULL",
                String.class, studentId);
        for (String p : phones) {
            if (normalizedPhone.equals(PhoneNormalizer.normalize(p))) {
                return true;
            }
        }
        return false;
    }

    public Long ensureGuardianProfile(Long userId, String relationship) {
        List<Long> ids = jdbc.queryForList("SELECT id FROM guardians WHERE user_id = ? LIMIT 1", Long.class, userId);
        if (!ids.isEmpty()) {
            return ids.getFirst();
        }
        return jdbc.queryForObject("""
                INSERT INTO guardians(user_id, relationship)
                VALUES (?, ?)
                RETURNING id
                """, Long.class, userId, normalizeRelation(relationship));
    }

    public Long upsertGuardianLink(Long guardianId, Long studentId, String relationship, String status,
                                   String source, Long verifiedBy, String notes) {
        String rel = normalizeRelation(relationship);
        List<Long> existing = jdbc.queryForList("""
                SELECT id FROM guardian_student_links WHERE guardian_id = ? AND student_id = ? LIMIT 1
                """, Long.class, guardianId, studentId);
        if (existing.isEmpty()) {
            return jdbc.queryForObject("""
                    INSERT INTO guardian_student_links(guardian_id, student_id, status, relationship, source, verified_by, verified_at, verification_notes)
                    VALUES (?, ?, ?, ?, ?, ?, CASE WHEN ? = 'VERIFIED' THEN NOW() ELSE NULL END, ?)
                    RETURNING id
                    """, Long.class, guardianId, studentId, status, rel, source, verifiedBy, status, notes);
        }
        Long id = existing.getFirst();
        if ("VERIFIED".equals(status)) {
            jdbc.update("""
                    UPDATE guardian_student_links
                    SET status = 'VERIFIED',
                        relationship = ?,
                        source = ?,
                        verified_by = COALESCE(?, verified_by),
                        verified_at = COALESCE(verified_at, NOW()),
                        verification_notes = COALESCE(?, verification_notes)
                    WHERE id = ?
                    """, rel, source, verifiedBy, notes, id);
        }
        return id;
    }

    public void ensureNotificationPreference(Long userId) {
        jdbc.update("""
                INSERT INTO notification_preferences(user_id, in_app_enabled, email_enabled, sms_enabled, zalo_enabled)
                VALUES (?, TRUE, TRUE, TRUE, FALSE)
                ON CONFLICT (user_id) DO NOTHING
                """, userId);
    }

    public String chooseUniqueEmail(String preferred, String fallback) {
        if (preferred != null && !preferred.isBlank()) {
            Integer exists = jdbc.queryForObject("SELECT count(*) FROM users WHERE LOWER(email) = LOWER(?)", Integer.class, preferred);
            if (exists == null || exists == 0) {
                return preferred;
            }
        }
        String candidate = fallback;
        int suffix = 1;
        while (true) {
            Integer exists = jdbc.queryForObject("SELECT count(*) FROM users WHERE LOWER(email) = LOWER(?)", Integer.class, candidate);
            if (exists == null || exists == 0) {
                return candidate;
            }
            int at = fallback.indexOf('@');
            candidate = fallback.substring(0, at) + "+" + (suffix++) + fallback.substring(at);
        }
    }

    public static String normalizeRelation(String raw) {
        if (raw == null || raw.isBlank()) return "OTHER";
        String up = raw.trim().toUpperCase(Locale.ROOT);
        return switch (up) {
            case "FATHER", "CHA", "BO" -> "FATHER";
            case "MOTHER", "ME" -> "MOTHER";
            case "GUARDIAN", "SPONSOR", "GIAM_HO" -> "GUARDIAN";
            default -> "OTHER";
        };
    }

    private String generateUniqueShortCode() {
        for (int attempt = 0; attempt < 20; attempt++) {
            StringBuilder sb = new StringBuilder("KH-");
            for (int i = 0; i < 4; i++) sb.append(CODE_ALPHABET.charAt(SECURE_RANDOM.nextInt(CODE_ALPHABET.length())));
            sb.append('-');
            for (int i = 0; i < 4; i++) sb.append(CODE_ALPHABET.charAt(SECURE_RANDOM.nextInt(CODE_ALPHABET.length())));
            String candidate = sb.toString();
            Integer exists = jdbc.queryForObject(
                    "SELECT count(*) FROM account_activation_tokens WHERE upper(short_code) = ?",
                    Integer.class, candidate);
            if (exists == null || exists == 0) {
                return candidate;
            }
        }
        return "KH-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT);
    }

    private boolean isSimulatedOtpAllowed() {
        for (String profile : environment.getActiveProfiles()) {
            if ("prod".equalsIgnoreCase(profile) || "production".equalsIgnoreCase(profile)) {
                return false;
            }
        }
        return true;
    }

    private static String escapeJson(String s) {
        return s == null ? "" : s.replace("\\", "\\\\").replace("\"", "\\\"");
    }
}
