package vn.edu.thptphanvanhon.backend.modules.transfer;

import vn.edu.thptphanvanhon.backend.modules.grading.dto.Tt22GradingDtos.Tt22GradebookDto;

import java.util.List;
import java.util.Map;

public final class TransferDtos {
    private TransferDtos() {}

    public record GradebookImportRowDto(
            int rowNumber,
            Long studentId,
            String studentCode,
            String fullName,
            Map<String, String> cells,
            boolean valid,
            boolean changed,
            List<String> errors) {}

    public record GradebookImportPreviewDto(
            String previewToken,
            Long classId,
            String className,
            Long termId,
            String subjectId,
            String subjectName,
            String evaluationMode,
            String gradebookStatus,
            long version,
            boolean valid,
            boolean canImport,
            int totalRows,
            int validRowCount,
            int errorRowCount,
            int changedCellCount,
            List<String> columns,
            List<String> fileErrors,
            List<GradebookImportRowDto> rows) {}

    public record GradebookImportResultDto(
            int importedRows,
            int updatedCells,
            Tt22GradebookDto gradebook) {}

    public record BookImportRowDto(
            int rowNumber,
            String title,
            String authors,
            String publisher,
            Integer publishYear,
            String isbn,
            String category,
            String categoryLabel,
            String subjectId,
            Integer grade,
            String shelfLocation,
            Integer copiesCount,
            String source,
            String action,
            String actionLabel,
            Long existingTitleId,
            boolean valid,
            List<String> errors) {}

    public record BookImportPreviewDto(
            String previewToken,
            boolean valid,
            boolean canImport,
            int totalRows,
            int validRowCount,
            int errorRowCount,
            int newTitlesCount,
            int matchedExistingTitlesCount,
            int totalCopiesToCreate,
            List<String> fileErrors,
            List<BookImportRowDto> rows) {}

    public record BookImportResultDto(
            int createdTitles,
            int updatedTitles,
            int createdCopies,
            List<Long> titleIds) {}
}
