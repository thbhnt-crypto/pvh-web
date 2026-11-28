package vn.edu.thptphanvanhon.backend.modules.examsession;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Positive;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.examsession.ExamSessionDtos.*;

import java.util.List;
import java.util.Map;

@Validated
@RestController
@RequestMapping("/api/v1/exam-sessions")
public class ExamSessionController {
    private final ExamSessionService service;
    private final AcademicAccess access;

    public ExamSessionController(ExamSessionService service, AcademicAccess access) {
        this.service = service;
        this.access = access;
    }

    private UserPrincipal p(Authentication a) {
        return access.principal(a);
    }

    // =========================================================================
    // Tra cứu cá nhân Giáo viên, Học sinh & Phụ huynh
    // =========================================================================

    @GetMapping({"/me/invigilations", "/me/proctoring"})
    public ApiResponse<MyInvigilationsDto> myInvigilations(
            @RequestParam(required = false) @Positive Long academicYearId,
            @RequestParam(required = false) @Positive Long termId,
            @RequestParam(required = false) @Positive Long examId,
            Authentication a) {
        return ApiResponse.ok(service.getMyInvigilations(academicYearId, termId, examId, p(a)));
    }

    @GetMapping({"/me/student-card", "/me"})
    public ApiResponse<StudentExamCardDto> studentExamCard(
            @RequestParam(required = false) @Positive Long examId,
            @RequestParam(required = false) @Positive Long termId,
            @RequestParam(required = false) @Positive Long studentId,
            Authentication a) {
        return ApiResponse.ok(service.getStudentExamCard(examId, termId, studentId, p(a)));
    }

    // =========================================================================
    // B.1. Quản lý Kỳ thi & Ca thi / Lịch thi
    // =========================================================================

