package vn.edu.thptphanvanhon.backend.modules.portal;

import org.junit.jupiter.api.Test;

import java.net.URI;
import java.time.Duration;
import java.util.function.Predicate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static vn.edu.thptphanvanhon.backend.modules.portal.NewsSourceRegistry.*;

class OfficialNewsReaderTest {

    private static final URI ADULT_EDUCATION = URI.create("https://gdthuongxuyen.hcm.edu.vn/ct/1/1");
    private static final URI SECONDARY = URI.create("https://gdphothong.hcm.edu.vn/ct/1/2");
    private static final URI UNKNOWN = URI.create("https://another-school.hcm.edu.vn/ct/1/3");
    private static final String MARKUP = """
            <div id="tab1">
              <p class="listitem"><a href="%s">Tập huấn an toàn mạng cho học sinh</a></p>
              <p class="listitem"><a href="%s">Hoạt động an toàn giao thông ở THPT</a></p>
              <p class="listitem"><a href="%s">Sinh hoạt an toàn trường học</a></p>
            </div>
            """.formatted(ADULT_EDUCATION, SECONDARY, UNKNOWN);

    @Test
    void enrichesVerifiedDepartmentHostsOnlyInCityNewsAndRestrictsRedirects() throws Exception {
        NewsSourceHttpClient http = mock(NewsSourceHttpClient.class);
        var reader = new OfficialNewsReader(http, new OfficialNewsParser());
        when(http.page(any(), any(), eq(Duration.ofMillis(7500)), eq("text/html, application/rss+xml, text/xml")))
                .thenAnswer(call -> {
                    URI page = call.getArgument(0);
                    Predicate<URI> mayFetch = call.getArgument(1);
                    assertThat(mayFetch.test(page)).isTrue();
                    assertThat(mayFetch.test(page.resolve("/other/ctfull/1/4"))).isTrue();
                    assertThat(mayFetch.test(page.resolve("/settings"))).isFalse();
                    assertThat(mayFetch.test(page.equals(SECONDARY) ? ADULT_EDUCATION : SECONDARY)).isFalse();
                    return "<meta property='og:image' content='/cover.jpg'>";
                });
        var articles = reader.load(new Feed(Source.CITY, CityMode.NEWS), MARKUP);
        assertThat(articles).extracting(PortalNewsArticle::photo).containsExactly(
                ADULT_EDUCATION.resolve("/cover.jpg").toString(), SECONDARY.resolve("/cover.jpg").toString(), "");
        assertThat(articles).extracting(PortalNewsArticle::photoSource).containsExactly(
                ADULT_EDUCATION.toString(), SECONDARY.toString(), null);
        verify(http, never()).page(eq(UNKNOWN), any(), any(), anyString());
        verify(http, times(2)).page(any(), any(), any(), anyString());
        reader.load(new Feed(Source.CITY, CityMode.AWARENESS), MARKUP);
        verify(http, times(2)).page(any(), any(), any(), anyString());
        verify(http, never()).fetch(any());
    }
}
