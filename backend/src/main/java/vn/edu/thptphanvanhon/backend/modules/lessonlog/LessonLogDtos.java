package vn.edu.thptphanvanhon.backend.modules.lessonlog;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

/**
 * Data Transfer Objects for M8 Electronic Lesson Log (Sổ đầu bài điện tử)
 * and Weekly Teaching Schedule (Lịch báo giảng).
 */
public final class LessonLogDtos {
    private LessonLogDtos() {}

    public record LessonWeekDto(
            int weekNumber,
            LocalDate startDate,
            LocalDate endDate,
            String label,
            @JsonProperty("isCurrent") boolean isCurrent) {}

    public record PeriodSlotDto(
            String session,
            String sessionLabel,
            int periodNo,
            String startTime,
            String endTime,
            String timeRange) {}

    public record RosterStudentDto(
            Long studentId,
            String studentCode,
            String fullName) {}

    public record PpctSuggestionDto(
            Long id,
            String subjectId,
            String subjectName,
            int gradeLevel,
            int grade,
            int termNumber,
            int ppctNumber,
            int lessonNo,
            String lessonTitle,
            String chapterTitle,
            String notes,
            int periodCount) {}

    public record LessonAbsenceDto(
            Long studentId,
            String studentCode,
            String studentName,
            String fullName,
            String absenceType,
            String absenceTypeLabel,
            String absenceStatus,
            String absenceStatusLabel,
            String note,
            String reason) {}

    public record LessonLogEntryDto(
            Long id,
            Long timetableEntryId,
            Long termId,
            Long weekId,
            int weekNumber,
            String weekStatus,
            String weekStatusLabel,
            boolean weekLocked,
            boolean unlockRequested,
            Long classId,
            String className,
            int grade,
            LocalDate lessonDate,
            int dayOfWeek,
            String dayLabel,
            String session,
            String sessionLabel,
            int periodNo,
            String timeRange,
            String subjectId,
            String subjectName,
            String kind,
            String kindLabel,
            String deliveryType,
            String deliveryTypeLabel,
            String lessonMode,
            String lessonModeLabel,
            Long scheduledTeacherId,
            String scheduledTeacherName,
            Long actualTeacherId,
            String actualTeacherName,
            Long roomId,
            String roomName,
            Integer ppctNumber,
            Integer ppctLessonNo,
            Integer suggestedPpctNo,
            String suggestedTitle,
            String plannedTitle,
            String teachingAids,
            String lessonTitle,
            List<LessonAbsenceDto> absentStudents,
            List<LessonAbsenceDto> absences,
            int absentCount,
            int presentCount,
            int totalStudents,
            String comment,
            String rating,
            String ratingLabel,
            String substituteReason,
            String status,
            String statusLabel,
            boolean signed,
            OffsetDateTime signedAt,
            String signedByName,
            boolean canEdit,
            long version) {}

    public record MyTodayDto(
            LocalDate date,
            int dayOfWeek,
            String dayLabel,
            List<LessonLogEntryDto> entries,
            Map<String, List<RosterStudentDto>> classRosters) {}

    public record LessonAbsenceInput(
            @NotNull @Positive Long studentId,
            @Pattern(regexp = "EXCUSED_ABSENCE|UNEXCUSED_ABSENCE|LATE|EXCUSED|UNEXCUSED") String absenceStatus,
            @Pattern(regexp = "EXCUSED|UNEXCUSED|LATE|EXCUSED_ABSENCE|UNEXCUSED_ABSENCE") String absenceType,
            @Size(max = 500) String reason,
            @Size(max = 500) String note) {}

    public record SaveLessonEntryInput(
            @Positive Long entryId,
            @Positive Long termId,
            @Min(1) @Max(45) Integer weekNumber,
            @Positive Long classId,
            LocalDate lessonDate,
            @Min(1) @Max(6) Integer dayOfWeek,
            @Pattern(regexp = "MORNING|AFTERNOON") String session,
            @Min(1) @Max(5) Integer periodNo,
            @Size(max = 32) String subjectId,
            @Positive Integer ppctNumber,
            @Positive Integer ppctLessonNo,
            @Size(max = 300) String lessonTitle,
            @Size(max = 300) String topic,
            @Size(max = 2000) String comment,
            @Pattern(regexp = "^$|A|B|C|D") String rating,
            Boolean sign,
            Boolean signed,
            @Size(max = 80) List<@Valid LessonAbsenceInput> absentStudents,
            @Size(max = 80) List<@Valid LessonAbsenceInput> absences,
            @Min(0) Long version) {}

