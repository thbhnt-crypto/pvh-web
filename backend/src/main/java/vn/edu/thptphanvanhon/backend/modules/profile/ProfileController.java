package vn.edu.thptphanvanhon.backend.modules.profile;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/profiles")
class ProfileController {
    private final ProfileService profiles;
    private final AcademicAccess academic;

    ProfileController(ProfileService profiles, AcademicAccess academic) {
        this.profiles = profiles;
        this.academic = academic;
    }

    @GetMapping("/students")
    ApiResponse<List<Map<String, Object>>> students(Authentication auth,
            @RequestParam(required = false) @Positive Long classId,
            @RequestParam(required = false) @Min(10) @Max(12) Integer grade,
            @RequestParam(required = false) @Size(max = 128) String q,
            @RequestParam(required = false) @Pattern(regexp = "STUDYING|RESERVED|TRANSFERRED_OUT|DROPPED|GRADUATED|") String status,
            @RequestParam(defaultValue = "0") @PositiveOrZero int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        var filter = new ProfileStore.StudentFilter(classId, grade, q, omitted(status), page, size);
        return profiles.students(academic.principal(auth), filter);
    }

    @GetMapping("/students/{id}")
    ApiResponse<Map<String, Object>> student(Authentication auth, @PathVariable @Positive long id) {
        return ApiResponse.ok(profiles.student(academic.principal(auth), id));
    }

    @PutMapping("/students/{id}/contact")
    ApiResponse<Map<String, Object>> contact(Authentication auth, @PathVariable @Positive long id,
                                             @Valid @RequestBody ProfileRequests.Contact request) {
        return ApiResponse.ok(profiles.updateContact(academic.principal(auth), id, request));
    }

    @PutMapping("/students/{id}/family")
    ApiResponse<Map<String, Object>> family(Authentication auth, @PathVariable @Positive long id,
                                            @Valid @RequestBody ProfileRequests.Family request) {
        return ApiResponse.ok(profiles.updateFamily(academic.principal(auth), id, request));
    }

    @GetMapping("/students/{id}/attendance-summary")
    ApiResponse<List<Object>> studentTab(Authentication auth, @PathVariable @Positive long id) {
        return ApiResponse.ok(profiles.studentTab(academic.principal(auth), id));
    }

    @GetMapping("/students/{id}/library")
    ApiResponse<List<Map<String, Object>>> studentLibraryTab(Authentication auth, @PathVariable @Positive long id) {
        return ApiResponse.ok(profiles.studentLibraryTab(academic.principal(auth), id));
    }

    @GetMapping("/staff")
    ApiResponse<List<Map<String, Object>>> staff(Authentication auth,
            @RequestParam(required = false) @Size(max = 32) String departmentId,
            @RequestParam(required = false) @Pattern(regexp = "HIEU_TRUONG|PHO_HIEU_TRUONG|TO_TRUONG|TO_PHO|GIAO_VIEN|NHAN_VIEN|") String position,
            @RequestParam(required = false) @Size(max = 128) String q,
            @RequestParam(defaultValue = "0") @PositiveOrZero int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return profiles.staff(academic.principal(auth),
                new ProfileStore.StaffFilter(omitted(departmentId), omitted(position), q, page, size));
    }

    @GetMapping("/staff/{userId}")
    ApiResponse<Map<String, Object>> staffDetail(Authentication auth, @PathVariable @Positive long userId) {
        return ApiResponse.ok(profiles.staff(academic.principal(auth), userId));
    }

    @GetMapping("/me")
    ApiResponse<Map<String, Object>> me(Authentication auth) {
        return ApiResponse.ok(profiles.me(academic.principal(auth)));
    }

    private static String omitted(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }
}
