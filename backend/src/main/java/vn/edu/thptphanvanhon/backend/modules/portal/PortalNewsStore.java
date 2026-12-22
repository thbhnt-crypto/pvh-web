package vn.edu.thptphanvanhon.backend.modules.portal;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Repository
public class PortalNewsStore {

    private static final String DUE = """
            enabled AND (last_checked_at IS NULL
                OR last_checked_at + refresh_seconds * interval '1 second' <= clock_timestamp())
            """;
    private static final String STATUS_COLUMNS = "key, name, url, enabled, last_checked_at, last_success_at, last_status";
    private static final RowMapper<SourceState> SOURCE = (rs, index) -> new SourceState(rs.getString("key"),
            rs.getString("name"), rs.getString("url"), rs.getBoolean("enabled"),
            instant(rs.getObject("last_checked_at", OffsetDateTime.class)),
            instant(rs.getObject("last_success_at", OffsetDateTime.class)), rs.getString("last_status"));
    private static final JsonMapper JSON = JsonMapper.builder().build();

    private final JdbcTemplate jdbc;

    public PortalNewsStore(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    record SourceState(String key, String name, String url, boolean enabled, Instant lastCheckedAt,
                       Instant lastSuccessAt, String status) {
    }

    record StoredItem(String url, String title, String summary, Instant publishedAt, String listedDate,
                      String cover, String coverSource, String documentType, String documentNumber, String topic,
                      Object payload) {
    }

    record FeedState(Instant lastSync, List<String> payloads) {
        <T> List<T> decode(Class<T> type) {
            return payloads.stream().map(value -> JSON.readValue(value, type)).toList();
        }
    }

    List<String> dueKeys() {
        return jdbc.queryForList("SELECT key FROM news_sources WHERE " + DUE + " ORDER BY last_checked_at NULLS FIRST, key",
                String.class);
    }

    List<String> enabledKeys() {
        return jdbc.queryForList("SELECT key FROM news_sources WHERE enabled ORDER BY consumer DESC, key", String.class);
    }

    boolean existsSource(String key) {
        Integer count = jdbc.queryForObject("SELECT COUNT(*) FROM news_sources WHERE key = ?", Integer.class, key);
        return count != null && count > 0;
    }

    boolean lockIfDue(String key) {
        return !jdbc.queryForList("SELECT key FROM news_sources WHERE key = ? AND " + DUE + " FOR UPDATE SKIP LOCKED",
                String.class, key).isEmpty();
    }

    boolean lockForManualSync(String key) {
        return !jdbc.queryForList("SELECT key FROM news_sources WHERE key = ? FOR UPDATE SKIP LOCKED",
                String.class, key).isEmpty();
    }

    Map<String, SourceState> sourceStates() {
        Map<String, SourceState> sources = new LinkedHashMap<>();
        jdbc.query("SELECT " + STATUS_COLUMNS + " FROM news_sources", SOURCE)
                .forEach(source -> sources.put(source.key(), source));
        return sources;
    }

    long beginRun(String key) {
        return jdbc.queryForObject("INSERT INTO news_sync_runs(source_key) VALUES (?) RETURNING id", Long.class, key);
    }

    private static final int MAX_URL_LEN = 1024;
    private static final int MAX_TITLE_LEN = 500;
    private static final int MAX_SUMMARY_LEN = 2000;
    private static final int MAX_DATE_LEN = 40;
    private static final int MAX_META_LEN = 80;
    private static final int MAX_ERROR_LEN = 500;
    private static final java.util.Set<String> VALID_COVER_SOURCES = java.util.Set.of("FEED", "ARTICLE", "NONE");

    void finishRun(long id, String key, Instant checkedAt, boolean success, String error, int found, int created) {
        String safeError = clip(error, MAX_ERROR_LEN);
        String status = safeError == null ? "OK" : "FAILED";
        OffsetDateTime finishedAt = offset(checkedAt);
        jdbc.update("""
                UPDATE news_sync_runs SET finished_at = ?, status = ?, items_found = ?, items_new = ?, error = ?
                WHERE id = ?
                """, finishedAt, status, found, created, safeError, id);
        jdbc.update("""
                UPDATE news_sources SET last_checked_at = ?,
                    last_success_at = CASE WHEN ? THEN ? ELSE last_success_at END,
                    last_status = ?, last_error = ?, failure_count = CASE WHEN ? THEN 0 ELSE failure_count + 1 END,
                    updated_at = ?, version = version + 1
                WHERE key = ?
                """, finishedAt, success, finishedAt, status, safeError, safeError == null, finishedAt, key);
    }

    int replaceFeeds(String key, Map<String, List<StoredItem>> feeds, Instant syncedAt) {
        Map<String, StoredItem> byUrl = new LinkedHashMap<>();
        feeds.values().forEach(items -> items.forEach(item -> {
            if (isValidUrl(item.url())) {
                byUrl.put(item.url(), item);
            }
        }));
        int created = byUrl.values().stream().sorted(Comparator.comparing(StoredItem::url))
                .mapToInt(item -> upsert(key, item, syncedAt)).sum();

        feeds.forEach((mode, items) -> {
            jdbc.update("DELETE FROM news_source_feed_items WHERE source_key = ? AND mode = ?", key, mode);
            Map<String, StoredItem> distinct = new LinkedHashMap<>();
            items.forEach(item -> {
                if (isValidUrl(item.url())) {
                    distinct.put(item.url(), item);
                }
            });
            int ordinal = 0;
            for (StoredItem item : distinct.values()) {
                jdbc.update("""
                        INSERT INTO news_source_feed_items(source_key, mode, external_url, ordinal, payload, synced_at)
                        VALUES (?, ?, ?, ?, CAST(? AS jsonb), ?)
                        """, key, mode, item.url(), ordinal++, JSON.writeValueAsString(item.payload()), offset(syncedAt));
            }
        });
        return created;
    }

    private int upsert(String key, StoredItem item, Instant syncedAt) {
        String title = clip(item.title(), MAX_TITLE_LEN);
        if (title == null || title.isBlank()) {
            title = "(Không tiêu đề)";
        }
        String summary = clip(item.summary(), MAX_SUMMARY_LEN);
        String listedDate = clip(item.listedDate(), MAX_DATE_LEN);
        String cover = item.cover() != null && item.cover().length() <= MAX_URL_LEN ? item.cover() : null;
        String coverSource = cover == null ? "NONE"
                : (item.coverSource() != null && VALID_COVER_SOURCES.contains(item.coverSource()) ? item.coverSource() : "NONE");
        String docType = clip(item.documentType(), MAX_META_LEN);
        String docNumber = clip(item.documentNumber(), MAX_META_LEN);
        String topic = clip(item.topic(), MAX_META_LEN);

        int inserted = jdbc.update("""
                INSERT INTO external_news_items(source_key, external_url, title, summary, published_at,
                    listed_date_text, cover_url, cover_source, document_type, document_number, topic, first_seen_at, last_seen_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT (external_url) DO NOTHING
                """, key, item.url(), title, summary, offset(item.publishedAt()), listedDate,
                cover, coverSource, docType, docNumber, topic,
                offset(syncedAt), offset(syncedAt));
        if (inserted == 0) {
            jdbc.update("""
                    UPDATE external_news_items SET title = ?, summary = COALESCE(?, summary),
                        published_at = COALESCE(?, published_at),
                        listed_date_text = COALESCE(NULLIF(?, ''), listed_date_text),
                        cover_url = COALESCE(NULLIF(?, ''), cover_url),
                        cover_source = CASE WHEN NULLIF(?, '') IS NULL THEN cover_source ELSE ? END,
                        document_type = COALESCE(NULLIF(?, ''), document_type),
                        document_number = COALESCE(NULLIF(?, ''), document_number),
                        topic = COALESCE(NULLIF(?, ''), topic), last_seen_at = GREATEST(last_seen_at, ?),
                        version = version + 1
                    WHERE external_url = ?
                    """, title, summary, offset(item.publishedAt()), listedDate,
                    cover, cover, coverSource, docType, docNumber, topic,
                    offset(syncedAt), item.url());
        }
        return inserted;
    }

    private static boolean isValidUrl(String url) {
        return url != null && !url.isBlank() && url.length() <= MAX_URL_LEN;
    }

    private static String clip(String value, int maxLen) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.length() <= maxLen ? trimmed : trimmed.substring(0, maxLen);
    }

