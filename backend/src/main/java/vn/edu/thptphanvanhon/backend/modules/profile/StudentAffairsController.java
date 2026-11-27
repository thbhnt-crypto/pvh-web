package vn.edu.thptphanvanhon.backend.modules.profile;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.profile.StudentAffairsService.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/profiles/students/{studentId}")
@RequiredArgsConstructor
public class StudentAffairsController {

    private final StudentAffairsService service;
    private final AcademicAccess academic;

    @GetMapping("/rewards")
    public ApiResponse<List<Map<String, Object>>> listRewardsTab(
            Authentication auth,
            @PathVariable @Positive long studentId) {
        return ApiResponse.ok(service.listCombinedForProfileTab(academic.principal(auth), studentId));
    }

    @GetMapping("/affairs")
    public ApiResponse<Map<String, Object>> getAffairs(
            Authentication auth,
            @PathVariable @Positive long studentId,
            @RequestParam(required = false) Long academicYearId) {
        return ApiResponse.ok(service.getAffairs(academic.principal(auth), studentId, academicYearId));
    }

    @PostMapping("/rewards")
    public ResponseEntity<ApiResponse<Map<String, Object>>> createReward(
            Authentication auth,
            @PathVariable @Positive long studentId,
            @Valid @RequestBody RewardInput request) {
        Map<String, Object> created = service.createReward(academic.principal(auth), studentId, request);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.created(created));
    }

    @PutMapping("/rewards/{rewardId}")
    public ApiResponse<Map<String, Object>> updateReward(
            Authentication auth,
            @PathVariable @Positive long studentId,
            @PathVariable @Positive long rewardId,
            @Valid @RequestBody RewardInput request) {
        return ApiResponse.ok(service.updateReward(academic.principal(auth), studentId, rewardId, request));
    }

    @DeleteMapping("/rewards/{rewardId}")
    public ResponseEntity<Void> deleteReward(
            Authentication auth,
            @PathVariable @Positive long studentId,
            @PathVariable @Positive long rewardId) {
        service.deleteReward(academic.principal(auth), studentId, rewardId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/disciplines")
    public ResponseEntity<ApiResponse<Map<String, Object>>> createDiscipline(
            Authentication auth,
            @PathVariable @Positive long studentId,
            @Valid @RequestBody DisciplineInput request) {
        Map<String, Object> created = service.createDiscipline(academic.principal(auth), studentId, request);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.created(created));
    }

    @PutMapping("/disciplines/{disciplineId}")
    public ApiResponse<Map<String, Object>> updateDiscipline(
            Authentication auth,
            @PathVariable @Positive long studentId,
            @PathVariable @Positive long disciplineId,
            @Valid @RequestBody DisciplineInput request) {
        return ApiResponse.ok(service.updateDiscipline(academic.principal(auth), studentId, disciplineId, request));
    }

    @PostMapping("/disciplines/{disciplineId}/revoke")
    public ApiResponse<Map<String, Object>> revokeDiscipline(
            Authentication auth,
            @PathVariable @Positive long studentId,
            @PathVariable @Positive long disciplineId,
            @Valid @RequestBody RevokeDisciplineInput request) {
        return ApiResponse.ok(service.revokeDiscipline(academic.principal(auth), studentId, disciplineId, request));
    }
}
