package vn.edu.thptphanvanhon.backend.modules.reporting.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.thptphanvanhon.backend.core.security.PublicRateLimiter;
import java.time.LocalDate;

@Service @RequiredArgsConstructor
public class SiteStatisticsService {
    private final JdbcTemplate jdbc;

    @Transactional
    public void hit(String remote, String agent) {
        String fingerprint=PublicRateLimiter.digest(remote+":"+agent);
        LocalDate date=jdbc.queryForObject("select (clock_timestamp() at time zone 'Asia/Ho_Chi_Minh')::date",LocalDate.class);
        int added=jdbc.update("insert into site_visitors(visit_date,fingerprint) values (?,?) on conflict do nothing",date,fingerprint);
        jdbc.update("update site_visitors set last_seen=clock_timestamp() where visit_date=? and fingerprint=?",date,fingerprint);
        if(added==1) jdbc.update("insert into site_daily_statistics(visit_date,visits) values (?,1) on conflict(visit_date) do update set visits=site_daily_statistics.visits+1",date);
    }

    public record Statistics(long totalVisits,long todayVisits,Long activeVisitors,boolean onlineCounterAvailable) {}

    @Transactional(readOnly=true)
    public Statistics stats() {
        return jdbc.queryForObject("""
            select coalesce(sum(visits),0) as total,
              coalesce(sum(visits) filter(where visit_date=(clock_timestamp() at time zone 'Asia/Ho_Chi_Minh')::date),0) as today,
              (select count(distinct fingerprint) from site_visitors where last_seen>=clock_timestamp()-interval '5 minutes') as active
            from site_daily_statistics
            """,(row,n)->new Statistics(row.getLong("total"),row.getLong("today"),row.getLong("active"),true));
    }

    @Scheduled(fixedDelayString="${app.public-counters.cleanup-ms:600000}")
    public void cleanup() {
        // Keep two days of deduplication keys; daily totals remain permanently stored.
        jdbc.update("delete from site_visitors where visit_date<(clock_timestamp() at time zone 'Asia/Ho_Chi_Minh')::date-1 and last_seen<clock_timestamp()-interval '5 minutes'");
    }
}
