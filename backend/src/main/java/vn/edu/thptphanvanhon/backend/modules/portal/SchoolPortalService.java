package vn.edu.thptphanvanhon.backend.modules.portal;

import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;
import vn.edu.thptphanvanhon.backend.modules.portal.NewsSourceRegistry.Feed;
import vn.edu.thptphanvanhon.backend.modules.portal.NewsSourceRegistry.Section;
import vn.edu.thptphanvanhon.backend.modules.portal.NewsSourceRegistry.Source;
import vn.edu.thptphanvanhon.backend.modules.portal.SchoolPortalParser.Category;
import vn.edu.thptphanvanhon.backend.modules.portal.SchoolPortalParser.Detail;

import java.io.IOException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Pattern;

import static vn.edu.thptphanvanhon.backend.modules.portal.NewsSourceRegistry.SCHOOL;
import static vn.edu.thptphanvanhon.backend.modules.portal.PortalJson.fields;
import static vn.edu.thptphanvanhon.backend.modules.portal.PortalMarkup.*;
import static vn.edu.thptphanvanhon.backend.modules.portal.SchoolPortalParser.withListingFields;

@Service
class SchoolPortalService {

    private static final URI RSS = Source.SCHOOL_NEWS.url();
    private static final URI CALENDAR = SCHOOL.resolve("/lich-cong-tac/c/99753");
    private static final Duration SCHOOL_TIMEOUT = Duration.ofSeconds(8);
    private static final Pattern PHONE = insensitive("href=[\"']tel:(\\+?[0-9 .()-]{7,24})[\"']");
    private static final Pattern EMAIL = insensitive("href=[\"']mailto:([a-z0-9._%+-]+@[a-z0-9.-]+\\.[a-z]{2,})[\"']");
    private static final Pattern DIACRITIC = Pattern.compile("\\p{M}+");
    private static final Pattern PDF = insensitive("\\.pdf$");
    private static final String SHIELDIX = "filethpt.hcm.shieldix.app";

    private final PortalNewsCatalog news;
    private final PortalSeed seed;
    private final NewsSourceHttpClient http;
    private final SchoolPortalParser school = new SchoolPortalParser();
    private final OfficialNewsParser official = new OfficialNewsParser();
    private final PortalMemo<Object> cache = new PortalMemo<>(100);
    private final PortalMemo<Optional<Binary>> photos = new PortalMemo<>(40, 24_000_000,
            photo -> photo.map(value -> value.content().length).orElse(0));

    @org.springframework.beans.factory.annotation.Autowired
    SchoolPortalService(PortalNewsCatalog news, PortalSeed seed) {
        this(news, seed, new NewsSourceHttpClient());
    }

    SchoolPortalService(PortalNewsCatalog news, PortalSeed seed, NewsSourceHttpClient http) {
        this.news = news;
        this.seed = seed;
        this.http = http;
    }

    record Binary(byte[] content, String mime, String source, String article) {
    }

    Map<String, Object> home() {
        try {
            return memo("home", this::liveHome);
        } catch (IOException | InterruptedException | IllegalArgumentException unavailable) {
            preserveInterrupt(unavailable);
            Map<String, Object> previous = cast(cache.previous("home"));
            Map<String, Object> fallback = previous == null ? PortalJson.copy(seed.site) : previous;
            List<?> articles = previous == null ? PortalJson.readArticles(seed.site.path("school")) : (List<?>) previous.get("school");
            if (articles == null || articles.isEmpty()) {
                throw unavailable();
            }
            return fields("checkedAt", fallback.get("checkedAt"), "school", fallback.get("school"),
                    "department", fallback.get("department"), "widgets", fallback.get("widgets"),
                    "sources", fallback.get("sources"), "cached", true);
        }
    }

