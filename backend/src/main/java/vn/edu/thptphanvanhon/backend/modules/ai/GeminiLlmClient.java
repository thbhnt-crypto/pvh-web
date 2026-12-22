package vn.edu.thptphanvanhon.backend.modules.ai;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDate;
import java.util.*;

/**
 * Tầng 3 — Bộ gọi mô hình ngôn ngữ bên ngoài (mặc định Google AI Studio Gemini `gemini-4-hydrogen`,
 * tương thích thêm Anthropic Claude và OpenAI).
 *
 * Bảo mật & độ tin cậy:
 * - Bộ lọc PII bắt buộc trước mọi lệnh gọi: nếu câu hỏi chứa mã HS, mã CB, số điện thoại, CCCD hoặc email
 *   thì chặn tuyệt đối không gọi ra ngoài.
 * - Trong profile `test` (khi không truyền `-DliveLlm=true` và không trỏ tới máy chủ giả `127.0.0.1`/`localhost`),
 *   tự động khóa rỗng toàn bộ API key để kiểm thử thường KHÔNG BAO GIỜ gọi mạng thật dù máy có biến môi trường User.
 * - Yêu cầu mô hình không dùng cú pháp LaTeX (`$...$`, `$$...$$`, `\frac`, `\Delta`) mà viết ký hiệu Unicode trực tiếp
 *   (`x²`, `Δ`, `√`, `≥`, `≤`), kèm bộ làm sạch đầu ra `sanitizePlainDisplay`.
 */
@Slf4j
@Component
public class GeminiLlmClient {

    public static final Set<String> ALLOWED_EXTERNAL_HOSTS = Set.of(
            "generativelanguage.googleapis.com",
            "api.anthropic.com",
            "api.openai.com"
    );

    private static final int DEFAULT_MAX_OUTPUT_TOKENS = 2560;
    private static final int MAX_HISTORY_TURNS = 6;
    private static final int MAX_HISTORY_CHARS = 700;
    private static final String NO_LATEX_RULE =
            "ĐỊNH DẠNG BẮT BUỘC: TUYỆT ĐỐI KHÔNG dùng cú pháp LaTeX ($...$, $$...$$, \\(...\\), \\[...\\], \\frac, \\Delta, \\sqrt, \\times, \\geq, \\leq). "
            + "Hãy viết ký hiệu toán học/khoa học trực tiếp bằng ký tự Unicode (ví dụ: x², x³, Δ, √, ≥, ≤, ≠, ×, ÷, π) và trình bày bằng các gạch đầu dòng đơn giản, rõ ràng.";

    public record LlmOutcome(Optional<String> text, boolean dailyLimitReached, String model) {}

    public record ChatTurn(String question, String answer) {}

    public record ArticleCategoryContext(String id, String name) {}

    public record ArticleAttachmentContext(String fileId, String fileName, String role, String caption) {}

    public record DraftGalleryProposal(String fileId, String caption) {}

    public record ArticleDraftProposal(
            String action,
            String title,
            String summary,
            String content,
            String categoryId,
            String channel,
            String urgency,
            Boolean isFeatured,
            String scheduledAtIso,
            String coverFileId,
            List<DraftGalleryProposal> gallery,
            String assistantReply) {}

    public record ArticleDraftOutcome(
            Optional<ArticleDraftProposal> proposal,
            boolean dailyLimitReached,
            String model) {}

    private final ObjectMapper mapper;
    private final HttpClient httpClient;

    private final String provider;
    private final String geminiApiKey;
    private final String geminiModel;
    private final String geminiBaseUrl;
    private final String anthropicApiKey;
    private final String anthropicModel;
    private final String anthropicBaseUrl;
    private final String openaiApiKey;
    private final String openaiModel;
    private final String openaiBaseUrl;
    private final boolean allowPersonalContext;
    private final boolean naturalPersonalReply;
    private final int geminiDailyLimit;

    private final Object quotaLock = new Object();
    private LocalDate quotaDate = LocalDate.now(AiTextUtils.VN_ZONE);
    private int dailyCallsUsed = 0;

    public GeminiLlmClient(
            ObjectMapper mapper,
            String provider,
            String geminiApiKey,
            String geminiModel,
            String geminiBaseUrl,
            String anthropicApiKey,
            String anthropicModel,
            String anthropicBaseUrl,
            String openaiApiKey,
            String openaiModel,
            String openaiBaseUrl,
            boolean allowPersonalContext,
            int geminiDailyLimit) {
        this(mapper, null, provider, geminiApiKey, geminiModel, geminiBaseUrl,
                anthropicApiKey, anthropicModel, anthropicBaseUrl,
                openaiApiKey, openaiModel, openaiBaseUrl, allowPersonalContext, geminiDailyLimit, false);
    }

    public GeminiLlmClient(
            ObjectMapper mapper,
            Environment env,
            String provider,
            String geminiApiKey,
            String geminiModel,
            String geminiBaseUrl,
            String anthropicApiKey,
            String anthropicModel,
            String anthropicBaseUrl,
            String openaiApiKey,
            String openaiModel,
            String openaiBaseUrl,
            boolean allowPersonalContext,
            int geminiDailyLimit) {
        this(mapper, env, provider, geminiApiKey, geminiModel, geminiBaseUrl,
                anthropicApiKey, anthropicModel, anthropicBaseUrl,
                openaiApiKey, openaiModel, openaiBaseUrl, allowPersonalContext, geminiDailyLimit, false);
    }

