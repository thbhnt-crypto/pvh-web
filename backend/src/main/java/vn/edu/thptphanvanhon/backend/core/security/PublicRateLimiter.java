package vn.edu.thptphanvanhon.backend.core.security;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.http.HttpStatus;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;

@Service @RequiredArgsConstructor
public class PublicRateLimiter {
    private final JdbcTemplate jdbc;
    private static final String WINDOW = """
        insert into public_rate_limits(operation,client_hash,hits,expires_at)
        values (?,?,1,clock_timestamp() + make_interval(secs => ?))
        on conflict(operation,client_hash) do update set
          hits=case when public_rate_limits.expires_at<=clock_timestamp() then 1 else public_rate_limits.hits+1 end,
          expires_at=case when public_rate_limits.expires_at<=clock_timestamp()
            then clock_timestamp() + make_interval(secs => ?) else public_rate_limits.expires_at end
        returning hits
        """;
    public void check(String operation,String remote,int max,int seconds) {
        try {
            Long n=jdbc.queryForObject(WINDOW,Long.class,operation,digest(remote),seconds,seconds);
            if(n==null) throw new IllegalStateException("Missing rate counter");
            if(n>max) throw new AppException(HttpStatus.TOO_MANY_REQUESTS,"RATE_LIMITED","Thao tác quá nhiều lần. Vui lòng thử lại sau.");
        } catch(AppException e) { throw e; }
        catch(Exception e) { throw new AppException(HttpStatus.SERVICE_UNAVAILABLE,"PUBLIC_SERVICE_UNAVAILABLE","Dịch vụ tiếp nhận tạm chưa sẵn sàng. Vui lòng thử lại sau."); }
    }
    @Scheduled(fixedDelayString="${app.public-counters.cleanup-ms:600000}")
    public void cleanup() { jdbc.update("delete from public_rate_limits where expires_at<clock_timestamp()"); }
    public static String digest(String value) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8))); }
        catch(java.security.NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
    }
}