    private Map<String, Object> liveHome() throws IOException, InterruptedException {
        try (ExecutorService pool = Executors.newVirtualThreadPerTaskExecutor()) {
            var feedRequest = pool.submit(() -> attempt(() -> schoolPage(RSS, "application/rss+xml,text/xml")));
            var pageRequest = pool.submit(() -> attempt(() -> schoolPage(SCHOOL, "text/html")));
            Optional<String> feed = await(feedRequest);
            Optional<String> page = await(pageRequest);
            if (feed.isEmpty() && page.isEmpty()) {
                throw new IOException("Nguồn trang chủ chưa phản hồi");
            }
            List<PortalNewsArticle> local = page.map(school::collectArticles).orElse(List.of());
            Map<String, String> covers = new LinkedHashMap<>();
            local.forEach(article -> covers.put(article.id(), article.photo()));
            List<PortalNewsArticle> rss = feed
                    .filter(markup -> insensitive("<(?:rss|channel)\\b").matcher(markup).find())
                    .map(markup -> official.parse(new Feed(Source.SCHOOL_NEWS), markup)).orElse(List.of());
            List<PortalNewsArticle> articles = rss.isEmpty() ? local.stream().limit(18).toList() : rss;
            var requested = articles.stream().limit(3).filter(article -> covers.get(article.id()) == null)
                    .map(article -> Map.entry(article.id(), pool.submit(() ->
                            attempt(() -> detail(URI.create(article.href())).photo())))).toList();
            for (var request : requested) {
                await(request.getValue()).ifPresent(cover -> covers.put(request.getKey(), cover));
            }
            var headlines = articles.stream().map(item -> {
                var article = PortalJson.article(withListingFields(item, item.date(),
                        firstNonEmpty(covers.get(item.id()), item.photo()), item.fileCount(), item.summary()));
                article.remove("sourceName");
                return article;
            }).toList();
            return fields("checkedAt", Instant.now().toString(), "school", headlines,
                    "department", page.<Map<?, ?>>map(school::department).orElse(Map.of()),
                    "widgets", page.map(school::widgets).orElse(Map.of()),
                    "sources", Map.of("school", rss.isEmpty() ? SCHOOL.toString() : RSS.toString(),
                            "department", SCHOOL.toString()), "partial", feed.isEmpty() || page.isEmpty());
        }
    }

    Map<String, Object> category(String value, String key, String sort) {
        URI base = require(PortalUrls.schoolPage(value, false, false), "Đường dẫn nguồn không hợp lệ");
        String path = base.getRawPath().replaceFirst("/$", "");
        Section section = Arrays.stream(Section.values()).filter(candidate -> candidate.paths().contains(path))
                .findFirst().orElse(null);
        if (section != null) {
            return supplemented(section, base);
        }
        Map<String, String> parameters = new LinkedHashMap<>();
        if (SchoolPortalParser.SECTION.matcher(base.getRawPath()).find()) {
            String limited = PortalUrls.limitedParameter(key);
            if (!limited.isEmpty()) {
                parameters.put("key", limited);
            }
            if ("cu".equals(sort)) {
                parameters.put("sx", "cu");
            }
        }
        URI requested = PortalUrls.query(base, parameters);
        try {
            Map<String, Object> category = listing(requested).json();
            if (!parameters.isEmpty()) {
                category.put("filtered", true);
            }
            return category;
        } catch (IOException | InterruptedException failure) {
            preserveInterrupt(failure);
            return snapshot("categories", base.toString());
        }
    }

    private Map<String, Object> supplemented(Section section, URI base) {
        List<PortalNewsArticle> local = List.of();
        String checked = null;
        Map<String, Object> view = new LinkedHashMap<>();
        if (section != Section.AWARENESS) {
            try {
                Category category = listing(base);
                local = category.articles();
                checked = category.checkedAt();
                if (category.view() != null) {
                    view.putAll(category.view());
                }
            } catch (IOException | InterruptedException failure) {
                preserveInterrupt(failure);
                JsonNode backup = seed.site.path("categories").path(base.toString());
                local = PortalJson.readArticles(backup.path("articles"));
                checked = backup.path("checkedAt").asText(null);
                view.putAll(PortalJson.copy(backup.path("view")));
            }
        }
        var updates = news.section(section, local);
        view.put("search", true);
        view.put("sort", true);
        return fields("kind", "listing", "articles", PortalJson.articles(updates.articles()), "view", view,
                "sources", updates.sources(), "checkedAt", firstNonEmpty(updates.checkedAt(), checked), "cached", updates.cached());
    }