    @GetMapping
    public ApiResponse<List<ExamSessionDto>> list(
            @RequestParam(required = false) @Positive Long academicYearId,
            @RequestParam(required = false) @Positive Long termId,
            Authentication a) {
        return ApiResponse.ok(service.listSessions(academicYearId, termId, p(a)));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<ExamSessionDto> create(
            @Valid @RequestBody CreateExamSessionInput input,
            Authentication a) {
        return ApiResponse.created(service.createSession(input, p(a)));
    }

    @GetMapping("/{id:\\d+}")
    public ApiResponse<ExamSessionDetailDto> detail(
            @PathVariable @Positive Long id,
            Authentication a) {
        return ApiResponse.ok(service.getSessionDetail(id, p(a)));
    }

    @PutMapping("/{id:\\d+}")
    public ApiResponse<ExamSessionDto> update(
            @PathVariable @Positive Long id,
            @Valid @RequestBody UpdateExamSessionInput input,
            Authentication a) {
        return ApiResponse.ok(service.updateSession(id, input, p(a)));
    }

    @DeleteMapping("/{id:\\d+}")
    public ApiResponse<Map<String, Object>> delete(
            @PathVariable @Positive Long id,
            Authentication a) {
        service.deleteSession(id, p(a));
        return ApiResponse.ok(Map.of("deleted", true, "id", id));
    }

    @PostMapping("/{id:\\d+}/publish")
    public ApiResponse<ExamSessionDto> publish(
            @PathVariable @Positive Long id,
            Authentication a) {
        return ApiResponse.ok(service.publishSession(id, p(a)));
    }

    @GetMapping("/{id:\\d+}/slots")
    public ApiResponse<List<ExamSlotDto>> listSlots(
            @PathVariable @Positive Long id,
            Authentication a) {
        return ApiResponse.ok(service.listSlots(id, p(a)));
    }

    @PostMapping("/{id:\\d+}/slots")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<ExamSlotDto> createSlot(
            @PathVariable @Positive Long id,
            @Valid @RequestBody UpsertExamSlotInput input,
            Authentication a) {
        return ApiResponse.created(service.createSlot(id, input, p(a)));
    }

    @PutMapping("/{id:\\d+}/slots/{slotId:\\d+}")
    public ApiResponse<ExamSlotDto> updateSlot(
            @PathVariable @Positive Long id,
            @PathVariable @Positive Long slotId,
            @Valid @RequestBody UpsertExamSlotInput input,
            Authentication a) {
        return ApiResponse.ok(service.updateSlot(id, slotId, input, p(a)));
    }

    @DeleteMapping("/{id:\\d+}/slots/{slotId:\\d+}")
    public ApiResponse<Map<String, Object>> deleteSlot(
            @PathVariable @Positive Long id,
            @PathVariable @Positive Long slotId,
            Authentication a) {
        service.deleteSlot(id, slotId, p(a));
        return ApiResponse.ok(Map.of("deleted", true, "id", slotId));
    }

    @PutMapping("/{id:\\d+}/schedules")
    public ApiResponse<List<ExamSlotDto>> updateSchedules(
            @PathVariable @Positive Long id,
            @Valid @RequestBody UpdateExamSchedulesInput input,
            Authentication a) {
        return ApiResponse.ok(service.updateSchedules(id, input, p(a)));
    }

    // =========================================================================
    // B.2. Xếp phòng tự động, Sơ đồ chỗ ngồi 4x6 & Xuất Excel phòng thi
    // =========================================================================

    @GetMapping("/{id:\\d+}/rooms")
    public ApiResponse<List<ExamRoomDto>> listRooms(
            @PathVariable @Positive Long id,
            @RequestParam(required = false) @Min(10) @Max(12) Integer gradeLevel,
            @RequestParam(required = false) @Min(10) @Max(12) Integer grade,
            @RequestParam(required = false) @Positive Long slotId,
            @RequestParam(required = false) @Positive Long scheduleId,
            Authentication a) {
        Integer effGrade = gradeLevel != null ? gradeLevel : grade;
        Long effScheduleId = slotId != null ? slotId : scheduleId;
        return ApiResponse.ok(service.listRooms(id, effScheduleId, effGrade, p(a)));
    }

    @GetMapping("/{id:\\d+}/rooms/{examRoomId:\\d+}")
    public ApiResponse<ExamRoomDetailDto> roomDetail(
            @PathVariable @Positive Long id,
            @PathVariable @Positive Long examRoomId,
            Authentication a) {
        return ApiResponse.ok(service.getRoomDetail(id, examRoomId, p(a)));
    }

    @PostMapping({"/{id:\\d+}/rooms/auto-assign", "/{id:\\d+}/arrange-rooms"})
    public ApiResponse<AutoAssignExamRoomsResultDto> autoAssignRooms(
            @PathVariable @Positive Long id,
            @Valid @RequestBody(required = false) AutoAssignExamRoomsInput input,
            Authentication a) {
        return ApiResponse.ok(service.autoAssignRooms(id, input, p(a)));
    }

    @PostMapping("/{id:\\d+}/seating/swap")
    public ApiResponse<ExamRoomDto> swapSeats(
            @PathVariable @Positive Long id,
            @Valid @RequestBody SwapExamSeatInput input,
            Authentication a) {
        return ApiResponse.ok(service.swapCandidateSeats(id, input, p(a)));
    }

    @PostMapping("/{id:\\d+}/seating/move")
    public ApiResponse<MoveExamCandidateResultDto> moveCandidate(
            @PathVariable @Positive Long id,
            @Valid @RequestBody MoveExamCandidateInput input,
            Authentication a) {
        return ApiResponse.ok(service.moveCandidateRoom(id, input, p(a)));
    }

    @PutMapping("/{id:\\d+}/rooms/{examRoomId:\\d+}/seating")
    public ApiResponse<ExamRoomDetailDto> updateRoomSeating(
            @PathVariable @Positive Long id,
            @PathVariable @Positive Long examRoomId,
            @Valid @RequestBody UpdateRoomSeatingInput input,
            Authentication a) {
        return ApiResponse.ok(service.updateRoomSeating(id, examRoomId, input, p(a)));
    }

    @GetMapping({"/{id:\\d+}/rooms/export", "/{id:\\d+}/export/rooms"})
    public ResponseEntity<byte[]> exportRooms(
            @PathVariable @Positive Long id,
            @RequestParam(required = false) @Min(10) @Max(12) Integer gradeLevel,
            @RequestParam(required = false) @Min(10) @Max(12) Integer grade,
            @RequestParam(required = false) @Positive Long slotId,
            @RequestParam(required = false) @Positive Long scheduleId,
            Authentication a) {
        Integer effGrade = gradeLevel != null ? gradeLevel : grade;
        Long effScheduleId = slotId != null ? slotId : scheduleId;
        return service.exportRoomsExcel(id, effScheduleId, effGrade, p(a));
    }

    // =========================================================================
    // B.3. Phân công coi thi tự động, Chỉnh tay & Xuất Excel coi thi
    // =========================================================================

    @GetMapping("/{id:\\d+}/invigilations")
    public ApiResponse<ExamInvigilationOverviewDto> listInvigilations(
            @PathVariable @Positive Long id,
            Authentication a) {
        return ApiResponse.ok(service.listInvigilations(id, p(a)));
    }

    @PostMapping({"/{id:\\d+}/invigilations/auto-assign", "/{id:\\d+}/assign-proctors"})
    public ApiResponse<ExamInvigilationOverviewDto> autoAssignInvigilations(
            @PathVariable @Positive Long id,
            Authentication a) {
        return ApiResponse.ok(service.autoAssignInvigilations(id, p(a)));
    }

    @PutMapping("/{id:\\d+}/invigilations/{examRoomId:\\d+}")
    public ApiResponse<ExamInvigilationDto> updateInvigilationProctors(
            @PathVariable @Positive Long id,
            @PathVariable @Positive Long examRoomId,
            @Valid @RequestBody UpdateInvigilationProctorsInput input,
            Authentication a) {
        return ApiResponse.ok(service.updateInvigilationProctors(id, examRoomId, input, p(a)));
    }

    @PutMapping("/{id:\\d+}/rooms/{examRoomId:\\d+}/proctors")
    public ApiResponse<ExamRoomDetailDto> updateRoomProctors(
            @PathVariable @Positive Long id,
            @PathVariable @Positive Long examRoomId,
            @Valid @RequestBody UpdateInvigilationProctorsInput input,
            Authentication a) {
        return ApiResponse.ok(service.updateRoomProctors(id, examRoomId, input, p(a)));
    }

    @GetMapping({"/{id:\\d+}/invigilations/export", "/{id:\\d+}/export/proctors"})
    public ResponseEntity<byte[]> exportInvigilations(
            @PathVariable @Positive Long id,
            Authentication a) {
        return service.exportProctorsExcel(id, p(a));
    }

    // =========================================================================
    // B.4. Nhập điểm thi, Excel Import/Template & Đồng bộ về Sổ điểm TT22
    // =========================================================================

    @GetMapping("/{id:\\d+}/scores")
    public ApiResponse<ExamScoreSheetDto> getScoreSheet(
            @PathVariable @Positive Long id,
            @RequestParam(required = false) @Positive Long slotId,
            @RequestParam(required = false) @Positive Long examRoomId,
            @RequestParam(required = false) @Positive Long classId,
            @RequestParam(required = false) String subjectId,
            Authentication a) {
        return ApiResponse.ok(service.getScoreSheet(id, slotId, examRoomId, classId, subjectId, p(a)));
    }

    @PostMapping("/{id:\\d+}/scores/sync-gradebook")
    public ApiResponse<SyncExamScoresResultDto> syncScoresToGradebook(
            @PathVariable @Positive Long id,
            @Valid @RequestBody SyncExamScoresInput input,
            Authentication a) {
        return ApiResponse.ok(service.syncScoresToGradebook(id, input, p(a)));
    }

    @PostMapping("/{id:\\d+}/sync-gradebooks")
    public ApiResponse<SyncExamScoresResultDto> syncGradebooksAlias(
            @PathVariable @Positive Long id,
            @RequestParam(required = false) @Positive Long scheduleId,
            @RequestParam(required = false) Boolean overwrite,
            @RequestBody(required = false) SyncExamScoresInput input,
            Authentication a) {
        if (input != null) {
            return ApiResponse.ok(service.syncScoresToGradebook(id, input, p(a)));
        }
        return ApiResponse.ok(service.syncSavedCandidatesToGradebook(id, scheduleId, Boolean.TRUE.equals(overwrite), p(a)));
    }

    @PutMapping("/{id:\\d+}/rooms/{examRoomId:\\d+}/scores")
    public ApiResponse<ExamRoomDetailDto> saveRoomScores(
            @PathVariable @Positive Long id,
            @PathVariable @Positive Long examRoomId,
            @Valid @RequestBody SaveRoomScoresInput input,
            Authentication a) {
        return ApiResponse.ok(service.saveRoomScores(id, examRoomId, input, p(a)));
    }

    @GetMapping("/{id:\\d+}/scores/template")
    public ResponseEntity<byte[]> exportScoreTemplate(
            @PathVariable @Positive Long id,
            @RequestParam(required = false) @Positive Long slotId,
            @RequestParam(required = false) @Positive Long examRoomId,
            @RequestParam(required = false) @Positive Long classId,
            @RequestParam(required = false) String subjectId,
            Authentication a) {
        return service.exportScoreTemplateExcel(id, slotId, examRoomId, classId, subjectId, p(a));
    }

    @PostMapping(
            value = "/{id:\\d+}/scores/import/preview",
            consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<ExamScoreImportPreviewDto> previewScoreImport(
            @PathVariable @Positive Long id,
            @RequestParam(value = "slotId", required = false) @Positive Long slotId,
            @RequestParam(value = "examRoomId", required = false) @Positive Long examRoomId,
            @RequestParam(value = "classId", required = false) @Positive Long classId,
            @RequestParam(value = "subjectId", required = false) String subjectId,
            @RequestParam(value = "file", required = false) MultipartFile file,
            Authentication a) {
        return ApiResponse.ok(service.previewScoreImportExcel(id, slotId, examRoomId, classId, subjectId, file, p(a)));
    }

    @PostMapping(
            value = "/{id:\\d+}/scores/import/confirm",
            consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<ExamScoreImportConfirmResultDto> confirmScoreImport(
            @PathVariable @Positive Long id,
            @RequestParam(value = "slotId", required = false) @Positive Long slotId,
            @RequestParam(value = "examRoomId", required = false) @Positive Long examRoomId,
            @RequestParam(value = "classId", required = false) @Positive Long classId,
            @RequestParam(value = "subjectId", required = false) String subjectId,
            @RequestParam(value = "previewToken", required = false) String previewToken,
            @RequestParam(value = "overwrite", required = false) Boolean overwrite,
            @RequestParam(value = "file", required = false) MultipartFile file,
            Authentication a) {
        return ApiResponse.ok(service.confirmScoreImportExcel(
                id, slotId, examRoomId, classId, subjectId, previewToken, overwrite, file, p(a)));
    }
}
