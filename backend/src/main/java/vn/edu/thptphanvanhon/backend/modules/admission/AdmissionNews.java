package vn.edu.thptphanvanhon.backend.modules.admission;

import javax.swing.text.MutableAttributeSet;
import javax.swing.text.html.HTML;
import javax.swing.text.html.HTMLEditorKit;
import javax.swing.text.html.parser.ParserDelegator;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.io.IOException;
import java.io.StringReader;
import java.net.HttpURLConnection;
import java.nio.charset.StandardCharsets;
import java.net.URI;
import java.text.Normalizer;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

@Service
class AdmissionNews {
    static final List<Feed> FEEDS = List.of(
            new Feed("THPT Phan Văn Hớn", URI.create("https://thptphanvanhon.hcm.edu.vn/tuyen-sinh-lop-10/c/99766")),
            new Feed("Văn bản tuyển sinh của Sở · THCS Huỳnh Khương Ninh",
                    URI.create("https://thcshuynhkhuongninh.hcm.edu.vn/van-ban-tuyen-sinh/c/110074")),
            new Feed("Thông tin tuyển sinh của Sở · THCS Hoàng Hoa Thám",
                    URI.create("https://thcshoanghoatham.hcm.edu.vn/xet-tn-tuyen-sinh-10/cmb/108665")));
    private static final Pattern YEAR = Pattern.compile("(?<![0-9])(20[0-9]{2})\\s*[-–—/−]\\s*(?:20)?[0-9]{2}(?![0-9])");
    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;
    private final boolean enabled;

    AdmissionNews(JdbcTemplate jdbc, PlatformTransactionManager manager,
                  @Value("${app.admission.news.enabled:${app.portal.news-sync.enabled:true}}") boolean enabled) {
        this.jdbc = jdbc;
        this.tx = new TransactionTemplate(manager);
        this.enabled = enabled;
    }

    record Feed(String name, URI uri) {}
    record News(long id, String type, int year, String title, String summary, String sourceName, String sourceUrl,
                OffsetDateTime publishedAt, OffsetDateTime fetchedAt) {}
    record Refresh(String source, String status, int found, String message) {}
    private record Item(String type, int year, String title, URI uri) {}

    List<News> list(Integer year, String type) {
        if (type != null && !List.of("ANNOUNCEMENT","SCHEDULE","QUOTA","CUTOFF").contains(type)) {
            throw AdmissionStore.invalid("INVALID_NEWS_TYPE", "Loại thông tin tuyển sinh không hợp lệ.");
        }
        return jdbc.query("""
                SELECT * FROM admission_public_news WHERE (CAST(? AS int) IS NULL OR year=?)
                  AND (CAST(? AS varchar) IS NULL OR type=?)
                ORDER BY year DESC,published_at DESC NULLS LAST,fetched_at DESC,id DESC LIMIT 200
                """, (r, n) -> new News(r.getLong("id"), r.getString("type"), r.getInt("year"), r.getString("title"),
                r.getString("summary"), r.getString("source_name"), r.getString("source_url"),
                r.getObject("published_at", OffsetDateTime.class), r.getObject("fetched_at", OffsetDateTime.class)),
                year, year, type, type);
    }

    @Scheduled(initialDelayString = "${app.admission.news.initial-delay-ms:120000}",
            fixedDelayString = "${app.admission.news.refresh-ms:21600000}")
    void scheduled() {
        if (enabled) refresh();
    }

    List<Refresh> refresh() {
        if (!enabled) return FEEDS.stream().map(feed -> new Refresh(feed.name(), "DISABLED", 0,
                "Nguồn công khai đang tắt.")).toList();
        return FEEDS.stream().map(this::refresh).toList();
    }

    Refresh refresh(Feed feed) {
        try {
            String html = fetch(feed);
            List<Item> items = parse(feed, html);
            if (items.isEmpty()) return new Refresh(feed.name(), "FAILED", 0, "Không nhận được công bố phù hợp.");
            tx.executeWithoutResult(status -> jdbc.batchUpdate("""
                    INSERT INTO admission_public_news(type,year,title,source_name,source_url,fetched_at)
                    VALUES (?,?,?,?,?,now()) ON CONFLICT(source_url,type,year) DO UPDATE
                    SET title=EXCLUDED.title,source_name=EXCLUDED.source_name,fetched_at=EXCLUDED.fetched_at,seed_key=NULL
                    """, items.stream().map(i -> new Object[]{i.type(), i.year(), i.title(), feed.name(), i.uri().toString()}).toList()));
            return new Refresh(feed.name(), "SUCCESS", items.size(), null);
        } catch (IOException | IllegalArgumentException ex) {
            return new Refresh(feed.name(), "FAILED", 0, "Nguồn công khai tạm thời không truy cập được.");
        }
    }

