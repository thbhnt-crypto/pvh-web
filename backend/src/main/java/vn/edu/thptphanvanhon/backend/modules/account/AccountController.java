package vn.edu.thptphanvanhon.backend.modules.account;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.core.security.ClientIpResolver;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.account.AccountDtos.*;
import vn.edu.thptphanvanhon.backend.modules.account.AccountManagementService.PagedResult;

import java.util.List;

@Validated
@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class AccountController {

    private final AccountOnboardingService onboarding;
    private final AccountManagementService management;
    private final StudentFamilyExcelService excel;
    private final AcademicAccess access;

    private UserPrincipal p(Authentication a) {
        return access.principal(a);
    }

    // --- 1. Public Activation & Parent OTP Registration ---

    @GetMapping("/auth/activation-info")
    public ApiResponse<ActivationInfoDto> activationInfo(
            @RequestParam(value = "code", required = false) String code,
            @RequestParam(value = "token", required = false) String token) {
        String effective = (code != null && !code.isBlank()) ? code : token;
        return ApiResponse.ok(onboarding.getActivationInfo(effective));
    }

    @PostMapping("/auth/activate")
    public ApiResponse<ActivateAccountResponse> activate(
            @Valid @RequestBody ActivateAccountRequest request,
            HttpServletRequest httpRequest) {
        return ApiResponse.ok(
                onboarding.activate(request, ClientIpResolver.resolve(httpRequest)),
                "Kích hoạt tài khoản thành công. Bạn có thể đăng nhập ngay."
        );
    }

    @PostMapping("/auth/parent-register/request-otp")
    public ApiResponse<ParentOtpResponse> requestParentOtp(
            @Valid @RequestBody ParentOtpRequest request,
            HttpServletRequest httpRequest) {
        return ApiResponse.ok(onboarding.requestParentOtp(request, ClientIpResolver.resolve(httpRequest)));
    }

    @PostMapping("/auth/parent-register/verify")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<ParentRegisterVerifyResponse> verifyParentRegistration(
            @Valid @RequestBody ParentRegisterVerifyRequest request,
            HttpServletRequest httpRequest) {
        return ApiResponse.created(onboarding.verifyParentRegistration(request, ClientIpResolver.resolve(httpRequest)));
    }

    // --- 2. Manual Student / Parent / Link Management (Giáo vụ / BGH) ---

    @GetMapping("/accounts/students")
    public ApiResponse<List<StudentAccountRowDto>> listStudents(
            @RequestParam(required = false) Long academicYearId,
            @RequestParam(required = false) Long classId,
            @RequestParam(required = false) Integer gradeLevel,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String activationStatus,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int size,
            Authentication auth) {
        PagedResult<StudentAccountRowDto> res = management.listStudents(
                academicYearId, classId, gradeLevel, q, activationStatus, page, size, p(auth));
        return ApiResponse.ok(res.items(), res.meta());
    }

    @PostMapping("/accounts/students")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<StudentAccountRowDto> createStudent(
            @Valid @RequestBody UpsertStudentWithFamilyRequest request,
            Authentication auth) {
        return ApiResponse.created(management.createStudentWithFamily(request, p(auth)));
    }

    @PutMapping("/accounts/students/{studentId}")
    public ApiResponse<StudentAccountRowDto> updateStudent(
            @PathVariable @Positive Long studentId,
            @Valid @RequestBody UpsertStudentWithFamilyRequest request,
            Authentication auth) {
        return ApiResponse.ok(management.updateStudentWithFamily(studentId, request, p(auth)));
    }

    @GetMapping("/accounts/guardians")
    public ApiResponse<List<GuardianAccountRowDto>> listGuardians(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) Long classId,
            @RequestParam(required = false) String activationStatus,
            @RequestParam(required = false) Boolean onlyMultiChild,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int size,
            Authentication auth) {
        PagedResult<GuardianAccountRowDto> res = management.listGuardians(
                q, classId, activationStatus, onlyMultiChild, page, size, p(auth));
        return ApiResponse.ok(res.items(), res.meta());
    }

    @PostMapping("/accounts/guardians")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<GuardianAccountRowDto> createGuardian(
            @Valid @RequestBody UpsertGuardianRequest request,
            Authentication auth) {
        return ApiResponse.created(management.createGuardian(request, p(auth)));
    }

    @PutMapping("/accounts/guardians/{userId}")
    public ApiResponse<GuardianAccountRowDto> updateGuardian(
            @PathVariable @Positive Long userId,
            @Valid @RequestBody UpsertGuardianRequest request,
            Authentication auth) {
        return ApiResponse.ok(management.updateGuardian(userId, request, p(auth)));
    }

    @PostMapping("/accounts/links")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<LinkedChildDto> createManualLink(
            @Valid @RequestBody ManualLinkRequest request,
            Authentication auth) {
        return ApiResponse.created(management.createManualLink(request, p(auth)));
    }

    @DeleteMapping("/accounts/links/{linkId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removeLink(
            @PathVariable @Positive Long linkId,
            @RequestParam(required = false) String reason,
            Authentication auth) {
        management.removeLink(linkId, reason, p(auth));
    }

    @PostMapping("/accounts/{userId}/resend-activation")
    public ApiResponse<ResendActivationResponse> resendActivation(
            @PathVariable @Positive Long userId,
            Authentication auth) {
        return ApiResponse.ok(management.resendActivation(userId, p(auth)));
    }

    // --- 3. Bulk Excel Import / Export & GVCN Handover ---

    @GetMapping("/accounts/students/excel/template")
    public ResponseEntity<byte[]> exportStudentFamilyTemplate(
            @RequestParam(required = false) Long classId,
            Authentication auth) {
        return excel.exportTemplate(classId, p(auth));
    }

    @GetMapping("/accounts/students/excel/export")
    public ResponseEntity<byte[]> exportClassStudentsFamily(
            @RequestParam(required = false) Long academicYearId,
            @RequestParam Long classId,
            Authentication auth) {
        return excel.exportClassStudentsFamily(academicYearId, classId, p(auth));
    }

    @PostMapping(
            value = "/accounts/students/excel/import/preview",
            consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<StudentFamilyImportPreviewDto> previewStudentFamilyImport(
            @RequestParam("file") MultipartFile file,
            @RequestParam(required = false) Long academicYearId,
            @RequestParam Long classId,
            Authentication auth) {
        return ApiResponse.ok(excel.previewImport(file, academicYearId, classId, p(auth)));
    }

    @PostMapping(
            value = "/accounts/students/excel/import/confirm",
            consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<StudentFamilyImportResultDto> confirmStudentFamilyImport(
            @RequestParam("file") MultipartFile file,
            @RequestParam(required = false) Long academicYearId,
            @RequestParam Long classId,
            @RequestParam("previewToken") String previewToken,
            Authentication auth) {
        return ApiResponse.ok(excel.confirmImport(file, academicYearId, classId, previewToken, p(auth)));
    }

    @GetMapping("/accounts/classes/{classId}/handover-export")
    public ResponseEntity<byte[]> exportClassHandover(
            @PathVariable @Positive Long classId,
            @RequestParam(required = false) Long academicYearId,
            Authentication auth) {
        return excel.exportClassHandover(classId, academicYearId, p(auth));
    }

    // --- 4. Parent Portal ("Con tôi") ---

    @GetMapping("/guardians/children")
    public ApiResponse<List<ChildSummaryDto>> verifiedChildren(Authentication auth) {
        return ApiResponse.ok(management.listVerifiedChildren(p(auth)));
    }

    @GetMapping("/guardians/children/{studentId}/overview")
    public ApiResponse<ChildOverviewDto> childOverview(
            @PathVariable @Positive Long studentId,
            Authentication auth) {
        return ApiResponse.ok(management.getChildOverview(studentId, p(auth)));
    }
}
