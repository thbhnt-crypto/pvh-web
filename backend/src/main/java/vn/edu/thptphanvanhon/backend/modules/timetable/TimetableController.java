package vn.edu.thptphanvanhon.backend.modules.timetable;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.timetable.TimetableDtos.*;

import java.util.List;
import java.util.Map;

@Validated
@RestController
@RequestMapping("/api/v1/timetable")
@RequiredArgsConstructor
public class TimetableController {
    private final TimetableService service;
    private final AcademicAccess access;

    private UserPrincipal p(Authentication a) {
        return access.principal(a);
    }

    @GetMapping("/config")
    public ApiResponse<ConfigDto> config(@RequestParam @Positive Long termId, Authentication a) {
        return ApiResponse.ok(service.getConfig(termId, p(a)));
    }

    @PostMapping("/requirements/refresh")
    public ApiResponse<List<RequirementDto>> refreshRequirements(
            @Valid @RequestBody RefreshRequirementsInput r, Authentication a) {
        return ApiResponse.ok(service.refreshRequirements(r, p(a)));
    }

    @PutMapping("/requirements")
    public ApiResponse<List<RequirementDto>> updateRequirements(
            @Valid @RequestBody UpdateRequirementsInput r, Authentication a) {
        return ApiResponse.ok(service.updateRequirements(r, p(a)));
    }

    @PutMapping("/unavailability/{teacherId}")
    public ApiResponse<List<UnavailabilityDto>> updateUnavailability(
            @PathVariable @Positive Long teacherId,
            @Valid @RequestBody UpdateUnavailabilityInput r,
            Authentication a) {
        return ApiResponse.ok(service.updateUnavailability(teacherId, r, p(a)));
    }

    @PutMapping("/constraints")
    public ApiResponse<List<ConstraintDto>> updateConstraints(
            @Valid @RequestBody UpdateConstraintsInput r, Authentication a) {
        return ApiResponse.ok(service.updateConstraints(r, p(a)));
    }

    @PutMapping("/classes/{classId}/session")
    public ApiResponse<ClassConfigDto> updateClassSession(
            @PathVariable @Positive Long classId,
            @Valid @RequestBody UpdateClassSessionInput r,
            Authentication a) {
        return ApiResponse.ok(service.updateClassSession(classId, r, p(a)));
    }

    @GetMapping("/versions")
    public ApiResponse<List<VersionDto>> versions(@RequestParam @Positive Long termId, Authentication a) {
        return ApiResponse.ok(service.listVersions(termId, p(a)));
    }

    @PostMapping("/generate")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<GenerateResultDto> generate(
            @Valid @RequestBody GenerateTimetableInput r, Authentication a) {
        return ApiResponse.created(service.generate(r, p(a)));
    }

    @GetMapping("/versions/{versionId}")
    public ApiResponse<VersionDetailDto> versionDetail(
            @PathVariable @Positive Long versionId,
            @RequestParam(required = false) @Positive Long classId,
            @RequestParam(required = false) @Positive Long teacherId,
            @RequestParam(required = false) @Positive Long roomId,
            Authentication a) {
        return ApiResponse.ok(service.getVersionDetail(versionId, classId, teacherId, roomId, p(a)));
    }

    @PutMapping("/versions/{versionId}/entries/{entryId}")
    public ApiResponse<EntryUpdateResultDto> updateEntry(
            @PathVariable @Positive Long versionId,
            @PathVariable @Positive Long entryId,
            @Valid @RequestBody UpdateEntryInput r,
            Authentication a) {
        return ApiResponse.ok(service.updateEntry(versionId, entryId, r, p(a)));
    }

    @PostMapping("/versions/{versionId}/submit")
    public ApiResponse<VersionDto> submit(
            @PathVariable @Positive Long versionId,
            @Valid @RequestBody VersionActionInput r,
            Authentication a) {
        return ApiResponse.ok(service.submitVersion(versionId, r, p(a)));
    }

    @PostMapping("/versions/{versionId}/approve")
    public ApiResponse<VersionDto> approve(
            @PathVariable @Positive Long versionId,
            @Valid @RequestBody VersionActionInput r,
            Authentication a) {
        return ApiResponse.ok(service.approveVersion(versionId, r, p(a)));
    }

    @PostMapping("/versions/{versionId}/publish")
    public ApiResponse<VersionDto> publish(
            @PathVariable @Positive Long versionId,
            @Valid @RequestBody VersionActionInput r,
            Authentication a) {
        return ApiResponse.ok(service.publishVersion(versionId, r, p(a)));
    }

    @DeleteMapping("/versions/{versionId}")
    public ApiResponse<Map<String, Long>> deleteVersion(
            @PathVariable @Positive Long versionId,
            Authentication a) {
        service.deleteVersion(versionId, p(a));
        return ApiResponse.ok(Map.of("deletedId", versionId));
    }

    @GetMapping("/me")
    public ApiResponse<MyTimetableDto> me(
            @RequestParam(required = false) @Positive Long termId,
            @RequestParam(required = false) @Positive Long studentId,
            Authentication a) {
        return ApiResponse.ok(service.getMyTimetable(termId, studentId, p(a)));
    }
}
