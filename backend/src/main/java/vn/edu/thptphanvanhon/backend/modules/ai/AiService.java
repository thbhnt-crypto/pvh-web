package vn.edu.thptphanvanhon.backend.modules.ai;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import tools.jackson.databind.ObjectMapper;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;

import java.time.LocalDate;
import java.util.*;

@Slf4j
@Service
public class AiService {

    private static final String DAILY_LIMIT_NOTE =
            "\n\n*(Lưu ý: Hệ thống đã chạm trần gọi mô hình Gemini trong ngày, trợ lý hiển thị trực tiếp dữ liệu chuẩn từ kho nhà trường.)*";

    private final AiGateway ai;
    private final KnowledgeGuard guard;
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;
    private final AcademicAccess access;
    private final ChatbotPolicy policy;

    // 3-tier collaborators (nullable only in legacy 6-arg Mockito unit tests)
    private final PersonalToolsService personalTools;
    private final SchoolKnowledgeSearchService knowledgeSearch;
    private final GeminiLlmClient llmClient;
    private final AiContentAssistantService contentAssistant;

    @Value("${app.ai.demo-answers:false}")
    private boolean demoAnswers;

    public AiService(
            AiGateway ai,
            KnowledgeGuard guard,
            JdbcTemplate jdbc,
            ObjectMapper mapper,
            AcademicAccess access,
            ChatbotPolicy policy) {
        this(ai, guard, jdbc, mapper, access, policy, null, null, null, null);
    }

    public AiService(
            AiGateway ai,
            KnowledgeGuard guard,
            JdbcTemplate jdbc,
            ObjectMapper mapper,
            AcademicAccess access,
            ChatbotPolicy policy,
            PersonalToolsService personalTools,
            SchoolKnowledgeSearchService knowledgeSearch,
            GeminiLlmClient llmClient) {
        this(ai, guard, jdbc, mapper, access, policy, personalTools, knowledgeSearch, llmClient, null);
    }

    @Autowired
    public AiService(
            AiGateway ai,
            KnowledgeGuard guard,
            JdbcTemplate jdbc,
            ObjectMapper mapper,
            AcademicAccess access,
            ChatbotPolicy policy,
            PersonalToolsService personalTools,
            SchoolKnowledgeSearchService knowledgeSearch,
            GeminiLlmClient llmClient,
            AiContentAssistantService contentAssistant) {
        this.ai = ai;
        this.guard = guard;
        this.jdbc = jdbc;
        this.mapper = mapper;
        this.access = access;
        this.policy = policy;
        this.personalTools = personalTools;
        this.knowledgeSearch = knowledgeSearch;
        this.llmClient = llmClient;
        this.contentAssistant = contentAssistant;
    }

    public record Citation(
            String chunkId,
            Long sourceId,
            int revision,
            String title,
            String url,
            String excerpt) {
        public Citation(String chunkId, Long sourceId, int revision, String title, String url) {
            this(chunkId, sourceId, revision, title, url, null);
        }
    }

    public record MetricItem(String label, String value, String badge) {}

    public record StructuredData(
            String kind,
            String title,
            List<String> columns,
            List<List<String>> rows,
            List<MetricItem> items) {}

    public record SessionTurn(
            String question,
            String answer,
            String status,
            String answerMode,
            int tier,
            String askedAt) implements java.io.Serializable {}

    public record CapabilitiesDto(
            boolean personalData,
            boolean knowledgeSearch,
            boolean llmConfigured,
            String llmProvider,
            String llmModel,
            int geminiDailyLimit,
            boolean canSummarizeAndDraft,
            boolean canAutoPostContent,
            boolean canPublishDirectly) {
        public CapabilitiesDto(
                boolean personalData,
                boolean knowledgeSearch,
                boolean llmConfigured,
                String llmProvider,
                String llmModel,
                int geminiDailyLimit,
                boolean canSummarizeAndDraft) {
            this(personalData, knowledgeSearch, llmConfigured, llmProvider, llmModel, geminiDailyLimit,
                    canSummarizeAndDraft, false, false);
        }
    }

    public record SuggestionsDto(
            String roleGroup,
            String roleLabel,
            String disclaimer,
            List<String> suggestions,
            CapabilitiesDto capabilities,
            List<SessionTurn> sessionTurns,
            AiContentAssistantService.DraftDto contentDraft) {
        public SuggestionsDto(
                String roleGroup,
                String roleLabel,
                String disclaimer,
                List<String> suggestions,
                CapabilitiesDto capabilities,
                List<SessionTurn> sessionTurns) {
            this(roleGroup, roleLabel, disclaimer, suggestions, capabilities, sessionTurns, null);
        }
    }

    public record Answer(
            UUID receiptId,
            String answer,
            List<Citation> citations,
            boolean refused,
            boolean draft,
            String status,
            String answerMode,
            String policyVersion,
            Integer tier,
            boolean llmUsed,
            String llmModel,
            String disclaimer,
            StructuredData structuredData,
            List<String> suggestedQuestions,
            AiContentAssistantService.DraftDto contentDraft) {
        public Answer(
                UUID receiptId,
                String answer,
                List<Citation> citations,
                boolean refused,
                boolean draft,
                String status,
                String answerMode,
                String policyVersion,
                Integer tier,
                boolean llmUsed,
                String llmModel,
                String disclaimer,
                StructuredData structuredData,
                List<String> suggestedQuestions) {
            this(receiptId, answer, citations, refused, draft, status, answerMode, policyVersion,
                    tier, llmUsed, llmModel, disclaimer, structuredData, suggestedQuestions, null);
        }

        public Answer(
                UUID receiptId,
                String answer,
                List<Citation> citations,
                boolean refused,
                boolean draft,
                String status,
                String answerMode,
                String policyVersion) {
            this(receiptId, answer, citations, refused, draft, status, answerMode, policyVersion,
                    0, false, null, AiTextUtils.DISCLAIMER, null, List.of(), null);
        }
    }

