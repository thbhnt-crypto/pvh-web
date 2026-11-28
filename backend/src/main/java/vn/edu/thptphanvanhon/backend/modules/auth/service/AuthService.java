package vn.edu.thptphanvanhon.backend.modules.auth.service;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.outbox.OutboxService;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.auth.dto.*;
import vn.edu.thptphanvanhon.backend.modules.auth.entity.EmailVerificationToken;
import vn.edu.thptphanvanhon.backend.modules.auth.entity.PasswordResetToken;
import vn.edu.thptphanvanhon.backend.modules.auth.repository.EmailVerificationTokenRepository;
import vn.edu.thptphanvanhon.backend.modules.auth.repository.PasswordResetTokenRepository;
import vn.edu.thptphanvanhon.backend.modules.user.entity.Guardian;
import vn.edu.thptphanvanhon.backend.modules.user.entity.Role;
import vn.edu.thptphanvanhon.backend.modules.user.entity.User;
import vn.edu.thptphanvanhon.backend.modules.user.entity.UserRoleScope;
import vn.edu.thptphanvanhon.backend.modules.user.repository.GuardianRepository;
import vn.edu.thptphanvanhon.backend.modules.user.repository.RoleRepository;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRoleScopeRepository;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class AuthService {

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final UserRoleScopeRepository userRoleScopeRepository;
    private final GuardianRepository guardianRepository;
    private final EmailVerificationTokenRepository emailVerificationTokenRepository;
    private final PasswordResetTokenRepository passwordResetTokenRepository;
    private final EmailService emailService;
    private final PasswordEncoder passwordEncoder;
    private final SecurityContextRepository securityContextRepository;
    private final AuditService auditService;
    private final OutboxService outboxService;
    private final jakarta.persistence.EntityManager entityManager;

    @Value("${app.security.lockout-duration-minutes:15}")
    private int lockoutDurationMinutes;

    @Value("${app.security.max-failed-attempts:5}")
    private int maxFailedAttempts;

    @Transactional(noRollbackFor = LoginRejectedException.class)
    public AuthPrincipalDto login(LoginRequest request, HttpServletRequest httpRequest, HttpServletResponse httpResponse) {
        String identifier = vn.edu.thptphanvanhon.backend.modules.account.PhoneNormalizer
                .normalizeForLoginLookup(request.getUsername());
        User user = userRepository.findForAuthentication(identifier)
                .orElseThrow(LoginRejectedException::new);

        // Check locked status
        if ("LOCKED".equalsIgnoreCase(user.getStatus())) {
            if (user.getLockedUntil() == null || Instant.now().isBefore(user.getLockedUntil())) {
                log.warn("Login attempt on temporarily locked account: {}", user.getUsername());
                throw new LoginRejectedException();
            } else {
                // Lockout period expired; restore account
                user.setStatus("ACTIVE");
                user.setFailedLoginAttempts(0);
                user.setLockedUntil(null);
            }
        }

        if ("DISABLED".equalsIgnoreCase(user.getStatus())) {
            log.warn("Login attempt on disabled account: {}", user.getUsername());
            throw new LoginRejectedException();
        }

        if ("PENDING_VERIFICATION".equalsIgnoreCase(user.getStatus())) {
            throw new LoginRejectedException();
        }

        // Verify password
        if (!passwordEncoder.matches(request.getPassword(), user.getPasswordHash())) {
            int attempts = user.getFailedLoginAttempts() + 1;
            user.setFailedLoginAttempts(attempts);
            if (attempts >= maxFailedAttempts) {
                user.setStatus("LOCKED");
                user.setLockedUntil(Instant.now().plus(Duration.ofMinutes(lockoutDurationMinutes)));
                log.warn("Account {} locked due to {} consecutive failed login attempts", user.getUsername(), attempts);
            }
            userRepository.save(user);
            throw new LoginRejectedException();
        }

        // Reset failed login attempts on successful authentication
        user.setFailedLoginAttempts(0);
        user.setLockedUntil(null);
        userRepository.save(user);

        // Rotate session ID to protect against session fixation attacks
        if (httpRequest.getSession(false) != null) {
            httpRequest.changeSessionId();
        } else {
            httpRequest.getSession(true);
        }

        UserPrincipal principal = UserPrincipal.create(user);
        UsernamePasswordAuthenticationToken authentication = new UsernamePasswordAuthenticationToken(
                principal, null, principal.getAuthorities()
        );

        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(authentication);
        SecurityContextHolder.setContext(context);
        securityContextRepository.saveContext(context, httpRequest, httpResponse);

        auditService.record(
                String.valueOf(user.getId()),
                "USER",
                "AUTH_LOGIN",
                "USER",
                String.valueOf(user.getId()),
                httpRequest.getRemoteAddr(),
                httpRequest.getHeader("User-Agent"),
                "{\"username\": \"" + user.getUsername() + "\"}",
                "SUCCESS"
        );

        return principal.toAuthPrincipalDto();
    }

    @Transactional(readOnly = true)
    public AuthPrincipalDto getMe(Authentication authentication) {
        if (authentication == null || !(authentication.getPrincipal() instanceof UserPrincipal principal)) {
            throw new AppException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Chưa đăng nhập");
        }

        User user = userRepository.findById(principal.getId())
                .orElseThrow(() -> new AppException(HttpStatus.UNAUTHORIZED, "USER_NOT_FOUND", "Không tìm thấy người dùng"));

        if (!"ACTIVE".equalsIgnoreCase(user.getStatus())) {
            throw new AppException(HttpStatus.UNAUTHORIZED, "INACTIVE_ACCOUNT", "Tài khoản không ở trạng thái hoạt động");
        }

        return UserPrincipal.create(user).toAuthPrincipalDto();
    }

    @Transactional
    public void updateProfile(ProfileUpdateRequest request, UserPrincipal principal) {
        User user = userRepository.findForUpdate(principal.getId())
                .orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "Người dùng không tồn tại"));
        if (!"ACTIVE".equals(user.getStatus())) throw new AppException(HttpStatus.FORBIDDEN, "INACTIVE_ACCOUNT", "Tài khoản không hoạt động");
        user.setFullName(request.fullName().trim());
        user.setUpdatedAt(Instant.now());
        auditService.record(String.valueOf(user.getId()), "USER", "PROFILE_UPDATED", "USER", String.valueOf(user.getId()), null, null, null, "SUCCESS");
        outboxService.publishEvent("PROFILE_UPDATED", "USER", String.valueOf(user.getId()), "{}");
    }

    public void logout(HttpServletRequest request, HttpServletResponse response, Authentication authentication) {
        if (authentication != null && authentication.getPrincipal() instanceof UserPrincipal principal) {
            auditService.record(
                    String.valueOf(principal.getId()),
                    "USER",
                    "AUTH_LOGOUT",
                    "USER",
                    String.valueOf(principal.getId()),
                    request.getRemoteAddr(),
                    request.getHeader("User-Agent"),
                    null,
                    "SUCCESS"
            );
        }

        var session = request.getSession(false);
        if (session != null) {
            session.invalidate();
        }
        SecurityContextHolder.clearContext();
    }

    @Transactional
    public void changePassword(ChangePasswordRequest request, UserPrincipal principal, HttpServletRequest httpRequest, HttpServletResponse httpResponse) {
        if (principal == null) {
            throw new AppException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Chưa đăng nhập");
        }

        User user = userRepository.findForUpdate(principal.getId())
                .orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "Người dùng không tồn tại"));

        entityManager.refresh(user, jakarta.persistence.LockModeType.PESSIMISTIC_WRITE);
        if (!"ACTIVE".equals(user.getStatus()) || !java.util.Objects.equals(user.getSecurityVersion(), principal.getSecurityVersion())) {
            throw new AppException(HttpStatus.UNAUTHORIZED, "STALE_SESSION", "Phiên làm việc không còn hiệu lực");
        }

        if (!passwordEncoder.matches(request.getCurrentPassword(), user.getPasswordHash())) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_CURRENT_PASSWORD", "Mật khẩu hiện tại không chính xác");
        }

        user.setPasswordHash(passwordEncoder.encode(request.getNewPassword()));
        user.setMustChangePassword(false);
        // Increment security version to invalidate any other existing sessions
        user.setSecurityVersion(user.getSecurityVersion() + 1);
        user.setUpdatedAt(Instant.now());
        userRepository.save(user);

        // Refresh current session security context
        UserPrincipal updated = UserPrincipal.create(user);
        var auth = new UsernamePasswordAuthenticationToken(updated, null, updated.getAuthorities());
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(auth);
        SecurityContextHolder.setContext(context);
        securityContextRepository.saveContext(context, httpRequest, httpResponse);

        auditService.record(
                String.valueOf(user.getId()),
                "USER",
                "PASSWORD_CHANGE",
                "USER",
                String.valueOf(user.getId()),
                httpRequest.getRemoteAddr(),
                httpRequest.getHeader("User-Agent"),
                null,
                "SUCCESS"
        );

        outboxService.publishEvent(
                "USER_PASSWORD_CHANGED",
                "USER",
                String.valueOf(user.getId()),
                "{\"userId\": " + user.getId() + "}"
        );
    }

    @Transactional
    public void resetPasswordRequest(ResetPasswordRequest request) {
        String email = request.getEmail().trim().toLowerCase();
        var opt = userRepository.findByEmail(email);

        // Always return 204 generic acknowledgment regardless of email existence to prevent user enumeration
        if (opt.isEmpty()) {
            log.info("Password reset requested for non-existent email: {}", email);
            return;
        }

        User user = opt.get();
        if (!"ACTIVE".equals(user.getStatus()) && !"LOCKED".equals(user.getStatus())) {
            return;
        }
        // Invalidate old tokens for this user
        passwordResetTokenRepository.deleteByUserId(user.getId());

        String rawToken = UUID.randomUUID().toString().replace("-", "") + UUID.randomUUID().toString().replace("-", "");
        String tokenHash = hashSha256(rawToken);

        PasswordResetToken token = PasswordResetToken.builder()
                .user(user)
                .tokenHash(tokenHash)
                .expiresAt(Instant.now().plus(Duration.ofMinutes(15)))
                .build();
        passwordResetTokenRepository.save(token);

        emailService.sendPasswordResetEmail(user.getEmail(), rawToken);

        auditService.record(
                String.valueOf(user.getId()),
                "ANONYMOUS",
                "PASSWORD_RESET_REQUESTED",
                "USER",
                String.valueOf(user.getId()),
                null,
                null,
                null,
                "SUCCESS"
        );

        outboxService.publishEvent(
                "PASSWORD_RESET_REQUESTED",
                "USER",
                String.valueOf(user.getId()),
                "{\"userId\": " + user.getId() + "}"
        );
    }

    @Transactional
    public void resetPassword(ResetPasswordConfirmRequest request) {
        String tokenHash = hashSha256(request.getToken().trim());
        PasswordResetToken resetToken = passwordResetTokenRepository.findByTokenHash(tokenHash)
                .orElseThrow(() -> new AppException(HttpStatus.BAD_REQUEST, "INVALID_TOKEN", "Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn"));

        if (resetToken.getUsedAt() != null || Instant.now().isAfter(resetToken.getExpiresAt())) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_TOKEN", "Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn");
        }

        User user = resetToken.getUser();
        entityManager.refresh(user, jakarta.persistence.LockModeType.PESSIMISTIC_WRITE);
        if (!"ACTIVE".equals(user.getStatus()) && !"LOCKED".equals(user.getStatus())) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_TOKEN", "Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn");
        }
        resetToken.setUsedAt(Instant.now());
        passwordResetTokenRepository.save(resetToken);

        user.setStatus("ACTIVE");
        user.setPasswordHash(passwordEncoder.encode(request.getNewPassword()));
        user.setMustChangePassword(false);
        user.setSecurityVersion(user.getSecurityVersion() + 1);
        user.setFailedLoginAttempts(0);
        user.setLockedUntil(null);
        user.setUpdatedAt(Instant.now());
        userRepository.save(user);

        auditService.record(
                String.valueOf(user.getId()),
                "ANONYMOUS",
                "PASSWORD_RESET_CONFIRMED",
                "USER",
                String.valueOf(user.getId()),
                null,
                null,
                null,
                "SUCCESS"
        );

        outboxService.publishEvent(
                "USER_PASSWORD_RESET_CONFIRMED",
                "USER",
                String.valueOf(user.getId()),
                "{\"userId\": " + user.getId() + "}"
        );
    }

    @Transactional
    public void registerGuardian(RegisterRequest request) {
        String username = request.getUsername().trim();
        String email = request.getEmail().trim().toLowerCase();

        if (userRepository.existsByUsername(username)) {
            throw new AppException(HttpStatus.CONFLICT, "DUPLICATE_USERNAME", "Tên đăng nhập đã tồn tại trên hệ thống");
        }
        if (userRepository.existsByEmail(email)) {
            throw new AppException(HttpStatus.CONFLICT, "DUPLICATE_EMAIL", "Email đã được đăng ký trên hệ thống");
        }

        User user = User.builder()
                .username(username)
                .email(email)
                .passwordHash(passwordEncoder.encode(request.getPassword()))
                .fullName(request.getFullName().trim())
                .status("PENDING_VERIFICATION")
                .mustChangePassword(false)
                .failedLoginAttempts(0)
                .securityVersion(1L)
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();
        user = userRepository.save(user);

        // Create Guardian profile
        Guardian guardian = Guardian.builder()
                .user(user)
                .relationship("OTHER")
                .createdAt(Instant.now())
                .build();
        guardianRepository.save(guardian);

        // Assign guardian role strictly with GLOBAL scope
        Role guardianRole = roleRepository.findById("guardian")
                .orElseThrow(() -> new IllegalStateException("Role 'guardian' not initialized"));
        UserRoleScope scope = UserRoleScope.builder()
                .user(user)
                .role(guardianRole)
                .scopeType("GLOBAL")
                .scopeId("*")
                .createdAt(Instant.now())
                .build();
        userRoleScopeRepository.save(scope);

        // Generate email verification token
        String rawToken = UUID.randomUUID().toString().replace("-", "") + UUID.randomUUID().toString().replace("-", "");
        String tokenHash = hashSha256(rawToken);

        EmailVerificationToken token = EmailVerificationToken.builder()
                .user(user)
                .tokenHash(tokenHash)
                .expiresAt(Instant.now().plus(Duration.ofHours(24)))
                .build();
        emailVerificationTokenRepository.save(token);

        emailService.sendVerificationEmail(user.getEmail(), rawToken);

        auditService.record(
                String.valueOf(user.getId()),
                "ANONYMOUS",
                "PUBLIC_REGISTRATION",
                "USER",
                String.valueOf(user.getId()),
                null,
                null,
                "{\"role\": \"guardian\"}",
                "SUCCESS"
        );

        outboxService.publishEvent(
                "USER_REGISTERED",
                "USER",
                String.valueOf(user.getId()),
                "{\"userId\": " + user.getId() + ", \"role\": \"guardian\"}"
        );
    }

    @Transactional
    public void verifyEmail(VerifyEmailRequest request) {
        String tokenHash = hashSha256(request.getToken().trim());
        EmailVerificationToken token = emailVerificationTokenRepository.findByTokenHash(tokenHash)
                .orElseThrow(() -> new AppException(HttpStatus.BAD_REQUEST, "INVALID_TOKEN", "Mã kích hoạt không hợp lệ hoặc đã hết hạn"));

        if (token.getUsedAt() != null || Instant.now().isAfter(token.getExpiresAt())) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_TOKEN", "Mã kích hoạt không hợp lệ hoặc đã hết hạn");
        }

        User user = token.getUser();
        entityManager.refresh(user, jakarta.persistence.LockModeType.PESSIMISTIC_WRITE);
        if (!"PENDING_VERIFICATION".equals(user.getStatus())) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_TOKEN", "Mã kích hoạt không hợp lệ hoặc đã hết hạn");
        }
        token.setUsedAt(Instant.now());
        emailVerificationTokenRepository.save(token);

        user.setStatus("ACTIVE");
        user.setUpdatedAt(Instant.now());
        userRepository.save(user);

        auditService.record(
                String.valueOf(user.getId()),
                "ANONYMOUS",
                "EMAIL_VERIFIED",
                "USER",
                String.valueOf(user.getId()),
                null,
                null,
                null,
                "SUCCESS"
        );

        outboxService.publishEvent(
                "USER_EMAIL_VERIFIED",
                "USER",
                String.valueOf(user.getId()),
                "{\"userId\": " + user.getId() + "}"
        );
    }

    public static String hashSha256(String raw) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(raw.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 not supported", e);
        }
    }
    public static class LoginRejectedException extends AppException {
        public LoginRejectedException() {
            super(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS", "Tên đăng nhập hoặc mật khẩu không chính xác");
        }
    }
}
