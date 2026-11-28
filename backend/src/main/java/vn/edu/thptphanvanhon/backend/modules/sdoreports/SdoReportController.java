package vn.edu.thptphanvanhon.backend.modules.sdoreports;

import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/sdo-reports")
@RequiredArgsConstructor
class SdoReportController {
    private final SdoReportService service;
    private final AcademicAccess access;

    @GetMapping("/periods")
    Map<String,Object> periods(@RequestParam(required=false) Long yearId,@RequestParam(required=false) String status,
            @RequestParam(defaultValue="1") int page,@RequestParam(defaultValue="20") int size,Authentication auth) {
        var result=service.list(yearId,status,page,size,access.principal(auth));
        return Map.of("success",true,"data",result.body(),"meta",Map.of("page",page,"size",size,
                "totalItems",result.meta().getTotalElements(),"totalPages",result.meta().getTotalPages()));
    }
    @PostMapping("/periods")
    ApiResponse<SdoReportService.Period> create(@RequestBody SdoReportService.Input input,Authentication auth) {
        return ApiResponse.ok(service.create(input,access.principal(auth)));
    }
    @GetMapping("/periods/{id}")
    ApiResponse<SdoReportService.Detail> detail(@PathVariable long id,Authentication auth) {
        return ApiResponse.ok(service.detail(id,access.principal(auth)));
    }
    @PostMapping("/periods/{id}/lock")
    ApiResponse<SdoReportService.Detail> lock(@PathVariable long id,@RequestBody SdoReportService.Version input,Authentication auth) {
        return ApiResponse.ok(service.lock(id,input,access.principal(auth)));
    }
    @GetMapping("/periods/{id}/export.xlsx")
    ResponseEntity<byte[]> export(@PathVariable long id,@RequestParam(required=false) String report,Authentication auth) {
        return service.export(id,report,access.principal(auth));
    }
}
