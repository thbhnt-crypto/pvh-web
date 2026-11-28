package vn.edu.thptphanvanhon.backend.modules.library;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Slf4j
@Component
@RequiredArgsConstructor
public class DigitalLibraryCatalogImporter implements ApplicationRunner {

    private static final Map<String, String> SUBJECT_MAP = Map.ofEntries(
            Map.entry("Toán", "TOAN"),
            Map.entry("Ngữ văn", "VAN"),
            Map.entry("Tiếng Anh", "ANH"),
            Map.entry("Vật lí", "LY"),
            Map.entry("Hóa học", "HOA"),
            Map.entry("Sinh học", "SINH"),
            Map.entry("Lịch sử", "SU"),
            Map.entry("Địa lí", "DIA"),
            Map.entry("Giáo dục Kinh tế và Pháp luật", "GDCD"),
            Map.entry("Tin học", "TIN_HOC"),
            Map.entry("Công nghệ", "CONG_NGHE"),
            Map.entry("Giáo dục thể chất", "THE_DUC"),
            Map.entry("Giáo dục Quốc phòng", "QPAN"),
            Map.entry("Âm nhạc", "AM_NHAC"),
            Map.entry("Mĩ thuật", "MI_THUAT"),
            Map.entry("Hoạt động trải nghiệm", "HDTN_HN")
    );

    private final JdbcTemplate jdbc;
    private final ObjectMapper json;

    @Value("${app.library.data-dir:../phan-van-hon-local/thu-vien-so/data}")
    private String configuredDataDir;

    @Value("${app.library.auto-import-on-startup:true}")
    private boolean autoImportOnStartup;

    public record ImportCounts(int books, int textbooks, int textbooksThongNhat, int textbooksKhac, int resources, int capturedRoutes) {
    }

    @Override
    public void run(ApplicationArguments args) {
        if (!autoImportOnStartup) {
            return;
        }
        try {
            Integer existing = jdbc.queryForObject("SELECT count(*) FROM lib_books WHERE deleted_at IS NULL", Integer.class);
            if (existing != null && existing >= 190) {
                return;
            }
            Path dataDir = resolveDataDir();
            if (dataDir != null) {
                ImportCounts counts = importFromDirectory(dataDir);
                log.info("Imported digital library V33 data: books={}, textbooks={}, resources={}",
                        counts.books(), counts.textbooks(), counts.resources());
            }
        } catch (Exception ex) {
            log.warn("Auto-import digital library skipped: {}", ex.getMessage());
        }
    }

    public Path resolveDataDir() {
        List<Path> candidates = List.of(
                Path.of(configuredDataDir),
                Path.of("phan-van-hon-local/thu-vien-so/data"),
                Path.of("../phan-van-hon-local/thu-vien-so/data")
        );
        for (Path p : candidates) {
            Path abs = p.toAbsolutePath().normalize();
            if (Files.isRegularFile(abs.resolve("open-books.json"))) {
                return abs;
            }
        }
        return null;
    }

    @Transactional
    public ImportCounts importDefaultDataDir() {
        Path dir = resolveDataDir();
        if (dir == null) {
            throw new IllegalStateException("Không tìm thấy thư mục dữ liệu thư viện số phan-van-hon-local/thu-vien-so/data.");
        }
        return importFromDirectory(dir);
    }

