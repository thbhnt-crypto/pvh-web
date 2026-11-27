package vn.edu.thptphanvanhon.backend.modules.grading.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.core.common.PageMeta;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.attendance.dto.AttendanceDtos.VersionInput;
import vn.edu.thptphanvanhon.backend.modules.grading.dto.GradeDtos.*;
import vn.edu.thptphanvanhon.backend.modules.grading.service.GradeService;
import vn.edu.thptphanvanhon.backend.modules.grading.service.ScheduleService;

import java.time.Instant;
import java.util.List;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class GradeController {
    private final GradeService grades;
    private final ScheduleService schedules;
    private final AcademicAccess access;

    private UserPrincipal p(Authentication a) {
        return access.principal(a);
    }

    @Deprecated
    @GetMapping("/assessments")
    public ApiResponse<List<AssessmentDto>> assessments(
            @RequestParam Long classId, @RequestParam Long termId, @RequestParam String subjectId, Authentication a) {
        return ApiResponse.ok(grades.assessments(classId, termId, subjectId, p(a)));
    }

    @Deprecated
    @PostMapping("/assessments")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<AssessmentDto> create(@Valid @RequestBody AssessmentInput r, Authentication a) {
        return ApiResponse.created(grades.createAssessment(r, p(a)));
    }

    @Deprecated
    @PutMapping("/assessments/{id}/publish")
    public ApiResponse<AssessmentDto> publish(@PathVariable Long id, @Valid @RequestBody VersionInput r, Authentication a) {
        return ApiResponse.ok(grades.publish(id, r.version(), p(a)));
    }

    @Deprecated
    @GetMapping("/scores/class/{classId}/subject/{subjectId}")
    public ApiResponse<GradebookDto> gradebook(
            @PathVariable Long classId, @PathVariable String subjectId, @RequestParam Long termId, Authentication a) {
        return ApiResponse.ok(grades.gradebook(classId, termId, subjectId, p(a)));
    }

    @Deprecated
    @PutMapping("/scores/batch-save")
    public ApiResponse<GradebookDto> save(@Valid @RequestBody ScoreBatch r, Authentication a) {
        return ApiResponse.ok(grades.saveScores(r, p(a)));
    }

    @Deprecated
    @GetMapping("/scores/my-grades")
    public ApiResponse<StudentGrades> mine(
            @RequestParam(required = false) Long studentId, @RequestParam Long termId, Authentication a) {
        var principal = p(a);
        return ApiResponse.ok(grades.studentGrades(studentId == null ? principal.getId() : studentId, termId, principal));
    }

    @PostMapping("/score-change-requests")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<ChangeDto> request(@Valid @RequestBody ChangeInput r, Authentication a) {
        return ApiResponse.created(grades.requestChange(r, p(a)));
    }

    @GetMapping("/score-change-requests")
    public ApiResponse<List<ChangeDto>> changes(
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int size,
            Authentication a) {
        var data = grades.changes(status, page, size, p(a));
        return ApiResponse.ok(data.getContent(), new PageMeta(page, size, data.getTotalElements(), data.getTotalPages()));
    }

    @PutMapping("/score-change-requests/{id}/resolve")
    public ApiResponse<ChangeDto> resolve(@PathVariable Long id, @Valid @RequestBody ResolveInput r, Authentication a) {
        return ApiResponse.ok(grades.resolve(id, r, p(a)));
    }

    @GetMapping("/schedules/{kind}")
    public ApiResponse<List<ScheduleDto>> schedules(
            @PathVariable String kind,
            @RequestParam(required = false) Long classId,
            @RequestParam(required = false) Instant from,
            @RequestParam(required = false) Instant to,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int size,
            Authentication a) {
        var data = schedules.list(kind, classId, from, to, page, size, p(a));
        return ApiResponse.ok(data.getContent(), new PageMeta(page, size, data.getTotalElements(), data.getTotalPages()));
    }

    @PostMapping("/schedules/{kind}")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<ScheduleDto> createSchedule(
            @PathVariable String kind, @Valid @RequestBody ScheduleInput r, Authentication a) {
        return ApiResponse.created(schedules.save(kind, null, r, p(a)));
    }

    @PutMapping("/schedules/{kind}/{id}")
    public ApiResponse<ScheduleDto> updateSchedule(
            @PathVariable String kind, @PathVariable Long id, @Valid @RequestBody ScheduleInput r, Authentication a) {
        return ApiResponse.ok(schedules.save(kind, id, r, p(a)));
    }
}
