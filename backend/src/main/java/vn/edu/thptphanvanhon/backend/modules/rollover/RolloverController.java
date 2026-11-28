package vn.edu.thptphanvanhon.backend.modules.rollover;

import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;

import java.util.List;
import java.util.Map;

import static vn.edu.thptphanvanhon.backend.modules.rollover.RolloverDtos.*;

@RestController
@RequestMapping("/api/v1/rollover")
@RequiredArgsConstructor
class RolloverController {
    private final RolloverService service;
    private final AcademicAccess access;

    @GetMapping("/runs")
    ApiResponse<List<Run>> runs(@RequestParam(required = false) Long sourceYearId, Authentication a) {
        access.manage(access.principal(a));
        return ApiResponse.ok(service.runs(sourceYearId));
    }

    @GetMapping("/runs/{id}")
    ApiResponse<Run> run(@PathVariable long id, Authentication a) {
        access.manage(access.principal(a));
        return ApiResponse.ok(service.run(id));
    }

    @PostMapping("/preview")
    ApiResponse<Preview> preview(@RequestBody Request input, Authentication a) {
        access.manage(access.principal(a));
        return ApiResponse.ok(service.preview(input));
    }

    @PostMapping("/confirm")
    ApiResponse<Run> confirm(@RequestBody Request input, Authentication a) {
        return ApiResponse.ok(service.confirm(input, principal(a).getId()));
    }

    @PostMapping("/runs/{id}/undo")
    ApiResponse<Run> undo(@PathVariable long id, @RequestBody Undo input, Authentication a) {
        return ApiResponse.ok(service.undo(id, input, principal(a).getId()));
    }

    @PutMapping("/years/{sourceYearId}/graduation-decisions")
    ApiResponse<Map<String, Integer>> graduation(@PathVariable long sourceYearId, @RequestBody GraduationRequest input,
                                                  Authentication a) {
        return ApiResponse.ok(Map.of("recorded", service.recordGraduation(sourceYearId, input, principal(a).getId())));
    }

    private UserPrincipal principal(Authentication a) {
        var p = access.principal(a);
        if (!access.global(p, "principal")) {
            throw new AppException(HttpStatus.FORBIDDEN, "ROLLOVER_FORBIDDEN", "Chỉ Ban Giám hiệu được xác nhận nghiệp vụ này.");
        }
        return p;
    }
}
