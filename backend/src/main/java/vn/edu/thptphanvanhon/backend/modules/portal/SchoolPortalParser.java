package vn.edu.thptphanvanhon.backend.modules.portal;

import java.net.URI;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.regex.MatchResult;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import static vn.edu.thptphanvanhon.backend.modules.portal.NewsSourceRegistry.SCHOOL;
import static vn.edu.thptphanvanhon.backend.modules.portal.PortalJson.fields;
import static vn.edu.thptphanvanhon.backend.modules.portal.PortalMarkup.*;

final class SchoolPortalParser {

    private static final Map<String, List<String>> CHILD_SECTIONS = Map.of(
            "99749", List.of("99762", "99805", "99763", "99806", "99807"), "99765", List.of("99783", "100673"),
            "99753", List.of("99964", "100309"), "99754", List.of("99782"));
    private static final Map<String, String> DEPARTMENT = Map.of("tab1", "Tin tức", "tab2", "Thông báo",
            "tab3", "Thư mời", "tab4", "Văn bản", "tab5", "Nhắc việc");
    static final Map<String, List<String>> SERVICES = Map.of(
            "/DSLichCongTacTuan", List.of("nam", "thang", "tuanthang", "tuannam", "key"),
            "/Thutuchanhchinh", List.of("capdo", "id", "thamquyen", "key", "sohoso"),
            "/CongKhaiCoSoGiaoDuc", List.of("key", "phong", "loaitruong", "loaihinh"),
            "/Hoidap", List.of(), "/Thuvienanh", List.of(), "/cocautochuc", List.of(),
            "/bando", List.of(), "/lienhe", List.of(), "/videocate", List.of());
    private static final List<String> STAT_NAMES = List.of("Tổng lượt truy cập", "Đang online", "Hôm nay", "Hôm qua",
            "Tuần này", "Tuần trước", "Tháng này", "Tháng trước");

    static final Pattern SECTION = Pattern.compile("/c/(\\d+)/?$");
    private static final Pattern DOCUMENT_SECTION = Pattern.compile("/vbplus/(\\d+)/");
    private static final Pattern ARCHIVE = insensitive("/(thongbao|thumoi|bacongkhai)$");
    private static final Pattern HTML = insensitive("<html\\b");
    private static final Pattern TIME_TAG = insensitive("(<time\\b[^>]*>[\\s\\S]*?</time>)");
    private static final Pattern TITLE_SUFFIX = Pattern.compile("\\s*\\d{1,2}:\\d{2}\\s*·\\s*\\d{1,2}/\\d{1,2}/\\d{4}\\s*$");
    private static final Pattern GENERIC = insensitive("^(xem (chi tiết|thêm|tất cả)|tải (về|file)|đọc thêm)$");
    private static final Pattern ARTICLE_DATE = Pattern.compile("(\\d{1,2})/(\\d{1,2})/(\\d{4}).*?(\\d{1,2}:\\d{2})");
    private static final Pattern ARCHIVE_DATE = Pattern.compile("(\\d{1,2}:\\d{2})[^\\d]+(\\d{1,2}/\\d{1,2}/\\d{4})");
    private static final Pattern FILE_COUNT = Pattern.compile("(\\d+)\\s+tệp");
    private static final Pattern FILE_EXT = insensitive("\\.(pdf|docx?|xlsx?)$");
    private static final Pattern PDF_EXT = insensitive("\\.pdf$");
    private static final Pattern WORD_EXT = insensitive("\\.docx?$");
    private static final Pattern IFRAME = insensitive("<iframe\\b([^>]+)>");
    private static final Pattern ANCHOR_OPEN = insensitive("<a\\b([^>]+)>");
    private static final Pattern VIEW_COUNT = insensitive("(<span\\b[^>]*class=[\"'][^\"']*qi-ctt-(?:luot|xem)[^\"']*[\"'][^>]*>[\\s\\S]*?</span>)");
    private static final Pattern QR = insensitive("(data:image/png;base64,[A-Za-z0-9+/=]+)");
    private static final Pattern TAB = insensitive("<div\\b[^>]*\\bid\\s*=\\s*[\"'](tab[1-5])[\"'][^>]*>");
    private static final Pattern TAB_ROW = insensitive("<p\\b[^>]*class=[\"'][^\"']*\\blistitem\\b[^\"']*[\"'][^>]*>([\\s\\S]*?)</p>");
    private static final Pattern TAB_TIME = insensitive("<span\\b[^>]*class=[\"'][^\"']*\\btime\\b[^\"']*[\"'][^>]*>([\\s\\S]*?)</span>");
    private static final Pattern WIDGET_HEADER = insensitive("<div\\b[^>]*class=[\"'][^\"']*\\bqihome_tieudebg\\b[^\"']*[\"'][^>]*>");
    private static final Pattern SELECT = insensitive("<select\\b([^>]*)>([\\s\\S]*?)</select>");
    private static final Pattern OPTION = insensitive("<option\\b([^>]*)>([\\s\\S]*?)</option>");
    private static final Pattern SPAN = insensitive("<span\\b[^>]*>([\\s\\S]*?)</span>");
    private static final Pattern BOLD = insensitive("<b\\b[^>]*>([\\s\\S]*?)</b>");
    private static final Pattern SCRIPT = insensitive("<script\\b[^>]*>[\\s\\S]*?</script>");
    private static final Pattern EMPTY_TEXT = Pattern.compile("(Đơn vị chưa cập nhật[^.]{0,100}\\.|Chưa có tập ảnh[^.]{0,100}\\.|Không tìm thấy (?:kết quả nào|thủ tục phù hợp)|Đang cập nhật)");

