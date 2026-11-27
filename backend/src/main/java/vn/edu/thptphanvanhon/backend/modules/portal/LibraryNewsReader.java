package vn.edu.thptphanvanhon.backend.modules.portal;

import org.springframework.web.util.HtmlUtils;
import org.w3c.dom.Element;
import org.xml.sax.InputSource;
import org.xml.sax.SAXException;
import org.xml.sax.helpers.DefaultHandler;

import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;
import javax.xml.parsers.ParserConfigurationException;
import java.io.IOException;
import java.io.StringReader;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.MatchResult;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import static vn.edu.thptphanvanhon.backend.modules.portal.PortalMarkup.*;

public final class LibraryNewsReader {

    private static final Pattern ARTICLE_ID = Pattern.compile("/(?:ct|ctfull)/\\d+/(\\d+)");
    private static final Pattern SCHOOL_EXCLUDED = insensitive("bữa ăn|thực đơn|lịch tuần|gói thầu|lịch tiếp công dân");
    private static final Pattern MINISTRY_INCLUDED = insensitive("THPT|trung học|Olympic|học sinh|tuyển sinh");
    private static final Pattern IMAGE_PATH = insensitive("\\.(?:png|jpe?g|webp|gif)$");
    private static final Pattern MARKUP = Pattern.compile("<[^>]*>");
    private static final Pattern SPACES = Pattern.compile("[\\s\\p{Z}]+");
    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter PRINT = DateTimeFormatter.ofPattern("dd/MM/uuuu HH:mm", Locale.ROOT);
    private static final List<DateTimeFormatter> LOCAL_DATES = List.of(
            DateTimeFormatter.ofPattern("M/d/uuuu h:mm:ss a", Locale.ENGLISH),
            DateTimeFormatter.ofPattern("d/M/uuuu H:mm:ss", Locale.ROOT),
            DateTimeFormatter.ofPattern("uuuu-M-d H:mm:ss", Locale.ROOT));

    public enum Source {
        MINISTRY("libMinistry", NewsSourceRegistry.Source.MINISTRY.displayName(), "https://vqa.moet.gov.vn", "/vi/news/rss/"),
        SCHOOL("libSchool", NewsSourceRegistry.SCHOOL_NAME, "https://thptphanvanhon.hcm.edu.vn", "/rsskhoitruong.aspx?kt=1"),
        TRUONG_CHINH("libTruongChinh", NewsSourceRegistry.Source.TRUONG_CHINH_LAW.displayName(),
                "https://thpttruongchinh.hcm.edu.vn", "/rsskhoitruong.aspx?kt=1");

        private final String key;
        private final String displayName;
        private final String origin;
        private final URI feed;

        Source(String key, String displayName, String origin, String path) {
            this.key = key;
            this.displayName = displayName;
            this.origin = origin;
            this.feed = URI.create(origin + path);
        }

        public String key() { return key; }

        public String displayName() { return displayName; }

        public String origin() { return origin; }

        public URI feed() { return feed; }

        static Source fromKey(String key) {
            return Arrays.stream(values()).filter(source -> source.key.equals(key)).findFirst().orElseThrow();
        }
    }

    private static final Set<String> PUBLISHER_HOSTS = Arrays.stream(Source.values())
            .map(source -> source.feed.getHost()).collect(Collectors.toUnmodifiableSet());

    public record Item(String id, String title, String url, String sourceName, String sourceOrigin, String photo,
                       double timestamp, String date, String summary) {
    }

    private final NewsSourceHttpClient client;

    public LibraryNewsReader(NewsSourceHttpClient client) {
        this.client = client;
    }

    public List<Item> load(Source source) throws IOException, InterruptedException {
        String xml = client.fetch(source.feed);
        String home = "";
        if (source != Source.MINISTRY) {
            try {
                home = client.fetch(URI.create(source.origin + "/"));
            } catch (IOException ignored) {
                // The feed can still supply a description image.
            }
        }
        return parse(source, xml, home);
    }

