package vn.edu.thptphanvanhon.backend.modules.staffleave;

import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.staffleave.StaffLeaveDtos.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/staff-leaves")
@RequiredArgsConstructor
public class StaffLeaveController {
    private final StaffLeaveService service;
    private final AcademicAccess access;

    @GetMapping
    public ApiResponse<StaffLeaveListData> listLeaves(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String departmentId,
            @RequestParam(required = false) Boolean mine,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int size,
            Authentication auth) {
        var res = service.listLeaves(status, departmentId, mine, page, size, access.principal(auth));
        return ApiResponse.ok(res.data(), res.meta());
    }

    @GetMapping("/{id}")
    public ApiResponse<StaffLeaveDto> getLeave(@PathVariable Long id, Authentication auth) {
        return ApiResponse.ok(service.getLeaveDetail(id, access.principal(auth)));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<StaffLeaveDto> createLeave(@RequestBody CreateStaffLeaveRequest req, Authentication auth) {
        return ApiResponse.created(service.createLeave(req, access.principal(auth)));
    }

    @PutMapping("/{id}/review")
    public ApiResponse<StaffLeaveDto> reviewLeave(
            @PathVariable Long id,
            @RequestBody ReviewStaffLeaveRequest req,
            Authentication auth) {
        return ApiResponse.ok(service.reviewLeave(id, req, access.principal(auth)));
    }

    @GetMapping("/{id}/suggest-substitutes")
    public ApiResponse<List<ImpactedLessonSuggestionDto>> suggestSubstitutes(
            @PathVariable Long id,
            Authentication auth) {
        return ApiResponse.ok(service.suggestSubstitutes(id, access.principal(auth)));
    }

    @PostMapping("/{id}/substitutions")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<StaffSubstitutionDto> assignSubstitution(
            @PathVariable Long id,
            @RequestBody AssignSubstitutionRequest req,
            Authentication auth) {
        return ApiResponse.created(service.assignSubstitution(id, req, access.principal(auth)));
    }
}