    @Autowired
    public GeminiLlmClient(
            ObjectMapper mapper,
            Environment env,
            @Value("${LLM_PROVIDER:gemini}") String provider,
            @Value("${GEMINI_API_KEY:}") String geminiApiKey,
            @Value("${GEMINI_MODEL:gemini-4-hydrogen}") String geminiModel,
            @Value("${GEMINI_BASE_URL:https://generativelanguage.googleapis.com}") String geminiBaseUrl,
            @Value("${ANTHROPIC_API_KEY:}") String anthropicApiKey,
            @Value("${ANTHROPIC_MODEL:claude-sonnet-4-5}") String anthropicModel,
            @Value("${ANTHROPIC_BASE_URL:https://api.anthropic.com}") String anthropicBaseUrl,
            @Value("${OPENAI_API_KEY:}") String openaiApiKey,
            @Value("${OPENAI_MODEL:gpt-4.1-mini}") String openaiModel,
            @Value("${OPENAI_BASE_URL:https://api.openai.com}") String openaiBaseUrl,
            @Value("${LLM_ALLOW_PERSONAL_CONTEXT:false}") boolean allowPersonalContext,
            @Value("${GEMINI_DAILY_LIMIT:500}") int geminiDailyLimit,
            @Value("${LLM_NATURAL_PERSONAL_REPLY:false}") boolean naturalPersonalReply) {
        this.mapper = mapper;
        this.provider = cleanOrDefault(provider, "gemini").toLowerCase(Locale.ROOT);
        this.geminiModel = cleanOrDefault(geminiModel, "gemini-4-hydrogen");
        this.geminiBaseUrl = trimTrailingSlash(cleanOrDefault(geminiBaseUrl, "https://generativelanguage.googleapis.com"));
        this.anthropicModel = cleanOrDefault(anthropicModel, "claude-sonnet-4-5");
        this.anthropicBaseUrl = trimTrailingSlash(cleanOrDefault(anthropicBaseUrl, "https://api.anthropic.com"));
        this.openaiModel = cleanOrDefault(openaiModel, "gpt-4.1-mini");
        this.openaiBaseUrl = trimTrailingSlash(cleanOrDefault(openaiBaseUrl, "https://api.openai.com"));
        this.allowPersonalContext = allowPersonalContext;
        this.naturalPersonalReply = naturalPersonalReply;
        this.geminiDailyLimit = Math.max(0, geminiDailyLimit);

        boolean isTestProfile = env != null && Arrays.asList(env.getActiveProfiles()).contains("test");
        boolean liveLlmAllowed = "true".equalsIgnoreCase(System.getProperty("liveLlm"));
        boolean isLocalMock = isLoopbackUrl(this.geminiBaseUrl) || isLoopbackUrl(this.anthropicBaseUrl) || isLoopbackUrl(this.openaiBaseUrl);

        if (isTestProfile && !liveLlmAllowed && !isLocalMock) {
            this.geminiApiKey = "";
            this.anthropicApiKey = "";
            this.openaiApiKey = "";
        } else {
            this.geminiApiKey = clean(geminiApiKey);
            this.anthropicApiKey = clean(anthropicApiKey);
            this.openaiApiKey = clean(openaiApiKey);
        }

        this.httpClient = HttpClient.newBuilder()
                .version(HttpClient.Version.HTTP_1_1)
                .connectTimeout(Duration.ofSeconds(5))
                .build();
    }

    private static boolean isLoopbackUrl(String baseUrl) {
        try {
            String host = URI.create(baseUrl).getHost();
            return "127.0.0.1".equalsIgnoreCase(host) || "localhost".equalsIgnoreCase(host);
        } catch (Exception ex) {
            return false;
        }
    }

    public boolean isAllowPersonalContext() {
        return allowPersonalContext;
    }

    public boolean isNaturalPersonalReplyEnabled() {
        return naturalPersonalReply;
    }

    public int getGeminiDailyLimit() {
        return geminiDailyLimit;
    }

    public String activeProvider() {
        if ("gemini".equals(provider) && !geminiApiKey.isEmpty()) return "gemini";
        if ("anthropic".equals(provider) && !anthropicApiKey.isEmpty()) return "anthropic";
        if ("openai".equals(provider) && !openaiApiKey.isEmpty()) return "openai";
        if (!geminiApiKey.isEmpty()) return "gemini";
        if (!anthropicApiKey.isEmpty()) return "anthropic";
        if (!openaiApiKey.isEmpty()) return "openai";
        return provider;
    }

    public String activeModel() {
        return switch (activeProvider()) {
            case "anthropic" -> anthropicModel;
            case "openai" -> openaiModel;
            default -> geminiModel;
        };
    }

    public boolean isConfigured() {
        return !geminiApiKey.isEmpty() || !anthropicApiKey.isEmpty() || !openaiApiKey.isEmpty();
    }

    public LlmOutcome synthesizeGroundedKnowledge(String question, List<SchoolKnowledgeSearchService.KnowledgeHit> hits) {
        return synthesizeGroundedKnowledge(question, hits, List.of());
    }

    public LlmOutcome synthesizeGroundedKnowledge(
            String question, List<SchoolKnowledgeSearchService.KnowledgeHit> hits, List<ChatTurn> history) {
        if (!isConfigured() || hits == null || hits.isEmpty()) {
            return new LlmOutcome(Optional.empty(), false, activeModel());
        }
        if (AiTextUtils.containsSensitiveIdentifier(question)) {
            log.warn("Blocked LLM synthesis because question contains sensitive identifier");
            return new LlmOutcome(Optional.empty(), false, activeModel());
        }
        StringBuilder ctx = new StringBuilder();
        for (int i = 0; i < hits.size(); i++) {
            var h = hits.get(i);
            ctx.append("[Nguồn ").append(i + 1).append(": ").append(h.title()).append("]\n")
                    .append(h.excerpt()).append("\n\n");
        }
        String systemPrompt = """
                Bạn là Trợ lý AI chính thức của Trường THPT Phan Văn Hớn (TP. Hồ Chí Minh).
                Chỉ sử dụng đúng thông tin trong phần NGỮ CẢNH QUY CHẾ & BÀI VIẾT CÔNG KHAI dưới đây (kết hợp ngữ cảnh các lượt hội thoại trước nếu có) để trả lời ngắn gọn, trọn vẹn câu văn, rõ ràng bằng tiếng Việt chuẩn mực sư phạm.
                Không tự bịa đặt số liệu hay quy định ngoài ngữ cảnh. KHÔNG tự viết dòng "(Nguồn: ...)" ở cuối câu trả lời vì giao diện đã tự động hiển thị danh sách trích dẫn nguồn bên dưới.
                """ + NO_LATEX_RULE;
        String userPrompt = "NGỮ CẢNH:\n" + ctx + "\nCÂU HỎI CỦA NGƯỜI DÙNG:\n" + question;
        LlmOutcome out = invokeActiveProvider(systemPrompt, userPrompt, history);
        if (out.text().isPresent()) {
            String cleaned = sanitizePlainDisplay(stripTrailingManualSourceLine(out.text().get()));
            return cleaned.isBlank()
                    ? new LlmOutcome(Optional.empty(), out.dailyLimitReached(), out.model())
                    : new LlmOutcome(Optional.of(cleaned), out.dailyLimitReached(), out.model());
        }
        return out;
    }

