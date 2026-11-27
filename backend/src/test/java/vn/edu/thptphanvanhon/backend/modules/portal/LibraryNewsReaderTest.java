package vn.edu.thptphanvanhon.backend.modules.portal;

import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;

class LibraryNewsReaderTest {

    private final LibraryNewsReader reader = new LibraryNewsReader(mock(NewsSourceHttpClient.class));

    @Test
    void keepsSchoolPostAndPrefersHomepageImage() throws Exception {
        String feed = """
                <rss><channel>
                  <item><title>Kế hoạch hoạt động THPT</title><link>/tin/ct/1/2?x=1</link>
                  <pubDate>11/27/2026 12:30:00 PM</pubDate>
                  <description><![CDATA[<img src="/description.jpg"><p>Nội dung</p>]]></description></item>
                  <item><title>Thực đơn hôm nay</title><link>/tin/ct/1/3</link></item>
                  <item><title>Tin ngoài trường</title><link>https://example.org/tin/ct/1/4</link></item>
                </channel></rss>
                """;
        String home = """
                <a href="/tin/ct/1/2"><img src="/homepage.jpg"></a>
                """;
        assertThat(reader.parse(LibraryNewsReader.Source.SCHOOL, feed, home)).singleElement().satisfies(article -> {
            assertThat(article.title()).isEqualTo("Kế hoạch hoạt động THPT");
            assertThat(article.id()).matches("[a-f0-9]{16}");
            assertThat(article.url()).endsWith("/tin/ct/1/2?x=1");
            assertThat(article.photo()).endsWith("/homepage.jpg");
            assertThat(article.summary()).isEqualTo("Nội dung");
            assertThat(article.date()).isEqualTo("27/11/2026 12:30");
            assertThat(article.timestamp()).isPositive();
        });
    }

    @Test
    void keepsOnlyMinistrySecondaryEducationAndReadsRfcDate() throws Exception {
        String feed = """
                <rss><channel>
                  <item><title>Thi học sinh giỏi quốc gia</title><link>/vi/news/bai-viet.html</link>
                  <pubDate>Tue, 10 Nov 2026 08:11:00 GMT</pubDate>
                  <description><![CDATA[<img src="/bai.jpg">]]></description></item>
                  <item><title>Hội nghị thường niên</title><link>/vi/news/hoi-nghi.html</link></item>
                </channel></rss>
                """;
        var articles = reader.parse(LibraryNewsReader.Source.MINISTRY, feed, "");
        assertThat(articles).singleElement().satisfies(article -> {
            assertThat(article.date()).isEqualTo("10/11/2026 15:11");
            assertThat(article.photo()).isEqualTo("https://vqa.moet.gov.vn/bai.jpg");
        });
        assertThat(LibraryNewsReader.homeItems(articles)).isEqualTo(articles);
    }

    @Test
    void rejectsDtdAndEmptyFeeds() {
        var source = LibraryNewsReader.Source.MINISTRY;
        for (String xml : List.of("<!DOCTYPE rss><rss/>", "<rss><channel/></rss>")) {
            assertThatThrownBy(() -> reader.parse(source, xml, "")).isInstanceOf(IOException.class);
        }
    }
}
