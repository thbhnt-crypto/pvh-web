package vn.edu.thptphanvanhon.backend.modules.ai;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import org.springframework.security.core.Authentication;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.core.security.*;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import java.util.*;
@RestController @RequestMapping("/api/v1") @RequiredArgsConstructor
public class ResearchController {
 private final ResearchService service; private final AcademicAccess access; private final PublicRateLimiter limiter;
 public record Route(@NotBlank @Size(min=3,max=1000) String text) {}
 public record Feedback(UUID receiptId,boolean helpful,@Size(max=2000) String notes,@Size(max=1000) String trainingText,boolean consent) {}
 public record Review(@NotBlank @Pattern(regexp="APPROVED|REJECTED") String status,@Size(max=64) String label,@Size(max=128) String groupId,@NotBlank @Size(max=2000) String notes) {}
 @PostMapping({"/ai/route","/public/ai/route"}) public ApiResponse<ResearchService.Suggestion> route(@Valid @RequestBody Route r,Authentication a,HttpServletRequest request) { limiter.check("ai-route",ClientIpResolver.resolve(request),30,600); var p=a!=null&&a.getPrincipal() instanceof UserPrincipal?access.principal(a):null; return ApiResponse.ok(service.route(r.text(),p)); }
 @PostMapping("/ai/feedback") public ApiResponse<Void> feedback(@Valid @RequestBody Feedback f,Authentication a,HttpServletRequest request) { var p=access.principal(a); limiter.check("ai-feedback",p.getId().toString(),20,3600); service.feedback(f.receiptId(),f.helpful(),f.notes(),f.trainingText(),f.consent(),p); return ApiResponse.ok(null); }
 @GetMapping("/ai/research/models") public ApiResponse<ResearchService.ModelCatalog> models(Authentication a) { return ApiResponse.ok(service.models(access.principal(a))); }
 @GetMapping("/ai/research/releases") public ApiResponse<List<Map<String,Object>>> releases(Authentication a) { return ApiResponse.ok(service.releases(access.principal(a))); }
 @PostMapping("/ai/research/models/{version}/activate") public ApiResponse<Void> activate(@PathVariable @Pattern(regexp="[a-z0-9_-]{1,150}") String version,Authentication a) { service.activate(version,access.principal(a)); return ApiResponse.ok(null); }
 @GetMapping("/ai/research/feedback") public ApiResponse<List<Map<String,Object>>> feedback(@RequestParam(defaultValue="PENDING") String status,@RequestParam(defaultValue="1") int page,Authentication a) { return ApiResponse.ok(service.feedback(status,page,access.principal(a))); }
 @PostMapping("/ai/research/feedback/{id}/review") public ApiResponse<Void> review(@PathVariable Long id,@Valid @RequestBody Review r,Authentication a) { service.review(id,r.status(),r.label(),r.groupId(),r.notes(),access.principal(a)); return ApiResponse.ok(null); }
 @GetMapping("/ai/research/approved-feedback") public ApiResponse<List<Map<String,Object>>> export(Authentication a) { return ApiResponse.ok(service.export(access.principal(a))); }
}