    public LlmOutcome answerAcademicStudyQuestion(String question) {
        return answerAcademicStudyQuestion(question, List.of());
    }

    public LlmOutcome answerAcademicStudyQuestion(String question, List<ChatTurn> history) {
        if (!isConfigured()) {
            return new LlmOutcome(Optional.empty(), false, activeModel());
        }
        if (AiTextUtils.containsSensitiveIdentifier(question)) {
            log.warn("Blocked LLM study tutor because question contains sensitive identifier");
            return new LlmOutcome(Optional.empty(), false, activeModel());
        }
        String systemPrompt = """
                Bạn là Trợ lý học tập THPT của Trường THPT Phan Văn Hớn (Chương trình GDPT 2018).
                Hãy hướng dẫn phương pháp giải bài, giải thích khái niệm khoa học/văn học/ngoại ngữ hoặc hỗ trợ dịch thuật học đường ngắn gọn, trọn vẹn câu văn, dễ hiểu bằng tiếng Việt.
                Tận dụng ngữ cảnh các lượt hội thoại trước nếu người dùng đang hỏi nối tiếp.
                Từ chối lịch sự mọi nội dung không phù hợp môi trường giáo dục phổ thông. Không suy đoán điểm số hay hồ sơ cá nhân, và tuyệt đối không bịa đặt trích dẫn nguồn văn bản giả.
                """ + NO_LATEX_RULE;
        LlmOutcome out = invokeActiveProvider(systemPrompt, question, history);
        if (out.text().isPresent()) {
            String cleaned = sanitizePlainDisplay(out.text().get());
            return cleaned.isBlank()
                    ? new LlmOutcome(Optional.empty(), out.dailyLimitReached(), out.model())
                    : new LlmOutcome(Optional.of(cleaned), out.dailyLimitReached(), out.model());
        }
        return out;
    }

    /**
     * Diễn đạt lại dữ liệu cá nhân/nghiệp vụ ĐÃ ẨN DANH (không chứa tên thật, mã HS/CB, SĐT, email, CCCD)
     * thành câu trả lời ngắn gọn, tự nhiên, đúng trọng tâm câu hỏi và bám sát ngữ cảnh hội thoại.
     */
    public LlmOutcome rewritePersonalAnswerWithContext(
            String question, String roleLabel, String anonymizedData, List<ChatTurn> history) {
        if (!naturalPersonalReply || !isConfigured() || anonymizedData == null || anonymizedData.isBlank()) {
            return new LlmOutcome(Optional.empty(), false, activeModel());
        }
        if (AiTextUtils.containsSensitiveIdentifier(question) || AiTextUtils.containsSensitiveIdentifier(anonymizedData)) {
            log.warn("Blocked LLM personal contextual rewrite because sensitive identifier was still present");
            return new LlmOutcome(Optional.empty(), false, activeModel());
        }
        String role = (roleLabel == null || roleLabel.isBlank()) ? "Người dùng" : roleLabel;
        String systemPrompt = """
                Bạn là Trợ lý AI thân thiện, thông minh của Trường THPT Phan Văn Hớn (TP. Hồ Chí Minh).
                Vai trò hiện tại của người hỏi: %s.
                Hệ thống vừa truy xuất được DỮ LIỆU CHÍNH XÁC ĐÃ ẨN DANH từ cơ sở dữ liệu nhà trường. Hãy đọc câu hỏi hiện tại (và lịch sử trò chuyện nếu có) để trả lời NGẮN GỌN, TỰ NHIÊN, ĐÚNG TRỌNG TÂM bằng tiếng Việt.
                QUY TẮC BẮT BUỘC:
                1. Chỉ sử dụng đúng số liệu và sự kiện trong DỮ LIỆU HỆ THỐNG hoặc các lượt hội thoại trước; tuyệt đối không tự bịa điểm số, lịch học, ngày giờ hay thông tin ngoài dữ liệu.
                2. Hỏi ý nào đáp thẳng ý đó thật gọn (ví dụ: nếu chỉ hỏi điểm giữa kỳ môn Toán thì trả lời thẳng điểm giữa kỳ môn Toán trong 1–2 câu, không lặp lại dài dòng toàn bộ bảng hay tiêu đề hệ thống).
                3. Nếu người dùng nhờ nhận xét, so sánh hoặc tính toán từ số liệu đã có (ví dụ: môn nào cao/thấp nhất, hoặc tính điểm cuối kỳ cần đạt theo Thông tư 22: ĐTBmhk = (TĐĐGtx + 2 × ĐĐGgk + 3 × ĐĐGck) / (Số ĐĐGtx + 5)), hãy tính chính xác và giải thích ngắn gọn.
                4. Xưng hô tự nhiên theo vai trò (với Học sinh: "bạn"; với Phụ huynh: "anh/chị" và "con"; với Giáo viên/Ban Giám hiệu/Cán bộ: "thầy/cô"). KHÔNG lặp lại các nhãn ẩn danh như "[Học sinh]", "[Người dùng]", "[Mã HS]".
                5. Không tự viết dòng "(Nguồn: ...)" ở cuối câu trả lời.
                """.formatted(role) + NO_LATEX_RULE;
        String userPrompt = "DỮ LIỆU HỆ THỐNG (ĐÃ ẨN DANH):\n" + anonymizedData + "\n\nCÂU HỎI HIỆN TẠI:\n" + question;
        LlmOutcome out = invokeActiveProvider(systemPrompt, userPrompt, history);
        if (out.text().isPresent()) {
            String cleaned = sanitizePlainDisplay(stripTrailingManualSourceLine(out.text().get()));
            return cleaned.isBlank()
                    ? new LlmOutcome(Optional.empty(), out.dailyLimitReached(), out.model())
                    : new LlmOutcome(Optional.of(cleaned), out.dailyLimitReached(), out.model());
        }
        return out;
    }

