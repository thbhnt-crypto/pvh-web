package vn.edu.thptphanvanhon.backend.modules.department;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.department.DepartmentDtos.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/departments/{deptId}")
@RequiredArgsConstructor
public class DepartmentWorkController {

    private final DepartmentWorkService service;
    private final AcademicAccess academic;

    @GetMapping
    public ApiResponse<DepartmentDetailDto> getDepartmentDetail(
            Authentication auth,
            @PathVariable String deptId) {
        return ApiResponse.ok(service.getDepartmentDetail(academic.principal(auth), deptId));
    }

    @GetMapping("/assignments")
    public ApiResponse<List<TeachingAssignmentView>> listAssignments(
            Authentication auth,
            @PathVariable String deptId,
            @RequestParam(required = false) Long academicYearId,
            @RequestParam(required = false) Long termId) {
        return ApiResponse.ok(service.listAssignments(academic.principal(auth), deptId, academicYearId, termId));
    }

    @GetMapping("/plans")
    public ApiResponse<List<DeptPlanDto>> listPlans(
            Authentication auth,
            @PathVariable String deptId,
            @RequestParam(required = false) Long academicYearId,
            @RequestParam(required = false) String planType,
            @RequestParam(required = false) String status) {
        return ApiResponse.ok(service.listPlans(academic.principal(auth), deptId, academicYearId, planType, status));
    }

    @PostMapping("/plans")
    public ResponseEntity<ApiResponse<DeptPlanDto>> createPlan(
            Authentication auth,
            @PathVariable String deptId,
            @Valid @RequestBody CreatePlanRequest request) {
        DeptPlanDto created = service.createPlan(academic.principal(auth), deptId, request);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.created(created));
    }

    @GetMapping("/plans/{planId}")
    public ApiResponse<DeptPlanDto> getPlan(
            Authentication auth,
            @PathVariable String deptId,
            @PathVariable @Positive long planId) {
        return ApiResponse.ok(service.getPlan(academic.principal(auth), deptId, planId));
    }

    @PutMapping("/plans/{planId}")
    public ApiResponse<DeptPlanDto> updatePlan(
            Authentication auth,
            @PathVariable String deptId,
            @PathVariable @Positive long planId,
            @Valid @RequestBody UpdatePlanRequest request) {
        return ApiResponse.ok(service.updatePlan(academic.principal(auth), deptId, planId, request));
    }

    @PostMapping("/plans/{planId}/review")
    public ApiResponse<DeptPlanDto> reviewPlan(
            Authentication auth,
            @PathVariable String deptId,
            @PathVariable @Positive long planId,
            @Valid @RequestBody ReviewPlanRequest request) {
        return ApiResponse.ok(service.reviewPlan(academic.principal(auth), deptId, planId, request));
    }

    @GetMapping("/meetings")
    public ApiResponse<List<DeptMeetingDto>> listMeetings(
            Authentication auth,
            @PathVariable String deptId,
            @RequestParam(required = false) String status) {
        return ApiResponse.ok(service.listMeetings(academic.principal(auth), deptId, status));
    }

    @PostMapping("/meetings")
    public ResponseEntity<ApiResponse<DeptMeetingDto>> createMeeting(
            Authentication auth,
            @PathVariable String deptId,
            @Valid @RequestBody CreateMeetingRequest request) {
        DeptMeetingDto created = service.createMeeting(academic.principal(auth), deptId, request);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.created(created));
    }

    @GetMapping("/meetings/{meetingId}")
    public ApiResponse<DeptMeetingDto> getMeeting(
            Authentication auth,
            @PathVariable String deptId,
            @PathVariable @Positive long meetingId) {
        return ApiResponse.ok(service.getMeeting(academic.principal(auth), deptId, meetingId));
    }

    @PutMapping("/meetings/{meetingId}")
    public ApiResponse<DeptMeetingDto> updateMeeting(
            Authentication auth,
            @PathVariable String deptId,
            @PathVariable @Positive long meetingId,
            @Valid @RequestBody UpdateMeetingRequest request) {
        return ApiResponse.ok(service.updateMeeting(academic.principal(auth), deptId, meetingId, request));
    }

    @GetMapping("/report")
    public ApiResponse<DeptReportDto> getReport(
            Authentication auth,
            @PathVariable String deptId,
            @RequestParam(required = false) Long academicYearId) {
        return ApiResponse.ok(service.getReport(academic.principal(auth), deptId, academicYearId));
    }
}
