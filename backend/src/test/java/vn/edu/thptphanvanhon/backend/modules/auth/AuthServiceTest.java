package vn.edu.thptphanvanhon.backend.modules.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.test.util.ReflectionTestUtils;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.outbox.OutboxService;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.auth.dto.*;
import vn.edu.thptphanvanhon.backend.modules.auth.entity.EmailVerificationToken;
import vn.edu.thptphanvanhon.backend.modules.auth.entity.PasswordResetToken;
import vn.edu.thptphanvanhon.backend.modules.auth.repository.EmailVerificationTokenRepository;
import vn.edu.thptphanvanhon.backend.modules.auth.repository.PasswordResetTokenRepository;
import vn.edu.thptphanvanhon.backend.modules.auth.service.AuthService;
import vn.edu.thptphanvanhon.backend.modules.auth.service.EmailService;
import vn.edu.thptphanvanhon.backend.modules.user.entity.Guardian;
import vn.edu.thptphanvanhon.backend.modules.user.entity.Role;
import vn.edu.thptphanvanhon.backend.modules.user.entity.User;
import vn.edu.thptphanvanhon.backend.modules.user.entity.UserRoleScope;
import vn.edu.thptphanvanhon.backend.modules.user.repository.GuardianRepository;
import vn.edu.thptphanvanhon.backend.modules.user.repository.RoleRepository;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRoleScopeRepository;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {
    @Mock private jakarta.persistence.EntityManager entityManager;

    @Mock
    private UserRepository userRepository;
    @Mock
    private RoleRepository roleRepository;
    @Mock
    private UserRoleScopeRepository userRoleScopeRepository;
    @Mock
    private GuardianRepository guardianRepository;
    @Mock
    private EmailVerificationTokenRepository emailVerificationTokenRepository;
    @Mock
    private PasswordResetTokenRepository passwordResetTokenRepository;
    @Mock
    private EmailService emailService;
    @Mock
    private PasswordEncoder passwordEncoder;
    @Mock
    private SecurityContextRepository securityContextRepository;
    @Mock
    private AuditService auditService;
    @Mock
    private OutboxService outboxService;
    @Mock
    private HttpServletRequest httpRequest;
    @Mock
    private HttpServletResponse httpResponse;
    @Mock
    private HttpSession httpSession;

    @InjectMocks
    private AuthService authService;

    @BeforeEach
    void setUp() {
        ReflectionTestUtils.setField(authService, "lockoutDurationMinutes", 15);
        ReflectionTestUtils.setField(authService, "maxFailedAttempts", 5);
    }

    @Test
    @DisplayName("TC-M02-01: Login success with correct credentials rotates session and returns principal")
    void testLoginSuccess() {
        User user = User.builder()
                .id(1L)
                .username("gv_chunhiem")
                .email("gvcn@school.edu.vn")
                .passwordHash("hashed-pw")
                .fullName("Nguyen Van A")
                .status("ACTIVE")
                .failedLoginAttempts(2)
                .grants(new ArrayList<>())
                .build();

        when(userRepository.findForAuthentication("gv_chunhiem")).thenReturn(Optional.of(user));
        when(httpRequest.getSession(false)).thenReturn(httpSession);
        when(passwordEncoder.matches("ValidPassword@123", "hashed-pw")).thenReturn(true);
        when(userRepository.save(any(User.class))).thenReturn(user);

        LoginRequest request = new LoginRequest("gv_chunhiem", "ValidPassword@123");
        AuthPrincipalDto result = authService.login(request, httpRequest, httpResponse);

        assertNotNull(result);
        assertEquals("gv_chunhiem", result.getUsername());
        assertEquals(0, user.getFailedLoginAttempts(), "Failed attempts must reset to 0 on success");
        verify(httpRequest).changeSessionId();
        verify(securityContextRepository).saveContext(any(), eq(httpRequest), eq(httpResponse));
    }

    @Test
    @DisplayName("TC-M02-02: Consecutive failed logins increments attempts and locks account at 5th attempt")
    void testFailedLoginAndLockout() {
        User user = User.builder()
                .id(2L)
                .username("guest_user")
                .email("guest@test.vn")
                .passwordHash("hashed-pw")
                .fullName("Guest User")
                .status("ACTIVE")
                .failedLoginAttempts(4) // 4 prior failures
                .build();

        when(userRepository.findForAuthentication("guest_user")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("WrongPassword", "hashed-pw")).thenReturn(false);
        when(userRepository.save(any(User.class))).thenReturn(user);

        LoginRequest request = new LoginRequest("guest_user", "WrongPassword");

        AppException ex = assertThrows(AppException.class, () ->
                authService.login(request, httpRequest, httpResponse)
        );

        assertEquals(HttpStatus.UNAUTHORIZED, ex.getStatus());
        assertEquals(5, user.getFailedLoginAttempts());
        assertEquals("LOCKED", user.getStatus(), "User must be LOCKED after 5 consecutive failures");
        assertNotNull(user.getLockedUntil());
    }

    @Test void firstLoginCreatesSessionWithoutTryingToRotateMissingSession() {
        User user=User.builder().id(21L).username("fresh").passwordHash("hash").build();
        when(userRepository.findForAuthentication("fresh")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("password","hash")).thenReturn(true);
        var request=new org.springframework.mock.web.MockHttpServletRequest();
        assertNull(request.getSession(false));
        authService.login(new LoginRequest("fresh","password"),request,httpResponse);
        assertNotNull(request.getSession(false));
    }

    @Test void oldVerificationTokenCannotReactivateDisabledAccount() {
        var user=User.builder().id(22L).status("DISABLED").build();
        var token=EmailVerificationToken.builder().user(user).expiresAt(Instant.now().plusSeconds(60)).build();
        when(emailVerificationTokenRepository.findByTokenHash(anyString())).thenReturn(Optional.of(token));
        assertThrows(AppException.class,() -> authService.verifyEmail(new VerifyEmailRequest("token")));
        assertEquals("DISABLED",user.getStatus()); assertNull(token.getUsedAt()); verify(userRepository,never()).save(any());
    }

    @Test void resetCanUnlockButCannotEnableDisabledOrPendingAccounts() {
        for(String status: java.util.List.of("DISABLED","PENDING_VERIFICATION")) {
            var user=User.builder().id(23L).status(status).build();
            var token=PasswordResetToken.builder().user(user).expiresAt(Instant.now().plusSeconds(60)).build();
            when(passwordResetTokenRepository.findByTokenHash(anyString())).thenReturn(Optional.of(token));
            assertThrows(AppException.class,() -> authService.resetPassword(new ResetPasswordConfirmRequest("token","newPassword")));
            assertEquals(status,user.getStatus()); assertNull(token.getUsedAt());
        }
        var user=User.builder().id(23L).status("LOCKED").build();
        when(passwordResetTokenRepository.findByTokenHash(anyString())).thenReturn(Optional.of(PasswordResetToken.builder().user(user).expiresAt(Instant.now().plusSeconds(60)).build()));
        authService.resetPassword(new ResetPasswordConfirmRequest("token","newPassword"));
        assertEquals("ACTIVE",user.getStatus()); assertNull(user.getLockedUntil());
    }

    @Test
    @DisplayName("TC-M02-04: Change password requires valid current password and updates hash with BCrypt")
    void testChangePasswordSuccess() {
        User user = User.builder()
                .id(3L)
                .username("teacher1")
                .passwordHash("old-hash")
                .mustChangePassword(true)
                .securityVersion(1L)
                .grants(new ArrayList<>())
                .build();

        UserPrincipal principal = UserPrincipal.create(user);
        when(userRepository.findForUpdate(3L)).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("OldPassword@123", "old-hash")).thenReturn(true);
        when(passwordEncoder.encode("NewPassword@456")).thenReturn("new-hash");

        ChangePasswordRequest request = new ChangePasswordRequest("OldPassword@123", "NewPassword@456");
        authService.changePassword(request, principal, httpRequest, httpResponse);

        assertEquals("new-hash", user.getPasswordHash());
        assertFalse(user.isMustChangePassword());
        assertEquals(2L, user.getSecurityVersion(), "Security version must increment to invalidate other sessions");
        verify(userRepository).save(user);
        verify(outboxService).publishEvent(eq("USER_PASSWORD_CHANGED"), eq("USER"), eq("3"), anyString());
    }

    @Test
    @DisplayName("TC-M02-05: Logout invalidates session and clears security context")
    void testLogout() {
        when(httpRequest.getSession(false)).thenReturn(httpSession);

        authService.logout(httpRequest, httpResponse, null);

        verify(httpSession).invalidate();
    }

    @Test
    @DisplayName("TC-M02-06: Guardian registration creates PENDING_VERIFICATION account and dispatches email token")
    void testRegisterGuardianAndVerifyEmail() {
        RegisterRequest registerReq = new RegisterRequest("parent_an", "parent@test.vn", "Tran Thi B", "Password@123");
        when(userRepository.existsByUsername("parent_an")).thenReturn(false);
        when(userRepository.existsByEmail("parent@test.vn")).thenReturn(false);
        when(passwordEncoder.encode("Password@123")).thenReturn("encoded-pwd");

        Role guardianRole = Role.builder().id("guardian").name("Phụ huynh").build();
        when(roleRepository.findById("guardian")).thenReturn(Optional.of(guardianRole));

        User savedUser = User.builder().id(10L).username("parent_an").email("parent@test.vn").status("PENDING_VERIFICATION").build();
        when(userRepository.save(any(User.class))).thenReturn(savedUser);

        authService.registerGuardian(registerReq);

        verify(guardianRepository).save(any(Guardian.class));
        verify(userRoleScopeRepository).save(any(UserRoleScope.class));
        verify(emailVerificationTokenRepository).save(any(EmailVerificationToken.class));
        verify(emailService).sendVerificationEmail(eq("parent@test.vn"), anyString());

        // Verify email phase
        String rawToken = "sample-token-123456";
        String tokenHash = AuthService.hashSha256(rawToken);
        EmailVerificationToken tokenEntity = EmailVerificationToken.builder()
                .id(1L)
                .user(savedUser)
                .tokenHash(tokenHash)
                .expiresAt(Instant.now().plusSeconds(3600))
                .build();

        when(emailVerificationTokenRepository.findByTokenHash(tokenHash)).thenReturn(Optional.of(tokenEntity));

        authService.verifyEmail(new VerifyEmailRequest(rawToken));

        assertEquals("ACTIVE", savedUser.getStatus(), "Account must become ACTIVE upon token verification");
        assertNotNull(tokenEntity.getUsedAt(), "Token must be marked as used");
        verify(userRepository, times(2)).save(any(User.class));
    }

    @Test
    @DisplayName("TC-M02-07: Password reset request sends email token and confirm reset revokes sessions")
    void testPasswordResetFlow() {
        User user = User.builder()
                .id(5L)
                .email("student@test.vn")
                .passwordHash("old-pass")
                .securityVersion(1L)
                .build();

        when(userRepository.findByEmail("student@test.vn")).thenReturn(Optional.of(user));

        authService.resetPasswordRequest(new ResetPasswordRequest("student@test.vn"));

        ArgumentCaptor<PasswordResetToken> tokenCaptor = ArgumentCaptor.forClass(PasswordResetToken.class);
        verify(passwordResetTokenRepository).save(tokenCaptor.capture());
        verify(emailService).sendPasswordResetEmail(eq("student@test.vn"), anyString());

        PasswordResetToken savedToken = tokenCaptor.getValue();
        savedToken.setUser(user);

        when(passwordEncoder.encode("NewSecretPassword@123")).thenReturn("new-bcrypt-hash");

        // Use correct raw token that hashes to savedToken.getTokenHash() or mock lookup
        ResetPasswordConfirmRequest confirmReq = new ResetPasswordConfirmRequest("raw-dummy", "NewSecretPassword@123");
        String dummyHash = AuthService.hashSha256("raw-dummy");
        savedToken.setTokenHash(dummyHash);
        when(passwordResetTokenRepository.findByTokenHash(dummyHash)).thenReturn(Optional.of(savedToken));

        authService.resetPassword(confirmReq);

        assertEquals("new-bcrypt-hash", user.getPasswordHash());
        assertEquals(2L, user.getSecurityVersion());
        assertNotNull(savedToken.getUsedAt(), "Reset token must be single use");
    }
}