    /**
     * Xử lý câu hỏi nối tiếp theo ngữ cảnh hội thoại hoặc câu hỏi học tập/trường học mở cho người đã đăng nhập.
     */
    public LlmOutcome answerContextualSchoolQuestion(String question, String roleLabel, List<ChatTurn> history) {
        if (!naturalPersonalReply || !isConfigured()) {
            return new LlmOutcome(Optional.empty(), false, activeModel());
        }
        if (AiTextUtils.containsSensitiveIdentifier(question)) {
            log.warn("Blocked LLM contextual question because input contains sensitive identifier");
            return new LlmOutcome(Optional.empty(), false, activeModel());
        }
        String role = (roleLabel == null || roleLabel.isBlank()) ? "Người dùng" : roleLabel;
        String systemPrompt = """
                Bạn là Trợ lý AI thân thiện của Trường THPT Phan Văn Hớn (TP. Hồ Chí Minh, Chương trình GDPT 2018).
                Vai trò người hỏi: %s.
                Hãy trả lời ngắn gọn, tự nhiên, đúng trọng tâm bằng tiếng Việt dựa trên ngữ cảnh hội thoại trước đó và kiến thức giáo dục phổ thông.
                QUY TẮC BẮT BUỘC:
                1. Nếu người dùng hỏi nối tiếp về số liệu đã xuất hiện trong lịch sử hội thoại (ví dụ: tính điểm cần đạt cuối kỳ theo Thông tư 22: ĐTBmhk = (TĐĐGtx + 2 × ĐĐGgk + 3 × ĐĐGck) / (Số ĐĐGtx + 5), nhận xét kết quả vừa xem, lập kế hoạch ôn tập...), hãy dựa đúng vào số liệu đó để trả lời chính xác.
                2. Nếu người dùng hỏi dữ liệu cá nhân/nhà trường CHƯA có trong lịch sử (ví dụ điểm môn khác, thời khóa biểu ngày khác, điểm của người khác), TUYỆT ĐỐI không bịa số liệu — hãy nhắc ngắn gọn người dùng gõ câu hỏi cụ thể (ví dụ "Điểm môn Văn của tôi?") để trợ lý tra từ cơ sở dữ liệu.
                3. Từ chối lịch sự nếu câu hỏi hoàn toàn ngoài phạm vi học tập và đời sống học đường (nấu ăn, xổ số, chứng khoán, xem bói, kê đơn thuốc...).
                4. Tuyệt đối không bịa đặt trích dẫn văn bản giả và không lặp lại nhãn ẩn danh như "[Học sinh]", "[Người dùng]".
                """.formatted(role) + NO_LATEX_RULE;
        LlmOutcome out = invokeActiveProvider(systemPrompt, question, history);
        if (out.text().isPresent()) {
            String cleaned = sanitizePlainDisplay(stripTrailingManualSourceLine(out.text().get()));
            return cleaned.isBlank()
                    ? new LlmOutcome(Optional.empty(), out.dailyLimitReached(), out.model())
                    : new LlmOutcome(Optional.of(cleaned), out.dailyLimitReached(), out.model());
        }
        return out;
    }

    public LlmOutcome summarizeOrDraft(String mode, String inputText) {
        if (!isConfigured()) {
            return new LlmOutcome(Optional.empty(), false, activeModel());
        }
        if (AiTextUtils.containsSensitiveIdentifier(inputText)) {
            log.warn("Blocked LLM summarizeOrDraft because input contains sensitive identifier");
            return new LlmOutcome(Optional.empty(), false, activeModel());
        }
        String systemPrompt = ("SUMMARIZE".equals(mode)
                ? "Bạn là thư ký hành chính Trường THPT Phan Văn Hớn. Hãy tóm tắt văn bản sau thành các gạch đầu dòng ngắn gọn, chính xác bằng tiếng Việt, không thêm thông tin ngoài văn bản.\n"
                : "Bạn là cán bộ văn phòng Trường THPT Phan Văn Hớn. Hãy soạn dự thảo thông báo chính thức của nhà trường (có quốc hiệu, tiêu đề, nội dung trọng tâm, nơi nhận) bằng tiếng Việt trang trọng dựa trên yêu cầu sau.\n")
                + NO_LATEX_RULE;
        LlmOutcome out = invokeActiveProvider(systemPrompt, inputText, List.of());
        if (out.text().isPresent()) {
            String cleaned = sanitizePlainDisplay(out.text().get());
            return cleaned.isBlank()
                    ? new LlmOutcome(Optional.empty(), out.dailyLimitReached(), out.model())
                    : new LlmOutcome(Optional.of(cleaned), out.dailyLimitReached(), out.model());
        }
        return out;
    }

