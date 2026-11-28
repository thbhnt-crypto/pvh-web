package vn.edu.thptphanvanhon.backend.modules.academic.dto;

import jakarta.validation.constraints.*;
import java.time.*;
import java.util.List;

public final class AcademicDtos {
    private AcademicDtos() {}
    public record TeacherOption(Long id, String fullName) {}
    public record SubjectDto(String id, String name, String departmentId, int credits, int weeklyPeriods) {}
    public record SubjectInput(@NotBlank @Pattern(regexp="[A-Z0-9_]{1,32}") String id,
            @NotBlank @Size(max=64) String name, String departmentId,
            @Min(1) @Max(10) int credits, @Min(1) @Max(30) int weeklyPeriods) {}
    public record AssignmentDto(Long id, Long academicYearId, Long termId, Long classId, String className,
            String subjectId, String subjectName, Long teacherId, String teacherName) {}
    public record AssignmentInput(@NotNull Long academicYearId, Long termId, @NotNull Long classId,
            @NotBlank String subjectId, @NotNull Long teacherId) {}
    public record StudentDto(Long id, Long userId, String studentCode, String fullName, LocalDate dateOfBirth,
            String gender, String ethnicity, String birthPlace, String address, int enrollmentYear,
            String identityNumber, Long academicYearId, Long classId, String className, String status) {}
    public record StudentInput(@NotBlank @Pattern(regexp="[A-Za-z0-9_-]{1,32}") String studentCode,
            @NotBlank @Size(max=128) String fullName, @NotNull @Past LocalDate dateOfBirth,
            @NotBlank @Pattern(regexp="NAM|NU") String gender, @Size(max=32) String ethnicity,
            @Size(max=128) String birthPlace, @Size(max=2000) String address,
            @Min(1900) @Max(2200) int enrollmentYear,
            @Pattern(regexp="(?:[0-9]{9}|[0-9]{12})?") String identityNumber,
            Long academicYearId, Long classId, @Email @Size(max=128) String email) {}
    public record StudentUpdate(@NotBlank @Size(max=128) String fullName,
            @NotNull @Past LocalDate dateOfBirth, @NotBlank @Pattern(regexp="NAM|NU") String gender,
            @Size(max=32) String ethnicity, @Size(max=128) String birthPlace, @Size(max=2000) String address,
            @Pattern(regexp="(?:[0-9]{9}|[0-9]{12})?") String identityNumber) {}
    public record EnrollmentDto(Long id, Long studentId, Long academicYearId, Long classId, String status, LocalDate enrollDate) {}
    public record EnrollmentInput(@NotNull Long academicYearId, @NotNull Long classId,
            @NotBlank @Pattern(regexp="STUDYING|TRANSFERRED|GRADUATED|DROPPED") String status) {}
    public record LinkRequest(
            @NotBlank(message = "Vui lòng nhập mã học sinh") @Pattern(regexp = "[A-Za-z0-9_-]{1,32}") String studentCode,
            @NotNull(message = "Vui lòng chọn ngày sinh của học sinh") @Past LocalDate studentDateOfBirth,
            @NotBlank @Pattern(regexp = "FATHER|MOTHER|GUARDIAN|SPONSOR|OTHER") String relationship) {}
    public record LinkDecision(@NotNull Long linkId, @NotBlank @Pattern(regexp = "VERIFIED|REJECTED") String status,
            @NotBlank @Size(max = 2000) String verificationNotes) {}
    public record GuardianLinkDto(Long id, Long guardianId, Long guardianUserId, String guardianName,
            String guardianPhone, String guardianEmail, Long studentId,
            String studentCode, String studentName, Long classId, String className,
            String relationship, String status, String source, boolean inFamilyRecord,
            Long verifiedBy, Instant verifiedAt, String verificationNotes, Instant createdAt) {}
    public record CsvError(int row, String field, String message) {}
    public record CsvResult(boolean valid, int totalRows, int acceptedRows, List<CsvError> errors, int importedCount) {}
}
