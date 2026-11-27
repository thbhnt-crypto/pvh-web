package vn.edu.thptphanvanhon.backend.modules.exambank;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.core.common.PageMeta;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.exambank.ExamBankDtos.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/exambank")
@RequiredArgsConstructor
public class ExamBankController {

    private final ExamBankService service;
    private final QuestionFileImporter fileImporter;
    private final AcademicAccess access;

    private UserPrincipal viewer(Authentication auth) {
        return access.principal(auth);
    }

    private static <T> ApiResponse<List<T>> paged(Page<T> p) {
        return ApiResponse.ok(p.getContent(), new PageMeta(
                p.getNumber(), p.getSize(), p.getTotalElements(), p.getTotalPages()
        ));
    }

    // --- 1. Question Bank ---

    @GetMapping("/questions")
    public ApiResponse<List<QuestionDto>> listQuestions(
            Authentication auth,
            @RequestParam(required = false) String subjectId,
            @RequestParam(required = false) Integer grade,
            @RequestParam(required = false) String topic,
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String difficulty,
            @RequestParam(required = false) String source,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String departmentId,
            @RequestParam(required = false) Boolean ownerOnly,
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return paged(service.listQuestions(
                viewer(auth), subjectId, grade, topic, type, difficulty, source, status, departmentId, ownerOnly, q, page, size));
    }

    @GetMapping("/questions/sources-summary")
    public ApiResponse<SourcesSummaryDto> getSourcesSummary(Authentication auth) {
        return ApiResponse.ok(service.getSourcesSummary(viewer(auth)));
    }