    /**
     * Sinh hoặc chỉnh sửa bản nháp bài viết CMS có cấu trúc JSON.
     * - Chặn tuyệt đối mã HS, mã CB, CCCD 12 số (không gửi sang LLM).
     * - Tự động thay SĐT / Email công vụ thành placeholder [SDT_i], [EMAIL_i] trước khi gửi và khôi phục sạch trong kết quả.
     */
    public ArticleDraftOutcome generateOrEditArticleDraft(
            String userRequest,
            String currentDraftJson,
            List<ArticleCategoryContext> activeCategories,
            List<ArticleAttachmentContext> newAttachments,
            boolean canPublishDirectly,
            String currentVnDateTimeIso,
            List<ChatTurn> history) {
        if (!isConfigured() || userRequest == null || userRequest.isBlank()) {
            return new ArticleDraftOutcome(Optional.empty(), false, activeModel());
        }
        StringBuilder attRawBuf = new StringBuilder();
        if (newAttachments != null && !newAttachments.isEmpty()) {
            for (ArticleAttachmentContext att : newAttachments) {
                attRawBuf.append("- fileId=").append(att.fileId())
                        .append(", fileName=").append(att.fileName() == null ? "" : att.fileName())
                        .append(", role=").append(att.role() == null ? "AUTO" : att.role())
                        .append(", caption=").append(att.caption() == null ? "" : att.caption())
                        .append('\n');
            }
        }
        String attRaw = attRawBuf.toString();
        String sep = "\n<<<PVH_DRAFT_SEP>>>\n";
        String combinedWithSep = userRequest + sep + (currentDraftJson == null ? "" : currentDraftJson) + sep + attRaw;

        // Tạm tách các UUID kỹ thuật (fileId/coverFileId) để tránh khớp nhầm regex 12 số CCCD hoặc SĐT trên chuỗi hex UUID
        Map<String, String> uuidTokens = new LinkedHashMap<>();
        String uuidProtected = protectUuids(combinedWithSep, uuidTokens);

        if (AiTextUtils.containsStrictPersonalIdentifier(uuidProtected)) {
            log.warn("Blocked LLM article drafting because strict personal identifier (student/staff code or CCCD) was present");
            return new ArticleDraftOutcome(Optional.empty(), false, activeModel());
        }

        // Mask SĐT & Email công vụ trên toàn bộ yêu cầu + bản nháp hiện tại + chú thích/tên tệp ảnh để khôi phục nguyên vẹn sau khi LLM trả lời
        AiTextUtils.MaskedContacts masked = AiTextUtils.maskContactsForLlm(uuidProtected);
        if (AiTextUtils.containsSensitiveIdentifier(masked.maskedText())) {
            log.warn("Blocked LLM article drafting because sensitive identifier remained after contact masking");
            return new ArticleDraftOutcome(Optional.empty(), false, activeModel());
        }
        String restoredUuids = restoreTokens(masked.maskedText(), uuidTokens);
        String[] split = restoredUuids.split(java.util.regex.Pattern.quote(sep), -1);
        String maskedRequest = split.length > 0 ? split[0] : "";
        String maskedDraft = split.length > 1 ? split[1] : "";
        String maskedAttachments = split.length > 2 ? split[2] : "";

        StringBuilder catBuf = new StringBuilder();
        if (activeCategories != null) {
            for (ArticleCategoryContext cat : activeCategories) {
                catBuf.append("- ").append(cat.id()).append(": ").append(cat.name()).append('\n');
            }
        }

        String systemPrompt = """
                Bạn là Trợ lý biên tập nội dung chính thức của Trường THPT Phan Văn Hớn (TP. Hồ Chí Minh).
                Nhiệm vụ: dựa trên yêu cầu của cán bộ, bản nháp hiện tại (nếu có) và danh sách ảnh đính kèm mới (nếu có), hãy tạo hoặc chỉnh sửa bài viết chuẩn mực giáo dục và CHỈ trả về DUY NHẤT một đối tượng JSON hợp lệ (KHÔNG kèm markdown ```json hay giải thích ngoài JSON).

                CẤU TRÚC JSON BẮT BUỘC:
                {
                  "action": "DRAFT_EDIT | SAVE_DRAFT | SUBMIT_REVIEW | PUBLISH_NOW | SCHEDULE_PUBLISH | DISCARD",
                  "title": "Tiêu đề tiếng Việt chuẩn mực, súc tích (tối đa 200 ký tự)",
                  "summary": "Tóm tắt 1-2 câu rõ ý (tối đa 2000 ký tự)",
                  "content": "Nội dung bài viết Markdown chuẩn (chỉ dùng ##, ###, **in đậm**, *in nghiêng*, - gạch đầu dòng, > trích dẫn; KHÔNG dùng HTML hay LaTeX)",
                  "categoryId": "CHỈ chọn 1 mã từ DANH MỤC HOẠT ĐỘNG",
                  "channel": "ARTICLE | ANNOUNCEMENT | DEPARTMENT_FEED | CULTURE",
                  "urgency": "NORMAL | URGENT | CRITICAL",
                  "isFeatured": false,
                  "scheduledAtIso": "yyyy-MM-dd'T'HH:mm:ss+07:00 hoặc null",
                  "coverFileId": "UUID ảnh bìa từ bản nháp/ảnh mới hoặc null",
                  "gallery": [{"fileId": "UUID", "caption": "Chú thích tiếng Việt ngắn gọn"}],
                  "assistantReply": "Phản hồi tiếng Việt thân thiện, ngắn gọn thông báo đã làm gì và gợi ý bước tiếp theo"
                }

                QUY TẮC BẮT BUỘC:
                1. Khi CHỈNH SỬA bản nháp hiện có: chỉ sửa đúng phần người dùng yêu cầu, GIỮ NGUYÊN toàn bộ nội dung, metadata và ảnh chưa được yêu cầu thay đổi.
                2. TUYỆT ĐỐI KHÔNG tự bịa UUID ảnh. Chỉ dùng đúng fileId có trong bản nháp hiện tại hoặc danh sách ẢNH ĐÍNH KÈM MỚI.
                3. Quyền xuất bản hiện tại của người dùng: %s.
                   - Nếu người dùng KHÔNG có quyền xuất bản trực tiếp, TUYỆT ĐỐI không đặt action là PUBLISH_NOW hay SCHEDULE_PUBLISH (hãy dùng SUBMIT_REVIEW khi người dùng muốn đăng/gửi duyệt).
                   - Mặc định luôn đặt action = "DRAFT_EDIT" để người dùng rà lại Thẻ xem trước trước khi xuất bản; CHỈ đặt PUBLISH_NOW / SCHEDULE_PUBLISH / SUBMIT_REVIEW khi người dùng đang xác nhận đăng trên bản nháp đã có HOẶC ghi rõ "không cần hỏi lại" / "không cần xác nhận".
                4. GIỮ NGUYÊN chính xác các placeholder như [SDT_1], [EMAIL_1] nếu có trong yêu cầu/bản nháp (không tự xóa hoặc thay đổi).
                5. Thời điểm hiện tại tại Việt Nam (Asia/Ho_Chi_Minh): %s. Hãy tính chính xác scheduledAtIso theo múi giờ +07:00 nếu người dùng có hẹn giờ đăng.
                """.formatted(
                canPublishDirectly ? "Ban Giám hiệu (được đăng ngay / hẹn giờ)" : "Biên tập viên CMS (cần gửi BGH duyệt)",
                currentVnDateTimeIso) + "\n" + NO_LATEX_RULE;

        String userPrompt = "DANH MỤC HOẠT ĐỘNG:\n" + catBuf
                + "\nBẢN NHÁP HIỆN TẠI (JSON, rỗng nếu tạo bài mới):\n" + (maskedDraft.isBlank() ? "(chưa có)" : maskedDraft)
                + "\n\nẢNH ĐÍNH KÈM MỚI TRONG LƯỢT NÀY:\n" + (maskedAttachments.isBlank() ? "(không có)" : maskedAttachments)
                + "\nYÊU CẦU MỚI NHẤT CỦA NGƯỜI DÙNG:\n" + maskedRequest;

        LlmOutcome rawOut = invokeActiveProvider(systemPrompt, userPrompt, history, true, 4096);
        if (rawOut.text().isEmpty()) {
            return new ArticleDraftOutcome(Optional.empty(), rawOut.dailyLimitReached(), rawOut.model());
        }
        try {
            String jsonText = extractJsonObject(rawOut.text().get());
            if (jsonText.isBlank()) {
                log.warn("LLM article draft response did not contain a valid JSON object; falling back to local builder");
                return new ArticleDraftOutcome(Optional.empty(), rawOut.dailyLimitReached(), rawOut.model());
            }
            JsonNode node = mapper.readTree(jsonText);
            if (!node.isObject()) {
                return new ArticleDraftOutcome(Optional.empty(), rawOut.dailyLimitReached(), rawOut.model());
            }
            Map<String, String> placeholders = masked.placeholders();
            String action = textOrNull(node.get("action"));
            String title = sanitizePlainDisplay(AiTextUtils.restoreMaskedContacts(textOrNull(node.get("title")), placeholders));
            String summary = sanitizePlainDisplay(AiTextUtils.restoreMaskedContacts(textOrNull(node.get("summary")), placeholders));
            String content = sanitizePlainDisplay(AiTextUtils.restoreMaskedContacts(textOrNull(node.get("content")), placeholders));
            String categoryId = textOrNull(node.get("categoryId"));
            String channel = textOrNull(node.get("channel"));
            String urgency = textOrNull(node.get("urgency"));
            Boolean isFeatured = node.has("isFeatured") && node.get("isFeatured").isBoolean()
                    ? node.get("isFeatured").asBoolean()
                    : null;
            String scheduledAtIso = textOrNull(node.get("scheduledAtIso"));
            String coverFileId = textOrNull(node.get("coverFileId"));
            List<DraftGalleryProposal> galleryList = null;
            JsonNode gNode = node.get("gallery");
            if (gNode != null && gNode.isArray()) {
                galleryList = new ArrayList<>();
                for (JsonNode item : gNode) {
                    String fid = textOrNull(item.get("fileId"));
                    String cap = sanitizePlainDisplay(AiTextUtils.restoreMaskedContacts(textOrNull(item.get("caption")), placeholders));
                    if (fid != null && !fid.isBlank()) {
                        galleryList.add(new DraftGalleryProposal(fid.trim(), cap == null ? "" : cap));
                    }
                }
            }
            String assistantReply = sanitizePlainDisplay(AiTextUtils.restoreMaskedContacts(textOrNull(node.get("assistantReply")), placeholders));
            ArticleDraftProposal proposal = new ArticleDraftProposal(
                    action,
                    title.isBlank() ? null : title,
                    summary.isBlank() ? null : summary,
                    content.isBlank() ? null : content,
                    categoryId,
                    channel,
                    urgency,
                    isFeatured,
                    scheduledAtIso,
                    coverFileId,
                    galleryList == null ? null : List.copyOf(galleryList),
                    assistantReply.isBlank() ? null : assistantReply);
            return new ArticleDraftOutcome(Optional.of(proposal), rawOut.dailyLimitReached(), rawOut.model());
        } catch (Exception ex) {
            log.warn("Could not parse LLM article draft JSON ({}); falling back to local builder", ex.getClass().getSimpleName());
            return new ArticleDraftOutcome(Optional.empty(), rawOut.dailyLimitReached(), rawOut.model());
        }
    }

