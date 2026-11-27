package vn.edu.thptphanvanhon.backend.modules.organization.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.organization.dto.*;
import vn.edu.thptphanvanhon.backend.modules.organization.service.DepartmentService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/departments")
@RequiredArgsConstructor
public class DepartmentController {

    private final DepartmentService departmentService;

    @GetMapping
    public ResponseEntity<ApiResponse<List<DepartmentDto>>> listDepartments() {
        return ResponseEntity.ok(ApiResponse.ok(departmentService.listDepartments()));
    }

    @GetMapping("/{id}/members")
    public ResponseEntity<ApiResponse<List<DepartmentMemberDto>>> listDepartmentMembers(@PathVariable String id) {
        return ResponseEntity.ok(ApiResponse.ok(departmentService.listDepartmentMembers(id)));
    }

    @PostMapping
    @PreAuthorize("hasAuthority('DEPT_WRITE') or hasRole('ADMIN') or hasRole('PRINCIPAL')")
    public ResponseEntity<ApiResponse<DepartmentDto>> createDepartment(
            @Valid @RequestBody CreateDepartmentRequest request,
            Authentication authentication) {
        UserPrincipal actor = getPrincipal(authentication);
        DepartmentDto created = departmentService.createDepartment(request, actor);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.created(created));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('DEPT_WRITE') or hasRole('ADMIN') or hasRole('PRINCIPAL')")
    public ResponseEntity<ApiResponse<DepartmentDto>> updateDepartment(
            @PathVariable String id,
            @Valid @RequestBody UpdateDepartmentRequest request,
            Authentication authentication) {
        UserPrincipal actor = getPrincipal(authentication);
        DepartmentDto updated = departmentService.updateDepartment(id, request, actor);
        return ResponseEntity.ok(ApiResponse.ok(updated));
    }

    @PutMapping("/{id}/members")
    @PreAuthorize("hasAuthority('DEPT_WRITE') or hasRole('ADMIN') or hasRole('PRINCIPAL')")
    public ResponseEntity<Void> updateDepartmentMembers(
            @PathVariable String id,
            @Valid @RequestBody UpdateDepartmentMembersRequest request,
            Authentication authentication) {
        UserPrincipal actor = getPrincipal(authentication);
        departmentService.updateDepartmentMembers(id, request, actor);
        return ResponseEntity.noContent().build();
    }

    private UserPrincipal getPrincipal(Authentication authentication) {
        if (authentication != null && authentication.getPrincipal() instanceof UserPrincipal principal) {
            return principal;
        }
        return null;
    }
}