    Map<String, Object> article(String value) {
        URI address = require(PortalUrls.schoolPage(value, true, false), "Đường dẫn nguồn không hợp lệ");
        if (news.hidden(address.toString())) {
            throw new PortalFailure(404, "Không tìm thấy bài viết");
        }
        try {
            return detail(address).json();
        } catch (IOException | InterruptedException failure) {
            preserveInterrupt(failure);
            return snapshot("details", address.toString());
        }
    }

    Map<String, Object> search(String input) {
        String query = PortalUrls.limitedParameter(input);
        if (query.isEmpty()) {
            return Map.of("articles", List.of());
        }
        try {
            return memo("search:" + query, () -> {
                URI search = PortalUrls.query(SCHOOL.resolve("/Timkiem"), Map.of("key", query));
                return Map.of("articles", PortalJson.articles(school.collectArticles(schoolPage(search, "text/html"))
                        .stream().limit(32).toList()));
            });
        } catch (IOException | InterruptedException failure) {
            preserveInterrupt(failure);
            JsonNode checkedAt = seed.site.path("checkedAt");
            if (checkedAt.isMissingNode()) {
                throw unavailable();
            }
            Map<String, PortalNewsArticle> all = new LinkedHashMap<>();
            PortalJson.readArticles(seed.site.path("school")).forEach(article -> all.put(article.id(), article));
            seed.site.path("categories").properties().forEach(entry ->
                    PortalJson.readArticles(entry.getValue().path("articles")).forEach(article -> all.put(article.id(), article)));
            String folded = fold(query);
            List<PortalNewsArticle> found = all.values().stream().filter(article -> fold(article.title()).contains(folded))
                    .limit(32).toList();
            return fields("articles", PortalJson.articles(found), "cached", true, "checkedAt", checkedAt);
        }
    }

    Map<String, Object> service(String path, Map<String, String> input) {
        if (path == null || !SchoolPortalParser.SERVICES.containsKey(path)) {
            throw new PortalFailure(400, "Chức năng không hợp lệ");
        }
        if (path.equals("/videocate")) {
            var updates = news.section(Section.VIDEO, List.of());
            return fields("articles", PortalJson.articles(updates.articles()), "sources", updates.sources(),
                    "checkedAt", updates.checkedAt());
        }
        if (path.equals("/lienhe")) {
            return serviceContact();
        }
        if (path.equals("/DSLichCongTacTuan")) {
            return weekly();
        }
        Map<String, String> parameters = new LinkedHashMap<>();
        for (String name : SchoolPortalParser.SERVICES.get(path)) {
            String value = PortalUrls.limitedParameter(input.get(name));
            if (!value.isEmpty()) {
                parameters.put(name, value);
            }
        }
        URI address = PortalUrls.query(SCHOOL.resolve(path), parameters);
        try {
            return memo("service:" + address, () -> school.service(schoolPage(address, "text/html"), address));
        } catch (IOException | InterruptedException failure) {
            preserveInterrupt(failure);
            JsonNode previous = seed.site.path("services").path(path);
            if (previous.isMissingNode()) {
                throw unavailable();
            }
            Map<String, Object> result = PortalJson.copy(previous);
            result.put("cached", true);
            return result;
        }
    }

    Binary document(String input, String position) {
        URI article = require(PortalUrls.schoolPage(input, true, true), "Tài liệu không hợp lệ");
        int index = PortalUrls.documentIndex(position);
        if (index < 0) {
            throw new PortalFailure(400, "Tài liệu không hợp lệ");
        }
        if (news.hidden(withoutQuery(article).toString())) {
            throw new PortalFailure(404, "Không có tệp PDF này");
        }
        Detail detail;
        try {
            detail = school.article(schoolPage(article, "text/html"));
        } catch (IOException | InterruptedException failure) {
            preserveInterrupt(failure);
            throw unavailable();
        }
        if (index >= detail.files().size()) {
            throw new PortalFailure(404, "Không có tệp PDF này");
        }
        URI file = URI.create((String) detail.files().get(index).get("href"));
        if (!PDF.matcher(file.getRawPath()).find()) {
            throw new PortalFailure(404, "Không có tệp PDF này");
        }
        try {
            byte[] content = http.binary(file, uri -> SchoolPortalParser.documentAddress(uri.toString()) != null,
                    Duration.ofSeconds(12), "application/pdf", 25_000_000).content();
            if (!ascii(content, 0, "%PDF-")) {
                throw new PortalFailure(502, "Nguồn không trả về PDF");
            }
            return new Binary(content, "application/pdf", null, null);
        } catch (IOException | InterruptedException failure) {
            preserveInterrupt(failure);
            throw new PortalFailure(502, "Nguồn tài liệu chưa phản hồi");
        }
    }