    record Detail(String title, String href, String date, String photo, String summary, String views,
                  List<PortalNewsArticle> related, String qr, List<Map<String, Object>> files,
                  List<Map<String, String>> images, List<Map<String, String>> contentLinks) {
        Map<String, Object> json() {
            return fields("title", title, "href", href, "date", date, "photo", photo, "summary", summary,
                    "views", views, "related", PortalJson.articles(related), "qr", qr, "files", files,
                    "images", images, "contentLinks", contentLinks);
        }
    }

    record Category(List<PortalNewsArticle> articles, Map<String, Object> view, PortalNewsArticle article,
                    Detail detail, String checkedAt) {
        Map<String, Object> json() {
            if (article != null) {
                return fields("kind", "article", "article", PortalJson.article(article), "detail", detail.json(),
                        "articles", PortalJson.articles(articles), "checkedAt", checkedAt);
            }
            return fields("kind", "listing", "articles", PortalJson.articles(articles), "view", view,
                    "checkedAt", checkedAt);
        }
    }

    List<PortalNewsArticle> collectArticles(String html) {
        return collectArticles(html, Set.of());
    }

    private List<PortalNewsArticle> collectArticles(String html, Set<String> sectionIds) {
        Map<String, PortalNewsArticle> articles = new LinkedHashMap<>();
        for (Link link : links(html)) {
            PortalNewsArticle article = schoolArticle(link);
            if (article != null && (sectionIds.isEmpty() || sectionIds.contains(article.section()))) {
                articles.merge(article.id(), article, (prior, next) -> prior.photo() == null && next.photo() != null
                        ? withListingFields(prior, prior.date(), next.photo(), prior.fileCount(), prior.summary()) : prior);
            }
        }
        return List.copyOf(articles.values());
    }

    Detail article(String html) {
        List<Map<String, Object>> files = files(html);
        String body = fragment(html, "qicontentdetail");
        String cover = fragment(html, "figure-img");
        Map<String, Map<String, String>> images = new LinkedHashMap<>();
        IMG.matcher(cover + body).results().forEach(image -> {
            Map<String, String> data = attrs(image.group(1));
            String src = schoolPicture(data.get("src"), SCHOOL);
            if (src != null) {
                images.put(src, Map.of("src", src, "alt", orEmpty(data.get("alt"))));
            }
        });
        String primary = images.isEmpty() ? schoolPicture(meta(html, "og:image"), SCHOOL) : images.keySet().iterator().next();
        String summary = clip(firstNonEmpty(meta(html, "og:description"),
                firstNonEmpty(meta(html, "description"), plain(body))));
        List<Map<String, String>> contentLinks = links(body).stream().flatMap(link -> {
            URI address = url(link.href(), SCHOOL, host -> true);
            return address != null && !orEmpty(link.title()).isEmpty() && documentAddress(link.href()) == null
                    ? Stream.of(Map.of("title", link.title(), "href", address.toString())) : Stream.empty();
        }).limit(12).toList();
        String qr = ANCHOR_OPEN.matcher(html).results().map(match -> attrs(match.group(1)))
                .filter(attributes -> List.of(orEmpty(attributes.get("class")).split("\\s+")).contains("qi-qr-nho"))
                .findFirst().map(attributes -> orEmpty(attributes.get("href"))).orElse("");
        String related = String.join("\n", fragments(html, "qi-tlq-the"));
        return new Detail(meta(html, "og:title"), meta(html, "og:url"), articleDate(html), primary, summary,
                plain(first(VIEW_COUNT, html)), collectArticles(related).stream().limit(8).toList(),
                qr.length() < 12000 && qr.startsWith("data:image/png;base64,") && QR.matcher(qr).matches() ? qr : "",
                files, List.copyOf(images.values()), contentLinks);
    }

