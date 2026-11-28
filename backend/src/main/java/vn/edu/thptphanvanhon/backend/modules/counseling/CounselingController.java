package vn.edu.thptphanvanhon.backend.modules.counseling;

import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;

import java.util.List;

@RestController
@RequestMapping("/api/v1/counseling")
@RequiredArgsConstructor
class CounselingController {
    private final CounselingService service;
    private final AcademicAccess access;

    @GetMapping("/appointments")
    ResponseEntity<java.util.Map<String,Object>> list(@RequestParam(required=false) Long yearId,
            @RequestParam(required=false) String status,@RequestParam(defaultValue="1") int page,
            @RequestParam(defaultValue="20") int size,Authentication auth) {
        var result=service.list(yearId,status,page,size,access.principal(auth));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(java.util.Map.of(
                "success",true,"data",result.body(),"meta",java.util.Map.of("page",page,"size",size,
                    "totalItems",result.meta().getTotalElements(),"totalPages",result.meta().getTotalPages())));
    }
    @GetMapping("/counselors")
    ResponseEntity<ApiResponse<List<CounselingService.Counselor>>> counselors(Authentication auth) {
        return noStore(ApiResponse.ok(service.counselors(access.principal(auth))));
    }
    @GetMapping("/appointments/{id}")
    ResponseEntity<ApiResponse<CounselingService.Appointment>> detail(@PathVariable long id,Authentication auth) {
        return noStore(ApiResponse.ok(service.detail(id,access.principal(auth))));
    }
    @PostMapping("/appointments")
    ResponseEntity<ApiResponse<CounselingService.Appointment>> book(@RequestBody CounselingService.Book input,Authentication auth) {
        return noStore(ApiResponse.ok(service.book(input,access.principal(auth))));
    }
    @PutMapping("/appointments/{id}/record")
    ResponseEntity<ApiResponse<CounselingService.Appointment>> record(@PathVariable long id,
            @RequestBody CounselingService.RecordInput input,Authentication auth) {
        return noStore(ApiResponse.ok(service.saveRecord(id,input,access.principal(auth))));
    }
    @GetMapping("/appointments/{id}/record")
    ResponseEntity<ApiResponse<CounselingService.SessionRecord>> record(@PathVariable long id,Authentication auth) {
        return noStore(ApiResponse.ok(service.record(id,access.principal(auth))));
    }
    @PostMapping("/appointments/{id}/cancel")
    ResponseEntity<ApiResponse<CounselingService.Appointment>> cancel(@PathVariable long id,
            @RequestBody CounselingService.Version input,Authentication auth) {
        return noStore(ApiResponse.ok(service.cancel(id,input,access.principal(auth))));
    }

    private static <T> ResponseEntity<ApiResponse<T>> noStore(ApiResponse<T> result) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(result);
    }
}