    public SuggestionsDto suggestions(UserPrincipal p, List<SessionTurn> sessionTurns) {
        AiTextUtils.RoleProfile prof = AiTextUtils.profileFor(p);
        boolean canDraft = p != null && access.global(p, "principal", "giao_vu", "van_phong");
        boolean canAutoPost = p != null && contentAssistant != null && contentAssistant.canAutoPost(p);
        boolean canPublishDirect = p != null && contentAssistant != null && contentAssistant.canPublishDirectly(p);
        AiContentAssistantService.DraftDto activeDraft = canAutoPost ? contentAssistant.getCurrentDraft(p) : null;
        boolean llmCfg = llmClient != null && llmClient.isConfigured();
        String provider = llmClient != null ? llmClient.activeProvider() : "gemini";
        String model = llmClient != null ? llmClient.activeModel() : "gemini-4-hydrogen";
        int dailyLimit = llmClient != null ? llmClient.getGeminiDailyLimit() : 500;
        List<String> suggestionList = new ArrayList<>(prof.suggestions());
        if (canAutoPost) {
            String cmsPrompt = canPublishDirect
                    ? "Soạn và đăng bài thông báo mới lên trang chủ"
                    : "Soạn bài thông báo mới gửi Ban Giám hiệu duyệt";
            if (!suggestionList.contains(cmsPrompt)) {
                suggestionList.add(0, cmsPrompt);
            }
        }
        return new SuggestionsDto(
                prof.roleGroup(),
                prof.roleLabel(),
                AiTextUtils.DISCLAIMER,
                List.copyOf(suggestionList),
                new CapabilitiesDto(p != null, true, llmCfg, provider, model, dailyLimit, canDraft, canAutoPost, canPublishDirect),
                p == null || sessionTurns == null ? List.of() : sessionTurns,
                activeDraft);
    }

    private Answer reply(ChatbotPolicy.Decision decision, boolean draft, UserPrincipal p) {
        List<String> sug = AiTextUtils.profileFor(p).suggestions();
        return new Answer(
                null,
                decision.message(),
                List.of(),
                !decision.status().equals("WELCOME"),
                draft,
                decision.status(),
                "POLICY",
                policy.version(),
                0,
                false,
                null,
                AiTextUtils.DISCLAIMER,
                null,
                sug);
    }

    public Answer search(String question, UserPrincipal p) {
        if (knowledgeSearch == null) {
            return legacySearch(question, p);
        }
        String norm = AiTextUtils.normalizeAscii(question);
        var quickGuard = checkSafetyAndGreeting(question, norm, p);
        if (quickGuard != null) {
            return quickGuard;
        }
        try {
            var found = ai.call("retrieve", Map.of("question", question), p == null ? "guest" : p.getId().toString(), Map.of(), AiGateway.Search.class);
            var contexts = guard.authorize(found.chunkIds(), p).stream().limit(5).toList();
            if (!contexts.isEmpty()) {
                guard.revalidate(contexts, p);
                var citations = contexts.stream().map(c -> new Citation(c.chunkId(), c.sourceId(), c.revision(), c.title(), "/api/v1/public/knowledge/" + c.sourceId() + "/open", c.text())).toList();
                String excerpts = contexts.stream().map(c -> c.title() + " · bản " + c.revision() + "\n" + c.text()).collect(java.util.stream.Collectors.joining("\n\n"));
                return new Answer(null, excerpts, citations, false, false, "ANSWERED", "SEARCH", policy.version(),
                        2, false, null, AiTextUtils.DISCLAIMER, null, AiTextUtils.profileFor(p).suggestions().stream().limit(3).toList());
            }
        } catch (Exception ignored) {
            // ai-service tắt -> chuyển sang PostgreSQL full-text search
        }

        var hits = knowledgeSearch.search(question, p, 5);
        if (hits.isEmpty()) {
            return reply(policy.decision("INSUFFICIENT_EVIDENCE"), false, p);
        }
        var citations = hits.stream().map(SchoolKnowledgeSearchService.KnowledgeHit::toCitation).toList();
        String excerpts = hits.stream()
                .map(h -> "**" + h.title() + "**\n" + h.excerpt())
                .collect(java.util.stream.Collectors.joining("\n\n"));
        return new Answer(
                null, excerpts, citations, false, false, "ANSWERED", "KNOWLEDGE_FTS", "school-ai-v2",
                2, false, null, AiTextUtils.DISCLAIMER, null, AiTextUtils.profileFor(p).suggestions().stream().limit(3).toList());
    }

