package vn.edu.thptphanvanhon.backend.modules.facility;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public final class FacilityDtos {
    private FacilityDtos() {}

    public record RoomSummaryDto(
            Long id,
            String code,
            String name,
            String type,
            String typeLabel,
            Integer capacity,
            long assetCount,
            long openTicketsCount
    ) {}

    public record FacilityAssetDto(
            Long id,
            String assetCode,
            String name,
            String category,
            String categoryLabel,
            Long roomId,
            String roomCode,
            String roomName,
            int quantity,
            int yearInUse,
            long unitValueVnd,
            String conditionStatus,
            String conditionStatusLabel,
            boolean bookable,
            String notes,
            Long version,
            Instant updatedAt
    ) {}

    public record CreateAssetRequest(
            String assetCode,
            String name,
            String category,
            Long roomId,
            Integer quantity,
            Integer yearInUse,
            Long unitValueVnd,
            String conditionStatus,
            Boolean bookable,
            String notes
    ) {}

    public record UpdateAssetRequest(
            String name,
            String category,
            Long roomId,
            Integer quantity,
            Integer yearInUse,
            Long unitValueVnd,
            String conditionStatus,
            Boolean bookable,
            String notes,
            Long version
    ) {}

    public record FacilityBookingDto(
            Long id,
            Long roomId,
            String roomCode,
            String roomName,
            Long assetId,
            String assetCode,
            String assetName,
            LocalDate bookingDate,
            String session,
            String sessionLabel,
            int startPeriod,
            int endPeriod,
            String purpose,
            Long classId,
            String className,
            Long bookedBy,
            String bookedByName,
            String status,
            String statusLabel,
            Instant createdAt
    ) {}

    public record CreateBookingRequest(
            Long roomId,
            Long assetId,
            LocalDate bookingDate,
            String session,
            Integer startPeriod,
            Integer endPeriod,
            String purpose,
            Long classId
    ) {}

    public record MaintenanceTicketDto(
            Long id,
            String ticketCode,
            Long roomId,
            String roomCode,
            String roomName,
            Long assetId,
            String assetCode,
            String assetName,
            String title,
            String description,
            String priority,
            String priorityLabel,
            String status,
            String statusLabel,
            Long reportedBy,
            String reportedByName,
            Long assignedTo,
            String assignedToName,
            String resolutionNote,
            Instant reportedAt,
            Instant assignedAt,
            Instant completedAt
    ) {}

    public record CreateMaintenanceRequest(
            Long roomId,
            Long assetId,
            String title,
            String description,
            String priority
    ) {}

    public record AssignMaintenanceRequest(
            Long assignedTo,
            String note
    ) {}

    public record CompleteMaintenanceRequest(
            String resolutionNote,
            String assetConditionAfter
    ) {}

    public record InventoryItemDto(
            Long id,
            Long assetId,
            String assetCode,
            String assetName,
            String roomCode,
            String roomName,
            int expectedQty,
            int actualQty,
            int varianceQty,
            String observedCondition,
            String observedConditionLabel,
            String discrepancyNote
    ) {}

    public record InventorySummaryDto(
            Long id,
            String code,
            Long academicYearId,
            String academicYearName,
            String title,
            LocalDate inventoryDate,
            String status,
            String statusLabel,
            Long conductedBy,
            String conductedByName,
            String notes,
            long itemCount,
            long discrepancyCount,
            Instant createdAt,
            Instant completedAt
    ) {}

    public record InventoryDetailDto(
            InventorySummaryDto summary,
            List<InventoryItemDto> items
    ) {}

    public record CreateInventoryRequest(
            Long academicYearId,
            String title,
            LocalDate inventoryDate,
            String notes
    ) {}

    public record InventoryItemUpdateEntry(
            Long assetId,
            Integer actualQty,
            String observedCondition,
            String discrepancyNote
    ) {}

    public record UpdateInventoryItemsRequest(
            List<InventoryItemUpdateEntry> items
    ) {}

    public record CodeCountDto(
            String code,
            String label,
            long count
    ) {}

    public record FacilityStatsDto(
            long totalRooms,
            long totalAssets,
            long totalAssetUnits,
            long totalEstimatedValueVnd,
            long bookableAssetsCount,
            long upcomingBookingsCount,
            long openMaintenanceCount,
            List<CodeCountDto> byCondition,
            List<CodeCountDto> byCategory,
            List<CodeCountDto> maintenanceByStatus,
            String operationalNote
    ) {}
}
