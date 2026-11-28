package vn.edu.thptphanvanhon.backend.modules.rollover;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

final class RolloverDtos {
    private RolloverDtos() {}

    record TermInput(String name, LocalDate startDate, LocalDate endDate) {}
    record Request(long sourceYearId, String targetYearName, LocalDate startDate, LocalDate endDate,
                   List<TermInput> terms, String previewToken) {}
    record Undo(String reason) {}
    record Graduation(long studentId, Boolean graduated, String decisionReference) {}
    record GraduationRequest(List<Graduation> decisions) {}
    record Blocker(String code, String message, long count) {}
    record Counts(int promoted, int retained, int graduated) {}
    record ClassPreview(String className, int gradeLevel, String combinationCode, int promoted, int retained,
                        Long teacherId) {}
    record Preview(String previewToken, boolean canConfirm, List<Blocker> blockers, List<ClassPreview> classes,
                   Counts counts, int assignmentCount) {}
    record Run(long id, long sourceYearId, Long targetYearId, String targetYearName, String status,
               String statusLabel, Counts counts, int assignmentCount, OffsetDateTime confirmedAt,
               OffsetDateTime undoDeadline, OffsetDateTime undoneAt, String undoReason) {}
}