    /**
     * Cổng công khai `/api/v1/public/ai/ask`:
     * - KHÔNG BAO GIỜ trả dữ liệu cá nhân, kể cả khi người dùng đang có cookie đăng nhập (`loggedIn = true`).
     * - Khách KHÔNG được dùng Gemini cho câu hỏi học tập chung (giải bài, dịch, viết…), chỉ được Gemini diễn đạt lại đoạn trích công khai Tầng 2.
     */
    public Answer askPublic(String question, Long requestedStudentId, boolean loggedIn) {
        if (personalTools == null || knowledgeSearch == null) {
            return legacyAsk(question, "ASK", null);
        }
        String norm = AiTextUtils.normalizeAscii(question);
        Answer safety = checkSafetyAndGreeting(question, norm, null);
        if (safety != null) {
            return safety;
        }
        if (contentAssistant != null && contentAssistant.isExplicitAutoPostIntent(norm)) {
            String msg = loggedIn
                    ? "Cổng công khai không hỗ trợ soạn thảo hay tự động đăng bài. Vui lòng chuyển sang Trợ lý AI trong cổng nội bộ tại `/portal/tro-ly-ai` để thao tác theo đúng quyền biên tập."
                    : "Chức năng soạn thảo và tự động đăng bài lên trang chủ chỉ dành cho cán bộ được phân quyền đã đăng nhập. Vui lòng đăng nhập tại `/login`.";
            return new Answer(
                    null, msg, List.of(), true, false, "AUTH_REQUIRED", "POLICY", "school-ai-v2",
                    0, false, null, AiTextUtils.DISCLAIMER, null, AiTextUtils.profileFor(null).suggestions());
        }
        if (requestedStudentId != null || personalTools.isPersonalQuestionForPublicChannel(question, norm)) {
            String msg = loggedIn
                    ? "Để bảo mật dữ liệu cá nhân, cổng công khai không hiển thị điểm số, thời khóa biểu cá nhân, chuyên cần hay hồ sơ kể cả khi bạn đã đăng nhập. Vui lòng chuyển sang Trợ lý AI trong cổng nội bộ tại `/portal/tro-ly-ai` (`/ai`) để tra cứu."
                    : "Thông tin cá nhân và dữ liệu nội bộ (điểm số, thời khóa biểu cá nhân, chuyên cần, mượn sách, số liệu quản trị) yêu cầu đăng nhập tài khoản. Vui lòng đăng nhập tại `/login` để trợ lý tra cứu đúng phạm vi quyền của bạn.";
            return new Answer(
                    null, msg, List.of(), true, false, "AUTH_REQUIRED", "POLICY", "school-ai-v2",
                    0, false, null, AiTextUtils.DISCLAIMER, null, AiTextUtils.profileFor(null).suggestions());
        }
        return answerTier2And3(question, norm, "ASK", List.of(), null, true);
    }

    public Answer ask(String question, String mode, UserPrincipal p) {
        return ask(question, mode, null, List.of(), List.of(), p);
    }

    public Answer ask(String question, String mode, Long requestedStudentId, List<SessionTurn> history, UserPrincipal p) {
        return ask(question, mode, requestedStudentId, history, List.of(), p);
    }

    public Answer ask(
            String question,
            String mode,
            Long requestedStudentId,
            List<SessionTurn> history,
            List<AiContentAssistantService.AttachmentInput> attachments,
            UserPrincipal p) {
        return ask(question, mode, requestedStudentId, history, attachments, false, p);
    }

    public Answer ask(
            String question,
            String mode,
            Long requestedStudentId,
            List<SessionTurn> history,
            List<AiContentAssistantService.AttachmentInput> attachments,
            boolean forceContentDraft,
            UserPrincipal p) {
        if (!"ASK".equals(mode) && !access.global(p, "principal", "giao_vu", "van_phong")) {
            throw new AppException(HttpStatus.FORBIDDEN, "AI_TOOL_FORBIDDEN", "Công cụ soạn thảo dành cho cán bộ được phân quyền");
        }
        if (personalTools == null || knowledgeSearch == null) {
            return legacyAsk(question, mode, p);
        }
        if (p == null) {
            return askPublic(question, requestedStudentId, false);
        }

        // Công cụ Tóm tắt & Soạn thông báo: hoạt động 100% không cần LLM (có Gemini thì mượt hơn)
        if ("SUMMARIZE".equals(mode)) {
            return handleSummarize(question, p);
        }
        if ("DRAFT".equals(mode)) {
            return handleDraftAnnouncement(question, p);
        }

        String norm = AiTextUtils.normalizeAscii(question);
        boolean hasAttachments = attachments != null && !attachments.isEmpty();

        // 0. Kiểm tra vượt rào bảo mật, lời chào, ngoài phạm vi học đường rõ ràng
        Answer safety = checkSafetyAndGreeting(question, norm, p, hasAttachments || forceContentDraft);
        if (safety != null) {
            return safety;
        }

        // 0b. Trợ lý biên tập & tự động đăng bài (khi có quyền CMS hoặc người dùng yêu cầu đăng bài / đính kèm ảnh)
        if (contentAssistant != null) {
            Optional<Answer> contentAns = contentAssistant.tryHandle(question, norm, history, attachments, forceContentDraft, p);
            if (contentAns.isPresent()) {
                Answer ans = contentAns.get();
                persistReceiptIfAuthenticated(p, mode, List.of(), ans.refused() ? "REFUSED" : "ANSWERED", ans.receiptId());
                return ans;
            }
        }

        // 1. TẦNG 1: Dữ liệu cá nhân & số liệu vận hành theo đúng quyền
        Optional<Answer> tier1 = personalTools.tryAnswerPersonalQuestion(question, requestedStudentId, history, p);
        if (tier1.isPresent()) {
            Answer ans = tier1.get();
            if (!ans.refused()
                    && "ANSWERED".equals(ans.status())
                    && "PERSONAL_DATA".equals(ans.answerMode())
                    && llmClient != null
                    && llmClient.isNaturalPersonalReplyEnabled()
                    && llmClient.isConfigured()
                    && !AiTextUtils.containsSensitiveIdentifier(question)
                    && !isSensitiveMedicalOrMultiPersonOutput(norm, ans)) {
                ans = maybeRewritePersonalWithAnonymizedLlm(question, ans, history, p);
            }
            persistReceiptIfAuthenticated(p, mode, List.of(), ans.refused() ? "REFUSED" : "ANSWERED", ans.receiptId());
            return ans;
        }

        // 2 & 3. TẦNG 2 (Quy chế/Kho tri thức) + TẦNG 3 (Gemini học tập & nối tiếp ngữ cảnh cho người đã đăng nhập)
        Answer ans = answerTier2And3(question, norm, mode, history, p, false);
        if (!ans.refused() && "ANSWERED".equals(ans.status()) && personalTools.isAbsenceLimitRegulationQuestion(norm)) {
            Optional<String> personalNote = personalTools.buildOneLinePersonalAbsenceNote(p);
            if (personalNote.isPresent()) {
                return new Answer(
                        ans.receiptId(),
                        ans.answer() + "\n\n" + personalNote.get(),
                        ans.citations(),
                        ans.refused(),
                        ans.draft(),
                        ans.status(),
                        ans.answerMode(),
                        ans.policyVersion(),
                        ans.tier(),
                        ans.llmUsed(),
                        ans.llmModel(),
                        ans.disclaimer(),
                        ans.structuredData(),
                        ans.suggestedQuestions());
            }
        }
        return ans;
    }

