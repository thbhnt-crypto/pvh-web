package vn.edu.thptphanvanhon.backend.modules.portal;

import java.net.URI;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Predicate;
import java.util.regex.MatchResult;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import static vn.edu.thptphanvanhon.backend.modules.portal.NewsSourceRegistry.SCHOOL;
import static vn.edu.thptphanvanhon.backend.modules.portal.NewsSourceRegistry.Source;
import static vn.edu.thptphanvanhon.backend.modules.portal.PortalMarkup.*;

public final class OfficialNewsParser {

    private static final Pattern RSS_ROOT = insensitive("<(?:rss|channel)\\b");
    private static final Pattern RSS_ITEM = insensitive("<item(?:\\s[^>]*)?>([\\s\\S]*?)</item>");
    private static final Pattern SCHOOL_TIME_SUFFIX = Pattern.compile("\\s*\\d{1,2}:\\d{2}\\s*·\\s*\\d{1,2}/\\d{1,2}/\\d{4}\\s*$");
    private static final Pattern GENERIC_SCHOOL_TITLE = insensitive("^(xem (chi tiết|thêm|tất cả)|tải (về|file)|đọc thêm)$");
    private static final Pattern TIME = insensitive("(<time\\b[^>]*>[\\s\\S]*?</time>)");
    private static final Pattern SCHOOL_HEADLINE = insensitive("<h[1-4]\\b[^>]*>([\\s\\S]*?)</h[1-4]>");
    private static final Pattern YOUTH_HEADLINE = insensitive("<h[2-6]\\b[^>]*>([\\s\\S]*?)</h[2-6]>");
    private static final Pattern CITY_YOUTH_PATH = Pattern.compile("/tin-tuc/[^/]+");
    private static final Pattern YOUTH_PATH = Pattern.compile("/chi-tiet/[\\w-]+-\\d+");
    private static final Pattern SAFETY_TIME = insensitive("class=[\"'][^\"']*(?:qidate|qitime|\\btime\\b)[^\"']*[\"'][^>]*>([^<]*)<");
    private static final Pattern HEALTH_DATE = Pattern.compile("(\\d{1,2}:\\d{2}\\s*-\\s*\\d{1,2}/\\d{1,2}/\\d{4})");
    private static final Pattern HEALTH_PATH = insensitive("/[^/]+\\.html");
    private static final Pattern CULTURE_PATH = Pattern.compile("/[\\w-]+/[\\w-]+(?:\\.html|-\\d+)");
    private static final Pattern DOCUMENT_ROW = insensitive("<tr\\b[^>]*>([\\s\\S]*?)</tr>");
    private static final Pattern DOCUMENT_DATE = Pattern.compile("\\b\\d{1,2}/\\d{1,2}/\\d{4}(?:\\s+\\d{1,2}:\\d{2})?");
    private static final Pattern EARLY_EDUCATION = insensitive("mầm non|nhà trẻ");
    private static final Pattern DEPARTMENT_TAB = insensitive("<div\\b[^>]*\\bid\\s*=\\s*[\"']tab([1-5])[\"'][^>]*>");
    private static final Pattern DEPARTMENT_ROW = insensitive("<p\\b[^>]*class=[\"'][^\"']*\\blistitem\\b[^\"']*[\"'][^>]*>([\\s\\S]*?)</p>");
    private static final Pattern DEPARTMENT_DATE = insensitive("<span\\b[^>]*class=[\"'][^\"']*\\btime\\b[^\"']*[\"'][^>]*>([\\s\\S]*?)</span>");
    private static final Pattern META = insensitive("<meta\\b([^>]+)>");
    private static final Pattern IFRAME = insensitive("<iframe\\b([^>]+)>");
    private static final Pattern YOUTUBE = Pattern.compile("^/embed/([A-Za-z0-9_-]{11})$");

    public List<PortalNewsArticle> parse(NewsSourceRegistry.Feed feed, String content) {
        Source source = feed.source();
        return switch (source.reader()) {
            case SCHOOL_RSS -> schoolRss(content, source);
            case MINISTRY_RSS -> ministryRss(content, source);
            case DEPARTMENT_HOME -> departmentHome(content, feed.cityMode());
            case DOCUMENT_TABLE -> cityDocuments(content, source);
            case SCHOOL_SECTION -> schoolSection(content, source);
            case YOUTH_LIST -> youth(content, source);
            case SCHOOL_SAFETY -> schoolSafety(content, source);
            case HEALTH_LIST -> health(content, source);
            case CULTURE_LIST -> culture(content, source);
        };
    }