    private List<Map<String, Object>> files(String html) {
        Map<URI, String> documents = new LinkedHashMap<>();
        for (Link link : links(html)) {
            URI address = documentAddress(link.href());
            if (address != null) {
                String title = orEmpty(link.title());
                documents.putIfAbsent(address, title.isEmpty() || title.matches("(?iu)tải về|xem trước") ? filename(address) : title);
            }
        }
        List<Map.Entry<URI, String>> visible = documents.entrySet().stream().limit(8).toList();
        Map<String, String> previewLinks = new LinkedHashMap<>();
        List<String> office = new ArrayList<>();
        IFRAME.matcher(html).results().map(match -> url(attrs(match.group(1)).get("src"), SCHOOL,
                host -> host.equals(SCHOOL.getHost()) || host.equals("view.officeapps.live.com"))).filter(Objects::nonNull)
                .forEach(address -> {
                    if (address.getHost().equals("view.officeapps.live.com") && address.getRawPath().equals("/op/embed.aspx")
                            && documentAddress(PortalUrls.queryValue(address, "src")) != null) {
                        office.add(address.toString());
                    }
                    if (address.getHost().equals(SCHOOL.getHost()) && address.getRawPath().equalsIgnoreCase("/viewfilepdf")) {
                        String pdf = PortalUrls.queryValue(address, "urlpdf");
                        if (pdf != null && !pdf.isEmpty()) {
                            previewLinks.put(pdf.substring(pdf.lastIndexOf('/') + 1), address.toString());
                        }
                    }
                });
        List<String> previews = List.copyOf(previewLinks.values());
        long pdfCount = visible.stream().filter(file -> PDF_EXT.matcher(file.getKey().getRawPath()).find()).count();
        long wordCount = visible.stream().filter(file -> WORD_EXT.matcher(file.getKey().getRawPath()).find()).count();
        int wordOffset = 0;
        int pdfOffset = 0;
        List<Map<String, Object>> result = new ArrayList<>();
        for (var file : visible) {
            String filename = filename(file.getKey());
            var entry = fields("title", file.getValue(), "href", file.getKey().toString());
            if (WORD_EXT.matcher(filename).find() && wordCount == office.size()) {
                entry.put("officePreview", office.get(wordOffset++));
            }
            if (PDF_EXT.matcher(filename).find()) {
                String byName = previewLinks.get(filename);
                if (byName != null) {
                    entry.put("preview", byName);
                } else if (pdfCount == previews.size()) {
                    entry.put("preview", previews.get(pdfOffset));
                }
                pdfOffset++;
                entry.put("pdf", true);
            }
            result.add(entry);
        }
        return List.copyOf(result);
    }