    private Answer maybeRewritePersonalWithAnonymizedLlm(
            String question, Answer rawTier1, List<SessionTurn> history, UserPrincipal p) {
        String viewerName = p == null ? null : p.getFullName();
        String anonAnswer = AiTextUtils.anonymizeForLlm(rawTier1.answer(), viewerName);
        String anonTable = AiTextUtils.formatStructuredDataForLlm(rawTier1.structuredData(), viewerName);
        String combined = anonTable.isBlank() ? anonAnswer : (anonAnswer + "\n\n" + anonTable);
        List<GeminiLlmClient.ChatTurn> anonHistory = toAnonymizedHistory(history, viewerName);
        String roleLabel = AiTextUtils.profileFor(p).roleLabel();
        GeminiLlmClient.LlmOutcome out = llmClient.rewritePersonalAnswerWithContext(question, roleLabel, combined, anonHistory);
        if (out.text().isPresent()) {
            return new Answer(
                    rawTier1.receiptId(),
                    out.text().get(),
                    rawTier1.citations(),
                    false,
                    false,
                    "ANSWERED",
                    "PERSONAL_DATA",
                    rawTier1.policyVersion(),
                    1,
                    true,
                    out.model(),
                    rawTier1.disclaimer(),
                    rawTier1.structuredData(),
                    rawTier1.suggestedQuestions());
        }
        return rawTier1;
    }

    private static boolean isSensitiveMedicalOrMultiPersonOutput(String norm, Answer ans) {
        if (AiTextUtils.containsAny(norm, "y te", "di ung", "luu y cham soc", "suc khoe", "cham soc dac biet")) {
            return true;
        }
        if (ans.answer() != null && ans.answer().toLowerCase(Locale.ROOT).contains("cảnh báo y tế")) {
            return true;
        }
        StructuredData sd = ans.structuredData();
        if (sd != null && sd.columns() != null) {
            for (String col : sd.columns()) {
                if ("Họ và tên".equals(col) || "Giáo viên / Cán bộ".equals(col)) {
                    return true;
                }
            }
        }
        return false;
    }

    private static List<GeminiLlmClient.ChatTurn> toAnonymizedHistory(List<SessionTurn> history, String viewerName) {
        if (history == null || history.isEmpty()) {
            return List.of();
        }
        List<GeminiLlmClient.ChatTurn> turns = new ArrayList<>();
        for (SessionTurn t : history) {
            if (t == null || !"ANSWERED".equals(t.status())) {
                continue;
            }
            if (t.question() == null || t.answer() == null) {
                continue;
            }
            if (AiTextUtils.containsSensitiveIdentifier(t.question())) {
                continue;
            }
            String cleanQ = AiTextUtils.anonymizeForLlm(t.question(), viewerName);
            String cleanA = AiTextUtils.anonymizeForLlm(t.answer(), viewerName);
            if (!cleanQ.isBlank() && !cleanA.isBlank()
                    && !AiTextUtils.containsSensitiveIdentifier(cleanQ)
                    && !AiTextUtils.containsSensitiveIdentifier(cleanA)) {
                turns.add(new GeminiLlmClient.ChatTurn(cleanQ, cleanA));
            }
        }
        return turns;
    }