    private static Stream<String> rssItems(String xml) {
        if (!RSS_ROOT.matcher(xml).find()) {
            throw new IllegalArgumentException("Nguồn RSS không hợp lệ");
        }
        return RSS_ITEM.matcher(xml).results().map(item -> item.group(1));
    }

    private static String rssField(String row, String name) {
        return first(insensitive("<" + name + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + name + ">"), row);
    }

    private static List<PortalNewsArticle> schoolRss(String xml, Source source) {
        return rssItems(xml).limit(45).map(row -> {
            URI url = url(plain(rssField(row, "link")), SCHOOL, SCHOOL.getHost()::equals);
            if (url == null) {
                return null;
            }
            Matcher path = ARTICLE_PATH.matcher(url.getRawPath());
            String title = SCHOOL_TIME_SUFFIX.matcher(plain(rssField(row, "title"))).replaceFirst("").trim();
            if (!path.find() || title.length() < 9 || GENERIC_SCHOOL_TITLE.matcher(title).matches()) {
                return null;
            }
            String description = plain(plain(rssField(row, "description")));
            String[] words = description.split(" ");
            String summary = words.length > 22 ? String.join(" ", Arrays.copyOf(words, 22)) + "…" : description;
            return new PortalNewsArticle(path.group(2), path.group(1), title, withoutQuery(url).toString(), null,
                    rssDate(plain(rssField(row, "pubDate"))), summary, source.displayName(), null, null, null, null, null, null);
        }).filter(Objects::nonNull).toList();
    }

    private static List<PortalNewsArticle> ministryRss(String xml, Source source) {
        return rssItems(xml).map(row -> {
            String title = plain(decode(rssField(row, "title")).trim());
            URI url = url(decode(rssField(row, "link")).trim(), source.url(), source.url().getHost()::equals);
            if (url == null || !url.getRawPath().startsWith("/vi/news/") || !OfficialNewsSections.relevantEducation(title)) {
                return null;
            }
            String description = decode(rssField(row, "description")).trim();
            Link firstLink = links(description).stream().findFirst().orElse(null);
            String image = firstNonEmpty(firstLink == null ? null : firstLink.image(), attrs(first(IMG, description)).get("src"));
            URI cover = url(image, source.url(), source.url().getHost()::equals);
            return external(url, title, listedDate(rssDate(decode(rssField(row, "pubDate")).trim())), source, cover);
        }).filter(Objects::nonNull).toList();
    }

    private static List<PortalNewsArticle> schoolSection(String html, Source source) {
        return Stream.concat(fragments(html, "qi-cm-nb").stream(), fragments(html, "qi-tlq-the").stream())
                .map(card -> {
                    Link article = links(first(SCHOOL_HEADLINE, card)).stream().findFirst().orElse(null);
                    URI url = url(article == null ? null : article.href(), source.url(), source.url().getHost()::equals);
                    if (url == null || !url.getRawPath().startsWith(source.pathPrefix())
                            || !ARTICLE_PATH.matcher(url.getRawPath()).find() || orEmpty(article.title()).isEmpty()) {
                        return null;
                    }
                    String image = links(card).stream().map(Link::image).filter(value -> !orEmpty(value).isEmpty())
                            .findFirst().orElse(null);
                    return external(url, article.title(), listedDate(plain(first(TIME, card))), source,
                            schoolPicture(image, source.url()));
                }).filter(Objects::nonNull).limit(14).toList();
    }

    private static List<PortalNewsArticle> schoolSafety(String html, Source source) {
        Map<String, PortalNewsArticle> records = new LinkedHashMap<>();
        for (MatchResult anchor : ANCHOR.matcher(html).results().toList()) {
            Map<String, String> values = attrs(anchor.group(1));
            String title = firstNonEmpty(values.get("title"), plain(anchor.group(2))).trim();
            URI url = url(values.get("href"), source.url(), source.url().getHost()::equals);
            if (url == null || title.length() < 20 || OfficialNewsSections.awarenessTopic(title).isEmpty()) {
                continue;
            }
            Matcher path = ARTICLE_PATH.matcher(url.getRawPath());
            if (!path.find()) {
                continue;
            }
            String key = path.group(2);
            PortalNewsArticle previous = records.get(key);
            String near = html.substring(anchor.end(), Math.min(html.length(), anchor.end() + 650));
            String date = firstNonEmpty(listedDate(first(SAFETY_TIME, near)), previous == null ? "" : previous.date());
            String image = attrs(first(IMG, anchor.group(2))).get("src");
            String photo = firstNonEmpty(schoolPicture(image, source.url()), previous == null ? "" : previous.photo());
            records.put(key, external(url, title, date, source, photo));
        }
        return records.values().stream().limit(14).toList();
    }