    Category category(String html, URI address) {
        String path = address.getRawPath();
        String section = first(SECTION, path);
        String documentSection = first(DOCUMENT_SECTION, path);
        boolean archive = ARCHIVE.matcher(path).find();
        PortalNewsArticle direct = schoolArticle(new Link(meta(html, "og:url"), meta(html, "og:title"), meta(html, "og:image")));
        if (direct != null && (section.isEmpty() || direct.section().equals(section))) {
            Detail detail = article(html);
            PortalNewsArticle article = withListingFields(direct, detail.date(), detail.photo(), null, direct.summary());
            return new Category(List.of(article), null, article, detail, Instant.now().toString());
        }
        String feature = fragment(html, "qi-cm-nb");
        List<String> cards = Stream.of(feature.isEmpty() ? List.<String>of() : List.of(feature),
                fragments(html, "qi-tlq-the"), fragments(html, "qi-tb-the")).flatMap(List::stream).toList();
        String listing = String.join("\n", cards);
        Set<String> allowedSections = new LinkedHashSet<>(CHILD_SECTIONS.getOrDefault(section, List.of()));
        if (!section.isEmpty()) {
            allowedSections.add(section);
        }
        List<PortalNewsArticle> source = archive || !section.isEmpty()
                ? collectArticles(listing, allowedSections)
                : documentSection.isEmpty() ? List.of() : collectArticles(html).stream()
                    .filter(article -> DOCUMENT_PATH.matcher(article.href()).find()
                            && (documentSection.equals("0") || article.section().equals(documentSection))).toList();
        Map<String, PortalNewsArticle> articles = new LinkedHashMap<>();
        source.forEach(article -> articles.put(URI.create(article.href()).getRawPath(), article));
        for (String card : cards) {
            PortalNewsArticle item = links(card).stream().map(link -> url(link.href(), SCHOOL, host -> true))
                    .filter(Objects::nonNull).map(link -> articles.get(link.getRawPath())).filter(Objects::nonNull)
                    .findFirst().orElse(null);
            if (item == null) {
                continue;
            }
            String photo = firstNonEmpty(item.photo(), schoolPicture(attrs(first(IMG, card)).get("src"), SCHOOL));
            String date = firstNonEmpty(item.date(), articleDate(card));
            Matcher stamp = ARCHIVE_DATE.matcher(plain(fragment(card, "qi-tb-gio")));
            if (archive && stamp.find()) {
                date = stamp.group(2) + " " + stamp.group(1);
            }
            String count = first(FILE_COUNT, plain(card));
            int fileCount = count.isEmpty() ? 0 : Integer.parseInt(count);
            String summary = firstNonEmpty(item.summary(), plain(firstNonEmpty(fragment(card, "qi-tlq-tomtat"),
                    fragment(card, "qi-cm-nb-tomtat"))));
            articles.put(URI.create(item.href()).getRawPath(), withListingFields(item, date, photo, fileCount, summary));
        }
        Map<String, Object> view = !section.isEmpty()
                ? fields("featuredId", collectArticles(feature, allowedSections).stream().map(PortalNewsArticle::id)
                    .findFirst().orElse(""), "search", html.contains("class=\"qi-cm-tim\""), "sort", html.contains("class=\"qi-cm-xep\""))
                : archive ? fields("counts", fragments(html, "qi-tb-so").stream().map(PortalMarkup::plain).toList()) : null;
        return new Category(List.copyOf(articles.values()), view, null, null, Instant.now().toString());
    }

    Map<String, Object> service(String html, URI address) {
        String body = firstNonEmpty(fragment(html, "#MainContent"), html);
        List<Map<String, Object>> selectors = SELECT.matcher(body).results().flatMap(select -> {
            String name = attrs(select.group(1)).get("name");
            if (name == null || !SERVICES.getOrDefault(address.getRawPath(), List.of()).contains(name)) {
                return Stream.empty();
            }
            List<List<String>> options = OPTION.matcher(select.group(2)).results()
                    .map(option -> List.of(orEmpty(attrs(option.group(1)).get("value")), plain(option.group(2)))).toList();
            return Stream.of(fields("name", name, "options", options));
        }).toList();
        List<Map<String, String>> counts = fragments(body, "qi-hd__o-so").stream().map(block ->
                Map.of("label", plain(first(SPAN, block)), "value", plain(first(BOLD, block)))).toList();
        String empty = Stream.of("qi-lh-trong", "qi-hd__khong", "qi-dv-cu-rong")
                .flatMap(name -> fragments(body, name).stream()).map(PortalMarkup::plain).filter(s -> !s.isEmpty())
                .findFirst().orElseGet(() -> first(EMPTY_TEXT, plain(SCRIPT.matcher(body).replaceAll(""))));
        return fields("fields", selectors, "counts", counts, "articles", PortalJson.articles(collectArticles(body)),
                "empty", empty, "checkedAt", Instant.now().toString());
    }

    Map<String, List<Map<String, String>>> department(String html) {
        Map<String, List<Map<String, String>>> result = new LinkedHashMap<>();
        List<MatchResult> tabs = TAB.matcher(html).results().toList();
        for (int index = 0; index < tabs.size(); index++) {
            MatchResult tab = tabs.get(index);
            int end = index + 1 < tabs.size() ? tabs.get(index + 1).start() : html.length();
            List<Map<String, String>> rows = TAB_ROW.matcher(html.substring(tab.end(), end)).results().limit(10)
                    .flatMap(match -> {
                        String row = match.group(1);
                        Link link = links(row).stream().findFirst().orElse(null);
                        URI address = url(link == null ? null : link.href(), SCHOOL,
                                host -> schoolNetwork(host) && !host.equals(SCHOOL.getHost()));
                        return address != null && ARTICLE_PATH.matcher(address.getRawPath()).find() && !orEmpty(link.title()).isEmpty()
                                ? Stream.of(Map.of("title", link.title(), "date", plain(first(TAB_TIME, row)), "href", address.toString()))
                                : Stream.empty();
                    }).toList();
            result.put(DEPARTMENT.get(tab.group(1)), rows);
        }
        return result;
    }

