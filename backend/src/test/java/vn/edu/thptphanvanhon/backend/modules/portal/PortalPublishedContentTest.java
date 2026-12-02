package vn.edu.thptphanvanhon.backend.modules.portal;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import vn.edu.thptphanvanhon.backend.core.storage.FileStorageService;
import vn.edu.thptphanvanhon.backend.core.storage.StoredFile;
import vn.edu.thptphanvanhon.backend.core.storage.StoredFileRepository;
import vn.edu.thptphanvanhon.backend.modules.content.entity.ContentCategory;
import vn.edu.thptphanvanhon.backend.modules.content.entity.ContentPost;
import vn.edu.thptphanvanhon.backend.modules.content.entity.GalleryItem;
import vn.edu.thptphanvanhon.backend.modules.content.repository.ContentPostRepository;
import vn.edu.thptphanvanhon.backend.modules.content.repository.GalleryRepository;
import vn.edu.thptphanvanhon.backend.modules.portal.NewsSourceRegistry.Section;
import vn.edu.thptphanvanhon.backend.modules.user.entity.User;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.net.URI;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.head;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class PortalPublishedContentTest {

    private static final String API = "/api/v1/portal";

    private ContentPostRepository posts;
    private GalleryRepository gallery;
    private UserRepository users;
    private StoredFileRepository files;
    private FileStorageService storage;
    private NewsSourceHttpClient http;
    private PortalNewsCatalog news;
    private MockMvc mvc;

    private UUID coverId;
    private UUID galleryPhotoId;
    private ContentPost stemPost;
    private GalleryItem stemVideo;
    private GalleryItem stemPhoto;

    @BeforeEach
    void setUp() {
        posts = mock(ContentPostRepository.class);
        gallery = mock(GalleryRepository.class);
        users = mock(UserRepository.class);
        files = mock(StoredFileRepository.class);
        storage = mock(FileStorageService.class);
        http = mock(NewsSourceHttpClient.class);
        news = mock(PortalNewsCatalog.class);

        when(news.hiddenUrls(anyList())).thenReturn(Set.of());
        when(news.section(any(), anyList())).thenAnswer(invocation -> {
            Section section = invocation.getArgument(0);
            List<PortalNewsArticle> local = invocation.getArgument(1);
            return new PortalNewsCatalog.SectionResult(
                    OfficialNewsSections.assemble(section, local, java.util.Map.of()),
                    List.of(),
                    "2026-10-23T10:00:00Z",
                    false);
        });

        coverId = UUID.randomUUID();
        galleryPhotoId = UUID.randomUUID();
        stemPost = ContentPost.builder()
                .id(264L)
                .authorId(10L)
                .category(ContentCategory.builder().id("HOAT_DONG").name("Hoạt động").active(true).build())
                .channel("ARTICLE")
                .title("Trường THPT Phan Văn Hớn tổ chức Ngày hội STEM và Sáng tạo trẻ năm học 2026–2027")
                .slug("truong-thpt-phan-van-hon-to-chuc-ngay-hoi-stem-va-sang-tao-tre-nam-hoc-2026-2027")
                .summary("Hơn 35 sản phẩm khoa học kỹ thuật của học sinh 3 khối 10, 11 và 12.")
                .content("## Khai mạc\nSáng ngày 02/12/2026 diễn ra Ngày hội STEM.\n- Triển lãm robot")
                .sourceUrl("https://thptphanvanhon.hcm.edu.vn")
                .imageFileId(coverId)
                .featured(true)
                .status("PUBLISHED")
                .revision(2)
                .approvedRevision(2)
                .publishedAt(Instant.parse("2026-12-02T05:39:00Z"))
                .updatedAt(Instant.parse("2026-12-02T05:39:00Z"))
                .build();
        stemPhoto = GalleryItem.builder()
                .id(1L).postId(264L).fileId(galleryPhotoId).caption("Học sinh thuyết trình mô hình STEM").build();
        stemVideo = GalleryItem.builder()
                .id(2L).postId(264L).videoUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ")
                .caption("Video ghi lại không khí Ngày hội STEM tại trường").build();

        when(posts.findAllPublicVisible(any())).thenReturn(List.of(stemPost));
        when(posts.findByIdWithCategory(264L)).thenReturn(Optional.of(stemPost));
        when(posts.findLatestUpdatedAt()).thenReturn(stemPost.getUpdatedAt());
        when(gallery.findByPostIdInOrderByIdAsc(any())).thenReturn(List.of(stemPhoto, stemVideo));
        when(gallery.findByPostIdOrderByIdAsc(264L)).thenReturn(List.of(stemPhoto, stemVideo));
        when(users.findById(10L)).thenReturn(Optional.of(User.builder().id(10L).fullName("Ban Giám hiệu").build()));

        var cms = new PortalPublishedContent(posts, gallery, users, files, storage);
        var school = new SchoolPortalService(news, new PortalSeed(), http, cms);
        mvc = MockMvcBuilders.standaloneSetup(new PortalController(school, news, mock(PortalQuestions.class))).build();
    }

    @Test
    void publishedCmsArticleAppearsInHomeNewsVideoPhotoLibraryAndSearch() throws Exception {
        when(http.page(any(), any(), any(), anyString())).thenThrow(new IOException("Nguồn ngoài tạm gián đoạn"));

        String expectedHref = PortalPublishedContent.portalHref(stemPost);

        mvc.perform(get(API + "/home"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.school[0].id").value("900000264"))
                .andExpect(jsonPath("$.school[0].title").value(stemPost.getTitle()))
                .andExpect(jsonPath("$.school[0].href").value(expectedHref))
                .andExpect(jsonPath("$.school[0].photo").value("/api/v1/public/assets/" + coverId))
                .andExpect(jsonPath("$.school[0].sourceName").doesNotExist());

        mvc.perform(get(API + "/category").param("url", "/tin-tuc-su-kien/c/99750"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.articles[0].id").value("900000264"))
                .andExpect(jsonPath("$.articles[0].title").value(stemPost.getTitle()));

        mvc.perform(get(API + "/category").param("url", "/tin-video/c/99752"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.articles[0].id").value("900000264"));

        mvc.perform(get(API + "/service").param("path", "/videocate"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.articles[0].id").value("900000264"));

        mvc.perform(get(API + "/service").param("path", "/Thuvienanh"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.articles[0].id").value("900000264"))
                .andExpect(jsonPath("$.empty").value(""));

        mvc.perform(get(API + "/search").param("q", "Ngay hoi STEM"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.articles[0].id").value("900000264"))
                .andExpect(jsonPath("$.articles[0].title").value(stemPost.getTitle()));
    }

    @Test
    void cmsArticleDetailAndSourcePhotoServeRichContentImagesVideosAndNoStore() throws Exception {
        byte[] png = {(byte) 137, 'P', 'N', 'G', 0, 0};
        when(files.findById(coverId)).thenReturn(Optional.of(StoredFile.builder().id(coverId).contentType("image/png").fileSize((long) png.length).build()));
        when(storage.getFileContent(coverId)).thenAnswer(ignored -> new ByteArrayInputStream(png));

        String href = PortalPublishedContent.portalHref(stemPost);

        mvc.perform(get(API + "/article").param("url", href))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cms").value(true))
                .andExpect(jsonPath("$.title").value(stemPost.getTitle()))
                .andExpect(jsonPath("$.content").value(stemPost.getContent()))
                .andExpect(jsonPath("$.photo").value("/api/v1/public/assets/" + coverId))
                .andExpect(jsonPath("$.images[0].src").value("/api/v1/public/assets/" + galleryPhotoId))
                .andExpect(jsonPath("$.images[0].caption").value("Học sinh thuyết trình mô hình STEM"))
                .andExpect(jsonPath("$.videos[0].embedUrl").value("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"))
                .andExpect(jsonPath("$.videos[0].caption").value("Video ghi lại không khí Ngày hội STEM tại trường"))
                .andExpect(jsonPath("$.contentLinks.length()").value(0));

        mvc.perform(get(API + "/source-photo").param("article", href))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(content().contentType("image/png"))
                .andExpect(content().bytes(png));

        mvc.perform(head(API + "/source-photo").param("article", href))
                .andExpect(status().isOk())
                .andExpect(content().string(""));

        mvc.perform(get(API + "/document").param("article", href))
                .andExpect(status().isNotFound());

        verifyNoInteractions(http);
    }

    @Test
    void withdrawnOrUnapprovedOrInactiveCategoryArticleImmediatelyReturns404AndDisappearsFromHome() throws Exception {
        when(http.page(any(), any(), any(), anyString())).thenThrow(new IOException("Offline"));
        String href = PortalPublishedContent.portalHref(stemPost);

        // First call sees the published post on home
        mvc.perform(get(API + "/home"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.school[0].id").value("900000264"));

        // Withdraw post -> immediately disappears from home, article detail, and source-photo
        stemPost.setStatus("WITHDRAWN");
        stemPost.setApprovedRevision(null);
        when(posts.findAllPublicVisible(any())).thenReturn(List.of());

        mvc.perform(get(API + "/home"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.school[0].id").value(org.hamcrest.Matchers.not("900000264")));

        mvc.perform(get(API + "/article").param("url", href))
                .andExpect(status().isNotFound());

        mvc.perform(get(API + "/source-photo").param("article", href))
                .andExpect(status().isNotFound());

        // Re-publish but deactivate category -> still 404
        stemPost.setStatus("PUBLISHED");
        stemPost.setApprovedRevision(2);
        stemPost.getCategory().setActive(false);

        mvc.perform(get(API + "/article").param("url", href))
                .andExpect(status().isNotFound());
        mvc.perform(get(API + "/source-photo").param("article", href))
                .andExpect(status().isNotFound());
    }

    @Test
    void categorySpecificRoutingAndDepartmentFeedWorkCorrectly() throws Exception {
        when(http.page(any(), any(), any(), anyString())).thenThrow(new IOException("Offline"));

        ContentPost notice = ContentPost.builder()
                .id(301L).authorId(10L)
                .category(ContentCategory.builder().id("THONG_BAO").name("Thông báo").active(true).build())
                .channel("ANNOUNCEMENT")
                .title("Thông báo nghỉ lễ Quốc khánh")
                .slug("thong-bao-nghi-le")
                .summary("Lịch nghỉ lễ của nhà trường.")
                .content("Chi tiết lịch nghỉ.")
                .status("PUBLISHED").revision(1).approvedRevision(1)
                .publishedAt(Instant.parse("2026-12-01T08:00:00Z"))
                .updatedAt(Instant.parse("2026-12-01T08:00:00Z"))
                .build();

        ContentPost dept = ContentPost.builder()
                .id(302L).authorId(10L)
                .category(ContentCategory.builder().id("TIN_TUC").name("Tin tức").active(true).build())
                .channel("DEPARTMENT_FEED")
                .title("Hướng dẫn thi học sinh giỏi từ Sở GD&ĐT")
                .slug("huong-dan-thi-hsg-so")
                .summary("Công văn từ Sở.")
                .content("Nội dung công văn.")
                .status("PUBLISHED").revision(1).approvedRevision(1)
                .publishedAt(Instant.parse("2026-12-01T09:00:00Z"))
                .updatedAt(Instant.parse("2026-12-01T09:00:00Z"))
                .build();

        when(posts.findAllPublicVisible(any())).thenReturn(List.of(dept, notice));
        when(gallery.findByPostIdInOrderByIdAsc(any())).thenReturn(List.of());

        mvc.perform(get(API + "/category").param("url", "/thong-bao/c/99765").param("key", "nghi le"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.kind").value("listing"))
                .andExpect(jsonPath("$.articles[0].id").value("900000301"));

        mvc.perform(get(API + "/home"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.department['Tin tức'][0].id").value("900000302"))
                .andExpect(jsonPath("$.department['Tin tức'][0].title").value(dept.getTitle()));
    }

    @Test
    void extractsOnlyValidHttpsYouTubeIds() {
        assertThat(PortalPublishedContent.extractYouTubeId("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=30s"))
                .contains("dQw4w9WgXcQ");
        assertThat(PortalPublishedContent.extractYouTubeId("https://youtu.be/dQw4w9WgXcQ?si=abc"))
                .contains("dQw4w9WgXcQ");
        assertThat(PortalPublishedContent.extractYouTubeId("https://www.youtube.com/shorts/dQw4w9WgXcQ"))
                .contains("dQw4w9WgXcQ");
        assertThat(PortalPublishedContent.extractYouTubeId("https://www.youtube.com/embed/dQw4w9WgXcQ"))
                .contains("dQw4w9WgXcQ");
        assertThat(PortalPublishedContent.extractYouTubeId("http://www.youtube.com/watch?v=dQw4w9WgXcQ")).isEmpty();
        assertThat(PortalPublishedContent.extractYouTubeId("https://evil.example/watch?v=dQw4w9WgXcQ")).isEmpty();
        assertThat(PortalPublishedContent.extractYouTubeId("javascript:alert(1)")).isEmpty();
        assertThat(PortalPublishedContent.extractYouTubeId("https://youtu.be/short")).isEmpty();
        assertThat(PortalPublishedContent.disabled().parsePostId(URI.create("https://thptphanvanhon.hcm.edu.vn/ban-tin-truong/x/ct/99750/900000001"))).isEmpty();
    }
}