    public record SignLessonLogInput(
            @Min(0) Long version) {}

    public record UpdateTeachingPlanInput(
            @Positive Integer ppctLessonNo,
            @Positive Integer ppctNumber,
            @Size(max = 300) String plannedTitle,
            @Size(max = 300) String lessonTitle,
            @Size(max = 500) String teachingAids,
            @Size(max = 500) String notes,
            @Min(0) Long version) {}

    public record TeachingScheduleRowDto(
            Long id,
            Long weekId,
            int weekNumber,
            int dayOfWeek,
            String dayLabel,
            LocalDate lessonDate,
            String session,
            String sessionLabel,
            int periodNo,
            String timeRange,
            Long classId,
            String className,
            String roomName,
            String subjectId,
            String subjectName,
            Long teacherId,
            String teacherName,
            String deliveryType,
            String deliveryTypeLabel,
            Integer ppctNumber,
            String lessonTitle,
            String notes,
            boolean signed,
            String status,
            String statusLabel,
            boolean canEdit,
            long version) {}

    public record TeachingPlanEntryDto(
            Long id,
            Long weekId,
            int weekNumber,
            String weekStatus,
            String weekStatusLabel,
            LocalDate lessonDate,
            int dayOfWeek,
            String dayLabel,
            String session,
            String sessionLabel,
            int periodNo,
            String timeRange,
            Long classId,
            String className,
            int grade,
            String subjectId,
            String subjectName,
            String kind,
            String kindLabel,
            String lessonMode,
            String lessonModeLabel,
            Long roomId,
            String roomName,
            Integer ppctLessonNo,
            Integer suggestedPpctNo,
            String suggestedTitle,
            String plannedTitle,
            String teachingAids,
            String lessonTitle,
            String status,
            String statusLabel,
            boolean canEdit,
            long version) {}

    public record TeachingPlanWeekDto(
            Long teacherId,
            String teacherCode,
            String teacherName,
            Long termId,
            int termNumber,
            String termName,
            String academicYearName,
            int weekNumber,
            LocalDate weekStart,
            LocalDate weekEnd,
            int totalPeriods,
            List<TeachingPlanEntryDto> entries) {}

    public record SubstituteLessonInput(
            @Positive Long actualTeacherId,
            @Positive Long teacherId,
            @Pattern(regexp = "REGULAR|SUBSTITUTE|MAKEUP") String deliveryType,
            @Size(max = 500) String reason) {}

    public record CreateMakeupLessonInput(
            @NotNull @Positive Long classId,
            @NotNull LocalDate lessonDate,
            @NotBlank @Pattern(regexp = "MORNING|AFTERNOON") String session,
            @NotNull @Min(1) @Max(5) Integer periodNo,
            @NotBlank @Size(max = 32) String subjectId,
            @NotNull @Positive Long actualTeacherId,
            @Positive Long roomId,
            @Size(max = 500) String reason) {}

    public record ApproveWeekInput(
            @Positive Long termId,
            @Min(1) @Max(45) Integer weekNumber,
            @Positive Long classId,
            LocalDate weekStart,
            @Size(max = 1000) String note,
            @Size(max = 1000) String reviewNotes,
            @Size(max = 1000) String homeroomNote) {}

    public record UnlockWeekInput(
            @Positive Long termId,
            @Min(1) @Max(45) Integer weekNumber,
            @NotNull @Positive Long classId,
            LocalDate weekStart,
            @Size(max = 1000) String reason) {}

    public record CreateUnlockRequestInput(
            @Positive Long weekId,
            @Positive Long termId,
            @Min(1) @Max(45) Integer weekNumber,
            @Positive Long classId,
            @Positive Long lessonLogId,
            @Positive Long entryId,
            @NotBlank @Size(max = 1000) String reason) {}

    public record ResolveUnlockRequestInput(
            @Pattern(regexp = "APPROVED|REJECTED") String decision,
            @Pattern(regexp = "APPROVED|REJECTED") String status,
            @Size(max = 1000) String reviewNote,
            @Size(max = 1000) String reviewNotes) {}

