package vn.edu.thptphanvanhon.backend.modules.ai;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import org.springframework.security.core.Authentication;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.http.*;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.core.security.*;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.library.service.LibraryService;
import vn.edu.thptphanvanhon.backend.modules.content.service.ContentService;
import java.util.*;
@RestController @RequestMapping("/api/v1") @RequiredArgsConstructor
public class AiController {
 private final AiService ai; private final KnowledgeService knowledge; private final AcademicAccess access; private final PublicRateLimiter limiter; private final JdbcTemplate jdbc; private final LibraryService library; private final ContentService content;
 public record Question(@NotBlank @Size(min=1,max=1000) String question) {}
 public record Approval(@Pattern(regexp="DOCUMENT|CONTENT") String sourceType,@NotNull @Positive Long sourceId,boolean noPersonalData) {}
 private UserPrincipal principal(Authentication a) { return a==null||!(a.getPrincipal() instanceof UserPrincipal)?null:access.principal(a); }
 @PostMapping({"/ai/search","/public/ai/search"}) public ApiResponse<AiService.Answer> search(@Valid @RequestBody Question q,Authentication a,HttpServletRequest r) { limiter.check("ai-search",r.getRemoteAddr(),20,600); return ApiResponse.ok(ai.search(q.question(),principal(a))); }
 @PostMapping({"/ai/ask","/public/ai/ask"}) public ApiResponse<AiService.Answer> ask(@Valid @RequestBody Question q,Authentication a,HttpServletRequest r) { limiter.check("ai-ask",r.getRemoteAddr(),20,600); return ApiResponse.ok(ai.ask(q.question(),"ASK",principal(a))); }
 @PostMapping("/ai/summarize") public ApiResponse<AiService.Answer> summarize(@Valid @RequestBody Question q,Authentication a,HttpServletRequest r) { limiter.check("ai-tools",r.getRemoteAddr(),10,600); return ApiResponse.ok(ai.ask(q.question(),"SUMMARIZE",access.principal(a))); }
 @PostMapping("/ai/draft-announcement") public ApiResponse<AiService.Answer> draft(@Valid @RequestBody Question q,Authentication a,HttpServletRequest r) { limiter.check("ai-tools",r.getRemoteAddr(),10,600); return ApiResponse.ok(ai.ask(q.question(),"DRAFT",access.principal(a))); }
 @GetMapping("/ai/knowledge") public ApiResponse<List<Map<String,Object>>> sources(Authentication a) { return ApiResponse.ok(knowledge.list(access.principal(a))); }
 @PostMapping("/ai/knowledge") public ApiResponse<Map<String,Object>> approve(@Valid @RequestBody Approval q,Authentication a) { return ApiResponse.ok(knowledge.approve(q.sourceType(),q.sourceId(),q.noPersonalData(),access.principal(a))); }
 @DeleteMapping("/ai/knowledge/{id}") public ApiResponse<Void> disable(@PathVariable Long id,Authentication a) { knowledge.disable(id,access.principal(a)); return ApiResponse.ok(null); }
 @GetMapping("/public/knowledge/{id}/open") public ResponseEntity<Void> open(@PathVariable Long id,Authentication a) {
  var rows=jdbc.queryForList("select source_type,source_id,revision from knowledge_sources where id=? and enabled",id); if(rows.isEmpty()) throw new AppException(HttpStatus.NOT_FOUND,"SOURCE_NOT_FOUND","Nguồn không còn hiệu lực"); var s=rows.getFirst(); long origin=((Number)s.get("source_id")).longValue(); int revision=((Number)s.get("revision")).intValue(); String url;
  if("DOCUMENT".equals(s.get("source_type"))) { var doc=library.read(origin,principal(a)); if(doc.revision()!=revision) throw KnowledgeGuard.revoked(); url="/api/v1/public/documents/"+origin+"/download"; }
  else { var post=content.publicPost(origin); if(post.revision()!=revision) throw KnowledgeGuard.revoked(); url="/tin-tuc?article="+origin; }
  return ResponseEntity.status(302).location(java.net.URI.create(url)).build();
 }
}
