package vn.edu.thptphanvanhon.backend.modules.department;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public final class DepartmentDtos {
    private DepartmentDtos() {
    }

    public record LeaderSummary(
            Long userId,
            String staffCode,
            String fullName
    ) {
    }

    public record MemberDetailDto(
            Long userId,
            String staffCode,
            String fullName,
            String email,
            String phone,
            String position,
            String mainSubjectId,
            String mainSubjectName,
            String roleInDept
    ) {
    }

    public record DeptPermissionsDto(
            boolean canEditInfo,
            boolean canManageMembers,
            boolean canCreatePlan,
            boolean canReviewPlanAsHead,
            boolean canReviewPlanAsVp,
            boolean canManageMeetings
    ) {
    }

    public record DepartmentDetailDto(
            String id,
            String code,
            String name,
            String type,
            String description,
            String contactEmail,
            String contactPhone,
            int memberCount,
            LeaderSummary head,
            List<LeaderSummary> deputies,
            List<MemberDetailDto> members,
            DeptPermissionsDto permissions
    ) {
    }

    public record TeachingAssignmentView(
            Long assignmentId,
            Long academicYearId,
            String academicYearName,
            Long termId,
            String termName,
            Long classId,
            String className,
            int gradeLevel,
            String subjectId,
            String subjectName,
            Integer periodsPerWeek,
            Long teacherId,
            String teacherName
    ) {
    }

    public record CreatePlanRequest(
            Long academicYearId,
            @NotBlank @Size(max = 20) String planType,
            @NotBlank @Size(max = 16) String period,
            @NotBlank @Size(max = 32) String periodValue,
            @NotBlank @Size(max = 255) String title,
            @NotBlank @Size(max = 20000) String content,
            UUID fileId,
            @Min(0) @Max(100) Integer progressPercent,
            Boolean submitImmediately
    ) {
    }

    public record UpdatePlanRequest(
            @NotNull @PositiveOrZero Long version,
            @Size(max = 20) String planType,
            @Size(max = 16) String period,
            @Size(max = 32) String periodValue,
            @Size(max = 255) String title,
            @Size(max = 20000) String content,
            UUID fileId,
            @Min(0) @Max(100) Integer progressPercent
    ) {
    }

    public record ReviewPlanRequest(
            @NotNull @PositiveOrZero Long version,
            @NotBlank @Size(max = 24) String action,
            @Size(max = 2000) String reviewNotes
    ) {
    }

    public record DeptPlanDto(
            Long id,
            Long version,
            String departmentId,
            String departmentName,
            Long academicYearId,
            String academicYearName,
            String planType,
            String period,
            String periodValue,
            String title,
            String content,
            UUID fileId,
            String status,
            Long authorId,
            String authorName,
            Long headReviewerId,
            String headReviewerName,
            Instant headReviewedAt,
            Long reviewerId,
            String reviewerName,
            Instant reviewedAt,
            String reviewNotes,
            int progressPercent,
            Instant createdAt,
            Instant updatedAt
    ) {
    }

    public record MeetingAttendeeInput(
            @NotNull Long userId,
            @NotBlank String attendance,
            @Size(max = 500) String note
    ) {
    }

    public record MeetingAttendeeDto(
            Long userId,
            String fullName,
            String roleInDept,
            String attendance,
            String note
    ) {
    }

    public record CreateMeetingRequest(
            @NotNull Instant scheduledAt,
            @Size(max = 200) String location,
            @Size(max = 255) String title,
            @NotBlank @Size(max = 10000) String agenda,
            Long secretaryId
    ) {
    }

    public record UpdateMeetingRequest(
            @NotNull @PositiveOrZero Long version,
            Instant scheduledAt,
            @Size(max = 200) String location,
            @Size(max = 255) String title,
            @Size(max = 10000) String agenda,
            @Size(max = 20000) String minutes,
            UUID minutesFileId,
            @Size(max = 20) String status,
            Long secretaryId,
            List<MeetingAttendeeInput> attendees
    ) {
    }

    public record DeptMeetingDto(
            Long id,
            Long version,
            String departmentId,
            String departmentName,
            Instant scheduledAt,
            String location,
            String title,
            String agenda,
            String minutes,
            UUID minutesFileId,
            String status,
            Long secretaryId,
            String secretaryName,
            int presentCount,
            int totalAttendees,
            List<MeetingAttendeeDto> attendees
    ) {
    }

    public record DeptSummaryRef(
            String id,
            String code,
            String name,
            int memberCount
    ) {
    }

    public record PlansSummaryDto(
            int total,
            Map<String, Integer> byStatus,
            double averageProgressPercent
    ) {
    }

    public record MeetingsSummaryDto(
            int total,
            int doneCount,
            int scheduledCount,
            int cancelledCount,
            double attendanceRatePercent
    ) {
    }

    public record SubjectAverageDto(
            String subjectId,
            String subjectName,
            String evaluationMode,
            int studentCount,
            Double averageScore,
            Double passRatePercent
    ) {
    }

    public record DeptReportDto(
            DeptSummaryRef department,
            Long academicYearId,
            String academicYearName,
            PlansSummaryDto plansSummary,
            MeetingsSummaryDto meetingsSummary,
            int sharedExamsCount,
            List<SubjectAverageDto> subjectAverages
    ) {
    }
}
