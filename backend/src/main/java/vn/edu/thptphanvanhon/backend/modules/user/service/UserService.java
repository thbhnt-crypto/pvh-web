package vn.edu.thptphanvanhon.backend.modules.user.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.core.common.PageMeta;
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

import java.time.Instant;
import java.util.*;

@Slf4j
@Service
@RequiredArgsConstructor
public class UserService {

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final UserRoleScopeRepository userRoleScopeRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuditService auditService;
    private final OutboxService outboxService;
    private final GrantScopeValidator scopeValidator;

    private static final Set<String> VALID_SCOPE_TYPES = Set.of(
            "GLOBAL", "DEPARTMENT", "CLASS", "SUBJECT", "STUDENT", "GRADE", "SELF", "DOMAIN"
    );

    @Transactional(readOnly = true)
    public ApiResponse<List<UserDto>> listUsers(int page, int size, String query, String role, String status) {
        if(page<1 || size<1 || size>100) throw new AppException(HttpStatus.BAD_REQUEST,"INVALID_PAGE","Phân trang không hợp lệ");
        int zeroBasedPage = Math.max(0, page - 1);
        PageRequest pageRequest = PageRequest.of(zeroBasedPage, size, Sort.by(Sort.Direction.DESC, "createdAt"));

        Page<User> userPage = userRepository.searchUsers(query, role, status, pageRequest);
        List<UserDto> dtos = userPage.getContent().stream()
                .map(this::toUserDto)
                .toList();

        PageMeta meta = PageMeta.builder()
                .page(page)
                .size(size)
                .totalElements(userPage.getTotalElements())
                .totalPages(userPage.getTotalPages())
                .build();

        return ApiResponse.ok(dtos, meta);
    }

    @Transactional
    public UserDto createUser(CreateUserRequest request, UserPrincipal actor) {
        String username = request.getUsername().trim();
        String email = request.getEmail().trim().toLowerCase();

        if (userRepository.existsByUsername(username)) {
            throw new AppException(HttpStatus.CONFLICT, "DUPLICATE_USERNAME", "Tên đăng nhập đã tồn tại trên hệ thống");
        }
        if (userRepository.existsByEmail(email)) {
            throw new AppException(HttpStatus.CONFLICT, "DUPLICATE_EMAIL", "Email đã tồn tại trên hệ thống");
        }

        User user = User.builder()
                .username(username)
                .email(email)
                .fullName(request.getFullName().trim())
                .passwordHash(passwordEncoder.encode(request.getPassword()))
                .status("ACTIVE")
                .mustChangePassword(true) // Initial admin-created accounts require password change
                .securityVersion(1L)
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();
        user = userRepository.save(user);

        // Process grants
        if (request.getGrants() != null && !request.getGrants().isEmpty()) {
            for (GrantDto grantDto : request.getGrants()) {
                assignGrant(user, grantDto);
            }
        }

        auditService.record(
                actor != null ? String.valueOf(actor.getId()) : "SYSTEM",
                "ADMIN",
                "USER_CREATE",
                "USER",
                String.valueOf(user.getId()),
                null,
                null,
                "{\"username\": \"" + user.getUsername() + "\"}",
                "SUCCESS"
        );

        outboxService.publishEvent(
                "USER_CREATED",
                "USER",
                String.valueOf(user.getId()),
                "{\"userId\": " + user.getId() + ", \"username\": \"" + user.getUsername() + "\"}"
        );

        return toUserDto(user);
    }

