package vn.edu.thptphanvanhon.backend.modules.transfer;

import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.transfer.TransferDtos.*;

@RestController
@RequiredArgsConstructor
public class TransferExcelController {

    private final GradingExcelService gradingExcel;
    private final TimetableExcelService timetableExcel;
    private final LibraryExcelService libraryExcel;
    private final AcademicAccess access;

    // --- Phần B: Sổ điểm & Bảng tổng kết lớp ---

    @GetMapping("/api/v1/grading/gradebooks/{classId}/{subjectId}/export")
    public ResponseEntity<byte[]> exportGradebook(
            @PathVariable Long classId,
            @PathVariable String subjectId,
            @RequestParam Long termId,
            Authentication auth) {
        return gradingExcel.exportGradebook(classId, subjectId, termId, access.principal(auth));
    }

    @GetMapping("/api/v1/grading/gradebooks/{classId}/{subjectId}/template")
    public ResponseEntity<byte[]> exportGradebookTemplate(
            @PathVariable Long classId,
            @PathVariable String subjectId,
            @RequestParam Long termId,
            Authentication auth) {
        return gradingExcel.exportGradebookTemplate(classId, subjectId, termId, access.principal(auth));
    }

    @PostMapping(
            value = "/api/v1/grading/gradebooks/{classId}/{subjectId}/import/preview",
            consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<GradebookImportPreviewDto> previewGradebookImport(
            @PathVariable Long classId,
            @PathVariable String subjectId,
            @RequestParam(value = "termId", required = false) Long termId,
            @RequestParam(value = "file", required = false) MultipartFile file,
            Authentication auth) {
        return ApiResponse.ok(gradingExcel.previewGradebookImport(
                classId, subjectId, termId, file, access.principal(auth)));
    }

    @PostMapping(
            value = "/api/v1/grading/gradebooks/{classId}/{subjectId}/import/confirm",
            consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<GradebookImportResultDto> confirmGradebookImport(
            @PathVariable Long classId,
            @PathVariable String subjectId,
            @RequestParam(value = "termId", required = false) Long termId,
            @RequestParam(value = "version", required = false) Long version,
            @RequestParam(value = "previewToken", required = false) String previewToken,
            @RequestParam(value = "file", required = false) MultipartFile file,
            Authentication auth) {
        return ApiResponse.ok(gradingExcel.confirmGradebookImport(
                classId, subjectId, termId, version, previewToken, file, access.principal(auth)));
    }

    @GetMapping("/api/v1/grading/classes/{classId}/results/export")
    public ResponseEntity<byte[]> exportClassResults(
            @PathVariable Long classId,
            @RequestParam(value = "scope", required = false) String scope,
            @RequestParam(value = "termId", required = false) Long termId,
            Authentication auth) {
        return gradingExcel.exportClassResults(classId, scope, termId, access.principal(auth));
    }

    // --- Phần C: Thời khóa biểu ---

    @GetMapping("/api/v1/timetable/versions/{versionId}/export")
    public ResponseEntity<byte[]> exportTimetableVersion(
            @PathVariable Long versionId,
            @RequestParam(value = "mode", required = false, defaultValue = "CLASS") String mode,
            @RequestParam(value = "classId", required = false) Long classId,
            @RequestParam(value = "teacherId", required = false) Long teacherId,
            Authentication auth) {
        return timetableExcel.exportVersion(versionId, mode, classId, teacherId, access.principal(auth));
    }

    @GetMapping("/api/v1/timetable/export")
    public ResponseEntity<byte[]> exportPublishedTimetable(
            @RequestParam(value = "termId", required = false) Long termId,
            @RequestParam(value = "mode", required = false, defaultValue = "CLASS") String mode,
            @RequestParam(value = "classId", required = false) Long classId,
            @RequestParam(value = "teacherId", required = false) Long teacherId,
            Authentication auth) {
        return timetableExcel.exportPublishedByTerm(termId, mode, classId, teacherId, access.principal(auth));
    }

    // --- Phần D: Thư viện sách giấy ---

    @GetMapping("/api/v1/library/excel/books/template")
    public ResponseEntity<byte[]> exportLibraryBooksTemplate(Authentication auth) {
        return libraryExcel.exportBooksTemplate(access.principal(auth));
    }

    @PostMapping(
            value = "/api/v1/library/excel/books/import/preview",
            consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<BookImportPreviewDto> previewLibraryBooksImport(
            @RequestParam(value = "file", required = false) MultipartFile file,
            Authentication auth) {
        return ApiResponse.ok(libraryExcel.previewBooksImport(file, access.principal(auth)));
    }

    @PostMapping(
            value = "/api/v1/library/excel/books/import/confirm",
            consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<BookImportResultDto> confirmLibraryBooksImport(
            @RequestParam(value = "previewToken", required = false) String previewToken,
            @RequestParam(value = "file", required = false) MultipartFile file,
            Authentication auth) {
        return ApiResponse.ok(libraryExcel.confirmBooksImport(previewToken, file, access.principal(auth)));
    }

    @GetMapping("/api/v1/library/excel/overdue/export")
    public ResponseEntity<byte[]> exportLibraryOverdue(Authentication auth) {
        return libraryExcel.exportOverdueLoans(access.principal(auth));
    }

    @GetMapping("/api/v1/library/excel/statistics/export")
    public ResponseEntity<byte[]> exportLibraryStatistics(Authentication auth) {
        return libraryExcel.exportStatistics(access.principal(auth));
    }
}
