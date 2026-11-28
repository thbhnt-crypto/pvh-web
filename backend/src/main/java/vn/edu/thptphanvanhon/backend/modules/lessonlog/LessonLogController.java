package vn.edu.thptphanvanhon.backend.modules.lessonlog;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Positive;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.lessonlog.LessonLogDtos.*;

import java.time.LocalDate;
import java.util.List;

/**
 * REST Controller for M8 Electronic Lesson Log (Sổ đầu bài điện tử)
 * and Weekly Teaching Schedule (Lịch báo giảng).
 */
@Validated
@RestController
@RequestMapping("/api/v1/lesson-logs")
public class LessonLogController {
    private final LessonLogService service;
    private final AcademicAccess access;

    public LessonLogController(LessonLogService service, AcademicAccess access) {
        this.service = service;
        this.access = access;
    }

    private UserPrincipal p(Authentication a) {
        return access.principal(a);
    }

    @GetMapping("/weeks")
    public ApiResponse<List<LessonWeekDto>> weeks(
            @RequestParam(required = false) @Positive Long termId,
            Authentication a) {
        return ApiResponse.ok(service.listWeeks(termId, p(a)));
    }

    @GetMapping("/my-lessons")
    public ApiResponse<List<LessonLogEntryDto>> myLessons(
            @RequestParam(required = false) @Positive Long termId,
            @RequestParam(required = false) @Min(1) @Max(45) Integer weekNumber,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate lessonDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            Authentication a) {
        return ApiResponse.ok(service.getMyLessons(termId, weekNumber, date, lessonDate, fromDate, toDate, p(a)));
    }

    @GetMapping("/my-today")
    public ApiResponse<MyTodayDto> myToday(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            Authentication a) {
        return ApiResponse.ok(service.getMyToday(date, p(a)));
    }

    @GetMapping("/ppct")
    public ApiResponse<List<PpctSuggestionDto>> ppct(
            @RequestParam @NotBlank String subjectId,
            @RequestParam(required = false) @Min(10) @Max(12) Integer gradeLevel,
            @RequestParam(required = false) @Min(10) @Max(12) Integer grade,
            @RequestParam(required = false) @Positive Long termId,
            @RequestParam(required = false) @Min(1) @Max(2) Integer termNumber,
            Authentication a) {
        return ApiResponse.ok(service.getPpctSuggestions(subjectId, gradeLevel, grade, termId, termNumber, p(a)));
    }

    @GetMapping("/curriculum")
    public ApiResponse<List<PpctSuggestionDto>> curriculum(
            @RequestParam @NotBlank String subjectId,
            @RequestParam(required = false) @Min(10) @Max(12) Integer grade,
            @RequestParam(required = false) @Min(10) @Max(12) Integer gradeLevel,
            @RequestParam(required = false) @Positive Long termId,
            @RequestParam(required = false) @Min(1) @Max(2) Integer termNumber,
            Authentication a) {
        return ApiResponse.ok(service.getPpctSuggestions(subjectId, gradeLevel, grade, termId, termNumber, p(a)));
    }

    @PostMapping("/entries")
    public ApiResponse<LessonLogEntryDto> upsertSlotEntry(
            @Valid @RequestBody SaveLessonEntryInput input,
            Authentication a) {
        return ApiResponse.ok(service.upsertSlotEntry(input, p(a)));
    }

    @PutMapping("/entries/{entryId}")
    public ApiResponse<LessonLogEntryDto> recordEntry(
            @PathVariable @Positive Long entryId,
            @Valid @RequestBody SaveLessonEntryInput input,
            Authentication a) {
        return ApiResponse.ok(service.recordEntry(entryId, input, p(a)));
    }

    @PostMapping("/entries/{entryId}/sign")
    public ApiResponse<LessonLogEntryDto> signEntry(
            @PathVariable @Positive Long entryId,
            @Valid @RequestBody(required = false) SignLessonLogInput input,
            Authentication a) {
        return ApiResponse.ok(service.signEntry(entryId, input, p(a)));
    }

    @GetMapping("/classes/{classId}")
    public ApiResponse<ClassWeekDto> classRegister(
            @PathVariable @Positive Long classId,
            @RequestParam(required = false) @Positive Long termId,
            @RequestParam(required = false) @Min(1) @Max(45) Integer weekNumber,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate weekStart,
            Authentication a) {
        return ApiResponse.ok(service.getClassWeek(classId, termId, weekNumber, fromDate, toDate, weekStart, p(a)));
    }

    @GetMapping("/classes/{classId}/week")
    public ApiResponse<ClassWeekDto> classWeek(
            @PathVariable @Positive Long classId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate weekStart,
            @RequestParam(required = false) @Positive Long termId,
            @RequestParam(required = false) @Min(1) @Max(45) Integer weekNumber,
            Authentication a) {
        return ApiResponse.ok(service.getClassWeek(classId, termId, weekNumber, null, null, weekStart, p(a)));
    }

    @GetMapping("/teaching-schedule")
    public ApiResponse<List<TeachingScheduleRowDto>> teachingSchedule(
            @RequestParam(required = false) @Positive Long termId,
            @RequestParam(required = false) @Min(1) @Max(45) Integer weekNumber,
            @RequestParam(required = false) @Positive Long teacherId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate weekStart,
            Authentication a) {
        return ApiResponse.ok(service.getTeachingSchedule(termId, weekNumber, teacherId, fromDate, toDate, weekStart, p(a)));
    }

