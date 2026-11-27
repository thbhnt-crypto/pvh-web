package vn.edu.thptphanvanhon.backend;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.PublicRateLimiter;
import vn.edu.thptphanvanhon.backend.modules.reporting.service.SiteStatisticsService;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import static org.junit.jupiter.api.Assertions.*;

@EnabledIfSystemProperty(named="liveIntegration",matches="true")
@SpringBootTest
class PublicCountersIntegrationTest extends AbstractIntegrationTest {
    @Autowired JdbcTemplate jdbc;
    @Autowired PublicRateLimiter limiter;
    @Autowired SiteStatisticsService statistics;

    void concurrently(int count, Runnable action) throws Exception {
        try(var pool=Executors.newFixedThreadPool(8)) {
            var futures=new ArrayList<Future<?>>();
            for(int i=0;i<count;i++) futures.add(pool.submit(action));
            for(var future:futures) future.get(15,TimeUnit.SECONDS);
        }
    }

    @Test void concurrentRateRequestsHaveExactlyFiveWinnersAndExpiredWindowResets() throws Exception {
        String operation="test-"+UUID.randomUUID();
        var accepted=new AtomicInteger(); var rejected=new AtomicInteger();
        concurrently(24,()->{
            try { limiter.check(operation,"client",5,600); accepted.incrementAndGet(); }
            catch(AppException e) { assertEquals(429,e.getStatus().value()); rejected.incrementAndGet(); }
        });
        assertEquals(5,accepted.get()); assertEquals(19,rejected.get());
        assertEquals(24L,jdbc.queryForObject("select hits from public_rate_limits where operation=?",Long.class,operation));
        jdbc.update("update public_rate_limits set expires_at=clock_timestamp()-interval '1 second' where operation=?",operation);
        limiter.check(operation,"client",5,600);
        assertEquals(1L,jdbc.queryForObject("select hits from public_rate_limits where operation=?",Long.class,operation));
        jdbc.update("delete from public_rate_limits where operation=?",operation);
    }

    @Test void concurrentHitsDeduplicateAndOnlineCountDoesNotDoubleAcrossVietnameseMidnight() throws Exception {
        String remote="test-"+UUID.randomUUID(), agent="counter-test";
        String fingerprint=PublicRateLimiter.digest(remote+":"+agent);
        long before=statistics.stats().totalVisits();
        concurrently(24,()->statistics.hit(remote,agent));
        assertEquals(before+1,statistics.stats().totalVisits());
        assertEquals(1L,jdbc.queryForObject("select count(*) from site_visitors where fingerprint=?",Long.class,fingerprint));
        // Same browser seen just before midnight and again today counts online once.
        jdbc.update("insert into site_visitors(visit_date,fingerprint) values ((clock_timestamp() at time zone 'Asia/Ho_Chi_Minh')::date-1,?)",fingerprint);
        long expectedOnline=jdbc.queryForObject("select count(distinct fingerprint) from site_visitors where last_seen>=clock_timestamp()-interval '5 minutes'",Long.class);
        assertEquals(expectedOnline,statistics.stats().activeVisitors());
        jdbc.update("update site_visitors set last_seen=clock_timestamp()-interval '6 minutes' where fingerprint=?",fingerprint);
        assertEquals(expectedOnline-1,statistics.stats().activeVisitors());
        assertEquals(before+1,statistics.stats().totalVisits());
        assertTrue(statistics.stats().onlineCounterAvailable());
        jdbc.update("delete from site_visitors where fingerprint=?",fingerprint);
    }
}
