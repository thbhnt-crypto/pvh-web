package vn.edu.thptphanvanhon.backend.modules.exambank;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public final class ExamBankDtos {

    private ExamBankDtos() {}

    public record OptionDto(
            Long id,
            String label,
            String content,
            Boolean isCorrect
    ) {}

    public record OptionInput(
            @NotBlank String label,
            @NotBlank String content,
            Boolean isCorrect
    ) {}

    public record QuestionDto(
            long id,
            long version,
            String subjectId,
            String subjectName,
            int grade,
            String topic,
            String type,
            String content,
            List<OptionDto> options,
            String answerKey,
            String explanation,
            String difficulty,
            String source,
            String sourceRef,
            String sourceCitation,
            boolean hasQuestionImage,
            String questionImageUrl,
            boolean hasAnswerImage,
            String answerImageUrl,
            List<UUID> mediaFileIds,
            Long ownerId,
            String ownerName,
            String departmentId,
            String status,
            String reviewNotes,
            Instant createdAt,
            Instant updatedAt
    ) {}

    public record UpsertQuestionRequest(
            Long version,
            @NotBlank String subjectId,
            @Min(10) @Max(12) Integer grade,
            String topic,
            @NotBlank String type,
            String difficulty,
            @NotBlank String content,
            List<OptionInput> options,
            String answerKey,
            String explanation,
            List<UUID> mediaFileIds
    ) {}

    public record ReviewDecisionRequest(
            @NotBlank String action,
            String reviewNotes
    ) {}

    public record SourceSubjectCountDto(
            String subjectId,
            String subjectName,
            int vnhsgeCount,
            int teacherCount,
            int importCount,
            int totalCount
    ) {}

    public record SourcesSummaryDto(
            int totalQuestions,
            int totalVnhsgeQuestions,
            String vnhsgeCitation,
            String vnhsgeRepoUrl,
            List<SourceSubjectCountDto> bySubject
    ) {}

    public record ImportQuestionsResultDto(
            int importedCount,
            Map<String, Integer> byType,
            List<QuestionDto> items
    ) {}

    // --- Exams & Assignments ---

    public record ExamQuestionItemInput(
            @NotNull Long questionId,
            BigDecimal points
    ) {}

    public record UpsertExamRequest(
            Long version,
            @NotBlank String title,
            String description,
            @NotBlank String subjectId,
            @Min(10) @Max(12) Integer grade,
            Long termId,
            @NotBlank String examType,
            @Min(5) @Max(300) Integer durationMin,
            BigDecimal totalPoints,
            UUID fileId,
            List<ExamQuestionItemInput> questions
    ) {}

    public record MatrixRuleInput(
            @NotBlank String type,
            String difficulty,
            String topic,
            @Min(1) @Max(100) int count,
            BigDecimal pointsEach
    ) {}

    public record GenerateExamRequest(
            @NotBlank String title,
            String description,
            @NotBlank String subjectId,
            @Min(10) @Max(12) Integer grade,
            Long termId,
            @NotBlank String examType,
            @Min(5) @Max(300) Integer durationMin,
            BigDecimal totalPoints,
            Long seed,
            @NotEmpty List<MatrixRuleInput> matrix
    ) {}

    public record ExamQuestionItemDto(
            int ordinal,
            BigDecimal points,
            QuestionDto question
    ) {}

    public record ExamAssignmentDto(
            long id,
            long examId,
            long classId,
            String className,
            int gradeLevel,
            Instant openAt,
            Instant closeAt,
            int maxAttempts,
            boolean shuffleQuestions,
            boolean shuffleOptions,
            int submittedCount,
            Instant createdAt
    ) {}

    public record ExamSummaryDto(
            long id,
            long version,
            String title,
            String description,
            String subjectId,
            String subjectName,
            int grade,
            Long termId,
            String examType,
            int durationMin,
            BigDecimal totalPoints,
            int questionCount,
            String visibility,
            String status,
            UUID fileId,
            Long generatorSeed,
            Long ownerId,
            String ownerName,
            String departmentId,
            String reviewNotes,
            int assignedClassCount,
            int attemptCount,
            Instant createdAt,
            Instant updatedAt
    ) {}

    public record ExamDetailDto(
            ExamSummaryDto exam,
            List<ExamQuestionItemDto> questions,
            List<ExamAssignmentDto> assignments
    ) {}

    public record AssignExamRequest(
            @NotEmpty List<Long> classIds,
            @NotNull Instant openAt,
            @NotNull Instant closeAt,
            @Min(1) @Max(20) Integer maxAttempts,
            Boolean shuffleQuestions,
            Boolean shuffleOptions
    ) {}

    // --- Student Assignments, Timed Attempts & Grading ---

    public record StudentAssignedExamDto(
            long assignmentId,
            long examId,
            String title,
            String description,
            String subjectId,
            String subjectName,
            String examType,
            int durationMin,
            BigDecimal totalPoints,
            int questionCount,
            UUID fileId,
            long classId,
            String className,
            Instant openAt,
            Instant closeAt,
            String windowStatus,
            int maxAttempts,
            int attemptsUsed,
            Long activeAttemptId,
            BigDecimal bestScore
    ) {}

    public record AttemptQuestionDto(
            long questionId,
            int displayOrder,
            BigDecimal points,
            String type,
            String content,
            boolean hasQuestionImage,
            String questionImageUrl,
            List<OptionDto> options,
            String studentAnswer,
            Boolean isCorrect,
            BigDecimal earnedScore,
            String teacherComment,
            String answerKey,
            String explanation,
            String answerImageUrl
    ) {}

    public record AttemptDetailDto(
            long attemptId,
            long examId,
            Long assignmentId,
            String examTitle,
            String subjectId,
            String subjectName,
            String examType,
            int durationMin,
            BigDecimal totalPoints,
            long studentId,
            String studentCode,
            String studentName,
            String className,
            int attemptNo,
            Instant startedAt,
            Instant expiresAt,
            Instant submittedAt,
            long remainingSeconds,
            String status,
            boolean autoSubmittedByTimeout,
            BigDecimal autoScore,
            BigDecimal manualScore,
            BigDecimal finalScore,
            int pendingManualCount,
            List<AttemptQuestionDto> questions
    ) {}

    public record AnswerItemInput(
            @NotNull Long questionId,
            String answer
    ) {}

    public record SaveAnswersRequest(
            List<AnswerItemInput> answers
    ) {}

    public record AttemptSummaryRowDto(
            long attemptId,
            long examId,
            long studentId,
            String studentCode,
            String studentName,
            Long classId,
            String className,
            int attemptNo,
            Instant startedAt,
            Instant submittedAt,
            String status,
            BigDecimal autoScore,
            BigDecimal manualScore,
            BigDecimal finalScore,
            int pendingManualCount
    ) {}

    public record EssayGradeItemInput(
            @NotNull Long questionId,
            @NotNull BigDecimal score,
            String teacherComment
    ) {}

    public record GradeAttemptRequest(
            @NotEmpty List<EssayGradeItemInput> grades
    ) {}

    // --- Statistics & Student Practice Progress ---

    public record ScoreBucketDto(
            String bucket,
            double min,
            double max,
            int count
    ) {}

    public record QuestionAccuracyDto(
            long questionId,
            int ordinal,
            String type,
            String difficulty,
            String topic,
            BigDecimal points,
            int answeredCount,
            int fullCreditCount,
            double correctRatePercent,
            double averageEarnedPoints
    ) {}

    public record ExamStatisticsDto(
            long examId,
            String examTitle,
            String subjectId,
            BigDecimal totalPoints,
            Long classId,
            int totalSubmittedOrGraded,
            int gradedCount,
            int pendingManualCount,
            Double averageScore,
            Double medianScore,
            Double minScore,
            Double maxScore,
            Double passRatePercent,
            List<ScoreBucketDto> spectrum,
            List<QuestionAccuracyDto> questionStats
    ) {}

    public record SubjectProgressDto(
            String subjectId,
            String subjectName,
            int assignedCount,
            int completedExamsCount,
            int attemptsCount,
            Double averageScoreOn10
    ) {}

    public record WeakTopicDto(
            String subjectId,
            String topic,
            int questionsAttempted,
            double accuracyPercent
    ) {}

    public record StudentPracticeProgressDto(
            long studentId,
            String studentCode,
            String studentName,
            String className,
            int assignedExamsCount,
            int completedExamsCount,
            int totalAttemptsCount,
            double completionRatePercent,
            Double overallAverageOn10,
            List<SubjectProgressDto> bySubject,
            List<WeakTopicDto> weakTopics,
            List<AttemptSummaryRowDto> recentAttempts
    ) {}
}