    List<Item> parse(Source source, String xml, String home) throws IOException {
        URI origin = URI.create(source.origin + "/");
        Map<String, String> images = new HashMap<>();
        for (MatchResult match : ANCHOR.matcher(home).results().toList()) {
            String id = first(ARTICLE_ID, orEmpty(attrs(match.group(1)).get("href")));
            Map<String, String> image = attrs(first(IMG, match.group(2)));
            String photo = safeImage(firstNonEmpty(image.get("src"), image.get("data-src")), origin);
            if (!id.isEmpty() && !photo.isEmpty()) {
                images.put(id, photo);
            }
        }
        List<Item> articles = new ArrayList<>();
        var items = parseXml(xml).getElementsByTagName("item");
        for (int i = 0; i < Math.min(35, items.getLength()); i++) {
            Element item = (Element) items.item(i);
            String title = text(field(item, "title"), 280);
            URI link = url(field(item, "link"), origin, origin.getHost()::equals);
            if (link == null || title.isEmpty() || !(source == Source.MINISTRY
                    ? MINISTRY_INCLUDED.matcher(title).find() : !SCHOOL_EXCLUDED.matcher(title).find())) {
                continue;
            }
            String description = field(item, "description");
            String code = first(ARTICLE_ID, link.getRawPath());
            String photo = firstNonEmpty(images.get(code), safeImage(attrs(first(IMG, description)).get("src"), origin));
            Instant when = timestamp(field(item, "pubDate"));
            articles.add(new Item(id(link.toString()), title, link.toString(), source.displayName, source.origin,
                    photo, when == null ? 0 : when.getEpochSecond(), when == null ? "" : PRINT.format(when.atZone(ZONE)),
                    text(description, 300)));
        }
        if (articles.isEmpty()) {
            throw new IOException("Nguồn thư viện không có bản tin phù hợp");
        }
        return List.copyOf(articles);
    }

    static List<Item> homeItems(List<Item> sorted) {
        Map<String, Item> chosen = new LinkedHashMap<>();
        for (Source source : Source.values()) {
            sorted.stream().filter(item -> source.origin.equals(item.sourceOrigin)).limit(2)
                    .forEach(item -> chosen.putIfAbsent(item.id, item));
        }
        int remaining = Math.max(0, 8 - chosen.size());
        sorted.stream().filter(item -> !chosen.containsKey(item.id)).limit(remaining).toList()
                .forEach(item -> chosen.putIfAbsent(item.id, item));
        return chosen.values().stream().sorted(Comparator.comparingDouble(Item::timestamp).reversed()).limit(8).toList();
    }

    private static org.w3c.dom.Document parseXml(String input) throws IOException {
        try {
            var factory = DocumentBuilderFactory.newInstance();
            factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
            factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_DTD, "");
            factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_SCHEMA, "");
            var parser = factory.newDocumentBuilder();
            parser.setErrorHandler(new DefaultHandler());
            return parser.parse(new InputSource(new StringReader(input)));
        } catch (SAXException | ParserConfigurationException malformed) {
            throw new IOException("Nguồn RSS thư viện không hợp lệ", malformed);
        }
    }

    private static String field(Element item, String name) {
        var elements = item.getElementsByTagName(name);
        return elements.getLength() == 0 ? "" : elements.item(0).getTextContent().strip();
    }

    private static String text(String html, int limit) {
        String value = SPACES.matcher(HtmlUtils.htmlUnescape(MARKUP.matcher(html).replaceAll(" "))).replaceAll(" ").trim();
        return value.substring(0, value.offsetByCodePoints(0, Math.min(limit, value.codePointCount(0, value.length()))));
    }

    private static String safeImage(String value, URI base) {
        URI url = url(value, base, host -> PUBLISHER_HOSTS.contains(host) || schoolNetwork(host)
                || host.equals("filethpt.hcm.shieldix.app"));
        return url != null && IMAGE_PATH.matcher(url.getRawPath()).find() ? url.toString() : "";
    }

    private static Instant timestamp(String date) {
        try {
            return ZonedDateTime.parse(date, DateTimeFormatter.RFC_1123_DATE_TIME).toInstant();
        } catch (DateTimeParseException ignored) {
            // The schools also use local timestamps instead of RFC 822.
        }
        for (DateTimeFormatter format : LOCAL_DATES) {
            try {
                return LocalDateTime.parse(date, format).atZone(ZONE).toInstant();
            } catch (DateTimeParseException ignored) {
                // Continue through the formats used by the legacy Python reader.
            }
        }
        return null;
    }

    private static String id(String url) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(url.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest, 0, 8);
        } catch (NoSuchAlgorithmException unavailable) {
            throw new IllegalStateException(unavailable);
        }
    }
}