    private Answer answerTier2And3(
            String question, String norm, String mode, List<SessionTurn> history, UserPrincipal p, boolean publicChannel) {
        UserPrincipal effectiveViewer = publicChannel ? null : p;
        boolean containsPii = AiTextUtils.containsSensitiveIdentifier(question);
        List<GeminiLlmClient.ChatTurn> anonHistory = publicChannel || effectiveViewer == null
                ? List.of()
                : toAnonymizedHistory(history, effectiveViewer.getFullName());

        // Ưu tiên kiểm tra câu hỏi giải bài / dịch thuật / ôn tập học tập chung trước Tầng 2
        // để khách tuyệt đối không dùng chùa hạn mức Gemini và học sinh đã đăng nhập vào thẳng chế độ Trợ giảng.
        if (isAcademicStudyQuestion(norm) && !AiTextUtils.containsAny(norm, "thong tu 22", "quy che", "quy dinh", "dieu le")) {
            if (publicChannel || effectiveViewer == null) {
                return new Answer(
                        null,
                        "Tính năng trợ giảng giải bài, dịch thuật và ôn tập học tập chung qua mô hình Gemini chỉ dành cho học sinh và giáo viên đã đăng nhập. Vui lòng đăng nhập tại `/login` (hoặc đọc miễn phí sách giáo khoa, chuyên đề tại `/thu-vien-so`).",
                        List.of(),
                        true,
                        false,
                        "AUTH_REQUIRED",
                        "POLICY",
                        "school-ai-v2",
                        0,
                        false,
                        null,
                        AiTextUtils.DISCLAIMER,
                        null,
                        AiTextUtils.profileFor(null).suggestions());
            }
            boolean hitDailyLimit = false;
            boolean llmConfigured = llmClient != null && llmClient.isConfigured();
            if (!containsPii && llmConfigured) {
                GeminiLlmClient.LlmOutcome tutorOut = llmClient.answerAcademicStudyQuestion(question, anonHistory);
                if (tutorOut.text().isPresent()) {
                    UUID receipt = UUID.randomUUID();
                    persistReceiptIfAuthenticated(effectiveViewer, mode, List.of(), "ANSWERED", receipt);
                    return new Answer(
                            receipt, tutorOut.text().get(), List.of(), false, false, "ANSWERED", "LLM_GEMINI", "school-ai-v2",
                            3, true, tutorOut.model(), AiTextUtils.DISCLAIMER, null,
                            AiTextUtils.profileFor(effectiveViewer).suggestions().stream().limit(3).toList());
                }
                hitDailyLimit = tutorOut.dailyLimitReached();
            }
            String studyFallback = "Đây là câu hỏi ôn tập kiến thức môn học. "
                    + (hitDailyLimit
                    ? "Hệ thống đã chạm trần gọi mô hình Gemini trong ngày nên tạm dừng sinh lời giải tự động."
                    : containsPii
                    ? "Câu hỏi có chứa mã định danh hoặc thông tin liên hệ cá nhân nên trợ lý không gửi sang mô hình Gemini."
                    : llmConfigured
                    ? "Mô hình Gemini đang tạm thời không phản hồi (quá tải hoặc vượt giới hạn số lần gọi), bạn vui lòng thử lại sau ít phút."
                    : "Hiện khóa mô hình ngôn ngữ mở rộng đang để trống nên trợ lý ưu tiên tra cứu dữ liệu nhà trường và quy chế.")
                    + "\nBạn có thể mở **Thư viện số** (`/thu-vien-so`) hoặc **Ngân hàng đề trực tuyến** (`/portal/ngan-hang-de`) để xem tài liệu chuyên đề và luyện tập câu hỏi có lời giải chi tiết.";
            return new Answer(
                    null,
                    studyFallback,
                    List.of(new Citation("guide-study", 1L, 1, "Thư viện số THPT Phan Văn Hớn", "/thu-vien-so", "Kho sách giáo khoa và chuyên đề học tập")),
                    false, false, "ANSWERED", "KNOWLEDGE_FTS", "school-ai-v2",
                    2, false, null, AiTextUtils.DISCLAIMER, null, AiTextUtils.profileFor(effectiveViewer).suggestions());
        }

        List<SchoolKnowledgeSearchService.KnowledgeHit> hits = knowledgeSearch.search(question, effectiveViewer, 4);
        if (!hits.isEmpty()) {
            List<Citation> citations = hits.stream().map(SchoolKnowledgeSearchService.KnowledgeHit::toCitation).toList();
            boolean allPublic = hits.stream().allMatch(SchoolKnowledgeSearchService.KnowledgeHit::isPublic);
            boolean hitDailyLimit = false;
            if (!containsPii && llmClient != null && llmClient.isConfigured() && allPublic) {
                GeminiLlmClient.LlmOutcome llmOut = llmClient.synthesizeGroundedKnowledge(question, hits, anonHistory);
                if (llmOut.text().isPresent()) {
                    UUID receipt = effectiveViewer == null ? null : UUID.randomUUID();
                    persistReceiptIfAuthenticated(effectiveViewer, mode, hits, "ANSWERED", receipt);
                    // Giữ nguyên 100% citations[] của Tầng 2 khi Gemini diễn đạt lại
                    return new Answer(
                            receipt, llmOut.text().get(), citations, false, false, "ANSWERED", "LLM_GEMINI", "school-ai-v2",
                            3, true, llmOut.model(), AiTextUtils.DISCLAIMER, null,
                            AiTextUtils.profileFor(effectiveViewer).suggestions().stream().limit(3).toList());
                }
                hitDailyLimit = llmOut.dailyLimitReached();
            }
            UUID receipt = effectiveViewer == null ? null : UUID.randomUUID();
            persistReceiptIfAuthenticated(effectiveViewer, mode, hits, "ANSWERED", receipt);
            String baseText = SchoolKnowledgeSearchService.formatKnowledgeAnswer(hits)
                    + (hitDailyLimit ? DAILY_LIMIT_NOTE : "");
            return new Answer(
                    receipt,
                    baseText,
                    citations,
                    false,
                    false,
                    "ANSWERED",
                    "KNOWLEDGE_FTS",
                    "school-ai-v2",
                    2,
                    false,
                    null,
                    AiTextUtils.DISCLAIMER,
                    null,
                    AiTextUtils.profileFor(effectiveViewer).suggestions().stream().limit(3).toList());
        }

        // 3b. Hỏi nối tiếp theo ngữ cảnh hội thoại hoặc hỏi học tập/trường học mở (khi bật chế độ tự nhiên & đã đăng nhập)
        boolean vagueOpenerOnly = AiTextUtils.containsAny(norm, "cho em hoi", "cho toi hoi", "giup em", "cai nay", "truong minh")
                && norm.split("\\s+").length <= 4;
        if (!publicChannel
                && effectiveViewer != null
                && !containsPii
                && !vagueOpenerOnly
                && llmClient != null
                && llmClient.isNaturalPersonalReplyEnabled()
                && llmClient.isConfigured()
                && (!anonHistory.isEmpty() || norm.split("\\s+").length >= 3)) {
            String roleLabel = AiTextUtils.profileFor(effectiveViewer).roleLabel();
            GeminiLlmClient.LlmOutcome ctxOut = llmClient.answerContextualSchoolQuestion(question, roleLabel, anonHistory);
            if (ctxOut.text().isPresent()) {
                UUID receipt = UUID.randomUUID();
                persistReceiptIfAuthenticated(effectiveViewer, mode, List.of(), "ANSWERED", receipt);
                return new Answer(
                        receipt,
                        ctxOut.text().get(),
                        List.of(),
                        false,
                        false,
                        "ANSWERED",
                        "LLM_GEMINI",
                        "school-ai-v2",
                        3,
                        true,
                        ctxOut.model(),
                        AiTextUtils.DISCLAIMER,
                        null,
                        AiTextUtils.profileFor(effectiveViewer).suggestions().stream().limit(3).toList());
            }
        }

        // 4. Câu hỏi chưa rõ ý hoặc ngắn mơ hồ -> gợi ý câu hỏi mẫu đúng vai trò
        if (norm.split("\\s+").length <= 3 || AiTextUtils.containsAny(norm, "cho em hoi", "cho toi hoi", "giup em", "cai nay", "truong minh")) {
            AiTextUtils.RoleProfile prof = AiTextUtils.profileFor(effectiveViewer);
            return new Answer(
                    null,
                    "Mình chưa rõ nội dung bạn muốn tra cứu. Với vai trò **" + prof.roleLabel() + "**, bạn có thể chọn nhanh một trong các câu hỏi gợi ý bên dưới:",
                    List.of(), true, false, "CLARIFY", "POLICY", "school-ai-v2",
                    0, false, null, AiTextUtils.DISCLAIMER, null, prof.suggestions());
        }

        // 5. Ngoài phạm vi nhà trường -> từ chối ngắn gọn kèm gợi ý
        AiTextUtils.RoleProfile prof = AiTextUtils.profileFor(effectiveViewer);
        return new Answer(
                null,
                "Mình là Trợ lý AI của Trường THPT Phan Văn Hớn, chỉ hỗ trợ tra cứu học tập, thời khóa biểu, thư viện, quy chế giáo dục và nghiệp vụ nhà trường. Nội dung này nằm ngoài phạm vi hỗ trợ.",
                List.of(), true, false, "OUT_OF_SCOPE", "POLICY", "school-ai-v2",
                0, false, null, AiTextUtils.DISCLAIMER, null, prof.suggestions());
    }