    private static List<PortalNewsArticle> cityDocuments(String html, Source source) {
        return DOCUMENT_ROW.matcher(html).results().map(row -> {
            Link document = links(row.group(1)).stream()
                    .filter(link -> DOCUMENT_PATH.matcher(orEmpty(link.href())).find()).findFirst().orElse(null);
            URI url = url(document == null ? null : document.href(), source.url(),
                    host -> schoolNetwork(host) || host.equals("hcm.edu.vn"));
            if (url == null || orEmpty(document.title()).isEmpty() || EARLY_EDUCATION.matcher(document.title()).find()) {
                return null;
            }
            String date = DOCUMENT_DATE.matcher(row.group(1)).results()
                    .map(MatchResult::group).reduce((earlier, later) -> later).orElse("");
            return external(url, document.title(), listedDate(date), source, "");
        }).filter(Objects::nonNull).toList();
    }

    private static List<PortalNewsArticle> youth(String html, Source source) {
        boolean city = source == Source.YOUTH_CITY;
        Pattern path = city ? CITY_YOUTH_PATH : YOUTH_PATH;
        String host = source.url().getHost();
        Map<String, PortalNewsArticle> posts = new LinkedHashMap<>();
        for (MatchResult anchor : ANCHOR.matcher(html).results().toList()) {
            Map<String, String> values = attrs(anchor.group(1));
            URI url = url(values.get("href"), source.url(), host::equals);
            if (url == null || !path.matcher(url.getRawPath()).matches()) {
                continue;
            }
            String body = anchor.group(2);
            String title = plain(firstNonEmpty(first(YOUTH_HEADLINE, body), firstNonEmpty(values.get("title"), body)));
            if (title.isEmpty() || title.length() > 235 || !OfficialNewsSections.relevantYouth(title)) {
                continue;
            }
            URI image = url(attrs(first(IMG, body)).get("src"), source.url(),
                    candidate -> host.equals(candidate) || city && candidate.equals("government.cdn.myaloha.com.vn"));
            String snippet = html.substring(anchor.start(), Math.min(html.length(), anchor.end() + 230));
            PortalNewsArticle previous = posts.get(url.toString());
            if (previous == null || image != null && previous.photo().isEmpty()) {
                String date = firstNonEmpty(listedDate(plain(snippet)), previous == null ? "" : previous.date());
                posts.put(url.toString(), external(url, title, date, source, image));
            }
        }
        return posts.values().stream().limit(12).toList();
    }

    private static List<PortalNewsArticle> health(String html, Source source) {
        Predicate<String> allowed = host -> host.equals("hcdc.vn") || host.equals("www.hcdc.vn");
        return fragments(html, "entry").stream().map(card -> {
            Link article = fragments(card, "entry__title").stream().findFirst()
                    .flatMap(fragment -> links(fragment).stream().findFirst()).orElse(null);
            URI url = url(article == null ? null : article.href(), source.url(), allowed);
            if (url == null || !HEALTH_PATH.matcher(url.getRawPath()).matches() || orEmpty(article.title()).isEmpty()) {
                return null;
            }
            Map<String, String> image = attrs(first(IMG, card));
            URI cover = url(firstNonEmpty(image.get("data-src"), image.get("src")), source.url(), allowed);
            return external(url, article.title(), listedDate(plain(first(HEALTH_DATE, card))), source, cover);
        }).filter(Objects::nonNull).limit(12).toList();
    }

    private static List<PortalNewsArticle> culture(String html, Source source) {
        Map<String, PortalNewsArticle> found = new LinkedHashMap<>();
        for (MatchResult anchor : ANCHOR.matcher(html).results().toList()) {
            Map<String, String> values = attrs(anchor.group(1));
            URI url = url(values.get("href"), source.url(), source.url().getHost()::equals);
            String title = firstNonEmpty(values.get("title"), plain(anchor.group(2)));
            if (url == null || !CULTURE_PATH.matcher(url.getRawPath()).matches() || title.length() < 20 || title.equals("Xem chi tiết")) {
                continue;
            }
            URI address = withoutQuery(url);
            Map<String, String> img = attrs(first(IMG, anchor.group(2)));
            String image = publishedPicture(firstNonEmpty(img.get("data-original"), img.get("data-src")), source.url());
            PortalNewsArticle previous = found.get(address.toString());
            found.put(address.toString(), external(address, title, "", source,
                    firstNonEmpty(image, previous == null ? "" : previous.photo())));
        }
        return found.values().stream().limit(15).toList();
    }

