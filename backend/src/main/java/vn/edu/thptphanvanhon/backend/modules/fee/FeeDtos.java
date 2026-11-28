package vn.edu.thptphanvanhon.backend.modules.fee;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public final class FeeDtos {
    private FeeDtos() {}

    public record FeeCategoryDto(
            Long id,
            String code,
            Long academicYearId,
            String academicYearName,
            String name,
            String feeGroup,
            String feeGroupLabel,
            long amountVnd,
            LocalDate dueDate,
            boolean isMandatory,
            boolean isIllustrative,
            String description,
            String status,
            String statusLabel,
            Long version,
            Instant createdAt,
            String illustrativeNote
    ) {}

    public record CreateFeeCategoryRequest(
            String code,
            Long academicYearId,
            String name,
            String feeGroup,
            Long amountVnd,
            LocalDate dueDate,
            Boolean isMandatory,
            String description
    ) {}

    public record UpdateFeeCategoryRequest(
            String name,
            String feeGroup,
            Long amountVnd,
            LocalDate dueDate,
            Boolean isMandatory,
            String description,
            String status,
            Long version
    ) {}

    public record FeeExemptionDto(
            Long id,
            Long studentId,
            String studentCode,
            String studentName,
            Long classId,
            String className,
            Long academicYearId,
            String exemptionType,
            String exemptionTypeLabel,
            int discountPercent,
            String reason,
            String decisionNo,
            Instant createdAt
    ) {}

    public record UpsertFeeExemptionRequest(
            Long studentId,
            Long academicYearId,
            String exemptionType,
            String reason,
            String decisionNo
    ) {}

    public record GenerateInvoicesRequest(
            Long academicYearId,
            Long classId,
            Boolean includeVoluntary
    ) {}

    public record GenerateInvoicesResultDto(
            Long academicYearId,
            int createdCount,
            int updatedCount,
            int skippedCount,
            long totalInvoices,
            String illustrativeNote
    ) {}

    public record FeeInvoiceItemDto(
            Long id,
            Long categoryId,
            String categoryName,
            String feeGroup,
            String feeGroupLabel,
            long originalAmountVnd,
            long discountAmountVnd,
            long payableAmountVnd
    ) {}

    public record FeeInvoiceDto(
            Long id,
            String invoiceNo,
            Long studentId,
            String studentCode,
            String studentName,
            Long classId,
            String className,
            Long academicYearId,
            String academicYearName,
            long totalAmountVnd,
            long discountAmountVnd,
            long payableAmountVnd,
            long paidAmountVnd,
            long remainingAmountVnd,
            LocalDate dueDate,
            String status,
            String statusLabel,
            String paymentMethod,
            String paymentMethodLabel,
            String paymentNote,
            Instant paidAt,
            Long recordedBy,
            String recordedByName,
            Long version,
            String illustrativeNote,
            List<FeeInvoiceItemDto> items
    ) {}

    public record RecordPaymentRequest(
            Long amountVnd,
            String paymentMethod,
            String paymentNote,
            Long version
    ) {}

    public record ClassDebtSummaryDto(
            Long classId,
            String className,
            Long academicYearId,
            long totalStudents,
            long paidStudents,
            long partialStudents,
            long unpaidOrOverdueStudents,
            long exemptStudents,
            long totalPayableVnd,
            long totalPaidVnd,
            long totalRemainingVnd,
            String illustrativeNote,
            List<FeeInvoiceDto> debtors
    ) {}

    public record ClassFeeStatRowDto(
            Long classId,
            String className,
            int gradeLevel,
            long invoiceCount,
            long paidCount,
            long exemptCount,
            long debtCount,
            long payableVnd,
            long paidVnd,
            long remainingVnd
    ) {}

    public record FeeStatsDto(
            Long academicYearId,
            String academicYearName,
            long totalInvoices,
            long paidCount,
            long partialCount,
            long unpaidCount,
            long overdueCount,
            long exemptCount,
            long exemptionStudentsCount,
            long totalOriginalVnd,
            long totalDiscountVnd,
            long totalPayableVnd,
            long totalPaidVnd,
            long totalRemainingVnd,
            double collectionRatePercent,
            String illustrativeNote,
            List<ClassFeeStatRowDto> byClass
    ) {}

    public record MyFeesResponse(
            Long studentId,
            String studentCode,
            String studentName,
            String illustrativeNote,
            List<FeeInvoiceDto> invoices
    ) {}
}
