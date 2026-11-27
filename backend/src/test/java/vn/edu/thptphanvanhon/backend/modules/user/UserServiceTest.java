package vn.edu.thptphanvanhon.backend.modules.user;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.outbox.OutboxService;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.user.dto.*;
import vn.edu.thptphanvanhon.backend.modules.user.entity.Role;
import vn.edu.thptphanvanhon.backend.modules.user.entity.User;
import vn.edu.thptphanvanhon.backend.modules.user.entity.UserRoleScope;
import vn.edu.thptphanvanhon.backend.modules.user.repository.RoleRepository;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRoleScopeRepository;
import vn.edu.thptphanvanhon.backend.modules.user.service.UserService;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class UserServiceTest {

    @Mock
    private UserRepository userRepository;
    @Mock
    private RoleRepository roleRepository;
    @Mock
    private UserRoleScopeRepository userRoleScopeRepository;
    @Mock
    private PasswordEncoder passwordEncoder;
    @Mock
    private AuditService auditService;
    @Mock
    private OutboxService outboxService;
    @Mock private vn.edu.thptphanvanhon.backend.modules.user.service.GrantScopeValidator scopeValidator;

    @InjectMocks
    private UserService userService;

    @Test
    @DisplayName("TC-M02-08: List users returns 1-based paginated response with metadata")
    void testListUsers() {
        User user = User.builder()
                .id(1L)
                .username("test_user")
                .email("test@school.edu.vn")
                .fullName("Test User")
                .status("ACTIVE")
                .createdAt(Instant.now())
                .grants(new ArrayList<>())
                .build();

        Page<User> page = new PageImpl<>(List.of(user));
        when(userRepository.searchUsers(any(), any(), any(), any(Pageable.class))).thenReturn(page);

        ApiResponse<List<UserDto>> response = userService.listUsers(1, 20, "", "", "");

        assertNotNull(response);
        assertTrue(response.isSuccess());
        assertEquals(1, response.getData().size());
        assertEquals(1, response.getMeta().getPage());
        assertEquals(20, response.getMeta().getSize());
        assertEquals(1, response.getMeta().getTotalElements());
    }

    @Test
    void patchCannotBypassSelfDeletionProtection() {
        AppException error = assertThrows(AppException.class, () -> userService.updateUser(1L,
                UpdateUserRequest.builder().status("DISABLED").build(), UserPrincipal.builder().id(1L).build()));
        assertEquals("SELF_DEACTIVATION_REJECTED", error.getErrorCode());
        verifyNoInteractions(userRepository, auditService, outboxService);
    }

    @Test
    @DisplayName("TC-M02-09: Admin creates user with role & scope, forcing initial password change")
    void testCreateUserWithGrants() {
        CreateUserRequest request = CreateUserRequest.builder()
                .username("gv_toan")
                .email("gvtoan@school.edu.vn")
                .fullName("Le Van C")
                .password("DefaultPassword@123")
                .grants(List.of(new GrantDto("teacher", "GLOBAL", "*")))
                .build();

        when(userRepository.existsByUsername("gv_toan")).thenReturn(false);
        when(userRepository.existsByEmail("gvtoan@school.edu.vn")).thenReturn(false);
        when(passwordEncoder.encode("DefaultPassword@123")).thenReturn("encoded-pw");

        Role teacherRole = Role.builder().id("teacher").name("Giáo viên").build();
        when(roleRepository.findById("teacher")).thenReturn(Optional.of(teacherRole));

        User savedUser = User.builder()
                .id(15L)
                .username("gv_toan")
                .email("gvtoan@school.edu.vn")
                .fullName("Le Van C")
                .status("ACTIVE")
                .mustChangePassword(true)
                .grants(new ArrayList<>())
                .build();
        when(userRepository.save(any(User.class))).thenReturn(savedUser);

        UserPrincipal adminActor = UserPrincipal.builder().id(1L).username("admin").build();
        UserDto result = userService.createUser(request, adminActor);

        assertNotNull(result);
        assertTrue(savedUser.isMustChangePassword(), "Initial admin-created user must require password change");
        verify(userRoleScopeRepository).save(any(UserRoleScope.class));
        verify(auditService).record(eq("1"), eq("ADMIN"), eq("USER_CREATE"), eq("USER"), eq("15"), any(), any(), any(), eq("SUCCESS"));
        verify(outboxService).publishEvent(eq("USER_CREATED"), eq("USER"), eq("15"), anyString());
    }

    @Test
    @DisplayName("TC-M02-10: Update user roles atomically updates grants and increments security version")
    void testUpdateUserRoles() {
        Role oldRole = Role.builder().id("teacher").name("Giáo viên").build();
        User user = User.builder()
                .id(20L)
                .username("teacher_b")
                .securityVersion(1L)
                .grants(new ArrayList<>(List.of(
                        UserRoleScope.builder().role(oldRole).scopeType("GLOBAL").scopeId("*").build()
                )))
                .build();

        Role gvcnRole = Role.builder().id("gv_chunhiem").name("GVCN").build();
        when(userRepository.findById(20L)).thenReturn(Optional.of(user));
        when(roleRepository.findById("gv_chunhiem")).thenReturn(Optional.of(gvcnRole));
        when(userRepository.save(any(User.class))).thenReturn(user);

        UpdateUserRoleRequest req = new UpdateUserRoleRequest(List.of(
                new GrantDto("gv_chunhiem", "CLASS", "12")
        ));
        UserPrincipal adminActor = UserPrincipal.builder().id(1L).username("admin").build();

        UserDto updated = userService.updateUserRoles(20L, req, adminActor);

        assertNotNull(updated);
        assertEquals(2L, user.getSecurityVersion(), "Security version must bump so session reloads");
        verify(userRoleScopeRepository).deleteByUserId(20L);
        verify(userRoleScopeRepository).save(any(UserRoleScope.class));
    }

    @Test
    @DisplayName("TC-M02-11: Admin resets user password, setting mustChangePassword=true and bumping securityVersion")
    void testAdminResetPassword() {
        User user = User.builder()
                .id(25L)
                .username("student_lost")
                .passwordHash("old-hash")
                .mustChangePassword(false)
                .securityVersion(1L)
                .build();

        when(userRepository.findById(25L)).thenReturn(Optional.of(user));
        when(passwordEncoder.encode("TempPass@123")).thenReturn("new-temp-hash");

        AdminResetPasswordRequest req = new AdminResetPasswordRequest("TempPass@123");
        UserPrincipal adminActor = UserPrincipal.builder().id(1L).username("admin").build();

        userService.adminResetPassword(25L, req, adminActor);

        assertEquals("new-temp-hash", user.getPasswordHash());
        assertTrue(user.isMustChangePassword());
        assertEquals(2L, user.getSecurityVersion());
        verify(userRepository).save(user);
        verify(outboxService).publishEvent(eq("USER_PASSWORD_RESET_BY_ADMIN"), eq("USER"), eq("25"), anyString());
    }

    @Test
    @DisplayName("TC-M02-13: Rejects self-deletion and self-demotion for admin")
    void testSelfProtectionAndLastAdmin() {
        UserPrincipal adminActor = UserPrincipal.builder().id(1L).username("admin").build();

        // 1. Self deletion rejected
        AppException delEx = assertThrows(AppException.class, () ->
                userService.deleteUser(1L, adminActor)
        );
        assertEquals(HttpStatus.BAD_REQUEST, delEx.getStatus());
        assertTrue(delEx.getMessage().contains("Không thể tự xóa"));

        // 2. Self demotion rejected
        Role adminRole = Role.builder().id("admin").name("Admin").build();
        User adminUser = User.builder()
                .id(1L)
                .username("admin")
                .grants(new ArrayList<>(List.of(
                        UserRoleScope.builder().role(adminRole).scopeType("GLOBAL").scopeId("*").build()
                )))
                .build();
        when(userRepository.findById(1L)).thenReturn(Optional.of(adminUser));

        UpdateUserRoleRequest demoteReq = new UpdateUserRoleRequest(List.of(
                new GrantDto("student", "GLOBAL", "*")
        ));

        AppException demoteEx = assertThrows(AppException.class, () ->
                userService.updateUserRoles(1L, demoteReq, adminActor)
        );
        assertEquals(HttpStatus.BAD_REQUEST, demoteEx.getStatus());
        assertTrue(demoteEx.getMessage().contains("hạ quyền"));

        // 3. Last admin removal rejected
        User otherAdmin = User.builder()
                .id(2L)
                .username("admin2")
                .grants(new ArrayList<>(List.of(
                        UserRoleScope.builder().role(adminRole).scopeType("GLOBAL").scopeId("*").build()
                )))
                .build();
        when(userRepository.findById(2L)).thenReturn(Optional.of(otherAdmin));
        when(userRepository.countUsersWithRoleAndStatus("admin", "ACTIVE")).thenReturn(1L);

        AppException lastAdminEx = assertThrows(AppException.class, () ->
                userService.updateUserRoles(2L, demoteReq, adminActor)
        );
        assertEquals(HttpStatus.BAD_REQUEST, lastAdminEx.getStatus());
        assertTrue(lastAdminEx.getMessage().contains("quản trị viên duy nhất"));
    }
}
