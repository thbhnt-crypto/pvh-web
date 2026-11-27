package vn.edu.thptphanvanhon.backend.modules.library;

import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.edu.thptphanvanhon.backend.AbstractIntegrationTest;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.user.dto.GrantDto;

import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = "app.portal.news-sync.enabled=false")
@AutoConfigureMockMvc
@Transactional
class DigitalLibraryIntegrationTest extends AbstractIntegrationTest {

    private static HttpServer mockContentServer;
    private static int mockPort;
    private static final byte[] SAMPLE_EPUB = "PK\u0003\u0004MOCK-EPUB-BYTES-FOR-RANGE-TEST-0123456789".getBytes(StandardCharsets.ISO_8859_1);
    private static final byte[] SAMPLE_PDF = "%PDF-1.7\nMOCK-OPENSTAX-PDF-CONTENT-0123456789ABCDEF".getBytes(StandardCharsets.ISO_8859_1);

    @BeforeAll
    static void startMockContentService() throws Exception {
        mockContentServer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        mockPort = mockContentServer.getAddress().getPort();

        mockContentServer.createContext("/api/library/books/43445/epub", ex -> {
            ex.getResponseHeaders().set("Content-Type", "application/epub+zip");
            ex.sendResponseHeaders(200, SAMPLE_EPUB.length);
            try (OutputStream os = ex.getResponseBody()) {
                os.write(SAMPLE_EPUB);
            }
        });

        mockContentServer.createContext("/api/resources/physics/pdf", ex -> {
            String range = ex.getRequestHeaders().getFirst("Range");
            ex.getResponseHeaders().set("Content-Type", "application/pdf");
            ex.getResponseHeaders().set("Accept-Ranges", "bytes");
            if (range != null && range.startsWith("bytes=0-9")) {
                byte[] slice = Arrays.copyOfRange(SAMPLE_PDF, 0, 10);
                ex.getResponseHeaders().set("Content-Range", "bytes 0-9/" + SAMPLE_PDF.length);
                ex.sendResponseHeaders(206, slice.length);
                try (OutputStream os = ex.getResponseBody()) {
                    os.write(slice);
                }
            } else {
                ex.sendResponseHeaders(200, SAMPLE_PDF.length);
                try (OutputStream os = ex.getResponseBody()) {
                    os.write(SAMPLE_PDF);
                }
            }
        });

        mockContentServer.start();
    }

    @AfterAll
    static void stopMockContentService() {
        if (mockContentServer != null) {
            mockContentServer.stop(0);
        }
    }

    @DynamicPropertySource
    static void registerContentUrl(DynamicPropertyRegistry registry) {
        registry.add("app.library.content-service-url", () -> "http://127.0.0.1:" + mockPort);
    }

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired ObjectMapper json;
    @Autowired DigitalLibraryCatalogImporter importer;