    private static final java.util.regex.Pattern UUID_PATTERN = java.util.regex.Pattern.compile(
            "\\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\\b");

    private static String protectUuids(String raw, Map<String, String> tokens) {
        if (raw == null || raw.isEmpty()) return "";
        java.util.regex.Matcher m = UUID_PATTERN.matcher(raw);
        StringBuilder sb = new StringBuilder();
        int idx = 1;
        while (m.find()) {
            String token = "PVHUUIDTOKEN" + (idx++) + "END";
            tokens.put(token, m.group());
            m.appendReplacement(sb, token);
        }
        m.appendTail(sb);
        return sb.toString();
    }

    private static String restoreTokens(String raw, Map<String, String> tokens) {
        if (raw == null || raw.isEmpty() || tokens.isEmpty()) return raw == null ? "" : raw;
        String out = raw;
        for (Map.Entry<String, String> entry : tokens.entrySet()) {
            out = out.replace(entry.getKey(), entry.getValue());
        }
        return out;
    }

    private static String extractJsonObject(String raw) {
        if (raw == null) return "";
        String s = raw.trim();
        if (s.startsWith("```")) {
            s = s.replaceFirst("^```(?:json)?\\s*", "").replaceFirst("\\s*```$", "").trim();
        }
        int start = s.indexOf('{');
        int end = s.lastIndexOf('}');
        if (start < 0 || end <= start) {
            return "";
        }
        return s.substring(start, end + 1);
    }

    private static String textOrNull(JsonNode node) {
        if (node == null || node.isNull() || node.isMissingNode()) {
            return null;
        }
        String v = node.asString("").trim();
        return v.isEmpty() || "null".equalsIgnoreCase(v) ? null : v;
    }

    private boolean tryAcquireDailySlot() {
        synchronized (quotaLock) {
            LocalDate today = LocalDate.now(AiTextUtils.VN_ZONE);
            if (!today.equals(quotaDate)) {
                quotaDate = today;
                dailyCallsUsed = 0;
            }
            if (dailyCallsUsed >= geminiDailyLimit) {
                return false;
            }
            dailyCallsUsed++;
            return true;
        }
    }

    private static List<ChatTurn> sanitizeHistory(List<ChatTurn> history) {
        if (history == null || history.isEmpty()) {
            return List.of();
        }
        List<ChatTurn> valid = new ArrayList<>();
        for (ChatTurn t : history) {
            if (t == null || t.question() == null || t.question().isBlank()
                    || t.answer() == null || t.answer().isBlank()) {
                continue;
            }
            if (AiTextUtils.containsSensitiveIdentifier(t.question())
                    || AiTextUtils.containsSensitiveIdentifier(t.answer())) {
                continue;
            }
            valid.add(new ChatTurn(clip(t.question(), MAX_HISTORY_CHARS), clip(t.answer(), MAX_HISTORY_CHARS)));
        }
        if (valid.size() > MAX_HISTORY_TURNS) {
            return valid.subList(valid.size() - MAX_HISTORY_TURNS, valid.size());
        }
        return valid;
    }

