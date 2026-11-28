package vn.edu.thptphanvanhon.backend.modules.portal;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.ClientIpResolver;
import vn.edu.thptphanvanhon.backend.core.security.PublicRateLimiter;

import java.io.IOException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;

@Service
class PortalQuestions {

    private static final int MAX_BYTES = 16_384;
    private static final int WINDOW_SECONDS = 600;
    private static final int SUBMITS_PER_WINDOW = 10;
    private static final int CHALLENGES_PER_WINDOW = 30;
    private static final String INVALID_CODE = "Mã bảo vệ sai, đã dùng hoặc đã hết hạn. Hãy đổi mã.";
    private static final JsonMapper JSON = JsonMapper.builder().enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS).build();
    private static final Pattern EMAIL = Pattern.compile("^[^\\s\\p{Z}@]+@[^\\s\\p{Z}@]+\\.[^\\s\\p{Z}@]+$");
    private static final Pattern PHONE = Pattern.compile("^[0-9+(). -]{6,32}$");
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final Map<String, Integer> LIMITS = Map.of("fullName", 120, "address", 250, "email", 160,
            "phone", 32, "subject", 200, "content", 2500, "code", 4, "token", 36);

    private final JdbcTemplate jdbc;
    private final PublicRateLimiter limiter;
    private final TransactionTemplate transaction;
    private final String publicOrigin;

    PortalQuestions(JdbcTemplate jdbc, PublicRateLimiter limiter, PlatformTransactionManager transactions,
                    @Value("${app.public-base-url}") String publicBaseUrl) {
        this.publicOrigin = origin(URI.create(publicBaseUrl));
        this.jdbc = jdbc;
        this.limiter = limiter;
        this.transaction = new TransactionTemplate(transactions);
    }

    record Challenge(String token, String prompt) {
    }

    Challenge challenge(String client) {
        rate("portal-question-challenge", client, CHALLENGES_PER_WINDOW);
        int left = RANDOM.nextInt(9) + 1;
        int right = RANDOM.nextInt(9) + 1;
        String token = UUID.randomUUID().toString();
        transaction.executeWithoutResult(status -> {
            jdbc.update("DELETE FROM public_question_challenges WHERE expires_at < clock_timestamp()");
            jdbc.update("""
                    INSERT INTO public_question_challenges(token, answer_hash, expires_at)
                    VALUES (?, ?, clock_timestamp() + interval '10 minutes')
                    """, token, answerHash(token, Integer.toString(left + right)));
        });
        return new Challenge(token, left + " + " + right + " = ?");
    }

    String submit(HttpServletRequest request) {
        String contentType = request.getContentType();
        if (!publicOrigin.equals(request.getHeader("Origin")) || contentType == null
                || !contentType.startsWith("application/json") || "cross-site".equals(request.getHeader("Sec-Fetch-Site"))) {
            throw new PortalFailure(403, "Yêu cầu gửi câu hỏi không hợp lệ.");
        }
        String clientIp = ClientIpResolver.resolve(request);
        rate("portal-question-submit", clientIp, SUBMITS_PER_WINDOW);
        JsonNode input = read(request);
        Map<String, String> values = new LinkedHashMap<>();
        LIMITS.forEach((name, maximum) -> {
            String value = input.path(name).isString() ? PortalUrls.trim(input.path(name).asText()) : "";
            if (value.length() > maximum) {
                throw new PortalFailure(400, "Một số trường vượt quá độ dài cho phép.");
            }
            values.put(name, value);
        });
        if (values.entrySet().stream().anyMatch(entry ->
                !entry.getKey().equals("email") && !entry.getKey().equals("phone") && entry.getValue().isEmpty())) {
            throw new PortalFailure(400, "Điền đầy đủ các trường bắt buộc.");
        }
        String email = values.get("email");
        String phone = values.get("phone");
        if (!email.isEmpty() && !EMAIL.matcher(email).matches() || !phone.isEmpty() && !PHONE.matcher(phone).matches()) {
            throw new PortalFailure(400, "Kiểm tra lại email hoặc số điện thoại.");
        }
        String token = values.get("token");
        String clientHash = PublicRateLimiter.digest(clientIp);
        transaction.executeWithoutResult(status -> {
            int consumed = jdbc.update("""
                    DELETE FROM public_question_challenges
                    WHERE token = ? AND answer_hash = ? AND expires_at >= clock_timestamp()
                    """, token, answerHash(token, values.get("code")));
            if (consumed != 1) {
                throw new PortalFailure(400, INVALID_CODE);
            }
            jdbc.update("""
                    INSERT INTO public_questions(full_name, address, email, phone, subject, content, client_ip_hash)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """, values.get("fullName"), values.get("address"), email, phone, values.get("subject"),
                    values.get("content"), clientHash);
        });
        return token;
    }

    private static JsonNode read(HttpServletRequest request) {
        if (request.getContentLengthLong() > MAX_BYTES) {
            throw new PortalFailure(413, "Nội dung quá dài.");
        }
        try {
            byte[] bytes = request.getInputStream().readNBytes(MAX_BYTES + 1);
            if (bytes.length > MAX_BYTES) {
                throw new PortalFailure(413, "Nội dung quá dài.");
            }
            String body = new String(bytes, StandardCharsets.UTF_8).replaceFirst("^\ufeff", "");
            JsonNode input = JSON.readTree(body);
            if (input == null || input.isMissingNode()) {
                throw new PortalFailure(400, "Dữ liệu câu hỏi không hợp lệ.");
            }
            return input;
        } catch (IOException | tools.jackson.core.JacksonException invalid) {
            throw new PortalFailure(400, "Dữ liệu câu hỏi không hợp lệ.");
        }
    }

    private void rate(String operation, String client, int limit) {
        try {
            limiter.check(operation, client, limit, WINDOW_SECONDS);
        } catch (AppException rejected) {
            throw new PortalFailure(rejected.getStatus().value(), rejected.getMessage());
        }
    }

    static String answerHash(String token, String code) {
        return PublicRateLimiter.digest(token + ":" + code);
    }

    private static String origin(URI uri) {
        if (uri.getHost() == null || !("http".equals(uri.getScheme()) || "https".equals(uri.getScheme()))
                || uri.getRawUserInfo() != null) {
            throw new IllegalArgumentException("app.public-base-url phải là URL công khai HTTP(S)");
        }
        String port = uri.getPort() == -1 || uri.getPort() == ("https".equals(uri.getScheme()) ? 443 : 80)
                ? "" : ":" + uri.getPort();
        return uri.getScheme() + "://" + uri.getHost() + port;
    }
}
