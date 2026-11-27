package vn.edu.thptphanvanhon.backend.modules.library;

import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Timestamp;
import java.text.Normalizer;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
public class DigitalLibraryService {

    private static final String CHAT_ANSWER =
            "Bạn có thể tra cứu sách theo tên, tác giả hoặc cấp độ. Mở một cuốn sách, chọn Mượn và đọc để lưu vị trí trong tài khoản.";
    private static final Pattern DIGITS_1_10 = Pattern.compile("^\\d{1,10}$");
    private static final Pattern DIGITS_1_14 = Pattern.compile("^\\d{1,14}$");
    private static final Pattern SLUG_PATTERN = Pattern.compile("^[a-z0-9-]+$");
    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$");
    private static final Pattern PHONE_PATTERN = Pattern.compile("^[+0-9() .-]{5,45}$");

    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    private final DigitalLibraryCatalogImporter importer;
    private final DigitalLibraryContentProxy proxy;
    private final AcademicAccess academic;
    private final AuditService audit;

    @Value("${app.library.remote-search-enabled:true}")
    private boolean remoteSearchEnabled;

    private final Map<String, CachedSearch> searchCache = new ConcurrentHashMap<>();
    private final Map<String, CachedTextbookReader> textbookReaderCache = new ConcurrentHashMap<>();

    private record CachedSearch(List<Integer> ids, boolean live, Instant expiresAt) {
    }

    private record CachedTextbookReader(List<String> pages, String readerSourceUrl, long checkedAt, Instant expiresAt) {
    }