    @PutMapping("/teaching-schedule/{entryId}")
    public ApiResponse<TeachingScheduleRowDto> updateTeachingSchedule(
            @PathVariable @Positive Long entryId,
            @Valid @RequestBody UpdateTeachingPlanInput input,
            Authentication a) {
        return ApiResponse.ok(service.updateTeachingScheduleEntry(entryId, input, p(a)));
    }

    @GetMapping("/my-teaching-plan")
    public ApiResponse<TeachingPlanWeekDto> myTeachingPlan(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate weekStart,
            @RequestParam(required = false) @Positive Long termId,
            @RequestParam(required = false) @Min(1) @Max(45) Integer weekNumber,
            @RequestParam(required = false) @Positive Long teacherId,
            Authentication a) {
        return ApiResponse.ok(service.getTeachingPlan(weekStart, termId, weekNumber, teacherId, p(a)));
    }

    @PutMapping("/my-teaching-plan/{entryId}")
    public ApiResponse<TeachingPlanEntryDto> updateTeachingPlan(
            @PathVariable @Positive Long entryId,
            @Valid @RequestBody UpdateTeachingPlanInput input,
            Authentication a) {
        return ApiResponse.ok(service.updateTeachingPlanEntry(entryId, input, p(a)));
    }

    @PutMapping("/entries/{entryId}/substitute")
    public ApiResponse<LessonLogEntryDto> substitute(
            @PathVariable @Positive Long entryId,
            @Valid @RequestBody SubstituteLessonInput input,
            Authentication a) {
        return ApiResponse.ok(service.assignSubstitute(entryId, input, p(a)));
    }

    @PostMapping("/makeup")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<LessonLogEntryDto> makeup(
            @Valid @RequestBody CreateMakeupLessonInput input,
            Authentication a) {
        return ApiResponse.created(service.createMakeupLesson(input, p(a)));
    }

    @PostMapping("/week-approvals/approve")
    public ApiResponse<WeekApprovalDto> approveWeekApproval(
            @Valid @RequestBody ApproveWeekInput input,
            Authentication a) {
        return ApiResponse.ok(service.approveWeekApproval(input, p(a)));
    }

    @PostMapping("/classes/{classId}/weeks/approve")
    public ApiResponse<ClassWeekDto> approveWeek(
            @PathVariable @Positive Long classId,
            @Valid @RequestBody ApproveWeekInput input,
            Authentication a) {
        return ApiResponse.ok(service.approveWeek(classId, input, p(a)));
    }

    @PostMapping("/week-approvals/unlock")
    public ApiResponse<WeekApprovalDto> unlockWeekApproval(
            @Valid @RequestBody UnlockWeekInput input,
            Authentication a) {
        return ApiResponse.ok(service.unlockWeekApproval(input, p(a)));
    }

    @PostMapping("/unlock-requests")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<UnlockRequestDto> createUnlockRequest(
            @Valid @RequestBody CreateUnlockRequestInput input,
            Authentication a) {
        return ApiResponse.created(service.createUnlockRequest(input, p(a)));
    }

    @GetMapping("/unlock-requests")
    public ApiResponse<List<UnlockRequestDto>> listUnlockRequests(
            @RequestParam(required = false) String status,
            Authentication a) {
        return ApiResponse.ok(service.listUnlockRequests(status, p(a)));
    }

    @PostMapping("/unlock-requests/{requestId}/review")
    public ApiResponse<UnlockRequestDto> reviewUnlockRequestPost(
            @PathVariable @Positive Long requestId,
            @Valid @RequestBody ResolveUnlockRequestInput input,
            Authentication a) {
        return ApiResponse.ok(service.resolveUnlockRequest(requestId, input, p(a)));
    }

    @PutMapping("/unlock-requests/{requestId}/review")
    public ApiResponse<UnlockRequestDto> reviewUnlockRequestPut(
            @PathVariable @Positive Long requestId,
            @Valid @RequestBody ResolveUnlockRequestInput input,
            Authentication a) {
        return ApiResponse.ok(service.resolveUnlockRequest(requestId, input, p(a)));
    }

    @PutMapping("/unlock-requests/{requestId}/resolve")
    public ApiResponse<UnlockRequestDto> resolveUnlockRequest(
            @PathVariable @Positive Long requestId,
            @Valid @RequestBody ResolveUnlockRequestInput input,
            Authentication a) {
        return ApiResponse.ok(service.resolveUnlockRequest(requestId, input, p(a)));
    }

    @GetMapping("/stats")
    public ApiResponse<LessonLogStatisticsDto> stats(
            @RequestParam(required = false) @Positive Long termId,
            @RequestParam(required = false) @Min(1) @Max(45) Integer weekNumber,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(required = false) @Positive Long classId,
            @RequestParam(required = false) @Positive Long teacherId,
            Authentication a) {
        return ApiResponse.ok(service.getStatistics(termId, weekNumber, fromDate, toDate, classId, teacherId, p(a)));
    }

    @GetMapping("/statistics")
    public ApiResponse<LessonLogStatisticsDto> statistics(
            @RequestParam(required = false) @Positive Long termId,
            @RequestParam(required = false) @Min(1) @Max(45) Integer weekNumber,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(required = false) @Positive Long classId,
            @RequestParam(required = false) @Positive Long teacherId,
            Authentication a) {
        return ApiResponse.ok(service.getStatistics(termId, weekNumber, fromDate, toDate, classId, teacherId, p(a)));
    }
}