    FeedState feed(String key, String mode) {
        return jdbc.query("""
                SELECT item.synced_at, item.payload::text AS payload, article.hidden
                FROM news_source_feed_items AS item
                JOIN external_news_items AS article ON article.external_url = item.external_url
                WHERE item.source_key = ? AND item.mode = ?
                ORDER BY item.ordinal
                """, rows -> {
            Instant lastSync = null;
            List<String> payloads = new java.util.ArrayList<>();
            while (rows.next()) {
                lastSync = instant(rows.getObject("synced_at", OffsetDateTime.class));
                if (!rows.getBoolean("hidden")) {
                    payloads.add(rows.getString("payload"));
                }
            }
            return new FeedState(lastSync, List.copyOf(payloads));
        }, key, mode);
    }

    java.util.Set<String> hiddenUrls(List<String> hrefs) {
        if (hrefs.isEmpty()) {
            return java.util.Set.of();
        }
        String parameters = String.join(", ", java.util.Collections.nCopies(hrefs.size(), "?"));
        return java.util.Set.copyOf(jdbc.queryForList(
                "SELECT external_url FROM external_news_items WHERE hidden AND external_url IN (" + parameters + ")",
                String.class, hrefs.toArray()));
    }

    private static OffsetDateTime offset(Instant value) {
        return value == null ? null : value.atOffset(ZoneOffset.UTC);
    }

    private static Instant instant(OffsetDateTime value) {
        return value == null ? null : value.toInstant();
    }
}