    private static String clip(String s, int max) {
        String t = s.trim();
        return t.length() <= max ? t : (t.substring(0, max) + "...");
    }

    private LlmOutcome invokeActiveProvider(String systemPrompt, String userPrompt, List<ChatTurn> history) {
        return invokeActiveProvider(systemPrompt, userPrompt, history, false, DEFAULT_MAX_OUTPUT_TOKENS);
    }

    private LlmOutcome invokeActiveProvider(
            String systemPrompt, String userPrompt, List<ChatTurn> history, boolean jsonMode, int maxOutputTokens) {
        String act = activeProvider();
        String mdl = activeModel();
        if (!tryAcquireDailySlot()) {
            log.warn("LLM daily limit reached (GEMINI_DAILY_LIMIT={}); falling back to local tier", geminiDailyLimit);
            return new LlmOutcome(Optional.empty(), true, mdl);
        }
        List<ChatTurn> cleanHistory = sanitizeHistory(history);
        try {
            Optional<String> out = switch (act) {
                case "anthropic" -> callAnthropic(systemPrompt, userPrompt, cleanHistory, maxOutputTokens);
                case "openai" -> callOpenAi(systemPrompt, userPrompt, cleanHistory, jsonMode, maxOutputTokens);
                default -> callGemini(systemPrompt, userPrompt, cleanHistory, jsonMode, maxOutputTokens);
            };
            return new LlmOutcome(out, false, mdl);
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            log.warn("LLM provider '{}' interrupted; falling back to local tier", act);
            return new LlmOutcome(Optional.empty(), false, mdl);
        } catch (Exception ex) {
            log.warn("LLM provider '{}' unavailable ({}); falling back to local tier", act, ex.getClass().getSimpleName());
            return new LlmOutcome(Optional.empty(), false, mdl);
        }
    }

    private Optional<String> callGemini(
            String systemPrompt, String userPrompt, List<ChatTurn> history, boolean jsonMode, int maxOutputTokens) throws Exception {
        if (geminiApiKey.isEmpty()) {
            return Optional.empty();
        }
        URI uri = URI.create(geminiBaseUrl + "/v1beta/models/" + geminiModel + ":generateContent");
        assertAllowedHost(uri);

        List<Map<String, Object>> contents = new ArrayList<>();
        for (ChatTurn turn : history) {
            contents.add(Map.of("role", "user", "parts", List.of(Map.of("text", turn.question()))));
            contents.add(Map.of("role", "model", "parts", List.of(Map.of("text", turn.answer()))));
        }
        contents.add(Map.of("role", "user", "parts", List.of(Map.of("text", userPrompt))));

        Map<String, Object> generationConfig = new LinkedHashMap<>();
        generationConfig.put("temperature", 0.2);
        generationConfig.put("maxOutputTokens", maxOutputTokens);
        if (jsonMode) {
            generationConfig.put("responseMimeType", "application/json");
        }

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("systemInstruction", Map.of("parts", List.of(Map.of("text", systemPrompt))));
        body.put("contents", contents);
        body.put("generationConfig", generationConfig);

        byte[] payload = mapper.writeValueAsBytes(body);
        HttpRequest req = HttpRequest.newBuilder(uri)
                .timeout(Duration.ofSeconds(19))
                .header("Content-Type", "application/json")
                .header("x-goog-api-key", geminiApiKey)
                .POST(HttpRequest.BodyPublishers.ofByteArray(payload))
                .build();

        HttpResponse<String> res = httpClient.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        if (res.statusCode() < 200 || res.statusCode() >= 300) {
            log.warn("Gemini API returned HTTP {} for model '{}'; falling back to local tier", res.statusCode(), geminiModel);
            return Optional.empty();
        }
        JsonNode root = mapper.readTree(res.body());
        JsonNode candidate = root.path("candidates").path(0);
        if (candidate.isMissingNode() || candidate.isNull()) {
            log.warn("Gemini API response contained no candidate; falling back to local tier");
            return Optional.empty();
        }
        String finishReason = candidate.path("finishReason").asString("");
        if (!"STOP".equalsIgnoreCase(finishReason)) {
            log.warn("Gemini API finishReason='{}' (incomplete or filtered) for model '{}'; falling back to local tier",
                    finishReason, geminiModel);
            return Optional.empty();
        }
        JsonNode parts = candidate.path("content").path("parts");
        if (!parts.isArray() || parts.isEmpty()) {
            log.warn("Gemini API response contained no candidate parts; falling back to local tier");
            return Optional.empty();
        }
        StringBuilder sb = new StringBuilder();
        for (JsonNode p : parts) {
            if (p.path("thought").asBoolean(false)) {
                continue;
            }
            JsonNode textNode = p.get("text");
            String t = textNode == null || textNode.isNull() ? "" : textNode.asString("");
            if (!t.isBlank()) {
                if (!sb.isEmpty()) sb.append('\n');
                sb.append(t.trim());
            }
        }
        return sb.isEmpty() ? Optional.empty() : Optional.of(sb.toString());
    }

    private Optional<String> callAnthropic(
            String systemPrompt, String userPrompt, List<ChatTurn> history, int maxOutputTokens) throws Exception {
        if (anthropicApiKey.isEmpty()) {
            return Optional.empty();
        }
        URI uri = URI.create(anthropicBaseUrl + "/v1/messages");
        assertAllowedHost(uri);

        List<Map<String, Object>> messages = new ArrayList<>();
        for (ChatTurn turn : history) {
            messages.add(Map.of("role", "user", "content", turn.question()));
            messages.add(Map.of("role", "assistant", "content", turn.answer()));
        }
        messages.add(Map.of("role", "user", "content", userPrompt));

        Map<String, Object> body = Map.of(
                "model", anthropicModel,
                "max_tokens", maxOutputTokens,
                "system", systemPrompt,
                "messages", messages
        );
        HttpRequest req = HttpRequest.newBuilder(uri)
                .timeout(Duration.ofSeconds(19))
                .header("Content-Type", "application/json")
                .header("x-api-key", anthropicApiKey)
                .header("anthropic-version", "2023-06-01")
                .POST(HttpRequest.BodyPublishers.ofByteArray(mapper.writeValueAsBytes(body)))
                .build();
        HttpResponse<String> res = httpClient.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        if (res.statusCode() < 200 || res.statusCode() >= 300) {
            log.warn("Anthropic API returned HTTP {}; falling back to local tier", res.statusCode());
            return Optional.empty();
        }
        JsonNode root = mapper.readTree(res.body());
        String stopReason = root.path("stop_reason").asString("");
        if ("max_tokens".equalsIgnoreCase(stopReason) || "refusal".equalsIgnoreCase(stopReason)) {
            log.warn("Anthropic API stop_reason='{}'; falling back to local tier", stopReason);
            return Optional.empty();
        }
        JsonNode textNode = root.path("content").path(0).get("text");
        String text = textNode == null || textNode.isNull() ? "" : textNode.asString("").trim();
        return text.isEmpty() ? Optional.empty() : Optional.of(text);
    }

