package vn.edu.thptphanvanhon.backend.modules.emulation;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public final class EmulationDtos {
    private EmulationDtos() {}

    public record CriteriaDto(
            String code,
            String label,
            String category,
            String categoryLabel,
            int defaultPoints
    ) {}

    public record EmulationEntryDto(
            Long id,
            Long yearId,
            int weekNumber,
            LocalDate entryDate,
            Long classId,
            String className,
            String criteriaCode,
            String criteriaLabel,
            int points,
            String note,
            Long recordedBy,
            String recordedByName,
            Long version,
            Instant createdAt
    ) {}

    public record EmulationSummaryDto(
            long totalEntries,
            long bonusPoints,
            long penaltyPoints,
            long classesRecorded
    ) {}

    public record EmulationListData(
            List<EmulationEntryDto> items,
            EmulationSummaryDto summary
    ) {}

    public record CreateEmulationEntryRequest(
            Long yearId,
            Integer weekNumber,
            LocalDate entryDate,
            Long classId,
            String criteriaCode,
            Integer points,
            String note
    ) {}

    public record ClassWeeklyRankingDto(
            int rank,
            Long classId,
            String className,
            int gradeLevel,
            int basePoints,
            int manualBonus,
            int manualPenalty,
            int lessonLogPoints,
            long lessonLogGradeA,
            long lessonLogGradeB,
            long lessonLogGradeC,
            long lessonLogGradeD,
            int totalPoints,
            String ratingLabel
    ) {}

    public record WeeklyRankingSummaryDto(
            Long yearId,
            int weekNumber,
            int classCount,
            String topClassName,
            double averagePoints,
            String regulationNote
    ) {}

    public record WeeklyRankingData(
            List<ClassWeeklyRankingDto> items,
            WeeklyRankingSummaryDto summary
    ) {}
}
