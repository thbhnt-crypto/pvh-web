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
    private static final String NO_LATEX_RULE =
            "ĐỊNH DẠNG BẮT BUỘC: TUYỆT ĐỐI KHÔNG dùng cú pháp LaTeX ($...$, $$...$$, \\(...\\), \\[...\\], \\frac, \\Delta, \\sqrt, \\times, \\geq, \\leq). "
            + "Hãy viết ký hiệu toán học/khoa học trực tiếp bằng ký tự Unicode (ví dụ: x², x³, Δ, √, ≥, ≤, ≠, ×, ÷, π) và trình bày bằng các gạch đầu dòng đơn giản, rõ ràng.";

    public record LlmOutcome(Optional<String> text, boolean dailyLimitReached, String model) {}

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
                openaiApiKey, openaiModel, openaiBaseUrl, allowPersonalContext, geminiDailyLimit);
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
            @Value("${GEMINI_DAILY_LIMIT:500}") int geminiDailyLimit) {
        this.mapper = mapper;
        this.provider = cleanOrDefault(provider, "gemini").toLowerCase(Locale.ROOT);
        this.geminiModel = cleanOrDefault(geminiModel, "gemini-4-hydrogen");
        this.geminiBaseUrl = trimTrailingSlash(cleanOrDefault(geminiBaseUrl, "https://generativelanguage.googleapis.com"));
        this.anthropicModel = cleanOrDefault(anthropicModel, "claude-sonnet-4-5");
        this.anthropicBaseUrl = trimTrailingSlash(cleanOrDefault(anthropicBaseUrl, "https://api.anthropic.com"));
        this.openaiModel = cleanOrDefault(openaiModel, "gpt-4.1-mini");
        this.openaiBaseUrl = trimTrailingSlash(cleanOrDefault(openaiBaseUrl, "https://api.openai.com"));
        this.allowPersonalContext = allowPersonalContext;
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
                Chỉ sử dụng đúng thông tin trong phần NGỮ CẢNH QUY CHẾ & BÀI VIẾT CÔNG KHAI dưới đây để trả lời ngắn gọn, trọn vẹn câu văn, rõ ràng bằng tiếng Việt chuẩn mực sư phạm.
                Không tự bịa đặt số liệu hay quy định ngoài ngữ cảnh. KHÔNG tự viết dòng "(Nguồn: ...)" ở cuối câu trả lời vì giao diện đã tự động hiển thị danh sách trích dẫn nguồn bên dưới.
                """ + NO_LATEX_RULE;
        String userPrompt = "NGỮ CẢNH:\n" + ctx + "\nCÂU HỎI CỦA NGƯỜI DÙNG:\n" + question;
        LlmOutcome out = invokeActiveProvider(systemPrompt, userPrompt);
        if (out.text().isPresent()) {
            String cleaned = sanitizePlainDisplay(stripTrailingManualSourceLine(out.text().get()));
            return cleaned.isBlank()
                    ? new LlmOutcome(Optional.empty(), out.dailyLimitReached(), out.model())
                    : new LlmOutcome(Optional.of(cleaned), out.dailyLimitReached(), out.model());
        }
        return out;
    }

    public LlmOutcome answerAcademicStudyQuestion(String question) {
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
                Từ chối lịch sự mọi nội dung không phù hợp môi trường giáo dục phổ thông. Không suy đoán điểm số hay hồ sơ cá nhân, và tuyệt đối không bịa đặt trích dẫn nguồn văn bản giả.
                """ + NO_LATEX_RULE;
        LlmOutcome out = invokeActiveProvider(systemPrompt, question);
        if (out.text().isPresent()) {
            String cleaned = sanitizePlainDisplay(out.text().get());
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
        LlmOutcome out = invokeActiveProvider(systemPrompt, inputText);
        if (out.text().isPresent()) {
            String cleaned = sanitizePlainDisplay(out.text().get());
            return cleaned.isBlank()
                    ? new LlmOutcome(Optional.empty(), out.dailyLimitReached(), out.model())
                    : new LlmOutcome(Optional.of(cleaned), out.dailyLimitReached(), out.model());
        }
        return out;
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

    private LlmOutcome invokeActiveProvider(String systemPrompt, String userPrompt) {
        String act = activeProvider();
        String mdl = activeModel();
        if (!tryAcquireDailySlot()) {
            log.warn("LLM daily limit reached (GEMINI_DAILY_LIMIT={}); falling back to local tier", geminiDailyLimit);
            return new LlmOutcome(Optional.empty(), true, mdl);
        }
        try {
            Optional<String> out = switch (act) {
                case "anthropic" -> callAnthropic(systemPrompt, userPrompt);
                case "openai" -> callOpenAi(systemPrompt, userPrompt);
                default -> callGemini(systemPrompt, userPrompt);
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

    private Optional<String> callGemini(String systemPrompt, String userPrompt) throws Exception {
        if (geminiApiKey.isEmpty()) {
            return Optional.empty();
        }
        URI uri = URI.create(geminiBaseUrl + "/v1beta/models/" + geminiModel + ":generateContent");
        assertAllowedHost(uri);

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("systemInstruction", Map.of("parts", List.of(Map.of("text", systemPrompt))));
        body.put("contents", List.of(Map.of(
                "role", "user",
                "parts", List.of(Map.of("text", userPrompt))
        )));
        body.put("generationConfig", Map.of(
                "temperature", 0.2,
                "maxOutputTokens", DEFAULT_MAX_OUTPUT_TOKENS
        ));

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

    private Optional<String> callAnthropic(String systemPrompt, String userPrompt) throws Exception {
        if (anthropicApiKey.isEmpty()) {
            return Optional.empty();
        }
        URI uri = URI.create(anthropicBaseUrl + "/v1/messages");
        assertAllowedHost(uri);

        Map<String, Object> body = Map.of(
                "model", anthropicModel,
                "max_tokens", DEFAULT_MAX_OUTPUT_TOKENS,
                "system", systemPrompt,
                "messages", List.of(Map.of("role", "user", "content", userPrompt))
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

    private Optional<String> callOpenAi(String systemPrompt, String userPrompt) throws Exception {
        if (openaiApiKey.isEmpty()) {
            return Optional.empty();
        }
        URI uri = URI.create(openaiBaseUrl + "/v1/chat/completions");
        assertAllowedHost(uri);

        Map<String, Object> body = Map.of(
                "model", openaiModel,
                "temperature", 0.2,
                "max_tokens", DEFAULT_MAX_OUTPUT_TOKENS,
                "messages", List.of(
                        Map.of("role", "system", "content", systemPrompt),
                        Map.of("role", "user", "content", userPrompt)
                )
        );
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