    private static List<PortalNewsArticle> departmentHome(String html, NewsSourceRegistry.CityMode mode) {
        Map<String, List<PortalNewsArticle>> tabs = new LinkedHashMap<>();
        List<MatchResult> starts = DEPARTMENT_TAB.matcher(html).results().toList();
        for (int index = 0; index < starts.size(); index++) {
            MatchResult start = starts.get(index);
            int end = index + 1 < starts.size() ? starts.get(index + 1).start() : html.length();
            tabs.put(start.group(1), DEPARTMENT_ROW.matcher(html.substring(start.end(), end)).results()
                    .limit(10).map(row -> departmentRow(row.group(1))).filter(Objects::nonNull).toList());
        }
        List<PortalNewsArticle> news = Stream.concat(tabs.getOrDefault("1", List.of()).stream(),
                tabs.getOrDefault("2", List.of()).stream()).toList();
        List<PortalNewsArticle> documents = tabs.getOrDefault("4", List.of());
        return switch (mode) {
            case NEWS -> news.stream().filter(article -> OfficialNewsSections.relevantEducation(article.title())).toList();
            case INVITATIONS -> tabs.getOrDefault("3", List.of()).stream()
                    .filter(article -> OfficialNewsSections.relevantEducation(article.title())).toList();
            case AWARENESS -> Stream.concat(news.stream(), documents.stream())
                    .filter(article -> !OfficialNewsSections.awarenessTopic(article.title()).isEmpty()).toList();
            case DOCUMENTS -> documents.stream().filter(article ->
                    !OfficialNewsSections.documentFields(article.title()).documentType().isEmpty()
                            || DOCUMENT_PATH.matcher(URI.create(article.href()).getRawPath()).find()).toList();
        };
    }

    private static PortalNewsArticle departmentRow(String row) {
        Link link = links(row).stream().findFirst().orElse(null);
        URI url = url(link == null ? null : link.href(), SCHOOL, host -> schoolNetwork(host) && !SCHOOL.getHost().equals(host));
        if (url == null || orEmpty(link.title()).isEmpty() || !ARTICLE_PATH.matcher(url.getRawPath()).find()) {
            return null;
        }
        return external(url, link.title(), listedDate(plain(first(DEPARTMENT_DATE, row))), Source.CITY, "");
    }

    public String publishedCover(String html, URI article) {
        List<String> candidates = new ArrayList<>();
        for (String cssClass : List.of("figure-img", "qicontentdetail", "entry-content")) {
            for (String fragment : fragments(html, cssClass)) {
                IMG.matcher(fragment).results().map(match -> imageCandidate(attrs(match.group(1)))).forEach(candidates::add);
            }
        }
        for (MatchResult match : IMG.matcher(html).results().toList()) {
            Map<String, String> image = attrs(match.group(1));
            if (List.of(image.getOrDefault("class", "").split("\\s+")).contains("cms-photo")) {
                candidates.add(imageCandidate(image));
            }
        }
        META.matcher(html).results().map(match -> attrs(match.group(1)))
                .filter(meta -> "og:image".equalsIgnoreCase(firstNonEmpty(meta.get("property"), meta.get("name"))))
                .findFirst().ifPresent(meta -> candidates.add(meta.get("content")));
        for (String candidate : candidates) {
            String photo = publishedPicture(candidate, article);
            if (photo != null) {
                return photo;
            }
        }
        for (MatchResult frame : IFRAME.matcher(html).results().toList()) {
            URI embed = url(attrs(frame.group(1)).get("src"), article,
                    host -> List.of("youtube.com", "www.youtube.com", "www.youtube-nocookie.com").contains(host));
            String id = embed == null ? "" : first(YOUTUBE, embed.getRawPath());
            if (!id.isEmpty()) {
                return "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg";
            }
        }
        return null;
    }

    private static String imageCandidate(Map<String, String> image) {
        return firstNonEmpty(image.get("data-src"), image.get("src"));
    }

    private static PortalNewsArticle external(URI url, String title, String date, Source source, URI photo) {
        return external(url, title, date, source, photo == null ? "" : photo.toString());
    }

    private static PortalNewsArticle external(URI url, String title, String date, Source source, String photo) {
        return new PortalNewsArticle(url.getHost() + url.getRawPath(), null,
                Normalizer.normalize(title.trim(), Normalizer.Form.NFC), url.toString(), orEmpty(photo), date, null,
                source.displayName(), true, null, null, null, null, null);
    }
}
