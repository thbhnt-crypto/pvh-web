package vn.edu.thptphanvanhon.backend.modules.grading.controller;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.grading.dto.Tt22GradingDtos.*;
import vn.edu.thptphanvanhon.backend.modules.grading.service.ReportCardPdfService;
import vn.edu.thptphanvanhon.backend.modules.grading.service.Tt22GradingService;

@Validated
@RestController
@RequestMapping("/api/v1/grading")
@RequiredArgsConstructor
public class Tt22GradingController {
    private final Tt22GradingService service;
    private final ReportCardPdfService reportCardPdf;
    private final AcademicAccess access;

    private UserPrincipal p(Authentication a) {
        return access.principal(a);
    }

    @GetMapping("/gradebooks/{classId}/{subjectId}")
    public ApiResponse<Tt22GradebookDto> gradebook(
            @PathVariable @Positive Long classId,
            @PathVariable String subjectId,
            @RequestParam @Positive Long termId,
            Authentication a) {
        return ApiResponse.ok(service.getGradebook(classId, subjectId, termId, p(a)));
    }

    @PostMapping("/gradebooks/{classId}/{subjectId}/initialize")
    public ApiResponse<Tt22GradebookDto> initialize(
            @PathVariable @Positive Long classId,
            @PathVariable String subjectId,
            @Valid @RequestBody InitializeGradebookInput r,
            Authentication a) {
        return ApiResponse.ok(service.initializeGradebook(classId, subjectId, r, p(a)));
    }

    @PutMapping("/gradebooks/{classId}/{subjectId}/scores")
    public ApiResponse<Tt22GradebookDto> saveScores(
            @PathVariable @Positive Long classId,
            @PathVariable String subjectId,
            @Valid @RequestBody SaveGradebookScoresInput r,
            Authentication a) {
        return ApiResponse.ok(service.saveScores(classId, subjectId, r, p(a)));
    }

    @PutMapping("/gradebooks/{classId}/{subjectId}/status")
    public ApiResponse<Tt22GradebookDto> changeStatus(
            @PathVariable @Positive Long classId,
            @PathVariable String subjectId,
            @Valid @RequestBody GradebookStatusInput r,
            Authentication a) {
        return ApiResponse.ok(service.changeStatus(classId, subjectId, r, p(a)));
    }

    @GetMapping("/students/{studentId}/results")
    public ApiResponse<TranscriptYearDto> studentResults(
            @PathVariable @Positive Long studentId,
            @RequestParam(required = false) @Positive Long academicYearId,
            Authentication a) {
        return ApiResponse.ok(service.getStudentResults(studentId, academicYearId, p(a)));
    }

    @GetMapping("/classes/{classId}/results")
    public ApiResponse<ClassResultsDto> classResults(
            @PathVariable @Positive Long classId,
            @RequestParam @Positive Long termId,
            Authentication a) {
        return ApiResponse.ok(service.getClassResults(classId, termId, p(a)));
    }

    @PutMapping("/classes/{classId}/conduct/{studentId}")
    public ApiResponse<ClassStudentResultDto> updateConduct(
            @PathVariable @Positive Long classId,
            @PathVariable @Positive Long studentId,
            @Valid @RequestBody ConductInput r,
            Authentication a) {
        return ApiResponse.ok(service.updateConduct(classId, studentId, r, p(a)));
    }

    @GetMapping("/students/{studentId}/transcript")
    public ApiResponse<TranscriptDto> transcript(
            @PathVariable @Positive Long studentId,
            Authentication a) {
        return ApiResponse.ok(service.getTranscript(studentId, null, p(a)));
    }

    @PostMapping("/students/{studentId}/transcript/{academicYearId}/sign")
    public ApiResponse<TranscriptYearDto> signTranscript(
            @PathVariable @Positive Long studentId,
            @PathVariable @Positive Long academicYearId,
            @Valid @RequestBody SignTranscriptInput r,
            Authentication a) {
        return ApiResponse.ok(service.signTranscript(studentId, academicYearId, r, p(a)));
    }

    @GetMapping(value = "/students/{studentId}/transcript/export", produces = "text/html;charset=UTF-8")
    public ResponseEntity<String> exportTranscript(
            @PathVariable @Positive Long studentId,
            @RequestParam(required = false) @Positive Long academicYearId,
            Authentication a) {
        String html = service.exportTranscriptHtml(studentId, academicYearId, p(a));
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType("text/html;charset=UTF-8"))
                .body(html);
    }

    @GetMapping(value = "/students/{studentId}/report-card/pdf", produces = MediaType.APPLICATION_PDF_VALUE)
    public ResponseEntity<byte[]> exportStudentReportCardPdf(
            @PathVariable @Positive Long studentId,
            @RequestParam(required = false) @Positive Long termId,
            Authentication a) {
        return reportCardPdf.exportStudentReportCard(studentId, termId, p(a));
    }

    @GetMapping(value = "/classes/{classId}/report-cards/pdf", produces = MediaType.APPLICATION_PDF_VALUE)
    public ResponseEntity<byte[]> exportClassReportCardsPdf(
            @PathVariable @Positive Long classId,
            @RequestParam(required = false) @Positive Long termId,
            Authentication a) {
        return reportCardPdf.exportClassReportCards(classId, termId, p(a));
    }
}