    Map<String, Object> widgets(String html) {
        List<MatchResult> starts = WIDGET_HEADER.matcher(html).results().toList();
        List<String> blocks = new ArrayList<>();
        for (int index = 0; index < starts.size(); index++) {
            blocks.add(html.substring(starts.get(index).start(), index + 1 < starts.size() ? starts.get(index + 1).start() : html.length()));
        }
        String counter = plain(widget(blocks, "Thống kê truy cập"));
        List<Map<String, String>> stats = STAT_NAMES.stream().flatMap(label -> {
            String count = first(insensitive(Pattern.quote(label) + "\\s+([0-9.,]+)"), counter);
            return count.isEmpty() ? Stream.empty() : Stream.of(Map.of("label", label, "value", count));
        }).toList();
        String qr = first(QR, widget(blocks, "Mã QRCODE truy cập web"));
        return fields("stats", stats, "mostRead", PortalJson.articles(collectArticles(widget(blocks, "Đọc nhiều nhất")).stream().limit(6).toList()),
                "qr", qr.length() < 8000 ? qr : "", "focus", PortalJson.articles(collectArticles(widget(blocks, "Tiêu điểm")).stream().limit(8).toList()));
    }

    private static String widget(List<String> blocks, String key) {
        return blocks.stream().filter(block -> plain(block.substring(0, Math.min(block.length(), 500)))
                .toLowerCase(Locale.ROOT).startsWith(key.toLowerCase(Locale.ROOT))).findFirst().orElse("");
    }

    static PortalNewsArticle schoolArticle(Link link) {
        URI address = url(link.href(), SCHOOL, SCHOOL.getHost()::equals);
        if (address == null || orEmpty(link.title()).isEmpty()) {
            return null;
        }
        Matcher path = ARTICLE_PATH.matcher(address.getRawPath());
        String title = TITLE_SUFFIX.matcher(link.title()).replaceFirst("").trim();
        if (!path.find() || title.length() < 9 || GENERIC.matcher(title).matches()) {
            return null;
        }
        return new PortalNewsArticle(path.group(2), path.group(1), title, withoutQuery(address).toString(),
                schoolPicture(link.image(), SCHOOL), "", "", null, null, null, null, null, null, null);
    }

    static PortalNewsArticle withListingFields(PortalNewsArticle item, String date, String photo, Integer fileCount, String summary) {
        return new PortalNewsArticle(item.id(), item.section(), item.title(), item.href(), photo, date, summary,
                item.sourceName(), item.external(), fileCount, item.photoSource(), item.documentType(), item.documentNumber(), item.topic());
    }

    static URI documentAddress(String value) {
        URI address = url(value, SCHOOL, host -> schoolNetwork(host) || host.equals("filethpt.hcm.shieldix.app"));
        return address != null && (FILE_EXT.matcher(address.getRawPath()).find()
                || address.getHost().equals(SCHOOL.getHost()) && address.getRawPath().startsWith("/tai/")) ? address : null;
    }

    private static String filename(URI address) {
        String path = address.getPath();
        return path.substring(path.lastIndexOf('/') + 1);
    }

    private static String articleDate(String html) {
        String card = HTML.matcher(html).find() ? "" : first(TIME_TAG, html);
        String date = plain(firstNonEmpty(fragment(html, "qi-ctt-ngay"), card));
        Matcher parts = ARTICLE_DATE.matcher(date);
        return parts.find() ? "%02d/%02d/%s %s".formatted(Integer.parseInt(parts.group(1)),
                Integer.parseInt(parts.group(2)), parts.group(3), parts.group(4)) : date;
    }

    private static String fragment(String html, String selector) {
        return fragments(html, selector).stream().findFirst().orElse("");
    }

    private static String clip(String text) {
        String[] words = plain(text).split(" ");
        if (words.length <= 22) {
            return String.join(" ", words);
        }
        return String.join(" ", java.util.Arrays.copyOf(words, 22)) + "…";
    }
}
