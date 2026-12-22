package vn.edu.thptphanvanhon.backend.modules.portal;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.core.common.PageMeta;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

/**
 * Staff moderation endpoints for public contact Q&A (HDA: public_questions)
 * and externally synced news items (TIN: external_news_items).
 * Restricted to Van phong (R-VP) and Ban Giam hieu (R-HT, R-PHT) per V24 & KH4 §4.2.
 */
@RestController
@RequestMapping("/api/v1/admin")
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class PortalModerationController {

    private static final Set<String> QUESTION_STATUSES = Set.of("NEW", "ANSWERED", "SPAM");

    private final JdbcTemplate jdbc;
    private final AcademicAccess access;
    private final AuditService audit;
    private final PortalNewsStore newsStore;
    private final PortalNewsSync newsSync;

    public record PublicQuestionDto(
            Long id,
            OffsetDateTime createdAt,
            String fullName,
            String address,
            String email,
            String phone,
            String subject,
            String content,
            String status,
            Long answeredBy,
            String answeredByName,
            String answer,
            OffsetDateTime answeredAt,
            long version
    ) {}

    public record AnswerQuestionInput(
            @NotNull @Min(0) Long version,
            @NotBlank @Size(max = 4000) String answer
    ) {}

    public record SpamQuestionInput(
            @NotNull @Min(0) Long version
    ) {}

    public record ExternalNewsItemDto(
            Long id,
            String sourceKey,
            String sourceName,
            String externalUrl,
            String title,
            String summary,
            OffsetDateTime publishedAt,
            String listedDateText,
            String coverUrl,
            boolean hidden,
            Long hiddenBy,
            String hiddenReason,
            long version
    ) {}

    public record VisibilityInput(
            @NotNull @Min(0) Long version,
            @NotNull Boolean hidden,
            @Size(max = 500) String reason
    ) {}

    public record NewsSourceDto(
            String key,
            String name,
            String url,
            String kind,
            String consumer,
            boolean enabled,
            int refreshSeconds,
            OffsetDateTime lastCheckedAt,
            OffsetDateTime lastSuccessAt,
            String lastStatus,
            String lastError,
            int failureCount,
            long itemCount,
            long version
    ) {}

    public record NewsSourceUpdateInput(
            @NotNull @Min(0) Long version,
            @NotNull Boolean enabled,
            @Min(60) @Max(86400) Integer refreshSeconds
    ) {}

    public record SourceSyncResultDto(
            String sourceKey,
            String status,
            int itemsFound,
            int itemsNew,
            String error,
            boolean skipped
    ) {}

    public record BatchSyncResultDto(
            int totalSources,
            int okCount,
            int failedCount,
            int skippedCount,
            int totalItemsFound,
            int totalItemsNew,
            List<SourceSyncResultDto> results
    ) {}

    private static final RowMapper<PublicQuestionDto> QUESTION_MAPPER = (rs, i) -> new PublicQuestionDto(
            rs.getLong("id"),
            rs.getObject("created_at", OffsetDateTime.class),
            rs.getString("full_name"),
            rs.getString("address"),
            rs.getString("email"),
            rs.getString("phone"),
            rs.getString("subject"),
            rs.getString("content"),
            rs.getString("status"),
            rs.getObject("answered_by", Long.class),
            rs.getString("answered_by_name"),
            rs.getString("answer"),
            rs.getObject("answered_at", OffsetDateTime.class),
            rs.getLong("version")
    );

    private static final RowMapper<ExternalNewsItemDto> NEWS_MAPPER = (rs, i) -> new ExternalNewsItemDto(
            rs.getLong("id"),
            rs.getString("source_key"),
            rs.getString("source_name"),
            rs.getString("external_url"),
            rs.getString("title"),
            rs.getString("summary"),
            rs.getObject("published_at", OffsetDateTime.class),
            rs.getString("listed_date_text"),
            rs.getString("cover_url"),
            rs.getBoolean("hidden"),
            rs.getObject("hidden_by", Long.class),
            rs.getString("hidden_reason"),
            rs.getLong("version")
    );

    private static final RowMapper<NewsSourceDto> SOURCE_MAPPER = (rs, i) -> new NewsSourceDto(
            rs.getString("key"),
            rs.getString("name"),
            rs.getString("url"),
            rs.getString("kind"),
            rs.getString("consumer"),
            rs.getBoolean("enabled"),
            rs.getInt("refresh_seconds"),
            rs.getObject("last_checked_at", OffsetDateTime.class),
            rs.getObject("last_success_at", OffsetDateTime.class),
            rs.getString("last_status"),
            rs.getString("last_error"),
            rs.getInt("failure_count"),
            rs.getLong("item_count"),
            rs.getLong("version")
    );

    private UserPrincipal requireModerator(Authentication auth) {
        UserPrincipal p = access.principal(auth);
        if (!access.global(p, "van_phong", "principal")) {
            throw new AppException(HttpStatus.FORBIDDEN, "PORTAL_MODERATION_FORBIDDEN",
                    "Chỉ Văn phòng hoặc Ban giám hiệu được quản lý hộp hỏi đáp và tin đồng bộ.");
        }
        return p;
    }

    private static void checkPaging(int page, int size) {
        if (page < 1 || size < 1 || size > 100) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_PAGINATION",
                    "Tham số phân trang không hợp lệ (page >= 1, 1 <= size <= 100).");
        }
    }

    @GetMapping("/portal-questions")
    public ApiResponse<List<PublicQuestionDto>> listQuestions(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int size,
            Authentication auth) {
        requireModerator(auth);
        checkPaging(page, size);

        StringBuilder where = new StringBuilder(" WHERE 1=1 ");
        List<Object> params = new ArrayList<>();
        if (status != null && !status.isBlank()) {
            String normalized = status.trim().toUpperCase(Locale.ROOT);
            if (!QUESTION_STATUSES.contains(normalized)) {
                throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_QUESTION_STATUS",
                        "Trạng thái câu hỏi chỉ nhận NEW, ANSWERED hoặc SPAM.");
            }
            where.append(" AND pq.status = ? ");
            params.add(normalized);
        }
        if (q != null && !q.isBlank()) {
            String like = "%" + q.trim().toLowerCase(Locale.ROOT)
                    .replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
            where.append(" AND (LOWER(pq.subject) LIKE ? ESCAPE '\\' OR LOWER(pq.full_name) LIKE ? ESCAPE '\\' OR LOWER(pq.content) LIKE ? ESCAPE '\\') ");
            params.add(like);
            params.add(like);
            params.add(like);
        }

        Long totalObj = jdbc.queryForObject("SELECT COUNT(*) FROM public_questions pq" + where, Long.class, params.toArray());
        long total = totalObj == null ? 0L : totalObj;
        int totalPages = total == 0 ? 0 : (int) ((total + size - 1) / size);

        List<Object> pageParams = new ArrayList<>(params);
        pageParams.add(size);
        pageParams.add((page - 1) * size);
        List<PublicQuestionDto> items = jdbc.query("""
                SELECT pq.*, u.full_name AS answered_by_name
                FROM public_questions pq
                LEFT JOIN users u ON u.id = pq.answered_by
                """ + where + " ORDER BY pq.created_at DESC, pq.id DESC LIMIT ? OFFSET ?",
                QUESTION_MAPPER, pageParams.toArray());

        return ApiResponse.ok(items, new PageMeta(page, size, total, totalPages));
    }

    @GetMapping("/portal-questions/{id}")
    public ApiResponse<PublicQuestionDto> getQuestion(@PathVariable Long id, Authentication auth) {
        requireModerator(auth);
        return ApiResponse.ok(loadQuestion(id));
    }

    @PutMapping("/portal-questions/{id}/answer")
    @Transactional
    public ApiResponse<PublicQuestionDto> answerQuestion(
            @PathVariable Long id,
            @Valid @RequestBody AnswerQuestionInput input,
            Authentication auth) {
        UserPrincipal p = requireModerator(auth);
        PublicQuestionDto existing = loadQuestion(id);
        int updated = jdbc.update("""
                UPDATE public_questions
                SET status = 'ANSWERED',
                    answer = ?,
                    answered_by = ?,
                    answered_at = clock_timestamp(),
                    version = version + 1
                WHERE id = ? AND version = ?
                """, input.answer().trim(), p.getId(), id, input.version());
        if (updated == 0) {
            throw new AppException(HttpStatus.CONFLICT, "STALE_VERSION",
                    "Câu hỏi đã được cập nhật bởi phiên khác. Vui lòng tải lại.");
        }
        PublicQuestionDto after = loadQuestion(id);
        audit.recordChange(p.getId().toString(), "VAN_PHONG", "PUBLIC_QUESTION_ANSWERED", "PUBLIC_QUESTION",
                id.toString(),
                Map.of("status", existing.status(), "version", existing.version()),
                Map.of("status", after.status(), "version", after.version()));
        return ApiResponse.ok(after);
    }

    @PutMapping("/portal-questions/{id}/spam")
    @Transactional
    public ApiResponse<PublicQuestionDto> markSpam(
            @PathVariable Long id,
            @Valid @RequestBody SpamQuestionInput input,
            Authentication auth) {
        UserPrincipal p = requireModerator(auth);
        PublicQuestionDto existing = loadQuestion(id);
        int updated = jdbc.update("""
                UPDATE public_questions
                SET status = 'SPAM',
                    version = version + 1
                WHERE id = ? AND version = ?
                """, id, input.version());
        if (updated == 0) {
            throw new AppException(HttpStatus.CONFLICT, "STALE_VERSION",
                    "Câu hỏi đã được cập nhật bởi phiên khác. Vui lòng tải lại.");
        }
        PublicQuestionDto after = loadQuestion(id);
        audit.recordChange(p.getId().toString(), "VAN_PHONG", "PUBLIC_QUESTION_MARKED_SPAM", "PUBLIC_QUESTION",
                id.toString(),
                Map.of("status", existing.status(), "version", existing.version()),
                Map.of("status", after.status(), "version", after.version()));
        return ApiResponse.ok(after);
    }

    @DeleteMapping("/portal-questions/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void deleteSpamQuestion(@PathVariable Long id, Authentication auth) {
        UserPrincipal p = requireModerator(auth);
        PublicQuestionDto existing = loadQuestion(id);
        if (!"SPAM".equals(existing.status())) {
            throw new AppException(HttpStatus.CONFLICT, "QUESTION_NOT_SPAM",
                    "Chỉ được xóa vĩnh viễn câu hỏi đã đánh dấu SPAM; câu hỏi hợp lệ cần giữ lịch sử.");
        }
        jdbc.update("DELETE FROM public_questions WHERE id = ?", id);
        audit.record(p.getId().toString(), "VAN_PHONG", "PUBLIC_QUESTION_DELETED", "PUBLIC_QUESTION",
                id.toString(), null, null, null, "SUCCESS");
    }

    @GetMapping("/external-news")
    public ApiResponse<List<ExternalNewsItemDto>> listExternalNews(
            @RequestParam(required = false) String sourceKey,
            @RequestParam(required = false) Boolean hidden,
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int size,
            Authentication auth) {
        requireModerator(auth);
        checkPaging(page, size);

        StringBuilder where = new StringBuilder(" WHERE 1=1 ");
        List<Object> params = new ArrayList<>();
        if (sourceKey != null && !sourceKey.isBlank()) {
            where.append(" AND item.source_key = ? ");
            params.add(sourceKey.trim());
        }
        if (hidden != null) {
            where.append(" AND item.hidden = ? ");
            params.add(hidden);
        }
        if (q != null && !q.isBlank()) {
            String like = "%" + q.trim().toLowerCase(Locale.ROOT)
                    .replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
            where.append(" AND (LOWER(item.title) LIKE ? ESCAPE '\\' OR LOWER(COALESCE(item.summary, '')) LIKE ? ESCAPE '\\') ");
            params.add(like);
            params.add(like);
        }

        Long totalObj = jdbc.queryForObject("SELECT COUNT(*) FROM external_news_items item" + where, Long.class, params.toArray());
        long total = totalObj == null ? 0L : totalObj;
        int totalPages = total == 0 ? 0 : (int) ((total + size - 1) / size);

        List<Object> pageParams = new ArrayList<>(params);
        pageParams.add(size);
        pageParams.add((page - 1) * size);
        List<ExternalNewsItemDto> items = jdbc.query("""
                SELECT item.id, item.source_key, src.name AS source_name, item.external_url,
                       item.title, item.summary, item.published_at, item.listed_date_text,
                       item.cover_url, item.hidden, item.hidden_by, item.hidden_reason, item.version
                FROM external_news_items item
                JOIN news_sources src ON src.key = item.source_key
                """ + where + " ORDER BY item.published_at DESC NULLS LAST, item.id DESC LIMIT ? OFFSET ?",
                NEWS_MAPPER, pageParams.toArray());

        return ApiResponse.ok(items, new PageMeta(page, size, total, totalPages));
    }

    @GetMapping("/external-news/{id}")
    public ApiResponse<ExternalNewsItemDto> getExternalNews(@PathVariable Long id, Authentication auth) {
        requireModerator(auth);
        return ApiResponse.ok(loadNewsItem(id));
    }

    @PutMapping("/external-news/{id}/visibility")
    @Transactional
    public ApiResponse<ExternalNewsItemDto> updateNewsVisibility(
            @PathVariable Long id,
            @Valid @RequestBody VisibilityInput input,
            Authentication auth) {
        UserPrincipal p = requireModerator(auth);
        if (Boolean.TRUE.equals(input.hidden()) && (input.reason() == null || input.reason().isBlank())) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_HIDE_REASON",
                    "Vui lòng nhập lý do khi ẩn tin đồng bộ từ nguồn ngoài.");
        }
        ExternalNewsItemDto existing = loadNewsItem(id);
        String cleanReason = Boolean.TRUE.equals(input.hidden()) ? input.reason().trim() : null;
        Long hiddenBy = Boolean.TRUE.equals(input.hidden()) ? p.getId() : null;
        int updated = jdbc.update("""
                UPDATE external_news_items
                SET hidden = ?,
                    hidden_by = ?,
                    hidden_reason = ?,
                    version = version + 1
                WHERE id = ? AND version = ?
                """, input.hidden(), hiddenBy, cleanReason, id, input.version());
        if (updated == 0) {
            throw new AppException(HttpStatus.CONFLICT, "STALE_VERSION",
                    "Bản tin đã được cập nhật bởi phiên khác. Vui lòng tải lại.");
        }
        ExternalNewsItemDto after = loadNewsItem(id);
        audit.recordChange(p.getId().toString(), "VAN_PHONG",
                after.hidden() ? "EXTERNAL_NEWS_HIDDEN" : "EXTERNAL_NEWS_UNHIDDEN",
                "EXTERNAL_NEWS", id.toString(),
                Map.of("hidden", existing.hidden(), "version", existing.version()),
                Map.of("hidden", after.hidden(), "reason", after.hiddenReason() == null ? "" : after.hiddenReason(), "version", after.version()));
        return ApiResponse.ok(after);
    }

    @GetMapping("/external-news/sources")
    public ApiResponse<List<NewsSourceDto>> listNewsSources(Authentication auth) {
        requireModerator(auth);
        List<NewsSourceDto> rows = jdbc.query("""
                SELECT src.key, src.name, src.url, src.kind, src.consumer, src.enabled, src.refresh_seconds,
                       src.last_checked_at, src.last_success_at, src.last_status, src.last_error,
                       src.failure_count, src.version,
                       (SELECT COUNT(*) FROM external_news_items item WHERE item.source_key = src.key) AS item_count
                FROM news_sources src
                ORDER BY CASE WHEN src.consumer = 'PORTAL' THEN 0 ELSE 1 END, src.key
                """, SOURCE_MAPPER);
        return ApiResponse.ok(rows);
    }

    @PutMapping("/external-news/sources/{key}")
    @Transactional
    public ApiResponse<NewsSourceDto> updateNewsSource(
            @PathVariable String key,
            @Valid @RequestBody NewsSourceUpdateInput input,
            Authentication auth) {
        UserPrincipal p = requireModerator(auth);
        NewsSourceDto existing = loadNewsSource(key);
        int nextRefresh = input.refreshSeconds() != null ? input.refreshSeconds() : existing.refreshSeconds();
        int updated = jdbc.update("""
                UPDATE news_sources
                SET enabled = ?,
                    refresh_seconds = ?,
                    updated_at = clock_timestamp(),
                    version = version + 1
                WHERE key = ? AND version = ?
                """, input.enabled(), nextRefresh, key, input.version());
        if (updated == 0) {
            throw new AppException(HttpStatus.CONFLICT, "STALE_VERSION",
                    "Cấu hình nguồn tin đã được cập nhật bởi phiên khác. Vui lòng tải lại.");
        }
        NewsSourceDto after = loadNewsSource(key);
        audit.recordChange(p.getId().toString(), "VAN_PHONG",
                "EXTERNAL_NEWS_SOURCE_UPDATED", "NEWS_SOURCE", key,
                Map.of("enabled", existing.enabled(), "refreshSeconds", existing.refreshSeconds(), "version", existing.version()),
                Map.of("enabled", after.enabled(), "refreshSeconds", after.refreshSeconds(), "version", after.version()));
        return ApiResponse.ok(after);
    }

    @PostMapping("/external-news/sources/{key}/sync")
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public ApiResponse<SourceSyncResultDto> syncNewsSource(
            @PathVariable String key,
            Authentication auth) {
        UserPrincipal p = requireModerator(auth);
        if (!newsStore.existsSource(key)) {
            throw new AppException(HttpStatus.NOT_FOUND, "NEWS_SOURCE_NOT_FOUND", "Không tìm thấy nguồn tin: " + key);
        }
        PortalNewsSync.SyncResult outcome = newsSync.refreshNow(key);
        audit.record(p.getId().toString(), "VAN_PHONG", "EXTERNAL_NEWS_SOURCE_SYNCED", "NEWS_SOURCE",
                key, null, null, null, outcome.status());
        return ApiResponse.ok(toSyncDto(outcome));
    }

    @PostMapping("/external-news/sync")
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public ApiResponse<BatchSyncResultDto> syncAllEnabledSources(Authentication auth) {
        UserPrincipal p = requireModerator(auth);
        List<String> keys = newsStore.enabledKeys();
        if (keys.isEmpty()) {
            return ApiResponse.ok(new BatchSyncResultDto(0, 0, 0, 0, 0, 0, List.of()));
        }
        List<SourceSyncResultDto> results = new ArrayList<>();
        ExecutorService pool = Executors.newFixedThreadPool(Math.min(4, keys.size()));
        try {
            List<Callable<PortalNewsSync.SyncResult>> tasks = keys.stream()
                    .<Callable<PortalNewsSync.SyncResult>>map(key -> () -> newsSync.refreshNow(key))
                    .toList();
            List<Future<PortalNewsSync.SyncResult>> futures = pool.invokeAll(tasks, 30, TimeUnit.SECONDS);
            for (int i = 0; i < futures.size(); i++) {
                String sourceKey = keys.get(i);
                Future<PortalNewsSync.SyncResult> f = futures.get(i);
                if (f.isCancelled()) {
                    results.add(new SourceSyncResultDto(sourceKey, "FAILED", 0, 0, "Quá thời gian chờ phản hồi", false));
                    continue;
                }
                try {
                    results.add(toSyncDto(f.get()));
                } catch (ExecutionException e) {
                    Throwable cause = e.getCause() != null ? e.getCause() : e;
                    results.add(new SourceSyncResultDto(sourceKey, "FAILED", 0, 0, NewsSyncFailure.label(cause), false));
                }
            }
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new AppException(HttpStatus.SERVICE_UNAVAILABLE, "SYNC_INTERRUPTED", "Tiến trình đồng bộ tin bị gián đoạn.");
        } finally {
            pool.shutdownNow();
        }
        int ok = 0;
        int failed = 0;
        int skipped = 0;
        int found = 0;
        int created = 0;
        for (SourceSyncResultDto r : results) {
            if (r.skipped()) {
                skipped++;
            } else if ("OK".equals(r.status())) {
                ok++;
            } else {
                failed++;
            }
            found += r.itemsFound();
            created += r.itemsNew();
        }
        audit.record(p.getId().toString(), "VAN_PHONG", "EXTERNAL_NEWS_BATCH_SYNCED", "NEWS_SOURCE",
                "ALL", null, null, null, failed == 0 ? "SUCCESS" : "PARTIAL");
        return ApiResponse.ok(new BatchSyncResultDto(keys.size(), ok, failed, skipped, found, created, results));
    }

    private static SourceSyncResultDto toSyncDto(PortalNewsSync.SyncResult outcome) {
        return new SourceSyncResultDto(
                outcome.sourceKey(), outcome.status(), outcome.itemsFound(),
                outcome.itemsNew(), outcome.error(), outcome.skipped());
    }

    private NewsSourceDto loadNewsSource(String key) {
        List<NewsSourceDto> rows = jdbc.query("""
                SELECT src.key, src.name, src.url, src.kind, src.consumer, src.enabled, src.refresh_seconds,
                       src.last_checked_at, src.last_success_at, src.last_status, src.last_error,
                       src.failure_count, src.version,
                       (SELECT COUNT(*) FROM external_news_items item WHERE item.source_key = src.key) AS item_count
                FROM news_sources src
                WHERE src.key = ?
                """, SOURCE_MAPPER, key);
        if (rows.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "NEWS_SOURCE_NOT_FOUND", "Không tìm thấy nguồn tin: " + key);
        }
        return rows.getFirst();
    }

    private PublicQuestionDto loadQuestion(Long id) {
        List<PublicQuestionDto> rows = jdbc.query("""
                SELECT pq.*, u.full_name AS answered_by_name
                FROM public_questions pq
                LEFT JOIN users u ON u.id = pq.answered_by
                WHERE pq.id = ?
                """, QUESTION_MAPPER, id);
        if (rows.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "QUESTION_NOT_FOUND", "Không tìm thấy câu hỏi #" + id);
        }
        return rows.getFirst();
    }

    private ExternalNewsItemDto loadNewsItem(Long id) {
        List<ExternalNewsItemDto> rows = jdbc.query("""
                SELECT item.id, item.source_key, src.name AS source_name, item.external_url,
                       item.title, item.summary, item.published_at, item.listed_date_text,
                       item.cover_url, item.hidden, item.hidden_by, item.hidden_reason, item.version
                FROM external_news_items item
                JOIN news_sources src ON src.key = item.source_key
                WHERE item.id = ?
                """, NEWS_MAPPER, id);
        if (rows.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "NEWS_ITEM_NOT_FOUND", "Không tìm thấy bản tin #" + id);
        }
        return rows.getFirst();
    }
}
