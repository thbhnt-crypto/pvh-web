package vn.edu.thptphanvanhon.backend.modules.portal;

import org.springframework.stereotype.Component;
import vn.edu.thptphanvanhon.backend.modules.portal.PortalNewsStore.StoredItem;

import java.io.IOException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Component
class PortalSourceLoader {

    private static final ZoneId LOCAL_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("d/M/uuuu", Locale.ROOT);
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("d/M/uuuu H:mm", Locale.ROOT);

    private final NewsSourceHttpClient client;
    private final OfficialNewsReader portal;
    private final LibraryNewsReader library;

    PortalSourceLoader() {
        this(new NewsSourceHttpClient());
    }

    PortalSourceLoader(NewsSourceHttpClient client) {
        this.client = client;
        this.portal = new OfficialNewsReader(client, new OfficialNewsParser());
        this.library = new LibraryNewsReader(client);
    }

    record LoadedFeeds(Map<String, List<StoredItem>> feeds, String error) {
    }

    LoadedFeeds load(String key) throws IOException, InterruptedException {
        if (key.startsWith("lib")) {
            List<StoredItem> items = library.load(LibraryNewsReader.Source.fromKey(key)).stream()
                    .map(PortalSourceLoader::libraryItem).toList();
            return new LoadedFeeds(Map.of("default", items), null);
        }

        NewsSourceRegistry.Source source = Arrays.stream(NewsSourceRegistry.Source.values())
                .filter(candidate -> candidate.key().equals(key)).findFirst()
                .orElseThrow(() -> new IOException("Nguồn chưa có bộ đọc"));
        String content = client.fetch(source.url());
        if (source != NewsSourceRegistry.Source.CITY) {
            return new LoadedFeeds(Map.of("default", read(new NewsSourceRegistry.Feed(source), content)), null);
        }

        Map<String, List<StoredItem>> feeds = new LinkedHashMap<>();
        for (NewsSourceRegistry.CityMode mode : NewsSourceRegistry.CityMode.values()) {
            var feed = new NewsSourceRegistry.Feed(source, mode);
            try {
                feeds.put(mode(feed), read(feed, content));
            } catch (IOException ignored) {
                // Other modes of the same page can succeed and keep their own fresh snapshots.
            }
        }
        return new LoadedFeeds(feeds, feeds.size() == NewsSourceRegistry.CityMode.values().length
                ? null : "Nguồn có chuyên mục không trả bản tin phù hợp");
    }

    static String mode(NewsSourceRegistry.Feed feed) {
        return feed.cityMode() == null ? "default" : feed.cityMode().name().toLowerCase(Locale.ROOT);
    }

    private List<StoredItem> read(NewsSourceRegistry.Feed feed, String content) throws IOException, InterruptedException {
        try {
            return portal.load(feed, content).stream().map(PortalSourceLoader::portalItem).toList();
        } catch (IllegalArgumentException invalid) {
            throw new IOException("Nội dung nguồn không hợp lệ", invalid);
        }
    }

    private static StoredItem portalItem(PortalNewsArticle article) {
        var document = OfficialNewsSections.documentFields(article.title());
        return new StoredItem(article.href(), article.title(), article.summary(), published(article.date()), article.date(),
                article.photo(), coverSource(article.photo(), article.photoSource() != null),
                document.documentType(), document.documentNumber(), OfficialNewsSections.awarenessTopic(article.title()), article);
    }

    private static StoredItem libraryItem(LibraryNewsReader.Item item) {
        Instant published = item.timestamp() == 0 ? null : Instant.ofEpochSecond((long) item.timestamp());
        return new StoredItem(item.url(), item.title(), item.summary(), published, item.date(),
                item.photo(), coverSource(item.photo(), false), null, null, null, item);
    }

    private static String coverSource(String photo, boolean fromArticle) {
        if (photo == null || photo.isEmpty()) {
            return "NONE";
        }
        return fromArticle ? "ARTICLE" : "FEED";
    }

    private static Instant published(String text) {
        try {
            return text.contains(" ") ? LocalDateTime.parse(text, TIME).atZone(LOCAL_ZONE).toInstant()
                    : LocalDate.parse(text, DAY).atStartOfDay(LOCAL_ZONE).toInstant();
        } catch (DateTimeParseException noDate) {
            return null;
        }
    }
}
