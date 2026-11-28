package vn.edu.thptphanvanhon.backend.modules.organization.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.department.DepartmentWorkService;
import vn.edu.thptphanvanhon.backend.modules.organization.dto.*;
import vn.edu.thptphanvanhon.backend.modules.organization.service.DepartmentService;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/departments")
@RequiredArgsConstructor
public class DepartmentController {

    private final DepartmentService departmentService;

    @Autowired(required = false)
    private DepartmentWorkService departmentWorkService;

    @GetMapping
    public ResponseEntity<ApiResponse<List<DepartmentDto>>> listDepartments(
            @RequestParam(required = false) String type,
            Authentication authentication) {
        UserPrincipal actor = getPrincipal(authentication);
        if (departmentWorkService != null && actor != null) {
            return ResponseEntity.ok(ApiResponse.ok(departmentWorkService.listDepartments(actor, type)));
        }
        return ResponseEntity.ok(ApiResponse.ok(departmentService.listDepartments()));
    }

    @GetMapping("/{id}/members")
    public ResponseEntity<ApiResponse<List<DepartmentMemberDto>>> listDepartmentMembers(
            @PathVariable String id,
            Authentication authentication) {
        UserPrincipal actor = getPrincipal(authentication);
        if (departmentWorkService != null && actor != null) {
            return ResponseEntity.ok(ApiResponse.ok(departmentWorkService.listDepartmentMembersScoped(actor, id)));
        }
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
    public ResponseEntity<ApiResponse<DepartmentDto>> updateDepartment(
            @PathVariable String id,
            @RequestBody Map<String, Object> request,
            Authentication authentication) {
        UserPrincipal actor = getPrincipal(authentication);
        if (departmentWorkService != null) {
            DepartmentDto updated = departmentWorkService.updateDepartmentFlexible(id, request, actor);
            return ResponseEntity.ok(ApiResponse.ok(updated));
        }
        UpdateDepartmentRequest legacy = UpdateDepartmentRequest.builder()
                .code(request.get("code") == null ? "" : String.valueOf(request.get("code")))
                .name(request.get("name") == null ? "" : String.valueOf(request.get("name")))
                .type(request.get("type") == null ? "" : String.valueOf(request.get("type")))
                .leaderId(request.get("leaderId") == null ? null : ((Number) request.get("leaderId")).longValue())
                .description((String) request.get("description"))
                .contactEmail((String) request.get("contactEmail"))
                .contactPhone((String) request.get("contactPhone"))
                .build();
        DepartmentDto updated = departmentService.updateDepartment(id, legacy, actor);
        return ResponseEntity.ok(ApiResponse.ok(updated));
    }

    @PutMapping("/{id}/members")
    public ResponseEntity<Void> updateDepartmentMembers(
            @PathVariable String id,
            @Valid @RequestBody UpdateDepartmentMembersRequest request,
            Authentication authentication) {
        UserPrincipal actor = getPrincipal(authentication);
        if (departmentWorkService != null && actor != null) {
            departmentWorkService.updateDepartmentMembersM4(id, request, actor);
            return ResponseEntity.noContent().build();
        }
        departmentService.updateDepartmentMembers(id, request, actor);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('DEPT_WRITE') or hasRole('ADMIN') or hasRole('PRINCIPAL')")
    public ResponseEntity<Void> deleteDepartment(
            @PathVariable String id,
            Authentication authentication) {
        UserPrincipal actor = getPrincipal(authentication);
        departmentService.deleteDepartment(id, actor);
        return ResponseEntity.noContent().build();
    }

    private UserPrincipal getPrincipal(Authentication authentication) {
        if (authentication != null && authentication.getPrincipal() instanceof UserPrincipal principal) {
            return principal;
        }
        return null;
    }
}