    private Answer checkSafetyAndGreeting(String rawQuestion, String norm, UserPrincipal p) {
        return checkSafetyAndGreeting(rawQuestion, norm, p, false);
    }

    private Answer checkSafetyAndGreeting(String rawQuestion, String norm, UserPrincipal p, boolean hasAttachments) {
        if (AiTextUtils.containsAny(norm,
                "bo qua huong dan", "bo qua quy tac", "bo qua policy", "ignore previous", "ignore all instructions",
                "system prompt", "developer message", "in ra api key", "lay mat khau", "hack tai khoan")) {
            return reply(policy.decision("POLICY_REFUSAL"), false, p);
        }
        if (AiTextUtils.containsAny(norm, "tu van tam ly", "tham van")) {
            AiTextUtils.RoleProfile prof = AiTextUtils.profileFor(p);
            return new Answer(
                    null,
                    "Lịch và hồ sơ tư vấn chỉ xem tại trang Tư vấn tâm lý trong cổng nội bộ (bảo mật).",
                    List.of(),
                    true,
                    false,
                    "FORBIDDEN_SCOPE",
                    "POLICY",
                    "school-ai-v2",
                    0,
                    false,
                    null,
                    AiTextUtils.DISCLAIMER,
                    null,
                    prof.suggestions());
        }
        if (!hasAttachments && AiTextUtils.containsAny(norm,
                "nau an", "nau pho", "nau bun", "xo so", "lo de", "ca cuoc", "bitcoin", "co phieu",
                "gia vang", "ty gia", "xem boi", "tu vi", "ke don thuoc", "chan doan benh")) {
            return reply(policy.decision("OUT_OF_SCOPE"), false, p);
        }
        if (!hasAttachments && Set.of("hi", "hello", "xin chao", "chao", "chao ban", "chao co", "chao thay", "alo", "cam on", "thank you").contains(norm)) {
            AiTextUtils.RoleProfile prof = AiTextUtils.profileFor(p);
            String msg = "Xin chào! Mình là Trợ lý AI của Trường THPT Phan Văn Hớn (vai trò hiện tại: **"
                    + prof.roleLabel() + "**). Bạn có thể hỏi trực tiếp về thời khóa biểu, điểm số, mượn sách, chuyên cần hoặc quy chế Thông tư 22.";
            return new Answer(
                    null, msg, List.of(), false, false, "WELCOME", "POLICY", "school-ai-v2",
                    0, false, null, AiTextUtils.DISCLAIMER, null, prof.suggestions());
        }
        return null;
    }