    Binary sourcePhoto(String value) {
        URI article = require(PortalUrls.publicArticle(value), "Bài nguồn không hợp lệ");
        if (news.hidden(article.toString())) {
            return null;
        }
        String key = article.toString();
        try {
            return photos.get(key, () -> {
                try {
                    return fetchPhoto(article);
                } catch (IOException unavailable) {
                    Optional<Binary> previous = photos.previous(key);
                    return previous == null ? Optional.empty() : previous;
                }
            }).orElse(null);
        } catch (IOException | InterruptedException failure) {
            preserveInterrupt(failure);
            return null;
        }
    }

    private Optional<Binary> fetchPhoto(URI article) throws IOException, InterruptedException {
        String html = memo("official:photo-page:" + article, () -> http.page(article,
                uri -> PortalUrls.publicArticle(uri.toString()) != null, Duration.ofMillis(7500),
                "text/html, application/rss+xml, text/xml"));
        String cover = official.publishedCover(html, article);
        if (cover == null) {
            return Optional.empty();
        }
        URI image = URI.create(cover);
        if (image.getHost().equals(SHIELDIX)) {
            Map<String, String> attributes = new LinkedHashMap<>();
            for (String entry : orEmpty(image.getRawQuery()).split("&")) {
                String key = entry.split("=", 2)[0];
                if (!key.isEmpty()) {
                    attributes.put(key, orEmpty(PortalUrls.queryValue(image, key)));
                }
            }
            attributes.put("w", "800");
            attributes.put("format", "jpg");
            image = PortalUrls.query(image, attributes);
        }
        var fetched = http.binary(image, uri -> publishedPicture(uri.toString(), article) != null,
                Duration.ofSeconds(7), "image/*", 5_000_000);
        String mime = imageType(fetched.content());
        if (mime == null) {
            throw new IOException("Nguồn chưa trả ảnh hợp lệ");
        }
        return Optional.of(new Binary(fetched.content(), mime, fetched.address().toString(), article.toString()));
    }

    private Map<String, Object> weekly() {
        URI address = SCHOOL.resolve("/DSLichCongTacTuan");
        Map<String, Object> weekly;
        try {
            weekly = memo("service:weekly", () -> school.service(schoolPage(address, "text/html"), address));
        } catch (IOException | InterruptedException failure) {
            preserveInterrupt(failure);
            weekly = PortalJson.copy(seed.site.path("services").path(address.getRawPath()));
        }
        Map<String, Object> result = new LinkedHashMap<>(weekly);
        List<PortalNewsArticle> related;
        try {
            related = listing(CALENDAR).articles();
        } catch (IOException | InterruptedException failure) {
            preserveInterrupt(failure);
            related = PortalJson.readArticles(seed.site.path("categories").path(CALENDAR.toString()).path("articles"));
        }
        result.put("relatedArticles", PortalJson.articles(related));
        result.put("relatedTitle", "Kế hoạch và lịch hoạt động nhà trường đã công bố");
        return result;
    }

    private Map<String, Object> serviceContact() {
        Map<String, Object> contact;
        try {
            contact = memo("school:contact", this::loadContact);
        } catch (IOException | InterruptedException failure) {
            preserveInterrupt(failure);
            contact = verifiedContact();
        }
        return fields("contact", contact, "checkedAt", contact.get("checkedAt"), "articles", List.of());
    }

    private Map<String, Object> loadContact() throws InterruptedException {
        Map<String, Object> contact = verifiedContact();
        try {
            URI page = URI.create((String) contact.get("contactPage"));
            String body = fragments(schoolPage(page, "text/html"), "#MainContent").stream().findFirst().orElse("");
            String phone = first(PHONE, body);
            String email = first(EMAIL, body);
            if (!phone.isEmpty()) {
                contact.put("phone", phone);
            }
            if (!email.isEmpty()) {
                contact.put("email", email);
            }
            contact.put("checkedAt", Instant.now().toString());
        } catch (IOException failure) {
            // This verified contact is usable during a school-site outage.
        }
        return contact;
    }

