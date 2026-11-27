package vn.edu.thptphanvanhon.backend.modules.user.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.user.dto.*;
import vn.edu.thptphanvanhon.backend.modules.user.service.UserService;
import vn.edu.thptphanvanhon.backend.modules.user.service.GrantScopeValidator.GrantTarget;

import java.util.List;

@RestController
@RequestMapping("/api/v1/admin/users")
@RequiredArgsConstructor
public class AdminUserController {

    private final UserService userService;

    @GetMapping
    @PreAuthorize("hasAuthority('USER_READ') or hasRole('ADMIN') or hasRole('PRINCIPAL')")
    public ResponseEntity<ApiResponse<List<UserDto>>> listUsers(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(required = false, defaultValue = "") String q,
            @RequestParam(required = false, defaultValue = "") String role,
            @RequestParam(required = false, defaultValue = "") String status) {
        return ResponseEntity.ok(userService.listUsers(page, size, q, role, status));
    }

    @PostMapping
    @PreAuthorize("hasAuthority('USER_WRITE') or hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<UserDto>> createUser(
            @Valid @RequestBody CreateUserRequest request,
            Authentication authentication) {
        UserPrincipal actor = getPrincipal(authentication);
        UserDto created = userService.createUser(request, actor);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.created(created));
    }

    @GetMapping("/grant-targets")
    @PreAuthorize("hasAuthority('ROLE_WRITE') or hasRole('ADMIN')")
    public ApiResponse<List<GrantTarget>> grantTargets(@RequestParam String scopeType,
            @RequestParam(defaultValue = "") String q) {
        return ApiResponse.ok(userService.grantTargets(scopeType, q));
    }

    @PatchMapping("/{id}")
    @PreAuthorize("hasAuthority('USER_WRITE') or hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<UserDto>> updateUser(
            @PathVariable Long id,
            @Valid @RequestBody UpdateUserRequest request,
            Authentication authentication) {
        UserPrincipal actor = getPrincipal(authentication);
        UserDto updated = userService.updateUser(id, request, actor);
        return ResponseEntity.ok(ApiResponse.ok(updated));
    }

    @PutMapping("/{id}/role")
    @PreAuthorize("hasAuthority('ROLE_WRITE') or hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<UserDto>> updateUserRole(
            @PathVariable Long id,
            @Valid @RequestBody UpdateUserRoleRequest request,
            Authentication authentication) {
        UserPrincipal actor = getPrincipal(authentication);
        UserDto updated = userService.updateUserRoles(id, request, actor);
        return ResponseEntity.ok(ApiResponse.ok(updated));
    }

    @PostMapping("/{id}/reset-password")
    @PreAuthorize("hasAuthority('USER_WRITE') or hasRole('ADMIN')")
    public ResponseEntity<Void> adminResetPassword(
            @PathVariable Long id,
            @Valid @RequestBody AdminResetPasswordRequest request,
            Authentication authentication) {
        UserPrincipal actor = getPrincipal(authentication);
        userService.adminResetPassword(id, request, actor);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('USER_DELETE') or hasRole('ADMIN')")
    public ResponseEntity<Void> deleteUser(
            @PathVariable Long id,
            Authentication authentication) {
        UserPrincipal actor = getPrincipal(authentication);
        userService.deleteUser(id, actor);
        return ResponseEntity.noContent().build();
    }

    private UserPrincipal getPrincipal(Authentication authentication) {
        if (authentication != null && authentication.getPrincipal() instanceof UserPrincipal principal) {
            return principal;
        }
        return null;
    }
}
