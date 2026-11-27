package vn.edu.thptphanvanhon.backend;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import vn.edu.thptphanvanhon.backend.core.security.PublicRateLimiter;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
class PublicRateLimiterTest {
    @Test void rejectsOverLimitAndFailsClosedWhenCounterUnavailable() {
        var jdbc=mock(JdbcTemplate.class); var limiter=new PublicRateLimiter(jdbc);
        when(jdbc.queryForObject(anyString(),eq(Long.class),any(Object[].class))).thenReturn(31L);
        assertEquals(429,assertThrows(AppException.class,() -> limiter.check("lookup","127.0.0.1",30,600)).getStatus().value());
        reset(jdbc); when(jdbc.queryForObject(anyString(),eq(Long.class),any(Object[].class))).thenThrow(new IllegalStateException("Database down"));
        assertEquals(503,assertThrows(AppException.class,() -> limiter.check("lookup","127.0.0.1",30,600)).getStatus().value());
    }
}
