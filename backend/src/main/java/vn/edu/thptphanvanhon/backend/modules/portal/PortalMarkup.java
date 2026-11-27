package vn.edu.thptphanvanhon.backend.modules.portal;

import java.net.URI;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.Predicate;
import java.util.regex.MatchResult;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static java.text.Normalizer.Form.NFC;
import static java.text.Normalizer.normalize;
import static vn.edu.thptphanvanhon.backend.modules.portal.NewsSourceRegistry.SCHOOL;

final class PortalMarkup {

    static final Pattern ARTICLE_PATH = Pattern.compile("/(?:ct|ctfull|vbct|vbctmb)/(\\d+)/(\\d+)/?$");
    static final Pattern DOCUMENT_PATH = Pattern.compile("/vbct(?:mb)?/", Pattern.CASE_INSENSITIVE);
    static final Pattern ANCHOR = insensitive("<a\\b([^>]*)>([\\s\\S]*?)</a>");
    static final Pattern IMG = insensitive("<img\\b([^>]*)>");
    private static final Pattern META_TAG = insensitive("<meta\\b([^>]+)>");
    private static final Pattern ATTR = Pattern.compile("([\\w:-]+)\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s\"'=<>]+))");
    private static final Pattern TAG = Pattern.compile("<[^>]*>");
    private static final Pattern SPACE = Pattern.compile("[\\s\\p{Z}\\uFEFF]+");
    private static final Pattern CDATA = Pattern.compile("<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>");
    private static final Pattern ENTITY = insensitive("&(#x[0-9a-f]+|#\\d+|\\w+);");
    private static final Pattern FRAGMENT = insensitive("<(div|article|span|time|figure|section|p|h1|h2|h3|a|form)\\b([^>]*)>");
    private static final Pattern LISTED_DATE = Pattern.compile("\\b(\\d{1,2})/(\\d{1,2})/(\\d{4})(?:\\D{0,8}(\\d{1,2}):(\\d{2}))?");
    private static final Pattern DATE_KEY = Pattern.compile("^(\\d\\d)/(\\d\\d)/(\\d{4})(?: (\\d\\d):(\\d\\d))?$");
    private static final Pattern SCHOOL_RSS_DATE = insensitive("^(\\d{1,2})/(\\d{1,2})/(\\d{4}) (\\d{1,2}):(\\d{2}):\\d{2} (AM|PM)$");
    private static final DateTimeFormatter RSS_FORMAT = DateTimeFormatter.ofPattern("HH:mm dd/MM/yy", Locale.ROOT);
    private static final ZoneId VIETNAM = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final Map<String, String> ENTITIES = Map.of(
            "amp", "&", "lt", "<", "gt", ">", "quot", "\"", "apos", "'", "nbsp", " ");
    private static final Pattern SCHOOL_PICTURE = insensitive("\\.(webp|png|jpe?g)(?:$|/)");
    private static final Pattern PUBLISHED_PICTURE = insensitive("\\.(?:png|jpe?g|webp|gif|avif)(?:$|/)");
    private static final Pattern DECORATION = insensitive("(?:^|[/_-])logo|/icons?/|favicon");
    private static final Pattern YOUTUBE_ID = Pattern.compile("/vi/[A-Za-z0-9_-]{11}/hqdefault\\.jpg");
    private static final List<String> PUBLISHED_IMAGE_HOSTS = List.of("filethpt.hcm.shieldix.app", "vqa.moet.gov.vn",
            "doanthanhnien.vn", "dtn01.myportal.vn", "government.cdn.myaloha.com.vn", "hcdc.vn", "www.hcdc.vn",
            "i.ytimg.com", "cdn.tienphong.vn", "hochiminh.vn");

    private PortalMarkup() {
    }

    record Link(String href, String title, String image) {
    }

