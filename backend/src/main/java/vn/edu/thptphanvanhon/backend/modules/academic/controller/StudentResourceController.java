package vn.edu.thptphanvanhon.backend.modules.academic.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.core.security.ScopedAuthorizationService;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/students")
@RequiredArgsConstructor
public class StudentResourceController {

    private final ScopedAuthorizationService scopedAuthorizationService;
    private final vn.edu.thptphanvanhon.backend.modules.grading.service.GradeService grades;

    /**
     * Endpoint for student academic grades.
     * Enforces TC-M02-12: Technical Admin does NOT inherit student data rights -> HTTP 403 Forbidden.
     */
    @GetMapping("/{id}/grades")
    public ResponseEntity<ApiResponse<vn.edu.thptphanvanhon.backend.modules.grading.dto.GradeDtos.StudentGrades>> getStudentGrades(
            @PathVariable Long id,
            @org.springframework.web.bind.annotation.RequestParam Long termId,
            Authentication authentication) {
        scopedAuthorizationService.assertCanAccessStudentRecord(authentication, id);

        if(authentication==null || !(authentication.getPrincipal() instanceof vn.edu.thptphanvanhon.backend.core.security.UserPrincipal principal)) {
            throw new vn.edu.thptphanvanhon.backend.core.error.AppException(org.springframework.http.HttpStatus.UNAUTHORIZED,"UNAUTHORIZED","Chưa đăng nhập");
        }
        return ResponseEntity.ok(ApiResponse.ok(grades.studentGrades(id,termId,principal)));
    }
}
