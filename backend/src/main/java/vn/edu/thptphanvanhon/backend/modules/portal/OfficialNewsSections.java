package vn.edu.thptphanvanhon.backend.modules.portal;

import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import static java.text.Normalizer.Form.NFC;
import static java.text.Normalizer.normalize;
import static vn.edu.thptphanvanhon.backend.modules.portal.NewsSourceRegistry.*;
import static vn.edu.thptphanvanhon.backend.modules.portal.PortalMarkup.*;

public final class OfficialNewsSections {

    private static final Pattern EDUCATION = insensitive("THPT|học sinh|phổ thông|tuyển sinh|tốt nghiệp|học đường|nhà giáo|giáo viên|thi cử|hướng nghiệp|Olympic|trường học|giáo dục trung học");
    private static final Pattern YOUTH = insensitive("THPT|học sinh|học đường|đoàn trường|trường học|học bổng|tình nguyện trẻ|thanh niên|thanh thiếu niên|nhà giáo");
    private static final Pattern ADMISSIONS = insensitive("lớp\\s*10|tuyển sinh.*THPT|tuyển sinh.*phổ thông");
    private static final String PREVENTION = "Ma túy, HIV/AIDS";
    private static final String LEGAL = "Phổ biến pháp luật";
    private static final List<TopicRule> AWARENESS_TOPICS = List.of(
            new TopicRule(PREVENTION, insensitive("ma t[uú]y|ma tuý|HIV|AIDS|chất gây nghiện|thuốc lá")),
            new TopicRule("An toàn giao thông", insensitive("giao thông|an toàn đến trường|qua đường")),
            new TopicRule("An toàn mạng", insensitive("an toàn mạng|trên không gian mạng|trực tuyến.*lừa đảo|không một mình|bắt nạt mạng|an ninh mạng")),
            new TopicRule("An toàn trường học", insensitive("bạo lực học đường|bắt nạt|phòng cháy|cứu nạn")),
            new TopicRule(LEGAL, insensitive("pháp luật|pháp chế|phiên tòa|trợ giúp pháp lý")));
    private static final List<String> DOCUMENT_TYPES = List.of("Công văn", "Thông tư", "Nghị định", "Quyết định",
            "Kế hoạch", "Thông báo", "Hướng dẫn", "Chỉ thị", "Nghị quyết");
    private static final Pattern DOCUMENT_NUMBER = Pattern.compile("(?<![A-Za-z0-9_])\\d{1,8}(?:/\\d{4})?/[\\p{L}Đ-]{2,35}");

    private OfficialNewsSections() {
    }

    private record TopicRule(String topic, Pattern pattern) {
    }

    public record DocumentFields(String documentType, String documentNumber) {
    }

    public static boolean relevantEducation(String title) {
        return EDUCATION.matcher(title).find();
    }

    public static boolean relevantYouth(String title) {
        return YOUTH.matcher(title).find();
    }

    public static String awarenessTopic(String title) {
        String text = normalize(title, NFC);
        return AWARENESS_TOPICS.stream().filter(rule -> rule.pattern().matcher(text).find())
                .map(TopicRule::topic).findFirst().orElse("");
    }

    public static DocumentFields documentFields(String title) {
        String lower = title.toLowerCase(Locale.ROOT);
        String type = DOCUMENT_TYPES.stream().filter(label -> lower.startsWith(label.toLowerCase(Locale.ROOT)))
                .findFirst().orElse("");
        Matcher number = DOCUMENT_NUMBER.matcher(title);
        return new DocumentFields(type, number.find() ? number.group() : "");
    }

    public static List<PortalNewsArticle> assemble(Section section, List<PortalNewsArticle> school,
                                                   Map<Feed, List<PortalNewsArticle>> parsedFeeds) {
        List<PortalNewsArticle> articles = section.feeds().stream()
                .flatMap(feed -> parsedFeeds.getOrDefault(feed, List.of()).stream()).toList();
        Stream<PortalNewsArticle> updates = joinOfficialArticles(List.of(), articles).stream();
        if (hasTopics(section)) {
            updates = updates.map(article -> article.withTopic(firstNonEmpty(awarenessTopic(article.title()), sourceTopic(article))))
                    .filter(article -> switch (section) {
                        case LEGAL -> LEGAL.equals(article.topic());
                        case PREVENTION -> PREVENTION.equals(article.topic());
                        default -> !article.topic().isEmpty();
                    });
        }
        if (section == Section.ADMISSIONS) {
            updates = updates.filter(article -> ADMISSIONS.matcher(article.title()).find());
        }
        List<PortalNewsArticle> joined = joinOfficialArticles(section == Section.AWARENESS ? List.of() : school, updates.toList());
        if (section == Section.DOCUMENTS) {
            return joined.stream().map(article -> article.withDocumentFields(documentFields(article.title()))).toList();
        }
        if (hasTopics(section)) {
            return joined.stream().map(article -> article.withTopic(firstNonEmpty(article.topic(), awarenessTopic(article.title())))).toList();
        }
        return joined;
    }

    private static boolean hasTopics(Section section) {
        return section == Section.AWARENESS || section == Section.LEGAL || section == Section.PREVENTION;
    }

    private static String sourceTopic(PortalNewsArticle article) {
        if (Source.HEALTH_EDUCATION.displayName().equals(article.sourceName())) {
            return PREVENTION;
        }
        return Source.TRUONG_CHINH_LAW.displayName().equals(article.sourceName()) ? LEGAL : "";
    }

    public static List<PortalNewsArticle> joinOfficialArticles(List<PortalNewsArticle> school, List<PortalNewsArticle> updates) {
        Map<String, PortalNewsArticle> byHref = new LinkedHashMap<>();
        Stream.concat(updates.stream(), school.stream())
                .forEach(article -> byHref.compute(article.href(), (href, previous) -> merge(previous, article)));
        return byHref.values().stream()
                .sorted(Comparator.comparing((PortalNewsArticle article) -> dateKey(article.date())).reversed())
                .toList();
    }

    private static PortalNewsArticle merge(PortalNewsArticle previous, PortalNewsArticle entry) {
        if (previous == null) {
            return new PortalNewsArticle(entry.id(), entry.section(), entry.title(), entry.href(), orEmpty(entry.photo()),
                    orEmpty(entry.date()), entry.summary(), firstNonEmpty(entry.sourceName(), SCHOOL_NAME), entry.external(),
                    entry.fileCount(), entry.photoSource(), entry.documentType(), entry.documentNumber(), entry.topic());
        }
        return new PortalNewsArticle(entry.id(), prefer(entry.section(), previous.section()), entry.title(), entry.href(),
                firstNonEmpty(entry.photo(), previous.photo()), firstNonEmpty(entry.date(), previous.date()),
                prefer(entry.summary(), previous.summary()), firstNonEmpty(entry.sourceName(), previous.sourceName()),
                prefer(entry.external(), previous.external()), prefer(entry.fileCount(), previous.fileCount()),
                prefer(entry.photoSource(), previous.photoSource()), prefer(entry.documentType(), previous.documentType()),
                prefer(entry.documentNumber(), previous.documentNumber()), prefer(entry.topic(), previous.topic()));
    }

    private static <T> T prefer(T current, T previous) {
        return current == null ? previous : current;
    }
}
