package vn.edu.thptphanvanhon.backend.modules.admission;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

final class AdmissionDtos {
    private AdmissionDtos() {}

    record OfferInput(String combinationCode, int quota, List<String> specializationCodes) {}
    record CampaignInput(Long academicYearId, int intakeYear, int quota, int plannedClasses,
                         LocalDate enrollmentDeadline, LocalDate choiceDeadline, boolean demo,
                         List<OfferInput> offers, boolean diversifyFeederSchools, String choicePriority) {}
    record Checklist(boolean transcript, boolean birthCertificate, boolean graduationCertificate, boolean photo) {
        boolean complete() { return transcript && birthCertificate && graduationCertificate && photo; }
    }
    record EnrollmentInput(String status, String reason, Checklist checklist) {}
    record Choices(String firstChoice, String secondChoice, String specializationCode) {}
    record Lookup(String lookupCode, String firstChoice, String secondChoice, String specializationCode) {
        Choices choices() { return new Choices(firstChoice, secondChoice, specializationCode); }
    }
    record Constraints(String fixedClassName, String togetherGroup, String notes) {}
    record Version(long version) {}
    record Move(long applicationId, String className) {}
    record Homeroom(String className, Long teacherId) {}
    record EditPlacement(long version, List<Move> moves, List<Homeroom> homerooms) {}

    record Applicant(String applicationCode, String examNumber, String fullName, LocalDate birthDate,
                     String gender, String ethnicity, String middleSchool, BigDecimal mathScore,
                     BigDecimal literatureScore, BigDecimal languageScore, BigDecimal totalScore,
                     Integer winningPreference, String guardianPhone, String guardianEmail,
                     String identityNumber) {}
    record ImportRow(int rowNumber, String applicationCode, String examNumber, String fullName,
                     boolean valid, List<String> errors) {}
    record ImportPreview(String previewToken, boolean valid, boolean canImport, int totalRows,
                         long validRowCount, long errorRowCount, List<String> fileErrors, List<ImportRow> rows) {}
    record ImportResult(int inserted, int duplicates) {}
    record Completion(int createdStudents, int createdEnrollments, int guardianInvites) {}

    record Offer(String combinationCode, int quota, List<String> specializationCodes, int remaining) {}
    record Campaign(long id, Long academicYearId, int intakeYear, int quota, int plannedClasses,
                    LocalDate enrollmentDeadline, LocalDate choiceDeadline, boolean demo, String status,
                    String statusLabel, List<Offer> offers, Map<String,Integer> counts,
                    boolean diversifyFeederSchools, String choicePriority) {}
    record Application(long id, String applicationCode, String examNumber, String fullName, LocalDate birthDate,
                       String gender, String ethnicity, String middleSchool, BigDecimal mathScore,
                       BigDecimal literatureScore, BigDecimal languageScore, BigDecimal totalScore,
                       int winningPreference, String guardianPhone, String guardianEmail, String status,
                       String statusLabel, String reason, Checklist checklist, OffsetDateTime confirmedAt,
                       String firstChoice, String secondChoice, String specializationCode, String assignedCombination,
                       String className, Long studentId, String fixedClassName, String togetherGroup,
                       String placementNotes) {}
    record PublicStatus(String status, String statusLabel, boolean confirmed, boolean canConfirm, boolean canChoose,
                        LocalDate enrollmentDeadline, LocalDate choiceDeadline, List<Offer> offers) {}
    record PlacementClass(String className, String combinationCode, Long teacherId, int size, int maleCount,
                          int femaleCount, BigDecimal averageScore, List<Long> applicationIds) {}
    record Unassigned(long applicationId, String reason) {}
    record Placement(long version, String status, String statusLabel, List<PlacementClass> classes,
                     List<Unassigned> unassigned, List<String> blockers) {}
    record SyncLog(long id, String source, String status, int inserted, int duplicates, String message,
                   OffsetDateTime createdAt) {}
    record PublishedStudent(long id, String studentCode, String fullName) {}
    record PublishedClass(long id, long campaignId, String className, String combinationCode,
                          Long teacherId, List<PublishedStudent> students) {}

    static String label(String status) {
        return switch (status) {
            case "OPEN" -> "Đang tuyển sinh";
            case "PLACEMENT" -> "Đang xếp lớp";
            case "APPROVED" -> "Đã duyệt";
            case "COMPLETED" -> "Hoàn tất";
            case "DRAFT" -> "Bản nháp";
            case "TRUNG_TUYEN" -> "Trúng tuyển";
            case "DA_NHAP_HOC" -> "Đã nhập học";
            case "KHONG_NHAP_HOC" -> "Không nhập học";
            default -> status;
        };
    }
}
