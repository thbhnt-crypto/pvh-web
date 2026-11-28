package vn.edu.thptphanvanhon.backend.modules.admission;

import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.ClientIpResolver;
import vn.edu.thptphanvanhon.backend.core.security.PublicRateLimiter;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

import static vn.edu.thptphanvanhon.backend.modules.admission.AdmissionDtos.*;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/v1")
class AdmissionController {
    private final AcademicAccess access;
    private final AdmissionService admission;
    private final AdmissionStore store;
    private final AdmissionImports imports;
    private final AdmissionPlacement placement;
    private final AdmissionPublication publication;
    private final AdmissionNews news;
    private final PublicRateLimiter limiter;

    @GetMapping("/admission/campaigns")
    ResponseEntity<ApiResponse<List<Campaign>>> campaigns(Authentication a) {
        staff(a);
        return noStore(admission.campaigns());
    }

    @PostMapping("/admission/campaigns")
    ResponseEntity<ApiResponse<Campaign>> create(@RequestBody CampaignInput input, Authentication a) {
        return ResponseEntity.status(HttpStatus.CREATED).cacheControl(CacheControl.noStore())
                .body(ApiResponse.created(admission.create(input, staff(a).getId())));
    }

    @GetMapping("/admission/campaigns/{id}")
    ResponseEntity<ApiResponse<Campaign>> campaign(@PathVariable long id, Authentication a) {
        staff(a);
        return noStore(admission.campaign(id));
    }

    @DeleteMapping("/admission/campaigns/{id}")
    ResponseEntity<ApiResponse<Map<String, Boolean>>> delete(@PathVariable long id, Authentication a) {
        staff(a);
        return noStore(admission.delete(id));
    }

    @GetMapping("/admission/campaigns/{id}/applications")
    ResponseEntity<ApiResponse<List<Application>>> applications(@PathVariable long id,
            @RequestParam(required = false) String status, Authentication a) {
        staff(a);
        return noStore(admission.applications(id, status));
    }

    @GetMapping("/admission/campaigns/{id}/import/template")
    ResponseEntity<byte[]> template(@PathVariable long id, @RequestParam(defaultValue = "false") boolean sample,
                                    Authentication a) {
        staff(a);
        return imports.template(id, sample);
    }

