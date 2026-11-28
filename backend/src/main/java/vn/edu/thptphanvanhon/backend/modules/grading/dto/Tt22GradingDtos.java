package vn.edu.thptphanvanhon.backend.modules.grading.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public final class Tt22GradingDtos {
    private Tt22GradingDtos() {}

    public record InitializeGradebookInput(@NotNull @Positive Long termId) {}

    public record CellScoreInput(
            @NotNull @Positive Long studentId,
            @NotNull @Positive Long assessmentId,
            @NotNull @Min(1) @Max(2) Integer attempt,
            @DecimalMin("0") @DecimalMax("10") @Digits(integer = 2, fraction = 1) BigDecimal value,
            @Pattern(regexp = "NONE|EXCUSED|UNEXCUSED") String absenceType,
            @Size(max = 500) String absenceReason,
            @Pattern(regexp = "DAT|CHUA_DAT") String commentValue,
            @Min(0) Long version) {}

    public record SaveGradebookScoresInput(
            @NotNull @Positive Long termId,
            @Min(0) long version,
            @NotEmpty @Size(max = 500) List<@Valid CellScoreInput> scores) {}

    public record GradebookStatusInput(
            @NotNull @Positive Long termId,
            @Min(0) long version,
            @NotBlank @Pattern(regexp = "LOCK|REOPEN|PUBLISH") String action,
            @Size(max = 2000) String reason) {}

    public record ConductInput(
            @NotNull @Positive Long termId,
            @Min(0) long version,
            @NotBlank @Pattern(regexp = "TOT|KHA|DAT|CHUA_DAT") String conductResult,
            @Size(max = 2000) String homeroomComment) {}

    public record SignTranscriptInput(@NotNull @Min(1) Integer revision) {}

    public record ColumnDto(
            Long assessmentId,
            String key,
            String kind,
            int ordinal,
            String title,
            LocalDate scheduledDate,
            int maxAttempts,
            boolean studyTopic) {
        public ColumnDto(
                Long assessmentId,
                String key,
                String kind,
                int ordinal,
                String title,
                LocalDate scheduledDate,
                int maxAttempts) {
            this(assessmentId, key, kind, ordinal, title, scheduledDate, maxAttempts, false);
        }
    }

    public record StudentCellDto(
            Long scoreId,
            Long assessmentId,
            int attempt,
            BigDecimal value,
            String absenceType,
            String absenceReason,
            String commentValue,
            long version) {}

    public record SubjectResultValueDto(
            BigDecimal average,
            String commentValue,
            boolean complete) {}

    public record GradebookStudentDto(
            Long studentId,
            String studentCode,
            String fullName,
            List<StudentCellDto> scores,
            SubjectResultValueDto result) {}

    public record GradebookPermissionsDto(
            boolean canInitialize,
            boolean canEditScores,
            boolean canLock,
            boolean canReopen,
            boolean canPublish) {}

    public record Tt22GradebookDto(
            Long classId,
            String className,
            Long termId,
            String subjectId,
            String subjectName,
            String evaluationMode,
            int periodsPerYear,
            int txCount,
            String status,
            long version,
            Instant lockedAt,
            Instant publishedAt,
            List<ColumnDto> columns,
            List<GradebookStudentDto> students,
            GradebookPermissionsDto permissions) {}

    public record SubjectTermEntryDto(
            Long termId,
            int termNumber,
            BigDecimal average,
            String commentValue,
            boolean complete,
            boolean published,
            List<BigDecimal> txScores,
            BigDecimal gkScore,
            BigDecimal ckScore) {}

    public record TranscriptSubjectDto(
            String subjectId,
            String subjectName,
            String evaluationMode,
            List<SubjectTermEntryDto> terms,
            SubjectResultValueDto year) {}

    public record TermSummaryDto(
            Long termId,
            int termNumber,
            String learningResult,
            String conductResult,
            String title,
            Integer excusedAbsences,
            Integer unexcusedAbsences,
            String homeroomComment,
            long version,
            Instant lockedAt) {}

    public record AnnualSummaryDto(
            String learningResult,
            String conductResult,
            String title,
            String promotionStatus,
            Boolean requiresSummerConduct,
            Boolean requiresRetest,
            Integer excusedAbsences,
            Integer unexcusedAbsences,
            String homeroomComment,
            Instant lockedAt) {
        public AnnualSummaryDto(
                String learningResult,
                String conductResult,
                String title,
                String promotionStatus,
                Integer excusedAbsences,
                Integer unexcusedAbsences,
                String homeroomComment,
                Instant lockedAt) {
            this(learningResult, conductResult, title, promotionStatus, null, null,
                    excusedAbsences, unexcusedAbsences, homeroomComment, lockedAt);
        }
    }

    public record SignoffDto(
            int revision,
            String status,
            Long signedBy,
            String signedByName,
            Instant signedAt) {}

    public record TranscriptPermissionsDto(
            boolean canSign,
            boolean canExport) {}

    public record TranscriptYearDto(
            Long academicYearId,
            String academicYearName,
            Long classId,
            String className,
            int grade,
            List<TranscriptSubjectDto> subjects,
            List<TermSummaryDto> terms,
            AnnualSummaryDto annual,
            SignoffDto signoff,
            TranscriptPermissionsDto permissions) {}

    public record TranscriptStudentInfoDto(
            Long id,
            String studentCode,
            String moetStudentId,
            String fullName,
            LocalDate dateOfBirth) {}

    public record TranscriptDto(
            TranscriptStudentInfoDto student,
            List<TranscriptYearDto> years) {}

    public record ClassSubjectSummaryDto(
            String subjectId,
            String subjectName,
            String evaluationMode,
            BigDecimal average,
            String commentValue,
            boolean complete) {}

    public record ClassStudentResultDto(
            Long studentId,
            String studentCode,
            String fullName,
            String learningResult,
            String conductResult,
            String title,
            Integer excusedAbsences,
            Integer unexcusedAbsences,
            String homeroomComment,
            Instant lockedAt,
            long version,
            List<ClassSubjectSummaryDto> subjects) {}

    public record ClassResultsDto(
            Long classId,
            String className,
            Long termId,
            int termNumber,
            Long academicYearId,
            String academicYearName,
            boolean canEditConduct,
            List<ClassStudentResultDto> students) {}
}