    @Test
    void importsExact190Books219Textbooks8ResourcesAndServesPublicApisRangeLoansProgressAndChat() throws Exception {
        var counts = importer.importDefaultDataDir();
        assertThat(counts.books()).isEqualTo(190);
        assertThat(counts.textbooks()).isEqualTo(219);
        assertThat(counts.textbooksThongNhat()).isEqualTo(139);
        assertThat(counts.textbooksKhac()).isEqualTo(80);
        assertThat(counts.resources()).isEqualTo(8);
        assertThat(counts.capturedRoutes()).isEqualTo(2345);

        // /status đọc số thật từ DB & metadata (không hardcode)
        mvc.perform(get("/api/v1/library/status"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.catalog_records").value(190))
                .andExpect(jsonPath("$.captured_routes").value(2345))
                .andExpect(jsonPath("$.textbooks_records").value(219))
                .andExpect(jsonPath("$.resources_records").value(8))
                .andExpect(jsonPath("$.source").value("Global Digital Library"));

        // Danh mục GDL 190 cuốn & tìm kiếm không dấu & chi tiết sách
        mvc.perform(get("/api/v1/library/library/catalog"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.books.length()").value(190))
                .andExpect(jsonPath("$.books[0].postId").value(43445));

        mvc.perform(get("/api/v1/library/library/search").param("query", "Ong Mật").param("_skip", "0"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.meta.limit").value(20))
                .andExpect(jsonPath("$.books[0].postId").value(43445));

        mvc.perform(get("/api/v1/library/library/books/17727"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.book.publisher").value("StoryWeaver"))
                .andExpect(jsonPath("$.publisher").value("Pratham books"))
                .andExpect(jsonPath("$.pages[0].blocks[0].src").value("/api/v1/library/library/books/17727/media/0/0"));

        mvc.perform(get("/api/v1/library/library/books/999999999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error").value("Không tìm thấy sách."));

        // SGK đủ 6 tổ hợp (47+46+46 = 139 thống nhất; 26+27+27 = 80 bộ khác) & OpenStax 8 học liệu
        mvc.perform(get("/api/v1/library/textbooks/catalog").param("grade", "10").param("collection", "thong-nhat"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.books.length()").value(47));
        mvc.perform(get("/api/v1/library/textbooks/catalog").param("grade", "12").param("collection", "khac"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.books.length()").value(27));
        mvc.perform(get("/api/v1/library/resources/catalog"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.books.length()").value(8));

        // Chuyển tiếp nội dung EPUB & PDF có hỗ trợ Range (206 Partial Content)
        MvcResult epubRange = mvc.perform(get("/api/v1/library/library/books/43445/epub")
                        .header("Range", "bytes=0-11"))
                .andExpect(status().isPartialContent())
                .andExpect(header().string("Accept-Ranges", "bytes"))
                .andExpect(header().string("Content-Type", "application/epub+zip"))
                .andExpect(header().string("Content-Range", "bytes 0-11/" + SAMPLE_EPUB.length))
                .andReturn();
        assertThat(epubRange.getResponse().getContentAsByteArray()).hasSize(12);

        mvc.perform(get("/api/v1/library/resources/physics/pdf").header("Range", "bytes=0-9").param("download", "1"))
                .andExpect(status().isPartialContent())
                .andExpect(header().string("Content-Type", "application/pdf"))
                .andExpect(header().string("Content-Range", "bytes 0-9/" + SAMPLE_PDF.length))
                .andExpect(header().string("Content-Disposition", "attachment; filename=\"physics.pdf\""));

        // POST /chat công khai
        mvc.perform(post("/api/v1/library/chat").contentType(MediaType.APPLICATION_JSON).content("{\"question\":\"Cách mượn sách?\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.answer").isNotEmpty())
                .andExpect(jsonPath("$.data.answer").isNotEmpty());

        // Mượn sách số & lưu tiến độ đọc theo tài khoản trường (POST/PUT có CSRF)
        long studentId = jdbc.queryForObject(
                "INSERT INTO users(username,email,password_hash,full_name) VALUES ('m4_dig_hs','m4_dig_hs@demo.example.test','disabled','HS Sách số') RETURNING id",
                Long.class);
        long librarianId = jdbc.queryForObject(
                "INSERT INTO users(username,email,password_hash,full_name) VALUES ('m4_dig_tt','m4_dig_tt@demo.example.test','disabled','Thủ thư Số') RETURNING id",
                Long.class);
        UserPrincipal pStudent = actor(studentId, "student", "SELF", "self");
        UserPrincipal pLibrarian = actor(librarianId, "thu_thu", "GLOBAL", "*");

        String loanRes = mvc.perform(with(post("/api/v1/library/digital-loans").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"postId\":43445}"), pStudent))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.postId").value(43445))
                .andExpect(jsonPath("$.data.status").value("ACTIVE"))
                .andReturn().getResponse().getContentAsString();
        long loanId = json.readTree(loanRes).get("data").get("id").asLong();

        mvc.perform(with(put("/api/v1/library/reading-progress/43445").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"pageIndex\":4,\"location\":\"page:5\"}"), pStudent))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.pageIndex").value(4));

        // Tải lại vẫn giữ vị trí đọc = 4
        mvc.perform(with(get("/api/v1/library/reading-progress/43445"), pStudent))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.pageIndex").value(4));

        mvc.perform(with(get("/api/v1/library/digital-loans"), pStudent))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].progress.pageIndex").value(4));

        mvc.perform(with(post("/api/v1/library/digital-loans/" + loanId + "/return").with(csrf()), pStudent))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("RETURNED"));

        // Cấu hình thư viện: HS bị chặn 403, Thủ thư cập nhật thành công
        mvc.perform(with(put("/api/v1/library/settings").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"phone\":\"028 1234 5678\",\"address\":\"Địa chỉ mới\"}"), pStudent))
                .andExpect(status().isForbidden());

        mvc.perform(with(put("/api/v1/library/settings").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"phone\":\"028 1234 5678\",\"address\":\"Khu 38ha Đông Hưng Thuận\",\"website\":\"https://thptphanvanhon.hcm.edu.vn/\"}"), pLibrarian))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.contact.phone").value("028 1234 5678"));
    }

    private static UserPrincipal actor(long id, String role, String scopeType, String scopeId) {
        return UserPrincipal.builder()
                .id(id).username("u" + id).fullName("User " + id).status("ACTIVE").securityVersion(1L)
                .grants(List.of(new GrantDto(role, scopeType, scopeId)))
                .permissions(List.of()).authorities(List.of()).build();
    }

    private static MockHttpServletRequestBuilder with(MockHttpServletRequestBuilder req, UserPrincipal actor) {
        return req.with(authentication(new UsernamePasswordAuthenticationToken(actor, null, List.of())));
    }
}