    private static Map<String, Object> verifiedContact() {
        return fields("name", NewsSourceRegistry.SCHOOL_NAME,
                "address", "Khu tái định cư 38ha, phường Đông Hưng Thuận, Thành phố Hồ Chí Minh",
                "addressSource", "https://ttbc-hcm.gov.vn/tp-hcm-chinh-thuc-thanh-lap-5-truong-thpt-cong-lap-moi-1021399.html",
                "addressSourceName", "Trung tâm Báo chí TP.HCM", "website", SCHOOL.toString(),
                "contactPage", SCHOOL.resolve("/lienhe").toString(),
                "schoolChannel", SCHOOL.resolve("/facebook-thpt-phan-van-hon/kenh-thong-tin-chinh-thuc-truong-thpt-phan-van-hon/ct/99811/578128").toString());
    }

    private Category listing(URI address) throws IOException, InterruptedException {
        return memo("category:" + address, () -> school.category(schoolPage(address, "text/html"), address));
    }

    private Detail detail(URI address) throws IOException, InterruptedException {
        return memo("article:" + address, () -> school.article(schoolPage(address, "text/html")));
    }

    private <T> T memo(String key, PortalMemo.Loader<T> loader) throws IOException, InterruptedException {
        return cast(cache.get(key, loader::load));
    }

    @SuppressWarnings("unchecked")
    private static <T> T cast(Object value) {
        // Each key starts with the operation that determines its result type.
        return (T) value;
    }

    private String schoolPage(URI address, String accept) throws IOException, InterruptedException {
        return http.page(address, PortalUrls::schoolFetch, SCHOOL_TIMEOUT, accept);
    }

    private Map<String, Object> snapshot(String group, String key) {
        JsonNode fallback = seed.site.path(group).path(key);
        if (fallback.isMissingNode()) {
            throw unavailable();
        }
        Map<String, Object> result = PortalJson.copy(fallback);
        result.put("cached", true);
        JsonNode checked = fallback.path("checkedAt");
        result.put("checkedAt", checked.isMissingNode() ? seed.site.path("checkedAt") : checked);
        return result;
    }

    private static URI require(URI input, String message) {
        if (input == null) {
            throw new PortalFailure(400, message);
        }
        return input;
    }

    private static PortalFailure unavailable() {
        return new PortalFailure(502, "Nguồn dữ liệu tạm thời chưa phản hồi");
    }

    private static String fold(String text) {
        return DIACRITIC.matcher(Normalizer.normalize(text.toLowerCase(Locale.ROOT), Normalizer.Form.NFD))
                .replaceAll("").replace("đ", "d");
    }

    private static <T> Optional<T> attempt(PortalMemo.Loader<T> operation) {
        try {
            return Optional.ofNullable(operation.load());
        } catch (IOException | InterruptedException failure) {
            preserveInterrupt(failure);
            return Optional.empty();
        }
    }

    private static <T> T await(java.util.concurrent.Future<T> future) throws IOException, InterruptedException {
        try {
            return future.get();
        } catch (java.util.concurrent.ExecutionException failure) {
            throw new IOException("Không đọc được nội dung nguồn", failure.getCause());
        }
    }

    private static void preserveInterrupt(Exception failure) {
        if (failure instanceof InterruptedException) {
            Thread.currentThread().interrupt();
        }
    }

    private static String imageType(byte[] content) {
        if (content.length >= 2 && (content[0] & 255) == 255 && (content[1] & 255) == 216) {
            return "image/jpeg";
        }
        if (content.length >= 4 && (content[0] & 255) == 137 && ascii(content, 1, "PNG")) {
            return "image/png";
        }
        if (ascii(content, 0, "GIF8")) {
            return "image/gif";
        }
        if (ascii(content, 0, "RIFF") && ascii(content, 8, "WEBP")) {
            return "image/webp";
        }
        return ascii(content, 4, "ftyp") && (ascii(content, 8, "avif") || ascii(content, 8, "avis")) ? "image/avif" : null;
    }

    private static boolean ascii(byte[] content, int start, String prefix) {
        return content.length >= start + prefix.length()
                && new String(content, start, prefix.length(), StandardCharsets.US_ASCII).equals(prefix);
    }
}
