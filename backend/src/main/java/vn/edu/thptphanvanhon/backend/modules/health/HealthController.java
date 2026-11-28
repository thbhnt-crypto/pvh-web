package vn.edu.thptphanvanhon.backend.modules.health;

import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.health.HealthDtos.*;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/v1/health")
@RequiredArgsConstructor
public class HealthController {
    private final HealthService service;
    private final AcademicAccess access;

    @GetMapping("/profiles")
    public ApiResponse<List<HealthProfileSummaryDto>> listProfiles(
            @RequestParam(required = false) Long classId,
            @RequestParam(required = false) Integer grade,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "30") int size,
            Authentication auth) {
        var result = service.listProfiles(classId, grade, search, page, size, access.principal(auth));
        return ApiResponse.ok(result.items(), result.meta());
    }

    @GetMapping("/students/{studentId}")
    public ApiResponse<StudentHealthDetailDto> getStudentDetail(@PathVariable Long studentId, Authentication auth) {
        return ApiResponse.ok(service.getStudentDetail(studentId, access.principal(auth)));
    }

    @PutMapping("/students/{studentId}")
    public ApiResponse<HealthProfileSummaryDto> upsertProfile(
            @PathVariable Long studentId,
            @RequestBody UpsertHealthProfileRequest req,
            Authentication auth) {
        return ApiResponse.ok(service.upsertProfile(studentId, req, access.principal(auth)));
    }

    @GetMapping("/classes/{classId}/alerts")
    public ApiResponse<ClassHealthAlertsResponse> getClassAlerts(@PathVariable Long classId, Authentication auth) {
        return ApiResponse.ok(service.getClassAlerts(classId, access.principal(auth)));
    }

    @GetMapping("/checkups")
    public ApiResponse<List<HealthCheckupDto>> listCheckups(
            @RequestParam(required = false) Long academicYearId,
            @RequestParam(required = false) Long classId,
            @RequestParam(required = false) Long studentId,
            Authentication auth) {
        return ApiResponse.ok(service.listCheckups(academicYearId, classId, studentId, access.principal(auth)));
    }

    @PostMapping("/checkups")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<HealthCheckupDto> createCheckup(
            @RequestBody CreateHealthCheckupRequest req,
            Authentication auth) {
        return ApiResponse.created(service.createCheckup(req, access.principal(auth)));
    }

    @GetMapping("/visits")
    public ApiResponse<List<MedicalVisitDto>> listVisits(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(required = false) Long classId,
            @RequestParam(required = false) Long studentId,
            @RequestParam(required = false) String status,
            Authentication auth) {
        return ApiResponse.ok(service.listVisits(fromDate, toDate, classId, studentId, status, access.principal(auth)));
    }

    @PostMapping("/visits")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<MedicalVisitDto> createVisit(
            @RequestBody CreateMedicalVisitRequest req,
            Authentication auth) {
        return ApiResponse.created(service.createVisit(req, access.principal(auth)));
    }

    @GetMapping("/me")
    public ApiResponse<StudentHealthDetailDto> getMyHealth(
            @RequestParam(required = false) Long studentId,
            Authentication auth) {
        return ApiResponse.ok(service.getMyHealth(studentId, access.principal(auth)));
    }

    @GetMapping("/stats")
    public ApiResponse<HealthStatsDto> getStats(
            @RequestParam(required = false) Long academicYearId,
            Authentication auth) {
        return ApiResponse.ok(service.getStats(academicYearId, access.principal(auth)));
    }
}
