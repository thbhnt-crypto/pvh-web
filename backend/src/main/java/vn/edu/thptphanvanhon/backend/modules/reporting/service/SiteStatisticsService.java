package vn.edu.thptphanvanhon.backend.modules.reporting.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.thptphanvanhon.backend.core.security.PublicRateLimiter;
import java.time.LocalDate;
import java.util.regex.Pattern;

@Service @RequiredArgsConstructor
public class SiteStatisticsService {
    private static final Pattern VISITOR_ID_PATTERN = Pattern.compile("^[A-Za-z0-9_-]{16,64}$");
    private final JdbcTemplate jdbc;

    private static String fingerprint(String remote, String agent, String visitorId) {
        if (visitorId != null && VISITOR_ID_PATTERN.matcher(visitorId).matches()) {
            return PublicRateLimiter.digest(remote + ":" + agent + "#" + visitorId);
        }
        return PublicRateLimiter.digest(remote + ":" + agent);
    }

    @Transactional
    public void hit(String remote, String agent) {
        hit(remote, agent, null);
    }

    @Transactional
    public void hit(String remote, String agent, String visitorId) {
        String fingerprint = fingerprint(remote, agent, visitorId);
        LocalDate date = jdbc.queryForObject("select (clock_timestamp() at time zone 'Asia/Ho_Chi_Minh')::date", LocalDate.class);
        int added = jdbc.update("insert into site_visitors(visit_date,fingerprint) values (?,?) on conflict do nothing", date, fingerprint);
        jdbc.update("update site_visitors set last_seen=clock_timestamp() where visit_date=? and fingerprint=?", date, fingerprint);
        if (added == 1) {
            jdbc.update("insert into site_daily_statistics(visit_date,visits) values (?,1) on conflict(visit_date) do update set visits=site_daily_statistics.visits+1", date);
        }
    }

    @Transactional
    public void leave(String remote, String agent, String visitorId) {
        String fingerprint = fingerprint(remote, agent, visitorId);
        jdbc.update(
                "update site_visitors set last_seen=clock_timestamp()-interval '6 minutes' where fingerprint=? and last_seen>=clock_timestamp()-interval '5 minutes'",
                fingerprint
        );
    }

    public record Statistics(
            long totalVisits,
            long todayVisits,
            Long activeVisitors,
            boolean onlineCounterAvailable,
            long yesterdayVisits,
            long thisWeekVisits,
            long lastWeekVisits,
            long thisMonthVisits,
            long lastMonthVisits
    ) {}

    @Transactional(readOnly = true)
    public Statistics stats() {
        return jdbc.queryForObject("""
            with vn as (
              select (clock_timestamp() at time zone 'Asia/Ho_Chi_Minh')::date as today
            )
            select
              coalesce(sum(s.visits), 0) as total,
              coalesce(sum(s.visits) filter (where s.visit_date = vn.today), 0) as today,
              coalesce(sum(s.visits) filter (where s.visit_date = vn.today - 1), 0) as yesterday,
              coalesce(sum(s.visits) filter (where s.visit_date >= date_trunc('week', vn.today)::date and s.visit_date <= vn.today), 0) as this_week,
              coalesce(sum(s.visits) filter (where s.visit_date >= (date_trunc('week', vn.today)::date - 7) and s.visit_date < date_trunc('week', vn.today)::date), 0) as last_week,
              coalesce(sum(s.visits) filter (where s.visit_date >= date_trunc('month', vn.today)::date and s.visit_date <= vn.today), 0) as this_month,
              coalesce(sum(s.visits) filter (where s.visit_date >= (date_trunc('month', vn.today) - interval '1 month')::date and s.visit_date < date_trunc('month', vn.today)::date), 0) as last_month,
              (select count(distinct fingerprint) from site_visitors where last_seen >= clock_timestamp() - interval '5 minutes') as active
            from vn
            left join site_daily_statistics s on true
            """, (row, n) -> new Statistics(
                row.getLong("total"),
                row.getLong("today"),
                row.getLong("active"),
                true,
                row.getLong("yesterday"),
                row.getLong("this_week"),
                row.getLong("last_week"),
                row.getLong("this_month"),
                row.getLong("last_month")
        ));
    }

    @Scheduled(fixedDelayString = "${app.public-counters.cleanup-ms:600000}")
    public void cleanup() {
        // Keep two days of deduplication keys; daily totals remain permanently stored.
        jdbc.update("delete from site_visitors where visit_date<(clock_timestamp() at time zone 'Asia/Ho_Chi_Minh')::date-1 and last_seen<clock_timestamp()-interval '5 minutes'");
    }
}
