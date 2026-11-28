package vn.edu.thptphanvanhon.backend.modules.account;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public final class AccountDtos {
    private AccountDtos() {}

    // --- 1. Activation ---
    public record ActivationInfoDto(
            boolean valid,
            String loginName,
            String fullName,
            String roleLabel,
            Instant expiresAt) {}

    public record ActivateAccountRequest(
            @NotBlank(message = "Vui lòng nhập mã kích hoạt")
            @Size(max = 128)
            String code,
            @NotBlank(message = "Vui lòng nhập mật khẩu mới")
            @Size(min = 8, max = 72, message = "Mật khẩu mới phải từ 8 đến 72 ký tự")
            String newPassword) {}

    public record ActivateAccountResponse(
            boolean activated,
            String loginName) {}

    // --- 2. Parent Self-Registration with OTP ---
    public record ParentOtpRequest(
            @NotBlank(message = "Vui lòng nhập số điện thoại")
            @Size(max = 32)
            String phone) {}

    public record ParentOtpResponse(
            String phone,
            int expiresInSeconds,
            boolean simulated,
            String simulatedOtp,
            String note) {}

    public record ParentRegisterVerifyRequest(
            @NotBlank(message = "Vui lòng nhập số điện thoại")
            @Size(max = 32)
            String phone,
            @NotBlank(message = "Vui lòng nhập mã OTP")
            @Pattern(regexp = "[0-9]{6}", message = "Mã OTP gồm 6 chữ số")
            String otp,
            @NotBlank(message = "Vui lòng nhập họ tên phụ huynh")
            @Size(min = 2, max = 128)
            String fullName,
            @Email(message = "Địa chỉ email không hợp lệ")
            @Size(max = 160)
            String email,
            @NotBlank(message = "Vui lòng nhập mật khẩu")
            @Size(min = 8, max = 72, message = "Mật khẩu phải từ 8 đến 72 ký tự")
            String password,
            @NotBlank(message = "Vui lòng nhập mã học sinh")
            @Pattern(regexp = "[A-Za-z0-9_-]{1,32}", message = "Mã học sinh không hợp lệ")
            String studentCode,
            @NotNull(message = "Vui lòng chọn ngày sinh của học sinh")
            @Past(message = "Ngày sinh học sinh phải ở trong quá khứ")
            LocalDate studentDateOfBirth,
            @NotBlank(message = "Vui lòng chọn quan hệ với học sinh")
            @Pattern(regexp = "FATHER|MOTHER|GUARDIAN|OTHER", message = "Quan hệ không hợp lệ")
            String relationship) {}

    public record ParentRegisterVerifyResponse(
            Long userId,
            String loginName,
            Long linkId,
            String linkStatus,
            boolean autoVerified,
            String message) {}

    // --- 3. Manual Student / Parent / Link Management (Giáo vụ) ---
    public record FamilyMemberInput(
            @Size(max = 128) String fullName,
            @Size(max = 32) String phone,
            @Email(message = "Email thành viên gia đình không hợp lệ") @Size(max = 160) String email) {}

    public record FamilyMemberRowDto(
            Long id,
            String relation,
            String fullName,
            String phone,
            String email,
            boolean primaryContact,
            Long guardianUserId,
            String guardianLoginName) {}

    public record UpsertStudentWithFamilyRequest(
            @Pattern(regexp = "^$|^[A-Za-z0-9_-]{1,32}$", message = "Mã học sinh chỉ gồm chữ, số, dấu gạch ngang/dưới")
            String studentCode,
            @NotBlank(message = "Vui lòng nhập họ") @Size(max = 64) String lastName,
            @Size(max = 64) String middleName,
            @NotBlank(message = "Vui lòng nhập tên") @Size(max = 64) String firstName,
            @NotNull(message = "Vui lòng nhập ngày sinh") @Past LocalDate dateOfBirth,
            @NotBlank @Pattern(regexp = "NAM|NU|MALE|FEMALE", message = "Giới tính không hợp lệ") String gender,
            @Size(max = 32) String ethnicity,
            @Size(max = 300) String address,
            Long academicYearId,
            Long classId,
            @Valid FamilyMemberInput father,
            @Valid FamilyMemberInput mother,
            @Valid FamilyMemberInput otherGuardian,
            Boolean sendActivation) {}

    public record StudentAccountRowDto(
            Long studentId,
            String studentCode,
            String loginName,
            String fullName,
            String lastName,
            String middleName,
            String firstName,
            LocalDate dateOfBirth,
            String gender,
            String ethnicity,
            String address,
            Long academicYearId,
            Long classId,
            String className,
            String enrollmentStatus,
            String accountStatus,
            String activationStatus,
            boolean mustChangePassword,
            List<FamilyMemberRowDto> familyMembers,
            int verifiedGuardianCount,
            int pendingGuardianCount) {}

    public record LinkedChildDto(
            Long linkId,
            Long studentId,
            String studentCode,
            String studentName,
            Long classId,
            String className,
            String relationship,
            String status,
            String source) {}

    public record GuardianAccountRowDto(
            Long userId,
            Long guardianId,
            String loginName,
            String phone,
            String fullName,
            String email,
            String relationship,
            String address,
            String accountStatus,
            String activationStatus,
            boolean mustChangePassword,
            List<LinkedChildDto> children) {}

    public record UpsertGuardianRequest(
            @NotBlank(message = "Vui lòng nhập họ tên phụ huynh") @Size(min = 2, max = 128) String fullName,
            @NotBlank(message = "Vui lòng nhập số điện thoại") @Size(max = 32) String phone,
            @Email(message = "Email không hợp lệ") @Size(max = 160) String email,
            @Pattern(regexp = "^$|^(FATHER|MOTHER|GUARDIAN|OTHER)$") String relationship,
            @Size(max = 300) String address,
            Boolean sendActivation) {}

    public record ManualLinkRequest(
            @NotNull(message = "Vui lòng chọn phụ huynh") Long guardianUserId,
            @NotNull(message = "Vui lòng chọn học sinh") Long studentId,
            @NotBlank @Pattern(regexp = "FATHER|MOTHER|GUARDIAN|OTHER") String relationship,
            @Size(max = 500) String note) {}

    public record ResendActivationResponse(
            Long userId,
            String loginName,
            String fullName,
            String activationCode,
            String activationUrl,
            Instant expiresAt,
            List<String> channelsSent) {}

    // --- 4. Bulk Excel Import/Export (M7 PreviewToken Pattern) ---
    public record StudentFamilyImportRowDto(
            int rowNumber,
            String studentCode,
            boolean autoGeneratedCode,
            String fullName,
            LocalDate dateOfBirth,
            String gender,
            String action,
            String fatherPhone,
            String motherPhone,
            String otherGuardianPhone,
            List<String> sharedSiblingPhones,
            boolean valid,
            List<String> errors) {}

    public record StudentFamilyImportPreviewDto(
            String previewToken,
            Long academicYearId,
            Long classId,
            String className,
            boolean valid,
            boolean canImport,
            int totalRows,
            int validRowCount,
            int errorRowCount,
            int newStudentsCount,
            int updatedStudentsCount,
            int newParentAccountsCount,
            int reusedParentAccountsCount,
            int siblingGroupsDetected,
            List<String> fileErrors,
            List<StudentFamilyImportRowDto> rows) {}

    public record StudentFamilyImportResultDto(
            int createdStudents,
            int updatedStudents,
            int createdParentAccounts,
            int reusedParentAccounts,
            int createdLinks,
            int activationTokensIssued) {}

    // --- 5. Parent Portal ("Con tôi") ---
    public record ChildSummaryDto(
            Long studentId,
            String studentCode,
            String fullName,
            LocalDate dateOfBirth,
            String gender,
            Long academicYearId,
            Long classId,
            String className,
            Integer gradeLevel,
            String homeroomTeacherName,
            String relationship) {}

    public record ChildGradesOverviewDto(
            int publishedSubjectsCount,
            BigDecimal averageScore,
            String conductResult,
            String learningResult) {}

    public record ChildAttendanceOverviewDto(
            long presentCount,
            long excusedAbsenceCount,
            long unexcusedAbsenceCount,
            long lateCount,
            long totalAbsenceCount) {}

    public record ChildExamsOverviewDto(
            int upcomingCount,
            LocalDate nextExamDate,
            String registrationNo) {}

    public record ChildFeesOverviewDto(
            long totalPayableVnd,
            long totalPaidVnd,
            long remainingVnd,
            int unpaidInvoicesCount) {}

    public record ChildLeavesOverviewDto(
            long pendingCount,
            long approvedCount,
            long rejectedCount) {}

    public record ChildOverviewDto(
            ChildSummaryDto child,
            Long currentTermId,
            String currentTermName,
            ChildGradesOverviewDto grades,
            ChildAttendanceOverviewDto attendance,
            ChildExamsOverviewDto exams,
            ChildFeesOverviewDto fees,
            ChildLeavesOverviewDto leaveRequests,
            long unreadNotificationsCount) {}
}