    public record UnlockRequestDto(
            Long id,
            Long weekId,
            Long termId,
            Long classId,
            String className,
            int weekNumber,
            LocalDate weekStart,
            LocalDate weekEnd,
            Long entryId,
            Long lessonLogId,
            LocalDate lessonDate,
            Integer periodNo,
            String session,
            String sessionLabel,
            String subjectName,
            Long requesterId,
            String requesterName,
            String reason,
            String status,
            String statusLabel,
            Long reviewerId,
            String reviewerName,
            String reviewedByName,
            String reviewNote,
            String reviewNotes,
            OffsetDateTime reviewedAt,
            OffsetDateTime createdAt,
            long version) {}

    public record WeekApprovalDto(
            Long id,
            Long termId,
            int weekNumber,
            LocalDate weekStartDate,
            LocalDate weekEndDate,
            LocalDate weekStart,
            LocalDate weekEnd,
            Long classId,
            String className,
            String homeroomTeacherName,
            int totalPeriods,
            int signedPeriods,
            int recordedUnsignedPeriods,
            int unrecordedPeriods,
            int substitutePeriods,
            int makeupPeriods,
            String status,
            String statusLabel,
            String approvedByName,
            OffsetDateTime approvedAt,
            String note,
            int unlockRequestCount) {}

    public record ClassWeekDto(
            Long weekId,
            Long classId,
            String className,
            int grade,
            Long homeroomTeacherId,
            String homeroomTeacherName,
            Long termId,
            int termNumber,
            String termName,
            int weekNumber,
            LocalDate weekStartDate,
            LocalDate weekEndDate,
            LocalDate weekStart,
            LocalDate weekEnd,
            String status,
            String statusLabel,
            String homeroomNote,
            String approvedByName,
            OffsetDateTime approvedAt,
            String reviewNotes,
            String reopenedByName,
            OffsetDateTime reopenedAt,
            String reopenReason,
            boolean canApprove,
            boolean canRequestUnlock,
            long version,
            WeekApprovalDto approval,
            List<PeriodSlotDto> periods,
            List<LessonLogEntryDto> entries,
            List<RosterStudentDto> classRoster,
            List<UnlockRequestDto> unlockRequests) {}

    public record TeacherLessonStatDto(
            Long teacherId,
            String teacherCode,
            String teacherName,
            String departmentName,
            int scheduledPeriods,
            int signedPeriods,
            int recordedUnsignedPeriods,
            int unrecordedPeriods,
            int substitutePeriods,
            int makeupPeriods,
            int totalLessons,
            int signedCount,
            int recordedCount,
            int pendingCount,
            int substituteCount,
            int makeupCount,
            int ratingA,
            int ratingB,
            int ratingC,
            int ratingD,
            double completionRate) {}

    public record ClassLessonStatDto(
            Long classId,
            String className,
            int grade,
            int gradeLevel,
            String homeroomTeacherName,
            int scheduledPeriods,
            int signedPeriods,
            int recordedUnsignedPeriods,
            int unrecordedPeriods,
            int substitutePeriods,
            int makeupPeriods,
            String weekStatus,
            String weekStatusLabel,
            int totalLessons,
            int signedCount,
            int recordedCount,
            int pendingCount,
            int approvedWeeksCount,
            int totalWeeksCount,
            int ratingA,
            int ratingB,
            int ratingC,
            int ratingD,
            int totalAbsences,
            double completionRate) {}

    public record LessonLogStatisticsDto(
            Long termId,
            String termName,
            int weekNumber,
            LocalDate weekStartDate,
            LocalDate weekEndDate,
            LocalDate fromDate,
            LocalDate toDate,
            int totalScheduledPeriods,
            int totalSignedPeriods,
            int totalRecordedUnsignedPeriods,
            int totalUnrecordedPeriods,
            int totalSubstitutePeriods,
            int totalMakeupPeriods,
            int approvedClassCount,
            int totalClassCount,
            int totalLessons,
            int signedCount,
            int recordedCount,
            int pendingCount,
            double completionRate,
            int substituteCount,
            int makeupCount,
            int approvedWeeksCount,
            int openWeeksCount,
            int pendingUnlockRequestsCount,
            int ratingACount,
            int ratingBCount,
            int ratingCCount,
            int ratingDCount,
            List<TeacherLessonStatDto> byTeacher,
            List<ClassLessonStatDto> byClass,
            List<WeekApprovalDto> weekApprovals,
            List<UnlockRequestDto> unlockRequests) {}
}