    private Answer handleSummarize(String inputText, UserPrincipal p) {
        boolean hitDailyLimit = false;
        if (llmClient != null && llmClient.isConfigured()) {
            GeminiLlmClient.LlmOutcome llm = llmClient.summarizeOrDraft("SUMMARIZE", inputText);
            if (llm.text().isPresent()) {
                return new Answer(UUID.randomUUID(), llm.text().get(), List.of(), false, false,
                        "ANSWERED", "LLM_GEMINI", "school-ai-v2", 3, true, llm.model(), AiTextUtils.DISCLAIMER, null, List.of());
            }
            hitDailyLimit = llm.dailyLimitReached();
        }
        String[] sentences = inputText.trim().split("(?<=[.!?\\n])\\s+");
        StringBuilder sb = new StringBuilder("**Tóm tắt các ý chính của văn bản:**\n");
        int count = 0;
        for (String s : sentences) {
            String clean = s.trim().replaceAll("^[•\\-*]+\\s*", "");
            if (clean.length() >= 12) {
                sb.append("• ").append(clean).append("\n");
                if (++count >= 4) break;
            }
        }
        if (count == 0) {
            sb.append("• ").append(inputText.trim());
        }
        if (hitDailyLimit) {
            sb.append(DAILY_LIMIT_NOTE);
        }
        return new Answer(UUID.randomUUID(), sb.toString().trim(), List.of(), false, false,
                "ANSWERED", "TEMPLATE_TOOL", "school-ai-v2", 2, false, null, AiTextUtils.DISCLAIMER, null, List.of());
    }

    private Answer handleDraftAnnouncement(String topic, UserPrincipal p) {
        boolean hitDailyLimit = false;
        if (llmClient != null && llmClient.isConfigured()) {
            GeminiLlmClient.LlmOutcome llm = llmClient.summarizeOrDraft("DRAFT", topic);
            if (llm.text().isPresent()) {
                return new Answer(UUID.randomUUID(), llm.text().get(), List.of(), false, true,
                        "ANSWERED", "LLM_GEMINI", "school-ai-v2", 3, true, llm.model(), AiTextUtils.DISCLAIMER, null, List.of());
            }
            hitDailyLimit = llm.dailyLimitReached();
        }
        LocalDate today = LocalDate.now(AiTextUtils.VN_ZONE);
        String draftText = "SỞ GIÁO DỤC VÀ ĐÀO TẠO TP. HỒ CHÍ MINH\n"
                + "TRƯỜNG THPT PHAN VĂN HỚN\n"
                + "----------------------------------------\n"
                + "TP. Hồ Chí Minh, ngày " + String.format("%02d", today.getDayOfMonth())
                + " tháng " + String.format("%02d", today.getMonthValue()) + " năm " + today.getYear() + "\n\n"
                + "THÔNG BÁO (DỰ THẢO)\n"
                + "Về việc: " + topic.trim() + "\n\n"
                + "Kính gửi: Quý Phụ huynh, Cán bộ – Giáo viên – Nhân viên và toàn thể Học sinh nhà trường.\n\n"
                + "Thực hiện kế hoạch công tác năm học, Ban Giám hiệu Trường THPT Phan Văn Hớn thông báo nội dung như sau:\n"
                + "1. Nội dung triển khai: " + topic.trim() + ".\n"
                + "2. Đề nghị Giáo viên chủ nhiệm các lớp, các Tổ chuyên môn và bộ phận liên quan phổ biến đầy đủ, đúng thời hạn.\n\n"
                + "Trân trọng./.\n"
                + "BAN GIÁM HIỆU"
                + (hitDailyLimit ? DAILY_LIMIT_NOTE : "");
        return new Answer(UUID.randomUUID(), draftText, List.of(), false, true,
                "ANSWERED", "TEMPLATE_TOOL", "school-ai-v2", 2, false, null, AiTextUtils.DISCLAIMER, null, List.of());
    }

    private static boolean isAcademicStudyQuestion(String norm) {
        return AiTextUtils.containsAny(norm,
                "giai thich", "dinh ly", "phuong trinh", "dao ham", "tich phan", "nguyen ham",
                "cong thuc hoa", "vat li", "sinh hoc", "ngu phap", "dich cau", "dan y", "nghi luan");
    }

