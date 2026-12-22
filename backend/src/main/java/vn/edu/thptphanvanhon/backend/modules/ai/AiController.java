package vn.edu.thptphanvanhon.backend.modules.ai;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.ClientIpResolver;
import vn.edu.thptphanvanhon.backend.core.security.PublicRateLimiter;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.content.service.ContentService;
import vn.edu.thptphanvanhon.backend.modules.library.service.LibraryService;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class AiController {

    private static final String SESSION_TURNS_PREFIX = "PVH_AI_SESSION_TURNS:";
    private static final int MAX_SESSION_TURNS = 10;
    private static final int PUBLIC_RPM_PER_IP = 10;
    private static final int AUTH_RPM_PER_USER = 30;
    private static final int WINDOW_SECONDS = 60;

    private final AiService ai;
    private final AiContentAssistantService contentAssistant;
    private final KnowledgeService knowledge;
    private final AcademicAccess access;
    private final PublicRateLimiter limiter;
    private final JdbcTemplate jdbc;
    private final LibraryService library;
    private final ContentService content;

    public record Question(
            @NotBlank @Size(min = 1, max = 4000) String question,
            @Positive Long studentId,
            Boolean resetSession,
            @Size(max = 10) List<AiContentAssistantService.@Valid AttachmentInput> attachments,
            Boolean forceContentDraft) {
        public Question(String question) {
            this(question, null, false, List.of(), false);
        }

        public Question(String question, Long studentId, Boolean resetSession) {
            this(question, studentId, resetSession, List.of(), false);
        }

        public Question(
                String question,
                Long studentId,
                Boolean resetSession,
                List<AiContentAssistantService.AttachmentInput> attachments) {
            this(question, studentId, resetSession, attachments, false);
        }
    }

    public record Approval(
            @Pattern(regexp = "DOCUMENT|CONTENT") String sourceType,
            @NotNull @Positive Long sourceId,
            boolean noPersonalData) {}

    private UserPrincipal principal(Authentication a) {
        return a == null || !(a.getPrincipal() instanceof UserPrincipal) ? null : access.principal(a);
    }

    @GetMapping("/ai/suggestions")
    public ApiResponse<AiService.SuggestionsDto> suggestions(Authentication a, HttpServletRequest r) {
        UserPrincipal p = access.principal(a);
        HttpSession session = r.getSession(false);
        return ApiResponse.ok(ai.suggestions(p, readSessionTurns(session, p)));
    }

    @GetMapping("/public/ai/suggestions")
    public ApiResponse<AiService.SuggestionsDto> publicSuggestions() {
        // Cổng công khai tuyệt đối không trả gợi ý cá nhân hay sessionTurns kể cả khi có cookie đăng nhập
        return ApiResponse.ok(ai.suggestions(null, List.of()));
    }

    @DeleteMapping("/ai/conversation")
    public ApiResponse<Void> clearConversation(Authentication a, HttpServletRequest r) {
        UserPrincipal p = access.principal(a);
        HttpSession session = r.getSession(false);
        if (session != null && p.getId() != null) {
            session.removeAttribute(sessionAttrKey(p));
        }
        contentAssistant.discardUnpublishedDraft(p);
        return ApiResponse.ok(null);
    }

    @GetMapping("/ai/content-draft")
    public ApiResponse<AiContentAssistantService.DraftDto> currentContentDraft(Authentication a) {
        return ApiResponse.ok(contentAssistant.getCurrentDraft(access.principal(a)));
    }

    @PostMapping("/ai/content-draft/action")
    public ApiResponse<AiContentAssistantService.DraftActionResponse> executeContentDraftAction(
            @Valid @RequestBody AiContentAssistantService.DraftActionRequest req, Authentication a) {
        UserPrincipal p = access.principal(a);
        limiter.check("ai-content-action", "u:" + p.getId(), AUTH_RPM_PER_USER, WINDOW_SECONDS);
        return ApiResponse.ok(contentAssistant.executeAction(req, p));
    }

    @PostMapping("/ai/search")
    public ApiResponse<AiService.Answer> search(@Valid @RequestBody Question q, Authentication a) {
        UserPrincipal p = access.principal(a);
        limiter.check("ai-search-auth", "u:" + p.getId(), AUTH_RPM_PER_USER, WINDOW_SECONDS);
        return ApiResponse.ok(ai.search(q.question(), p));
    }

    @PostMapping("/public/ai/search")
    public ApiResponse<AiService.Answer> publicSearch(@Valid @RequestBody Question q, HttpServletRequest r) {
        limiter.check("ai-search-public", ClientIpResolver.resolve(r), PUBLIC_RPM_PER_IP, WINDOW_SECONDS);
        return ApiResponse.ok(ai.search(q.question(), null));
    }

    @PostMapping("/ai/ask")
    public ApiResponse<AiService.Answer> ask(@Valid @RequestBody Question q, Authentication a, HttpServletRequest r) {
        UserPrincipal p = access.principal(a);
        limiter.check("ai-ask-auth", "u:" + p.getId(), AUTH_RPM_PER_USER, WINDOW_SECONDS);
        HttpSession session = r.getSession(true);
        if (Boolean.TRUE.equals(q.resetSession())) {
            session.removeAttribute(sessionAttrKey(p));
        }
        List<AiService.SessionTurn> history = readSessionTurns(session, p);
        AiService.Answer answer = ai.ask(
                q.question(), "ASK", q.studentId(), history, q.attachments(), Boolean.TRUE.equals(q.forceContentDraft()), p);
        appendSessionTurn(session, p, history, q.question(), answer);
        return ApiResponse.ok(answer);
    }

    @PostMapping("/public/ai/ask")
    public ApiResponse<AiService.Answer> publicAsk(@Valid @RequestBody Question q, Authentication a, HttpServletRequest r) {
        limiter.check("ai-ask-public", ClientIpResolver.resolve(r), PUBLIC_RPM_PER_IP, WINDOW_SECONDS);
        if ((q.attachments() != null && !q.attachments().isEmpty()) || Boolean.TRUE.equals(q.forceContentDraft())) {
            throw new AppException(HttpStatus.FORBIDDEN, "PUBLIC_ATTACHMENTS_FORBIDDEN",
                    "Cổng công khai không hỗ trợ đính kèm tệp hoặc đăng bài");
        }
        boolean loggedIn = principal(a) != null;
        return ApiResponse.ok(ai.askPublic(q.question(), q.studentId(), loggedIn));
    }

    @PostMapping("/ai/summarize")
    public ApiResponse<AiService.Answer> summarize(@Valid @RequestBody Question q, Authentication a) {
        UserPrincipal p = access.principal(a);
        limiter.check("ai-tools-auth", "u:" + p.getId(), AUTH_RPM_PER_USER, WINDOW_SECONDS);
        return ApiResponse.ok(ai.ask(q.question(), "SUMMARIZE", p));
    }

    @PostMapping("/ai/draft-announcement")
    public ApiResponse<AiService.Answer> draft(@Valid @RequestBody Question q, Authentication a) {
        UserPrincipal p = access.principal(a);
        limiter.check("ai-tools-auth", "u:" + p.getId(), AUTH_RPM_PER_USER, WINDOW_SECONDS);
        return ApiResponse.ok(ai.ask(q.question(), "DRAFT", p));
    }

    @GetMapping("/ai/knowledge")
    public ApiResponse<List<Map<String, Object>>> sources(Authentication a) {
        return ApiResponse.ok(knowledge.list(access.principal(a)));
    }

    @PostMapping("/ai/knowledge")
    public ApiResponse<Map<String, Object>> approve(@Valid @RequestBody Approval q, Authentication a) {
        return ApiResponse.ok(knowledge.approve(q.sourceType(), q.sourceId(), q.noPersonalData(), access.principal(a)));
    }

    @DeleteMapping("/ai/knowledge/{id}")
    public ApiResponse<Void> disable(@PathVariable Long id, Authentication a) {
        knowledge.disable(id, access.principal(a));
        return ApiResponse.ok(null);
    }

    @GetMapping("/public/knowledge/{id}/open")
    public ResponseEntity<Void> open(@PathVariable Long id, Authentication a) {
        var rows = jdbc.queryForList("select source_type,source_id,revision from knowledge_sources where id=? and enabled", id);
        if (rows.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "SOURCE_NOT_FOUND", "Nguồn không còn hiệu lực");
        }
        var s = rows.getFirst();
        long origin = ((Number) s.get("source_id")).longValue();
        int revision = ((Number) s.get("revision")).intValue();
        String url;
        if ("DOCUMENT".equals(s.get("source_type"))) {
            var doc = library.read(origin, principal(a));
            if (doc.revision() != revision) throw KnowledgeGuard.revoked();
            url = "/api/v1/public/documents/" + origin + "/download";
        } else {
            var post = content.publicPost(origin);
            if (post.revision() != revision) throw KnowledgeGuard.revoked();
            url = "/tin-tuc?article=" + origin;
        }
        return ResponseEntity.status(302).location(java.net.URI.create(url)).build();
    }

    private static String sessionAttrKey(UserPrincipal p) {
        return SESSION_TURNS_PREFIX + p.getId();
    }

    @SuppressWarnings("unchecked")
    private static List<AiService.SessionTurn> readSessionTurns(HttpSession session, UserPrincipal p) {
        if (session == null || p == null || p.getId() == null) {
            return List.of();
        }
        Object raw = session.getAttribute(sessionAttrKey(p));
        if (raw instanceof List<?> list) {
            List<AiService.SessionTurn> out = new ArrayList<>();
            for (Object item : list) {
                if (item instanceof AiService.SessionTurn t) {
                    out.add(t);
                }
            }
            return out;
        }
        return List.of();
    }

    private static void appendSessionTurn(
            HttpSession session, UserPrincipal p, List<AiService.SessionTurn> existing, String question, AiService.Answer answer) {
        if (session == null || p == null || p.getId() == null) {
            return;
        }
        List<AiService.SessionTurn> next = new ArrayList<>(existing);
        if (next.size() >= MAX_SESSION_TURNS) {
            next = new ArrayList<>(next.subList(next.size() - MAX_SESSION_TURNS + 1, next.size()));
        }
        next.add(new AiService.SessionTurn(
                question.trim(),
                answer.answer(),
                answer.status(),
                answer.answerMode(),
                answer.tier() == null ? 0 : answer.tier(),
                OffsetDateTime.now(AiTextUtils.VN_ZONE).toString()));
        session.setAttribute(sessionAttrKey(p), next);
    }
}
