package vn.edu.thptphanvanhon.backend.modules.staffleave;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public final class StaffLeaveDtos {
    private StaffLeaveDtos() {}

    public record StaffSubstitutionDto(
            Long id,
            Long leaveRequestId,
            LocalDate lessonDate,
            String session,
            String sessionLabel,
            int periodNo,
            Long classId,
            String className,
            String subjectId,
            String subjectName,
            Long originalTeacherId,
            String originalTeacherName,
            Long substituteTeacherId,
            String substituteTeacherName,
            Long lessonLogId,
            String status,
            String statusLabel,
            String note,
            Instant createdAt
    ) {}

    public record StaffLeaveDto(
            Long id,
            Long teacherId,
            String teacherName,
            String departmentId,
            String departmentName,
            String leaveType,
            String leaveTypeLabel,
            LocalDate fromDate,
            LocalDate toDate,
            String session,
            String sessionLabel,
            String reason,
            String status,
            String statusLabel,
            Long reviewerId,
            String reviewerName,
            String reviewNote,
            Instant reviewedAt,
            long substitutionCount,
            Long version,
            Instant createdAt,
            List<StaffSubstitutionDto> substitutions
    ) {}

    public record StaffLeaveSummaryDto(
            long total,
            long pending,
            long approved,
            long rejected,
            long assignedSubstitutions
    ) {}

    public record StaffLeaveListData(
            List<StaffLeaveDto> items,
            StaffLeaveSummaryDto summary
    ) {}

    public record CreateStaffLeaveRequest(
            String leaveType,
            LocalDate fromDate,
            LocalDate toDate,
            String session,
            String reason
    ) {}

    public record ReviewStaffLeaveRequest(
            String decision,
            String reviewNote,
            Long version
    ) {}

    public record SubstituteCandidateDto(
            Long teacherId,
            String teacherName,
            String subjectId,
            long priorSubCount,
            boolean available
    ) {}

    public record ImpactedLessonSuggestionDto(
            LocalDate lessonDate,
            int dayOfWeek,
            String session,
            String sessionLabel,
            int periodNo,
            Long classId,
            String className,
            String subjectId,
            String subjectName,
            boolean alreadyAssigned,
            Long assignedSubstituteId,
            String assignedSubstituteName,
            List<SubstituteCandidateDto> candidates
    ) {}

    public record AssignSubstitutionRequest(
            LocalDate lessonDate,
            String session,
            Integer periodNo,
            Long classId,
            String subjectId,
            Long substituteTeacherId,
            String note
    ) {}
}