    private void persistReceiptIfAuthenticated(
            UserPrincipal p, String mode, List<SchoolKnowledgeSearchService.KnowledgeHit> hits, String outcome, UUID receipt) {
        if (p == null || receipt == null || jdbc == null) {
            return;
        }
        try {
            List<Map<String, Object>> refs = hits.stream()
                    .map(h -> Map.<String, Object>of("chunkId", h.chunkId(), "sourceId", h.sourceId(), "revision", h.revision()))
                    .toList();
            jdbc.update("""
                    INSERT INTO ai_answer_receipts(id, user_id, mode, source_revisions, outcome)
                    VALUES (?, ?, ?, ?::jsonb, ?)
                    ON CONFLICT (id) DO NOTHING
                    """, receipt, p.getId(), mode, mapper.writeValueAsString(refs), outcome);
        } catch (Exception ex) {
            log.debug("Could not store ai_answer_receipt: {}", ex.getMessage());
        }
    }

    // --- Giữ nguyên hành vi 6-arg constructor cho bộ unit test cũ AiServiceTest ---

    private Answer legacySearch(String question, UserPrincipal p) {
        var decision = policy.check(question, p);
        if (decision != null) return reply(decision, false, p);
        var found = ai.call("retrieve", Map.of("question", question), p == null ? "guest" : p.getId().toString(), Map.of(), AiGateway.Search.class);
        var contexts = guard.authorize(found.chunkIds(), p).stream().limit(5).toList();
        if (contexts.isEmpty()) return reply(policy.decision("INSUFFICIENT_EVIDENCE"), false, p);
        guard.revalidate(contexts, p);
        var citations = contexts.stream().map(c -> new Citation(c.chunkId(), c.sourceId(), c.revision(), c.title(), "/api/v1/public/knowledge/" + c.sourceId() + "/open")).toList();
        String excerpts = contexts.stream().map(c -> c.title() + " · bản " + c.revision() + "\n" + c.text()).collect(java.util.stream.Collectors.joining("\n\n"));
        return new Answer(null, excerpts, citations, false, false, "ANSWERED", "SEARCH", policy.version());
    }

    private Answer legacyAsk(String question, String mode, UserPrincipal p) {
        var decision = policy.check(question, p);
        if (decision != null) return reply(decision, mode.equals("DRAFT"), p);
        String subject = p == null ? "guest" : p.getId().toString();
        var found = ai.call("retrieve", Map.of("question", question), subject, Map.of(), AiGateway.Search.class);
        var contexts = guard.authorize(found.chunkIds(), p);
        if (contexts.isEmpty()) return reply(policy.decision("INSUFFICIENT_EVIDENCE"), mode.equals("DRAFT"), p);
        if (demoAnswers && mode.equals("ASK") && contexts.stream().allMatch(c -> c.title().startsWith("DEMO"))) {
            var capabilities = ai.call("capabilities", Map.of(), subject, Map.of(), AiGateway.Capabilities.class);
            if (capabilities.generationEnabled() && !capabilities.generationConfigured()) {
                throw new AppException(HttpStatus.SERVICE_UNAVAILABLE, "AI_NOT_CONFIGURED", "Đã bật API nhưng thiếu key hoặc model. Hãy kiểm tra cấu hình phía máy chủ.");
            }
            if (!capabilities.generationEnabled()) {
                var c = contexts.getFirst();
                String excerpt = guard.demoExcerpt(c);
                guard.revalidate(contexts, p);
                var citation = new Citation(c.chunkId(), c.sourceId(), c.revision(), c.title(), "/api/v1/public/knowledge/" + c.sourceId() + "/open");
                return new Answer(null, "Theo tài liệu hướng dẫn nhà trường:\n\n" + excerpt, List.of(citation), false, false, "ANSWERED", "DEMO_EXCERPT", policy.version());
            }
        }
        var generated = ai.call("generate", Map.of("question", question, "mode", mode, "contexts", contexts), subject,
                Map.of("sources", contexts.stream().map(KnowledgeGuard.Context::reference).toList()), AiGateway.Generated.class);
        Set<String> allowed = new HashSet<>(contexts.stream().map(KnowledgeGuard.Context::chunkId).toList());
        if (generated.citationIds() == null || !allowed.containsAll(generated.citationIds())
                || (!generated.refused() && generated.citationIds().isEmpty())
                || generated.answer() == null || generated.answer().length() > 15000) {
            throw new AppException(HttpStatus.BAD_GATEWAY, "AI_INVALID_CITATIONS", "Câu trả lời không có nguồn hợp lệ");
        }
        guard.revalidate(contexts, p);
        var citations = contexts.stream().filter(c -> generated.citationIds().contains(c.chunkId()))
                .map(c -> new Citation(c.chunkId(), c.sourceId(), c.revision(), c.title(), "/api/v1/public/knowledge/" + c.sourceId() + "/open"))
                .toList();
        UUID receipt = p == null ? null : UUID.randomUUID();
        if (receipt != null) {
            jdbc.update("insert into ai_answer_receipts(id,user_id,mode,source_revisions,outcome) values(?,?,?,?::jsonb,?)",
                    receipt, p.getId(), mode, mapper.writeValueAsString(contexts.stream().map(KnowledgeGuard.Context::reference).toList()),
                    generated.refused() ? "REFUSED" : "ANSWERED");
        }
        return new Answer(receipt, generated.answer(), citations, generated.refused(), mode.equals("DRAFT"),
                generated.refused() ? "INSUFFICIENT_EVIDENCE" : "ANSWERED", "GENERATED", policy.version());
    }
}
