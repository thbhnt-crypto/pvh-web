package vn.edu.thptphanvanhon.backend.modules.emulation;

import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.emulation.EmulationDtos.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/emulation")
@RequiredArgsConstructor
public class EmulationController {
    private final EmulationService service;
    private final AcademicAccess access;

    @GetMapping("/criteria")
    public ApiResponse<List<CriteriaDto>> listCriteria(Authentication auth) {
        access.principal(auth);
        return ApiResponse.ok(service.listCriteria());
    }

    @GetMapping("/entries")
    public ApiResponse<EmulationListData> listEntries(
            @RequestParam(required = false) Long yearId,
            @RequestParam(required = false) Integer weekNumber,
            @RequestParam(required = false) Long classId,
            @RequestParam(required = false) String criteriaCode,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int size,
            Authentication auth) {
        var res = service.listEntries(yearId, weekNumber, classId, criteriaCode, page, size, access.principal(auth));
        return ApiResponse.ok(res.data(), res.meta());
    }

    @PostMapping("/entries")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<EmulationEntryDto> createEntry(
            @RequestBody CreateEmulationEntryRequest req,
            Authentication auth) {
        return ApiResponse.created(service.createEntry(req, access.principal(auth)));
    }

    @DeleteMapping("/entries/{id}")
    public ApiResponse<Map<String, Boolean>> deleteEntry(
            @PathVariable Long id,
            @RequestParam(required = false) Long version,
            Authentication auth) {
        service.deleteEntry(id, version, access.principal(auth));
        return ApiResponse.ok(Map.of("deleted", true));
    }

    @GetMapping("/weekly-ranking")
    public ApiResponse<WeeklyRankingData> weeklyRanking(
            @RequestParam(required = false) Long yearId,
            @RequestParam(required = false) Integer weekNumber,
            Authentication auth) {
        return ApiResponse.ok(service.getWeeklyRanking(yearId, weekNumber, access.principal(auth)));
    }
}
