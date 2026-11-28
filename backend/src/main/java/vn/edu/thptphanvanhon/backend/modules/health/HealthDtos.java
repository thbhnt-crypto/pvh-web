package vn.edu.thptphanvanhon.backend.modules.health;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public final class HealthDtos {
    private HealthDtos() {}

    public record HealthProfileSummaryDto(
            Long studentId,
            String studentCode,
            String fullName,
            Long classId,
            String className,
            Integer gradeLevel,
            String bloodType,
            BigDecimal heightCm,
            BigDecimal weightKg,
            BigDecimal bmi,
            String bmiCategory,
            String bmiCategoryLabel,
            BigDecimal visionLeft,
            BigDecimal visionRight,
            boolean hasMyopia,
            String allergies,
            String chronicConditions,
            String specialCareNote,
            boolean hasAlert,
            String emergencyContactName,
            String emergencyContactPhone,
            String insuranceCardNo,
            LocalDate insuranceValidFrom,
            LocalDate insuranceValidTo,
            String insuranceProvider,
            String insuranceStatus,
            String insuranceStatusLabel,
            Instant updatedAt,
            Long version
    ) {}

    public record HealthCheckupDto(
            Long id,
            Long studentId,
            String studentCode,
            String studentName,
            String className,
            Long academicYearId,
            String academicYearName,
            LocalDate checkupDate,
            BigDecimal heightCm,
            BigDecimal weightKg,
            BigDecimal bmi,
            String bmiCategory,
            String bmiCategoryLabel,
            BigDecimal visionLeft,
            BigDecimal visionRight,
            boolean hasMyopia,
            String dentalNote,
            String generalNote,
            String conclusion,
            String examinerName,
            Instant createdAt
    ) {}

    public record MedicalVisitDto(
            Long id,
            Long studentId,
            String studentCode,
            String studentName,
            Long classId,
            String className,
            Instant visitTime,
            String symptoms,
            BigDecimal temperatureC,
            String treatment,
            String medicationGiven,
            boolean notifiedGuardian,
            boolean sentHome,
            String followUpNote,
            String status,
            String statusLabel,
            Long handledBy,
            String handledByName,
            Instant createdAt
    ) {}

    public record StudentHealthDetailDto(
            HealthProfileSummaryDto profile,
            List<HealthCheckupDto> checkups,
            List<MedicalVisitDto> visits,
            String legalReferenceNote
    ) {}

    public record ClassHealthAlertDto(
            Long studentId,
            String studentCode,
            String fullName,
            String allergies,
            String careAlerts,
            String emergencyContactName,
            String emergencyContactPhone,
            boolean hasAlert
    ) {}

    public record ClassHealthAlertsResponse(
            Long classId,
            String className,
            int totalStudents,
            int alertCount,
            String privacyNotice,
            List<ClassHealthAlertDto> alerts
    ) {}

    public record UpsertHealthProfileRequest(
            String bloodType,
            BigDecimal heightCm,
            BigDecimal weightKg,
            BigDecimal visionLeft,
            BigDecimal visionRight,
            Boolean hasMyopia,
            String allergies,
            String chronicConditions,
            String specialCareNote,
            String emergencyContactName,
            String emergencyContactPhone,
            String insuranceCardNo,
            LocalDate insuranceValidFrom,
            LocalDate insuranceValidTo,
            String insuranceProvider,
            Long version
    ) {}

    public record CreateHealthCheckupRequest(
            Long studentId,
            Long academicYearId,
            LocalDate checkupDate,
            BigDecimal heightCm,
            BigDecimal weightKg,
            BigDecimal visionLeft,
            BigDecimal visionRight,
            Boolean hasMyopia,
            String dentalNote,
            String generalNote,
            String conclusion,
            String examinerName
    ) {}

    public record CreateMedicalVisitRequest(
            Long studentId,
            Long classId,
            Instant visitTime,
            String symptoms,
            BigDecimal temperatureC,
            String treatment,
            String medicationGiven,
            Boolean notifiedGuardian,
            Boolean sentHome,
            String followUpNote,
            String status
    ) {}

    public record GradeBmiStatDto(
            int gradeLevel,
            long totalChecked,
            long underweight,
            long normal,
            long overweight,
            long obese,
            long myopiaCount,
            double myopiaRatePercent
    ) {}

    public record VisitStatusStatDto(
            String status,
            String statusLabel,
            long count
    ) {}

    public record VisitMonthStatDto(
            String month,
            long count
    ) {}

    public record HealthStatsDto(
            Long academicYearId,
            String academicYearName,
            long totalStudents,
            long profilesCount,
            long checkupsCount,
            long myopiaCount,
            double myopiaRatePercent,
            long alertStudentsCount,
            long insuranceValidCount,
            long insuranceExpiringSoonCount,
            long insuranceExpiredCount,
            long insuranceMissingCount,
            List<GradeBmiStatDto> bmiByGrade,
            List<VisitStatusStatDto> visitsByStatus,
            List<VisitMonthStatDto> visitsByMonth,
            String legalReferenceNote
    ) {}
}
