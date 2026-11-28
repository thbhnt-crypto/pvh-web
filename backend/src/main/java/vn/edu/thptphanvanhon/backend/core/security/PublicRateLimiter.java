package vn.edu.thptphanvanhon.backend.core.security;

import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import vn.edu.thptphanvanhon.backend.core.error.AppException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.concurrent.ConcurrentHashMap;

@Service
@RequiredArgsConstructor
public class PublicRateLimiter {
    private final JdbcTemplate jdbc;
    private final ConcurrentHashMap<String, Long> seenRequestIds = new ConcurrentHashMap<>();

    private static final String WINDOW = """
        insert into public_rate_limits(operation,client_hash,hits,expires_at)
        values (?,?,1,clock_timestamp() + make_interval(secs => ?))
        on conflict(operation,client_hash) do update set
          hits=case when public_rate_limits.expires_at<=clock_timestamp() then 1 else public_rate_limits.hits+1 end,
          expires_at=case when public_rate_limits.expires_at<=clock_timestamp()
            then clock_timestamp() + make_interval(secs => ?) else public_rate_limits.expires_at end
        returning hits
        """;

    public void check(String operation, String remote, int max, int seconds) {
        String clientHash = digest(remote == null ? "unknown" : remote);
        String reqId = resolveCurrentRequestId();
        if (reqId != null) {
            long nowMs = System.currentTimeMillis();
            if (seenRequestIds.size() > 10_000) {
                seenRequestIds.entrySet().removeIf(e -> e.getValue() <= nowMs);
            }
            String dedupKey = operation + "|" + clientHash + "|" + reqId;
            Long existingExp = seenRequestIds.get(dedupKey);
            if (existingExp != null && existingExp > nowMs) {
                return;
            }
            seenRequestIds.put(dedupKey, nowMs + (seconds * 1000L));
        }
        try {
            Long n = jdbc.queryForObject(WINDOW, Long.class, operation, clientHash, seconds, seconds);
            if (n == null) throw new IllegalStateException("Missing rate counter");
            if (n > max) throw new AppException(HttpStatus.TOO_MANY_REQUESTS, "RATE_LIMITED", "Thao tác quá nhiều lần. Vui lòng thử lại sau.");
        } catch (AppException e) {
            throw e;
        } catch (Exception e) {
            throw new AppException(HttpStatus.SERVICE_UNAVAILABLE, "PUBLIC_SERVICE_UNAVAILABLE", "Dịch vụ tiếp nhận tạm chưa sẵn sàng. Vui lòng thử lại sau.");
        }
    }

    private static String resolveCurrentRequestId() {
        var attrs = RequestContextHolder.getRequestAttributes();
        if (!(attrs instanceof ServletRequestAttributes sra)) {
            return null;
        }
        HttpServletRequest req = sra.getRequest();
        if (req == null) {
            return null;
        }
        String id = req.getHeader("X-Request-Id");
        if (id == null || id.isBlank()) {
            id = req.getHeader("Idempotency-Key");
        }
        if (id == null) {
            return null;
        }
        String trimmed = id.trim();
        return (trimmed.isEmpty() || trimmed.length() > 128) ? null : trimmed;
    }

    @Scheduled(fixedDelayString = "${app.public-counters.cleanup-ms:600000}")
    public void cleanup() {
        long nowMs = System.currentTimeMillis();
        seenRequestIds.entrySet().removeIf(e -> e.getValue() <= nowMs);
        jdbc.update("delete from public_rate_limits where expires_at<clock_timestamp()");
    }

    public static String digest(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
