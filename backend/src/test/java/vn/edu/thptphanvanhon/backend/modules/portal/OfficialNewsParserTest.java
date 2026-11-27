package vn.edu.thptphanvanhon.backend.modules.portal;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.MethodSource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static vn.edu.thptphanvanhon.backend.modules.portal.NewsSourceRegistry.*;

class OfficialNewsParserTest {

    private static final OfficialNewsParser PARSER = new OfficialNewsParser();
    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final String CAPTURES = System.getProperty("portal.test.captures");
    private static final JsonNode EXPECTED = JSON.readTree(read("expected.json"));

    @ParameterizedTest(name = "{0}")
    @MethodSource("feeds")
    void readsSourceExactlyAsNode(Feed feed) {
        var markup = read(fixtureName(feed.source()));
        assertThat(PARSER.parse(feed, markup)).containsExactlyElementsOf(expected("feeds", feed.key()));
    }

    @ParameterizedTest
    @EnumSource(Section.class)
    void assemblesSectionsExactlyAsNode(Section section) {
        Map<Feed, List<PortalNewsArticle>> parsed = section.feeds().stream().collect(Collectors.toMap(
                Function.identity(), feed -> PARSER.parse(feed, read(fixtureName(feed.source())))));
        assertThat(OfficialNewsSections.assemble(section, List.of(), parsed))
                .containsExactlyElementsOf(expected("sections", section.key()));
    }

    @Test
    void fixtureRegistryMatchesNodeFeeds() {
        assertThat(Source.values()).hasSize(14);
        assertThat(Section.values()).hasSize(10);
        assertThat(feeds().map(Feed::key).toList()).containsExactlyInAnyOrderElementsOf(EXPECTED.get("feeds").propertyNames());
        assertThat(Section.DOCUMENTS.paths()).containsExactly("/van-ban/vbplus/99751/0/0/0", "/van-ban/vbplus/0/0/0/0");
        assertThat(Section.VIDEO.paths()).containsExactly("/tin-video/c/99752", "/videocate");
    }

    @Test
    void schoolRssHandlesDocumentsAndRejectsNonRss() {
        Feed feed = new Feed(Source.SCHOOL_DOCUMENTS);
        String rss = """
                <rss><channel>
                  <item><title>Công văn 123/2026/SGDĐT về tuyển sinh</title>
                    <link>http://thptphanvanhon.hcm.edu.vn/van-ban/vbct/99751/57?old=1#section</link>
                    <pubDate>1/2/2026 12:05:33 AM</pubDate>
                    <description>&lt;p&gt;one &amp;amp; two&lt;/p&gt;</description></item>
                  <item><title>Thông báo không thuộc nguồn</title>
                    <link>https://example.org/ct/99751/59</link></item>
                </channel></rss>
                """;
        assertThat(PARSER.parse(feed, rss)).singleElement().satisfies(article -> {
            assertThat(article.id()).isEqualTo("57");
            assertThat(article.section()).isEqualTo("99751");
            assertThat(article.href()).isEqualTo("https://thptphanvanhon.hcm.edu.vn/van-ban/vbct/99751/57");
            assertThat(article.date()).isEqualTo("02/01/2026 00:05");
            assertThat(article.summary()).isEqualTo("one & two");
            assertThat(article.photo()).isNull();
        });
        assertThatThrownBy(() -> PARSER.parse(feed, "<html>service unavailable</html>"))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("RSS");
    }

    @Test
    void picksPublishedCoverInWorkerOrderAndFallsBackToYouTube() {
        URI article = URI.create("https://hssv.hcm.edu.vn/thong-bao/ct/12/34");
        String html = """
                <meta property="og:image" content="/assets/meta.jpg">
                <figure class="figure-img"><img src="/icons/logo.png"></figure>
                <div class="qicontentdetail"><img data-src="/images/anh-chinh.png" src="/images/thumb.jpg"></div>
                <img class="cms-photo" src="/images/other.png">
                """;
        assertThat(PARSER.publishedCover(html, article)).isEqualTo("https://hssv.hcm.edu.vn/images/anh-chinh.png");
        assertThat(PARSER.publishedCover(
                "<iframe src='https://www.youtube-nocookie.com/embed/AbCDeFg_12-'></iframe>", article))
                .isEqualTo("https://i.ytimg.com/vi/AbCDeFg_12-/hqdefault.jpg");
        assertThat(PARSER.publishedCover("<meta property='og:image' content='https://example.org/photo.jpg'>", article)).isNull();
    }

    static Stream<Feed> feeds() {
        return Arrays.stream(Section.values()).flatMap(section -> section.feeds().stream()).distinct();
    }

    private static List<PortalNewsArticle> expected(String group, String key) {
        JsonNode records = Objects.requireNonNull(EXPECTED.get(group).get(key), key);
        return List.of(JSON.treeToValue(records, PortalNewsArticle[].class));
    }

    private static String fixtureName(Source source) {
        String extension = CAPTURES != null ? ".body" : source.kind() == Kind.RSS ? ".xml" : ".html";
        return source.key() + extension;
    }

    private static String read(String name) {
        try {
            if (CAPTURES != null) {
                return Files.readString(Path.of(CAPTURES, name), StandardCharsets.UTF_8);
            }
            try (InputStream input = OfficialNewsParserTest.class.getResourceAsStream("/portal-fixtures/" + name)) {
                return new String(Objects.requireNonNull(input, name).readAllBytes(), StandardCharsets.UTF_8);
            }
        } catch (IOException error) {
            throw new IllegalStateException("Không đọc được fixture " + name, error);
        }
    }
}
