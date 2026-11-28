package vn.edu.thptphanvanhon.backend.modules.staffeval;

import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;

@RestController
@RequestMapping("/api/v1/staff-evaluations")
@RequiredArgsConstructor
class StaffEvaluationController {
    private final StaffEvaluationService service;
    private final AcademicAccess access;

    @GetMapping
    java.util.Map<String,Object> list(@RequestParam(required=false) Long yearId,
            @RequestParam(required=false) String status,@RequestParam(defaultValue="1") int page,
            @RequestParam(defaultValue="20") int size,Authentication auth) {
        var result=service.list(yearId,status,page,size,access.principal(auth));
        return java.util.Map.of("success",true,"data",result.body(),"meta",java.util.Map.of(
                "page",page,"size",size,"totalItems",result.meta().getTotalElements(),"totalPages",result.meta().getTotalPages()));
    }

    @GetMapping("/years/{yearId}/teachers/{teacherId}")
    ApiResponse<StaffEvaluationService.Detail> detail(@PathVariable long yearId,@PathVariable long teacherId,Authentication auth) {
        return ApiResponse.ok(service.detail(yearId,teacherId,access.principal(auth)));
    }

    @PutMapping("/years/{yearId}/teachers/{teacherId}/self-review")
    ApiResponse<StaffEvaluationService.Row> self(@PathVariable long yearId,@PathVariable long teacherId,
            @RequestBody StaffEvaluationService.ReviewInput input,Authentication auth) {
        return ApiResponse.ok(service.self(yearId,teacherId,input,access.principal(auth)));
    }

    @PutMapping("/years/{yearId}/teachers/{teacherId}/principal-review")
    ApiResponse<StaffEvaluationService.Row> review(@PathVariable long yearId,@PathVariable long teacherId,
            @RequestBody StaffEvaluationService.ReviewInput input,Authentication auth) {
        return ApiResponse.ok(service.review(yearId,teacherId,input,access.principal(auth)));
    }

    @PostMapping("/years/{yearId}/teachers/{teacherId}/training")
    ApiResponse<StaffEvaluationService.Training> training(@PathVariable long yearId,@PathVariable long teacherId,
            @RequestBody StaffEvaluationService.TrainingInput input,Authentication auth) {
        return ApiResponse.ok(service.training(yearId,teacherId,input,access.principal(auth)));
    }
}