    @Transactional
    public UserDto updateUser(Long id, UpdateUserRequest request, UserPrincipal actor) {
        roleRepository.lockForAdministration();
        if (actor != null && actor.getId().equals(id) && request.getStatus() != null
                && !"ACTIVE".equalsIgnoreCase(request.getStatus().trim())) {
            throw new AppException(HttpStatus.BAD_REQUEST, "SELF_DEACTIVATION_REJECTED",
                    "Không thể tự khóa hoặc vô hiệu hóa tài khoản của chính mình");
        }
        User user = userRepository.findById(id)
                .orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "Không tìm thấy người dùng"));

        if (request.getEmail() != null && !request.getEmail().isBlank()) {
            String newEmail = request.getEmail().trim().toLowerCase();
            if (!newEmail.equalsIgnoreCase(user.getEmail()) && userRepository.existsByEmail(newEmail)) {
                throw new AppException(HttpStatus.CONFLICT, "DUPLICATE_EMAIL", "Email đã tồn tại trên hệ thống");
            }
            user.setEmail(newEmail);
        }

        if (request.getFullName() != null && !request.getFullName().isBlank()) {
            user.setFullName(request.getFullName().trim());
        }

        if (request.getStatus() != null && !request.getStatus().isBlank()) {
            String newStatus = request.getStatus().trim().toUpperCase();
            if (!Set.of("ACTIVE","DISABLED","LOCKED","PENDING_VERIFICATION").contains(newStatus)) {
                throw new AppException(HttpStatus.BAD_REQUEST,"INVALID_STATUS","Trạng thái tài khoản không hợp lệ");
            }
            if (!user.getStatus().equalsIgnoreCase(newStatus)) {
                // If disabling/locking an admin, check last active admin protection
                if (!"ACTIVE".equals(newStatus) && "ACTIVE".equals(user.getStatus()) && hasAdminRole(user)) {
                    long activeAdmins = userRepository.countUsersWithRoleAndStatus("admin", "ACTIVE");
                    if (activeAdmins <= 1) {
                        throw new AppException(HttpStatus.BAD_REQUEST, "LAST_ADMIN_PROTECTION",
                                "Không thể vô hiệu hóa hoặc khóa tài khoản quản trị viên duy nhất");
                    }
                }
                user.setStatus(newStatus);
                user.setLockedUntil(null);
                if ("ACTIVE".equals(newStatus)) user.setFailedLoginAttempts(0);
                // Increment security version to revoke any active sessions on next request
                user.setSecurityVersion(user.getSecurityVersion() + 1);
            }
        }

        user.setUpdatedAt(Instant.now());
        user = userRepository.save(user);

        auditService.record(
                actor != null ? String.valueOf(actor.getId()) : "SYSTEM",
                "ADMIN",
                "USER_UPDATE",
                "USER",
                String.valueOf(user.getId()),
                null,
                null,
                "{\"userId\": " + user.getId() + "}",
                "SUCCESS"
        );

        outboxService.publishEvent(
                "USER_UPDATED",
                "USER",
                String.valueOf(user.getId()),
                "{\"userId\": " + user.getId() + "}"
        );

        return toUserDto(user);
    }

    @Transactional
    public UserDto updateUserRoles(Long id, UpdateUserRoleRequest request, UserPrincipal actor) {
        roleRepository.lockForAdministration();
        User user = userRepository.findById(id)
                .orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "Không tìm thấy người dùng"));
        var beforeGrants = user.getGrants().stream().map(g -> Map.of("roleId",g.getRole().getId(),"scopeType",g.getScopeType(),"scopeId",g.getScopeId())).toList();

        boolean targetCurrentlyAdmin = hasAdminRole(user);
        boolean newGrantsIncludeAdmin = request.getGrants().stream()
                .anyMatch(g -> "admin".equalsIgnoreCase(g.getRoleId()));

        // Self-demotion check
        if (actor != null && actor.getId().equals(id)) {
            if (targetCurrentlyAdmin && !newGrantsIncludeAdmin) {
                throw new AppException(HttpStatus.BAD_REQUEST, "SELF_DEMOTION_REJECTED",
                        "Không thể tự xóa hoặc hạ quyền tài khoản quản trị của chính mình");
            }
        }

        // Last-admin removal check
        if (targetCurrentlyAdmin && "ACTIVE".equals(user.getStatus()) && !newGrantsIncludeAdmin) {
            long activeAdmins = userRepository.countUsersWithRoleAndStatus("admin", "ACTIVE");
            if (activeAdmins <= 1) {
                throw new AppException(HttpStatus.BAD_REQUEST, "LAST_ADMIN_PROTECTION",
                        "Không thể gỡ quyền quản trị của tài khoản quản trị viên duy nhất");
            }
        }

        // Atomically replace grants
        userRoleScopeRepository.deleteByUserId(user.getId());
        user.getGrants().clear();
        userRepository.flush();

        for (GrantDto grantDto : request.getGrants()) {
            assignGrant(user, grantDto);
        }

        // Increment security version so revoked/added grants take effect on next request
        user.setSecurityVersion(user.getSecurityVersion() + 1);
        user.setUpdatedAt(Instant.now());
        user = userRepository.save(user);

        auditService.recordChange(
                actor != null ? String.valueOf(actor.getId()) : "SYSTEM",
                "ADMIN",
                "USER_ROLE_UPDATE",
                "USER",
                String.valueOf(user.getId()),
                Map.of("grants",beforeGrants),
                Map.of("grants",user.getGrants().stream().map(g -> Map.of("roleId",g.getRole().getId(),"scopeType",g.getScopeType(),"scopeId",g.getScopeId())).toList())
        );

        outboxService.publishEvent(
                "USER_ROLES_UPDATED",
                "USER",
                String.valueOf(user.getId()),
                "{\"userId\": " + user.getId() + "}"
        );

        return toUserDto(user);
    }

    @Transactional
    public void adminResetPassword(Long id, AdminResetPasswordRequest request, UserPrincipal actor) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "Không tìm thấy người dùng"));

        user.setPasswordHash(passwordEncoder.encode(request.getTemporaryPassword()));
        user.setMustChangePassword(true);
        user.setSecurityVersion(user.getSecurityVersion() + 1); // Invalidate active sessions
        user.setFailedLoginAttempts(0);
        user.setLockedUntil(null);
        if ("LOCKED".equals(user.getStatus())) user.setStatus("ACTIVE");
        user.setUpdatedAt(Instant.now());
        userRepository.save(user);

        auditService.record(
                actor != null ? String.valueOf(actor.getId()) : "SYSTEM",
                "ADMIN",
                "ADMIN_RESET_PASSWORD",
                "USER",
                String.valueOf(user.getId()),
                null,
                null,
                null,
                "SUCCESS"
        );

        outboxService.publishEvent(
                "USER_PASSWORD_RESET_BY_ADMIN",
                "USER",
                String.valueOf(user.getId()),
                "{\"userId\": " + user.getId() + "}"
        );
    }

    @Transactional
    public void deleteUser(Long id, UserPrincipal actor) {
        roleRepository.lockForAdministration();
        if (actor != null && actor.getId().equals(id)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "SELF_DELETION_REJECTED",
                    "Không thể tự xóa hoặc hạ quyền tài khoản quản trị của chính mình");
        }

        User user = userRepository.findById(id)
                .orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "Không tìm thấy người dùng"));

        if (hasAdminRole(user) && "ACTIVE".equals(user.getStatus())) {
            long activeAdmins = userRepository.countUsersWithRoleAndStatus("admin", "ACTIVE");
            if (activeAdmins <= 1) {
                throw new AppException(HttpStatus.BAD_REQUEST, "LAST_ADMIN_PROTECTION",
                        "Không thể xóa tài khoản quản trị viên duy nhất");
            }
        }

        // Soft deactivate to preserve audit and transaction history
        user.setStatus("DISABLED");
        user.setSecurityVersion(user.getSecurityVersion() + 1);
        user.setUpdatedAt(Instant.now());
        userRepository.save(user);

        auditService.record(
                actor != null ? String.valueOf(actor.getId()) : "SYSTEM",
                "ADMIN",
                "USER_DEACTIVATE",
                "USER",
                String.valueOf(user.getId()),
                null,
                null,
                null,
                "SUCCESS"
        );

        outboxService.publishEvent(
                "USER_DEACTIVATED",
                "USER",
                String.valueOf(user.getId()),
                "{\"userId\": " + user.getId() + "}"
        );
    }

    @Transactional(readOnly = true)
    public List<RoleDto> listRoles() {
        return roleRepository.findAll().stream()
                .map(role -> RoleDto.builder()
                        .id(role.getId())
                        .name(role.getName())
                        .permissions(role.getPermissions() != null
                                ? role.getPermissions().stream().map(p -> p.getId()).toList()
                                : List.of())
                        .build())
                .toList();
    }

    @Transactional(readOnly = true)
    public List<GrantScopeValidator.GrantTarget> grantTargets(String type, String query) {
        return scopeValidator.targets(type, query);
    }

    private void assignGrant(User user, GrantDto grantDto) {
        String roleId = grantDto.getRoleId().trim().toLowerCase();
        Role role = roleRepository.findById(roleId)
                .orElseThrow(() -> new AppException(HttpStatus.BAD_REQUEST, "INVALID_ROLE", "Vai trò không hợp lệ: " + roleId));

        String scopeType = grantDto.getScopeType().trim().toUpperCase();
        if (!VALID_SCOPE_TYPES.contains(scopeType)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_SCOPE_TYPE", "ScopeType không hợp lệ: " + scopeType);
        }

        String scopeId = grantDto.getScopeId().trim();
        if (scopeId.isBlank()) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_SCOPE_ID", "ScopeId không được để trống");
        }

        UserRoleScope scope = UserRoleScope.builder()
                // Validated below before saving the grant.
                .user(user)
                .role(role)
                .scopeType(scopeType)
                .scopeId(scopeId)
                .createdAt(Instant.now())
                .build();
        if ("GLOBAL".equals(scopeType) != "*".equals(scopeId)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_SCOPE_ID", "Phạm vi GLOBAL phải có mã *; phạm vi cụ thể phải có mã đích.");
        }
        scopeValidator.validate(roleId, scopeType, scopeId);
        if (user.getGrants().stream().anyMatch(g -> g.getRole().getId().equals(roleId)
                && g.getScopeType().equals(scopeType) && g.getScopeId().equals(scopeId))) {
            throw new AppException(HttpStatus.CONFLICT, "DUPLICATE_GRANT", "Quyền này đã được cấp.");
        }
        userRoleScopeRepository.save(scope);
        user.getGrants().add(scope);
    }

    private boolean hasAdminRole(User user) {
        if (user.getGrants() == null) return false;
        return user.getGrants().stream()
                .anyMatch(g -> g.getRole() != null && "admin".equalsIgnoreCase(g.getRole().getId()));
    }

    public UserDto toUserDto(User user) {
        List<GrantDto> grantDtos = new ArrayList<>();
        Set<String> permissions = new HashSet<>();

        if (user.getGrants() != null) {
            for (var g : user.getGrants()) {
                if (g.getRole() != null) {
                    grantDtos.add(GrantDto.builder()
                            .roleId(g.getRole().getId())
                            .scopeType(g.getScopeType())
                            .scopeId(g.getScopeId())
                            .build());
                    if (g.getRole().getPermissions() != null) {
                        for (var p : g.getRole().getPermissions()) {
                            permissions.add(p.getId());
                        }
                    }
                }
            }
        }

        return UserDto.builder()
                .id(user.getId())
                .username(user.getUsername())
                .email(user.getEmail())
                .fullName(user.getFullName())
                .status(user.getStatus())
                .mustChangePassword(user.isMustChangePassword())
                .grants(grantDtos)
                .permissions(new ArrayList<>(permissions))
                .createdAt(user.getCreatedAt())
                .build();
    }
}
