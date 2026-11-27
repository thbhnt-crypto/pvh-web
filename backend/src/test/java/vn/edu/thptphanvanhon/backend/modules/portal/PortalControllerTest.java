package vn.edu.thptphanvanhon.backend.modules.portal;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Set;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class PortalControllerTest {

    private static final String API = "/api/v1/portal";
    private static final String ITEM = "https://thptphanvanhon.hcm.edu.vn/tin/ct/99750/42";
    private static final String PDF = "https://thptphanvanhon.hcm.edu.vn/documents/mau.pdf";
    private static final String COVER = "https://thptphanvanhon.hcm.edu.vn/documents/anh.jpg";
    private static final String HTML = """
            <html><head>
              <meta property="og:title" content="Thông báo của trường">
              <meta property="og:url" content="%s">
              <meta property="og:description" content="Thông báo chung của trường">
            </head><body>
              <div class="qi-ctt-ngay">27/11/2026 12:30</div>
              <div class="qicontentdetail">
                <img src="%s" alt="Bìa thông báo">
                <a href="%s">Tải về</a>
                <a href="/thong-bao">Trang hướng dẫn</a>
              </div>
              <iframe src="/viewfilepdf?urlpdf=mau.pdf"></iframe>
            </body></html>
            """.formatted(ITEM, COVER, PDF);
    private NewsSourceHttpClient http;
    private MockMvc mvc;
    private PortalNewsCatalog news;

    @BeforeEach
    void setUp() throws Exception {
        http = mock(NewsSourceHttpClient.class);
        when(http.page(eq(URI.create(ITEM)), any(), any(), anyString())).thenReturn(HTML);
        news = mock(PortalNewsCatalog.class);
        var school = new SchoolPortalService(news, new PortalSeed(), http);
        mvc = MockMvcBuilders.standaloneSetup(new PortalController(school, news, mock(PortalQuestions.class))).build();
        when(news.section(NewsSourceRegistry.Section.VIDEO, List.of()))
                .thenReturn(new PortalNewsCatalog.SectionResult(List.of(), List.of(), null, true));
        when(news.libraryNews()).thenReturn(new PortalNewsCatalog.LibraryResult(List.of(), List.of(), 0, List.of()));
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "/article?url=https://example.org/ct/1/2", "/article?url=/abc/ct/1/2%3Fx=3",
            "/category?url=/unknown", "/category?url=https://example.org/tin/c/1",
            "/service?path=/not-a-service", "/source-photo?article=https://vqa.moet.gov.vn/not-news.html",
            "/document?article=/tin/ct/1/2&index=8", "/document?article=/tin/ct/1/2&index=0.3"
    })
    void rejectsUnsupportedInputs(String target) throws Exception {
        mvc.perform(get(API + target)).andExpect(status().isBadRequest())
                .andExpect(header().string("Cache-Control", "no-store")).andExpect(jsonPath("$.error").isString());
    }

    @Test
    void readsArticleAndPreservesNestedApiFields() throws Exception {
        mvc.perform(get(API + "/article").param("url", ITEM))
                .andExpect(status().isOk()).andExpect(jsonPath("$.title").value("Thông báo của trường"))
                .andExpect(jsonPath("$.href").value(ITEM)).andExpect(jsonPath("$.date").value("27/11/2026 12:30"))
                .andExpect(jsonPath("$.photo").value(COVER)).andExpect(jsonPath("$.files[0].title").value("mau.pdf"))
                .andExpect(jsonPath("$.files[0].preview").value("https://thptphanvanhon.hcm.edu.vn/viewfilepdf?urlpdf=mau.pdf"))
                .andExpect(jsonPath("$.files[0].pdf").value(true)).andExpect(jsonPath("$.images[0].alt").value("Bìa thông báo"))
                .andExpect(jsonPath("$.contentLinks.length()").value(1));
    }

    @Test
    void servesVerifiedPdfAndPhotoWithHeadersAndSupportsHead() throws Exception {
        byte[] pdf = "%PDF-1.0 test".getBytes(StandardCharsets.US_ASCII);
        byte[] jpeg = {(byte) 255, (byte) 216, 0, 0};
        when(http.binary(eq(URI.create(PDF)), any(), any(), anyString(), anyInt()))
                .thenReturn(new NewsSourceHttpClient.Transfer<>(URI.create(PDF), pdf));
        when(http.binary(eq(URI.create(COVER)), any(), any(), anyString(), anyInt()))
                .thenReturn(new NewsSourceHttpClient.Transfer<>(URI.create(COVER), jpeg));

        mvc.perform(get(API + "/document").param("article", ITEM))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "private, max-age=180"))
                .andExpect(content().contentType("application/pdf")).andExpect(content().bytes(pdf));
        mvc.perform(get(API + "/document").param("article", ITEM).param("index", "2"))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.error").value("Không có tệp PDF này"));
        mvc.perform(get(API + "/source-photo").param("article", ITEM))
                .andExpect(status().isOk()).andExpect(header().string("x-image-source", COVER))
                .andExpect(header().string("x-article-source", ITEM)).andExpect(content().bytes(jpeg));
        mvc.perform(head(API + "/source-photo").param("article", ITEM))
                .andExpect(status().isOk()).andExpect(content().contentType("image/jpeg")).andExpect(content().string(""));
    }

    @Test
    void hiddenArticleDisappearsFromSearchAndDirectRoutes() throws Exception {
        when(http.page(eq(NewsSourceRegistry.SCHOOL.resolve("/Timkiem?key=mau")), any(), any(), anyString()))
                .thenReturn("<a href='" + ITEM + "'>Bản tin dữ liệu kiểm thử</a>");
        mvc.perform(get(API + "/search").param("q", "mau"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.articles.length()").value(1));
        when(news.hiddenUrls(anyList())).thenReturn(Set.of(ITEM));
        when(news.hidden(ITEM)).thenReturn(true);
        mvc.perform(get(API + "/search").param("q", "mau"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.articles.length()").value(0));
        mvc.perform(get(API + "/article").param("url", ITEM)).andExpect(status().isNotFound());
        mvc.perform(get(API + "/source-photo").param("article", ITEM)).andExpect(status().isNotFound());
        mvc.perform(get(API + "/document").param("article", ITEM)).andExpect(status().isNotFound());
    }

    @Test
    void returnsHomeFallbackAndSearchAndServicesShapes() throws Exception {
        when(http.page(any(), any(), any(), anyString())).thenThrow(new java.io.IOException("Nguồn lỗi"));
        mvc.perform(get(API + "/home")).andExpect(status().isOk()).andExpect(jsonPath("$.cached").value(true))
                .andExpect(jsonPath("$.school[0].id").isString()).andExpect(jsonPath("$.partial").doesNotExist());
        mvc.perform(get(API + "/search").param("q", "   ")).andExpect(status().isOk())
                .andExpect(content().json("{\"articles\":[]}"));
        mvc.perform(get(API + "/service").param("path", "/videocate")).andExpect(status().isOk())
                .andExpect(content().json("{\"articles\":[],\"sources\":[],\"checkedAt\":null}"));
        mvc.perform(get(API + "/library-news")).andExpect(status().isOk())
                .andExpect(content().json("{\"items\":[],\"homeItems\":[],\"checkedAt\":0,\"failures\":[]}"));
        mvc.perform(put(API + "/home")).andExpect(status().isMethodNotAllowed())
                .andExpect(content().string("Method not allowed"));
    }
}
