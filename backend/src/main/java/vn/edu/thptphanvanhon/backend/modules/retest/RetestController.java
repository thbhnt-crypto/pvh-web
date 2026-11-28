package vn.edu.thptphanvanhon.backend.modules.retest;

import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;

import java.util.List;

import static vn.edu.thptphanvanhon.backend.modules.retest.RetestDtos.*;

@RestController
@RequestMapping("/api/v1/retest/years/{yearId}")
@RequiredArgsConstructor
class RetestController {
    private final RetestService service;
    private final AcademicAccess access;

    @GetMapping("/cases")
    ResponseEntity<ApiResponse<List<Case>>> cases(@PathVariable long yearId, @RequestParam(required=false) Long classId,
                                                   @RequestParam(required=false) String status, Authentication auth) {
        return response(service.cases(yearId,classId,status,actor(auth)));
    }

    @PostMapping("/cases/generate")
    ResponseEntity<ApiResponse<Counts>> generate(@PathVariable long yearId, Authentication auth) {
        return response(service.generate(yearId,actor(auth)));
    }

    @GetMapping("/cases/{studentId}")
    ResponseEntity<ApiResponse<Case>> detail(@PathVariable long yearId, @PathVariable long studentId, Authentication auth) {
        return response(service.detail(yearId,studentId,actor(auth)));
    }

    @GetMapping("/schedule")
    ResponseEntity<ApiResponse<List<Schedule>>> schedule(@PathVariable long yearId,
            @RequestParam(required=false) Long classId, Authentication auth) {
        return response(service.schedule(yearId,classId,actor(auth)));
    }

    @PutMapping("/cases/{studentId}/subjects/{subjectId}/schedule")
    ResponseEntity<ApiResponse<Case>> schedule(@PathVariable long yearId,@PathVariable long studentId,
            @PathVariable String subjectId,@RequestBody ScheduleInput input,Authentication auth) {
        return response(service.setSchedule(yearId,studentId,subjectId,input,actor(auth)));
    }

    @PutMapping("/cases/{studentId}/summer-training")
    ResponseEntity<ApiResponse<Case>> training(@PathVariable long yearId,@PathVariable long studentId,
            @RequestBody TrainingInput input,Authentication auth) {
        return response(service.setTraining(yearId,studentId,input,actor(auth)));
    }

    @PutMapping("/cases/{studentId}/subjects/{subjectId}/result")
    ResponseEntity<ApiResponse<Case>> result(@PathVariable long yearId,@PathVariable long studentId,@PathVariable String subjectId,
            @RequestBody ResultInput input,Authentication auth) {
        return response(service.setResult(yearId,studentId,subjectId,input,actor(auth)));
    }

    @PostMapping("/cases/{studentId}/review-preview")
    ResponseEntity<ApiResponse<Preview>> preview(@PathVariable long yearId,@PathVariable long studentId,
            @RequestBody Version input,Authentication auth) {
        return response(service.preview(yearId,studentId,input.version(),actor(auth)));
    }

    @PostMapping("/cases/{studentId}/finalize")
    ResponseEntity<ApiResponse<Case>> finalizeReview(@PathVariable long yearId,@PathVariable long studentId,
            @RequestBody FinalizeInput input,Authentication auth) {
        return response(service.finalizeReview(yearId,studentId,input,actor(auth)));
    }

    @GetMapping("/cases/{studentId}/revisions")
    ResponseEntity<ApiResponse<List<Revision>>> revisions(@PathVariable long yearId,@PathVariable long studentId,
            Authentication auth) {
        return response(service.revisions(yearId,studentId,actor(auth)));
    }

    private UserPrincipal actor(Authentication auth) { return access.principal(auth); }

    private static <T> ResponseEntity<ApiResponse<T>> response(T data) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ApiResponse.ok(data));
    }
}