    @Transactional(readOnly = true)
    public Map<String, Object> catalog() {
        List<Map<String, Object>> books = loadAllOpenBooks();
        JsonNode meta = readSettingJson("catalog_meta");
        String fetchedAt = meta != null && meta.has("fetchedAt") ? meta.get("fetchedAt").asText() : Instant.now().toString();
        boolean cached = meta != null && meta.path("cached").asBoolean(false);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("books", books);
        out.put("fetchedAt", fetchedAt);
        out.put("cached", cached);
        return out;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> search(String queryRaw, String skipRaw) {
        String skipStr = (skipRaw == null || skipRaw.isEmpty()) ? "0" : skipRaw;
        if (!skipStr.matches("^\\d+$") || Long.parseLong(skipStr) > 10000L) {
            throw new DigitalLibraryException(400, "Vị trí tìm kiếm không hợp lệ.");
        }
        int offset = Integer.parseInt(skipStr);
        String phrase = queryRaw == null ? "" : queryRaw.strip();
        if (phrase.length() > 120) {
            phrase = phrase.substring(0, 120);
        }

        List<Map<String, Object>> catalog = loadAllOpenBooks();
        List<Map<String, Object>> found;
        boolean live = true;

        if (phrase.isEmpty()) {
            found = catalog;
        } else {
            CachedSearch remote = remoteSearch(phrase);
            live = remote.live();
            String foldedTerm = foldVietnamese(phrase);
            Set<Integer> localIds = new LinkedHashSet<>();
            Map<Integer, Map<String, Object>> byPostId = new LinkedHashMap<>();

            for (Map<String, Object> b : catalog) {
                int postId = ((Number) b.get("postId")).intValue();
                byPostId.put(postId, b);
                @SuppressWarnings("unchecked")
                List<Map<String, Object>> credits = (List<Map<String, Object>>) b.getOrDefault("credits", List.of());
                List<String> authors = new ArrayList<>();
                for (Map<String, Object> c : credits) {
                    if ("author".equalsIgnoreCase(String.valueOf(c.getOrDefault("role", "")))) {
                        authors.add(String.valueOf(c.getOrDefault("name", "")));
                    }
                }
                String haystack = b.get("title") + " " + String.join(", ", authors) + " "
                        + b.getOrDefault("level", "") + " " + b.getOrDefault("description", "") + " "
                        + b.get("bookId");
                if (foldVietnamese(haystack).contains(foldedTerm)) {
                    localIds.add(postId);
                }
            }

            List<Integer> candidates = new ArrayList<>(remote.ids());
            Set<Integer> remoteSet = new LinkedHashSet<>(remote.ids());
            for (Map<String, Object> b : catalog) {
                int postId = ((Number) b.get("postId")).intValue();
                if (localIds.contains(postId) && !remoteSet.contains(postId)) {
                    candidates.add(postId);
                }
            }
            found = new ArrayList<>();
            for (Integer code : candidates) {
                Map<String, Object> hit = byPostId.get(code);
                if (hit != null) {
                    found.add(hit);
                }
            }
        }

        int from = Math.min(offset, found.size());
        int to = Math.min(offset + 20, found.size());
        Map<String, Object> meta = new LinkedHashMap<>();
        meta.put("count", found.size());
        meta.put("skip", offset);
        meta.put("limit", 20);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("books", found.subList(from, to));
        out.put("meta", meta);
        out.put("cached", !live);
        return out;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> bookDetail(String postIdRaw) {
        int postId = parsePostIdOr404Function(postIdRaw);
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT * FROM lib_books
                WHERE post_id = ? AND published = TRUE AND deleted_at IS NULL
                """, postId);
        if (rows.isEmpty()) {
            throw new DigitalLibraryException(404, "Không tìm thấy sách.");
        }
        Map<String, Object> row = rows.getFirst();
        List<Map<String, Object>> credits = parseJsonList(String.valueOf(row.get("credits_json")));
        Map<String, Object> bookMap = toOpenBookMap(row);
        bookMap.put("credits", credits);

        List<Map<String, Object>> rawPages = parseJsonList(String.valueOf(row.get("pages_json")));
        List<Map<String, Object>> rewrittenPages = new ArrayList<>(rawPages.size());
        for (int pIdx = 0; pIdx < rawPages.size(); pIdx++) {
            Map<String, Object> pg = new LinkedHashMap<>(rawPages.get(pIdx));
            @SuppressWarnings("unchecked")
            List<Map<String, Object>> blocks = (List<Map<String, Object>>) pg.getOrDefault("blocks", List.of());
            List<Map<String, Object>> newBlocks = new ArrayList<>(blocks.size());
            for (int bIdx = 0; bIdx < blocks.size(); bIdx++) {
                Map<String, Object> blk = new LinkedHashMap<>(blocks.get(bIdx));
                String type = String.valueOf(blk.getOrDefault("type", ""));
                if ("image".equals(type) || "audio".equals(type)) {
                    blk.put("src", "/api/v1/library/library/books/" + postId + "/media/" + pIdx + "/" + bIdx);
                }
                newBlocks.add(blk);
            }
            pg.put("blocks", newBlocks);
            rewrittenPages.add(pg);
        }

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("book", bookMap);
        out.put("pages", rewrittenPages);
        out.put("credits", credits);
        out.put("publisher", row.get("reader_publisher"));
        String licenseEvidence = Objects.toString(row.get("license_evidence"), "");
        if (!licenseEvidence.isBlank()) {
            out.put("licenseEvidence", licenseEvidence);
        }
        return out;
    }

    @Transactional(readOnly = true)
    public String resolveBookCoverUrl(String postIdRaw) {
        int postId = parsePostIdOr404Book(postIdRaw);
        List<String> covers = jdbc.queryForList("""
                SELECT cover_url FROM lib_books WHERE post_id=? AND published=TRUE AND deleted_at IS NULL
                """, String.class, postId);
        if (covers.isEmpty()) {
            throw new DigitalLibraryException(404, "Không tìm thấy sách.");
        }
        String cover = covers.getFirst();
        if (cover == null || cover.isBlank()) {
            throw new DigitalLibraryException(404, "Nguồn chưa cung cấp ảnh bìa cho cuốn sách này.");
        }
        return cover;
    }

    @Transactional(readOnly = true)
    public String resolveBookMediaUrl(String postIdRaw, int pageIdx, int blockIdx) {
        int postId = parsePostIdOr404Book(postIdRaw);
        List<String> pagesJsons = jdbc.queryForList("""
                SELECT pages_json::text FROM lib_books WHERE post_id=? AND published=TRUE AND deleted_at IS NULL
                """, String.class, postId);
        if (pagesJsons.isEmpty()) {
            throw new DigitalLibraryException(404, "Không tìm thấy sách.");
        }
        List<Map<String, Object>> pages = parseJsonList(pagesJsons.getFirst());
        if (pageIdx < 0 || pageIdx >= pages.size()) {
            throw new DigitalLibraryException(404, "Không tìm thấy tài nguyên của sách.");
        }
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> blocks = (List<Map<String, Object>>) pages.get(pageIdx).getOrDefault("blocks", List.of());
        if (blockIdx < 0 || blockIdx >= blocks.size()) {
            throw new DigitalLibraryException(404, "Không tìm thấy tài nguyên của sách.");
        }
        Map<String, Object> blk = blocks.get(blockIdx);
        String type = String.valueOf(blk.getOrDefault("type", ""));
        if (!"image".equals(type) && !"audio".equals(type)) {
            throw new DigitalLibraryException(404, "Tài nguyên không phải ảnh hoặc âm thanh.");
        }
        String src = String.valueOf(blk.getOrDefault("src", ""));
        if (src.isBlank()) {
            throw new DigitalLibraryException(404, "Không tìm thấy tài nguyên của sách.");
        }
        return src;
    }

    @Transactional(readOnly = true)
    public DigitalLibraryContentProxy.GdlBookEpubSpec resolveBookForEpub(String postIdRaw) {
        int postId = parsePostIdOr404Book(postIdRaw);
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT post_id, h5p_id, title, source_url, epub_url, license, license_url, license_slug,
                       credits_json::text AS credits_str, pages_json::text AS pages_str
                FROM lib_books WHERE post_id=? AND published=TRUE AND deleted_at IS NULL
                """, postId);
        if (rows.isEmpty()) {
            throw new DigitalLibraryException(404, "Không tìm thấy sách.");
        }
        Map<String, Object> row = rows.getFirst();
        String slug = (String) row.get("license_slug");
        if (slug == null || slug.isBlank()) {
            throw new DigitalLibraryException(409, "Nguồn chưa xác định giấy phép để xuất tài liệu.");
        }
        return new DigitalLibraryContentProxy.GdlBookEpubSpec(
                ((Number) row.get("post_id")).intValue(),
                ((Number) row.get("h5p_id")).intValue(),
                Objects.toString(row.get("title"), ""),
                Objects.toString(row.get("source_url"), ""),
                Objects.toString(row.get("epub_url"), ""),
                Objects.toString(row.get("license"), ""),
                Objects.toString(row.get("license_url"), ""),
                slug,
                parseJsonList(Objects.toString(row.get("credits_str"), "[]")),
                parseJsonList(Objects.toString(row.get("pages_str"), "[]"))
        );
    }

    @Transactional(readOnly = true)
    public Map<String, Object> textbooksCatalog(String gradeRaw, String collectionRaw) {
        String gStr = (gradeRaw == null || gradeRaw.isEmpty()) ? "10" : gradeRaw;
        if (!Set.of("10", "11", "12").contains(gStr)) {
            throw new DigitalLibraryException(400, "Chọn lớp 10, 11 hoặc 12.");
        }
        String col = (collectionRaw == null || collectionRaw.isEmpty()) ? "thong-nhat" : collectionRaw;
        if (!Set.of("thong-nhat", "khac").contains(col)) {
            throw new DigitalLibraryException(400, "Chọn lớp 10, 11 hoặc 12 và bộ sách hợp lệ.");
        }
        int grade = Integer.parseInt(gStr);
        List<Map<String, Object>> books = jdbc.query("""
                SELECT * FROM lib_textbooks
                WHERE grade = ? AND series = ?
                ORDER BY ordinal ASC, id ASC
                """, (rs, i) -> mapTextbookRow(rs), (short) grade, col);

        String prefix = "/tap-huan" + ("khac".equals(col) ? "/cac-bo-sach-khac" : "");
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("books", books);
        out.put("grade", grade);
        out.put("collection", col);
        out.put("checkedAt", Instant.now().getEpochSecond());
        out.put("source", "https://taphuan.nxbgd.vn" + prefix + "?grade=" + grade);
        out.put("cached", false);
        out.put("delivery", "metadata-and-page-images-on-demand");
        return out;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> textbookDetail(String bookId) {
        Map<String, Object> tb = findTextbookMap(bookId);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("book", tb);
        return out;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> textbookContent(String bookId) {
        if (bookId == null || !DIGITS_1_14.matcher(bookId).matches()) {
            throw new DigitalLibraryException(400, "Mã sách chưa hợp lệ.");
        }
        List<Map<String, Object>> rows = jdbc.queryForList("SELECT * FROM lib_textbooks WHERE id = ?", bookId);
        if (rows.isEmpty()) {
            throw new DigitalLibraryException(404, "Không tìm thấy sách giáo khoa trong danh mục.");
        }
        Map<String, Object> row = rows.getFirst();
        Map<String, Object> bookMap = mapTextbookMapRow(row);

        Object pagesJsonObj = row.get("pages_json");
        if (pagesJsonObj != null) {
            List<String> pages = parseStringList(String.valueOf(pagesJsonObj));
            if (!pages.isEmpty()) {
                Map<String, Object> out = new LinkedHashMap<>();
                out.put("book", bookMap);
                out.put("pages", pages);
                out.put("count", pages.size());
                out.put("source", Objects.toString(row.get("reader_source_url"), String.valueOf(row.get("source_url"))));
                out.put("checkedAt", Instant.now().getEpochSecond());
                out.put("usage", "Sử dụng miễn phí cho giảng dạy, học tập; không sử dụng cho mục đích kinh doanh.");
                out.put("cached", false);
                return out;
            }
        }

        Instant now = Instant.now();
        CachedTextbookReader mem = textbookReaderCache.get(bookId);
        if (mem != null && mem.expiresAt().isAfter(now)) {
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("book", bookMap);
            out.put("pages", mem.pages());
            out.put("count", mem.pages().size());
            out.put("source", mem.readerSourceUrl());
            out.put("checkedAt", mem.checkedAt());
            out.put("usage", "Sử dụng miễn phí cho giảng dạy, học tập; không sử dụng cho mục đích kinh doanh.");
            out.put("cached", false);
            return out;
        }

        String sourcePath = Objects.toString(row.get("external_ref"), "");
        DigitalLibraryContentProxy.TextbookReaderPayload live = proxy.fetchTextbookPagesFromNxb(sourcePath);
        long checkedAt = now.getEpochSecond();
        if (textbookReaderCache.size() >= 64) {
            textbookReaderCache.clear();
        }
        textbookReaderCache.put(bookId, new CachedTextbookReader(
                live.pages(), live.readerSourceUrl(), checkedAt, now.plusSeconds(1800)));

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("book", bookMap);
        out.put("pages", live.pages());
        out.put("count", live.pages().size());
        out.put("source", live.readerSourceUrl());
        out.put("checkedAt", checkedAt);
        out.put("usage", "Sử dụng miễn phí cho giảng dạy, học tập; không sử dụng cho mục đích kinh doanh.");
        out.put("cached", false);
        return out;
    }

    @Transactional(readOnly = true)
    public String resolveTextbookCoverUrl(String bookId) {
        Map<String, Object> tb = findTextbookMap(bookId);
        String cover = Objects.toString(tb.get("cover"), "");
        if (cover.isBlank()) {
            throw new DigitalLibraryException(404, "Không tìm thấy ảnh bìa sách giáo khoa.");
        }
        return cover;
    }

    @Transactional(readOnly = true)
    public String resolveTextbookPageUrl(String bookId, int pageIndex) {
        Map<String, Object> content = textbookContent(bookId);
        @SuppressWarnings("unchecked")
        List<String> pages = (List<String>) content.getOrDefault("pages", List.of());
        if (pageIndex < 0 || pageIndex >= pages.size()) {
            throw new DigitalLibraryException(404, "Không tìm thấy trang sách giáo khoa.");
        }
        return pages.get(pageIndex);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> resourcesCatalog() {
        List<Map<String, Object>> books = jdbc.query("""
                SELECT * FROM lib_resources ORDER BY ordinal ASC, slug ASC
                """, (rs, i) -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", rs.getString("slug"));
            m.put("title", rs.getString("title"));
            m.put("originalTitle", rs.getString("original_title"));
            m.put("subject", rs.getString("subject"));
            m.put("description", rs.getString("summary"));
            m.put("language", rs.getString("language"));
            m.put("source", rs.getString("source_url"));
            m.put("publisher", rs.getString("publisher"));
            m.put("licenseName", rs.getString("license"));
            m.put("licenseUrl", rs.getString("license_url"));
            m.put("pdf", rs.getString("pdf_url"));
            m.put("updated", rs.getString("updated_text"));
            m.put("authors", parseStringList(rs.getString("authors_json")));
            m.put("cover", rs.getString("cover_url"));
            m.put("onlineReader", rs.getString("online_reader"));
            if (rs.getObject("metadata_checked_at") != null) {
                m.put("metadataCheckedAt", rs.getDouble("metadata_checked_at"));
            }
            return m;
        });
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("books", books);
        out.put("delivery", "on-demand-streaming");
        return out;
    }

    @Transactional(readOnly = true)
    public String resolveResourceCoverUrl(String slug) {
        if (slug == null || !SLUG_PATTERN.matcher(slug).matches()) {
            throw new DigitalLibraryException(404, "Không tìm thấy học liệu.");
        }
        List<String> rows = jdbc.queryForList("SELECT cover_url FROM lib_resources WHERE slug=?", String.class, slug);
        if (rows.isEmpty() || rows.getFirst() == null || rows.getFirst().isBlank()) {
            throw new DigitalLibraryException(404, "Không tìm thấy học liệu.");
        }
        return rows.getFirst();
    }

    @Transactional(readOnly = true)
    public String resolveResourcePdfUrl(String slug) {
        if (slug == null || !SLUG_PATTERN.matcher(slug).matches()) {
            throw new DigitalLibraryException(404, "Không tìm thấy học liệu.");
        }
        List<String> rows = jdbc.queryForList("SELECT pdf_url FROM lib_resources WHERE slug=?", String.class, slug);
        if (rows.isEmpty() || rows.getFirst() == null || rows.getFirst().isBlank()) {
            throw new DigitalLibraryException(404, "Không tìm thấy học liệu.");
        }
        return rows.getFirst();
    }

    @Transactional(readOnly = true)
    public String resolveNewsPhotoUrl(String newsId) {
        if (newsId == null || !newsId.matches("^[a-f0-9]{16}$")) {
            throw new DigitalLibraryException(404, "Không tìm thấy ảnh bài viết.");
        }
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> items = (List<Map<String, Object>>) libraryNews().getOrDefault("items", List.of());
        for (Map<String, Object> item : items) {
            if (newsId.equals(item.get("id"))) {
                String photo = Objects.toString(item.get("photo"), "");
                if (!photo.isBlank()) {
                    return photo;
                }
                break;
            }
        }
        throw new DigitalLibraryException(404, "Nguồn bài viết chưa cung cấp ảnh.");
    }

    @Transactional(readOnly = true)
    public Map<String, Object> libraryNews() {
        List<Map<String, Object>> items = new ArrayList<>();
        List<String> failures = new ArrayList<>();
        long checkedAt = 0L;

        List<Map<String, Object>> sourceRows = jdbc.queryForList("""
                SELECT key, name, last_status, extract(epoch FROM last_checked_at)::bigint AS checked_epoch
                FROM news_sources
                WHERE key IN ('libMinistry', 'libSchool', 'libTruongChinh')
                """);
        for (Map<String, Object> sr : sourceRows) {
            String key = (String) sr.get("key");
            Number epochNum = (Number) sr.get("checked_epoch");
            if (epochNum != null) {
                checkedAt = Math.max(checkedAt, epochNum.longValue());
                if ("FAILED".equals(sr.get("last_status"))) {
                    failures.add(String.valueOf(sr.get("name")));
                }
            }
            List<String> payloads = jdbc.queryForList("""
                    SELECT payload::text FROM news_source_feed_items
                    WHERE source_key = ? AND mode = 'default'
                    ORDER BY ordinal ASC
                    """, String.class, key);
            for (String p : payloads) {
                items.add(parseJsonMap(p));
            }
        }

        if (items.isEmpty()) {
            Path dataDir = importer.resolveDataDir();
            if (dataDir != null && Files.isRegularFile(dataDir.resolve("thpt-news.json"))) {
                try {
                    JsonNode fallback = json.readTree(Files.readString(dataDir.resolve("thpt-news.json"), StandardCharsets.UTF_8));
                    Map<String, Object> map = rewriteNewsImageUrls(json.convertValue(fallback, new TypeReference<>() {}));
                    // Tệp dự phòng (định dạng bản Python) có thể thiếu homeItems: lấy items rồi tính tiếp như dữ liệu DB.
                    if (map.get("items") instanceof List<?> list) {
                        for (Object o : list) {
                            if (o instanceof Map<?, ?> m) {
                                items.add(json.convertValue(m, new TypeReference<Map<String, Object>>() {}));
                            }
                        }
                    }
                    if (map.get("checkedAt") instanceof Number n) {
                        checkedAt = Math.max(checkedAt, n.longValue());
                    }
                    if (map.get("failures") instanceof List<?> f) {
                        for (Object o : f) {
                            failures.add(String.valueOf(o));
                        }
                    }
                } catch (Exception ignored) {
                }
            }
        }

        items.sort(Comparator.comparingDouble((Map<String, Object> m) -> newsTimestamp(m)).reversed());
        if (items.size() > 80) {
            items = new ArrayList<>(items.subList(0, 80));
        }

        // homeItems: up to 2 per source in order, topped up to 8, sorted by timestamp desc
        List<Map<String, Object>> home = new ArrayList<>();
        Set<String> chosenIds = new LinkedHashSet<>();
        for (String originPrefix : List.of("https://vqa.moet.gov.vn", "https://thptphanvanhon.hcm.edu.vn", "https://thpttruongchinh.hcm.edu.vn")) {
            int taken = 0;
            for (Map<String, Object> it : items) {
                String origin = String.valueOf(it.getOrDefault("sourceOrigin", ""));
                String id = String.valueOf(it.getOrDefault("id", ""));
                if (origin.startsWith(originPrefix) && chosenIds.add(id)) {
                    home.add(it);
                    if (++taken >= 2) break;
                }
            }
        }
        for (Map<String, Object> it : items) {
            if (home.size() >= 8) break;
            String id = String.valueOf(it.getOrDefault("id", ""));
            if (chosenIds.add(id)) {
                home.add(it);
            }
        }
        home.sort(Comparator.comparingDouble((Map<String, Object> m) -> newsTimestamp(m)).reversed());

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("items", items);
        out.put("homeItems", home);
        out.put("checkedAt", checkedAt > 0 ? checkedAt : Instant.now().getEpochSecond());
        out.put("failures", failures);
        return out;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> status() {
        int books = OptionalCount("SELECT count(*) FROM lib_books WHERE published = TRUE AND deleted_at IS NULL");
        int textbooks = OptionalCount("SELECT count(*) FROM lib_textbooks");
        int resources = OptionalCount("SELECT count(*) FROM lib_resources");
        JsonNode meta = readSettingJson("catalog_meta");
        int capturedRoutes = 0;
        if (meta != null && meta.has("capturedRoutes") && meta.get("capturedRoutes").isInt()) {
            capturedRoutes = meta.get("capturedRoutes").asInt();
        }
        if (capturedRoutes == 0) {
            Path dataDir = importer.resolveDataDir();
            if (dataDir != null && Files.isRegularFile(dataDir.resolve("local-pages.json"))) {
                try {
                    capturedRoutes = json.readTree(Files.readString(dataDir.resolve("local-pages.json"), StandardCharsets.UTF_8)).size();
                } catch (Exception ignored) {
                }
            }
        }

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("catalog_records", books);
        out.put("captured_routes", capturedRoutes);
        out.put("accounts", true);
        out.put("source", "Global Digital Library");
        out.put("textbooks_records", textbooks);
        out.put("resources_records", resources);
        return out;
    }

    public Map<String, Object> chat() {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("answer", CHAT_ANSWER);
        out.put("reply", CHAT_ANSWER);
        out.put("message", CHAT_ANSWER);
        out.put("data", Map.of("answer", CHAT_ANSWER));
        return out;
    }

    public Map<String, Object> sessionView(UserPrincipal viewer) {
        if (viewer == null) {
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("user", null);
            return out;
        }
        boolean isLibrarian = isLibrarianOrPrincipal(viewer);
        Map<String, Object> user = new LinkedHashMap<>();
        user.put("id", viewer.getId());
        user.put("username", viewer.getUsername());
        user.put("fullName", viewer.getFullName());
        user.put("role", isLibrarian ? "admin" : "user");
        return Map.of("user", user);
    }

    // --- School-authenticated Digital Loans & Reading Progress (V33) ---

    @Transactional
    public List<Map<String, Object>> listMyDigitalLoans(UserPrincipal viewer) {
        expirePastDigitalLoans(viewer.getId());
        return jdbc.query("""
                SELECT dl.id, dl.book_id, dl.borrowed_at, dl.due_at, dl.returned_at, dl.status,
                       b.post_id, b.title, b.cover_url, b.page_count,
                       rp.page_index, rp.location, rp.percent, rp.updated_at AS progress_updated_at
                FROM lib_digital_loans dl
                JOIN lib_books b ON b.id = dl.book_id
                LEFT JOIN lib_reading_progress rp ON rp.user_id = dl.user_id AND rp.book_id = dl.book_id
                WHERE dl.user_id = ?
                ORDER BY dl.borrowed_at DESC, dl.id DESC
                """, (rs, i) -> mapDigitalLoan(rs), viewer.getId());
    }

    @Transactional
    public Map<String, Object> borrowDigitalBook(UserPrincipal viewer, Integer postId, Long bookIdInput) {
        Long bookId = resolveLibBookId(postId, bookIdInput);
        expirePastDigitalLoans(viewer.getId());

        List<Long> active = jdbc.queryForList("""
                SELECT id FROM lib_digital_loans WHERE user_id = ? AND book_id = ? AND status = 'ACTIVE'
                """, Long.class, viewer.getId(), bookId);
        long loanId;
        if (!active.isEmpty()) {
            loanId = active.getFirst();
        } else {
            Instant now = Instant.now();
            Instant due = now.plus(14, ChronoUnit.DAYS);
            loanId = jdbc.queryForObject("""
                    INSERT INTO lib_digital_loans (user_id, book_id, borrowed_at, due_at, status)
                    VALUES (?, ?, ?, ?, 'ACTIVE')
                    RETURNING id
                    """, Long.class, viewer.getId(), bookId, Timestamp.from(now), Timestamp.from(due));
            audit.record(viewer.getId().toString(), null, "DIGITAL_LOAN_CREATE", "LIB_DIGITAL_LOAN",
                    Long.toString(loanId), null, null, "{\"bookId\":" + bookId + "}", "SUCCESS");
        }
        return getDigitalLoanById(loanId);
    }

    @Transactional
    public Map<String, Object> returnDigitalLoan(UserPrincipal viewer, long loanId) {
        List<Map<String, Object>> rows = jdbc.queryForList("SELECT * FROM lib_digital_loans WHERE id = ?", loanId);
        if (rows.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "DIGITAL_LOAN_NOT_FOUND", "Không tìm thấy lượt mượn sách số.");
        }
        Map<String, Object> row = rows.getFirst();
        long ownerId = ((Number) row.get("user_id")).longValue();
        if (ownerId != viewer.getId() && !isLibrarianOrPrincipal(viewer)) {
            throw new AppException(HttpStatus.FORBIDDEN, "LIBRARY_FORBIDDEN", "Bạn không có quyền trả lượt mượn của người khác.");
        }
        if ("ACTIVE".equals(row.get("status"))) {
            Instant now = Instant.now();
            Instant due = ((Timestamp) row.get("due_at")).toInstant();
            String nextStatus = !due.isAfter(now) ? "EXPIRED" : "RETURNED";
            Instant closedAt = !due.isAfter(now) ? due : now;
            jdbc.update("UPDATE lib_digital_loans SET status = ?, returned_at = ? WHERE id = ?",
                    nextStatus, Timestamp.from(closedAt), loanId);
        }
        return getDigitalLoanById(loanId);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getReadingProgress(UserPrincipal viewer, String targetKey) {
        Long bookId = resolveBookIdFromKey(targetKey);
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT rp.page_index, rp.location, rp.percent, rp.updated_at, b.post_id
                FROM lib_reading_progress rp
                JOIN lib_books b ON b.id = rp.book_id
                WHERE rp.user_id = ? AND rp.book_id = ?
                """, viewer.getId(), bookId);
        if (rows.isEmpty()) {
            Map<String, Object> empty = new LinkedHashMap<>();
            empty.put("targetKey", targetKey);
            empty.put("pageIndex", 0);
            empty.put("location", "page:1");
            empty.put("percent", 0.0);
            empty.put("updatedAt", null);
            return empty;
        }
        Map<String, Object> r = rows.getFirst();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("targetKey", targetKey);
        out.put("postId", r.get("post_id"));
        out.put("pageIndex", ((Number) r.get("page_index")).intValue());
        out.put("location", r.get("location"));
        out.put("percent", ((BigDecimal) r.get("percent")).doubleValue());
        out.put("updatedAt", ((Timestamp) r.get("updated_at")).toInstant().toString());
        return out;
    }

    @Transactional
    public Map<String, Object> saveReadingProgress(
            UserPrincipal viewer, String targetKey, Integer pageIndex, Integer totalPages, String location, Double percentInput) {
        Map<String, Object> bookRow = resolveBookRowFromKey(targetKey);
        long bookId = ((Number) bookRow.get("id")).longValue();
        int dbPageCount = ((Number) bookRow.get("page_count")).intValue();
        int effectiveTotal = (totalPages != null && totalPages > 0) ? totalPages : Math.max(1, dbPageCount);

        int idx = pageIndex == null ? 0 : pageIndex;
        if (idx < 0 || (dbPageCount > 0 && idx >= dbPageCount)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_PAGE_INDEX", "Số trang đọc không hợp lệ.");
        }
        String loc = (location != null && !location.isBlank()) ? location.trim() : ("page:" + (idx + 1));
        double pct = percentInput != null
                ? Math.max(0.0, Math.min(100.0, percentInput))
                : Math.min(100.0, ((idx + 1) * 100.0) / effectiveTotal);
        BigDecimal pctDec = BigDecimal.valueOf(pct).setScale(2, RoundingMode.HALF_UP);

        jdbc.update("""
                INSERT INTO lib_reading_progress (user_id, book_id, page_index, location, percent, updated_at)
                VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                ON CONFLICT (user_id, book_id) DO UPDATE SET
                    page_index = EXCLUDED.page_index,
                    location = EXCLUDED.location,
                    percent = EXCLUDED.percent,
                    updated_at = CURRENT_TIMESTAMP
                """, viewer.getId(), bookId, idx, loc, pctDec);

        return getReadingProgress(viewer, targetKey);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getSettings() {
        Map<String, Object> out = new LinkedHashMap<>();
        jdbc.query("SELECT key, value_json::text FROM lib_settings WHERE key IN ('contact', 'opening_hours')", rs -> {
            out.put(rs.getString("key"), parseJsonMap(rs.getString("value_json")));
        });
        return out;
    }

    @Transactional
    public Map<String, Object> updateSettings(UserPrincipal viewer, Map<String, Object> body) {
        if (!isLibrarianOrPrincipal(viewer)) {
            throw new AppException(HttpStatus.FORBIDDEN, "LIBRARY_FORBIDDEN", "Chỉ Thủ thư hoặc Ban Giám hiệu mới được cập nhật cấu hình thư viện.");
        }
        if (body.containsKey("contact") && body.get("contact") instanceof Map<?, ?> rawContact) {
            Map<String, String> validated = validateContact(rawContact);
            saveSetting("contact", validated, viewer.getId());
        } else if (body.containsKey("address") || body.containsKey("website")) {
            Map<String, String> validated = validateContact(body);
            saveSetting("contact", validated, viewer.getId());
        }
        if (body.containsKey("opening_hours") && body.get("opening_hours") instanceof Map<?, ?> hours) {
            saveSetting("opening_hours", hours, viewer.getId());
        }
        audit.record(viewer.getId().toString(), null, "LIBRARY_SETTINGS_UPDATE", "LIB_SETTINGS", "contact", null, null, null, "SUCCESS");
        return getSettings();
    }

    public boolean isLibrarianOrPrincipal(UserPrincipal viewer) {
        return viewer != null && (academic.global(viewer, "thu_thu", "principal")
                || academic.role(viewer, "hieu_truong", "pho_hieu_truong", "principal", "thu_thu"));
    }

    private void saveSetting(String key, Object val, Long userId) {
        try {
            jdbc.update("""
                    INSERT INTO lib_settings (key, value_json, updated_by, updated_at)
                    VALUES (?, ?::jsonb, ?, CURRENT_TIMESTAMP)
                    ON CONFLICT (key) DO UPDATE SET
                        value_json = EXCLUDED.value_json,
                        updated_by = EXCLUDED.updated_by,
                        updated_at = CURRENT_TIMESTAMP
                    """, key, json.writeValueAsString(val), userId);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private Map<String, String> validateContact(Map<?, ?> raw) {
        Map<String, Integer> limits = Map.of(
                "address", 350, "phone", 45, "email", 160, "website", 250,
                "contactUrl", 250, "source", 350, "sourceTitle", 160
        );
        Map<String, String> out = new LinkedHashMap<>();
        for (var entry : limits.entrySet()) {
            Object v = raw.get(entry.getKey());
            String s = v == null ? "" : String.valueOf(v).strip();
            if (s.length() > entry.getValue()) s = s.substring(0, entry.getValue());
            out.put(entry.getKey(), s);
        }
        if (!out.get("email").isEmpty() && !EMAIL_PATTERN.matcher(out.get("email")).matches()) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_EMAIL", "Email chưa hợp lệ.");
        }
        if (!out.get("phone").isEmpty() && !PHONE_PATTERN.matcher(out.get("phone")).matches()) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_PHONE", "Số điện thoại chưa hợp lệ.");
        }
        for (String k : List.of("website", "contactUrl", "source")) {
            String u = out.get(k);
            if (!u.isEmpty()) {
                try {
                    URI uri = URI.create(u);
                    if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null || uri.getUserInfo() != null) {
                        throw new IllegalArgumentException();
                    }
                } catch (Exception e) {
                    throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_HTTPS_URL", "Liên kết cần dùng HTTPS hợp lệ.");
                }
            }
        }
        return out;
    }

    private void expirePastDigitalLoans(long userId) {
        jdbc.update("""
                UPDATE lib_digital_loans
                SET status = 'EXPIRED', returned_at = due_at
                WHERE user_id = ? AND status = 'ACTIVE' AND due_at <= CURRENT_TIMESTAMP
                """, userId);
    }

    private Long resolveLibBookId(Integer postId, Long bookIdInput) {
        if (postId != null) {
            List<Long> ids = jdbc.queryForList("SELECT id FROM lib_books WHERE post_id=? AND published=TRUE AND deleted_at IS NULL",
                    Long.class, postId);
            if (ids.isEmpty()) {
                throw new AppException(HttpStatus.NOT_FOUND, "BOOK_NOT_FOUND", "Không tìm thấy sách số.");
            }
            return ids.getFirst();
        }
        if (bookIdInput != null) {
            List<Long> ids = jdbc.queryForList("SELECT id FROM lib_books WHERE id=? AND published=TRUE AND deleted_at IS NULL",
                    Long.class, bookIdInput);
            if (ids.isEmpty()) {
                throw new AppException(HttpStatus.NOT_FOUND, "BOOK_NOT_FOUND", "Không tìm thấy sách số.");
            }
            return ids.getFirst();
        }
        throw new AppException(HttpStatus.BAD_REQUEST, "BOOK_ID_REQUIRED", "Cần truyền postId hoặc bookId.");
    }

    private Long resolveBookIdFromKey(String targetKey) {
        return ((Number) resolveBookRowFromKey(targetKey).get("id")).longValue();
    }

    private Map<String, Object> resolveBookRowFromKey(String targetKey) {
        String clean = targetKey == null ? "" : targetKey.strip();
        if (clean.startsWith("gdl:")) {
            clean = clean.substring(4);
        }
        if (!clean.matches("^\\d{1,10}$")) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_BOOK_KEY", "Mã sách đọc không hợp lệ.");
        }
        int num = Integer.parseInt(clean);
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT id, post_id, page_count FROM lib_books
                WHERE (post_id = ? OR id = ?) AND published = TRUE AND deleted_at IS NULL
                ORDER BY (post_id = ?) DESC LIMIT 1
                """, num, (long) num, num);
        if (rows.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "BOOK_NOT_FOUND", "Không tìm thấy sách số.");
        }
        return rows.getFirst();
    }

    private Map<String, Object> getDigitalLoanById(long loanId) {
        List<Map<String, Object>> list = jdbc.query("""
                SELECT dl.id, dl.book_id, dl.borrowed_at, dl.due_at, dl.returned_at, dl.status,
                       b.post_id, b.title, b.cover_url, b.page_count,
                       rp.page_index, rp.location, rp.percent, rp.updated_at AS progress_updated_at
                FROM lib_digital_loans dl
                JOIN lib_books b ON b.id = dl.book_id
                LEFT JOIN lib_reading_progress rp ON rp.user_id = dl.user_id AND rp.book_id = dl.book_id
                WHERE dl.id = ?
                """, (rs, i) -> mapDigitalLoan(rs), loanId);
        return list.getFirst();
    }

    private Map<String, Object> mapDigitalLoan(java.sql.ResultSet rs) throws java.sql.SQLException {
        int postId = rs.getInt("post_id");
        Timestamp retTs = rs.getTimestamp("returned_at");
        Timestamp progTs = rs.getTimestamp("progress_updated_at");
        int pageIdx = rs.getObject("page_index") == null ? 0 : rs.getInt("page_index");
        String loc = rs.getString("location") != null ? rs.getString("location") : "page:1";
        double pct = rs.getBigDecimal("percent") == null ? 0.0 : rs.getBigDecimal("percent").doubleValue();

        Map<String, Object> prog = new LinkedHashMap<>();
        prog.put("targetKey", Integer.toString(postId));
        prog.put("pageIndex", pageIdx);
        prog.put("location", loc);
        prog.put("percent", pct);
        prog.put("updatedAt", progTs == null ? null : progTs.toInstant().toString());

        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", rs.getLong("id"));
        m.put("bookId", rs.getLong("book_id"));
        m.put("postId", postId);
        m.put("title", rs.getString("title"));
        m.put("coverUrl", "/api/v1/library/library/books/" + postId + "/cover");
        m.put("cover", rs.getString("cover_url"));
        m.put("page", pageIdx);
        m.put("borrowedAt", rs.getTimestamp("borrowed_at").toInstant().toString());
        m.put("dueAt", rs.getTimestamp("due_at").toInstant().toString());
        m.put("returnedAt", retTs == null ? null : retTs.toInstant().toString());
        m.put("status", rs.getString("status"));
        m.put("progress", prog);
        return m;
    }

    private CachedSearch remoteSearch(String phrase) {
        Instant now = Instant.now();
        CachedSearch hit = searchCache.get(phrase);
        if (hit != null && hit.expiresAt().isAfter(now)) {
            return hit;
        }
        if (!remoteSearchEnabled) {
            return new CachedSearch(List.of(), false, now.plusSeconds(60));
        }
        try {
            List<Integer> ids = proxy.fetchRemoteGdlSearchIds(phrase);
            CachedSearch fresh = new CachedSearch(ids, true, now.plusSeconds(300));
            if (searchCache.size() >= 64) {
                searchCache.clear();
            }
            searchCache.put(phrase, fresh);
            return fresh;
        } catch (Exception ex) {
            List<Integer> fallback = hit != null ? hit.ids() : List.of();
            CachedSearch stale = new CachedSearch(fallback, false, now.plusSeconds(45));
            searchCache.put(phrase, stale);
            return stale;
        }
    }

    private List<Map<String, Object>> loadAllOpenBooks() {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT * FROM lib_books
                WHERE source = 'GDL' AND published = TRUE AND deleted_at IS NULL
                ORDER BY ordinal ASC, id ASC
                """);
        return rows.stream().map(this::toOpenBookMap).toList();
    }

    private Map<String, Object> toOpenBookMap(Map<String, Object> row) {
        Map<String, Object> b = new LinkedHashMap<>();
        b.put("postId", ((Number) row.get("post_id")).intValue());
        b.put("h5pId", ((Number) row.get("h5p_id")).intValue());
        b.put("bookId", row.get("book_code"));
        b.put("title", row.get("title"));
        b.put("description", row.get("summary"));
        b.put("cover", row.get("cover_url"));
        b.put("source", row.get("source_url"));
        b.put("level", row.get("level"));
        b.put("publisher", row.get("publisher"));
        b.put("language", row.get("language"));
        b.put("readerType", row.get("reader_type"));
        b.put("licenseName", row.get("license"));
        b.put("licenseUrl", row.get("license_url"));
        b.put("licenseSlug", row.get("license_slug"));
        b.put("licenseSource", row.get("license_source"));
        b.put("updated", row.get("updated_text"));
        b.put("credits", parseJsonList(String.valueOf(row.get("credits_json"))));
        b.put("epub", row.get("epub_url"));
        return b;
    }

    private Map<String, Object> findTextbookMap(String bookId) {
        if (bookId == null || !DIGITS_1_14.matcher(bookId).matches()) {
            throw new DigitalLibraryException(400, "Mã sách chưa hợp lệ.");
        }
        List<Map<String, Object>> list = jdbc.query("SELECT * FROM lib_textbooks WHERE id = ?",
                (rs, i) -> mapTextbookRow(rs), bookId);
        if (list.isEmpty()) {
            throw new DigitalLibraryException(404, "Không tìm thấy sách giáo khoa trong danh mục.");
        }
        return list.getFirst();
    }

    private static Map<String, Object> mapTextbookRow(java.sql.ResultSet rs) throws java.sql.SQLException {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", rs.getString("id"));
        m.put("title", rs.getString("title"));
        m.put("grade", rs.getInt("grade"));
        m.put("subject", rs.getString("subject_label"));
        m.put("cover", rs.getString("cover_url"));
        m.put("coverSource", rs.getString("cover_source"));
        m.put("source", rs.getString("source_url"));
        m.put("sourcePath", rs.getString("external_ref"));
        m.put("publisher", rs.getString("publisher"));
        m.put("language", rs.getString("language"));
        m.put("collection", rs.getString("series"));
        m.put("collectionName", rs.getString("collection_name"));
        return m;
    }

    private static Map<String, Object> mapTextbookMapRow(Map<String, Object> row) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", row.get("id"));
        m.put("title", row.get("title"));
        m.put("grade", ((Number) row.get("grade")).intValue());
        m.put("subject", row.get("subject_label"));
        m.put("cover", row.get("cover_url"));
        m.put("coverSource", row.get("cover_source"));
        m.put("source", row.get("source_url"));
        m.put("sourcePath", row.get("external_ref"));
        m.put("publisher", row.get("publisher"));
        m.put("language", row.get("language"));
        m.put("collection", row.get("series"));
        m.put("collectionName", row.get("collection_name"));
        return m;
    }

    /** timestamp có thể là số (dữ liệu DB) hoặc chuỗi "1794750220.0" (tệp dự phòng bản Python). */
    private static double newsTimestamp(Map<String, Object> m) {
        Object t = m.get("timestamp");
        if (t instanceof Number n) return n.doubleValue();
        if (t instanceof String str) {
            try { return Double.parseDouble(str.trim()); } catch (NumberFormatException ignored) { return 0.0; }
        }
        return 0.0;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> rewriteNewsImageUrls(Map<String, Object> map) {
        return map;
    }

    private JsonNode readSettingJson(String key) {
        List<String> rows = jdbc.queryForList("SELECT value_json::text FROM lib_settings WHERE key=?", String.class, key);
        if (rows.isEmpty()) return null;
        try {
            return json.readTree(rows.getFirst());
        } catch (Exception e) {
            return null;
        }
    }

    private List<Map<String, Object>> parseJsonList(String raw) {
        try {
            return json.readValue(raw, new TypeReference<>() {});
        } catch (Exception e) {
            return List.of();
        }
    }

    private List<String> parseStringList(String raw) {
        try {
            return json.readValue(raw, new TypeReference<>() {});
        } catch (Exception e) {
            return List.of();
        }
    }

    private Map<String, Object> parseJsonMap(String raw) {
        try {
            return json.readValue(raw, new TypeReference<>() {});
        } catch (Exception e) {
            return Map.of();
        }
    }

    private int OptionalCount(String sql) {
        Integer c = jdbc.queryForObject(sql, Integer.class);
        return c == null ? 0 : c;
    }

    private static int parsePostIdOr404Function(String raw) {
        if (raw == null || !DIGITS_1_10.matcher(raw).matches()) {
            throw new DigitalLibraryException(404, "Không tìm thấy chức năng.");
        }
        long val = Long.parseLong(raw);
        if (val <= 0 || val > Integer.MAX_VALUE) {
            throw new DigitalLibraryException(404, "Không tìm thấy sách.");
        }
        return (int) val;
    }

    private static int parsePostIdOr404Book(String raw) {
        if (raw == null || !DIGITS_1_10.matcher(raw).matches()) {
            throw new DigitalLibraryException(404, "Không tìm thấy sách.");
        }
        long val = Long.parseLong(raw);
        if (val <= 0 || val > Integer.MAX_VALUE) {
            throw new DigitalLibraryException(404, "Không tìm thấy sách.");
        }
        return (int) val;
    }

    public static String foldVietnamese(String value) {
        if (value == null || value.isEmpty()) return "";
        String lower = value.toLowerCase(Locale.ROOT).replace("đ", "d");
        String norm = Normalizer.normalize(lower, Normalizer.Form.NFD);
        return norm.replaceAll("\\p{Mn}+", "");
    }
}
