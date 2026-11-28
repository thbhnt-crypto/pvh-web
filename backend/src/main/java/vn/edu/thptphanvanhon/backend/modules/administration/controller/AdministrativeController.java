package vn.edu.thptphanvanhon.backend.modules.administration.controller;
import jakarta.validation.Valid;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.security.core.Authentication;
import org.springframework.http.*;
import vn.edu.thptphanvanhon.backend.core.common.*;
import vn.edu.thptphanvanhon.backend.core.security.ClientIpResolver;
import vn.edu.thptphanvanhon.backend.core.security.PublicRateLimiter;
import vn.edu.thptphanvanhon.backend.core.storage.SafeFileUpload;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.attendance.dto.AttendanceDtos.FileDto;
import vn.edu.thptphanvanhon.backend.modules.administration.service.AdministrativeService;
import vn.edu.thptphanvanhon.backend.modules.administration.dto.AdministrativeDtos.*;
import vn.edu.thptphanvanhon.backend.modules.administration.entity.RequestMessage;
import java.io.IOException;
import java.util.List;
@RestController @RequestMapping("/api/v1") @RequiredArgsConstructor
public class AdministrativeController {
    private final AdministrativeService service;
    private final AcademicAccess access;
    private final PublicRateLimiter limiter;
    private final SafeFileUpload upload;
    @GetMapping("/admin/admin-requests/staff") public ApiResponse<List<StaffOption>> staff(Authentication a) { return ApiResponse.ok(service.staffOptions(access.principal(a))); }
    @PostMapping("/public/admin-requests") public ResponseEntity<ApiResponse<PublicReceipt>> submit(@Valid @RequestBody RequestInput r,HttpServletRequest request) {
        limiter.check("request-submit",ClientIpResolver.resolve(request),10,3600);
        return ResponseEntity.status(HttpStatus.CREATED).cacheControl(CacheControl.noStore()).body(ApiResponse.created(service.submit(r,AdministrativeService.guestOwner(request.getSession(true).getId()))));
    }
    @GetMapping("/public/admin-requests") public ResponseEntity<ApiResponse<PublicReceipt>> lookup(@RequestParam(required=false) String code,HttpServletRequest request) {
        limiter.check("request-lookup",ClientIpResolver.resolve(request),30,600);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).header("Referrer-Policy","no-referrer").body(ApiResponse.ok(service.lookup(code)));
    }
    @PostMapping(value="/public/admin-request-files",consumes=MediaType.MULTIPART_FORM_DATA_VALUE) public ResponseEntity<ApiResponse<FileDto>> upload(@RequestParam MultipartFile file,HttpServletRequest request) throws IOException {
        limiter.check("request-upload",ClientIpResolver.resolve(request),10,3600);
        var f=upload.upload(file,AdministrativeService.guestOwner(request.getSession(true).getId()));
        return ResponseEntity.status(HttpStatus.CREATED).cacheControl(CacheControl.noStore()).body(ApiResponse.created(new FileDto(f.getId(),f.getOriginalName(),f.getFileSize(),f.getContentType())));
    }
    @GetMapping("/admin/admin-requests") public ApiResponse<List<StaffRequest>> list(@RequestParam(required=false) String status,@RequestParam(defaultValue="1") int page,@RequestParam(defaultValue="20") int size,Authentication a) {
        var result=service.list(status,page,size,access.principal(a)); return ApiResponse.ok(result.getContent(),new PageMeta(result.getNumber()+1,result.getSize(),result.getTotalElements(),result.getTotalPages()));
    }
    @PutMapping("/admin/admin-requests/{id}") public ApiResponse<StaffRequest> update(@PathVariable Long id,@Valid @RequestBody UpdateRequest r,Authentication a) { return ApiResponse.ok(service.update(id,r,access.principal(a))); }
    @GetMapping("/admin/admin-requests/{id}/messages") public ApiResponse<List<RequestMessage>> history(@PathVariable Long id,Authentication a) { return ApiResponse.ok(service.history(id,access.principal(a))); }
}
