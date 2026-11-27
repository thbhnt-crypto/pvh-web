package vn.edu.thptphanvanhon.backend.modules.library;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.thptphanvanhon.backend.AbstractIntegrationTest;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.asyncDispatch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@EnabledIfSystemProperty(named = "liveIntegration", matches = "true")
@SpringBootTest(properties = "app.portal.news-sync.enabled=false")
@AutoConfigureMockMvc
@Transactional
class DigitalLibraryLiveUpstreamIntegrationTest extends AbstractIntegrationTest {

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired DigitalLibraryCatalogImporter importer;

    @Test
    void streamsRealThirdPartyEpubTextbookPageAndOpenStaxPdfDirectlyWithZeroDiskFiles() throws Exception {
        importer.importDefaultDataDir();

        Path tmpDir = Path.of(System.getProperty("java.io.tmpdir"));
        Path uploadsDir = Path.of("data/uploads");
        Set<Path> tmpBefore = snapshot(tmpDir);
        Set<Path> uploadsBefore = snapshot(uploadsDir);

        // 1. Real GDL EPUB (postId=43445 builds EPUB3 in memory directly from GDL H5P assets; Range 206)
        MvcResult epub = mvc.perform(get("/api/v1/library/library/books/43445/epub")
                        .header("Range", "bytes=0-63"))
                .andExpect(status().isPartialContent())
                .andExpect(header().string("Content-Type", "application/epub+zip"))
                .andExpect(header().string("Accept-Ranges", "bytes"))
                .andReturn();
        byte[] epubSlice = epub.getResponse().getContentAsByteArray();
        assertThat(epubSlice).hasSize(64);
        assertThat(epubSlice[0]).isEqualTo((byte) 'P');
        assertThat(epubSlice[1]).isEqualTo((byte) 'K');

        // 2. Real NXBGD textbook page image streamed directly from taphuan.nxbgd.vn / cdn3.olm.vn
        MvcResult sgkPage = mvc.perform(get("/api/v1/library/textbooks/books/939855181/pages/0")
                        .header("Range", "bytes=0-31"))
                .andExpect(status().isPartialContent())
                .andReturn();
        assertThat(sgkPage.getResponse().getContentAsByteArray()).hasSize(32);

        // 3. Real OpenStax PDF streamed directly from assets.openstax.org with Range 206
        MvcResult pdfStart = mvc.perform(get("/api/v1/library/resources/physics/pdf")
                        .header("Range", "bytes=0-15"))
                .andExpect(request().asyncStarted())
                .andReturn();
        MvcResult pdfDone = mvc.perform(asyncDispatch(pdfStart))
                .andExpect(status().isPartialContent())
                .andExpect(header().string("Content-Type", "application/pdf"))
                .andReturn();
        byte[] pdfBytes = pdfDone.getResponse().getContentAsByteArray();
        assertThat(pdfBytes).hasSize(16);
        assertThat(new String(pdfBytes, 0, 5)).isEqualTo("%PDF-");

        Set<Path> tmpAfter = snapshot(tmpDir);
        Set<Path> uploadsAfter = snapshot(uploadsDir);
        tmpAfter.removeAll(tmpBefore);
        uploadsAfter.removeAll(uploadsBefore);
        assertThat(tmpAfter).isEmpty();
        assertThat(uploadsAfter).isEmpty();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM lib_media_cache", Integer.class)).isZero();
    }

    private static Set<Path> snapshot(Path dir) throws Exception {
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
}