    @PostMapping(value = "/admission/campaigns/{id}/import/preview", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    ResponseEntity<ApiResponse<ImportPreview>> preview(@PathVariable long id,
            @RequestParam(required = false) MultipartFile file, Authentication a) {
        staff(a);
        return noStore(imports.preview(id, file));
    }

    @PostMapping(value = "/admission/campaigns/{id}/import/confirm", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    ResponseEntity<ApiResponse<ImportResult>> confirmImport(@PathVariable long id,
            @RequestParam(required = false) MultipartFile file, @RequestParam(required = false) String previewToken,
            Authentication a) {
        staff(a);
        return noStore(imports.confirm(id, file, previewToken));
    }

    @PostMapping("/admission/campaigns/{id}/sync")
    ResponseEntity<ApiResponse<ImportResult>> sync(@PathVariable long id, Authentication a) {
        staff(a);
        return noStore(imports.sync(id));
    }

    @GetMapping("/admission/campaigns/{id}/sync-logs")
    ResponseEntity<ApiResponse<List<SyncLog>>> logs(@PathVariable long id, Authentication a) {
        staff(a);
        store.campaign(id, false);
        return noStore(store.logs(id));
    }

    @PostMapping("/admission/campaigns/{id}/lookup-notifications")
    ResponseEntity<ApiResponse<Map<String, Integer>>> notifyLookup(@PathVariable long id, Authentication a) {
        staff(a);
        return noStore(admission.notifyLookup(id));
    }

    @PutMapping("/admission/campaigns/{id}/applications/{applicationId}/enrollment")
    ResponseEntity<ApiResponse<Application>> enrollment(@PathVariable long id, @PathVariable long applicationId,
            @RequestBody EnrollmentInput input, Authentication a) {
        staff(a);
        return noStore(admission.enrollment(id, applicationId, input));
    }

    @PostMapping("/admission/campaigns/{id}/close-enrollment")
    ResponseEntity<ApiResponse<Map<String, Integer>>> close(@PathVariable long id, Authentication a) {
        staff(a);
        return noStore(admission.closeEnrollment(id));
    }

    @PutMapping("/admission/campaigns/{id}/applications/{applicationId}/choices")
    ResponseEntity<ApiResponse<Application>> choices(@PathVariable long id, @PathVariable long applicationId,
            @RequestBody Choices input, Authentication a) {
        staff(a);
        return noStore(admission.setChoices(id, applicationId, input));
    }

    @PutMapping("/admission/campaigns/{id}/applications/{applicationId}/placement-constraints")
    ResponseEntity<ApiResponse<Application>> constraints(@PathVariable long id, @PathVariable long applicationId,
            @RequestBody Constraints input, Authentication a) {
        staff(a);
        return noStore(admission.constraints(id, applicationId, input));
    }

    @GetMapping("/admission/campaigns/{id}/placement")
    ResponseEntity<ApiResponse<Placement>> placement(@PathVariable long id, Authentication a) {
        staff(a);
        return noStore(placement.get(id));
    }

    @PostMapping("/admission/campaigns/{id}/placement/preview")
    ResponseEntity<ApiResponse<Placement>> place(@PathVariable long id, Authentication a) {
        staff(a);
        return noStore(placement.preview(id));
    }

    @PutMapping("/admission/campaigns/{id}/placement")
    ResponseEntity<ApiResponse<Placement>> edit(@PathVariable long id, @RequestBody EditPlacement input, Authentication a) {
        staff(a);
        return noStore(placement.edit(id, input));
    }

    @PostMapping("/admission/campaigns/{id}/placement/approve")
    ResponseEntity<ApiResponse<Placement>> approve(@PathVariable long id, @RequestBody Version input, Authentication a) {
        if (!access.global(access.principal(a), "principal")) throw AdmissionStore.forbidden("Chỉ Ban Giám hiệu được duyệt xếp lớp.");
        return noStore(placement.approve(id, input.version()));
    }

    @PostMapping("/admission/campaigns/{id}/complete")
    ResponseEntity<ApiResponse<Completion>> complete(@PathVariable long id, @RequestBody Version input, Authentication a) {
        staff(a);
        return noStore(publication.complete(id, input.version()));
    }

    @GetMapping("/admission/campaigns/{id}/classes/export")
    ResponseEntity<?> export(@PathVariable long id, @RequestParam(defaultValue = "xlsx") String format, Authentication a) {
        staff(a);
        var classes = publication.published(id);
        return switch (format) {
            case "xlsx" -> AdmissionWorkbook.export(classes);
            case "print", "cards" -> ResponseEntity.ok().cacheControl(CacheControl.noStore())
                    .contentType(new MediaType(MediaType.TEXT_HTML, StandardCharsets.UTF_8))
                    .body(AdmissionWorkbook.printable(classes, "cards".equals(format)));
            default -> throw AdmissionStore.invalid("INVALID_EXPORT_FORMAT", "Định dạng in hoặc xuất danh sách không hợp lệ.");
        };
    }

    @GetMapping("/admission/my-classes")
    ResponseEntity<ApiResponse<List<PublishedClass>>> mine(Authentication a) {
        return noStore(publication.ownClasses(access.principal(a)));
    }

    @GetMapping("/public/admission/news")
    ApiResponse<List<AdmissionNews.News>> news(@RequestParam(required = false) Integer year,
                                               @RequestParam(required = false) String type) {
        return ApiResponse.ok(news.list(year, type));
    }

    @PostMapping("/admission/news/sync")
    ApiResponse<List<AdmissionNews.Refresh>> refresh(Authentication a) {
        staff(a);
        return ApiResponse.ok(news.refresh());
    }

    @PostMapping("/public/admission/lookup")
    ResponseEntity<ApiResponse<PublicStatus>> lookup(@RequestBody Lookup input, HttpServletRequest request) {
        return perform(input, request, AdmissionService.PublicAction.LOOKUP);
    }

    @PostMapping("/public/admission/confirm")
    ResponseEntity<ApiResponse<PublicStatus>> confirm(@RequestBody Lookup input, HttpServletRequest request) {
        return perform(input, request, AdmissionService.PublicAction.CONFIRM);
    }

    @PostMapping("/public/admission/choices")
    ResponseEntity<ApiResponse<PublicStatus>> publicChoices(@RequestBody Lookup input, HttpServletRequest request) {
        return perform(input, request, AdmissionService.PublicAction.CHOICES);
    }

    private ResponseEntity<ApiResponse<PublicStatus>> perform(Lookup input, HttpServletRequest request,
                                                              AdmissionService.PublicAction action) {
        String ip = ClientIpResolver.resolve(request);
        limiter.check("admission-lookup", ip, 10, 600);
        // Use the database window for every request. The shared limiter deduplicates caller-provided request IDs.
        strictLimit("admission-window", PublicRateLimiter.digest(ip), 10);
        String code = input.lookupCode();
        if (code == null || !code.matches("[A-Za-z0-9_-]{10,48}")) {
            throw AdmissionStore.missing("LOOKUP_NOT_FOUND", "Không tìm thấy mã tra cứu.");
        }
        String hash = PublicRateLimiter.digest(code);
        var row = store.sql().query("""
                SELECT campaign_id,id FROM admission_applications WHERE lookup_hash=?
                """, (rs, n) -> new long[]{rs.getLong(1), rs.getLong(2)}, hash);
        if (row.isEmpty()) {
            strictLimit("admission-code-miss", hash, 5);
            throw AdmissionStore.missing("LOOKUP_NOT_FOUND", "Không tìm thấy mã tra cứu.");
        }
        return noStore(admission.publicAction(row.getFirst()[0], row.getFirst()[1], hash, input, action));
    }

    private void strictLimit(String operation, String hash, int threshold) {
        Long n = store.sql().queryForObject("""
                INSERT INTO public_rate_limits(operation,client_hash,hits,expires_at)
                VALUES (?,?,1,clock_timestamp()+interval '10 minutes')
                ON CONFLICT(operation,client_hash) DO UPDATE SET
                  hits=CASE WHEN public_rate_limits.expires_at<=clock_timestamp() THEN 1 ELSE public_rate_limits.hits+1 END,
                  expires_at=CASE WHEN public_rate_limits.expires_at<=clock_timestamp()
                    THEN clock_timestamp()+interval '10 minutes' ELSE public_rate_limits.expires_at END
                RETURNING hits
                """, Long.class, operation, hash);
        if (n != null && n > threshold) {
            throw new AppException(HttpStatus.TOO_MANY_REQUESTS, "RATE_LIMITED", "Thao tác quá nhiều lần. Vui lòng thử lại sau.");
        }
    }

    private UserPrincipal staff(Authentication a) {
        var principal = access.principal(a);
        access.manage(principal);
        return principal;
    }

    private static <T> ResponseEntity<ApiResponse<T>> noStore(T data) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ApiResponse.ok(data));
    }
}
