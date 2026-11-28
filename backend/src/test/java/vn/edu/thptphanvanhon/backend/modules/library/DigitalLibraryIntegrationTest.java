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
import tools.jackson.databind.ObjectMapper;
import vn.edu.thptphanvanhon.backend.AbstractIntegrationTest;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.library.DigitalLibraryContentProxy.UpstreamKind;
import vn.edu.thptphanvanhon.backend.modules.user.dto.GrantDto;

import java.io.ByteArrayOutputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import java.util.zip.CRC32;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.asyncDispatch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = "app.portal.news-sync.enabled=false")
@AutoConfigureMockMvc
@Transactional
class DigitalLibraryIntegrationTest extends AbstractIntegrationTest {

    private static HttpServer mockUpstream;
    private static int mockPort;
    private static byte[] validMockEpub;
    private static final byte[] SAMPLE_PNG = new byte[]{
            (byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n',
            0, 0, 0, 13, 'I', 'H', 'D', 'R', 0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0
    };
    private static final byte[] SAMPLE_PDF = "%PDF-1.7\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n".getBytes(StandardCharsets.ISO_8859_1);

    @BeforeAll
    static void startMockThirdPartyUpstream() throws Exception {
        validMockEpub = buildMinimalValidEpub();
        mockUpstream = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        mockPort = mockUpstream.getAddress().getPort();

        // 1. Mock GDL direct EPUB endpoint
        mockUpstream.createContext("/wp-json/epub-generator/v1/book/17727", ex -> {
            ex.getResponseHeaders().set("Content-Type", "application/epub+zip");
            ex.sendResponseHeaders(200, validMockEpub.length);
            try (OutputStream os = ex.getResponseBody()) {
                os.write(validMockEpub);
            }
        });

        // 2. Mock GDL broken upstream (503 -> Java translates to 502 Vietnamese message)
        mockUpstream.createContext("/wp-json/epub-generator/v1/book/99999", ex -> {
            byte[] err = "Upstream error".getBytes(StandardCharsets.UTF_8);
            ex.sendResponseHeaders(503, err.length);
            try (OutputStream os = ex.getResponseBody()) {
                os.write(err);
            }
        });

        // 3. Mock NXBGD textbook detail HTML + reader HTML + page PNG
        mockUpstream.createContext("/tap-huan/chi-tiet-sach/toan-10-tap-1.999000111", ex -> {
            String html = "<html><body><a href=\"http://127.0.0.1:" + mockPort
                    + "/tap-huan/doc-sach/toan-10-tap-1.999000111\">Sách học sinh Toán 10</a></body></html>";
            byte[] bytes = html.getBytes(StandardCharsets.UTF_8);
            ex.getResponseHeaders().set("Content-Type", "text/html; charset=utf-8");
            ex.sendResponseHeaders(200, bytes.length);
            try (OutputStream os = ex.getResponseBody()) {
                os.write(bytes);
            }
        });
        mockUpstream.createContext("/tap-huan/doc-sach/toan-10-tap-1.999000111", ex -> {
            String html = "<script>var cfg = { download_book_pages_urls: [\"http://127.0.0.1:" + mockPort
                    + "/storage/upload/sgk/page-001.png\", \"http://127.0.0.1:" + mockPort
                    + "/storage/upload/sgk/page-002.png\"], title: 'Toan 10' };</script>";
            byte[] bytes = html.getBytes(StandardCharsets.UTF_8);
            ex.getResponseHeaders().set("Content-Type", "text/html; charset=utf-8");
            ex.sendResponseHeaders(200, bytes.length);
            try (OutputStream os = ex.getResponseBody()) {
                os.write(bytes);
            }
        });
        mockUpstream.createContext("/storage/upload/sgk/page-001.png", ex -> {
            ex.getResponseHeaders().set("Content-Type", "image/png");
            ex.sendResponseHeaders(200, SAMPLE_PNG.length);
            try (OutputStream os = ex.getResponseBody()) {
                os.write(SAMPLE_PNG);
            }
        });

        // 4. Mock OpenStax SVG cover (with malicious script to verify sanitization) & PDF with Range
        mockUpstream.createContext("/oscms-prodcms/media/cover/physics.svg", ex -> {
            String svg = "<svg xmlns=\"http://www.w3.org/2000/svg\" onload=\"alert(1)\"><script>evil()</script><rect width=\"10\" height=\"10\"/></svg>";
            byte[] bytes = svg.getBytes(StandardCharsets.UTF_8);
            ex.getResponseHeaders().set("Content-Type", "image/svg+xml");
            ex.sendResponseHeaders(200, bytes.length);
            try (OutputStream os = ex.getResponseBody()) {
                os.write(bytes);
            }
        });
        mockUpstream.createContext("/oscms-prodcms/media/documents/physics-test.pdf", ex -> {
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

        mockUpstream.start();
    }

    @AfterAll
    static void stopMockUpstream() {
        if (mockUpstream != null) {
            mockUpstream.stop(0);
        }
    }

    @DynamicPropertySource
    static void registerMockOrigin(DynamicPropertyRegistry registry) {
        registry.add("app.library.test-mock-origin", () -> "http://127.0.0.1:" + mockPort);
        registry.add("app.library.textbook-source-origin", () -> "http://127.0.0.1:" + mockPort);
    }

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired ObjectMapper json;
    @Autowired DigitalLibraryCatalogImporter importer;
    @Autowired DigitalLibraryContentProxy proxy;

    @Test
    void streamsEpubSgkPageAndPdfDirectlyWithoutWritingFilesSupportsRangeBlocksSsrfAndManagesLoans() throws Exception {
        var counts = importer.importDefaultDataDir();
        assertThat(counts.books()).isEqualTo(190);
        assertThat(counts.textbooks()).isEqualTo(219);
        assertThat(counts.textbooksThongNhat()).isEqualTo(139);
        assertThat(counts.textbooksKhac()).isEqualTo(80);
        assertThat(counts.resources()).isEqualTo(8);
        assertThat(counts.capturedRoutes()).isEqualTo(2345);

        // Point test rows at our local mock 3rd-party origin
        String origin = "http://127.0.0.1:" + mockPort;
        jdbc.update("UPDATE lib_books SET epub_url = ? WHERE post_id = 17727",
                origin + "/wp-json/epub-generator/v1/book/17727");
        jdbc.update("""
                INSERT INTO lib_textbooks (id, grade, subject_id, subject_label, series, collection_name, ordinal,
                    publisher, language, title, external_ref, cover_url, source_url)
                VALUES ('999000111', 10, 'TOAN', 'Toán', 'thong-nhat', 'Bộ SGK thống nhất', 99,
                    'Nhà xuất bản Giáo dục Việt Nam', 'Tiếng Việt', 'Toán 10 Mock',
                    '/tap-huan/chi-tiet-sach/toan-10-tap-1.999000111', ?, ?)
                """, origin + "/storage/upload/sgk/page-001.png", origin + "/tap-huan/chi-tiet-sach/toan-10-tap-1.999000111");
        jdbc.update("UPDATE lib_resources SET pdf_url = ?, cover_url = ? WHERE slug = 'physics'",
                origin + "/oscms-prodcms/media/documents/physics-test.pdf",
                origin + "/oscms-prodcms/media/cover/physics.svg");

        // Snapshot temp & data directories BEFORE streaming 1 EPUB + 1 SGK page + 1 PDF
        Path tmpDir = Path.of(System.getProperty("java.io.tmpdir"));
        Path uploadsDir = Path.of("data/uploads");
        Set<Path> tmpBefore = snapshotLibraryArtifacts(tmpDir);
        Set<Path> dataBefore = snapshotLibraryArtifacts(uploadsDir);

        // 1) Read 1 EPUB with Range (206) & out-of-range (416)
        MvcResult epub206 = mvc.perform(get("/api/v1/library/library/books/17727/epub")
                        .header("Range", "bytes=0-15"))
                .andExpect(status().isPartialContent())
                .andExpect(header().string("Accept-Ranges", "bytes"))
                .andExpect(header().string("Content-Type", "application/epub+zip"))
                .andExpect(header().string("Content-Range", "bytes 0-15/" + validMockEpub.length))
                .andReturn();
        assertThat(epub206.getResponse().getContentAsByteArray()).hasSize(16);

        mvc.perform(get("/api/v1/library/library/books/17727/epub").header("Range", "bytes=9999999-"))
                .andExpect(status().isRequestedRangeNotSatisfiable());

        // 2) Read 1 Textbook reader metadata + stream 1 SGK page image (with Range 206)
        mvc.perform(get("/api/v1/library/textbooks/books/999000111/content"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.count").value(2));

        MvcResult sgkPage = mvc.perform(get("/api/v1/library/textbooks/books/999000111/pages/0")
                        .header("Range", "bytes=0-7"))
                .andExpect(status().isPartialContent())
                .andExpect(header().string("Content-Type", "image/png"))
                .andExpect(header().string("Content-Range", "bytes 0-7/" + SAMPLE_PNG.length))
                .andReturn();
        assertThat(sgkPage.getResponse().getContentAsByteArray()).hasSize(8);

        // 3) Stream 1 OpenStax PDF directly to servlet OutputStream + sanitized SVG cover
        MvcResult pdfDone = mvc.perform(get("/api/v1/library/resources/physics/pdf")
                        .header("Range", "bytes=0-9")
                        .param("download", "1"))
                .andExpect(status().isPartialContent())
                .andExpect(header().string("Content-Type", "application/pdf"))
                .andExpect(header().string("Content-Range", "bytes 0-9/" + SAMPLE_PDF.length))
                .andExpect(header().string("Content-Disposition", "attachment; filename=\"physics.pdf\""))
                .andReturn();
        assertThat(pdfDone.getResponse().getContentAsByteArray()).hasSize(10);

        mvc.perform(get("/api/v1/library/resources/physics/pdf").header("Range", "bytes=invalid"))
                .andExpect(status().isRequestedRangeNotSatisfiable());

        String svgCover = mvc.perform(get("/api/v1/library/resources/physics/cover"))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Type", "image/svg+xml"))
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        assertThat(svgCover).doesNotContain("<script").doesNotContain("onload");

        // Verify ZERO files created on disk & ZERO rows in lib_media_cache!
        Set<Path> tmpAfter = snapshotLibraryArtifacts(tmpDir);
        Set<Path> dataAfter = snapshotLibraryArtifacts(uploadsDir);
        tmpAfter.removeAll(tmpBefore);
        dataAfter.removeAll(dataBefore);
        assertThat(tmpAfter).as("No EPUB/PDF/SGK cache files written to java.io.tmpdir").isEmpty();
        assertThat(dataAfter).as("No EPUB/PDF/SGK cache files written to data/uploads").isEmpty();
        Integer mediaCacheRows = jdbc.queryForObject("SELECT count(*) FROM lib_media_cache", Integer.class);
        assertThat(mediaCacheRows).isZero();

        // 4) SSRF Protection: hosts outside the fixed allowlist MUST be rejected (400)
        for (String blockedUrl : List.of(
                "https://evil.example.com/oscms-prodcms/media/documents/physics.pdf",
                "http://169.254.169.254/latest/meta-data/",
                "http://127.0.0.1:8080/actuator/health",
                "https://user:pass@content.digitallibrary.io/wp-content/uploads/a.png",
                "https://content.digitallibrary.io:8443/wp-content/uploads/a.png"
        )) {
            assertThatThrownBy(() -> proxy.validateExternalUrl(blockedUrl, UpstreamKind.OPENSTAX_PDF))
                    .isInstanceOf(DigitalLibraryException.class);
        }
        jdbc.update("UPDATE lib_resources SET pdf_url = 'https://evil.example.com/oscms-prodcms/media/documents/hack.pdf' WHERE slug = 'physics'");
        mvc.perform(get("/api/v1/library/resources/physics/pdf"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").exists());

        // 5) Upstream 5xx error translates to clear Vietnamese 502 Bad Gateway
        jdbc.update("UPDATE lib_books SET epub_url = ?, pages_json = '[]'::jsonb WHERE post_id = 17727",
                origin + "/wp-json/epub-generator/v1/book/99999");
        mvc.perform(get("/api/v1/library/library/books/17727/epub"))
                .andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.error").value("Nguồn EPUB GDL đang gián đoạn."));

        // 6) Catalog, Search, Book Detail parity (licenseEvidence omitted when empty), News, Status, Chat, Digital Loans & Reading Progress
        mvc.perform(get("/api/v1/library/library/books/43445"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.licenseEvidence").isNotEmpty());
        mvc.perform(get("/api/v1/library/library/books/17727"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.licenseEvidence").doesNotExist());
        mvc.perform(get("/api/v1/library/news"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items").isArray())
                .andExpect(jsonPath("$.homeItems").isArray())
                .andExpect(jsonPath("$.failures").isArray());

        mvc.perform(get("/api/v1/library/status"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.catalog_records").value(190))
                .andExpect(jsonPath("$.captured_routes").value(2345))
                .andExpect(jsonPath("$.textbooks_records").value(220))
                .andExpect(jsonPath("$.resources_records").value(8));

        mvc.perform(post("/api/v1/library/chat").contentType(MediaType.APPLICATION_JSON).content("{\"question\":\"Cách mượn sách?\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.answer").isNotEmpty());

        // Regression test for LOI-BE-01 (NF-02): public /api/v1/library/chat enforces 15 req / 600s rate limit (429)
        for (int hit = 1; hit <= 15; hit++) {
            mvc.perform(post("/api/v1/library/chat")
                            .with(req -> { req.setRemoteAddr("198.51.100.77"); return req; })
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"question\":\"Thử giới hạn tần suất\"}"))
                    .andExpect(status().isOk());
        }
        mvc.perform(post("/api/v1/library/chat")
                        .with(req -> { req.setRemoteAddr("198.51.100.77"); return req; })
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"question\":\"Quá ngưỡng\"}"))
                .andExpect(status().isTooManyRequests());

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
                .andExpect(jsonPath("$.data.status").value("ACTIVE"))
                .andReturn().getResponse().getContentAsString();
        long loanId = json.readTree(loanRes).get("data").get("id").asLong();

        mvc.perform(with(put("/api/v1/library/reading-progress/43445").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"pageIndex\":4,\"location\":\"page:5\"}"), pStudent))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.pageIndex").value(4));

        mvc.perform(with(post("/api/v1/library/digital-loans/" + loanId + "/return").with(csrf()), pStudent))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("RETURNED"));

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

    private static Set<Path> snapshotLibraryArtifacts(Path dir) throws Exception {
        if (!Files.isDirectory(dir)) {
            return Set.of();
        }
        try (Stream<Path> s = Files.list(dir)) {
            return s.filter(p -> {
                String n = p.getFileName().toString().toLowerCase();
                return n.endsWith(".epub") || n.endsWith(".pdf") || n.endsWith(".pending")
                        || n.startsWith("gdl-") || n.startsWith("pvh_lib");
            }).collect(Collectors.toSet());
        }
    }

    private static byte[] buildMinimalValidEpub() throws Exception {
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        try (ZipOutputStream zos = new ZipOutputStream(baos, StandardCharsets.UTF_8)) {
            byte[] mime = "application/epub+zip".getBytes(StandardCharsets.UTF_8);
            CRC32 crc = new CRC32();
            crc.update(mime);
            ZipEntry me = new ZipEntry("mimetype");
            me.setMethod(ZipEntry.STORED);
            me.setSize(mime.length);
            me.setCompressedSize(mime.length);
            me.setCrc(crc.getValue());
            zos.putNextEntry(me);
            zos.write(mime);
            zos.closeEntry();

            ZipEntry ce = new ZipEntry("META-INF/container.xml");
            zos.putNextEntry(ce);
            zos.write("<?xml version=\"1.0\"?><container version=\"1.0\" xmlns=\"urn:oasis:names:tc:opendocument:xmlns:container\"><rootfiles><rootfile full-path=\"OEBPS/package.opf\" media-type=\"application/oebps-package+xml\"/></rootfiles></container>".getBytes(StandardCharsets.UTF_8));
            zos.closeEntry();

            ZipEntry pe = new ZipEntry("OEBPS/package.opf");
            zos.putNextEntry(pe);
            zos.write("<?xml version=\"1.0\"?><package version=\"3.0\" xmlns=\"http://www.idpf.org/2007/opf\"><metadata/><manifest/><spine/></package>".getBytes(StandardCharsets.UTF_8));
            zos.closeEntry();
        }
        return baos.toByteArray();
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
