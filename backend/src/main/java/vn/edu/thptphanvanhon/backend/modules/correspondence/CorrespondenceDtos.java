package vn.edu.thptphanvanhon.backend.modules.correspondence;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

public final class CorrespondenceDtos {
    private CorrespondenceDtos() {}

    public record CorrespondenceDocDto(
            Long id,
            String direction,
            String directionLabel,
            int registerYear,
            int registerSeq,
            String registerNo,
            String documentCode,
            String agency,
            String summary,
            LocalDate documentDate,
            LocalDate receivedDate,
            LocalDate dueDate,
            Long assigneeId,
            String assigneeName,
            String attachmentName,
            String status,
            String statusLabel,
            boolean overdue,
            String resolutionNote,
            Instant completedAt,
            Long version,
            Instant createdAt
    ) {}

    public record CorrespondenceSummaryDto(
            long total,
            long incomingCount,
            long outgoingCount,
            long inProgressCount,
            long overdueCount
    ) {}

    public record CorrespondenceListData(
            List<CorrespondenceDocDto> items,
            CorrespondenceSummaryDto summary
    ) {}

    public record CreateCorrespondenceRequest(
            String direction,
            String registerNo,
            String documentCode,
            String agency,
            String summary,
            LocalDate documentDate,
            LocalDate receivedDate,
            LocalDate dueDate,
            Long assigneeId,
            String attachmentName
    ) {}

    public record AssignCorrespondenceRequest(
            Long assigneeId,
            LocalDate dueDate,
            String note,
            Long version
    ) {}

    public record CompleteCorrespondenceRequest(
            String resolutionNote,
            Long version
    ) {}

    public record WorkCalendarEventDto(
            Long id,
            LocalDate weekStart,
            LocalDate eventDate,
            LocalTime startTime,
            LocalTime endTime,
            String title,
            String location,
            Long leadUserId,
            String leadName,
            String participants,
            String scope,
            String scopeLabel,
            String notes,
            Long version
    ) {}

    public record WorkCalendarSummaryDto(
            long totalEvents,
            long bghEvents,
            long wholeSchoolEvents
    ) {}

    public record WorkCalendarListData(
            List<WorkCalendarEventDto> items,
            WorkCalendarSummaryDto summary
    ) {}

    public record UpsertWorkCalendarRequest(
            LocalDate weekStart,
            LocalDate eventDate,
            LocalTime startTime,
            LocalTime endTime,
            String title,
            String location,
            Long leadUserId,
            String participants,
            String scope,
            String notes,
            Long version
    ) {}
}
