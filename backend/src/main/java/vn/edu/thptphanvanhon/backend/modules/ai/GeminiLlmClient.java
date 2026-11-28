package vn.edu.thptphanvanhon.backend.modules.ai;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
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
 * Bảo mật nghiêm ngặt:
 * - Chỉ cho phép gọi tới danh sách host được duyệt (generativelanguage.googleapis.com, api.anthropic.com,
 *   api.openai.com; riêng 127.0.0.1/localhost chỉ phục vụ máy chủ giả lập trong kiểm thử).
 * - Khóa Gemini gửi qua header `x-goog-api-key` — TUYỆT ĐỐI không gắn khóa vào URL hay log.
 * - Trần gọi theo ngày `GEMINI_DAILY_LIMIT` (mặc định 500, tính theo Asia/Ho_Chi_Minh): chạm trần thì rơi êm
 *   về Tầng 1–2 kèm ghi chú, không trả 429 hay 503.
 * - Timeout <= 20 giây; bất kỳ lỗi mạng/hết hạn mức/khóa sai đều ghi WARN và trả Optional.empty().
 */
@Slf4j
@Component
public class GeminiLlmClient {

    public static final Set<String> ALLOWED_EXTERNAL_HOSTS = Set.of(
            "generativelanguage.googleapis.com",
            "api.anthropic.com",
            "api.openai.com"
    );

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
        this.geminiApiKey = clean(geminiApiKey);
        this.geminiModel = cleanOrDefault(geminiModel, "gemini-4-hydrogen");
        this.geminiBaseUrl = trimTrailingSlash(cleanOrDefault(geminiBaseUrl, "https://generativelanguage.googleapis.com"));
        this.anthropicApiKey = clean(anthropicApiKey);
        this.anthropicModel = cleanOrDefault(anthropicModel, "claude-sonnet-4-5");
        this.anthropicBaseUrl = trimTrailingSlash(cleanOrDefault(anthropicBaseUrl, "https://api.anthropic.com"));
        this.openaiApiKey = clean(openaiApiKey);
        this.openaiModel = cleanOrDefault(openaiModel, "gpt-4.1-mini");
        this.openaiBaseUrl = trimTrailingSlash(cleanOrDefault(openaiBaseUrl, "https://api.openai.com"));
        this.allowPersonalContext = allowPersonalContext;
        this.geminiDailyLimit = Math.max(0, geminiDailyLimit);
        this.httpClient = HttpClient.newBuilder()
                .version(HttpClient.Version.HTTP_1_1)
                .connectTimeout(Duration.ofSeconds(5))
                .build();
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
        StringBuilder ctx = new StringBuilder();
        for (int i = 0; i < hits.size(); i++) {
            var h = hits.get(i);
            ctx.append("[Nguồn ").append(i + 1).append(": ").append(h.title()).append("]\n")
                    .append(h.excerpt()).append("\n\n");
        }
        String systemPrompt = """
                Bạn là Trợ lý AI chính thức của Trường THPT Phan Văn Hớn (TP. Hồ Chí Minh).
                Chỉ sử dụng đúng thông tin trong phần NGỮ CẢNH QUY CHẾ & BÀI VIẾT CÔNG KHAI dưới đây để trả lời ngắn gọn, rõ ràng bằng tiếng Việt chuẩn mực sư phạm.
                Không tự bịa đặt số liệu, không bịa thêm đường dẫn hay tên nguồn ngoài ngữ cảnh đã cho; luôn nhắc tên văn bản nguồn ở cuối câu trả lời.
                """;
        String userPrompt = "NGỮ CẢNH:\n" + ctx + "\nCÂU HỎI CỦA NGƯỜI DÙNG:\n" + question;
        return invokeActiveProvider(systemPrompt, userPrompt);
    }

    public LlmOutcome answerAcademicStudyQuestion(String question) {
        if (!isConfigured()) {
            return new LlmOutcome(Optional.empty(), false, activeModel());
        }
        String systemPrompt = """
                Bạn là Trợ lý học tập THPT của Trường THPT Phan Văn Hớn (Chương trình GDPT 2018).
                Hãy hướng dẫn phương pháp giải bài, giải thích khái niệm khoa học/văn học/ngoại ngữ hoặc hỗ trợ dịch thuật học đường ngắn gọn, dễ hiểu bằng tiếng Việt.
                Từ chối lịch sự mọi nội dung không phù hợp môi trường giáo dục phổ thông. Không suy đoán điểm số hay hồ sơ cá nhân, và tuyệt đối không bịa đặt trích dẫn nguồn văn bản giả.
                """;
        return invokeActiveProvider(systemPrompt, question);
    }

    public LlmOutcome summarizeOrDraft(String mode, String inputText) {
        if (!isConfigured()) {
            return new LlmOutcome(Optional.empty(), false, activeModel());
        }
        String systemPrompt = "SUMMARIZE".equals(mode)
                ? "Bạn là thư ký hành chính Trường THPT Phan Văn Hớn. Hãy tóm tắt văn bản sau thành các gạch đầu dòng ngắn gọn, chính xác bằng tiếng Việt, không thêm thông tin ngoài văn bản."
                : "Bạn là cán bộ văn phòng Trường THPT Phan Văn Hớn. Hãy soạn dự thảo thông báo chính thức của nhà trường (có quốc hiệu, tiêu đề, nội dung trọng tâm, nơi nhận) bằng tiếng Việt trang trọng dựa trên yêu cầu sau.";
        return invokeActiveProvider(systemPrompt, inputText);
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
                "maxOutputTokens", 900
        ));

        byte[] payload = mapper.writeValueAsBytes(body);
        HttpRequest req = HttpRequest.newBuilder(uri)
                .timeout(Duration.ofSeconds(18))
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
        JsonNode parts = root.path("candidates").path(0).path("content").path("parts");
        if (!parts.isArray() || parts.isEmpty()) {
            log.warn("Gemini API response contained no candidate parts; falling back to local tier");
            return Optional.empty();
        }
        StringBuilder sb = new StringBuilder();
        for (JsonNode p : parts) {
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
                "max_tokens", 900,
                "system", systemPrompt,
                "messages", List.of(Map.of("role", "user", "content", userPrompt))
        );
        HttpRequest req = HttpRequest.newBuilder(uri)
                .timeout(Duration.ofSeconds(18))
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
                "max_tokens", 900,
                "messages", List.of(
                        Map.of("role", "system", "content", systemPrompt),
                        Map.of("role", "user", "content", userPrompt)
                )
        );
        HttpRequest req = HttpRequest.newBuilder(uri)
                .timeout(Duration.ofSeconds(18))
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
        JsonNode textNode = root.path("choices").path(0).path("message").get("content");
        String text = textNode == null || textNode.isNull() ? "" : textNode.asString("").trim();
        return text.isEmpty() ? Optional.empty() : Optional.of(text);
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