    @Transactional
    public ImportCounts importFromDirectory(Path dataDir) {
        try {
            JsonNode openBooksRoot = json.readTree(Files.readString(dataDir.resolve("open-books.json"), StandardCharsets.UTF_8));
            String fetchedAt = text(openBooksRoot, "fetchedAt", "2026-11-27T15:34:33Z");
            JsonNode booksArr = openBooksRoot.path("books");
            JsonNode readersObj = openBooksRoot.path("readers");

            Set<String> categoriesSeen = new LinkedHashSet<>();
            Set<String> validSubjects = new LinkedHashSet<>(jdbc.queryForList("SELECT id FROM subjects", String.class));

            int idx = 0;
            for (JsonNode b : booksArr) {
                int postId = b.get("postId").asInt();
                int h5pId = b.get("h5pId").asInt();
                JsonNode reader = readersObj.path(Integer.toString(postId));
                JsonNode credits = reader.has("credits") ? reader.get("credits") : b.path("credits");
                JsonNode pages = reader.path("pages");

                List<String> authors = new ArrayList<>();
                List<String> illustrators = new ArrayList<>();
                if (credits.isArray()) {
                    for (JsonNode c : credits) {
                        String role = text(c, "role", "").toLowerCase();
                        String name = text(c, "name", "");
                        if (name.isEmpty()) continue;
                        if ("author".equals(role)) authors.add(name);
                        else if (role.contains("illustrator")) illustrators.add(name);
                    }
                }
                boolean hasAudio = false;
                if (pages.isArray()) {
                    outer:
                    for (JsonNode pg : pages) {
                        for (JsonNode blk : pg.path("blocks")) {
                            if ("audio".equals(text(blk, "type", ""))) {
                                hasAudio = true;
                                break outer;
                            }
                        }
                    }
                }
                String level = text(b, "level", "").trim();
                String catName = level.isEmpty() ? "Sách tiếng Việt" : level;
                categoriesSeen.add(catName);

                String creditsStr = json.writeValueAsString(credits.isArray() ? credits : List.of());
                String pagesStr = json.writeValueAsString(pages.isArray() ? pages : List.of());
                String publisher = text(b, "publisher", "");
                String readerPublisher = text(reader, "publisher", publisher);

                jdbc.update("""
                        INSERT INTO lib_books (
                            source, external_id, post_id, h5p_id, book_code, ordinal, title, authors, illustrators,
                            language, level, categories, summary, publisher, reader_publisher, reader_type,
                            license, license_url, license_slug, license_source, license_evidence, updated_text,
                            source_url, cover_url, epub_url, has_epub, has_audio, page_count, credits_json, pages_json, published, deleted_at
                        ) VALUES (
                            'GDL', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE, ?, ?, ?::jsonb, ?::jsonb, TRUE, NULL
                        )
                        ON CONFLICT (source, external_id) DO UPDATE SET
                            post_id = EXCLUDED.post_id, h5p_id = EXCLUDED.h5p_id, book_code = EXCLUDED.book_code,
                            ordinal = EXCLUDED.ordinal, title = EXCLUDED.title, authors = EXCLUDED.authors,
                            illustrators = EXCLUDED.illustrators, language = EXCLUDED.language, level = EXCLUDED.level,
                            categories = EXCLUDED.categories, summary = EXCLUDED.summary, publisher = EXCLUDED.publisher,
                            reader_publisher = EXCLUDED.reader_publisher, reader_type = EXCLUDED.reader_type,
                            license = EXCLUDED.license, license_url = EXCLUDED.license_url, license_slug = EXCLUDED.license_slug,
                            license_source = EXCLUDED.license_source, license_evidence = EXCLUDED.license_evidence,
                            updated_text = EXCLUDED.updated_text, source_url = EXCLUDED.source_url,
                            cover_url = EXCLUDED.cover_url, epub_url = EXCLUDED.epub_url, has_epub = TRUE,
                            has_audio = EXCLUDED.has_audio, page_count = EXCLUDED.page_count,
                            credits_json = EXCLUDED.credits_json, pages_json = EXCLUDED.pages_json,
                            published = TRUE, deleted_at = NULL
                        """,
                        Integer.toString(postId), postId, h5pId,
                        text(b, "bookId", "gdl-" + postId), idx++,
                        text(b, "title", ""),
                        authors.isEmpty() ? null : String.join(", ", authors),
                        illustrators.isEmpty() ? null : String.join(", ", illustrators),
                        text(b, "language", "vi"), level, catName,
                        text(b, "description", ""), publisher, readerPublisher,
                        text(b, "readerType", ""),
                        text(b, "licenseName", ""), text(b, "licenseUrl", ""),
                        text(b, "licenseSlug", ""), text(b, "licenseSource", ""),
                        text(reader, "licenseEvidence", ""), text(b, "updated", ""),
                        text(b, "source", ""), text(b, "cover", ""), text(b, "epub", ""),
                        hasAudio, pages.isArray() ? pages.size() : 0, creditsStr, pagesStr
                );
            }

            int catIdx = 0;
            for (String cName : categoriesSeen) {
                jdbc.update("""
                        INSERT INTO lib_categories (id, name, ordinal) VALUES (?, ?, ?)
                        ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, ordinal = EXCLUDED.ordinal
                        """, String.format("CAT_%02d", catIdx + 1), cName, catIdx);
                catIdx++;
            }

            Path tbDir = dataDir.resolve("textbook-metadata");
            for (int grade : List.of(10, 11, 12)) {
                for (String col : List.of("thong-nhat", "khac")) {
                    Path f = tbDir.resolve(grade + "-" + col + ".json");
                    JsonNode root = json.readTree(Files.readString(f, StandardCharsets.UTF_8));
                    int ord = 0;
                    for (JsonNode item : root.path("books")) {
                        String tbId = text(item, "id", "");
                        String subjLabel = text(item, "subject", "Môn học khác");
                        String mappedSubj = SUBJECT_MAP.get(subjLabel);
                        if (mappedSubj != null && !validSubjects.contains(mappedSubj)) {
                            mappedSubj = null;
                        }
                        Path readerFile = tbDir.resolve("reader-" + tbId + ".json");
                        String pagesJson = null;
                        String readerSource = null;
                        Integer pageCount = null;
                        if (Files.isRegularFile(readerFile)) {
                            JsonNode rNode = json.readTree(Files.readString(readerFile, StandardCharsets.UTF_8));
                            if (rNode.has("pages") && rNode.get("pages").isArray()) {
                                pagesJson = json.writeValueAsString(rNode.get("pages"));
                                pageCount = rNode.get("pages").size();
                            }
                            readerSource = text(rNode, "source", null);
                        }
                        jdbc.update("""
                                INSERT INTO lib_textbooks (
                                    id, grade, subject_id, subject_label, series, collection_name, ordinal,
                                    publisher, language, title, external_ref, cover_url, cover_source,
                                    page_count, source_url, pages_json, reader_source_url
                                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?::jsonb, ?)
                                ON CONFLICT (id) DO UPDATE SET
                                    grade = EXCLUDED.grade, subject_id = EXCLUDED.subject_id,
                                    subject_label = EXCLUDED.subject_label, series = EXCLUDED.series,
                                    collection_name = EXCLUDED.collection_name, ordinal = EXCLUDED.ordinal,
                                    publisher = EXCLUDED.publisher, language = EXCLUDED.language,
                                    title = EXCLUDED.title, external_ref = EXCLUDED.external_ref,
                                    cover_url = EXCLUDED.cover_url, cover_source = EXCLUDED.cover_source,
                                    page_count = COALESCE(EXCLUDED.page_count, lib_textbooks.page_count),
                                    source_url = EXCLUDED.source_url,
                                    pages_json = COALESCE(EXCLUDED.pages_json, lib_textbooks.pages_json),
                                    reader_source_url = COALESCE(EXCLUDED.reader_source_url, lib_textbooks.reader_source_url)
                                """,
                                tbId, (short) grade, mappedSubj, subjLabel,
                                text(item, "collection", col),
                                text(item, "collectionName", "thong-nhat".equals(col) ? "Bộ SGK thống nhất" : "Các bộ SGK khác"),
                                ord++,
                                text(item, "publisher", "Nhà xuất bản Giáo dục Việt Nam"),
                                text(item, "language", "Tiếng Việt"),
                                text(item, "title", ""),
                                text(item, "sourcePath", ""),
                                text(item, "cover", ""),
                                text(item, "coverSource", ""),
                                pageCount,
                                text(item, "source", ""),
                                pagesJson,
                                readerSource
                        );
                    }
                }
            }

            Map<String, Integer> fallbackResourcePages = Map.of(
                    "physics", 875,
                    "statistics", 871,
                    "algebra-and-trigonometry-2e", 1467,
                    "precalculus-2e", 1411,
                    "chemistry-2e", 1203,
                    "concepts-biology", 613,
                    "biology-2e", 1475,
                    "introduction-python-programming", 397
            );
            JsonNode resRoot = json.readTree(Files.readString(dataDir.resolve("thpt-resources.json"), StandardCharsets.UTF_8));
            Path resCache = dataDir.resolve("resource-cache");
            int rOrd = 0;
            for (JsonNode item : resRoot.path("resources")) {
                String slug = text(item, "id", "");
                String pdfUrl = text(item, "pdf", "");
                String updated = text(item, "updated", "");
                Integer pageCount = item.has("pages") && !item.get("pages").isNull()
                        ? item.get("pages").asInt()
                        : fallbackResourcePages.get(slug);
                String digest = sha256Hex(pdfUrl + updated).substring(0, 16);
                Path infoFile = resCache.resolve(slug + "-" + digest + ".json");
                if (Files.isRegularFile(infoFile)) {
                    JsonNode info = json.readTree(Files.readString(infoFile, StandardCharsets.UTF_8));
                    if (info.has("pages")) {
                        pageCount = info.get("pages").asInt();
                    }
                }
                String authorsStr = json.writeValueAsString(item.has("authors") ? item.get("authors") : List.of());
                Double metaCheckedAt = item.has("metadataCheckedAt") && !item.get("metadataCheckedAt").isNull()
                        ? item.get("metadataCheckedAt").asDouble() : null;

                jdbc.update("""
                        INSERT INTO lib_resources (
                            slug, ordinal, title, original_title, subject, language, provider, publisher,
                            source_url, license, license_url, cover_url, pdf_url, online_reader,
                            updated_text, authors_json, metadata_checked_at, page_count, summary
                        ) VALUES (?, ?, ?, ?, ?, ?, 'OPENSTAX', ?, ?, ?, ?, ?, ?, ?, ?, ?::jsonb, ?, ?, ?)
                        ON CONFLICT (slug) DO UPDATE SET
                            ordinal = EXCLUDED.ordinal, title = EXCLUDED.title,
                            original_title = EXCLUDED.original_title, subject = EXCLUDED.subject,
                            language = EXCLUDED.language, publisher = EXCLUDED.publisher,
                            source_url = EXCLUDED.source_url, license = EXCLUDED.license,
                            license_url = EXCLUDED.license_url, cover_url = EXCLUDED.cover_url,
                            pdf_url = EXCLUDED.pdf_url, online_reader = EXCLUDED.online_reader,
                            updated_text = EXCLUDED.updated_text, authors_json = EXCLUDED.authors_json,
                            metadata_checked_at = EXCLUDED.metadata_checked_at,
                            page_count = EXCLUDED.page_count, summary = EXCLUDED.summary
                        """,
                        slug, rOrd++,
                        text(item, "title", ""), text(item, "originalTitle", ""),
                        text(item, "subject", ""), text(item, "language", "Tiếng Anh"),
                        text(item, "publisher", "OpenStax"), text(item, "source", ""),
                        text(item, "licenseName", ""), text(item, "licenseUrl", ""),
                        text(item, "cover", ""), pdfUrl, text(item, "onlineReader", ""),
                        updated, authorsStr, metaCheckedAt, pageCount, text(item, "description", "")
                );
            }

            int capturedRoutes = 0;
            Path localPagesFile = dataDir.resolve("local-pages.json");
            if (Files.isRegularFile(localPagesFile)) {
                JsonNode routesNode = json.readTree(Files.readString(localPagesFile, StandardCharsets.UTF_8));
                capturedRoutes = routesNode.size();
            }

            Map<String, Object> meta = new LinkedHashMap<>();
            meta.put("fetchedAt", fetchedAt);
            meta.put("cached", false);
            meta.put("capturedRoutes", capturedRoutes);
            jdbc.update("""
                    INSERT INTO lib_settings (key, value_json, updated_at)
                    VALUES ('catalog_meta', ?::jsonb, CURRENT_TIMESTAMP)
                    ON CONFLICT (key) DO UPDATE SET value_json = EXCLUDED.value_json, updated_at = CURRENT_TIMESTAMP
                    """, json.writeValueAsString(meta));

            int booksCnt = count("SELECT count(*) FROM lib_books WHERE deleted_at IS NULL");
            int tbCnt = count("SELECT count(*) FROM lib_textbooks");
            int tbTn = count("SELECT count(*) FROM lib_textbooks WHERE series = 'thong-nhat'");
            int tbKhac = count("SELECT count(*) FROM lib_textbooks WHERE series = 'khac'");
            int resCnt = count("SELECT count(*) FROM lib_resources");
            return new ImportCounts(booksCnt, tbCnt, tbTn, tbKhac, resCnt, capturedRoutes);
        } catch (Exception ex) {
            throw new IllegalStateException("Lỗi khi nhập dữ liệu thư viện số V33: " + ex.getMessage(), ex);
        }
    }

    private int count(String sql) {
        Integer c = jdbc.queryForObject(sql, Integer.class);
        return c == null ? 0 : c;
    }

    private static String text(JsonNode node, String field, String fallback) {
        if (node == null || !node.has(field) || node.get(field).isNull()) {
            return fallback;
        }
        return node.get(field).asText();
    }

    private static String sha256Hex(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(md.digest(input.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