    private Optional<String> callOpenAi(
            String systemPrompt, String userPrompt, List<ChatTurn> history, boolean jsonMode, int maxOutputTokens) throws Exception {
        if (openaiApiKey.isEmpty()) {
            return Optional.empty();
        }
        URI uri = URI.create(openaiBaseUrl + "/v1/chat/completions");
        assertAllowedHost(uri);

        List<Map<String, Object>> messages = new ArrayList<>();
        messages.add(Map.of("role", "system", "content", systemPrompt));
        for (ChatTurn turn : history) {
            messages.add(Map.of("role", "user", "content", turn.question()));
            messages.add(Map.of("role", "assistant", "content", turn.answer()));
        }
        messages.add(Map.of("role", "user", "content", userPrompt));

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("model", openaiModel);
        body.put("temperature", 0.2);
        body.put("max_tokens", maxOutputTokens);
        body.put("messages", messages);
        if (jsonMode) {
            body.put("response_format", Map.of("type", "json_object"));
        }
        HttpRequest req = HttpRequest.newBuilder(uri)
                .timeout(Duration.ofSeconds(19))
                .header("Content-Type", "application/json")
                .header("Authorization", "Bearer " + openaiApiKey)
                .POST(HttpRequest.BodyPublishers.ofByteArray(mapper.writeValueAsBytes(body)))
                .build();
        HttpResponse<String> res = httpClient.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        if (res.statusCode() < 200 || res.statusCode() >= 300) {
            log.warn("OpenAI API returned HTTP {}; falling back to local tier", res.statusCode());
            return Optional.empty();
        }
        JsonNode root = mapper.readTree(res.body());
        String finishReason = root.path("choices").path(0).path("finish_reason").asString("");
        if ("length".equalsIgnoreCase(finishReason) || "content_filter".equalsIgnoreCase(finishReason)) {
            log.warn("OpenAI API finish_reason='{}'; falling back to local tier", finishReason);
            return Optional.empty();
        }
        JsonNode textNode = root.path("choices").path(0).path("message").get("content");
        String text = textNode == null || textNode.isNull() ? "" : textNode.asString("").trim();
        return text.isEmpty() ? Optional.empty() : Optional.of(text);
    }

    static String stripTrailingManualSourceLine(String raw) {
        if (raw == null) return "";
        return raw.replaceAll("(?is)\\n*\\s*\\*{0,2}\\(?\\s*nguồn\\s*:[^\\n]*$", "").trim();
    }

    static String sanitizePlainDisplay(String raw) {
        if (raw == null || raw.isBlank()) {
            return "";
        }
        String s = raw
                .replace("$$", "")
                .replace("\\[", "")
                .replace("\\]", "")
                .replace("\\(", "")
                .replace("\\)", "");
        s = s.replaceAll("\\\\frac\\s*\\{([^}]*)\\}\\s*\\{([^}]*)\\}", "($1)/($2)")
                .replaceAll("\\\\sqrt\\s*\\{([^}]*)\\}", "√($1)")
                .replaceAll("\\\\text\\s*\\{([^}]*)\\}", "$1")
                .replace("\\Delta", "Δ")
                .replace("\\delta", "δ")
                .replace("\\alpha", "α")
                .replace("\\beta", "β")
                .replace("\\gamma", "γ")
                .replace("\\pi", "π")
                .replace("\\sqrt", "√")
                .replace("\\times", "×")
                .replace("\\cdot", "·")
                .replace("\\div", "÷")
                .replace("\\pm", "±")
                .replace("\\geq", "≥")
                .replace("\\ge", "≥")
                .replace("\\leq", "≤")
                .replace("\\le", "≤")
                .replace("\\neq", "≠")
                .replace("\\ne", "≠")
                .replace("\\approx", "≈")
                .replace("\\rightarrow", "→")
                .replace("\\Rightarrow", "⇒");
        s = s.replaceAll("\\$([^$\\n]{1,120})\\$", "$1");
        s = s.replaceAll("([A-Za-z0-9)])\\^2\\b", "$1²")
                .replaceAll("([A-Za-z0-9)])\\^3\\b", "$1³")
                .replaceAll("([A-Za-z0-9)])\\^\\{2\\}", "$1²")
                .replaceAll("([A-Za-z0-9)])\\^\\{3\\}", "$1³")
                .replaceAll("_\\{1\\}", "₁")
                .replaceAll("_\\{2\\}", "₂");
        return s.trim();
    }

    static void assertAllowedHost(URI uri) {
        if (uri.getQuery() != null && uri.getQuery().toLowerCase(Locale.ROOT).contains("key=")) {
            throw new SecurityException("API key must never be placed in URL query string");
        }
        String host = uri.getHost();
        if (host == null) {
            throw new SecurityException("Missing LLM host");
        }
        String lower = host.toLowerCase(Locale.ROOT);
        if (ALLOWED_EXTERNAL_HOSTS.contains(lower)) {
            if (!"https".equalsIgnoreCase(uri.getScheme())) {
                throw new SecurityException("External LLM host requires HTTPS");
            }
            return;
        }
        if ("127.0.0.1".equals(lower) || "localhost".equals(lower)) {
            return;
        }
        throw new SecurityException("Disallowed outbound LLM host: " + lower);
    }

    private static String clean(String s) {
        return s == null ? "" : s.trim();
    }

    private static String cleanOrDefault(String s, String fallback) {
        String c = clean(s);
        return c.isEmpty() ? fallback : c;
    }

    private static String trimTrailingSlash(String url) {
        return url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
    }
}