    @GetMapping("/questions/import-template")
    public ResponseEntity<byte[]> downloadImportTemplate(
            Authentication auth,
            @RequestParam(defaultValue = "XLSX") String format) {
        viewer(auth);
        QuestionFileImporter.TemplateFile tpl = fileImporter.buildTemplate(format);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_TYPE, tpl.contentType())
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + tpl.filename() + "\"")
                .body(tpl.bytes());
    }

    @PostMapping(value = "/questions/import", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ApiResponse<ImportQuestionsResultDto>> importQuestions(
            Authentication auth,
            @RequestParam("file") MultipartFile file,
            @RequestParam(required = false) String format,
            @RequestParam String subjectId,
            @RequestParam(defaultValue = "12") Integer grade,
            @RequestParam(required = false) String topic) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.created(service.importQuestions(viewer(auth), file, format, subjectId, grade, topic)));
    }

    @GetMapping("/questions/{id}")
    public ApiResponse<QuestionDto> getQuestion(Authentication auth, @PathVariable long id) {
        return ApiResponse.ok(service.getQuestion(viewer(auth), id));
    }

    @GetMapping("/questions/{id}/media/{slot}")
    public ResponseEntity<byte[]> streamQuestionMedia(
            Authentication auth, @PathVariable long id, @PathVariable String slot) {
        return service.streamQuestionMedia(viewer(auth), id, slot);
    }

    @PostMapping("/questions")
    public ResponseEntity<ApiResponse<QuestionDto>> createQuestion(
            Authentication auth, @Valid @RequestBody UpsertQuestionRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.created(service.createQuestion(viewer(auth), req)));
    }

    @PutMapping("/questions/{id}")
    public ApiResponse<QuestionDto> updateQuestion(
            Authentication auth, @PathVariable long id, @Valid @RequestBody UpsertQuestionRequest req) {
        return ApiResponse.ok(service.updateQuestion(viewer(auth), id, req));
    }

    @DeleteMapping("/questions/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteQuestion(Authentication auth, @PathVariable long id) {
        service.deleteQuestion(viewer(auth), id);
    }

    @PostMapping("/questions/{id}/share")
    public ApiResponse<QuestionDto> shareQuestion(Authentication auth, @PathVariable long id) {
        return ApiResponse.ok(service.shareQuestion(viewer(auth), id));
    }

    @PostMapping("/questions/{id}/review")
    public ApiResponse<QuestionDto> reviewQuestion(
            Authentication auth, @PathVariable long id, @Valid @RequestBody ReviewDecisionRequest req) {
        return ApiResponse.ok(service.reviewQuestion(viewer(auth), id, req));
    }

    // --- 2. Exams & Class Assignments ---

    @GetMapping("/exams")
    public ApiResponse<List<ExamSummaryDto>> listExams(
            Authentication auth,
            @RequestParam(required = false) String subjectId,
            @RequestParam(required = false) Integer grade,
            @RequestParam(required = false) Long termId,
            @RequestParam(required = false) String examType,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String visibility,
            @RequestParam(required = false) String departmentId,
            @RequestParam(required = false) Boolean ownerOnly,
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return paged(service.listExams(
                viewer(auth), subjectId, grade, termId, examType, status, visibility, departmentId, ownerOnly, q, page, size));
    }

    @GetMapping("/exams/{examId}")
    public ApiResponse<ExamDetailDto> getExamDetail(Authentication auth, @PathVariable long examId) {
        return ApiResponse.ok(service.getExamDetail(viewer(auth), examId));
    }

    @PostMapping("/exams")
    public ResponseEntity<ApiResponse<ExamDetailDto>> createExam(
            Authentication auth, @Valid @RequestBody UpsertExamRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.created(service.createExam(viewer(auth), req)));
    }

    @PostMapping("/exams/generate")
    public ResponseEntity<ApiResponse<ExamDetailDto>> generateExam(
            Authentication auth, @Valid @RequestBody GenerateExamRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.created(service.generateExamFromMatrix(viewer(auth), req)));
    }

    @PutMapping("/exams/{examId}")
    public ApiResponse<ExamDetailDto> updateExam(
            Authentication auth, @PathVariable long examId, @Valid @RequestBody UpsertExamRequest req) {
        return ApiResponse.ok(service.updateExam(viewer(auth), examId, req));
    }

    @DeleteMapping("/exams/{examId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteExam(Authentication auth, @PathVariable long examId) {
        service.deleteExam(viewer(auth), examId);
    }

    @PostMapping("/exams/{examId}/share")
    public ApiResponse<ExamSummaryDto> shareExam(Authentication auth, @PathVariable long examId) {
        return ApiResponse.ok(service.shareExam(viewer(auth), examId));
    }

    @PostMapping("/exams/{examId}/review")
    public ApiResponse<ExamSummaryDto> reviewExam(
            Authentication auth, @PathVariable long examId, @Valid @RequestBody ReviewDecisionRequest req) {
        return ApiResponse.ok(service.reviewExam(viewer(auth), examId, req));
    }

    @GetMapping("/exams/{examId}/assignments")
    public ApiResponse<List<ExamAssignmentDto>> listAssignments(Authentication auth, @PathVariable long examId) {
        return ApiResponse.ok(service.listAssignments(viewer(auth), examId));
    }

    @PostMapping("/exams/{examId}/assignments")
    public ResponseEntity<ApiResponse<List<ExamAssignmentDto>>> assignExam(
            Authentication auth, @PathVariable long examId, @Valid @RequestBody AssignExamRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.created(service.assignExamToClasses(viewer(auth), examId, req)));
    }

    @DeleteMapping("/assignments/{assignmentId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteAssignment(Authentication auth, @PathVariable long assignmentId) {
        service.deleteAssignment(viewer(auth), assignmentId);
    }

    // --- 3. Student Timed Attempts & Grading ---

    @GetMapping("/student/assignments")
    public ApiResponse<List<StudentAssignedExamDto>> listStudentAssignments(
            Authentication auth, @RequestParam(required = false) String subjectId) {
        return ApiResponse.ok(service.listStudentAssignments(viewer(auth), subjectId));
    }

    @PostMapping("/assignments/{assignmentId}/attempts")
    public ResponseEntity<ApiResponse<AttemptDetailDto>> startAttempt(
            Authentication auth, @PathVariable long assignmentId) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.created(service.startOrResumeAttempt(viewer(auth), assignmentId)));
    }

    @GetMapping("/attempts/{attemptId}")
    public ApiResponse<AttemptDetailDto> getAttempt(Authentication auth, @PathVariable long attemptId) {
        return ApiResponse.ok(service.getAttempt(viewer(auth), attemptId));
    }

    @PutMapping("/attempts/{attemptId}/answers")
    public ApiResponse<AttemptDetailDto> saveDraftAnswers(
            Authentication auth, @PathVariable long attemptId, @RequestBody(required = false) SaveAnswersRequest req) {
        return ApiResponse.ok(service.saveDraftAnswers(viewer(auth), attemptId, req));
    }

    @PostMapping("/attempts/{attemptId}/submit")
    public ApiResponse<AttemptDetailDto> submitAttempt(
            Authentication auth, @PathVariable long attemptId, @RequestBody(required = false) SaveAnswersRequest req) {
        return ApiResponse.ok(service.submitAttempt(viewer(auth), attemptId, req));
    }

    @GetMapping("/exams/{examId}/attempts")
    public ApiResponse<List<AttemptSummaryRowDto>> listExamAttempts(
            Authentication auth,
            @PathVariable long examId,
            @RequestParam(required = false) Long classId,
            @RequestParam(required = false) String status) {
        return ApiResponse.ok(service.listExamAttempts(viewer(auth), examId, classId, status));
    }

    @PostMapping("/attempts/{attemptId}/grade")
    public ApiResponse<AttemptDetailDto> gradeEssayAttempt(
            Authentication auth, @PathVariable long attemptId, @Valid @RequestBody GradeAttemptRequest req) {
        return ApiResponse.ok(service.gradeEssayAttempt(viewer(auth), attemptId, req));
    }

    // --- 4. Statistics & Student Practice Progress ---

    @GetMapping("/exams/{examId}/statistics")
    public ApiResponse<ExamStatisticsDto> getExamStatistics(
            Authentication auth, @PathVariable long examId, @RequestParam(required = false) Long classId) {
        return ApiResponse.ok(service.getExamStatistics(viewer(auth), examId, classId));
    }

    @GetMapping("/student/progress")
    public ApiResponse<StudentPracticeProgressDto> getMyProgress(
            Authentication auth, @RequestParam(required = false) String subjectId) {
        return ApiResponse.ok(service.getMyProgress(viewer(auth), subjectId));
    }

    @GetMapping("/stats/students/{studentId}")
    public ApiResponse<StudentPracticeProgressDto> getStudentProgress(
            Authentication auth, @PathVariable long studentId, @RequestParam(required = false) String subjectId) {
        return ApiResponse.ok(service.getStudentProgress(viewer(auth), studentId, subjectId));
    }
}
