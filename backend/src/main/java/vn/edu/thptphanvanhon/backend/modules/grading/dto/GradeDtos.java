package vn.edu.thptphanvanhon.backend.modules.grading.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;

public final class GradeDtos {
    private GradeDtos() {}

    public record AssessmentInput(
            @NotNull Long classId,
            @NotNull Long termId,
            @NotBlank String subjectId,
            @NotBlank @Size(max = 128) String title,
            @NotBlank @Pattern(regexp = "ORAL|QUIZ15|TEST1|TX|MIDTERM|FINAL") String assessmentType) {}

    public record AssessmentDto(
            Long id, Long classId, Long termId, String subjectId, String subjectName,
            String title, String assessmentType, int weight, boolean published, long version) {}

    public record ScoreDto(
            Long id, Long assessmentId, Long studentId, String studentCode, String fullName,
            BigDecimal value, long version) {}

    public record ScoreInput(
            @NotNull Long studentId,
            @NotNull @DecimalMin("0") @DecimalMax("10") @Digits(integer = 2, fraction = 1) BigDecimal value,
            Long version) {}

    public record ScoreBatch(
            @NotNull Long assessmentId,
            @Min(0) long version,
            @NotEmpty @Size(max = 100) List<@Valid ScoreInput> scores) {}

    public record GradebookDto(
            Long classId, Long termId, String subjectId,
            List<AssessmentDto> assessments, List<ScoreDto> scores, Map<Long, BigDecimal> averages) {}

    public record StudentGradeCell(
            Long assessmentId, String title, String assessmentType, int weight, boolean published, BigDecimal value) {}

    public record SubjectGrade(
            String subjectId, String subjectName, List<StudentGradeCell> assessments, BigDecimal average) {}

    public record StudentGrades(
            Long studentId, Long termId, String formula, List<SubjectGrade> subjects) {}

    public record ChangeInput(
            @NotNull Long scoreId,
            @Min(0) long version,
            @DecimalMin("0") @DecimalMax("10") @Digits(integer = 2, fraction = 1) BigDecimal newValue,
            @NotBlank @Size(max = 2000) String reason,
            UUID evidenceFileId,
            @Pattern(regexp = "DAT|CHUA_DAT") String newCommentValue) {
        public ChangeInput(Long scoreId, long version, BigDecimal newValue, String reason, UUID evidenceFileId) {
            this(scoreId, version, newValue, reason, evidenceFileId, null);
        }
    }

    public record ResolveInput(
            @Min(0) long version,
            @NotBlank @Pattern(regexp = "APPROVED|REJECTED") String status,
            @NotBlank @Size(max = 2000) String reviewNotes) {}

    public record ChangeDto(
            Long id, Long scoreId, Long studentId, String studentName, String subjectName, String assessmentTitle,
            BigDecimal oldValue, BigDecimal newValue, String oldCommentValue, String newCommentValue,
            String reason, Long requesterId, UUID evidenceFileId, String status,
            Long reviewerId, String reviewNotes, Instant reviewedAt, long version) {}

    public record ScheduleInput(
            @NotBlank @Size(max = 128) String title, Long classId, String subjectId, Long teacherId,
            @NotNull Instant startAt, @NotNull Instant endAt,
            @Min(1) @Max(15) Integer periodNumber, @Size(max = 128) String location,
            @Size(max = 4000) String notes, UUID fileId, @Min(0) long version) {}

    public record ScheduleDto(
            Long id, String kind, String title, Long classId, String className, String subjectId, String subjectName,
            Long teacherId, String teacherName, Instant startAt, Instant endAt, Integer periodNumber,
            String location, String notes, UUID fileId, long version) {}
}