    static Pattern insensitive(String regex) {
        return Pattern.compile(regex, Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
    }

    static String first(Pattern pattern, String input) {
        Matcher matcher = pattern.matcher(input);
        return matcher.find() ? orEmpty(matcher.group(1)) : "";
    }

    static String orEmpty(String value) {
        return value == null ? "" : value;
    }

    static String firstNonEmpty(String first, String second) {
        return first == null || first.isEmpty() ? second : first;
    }

    static String decode(String value) {
        return ENTITY.matcher(CDATA.matcher(value).replaceAll("$1")).replaceAll(match -> {
            String name = match.group(1);
            String replacement = match.group();
            if (name.startsWith("#")) {
                boolean hex = name.charAt(1) == 'x' || name.charAt(1) == 'X';
                try {
                    int point = Integer.parseInt(name.substring(hex ? 2 : 1), hex ? 16 : 10);
                    if (Character.isValidCodePoint(point)) {
                        replacement = Character.toString(point);
                    }
                } catch (NumberFormatException ignored) {
                    // Preserve entities with code points outside the JS Unicode range.
                }
            } else {
                replacement = ENTITIES.getOrDefault(name, replacement);
            }
            return Matcher.quoteReplacement(replacement);
        });
    }

    static String plain(String value) {
        String text = decode(TAG.matcher(value).replaceAll(" ")).replace("\u200b", "").replace("\ufeff", "");
        return normalize(SPACE.matcher(text).replaceAll(" ").trim(), NFC);
    }

    static Map<String, String> attrs(String value) {
        Map<String, String> result = new HashMap<>();
        ATTR.matcher(value).results().forEach(match -> {
            String text = match.group(2) != null ? match.group(2) : firstNonEmpty(match.group(4), match.group(3));
            result.put(match.group(1).toLowerCase(Locale.ROOT), decode(text));
        });
        return result;
    }

    static Link link(MatchResult match) {
        Map<String, String> anchor = attrs(match.group(1));
        Map<String, String> image = attrs(first(IMG, match.group(2)));
        return new Link(anchor.get("href"), firstNonEmpty(anchor.get("title"),
                firstNonEmpty(plain(match.group(2)), image.get("alt"))), firstNonEmpty(image.get("data-src"), image.get("src")));
    }

    static List<Link> links(String html) {
        return ANCHOR.matcher(html).results().map(PortalMarkup::link).toList();
    }

    static String meta(String html, String key) {
        return META_TAG.matcher(html).results().map(match -> attrs(match.group(1)))
                .filter(attributes -> key.equalsIgnoreCase(firstNonEmpty(attributes.get("property"), attributes.get("name"))))
                .findFirst().map(attributes -> orEmpty(attributes.get("content"))).orElse("");
    }

    static List<String> fragments(String html, String selector) {
        List<String> found = new ArrayList<>();
        Matcher starts = FRAGMENT.matcher(html);
        while (starts.find()) {
            Map<String, String> attributes = attrs(starts.group(2));
            boolean selected = selector.startsWith("#")
                    ? selector.substring(1).equals(attributes.get("id"))
                    : List.of(SPACE.split(attributes.getOrDefault("class", ""))).contains(selector);
            if (!selected) {
                continue;
            }
            Matcher tags = insensitive("</?" + starts.group(1) + "\\b[^>]*>").matcher(html);
            tags.region(starts.end(), html.length());
            int depth = 1;
            while (tags.find()) {
                depth += tags.group().startsWith("</") ? -1 : 1;
                if (depth == 0) {
                    found.add(html.substring(starts.start(), tags.end()));
                    break;
                }
            }
        }
        return found;
    }

    static URI url(String value, URI base, Predicate<String> allowedHost) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            String text = value.strip().replace("\r", "").replace("\n", "").replace("\t", "")
                    .replace('\\', '/').replace(" ", "%20").replace("\"", "%22")
                    .replace("<", "%3C").replace(">", "%3E");
            // URI.resolve treats a query-only reference as relative to the directory.
            URI parsed = text.startsWith("?")
                    ? URI.create(withoutQuery(base).toString() + text)
                    : base.resolve(text);
            String scheme = parsed.getScheme();
            String host = parsed.getHost();
            if (host == null || !("https".equalsIgnoreCase(scheme) || "http".equalsIgnoreCase(scheme))
                    || parsed.getRawUserInfo() != null || !isDefaultPort(parsed)) {
                return null;
            }
            host = host.toLowerCase(Locale.ROOT);
            if (!allowedHost.test(host)) {
                return null;
            }
            String path = parsed.normalize().getRawPath().replaceAll("/{2,}", "/");
            String query = parsed.getRawQuery() == null ? "" : "?" + parsed.getRawQuery();
            URI canonical = URI.create("https://" + host + firstNonEmpty(path, "/") + query);
            return URI.create(canonical.toASCIIString());
        } catch (IllegalArgumentException invalid) {
            return null;
        }
    }

    private static boolean isDefaultPort(URI uri) {
        return uri.getPort() == -1 || uri.getPort() == ("https".equalsIgnoreCase(uri.getScheme()) ? 443 : 80);
    }

    static URI withoutQuery(URI uri) {
        return URI.create(uri.getScheme() + "://" + uri.getRawAuthority() + uri.getRawPath());
    }

    static boolean schoolNetwork(String host) {
        return host.endsWith(".hcm.edu.vn");
    }

    static String schoolPicture(String value, URI base) {
        URI image = url(value, base, host -> schoolNetwork(host) || host.equals("filethpt.hcm.shieldix.app"));
        return image != null && SCHOOL_PICTURE.matcher(image.getRawPath()).find() ? image.toString() : null;
    }

    static String publishedPicture(String value, URI base) {
        URI image = url(value, base, host -> schoolNetwork(host) || host.equals("hcm.edu.vn") || PUBLISHED_IMAGE_HOSTS.contains(host));
        if (image == null || !PUBLISHED_PICTURE.matcher(image.getRawPath()).find()
                || DECORATION.matcher(image.getRawPath()).find()) {
            return null;
        }
        if (image.getHost().equals("i.ytimg.com") && !YOUTUBE_ID.matcher(image.getRawPath()).matches()) {
            return null;
        }
        return image.toString();
    }

    static String listedDate(String value) {
        Matcher date = LISTED_DATE.matcher(value);
        if (!date.find()) {
            return "";
        }
        String dayMonthYear = pad(date.group(1)) + "/" + pad(date.group(2)) + "/" + date.group(3);
        return date.group(4) == null ? dayMonthYear : dayMonthYear + " " + pad(date.group(4)) + ":" + date.group(5);
    }

    static String dateKey(String value) {
        Matcher date = DATE_KEY.matcher(orEmpty(value));
        return date.matches()
                ? date.group(3) + date.group(2) + date.group(1)
                    + firstNonEmpty(date.group(4), "00") + firstNonEmpty(date.group(5), "00")
                : "";
    }

    static String rssDate(String value) {
        Matcher schoolDate = SCHOOL_RSS_DATE.matcher(value);
        if (schoolDate.matches()) {
            int hour = Integer.parseInt(schoolDate.group(4)) % 12
                    + (schoolDate.group(6).equalsIgnoreCase("PM") ? 12 : 0);
            return pad(schoolDate.group(2)) + "/" + pad(schoolDate.group(1)) + "/" + schoolDate.group(3)
                    + " " + pad(Integer.toString(hour)) + ":" + schoolDate.group(5);
        }
        // Intl.DateTimeFormat("vi-VN", {dateStyle:"short", timeStyle:"short"}) uses a two-digit year.
        Instant instant = rssInstant(value);
        return instant == null ? "" : RSS_FORMAT.format(instant.atZone(VIETNAM));
    }

    private static Instant rssInstant(String value) {
        List<DateTimeFormatter> zoned = List.of(DateTimeFormatter.RFC_1123_DATE_TIME, DateTimeFormatter.ISO_OFFSET_DATE_TIME,
                DateTimeFormatter.ofPattern("EEE, dd MMM uuuu HH:mm:ss Z", Locale.ENGLISH));
        for (DateTimeFormatter formatter : zoned) {
            try {
                return ZonedDateTime.parse(value, formatter).toInstant();
            } catch (DateTimeParseException ignored) {
                // Try the next date notation used by the feeds.
            }
        }
        try {
            return LocalDateTime.parse(value).atZone(VIETNAM).toInstant();
        } catch (DateTimeParseException ignored) {
            try {
                return LocalDate.parse(value).atStartOfDay(ZoneId.of("UTC")).toInstant();
            } catch (DateTimeParseException invalid) {
                return null;
            }
        }
    }

    private static String pad(String value) {
        return value.length() == 1 ? "0" + value : value;
    }
}