    String fetch(Feed feed) throws IOException {
        var connection = (HttpURLConnection) feed.uri().toURL().openConnection();
        connection.setConnectTimeout(4000);
        connection.setReadTimeout(7000);
        connection.setInstanceFollowRedirects(false);
        connection.setRequestProperty("Accept", "text/html");
        try {
            if (connection.getResponseCode() != 200) throw new IOException("Nguồn không trả trang công khai.");
            try (var stream = connection.getInputStream()) {
                int limit = 2 * 1024 * 1024;
                byte[] bytes = stream.readNBytes(limit + 1);
                if (bytes.length > limit) throw new IOException("Trang công khai quá lớn.");
                return new String(bytes, StandardCharsets.UTF_8);
            }
        } finally {
            connection.disconnect();
        }
    }

    private record Link(String href, String title) {}

    private static List<Link> links(String html) throws IOException {
        var links = new ArrayList<Link>();
        new ParserDelegator().parse(new StringReader(html), new HTMLEditorKit.ParserCallback() {
            private String href;
            private final StringBuilder title = new StringBuilder();

            @Override public void handleStartTag(HTML.Tag tag, MutableAttributeSet attributes, int pos) {
                if (tag == HTML.Tag.A) {
                    href = (String) attributes.getAttribute(HTML.Attribute.HREF);
                    title.setLength(0);
                }
            }

            @Override public void handleText(char[] data, int pos) {
                if (href != null) title.append(data);
            }

            @Override public void handleEndTag(HTML.Tag tag, int pos) {
                if (tag == HTML.Tag.A && href != null) {
                    links.add(new Link(href, title.toString().strip()));
                    href = null;
                }
            }
        }, true);
        return links;
    }

    private static List<Item> parse(Feed feed, String html) throws IOException {
        var items = new LinkedHashMap<URI, Item>();
        for (var link : links(html)) {
            String title = link.title();
            if (title.length() < 15 || title.length() > 400) continue;
            String normalized = Normalizer.normalize(title.toLowerCase(Locale.ROOT), Normalizer.Form.NFD)
                    .replaceAll("\\p{M}", "").replace('đ', 'd');
            if (!(normalized.contains("tuyen sinh") || normalized.contains("diem chuan")
                    || normalized.contains("diem trung tuyen"))
                    || !(normalized.contains("lop 10") || normalized.contains("tuyen sinh 10"))
                    || normalized.contains("tra cuu") || normalized.contains("danh sach")
                    || normalized.contains("ket qua thi") || normalized.contains("so bao danh")) continue;
            var year = YEAR.matcher(title);
            if (!year.find()) continue;
            String type;
            if (normalized.contains("diem chuan") || normalized.contains("diem trung tuyen")) type = "CUTOFF";
            else if (normalized.contains("chi tieu")) type = "QUOTA";
            else if (normalized.contains("lich") || normalized.contains("thoi gian")) type = "SCHEDULE";
            else type = "ANNOUNCEMENT";
            URI article;
            try {
                article = feed.uri().resolve(link.href());
            } catch (IllegalArgumentException ex) {
                continue;
            }
            if (!"https".equals(article.getScheme()) || !feed.uri().getHost().equals(article.getHost())
                    || article.getRawQuery() != null || article.getFragment() != null || article.getUserInfo() != null
                    || article.getPath() == null || !article.getPath().matches(".+/(ct|ctfull|vbct|vbctmb)/[0-9]+/[0-9]+/?")
                    || article.toString().length() > 1000) continue;
            items.putIfAbsent(article, new Item(type, Integer.parseInt(year.group(1)), title, article));
            if (items.size() >= 100) break;
        }
        return new ArrayList<>(items.values());
    }
}
