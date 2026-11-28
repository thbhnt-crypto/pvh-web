package vn.edu.thptphanvanhon.backend.modules.retest;

import tools.jackson.databind.JsonNode;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

final class RetestDtos {
    private RetestDtos() {}

    record Counts(int created, int existing) {}
    record Version(Long version) {}
    record ScheduleInput(Long version, OffsetDateTime startsAt, String location) {}
    record TrainingInput(Long version, String result, String notes, boolean guardianConfirmed) {}
    record ResultInput(Long version, BigDecimal score, String commentResult, String notes) {}
    record FinalizeInput(Long version, String reason) {}
    record Training(boolean required, String result, String notes, boolean guardianConfirmed, OffsetDateTime evaluatedAt) {}
    record Subject(String subjectId, String subjectName, String evaluationMode, BigDecimal originalScore,
                   String originalComment, OffsetDateTime startsAt, String location, BigDecimal score,
                   String commentResult, String notes) {}
    record Case(long studentId, String studentCode, String fullName, long classId, String className, int gradeLevel,
                long version, String status, String statusLabel, String originalLearningResult,
                String originalConductResult, String originalPromotionStatus, int absenceSessions,
                Training training, List<Subject> subjects, Integer latestRevision) {}
    record Schedule(long studentId, String studentCode, String fullName, long classId, String className,
                    String subjectId, String subjectName, OffsetDateTime startsAt, String location) {}
    record Preview(long version, boolean canFinalize, List<String> blockers, String learningResult, String conductResult,
                   int absenceSessions, String outcome) {}
    record Revision(int revision, long caseVersion, JsonNode before, JsonNode after, String outcome, String reason,
                    OffsetDateTime reviewedAt, Long reviewedBy) {}
}
