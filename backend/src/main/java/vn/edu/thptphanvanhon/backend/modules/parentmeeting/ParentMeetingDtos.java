package vn.edu.thptphanvanhon.backend.modules.parentmeeting;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

public final class ParentMeetingDtos {
    private ParentMeetingDtos() {}

    public record MeetingParticipantDto(
            Long id,
            Long studentId,
            String studentCode,
            String studentName,
            Long guardianUserId,
            String guardianName,
            String rsvpStatus,
            String rsvpStatusLabel,
            String rsvpNote,
            Instant rsvpAt,
            String attendanceStatus,
            String attendanceStatusLabel,
            String attendeeName,
            String attendanceNote
    ) {}

    public record ParentMeetingDto(
            Long id,
            Long yearId,
            Long classId,
            String className,
            String homeroomTeacherName,
            String phase,
            String phaseLabel,
            String title,
            LocalDate meetingDate,
            LocalTime startTime,
            LocalTime endTime,
            String location,
            String agenda,
            String minutes,
            String status,
            String statusLabel,
            long invitedCount,
            long rsvpYesCount,
            long attendedCount,
            boolean hasMinutes,
            String myRsvpStatus,
            String myRsvpStatusLabel,
            Instant invitationsSentAt,
            Long version,
            List<MeetingParticipantDto> participants
    ) {}

    public record ParentMeetingSummaryDto(
            long total,
            long scheduled,
            long completed,
            double averageAttendanceRate
    ) {}

    public record ParentMeetingListData(
            List<ParentMeetingDto> items,
            ParentMeetingSummaryDto summary
    ) {}

    public record CreateParentMeetingRequest(
            Long yearId,
            Long classId,
            String phase,
            String title,
            LocalDate meetingDate,
            LocalTime startTime,
            LocalTime endTime,
            String location,
            String agenda
    ) {}

    public record SubmitRsvpRequest(
            Long studentId,
            String rsvpStatus,
            String note
    ) {}

    public record AttendanceUpdateItem(
            Long studentId,
            String attendanceStatus,
            String attendeeName,
            String note
    ) {}

    public record UpdateAttendanceRequest(
            Long version,
            List<AttendanceUpdateItem> items
    ) {}

    public record SaveMinutesRequest(
            Long version,
            String minutes,
            String status
    ) {}

    public record SendInvitationsResultDto(
            Long meetingId,
            int studentsInvited,
            int notificationsCreated,
            int skippedDuplicates,
            Instant invitationsSentAt
    ) {}
}
