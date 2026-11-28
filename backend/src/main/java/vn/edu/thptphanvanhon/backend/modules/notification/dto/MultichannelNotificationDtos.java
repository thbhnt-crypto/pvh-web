package vn.edu.thptphanvanhon.backend.modules.notification.dto;

import java.time.Instant;
import java.util.List;
import java.util.Map;

public final class MultichannelNotificationDtos {
    private MultichannelNotificationDtos() {}

    public record NotificationPreferenceDto(
            Long userId,
            boolean inAppEnabled,
            boolean emailEnabled,
            boolean smsEnabled,
            boolean zaloEnabled,
            boolean notifyGrades,
            boolean notifyAttendance,
            boolean notifyLibrary,
            boolean notifyFees,
            boolean notifyHealth,
            String phoneForSms,
            String zaloContact,
            Instant updatedAt,
            String simulationNotice
    ) {}

    public record UpdateNotificationPreferenceRequest(
            Boolean inAppEnabled,
            Boolean emailEnabled,
            Boolean smsEnabled,
            Boolean zaloEnabled,
            Boolean notifyGrades,
            Boolean notifyAttendance,
            Boolean notifyLibrary,
            Boolean notifyFees,
            Boolean notifyHealth,
            String phoneForSms,
            String zaloContact
    ) {}

    public record DeliveryDto(
            Long id,
            String dedupKey,
            String eventType,
            String eventTypeLabel,
            Long studentId,
            String studentCode,
            String studentName,
            Long recipientUserId,
            String recipientName,
            String channel,
            String channelLabel,
            String destination,
            String title,
            String body,
            String targetPath,
            String status,
            String statusLabel,
            boolean simulated,
            String providerNote,
            Instant createdAt,
            Instant sentAt,
            Instant readAt
    ) {}

    public record DispatchEventsRequest(
            List<String> eventTypes,
            Long classId
    ) {}

    public record DispatchResultDto(
            int createdCount,
            int skippedDuplicateCount,
            int skippedOptOutCount,
            Map<String, Integer> byChannel,
            String simulationNotice
    ) {}

    public record ChannelStatItem(
            String channel,
            String channelLabel,
            boolean simulated,
            long total,
            long readCount,
            double readRatePercent
    ) {}

    public record EventStatItem(
            String eventType,
            String eventTypeLabel,
            long total,
            long readCount,
            double readRatePercent
    ) {}

    public record NotificationStatsDto(
            long totalSent,
            long totalRead,
            double readRatePercent,
            List<ChannelStatItem> byChannel,
            List<EventStatItem> byEventType,
            String simulationNotice
    ) {}
}
