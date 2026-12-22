package vn.edu.thptphanvanhon.backend.modules.ai;

import com.sun.net.httpserver.HttpServer;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.edu.thptphanvanhon.backend.AbstractIntegrationTest;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.core.storage.StoredFileRepository;
import vn.edu.thptphanvanhon.backend.modules.content.dto.ContentDtos;
import vn.edu.thptphanvanhon.backend.modules.content.repository.ContentCategoryRepository;
import vn.edu.thptphanvanhon.backend.modules.content.repository.ContentPostRepository;
import vn.edu.thptphanvanhon.backend.modules.content.service.ContentService;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;

import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "GEMINI_API_KEY=",
        "GEMINI_MODEL=gemini-4-hydrogen",
        "LLM_ALLOW_PERSONAL_CONTEXT=false"
})
@AutoConfigureMockMvc
@Transactional
class ChatbotAutoPostIntegrationTest extends AbstractIntegrationTest {

    // Minimal valid 1x1 PNG binary (passes SafeFileUpload magic-byte verification)
    private static final byte[] VALID_PNG = new byte[]{
            (byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A,
            0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52,
            0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
            0x08, 0x02, 0x00, 0x00, 0x00, (byte) 0x90, 0x77, 0x53,
            (byte) 0xDE, 0x00, 0x00, 0x00, 0x0C, 0x49, 0x44, 0x41,
            0x54, 0x08, (byte) 0xD7, 0x63, (byte) 0xF8, (byte) 0xCF, (byte) 0xC0, 0x00,
            0x00, 0x03, 0x01, 0x01, 0x00, 0x18, (byte) 0xDD, (byte) 0x8D,
            (byte) 0xB0, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4E,
            0x44, (byte) 0xAE, 0x42, 0x60, (byte) 0x82
    };

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired EntityManager entityManager;
    @Autowired UserRepository users;
    @Autowired ObjectMapper mapper;
    @Autowired ContentService contentService;
    @Autowired ContentPostRepository postRepo;
    @Autowired ContentCategoryRepository categoryRepo;
    @Autowired StoredFileRepository fileRepo;
    @Autowired AuditService auditService;

    private UserPrincipal createUser(String prefix, String roleId, String scopeType, String scopeId, String fullName) {
        String uname = prefix + "_" + UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        Long id = jdbc.queryForObject("""
                INSERT INTO users(username, email, password_hash, full_name, code, status)
                VALUES (?, ?, 'hash', ?, ?, 'ACTIVE') RETURNING id
                """, Long.class, uname, uname + "@demo.example.test", fullName, uname.toUpperCase());
        jdbc.update("INSERT INTO user_role_scopes(user_id, role_id, scope_type, scope_id) VALUES (?, ?, ?, ?)",
                id, roleId, scopeType, scopeId);
        return UserPrincipal.create(users.findById(id).orElseThrow());
    }

    private UUID uploadPng(UserPrincipal actor, String filename) throws Exception {
        MockMultipartFile file = new MockMultipartFile("file", filename, "image/png", VALID_PNG);
        String res = mvc.perform(multipart("/api/v1/files").file(file).with(user(actor)).with(csrf()))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        return UUID.fromString(mapper.readTree(res).path("data").path("id").asString());
    }

    private JsonNode ask(UserPrincipal actor, Map<String, Object> body) throws Exception {
        var req = post(actor == null ? "/api/v1/public/ai/ask" : "/api/v1/ai/ask")
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(mapper.writeValueAsString(body));
        if (actor != null) {
            req = req.with(user(actor));
        }
        String res = mvc.perform(req)
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        return mapper.readTree(res).path("data");
    }

    @Test
    void enforcesRbac1AForStudentsGuardiansTeachersGuestsAndNonBghEditors() throws Exception {
        UserPrincipal student = createUser("cap_hs", "student", "SELF", "self", "Học Sinh Kiểm Thử");
        UserPrincipal guardian = createUser("cap_ph", "guardian", "GLOBAL", "*", "Phụ Huynh Kiểm Thử");
        UserPrincipal teacher = createUser("cap_gv", "gv_chunhiem", "CLASS", "12", "Giáo Viên Kiểm Thử");
        UserPrincipal giaoVu = createUser("cap_gvu", "giao_vu", "GLOBAL", "*", "Lê Giáo Vụ");

        // 1. Học sinh, Phụ huynh, Giáo viên bị từ chối lịch sự (FORBIDDEN_SCOPE) khi yêu cầu đăng bài
        for (UserPrincipal denied : List.of(student, guardian, teacher)) {
            JsonNode ans = ask(denied, Map.of("question", "Hãy soạn và đăng bài thông báo nghỉ lễ lên trang chủ"));
            assertThat(ans.path("refused").asBoolean()).isTrue();
            assertThat(ans.path("status").asString()).isEqualTo("FORBIDDEN_SCOPE");
            assertThat(ans.path("contentDraft").isMissingNode() || ans.path("contentDraft").isNull()).isTrue();

            mvc.perform(get("/api/v1/ai/content-draft").with(user(denied)))
                    .andExpect(status().isForbidden());
            mvc.perform(post("/api/v1/ai/content-draft/action").with(user(denied)).with(csrf())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"action\":\"PUBLISH_NOW\"}"))
                    .andExpect(status().isForbidden());
        }

        // 2. Khách công khai (/public/ai/ask) bị chặn đăng bài & bị 403 nếu gửi kèm attachments
        JsonNode guestAns = ask(null, Map.of("question", "Soạn và đăng bài thông báo lên trang chủ"));
        assertThat(guestAns.path("refused").asBoolean()).isTrue();
        assertThat(guestAns.path("status").asString()).isEqualTo("AUTH_REQUIRED");

        mvc.perform(post("/api/v1/public/ai/ask").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "question", "Đăng ảnh này lên trang chủ",
                                "attachments", List.of(Map.of("fileId", UUID.randomUUID().toString(), "role", "AUTO"))))))
                .andExpect(status().isForbidden());

        // 3. Nhóm biên tập ngoài BGH (giao_vu) theo phương án 1A:
        //    - canAutoPostContent=true, canPublishDirectly=false
        //    - Soạn -> hiện thẻ xem trước (3A) -> nhắn "đăng luôn" -> tự động GỬI BGH DUYỆT (IN_REVIEW), không tự đăng thẳng
        //    - Gọi action PUBLISH_NOW hoặc SCHEDULE_PUBLISH trực tiếp -> 403 CMS_FORBIDDEN
        mvc.perform(get("/api/v1/ai/suggestions").with(user(giaoVu)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.capabilities.canAutoPostContent").value(true))
                .andExpect(jsonPath("$.data.capabilities.canPublishDirectly").value(false));

        JsonNode gvuDraft = ask(giaoVu, Map.of("question", "Soạn thông báo lịch kiểm tra cuối kỳ 1 năm học 2026-2027, mục Thông báo"));
        assertThat(gvuDraft.path("answerMode").asString()).isEqualTo("CONTENT_ASSISTANT");
        assertThat(gvuDraft.path("contentDraft").path("draftState").asString()).isEqualTo("EDITING");
        assertThat(gvuDraft.path("contentDraft").path("canPublishDirectly").asBoolean()).isFalse();

        mvc.perform(post("/api/v1/ai/content-draft/action").with(user(giaoVu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"action\":\"PUBLISH_NOW\"}"))
                .andExpect(status().isForbidden());

        JsonNode gvuSubmit = ask(giaoVu, Map.of("question", "đăng luôn bài này giúp tôi"));
        assertThat(gvuSubmit.path("contentDraft").path("draftState").asString()).isEqualTo("SUBMITTED");
        assertThat(gvuSubmit.path("contentDraft").path("postStatus").asString()).isEqualTo("IN_REVIEW");
        long submittedPostId = gvuSubmit.path("contentDraft").path("linkedPostId").asLong();
        assertThat(submittedPostId).isPositive();

        // Bài chờ duyệt tuyệt đối chưa hiển thị công khai
        mvc.perform(get("/api/v1/public/articles/" + submittedPostId))
                .andExpect(status().isNotFound());
    }

    @Test
    void multiTurnDraftEditImagesPublishPublicVisibilityAndSafeRepublishForBgh() throws Exception {
        UserPrincipal bgh = createUser("cap_ht", "hieu_truong", "GLOBAL", "*", "Nguyễn Hiệu Trưởng");
        UserPrincipal otherEditor = createUser("cap_vp", "van_phong", "GLOBAL", "*", "Trần Văn Phòng");

        // 1. Capabilities BGH: canAutoPostContent=true, canPublishDirectly=true
        mvc.perform(get("/api/v1/ai/suggestions").with(user(bgh)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.capabilities.canAutoPostContent").value(true))
                .andExpect(jsonPath("$.data.capabilities.canPublishDirectly").value(true));

        // 2. Lượt 1 (3A): Soạn bài -> hiện Thẻ xem trước (EDITING), CHƯA tự đăng
        JsonNode turn1 = ask(bgh, Map.of(
                "question", "Soạn thông báo lịch họp phụ huynh cuối học kỳ 1 vào 8h sáng Chủ nhật 20/12/2026, mục Thông báo, mức độ quan trọng, đánh dấu nổi bật"));
        assertThat(turn1.path("answerMode").asString()).isEqualTo("CONTENT_ASSISTANT");
        JsonNode draft1 = turn1.path("contentDraft");
        assertThat(draft1.path("draftState").asString()).isEqualTo("EDITING");
        assertThat(draft1.path("categoryId").asString()).isEqualTo("THONG_BAO");
        assertThat(draft1.path("channel").asString()).isEqualTo("ANNOUNCEMENT");
        assertThat(draft1.path("urgency").asString()).isEqualTo("CRITICAL");
        assertThat(draft1.path("isFeatured").asBoolean()).isTrue();
        assertThat(draft1.path("scheduledAt").isNull()).isTrue();
        assertThat(draft1.path("linkedPostId").isNull()).isTrue();

        // 3. Lượt 2: Sửa tiêu đề có dấu tiếng Việt -> giữ nguyên metadata
        JsonNode turn2 = ask(bgh, Map.of("question", "Sửa tiêu đề thành Thông báo họp phụ huynh cuối HK1 2026–2027"));
        JsonNode draft2 = turn2.path("contentDraft");
        assertThat(draft2.path("title").asString()).isEqualTo("Thông báo họp phụ huynh cuối HK1 2026–2027");
        assertThat(draft2.path("categoryId").asString()).isEqualTo("THONG_BAO");
        assertThat(draft2.path("urgency").asString()).isEqualTo("CRITICAL");
        assertThat(draft2.path("isFeatured").asBoolean()).isTrue();

        // 4. Lượt 3: Thêm lưu ý vào nội dung -> giữ nguyên tiêu đề & metadata
        JsonNode turn3 = ask(bgh, Map.of("question", "Thêm lưu ý: Học sinh mặc đồng phục lễ phục khi tham dự"));
        JsonNode draft3 = turn3.path("contentDraft");
        assertThat(draft3.path("title").asString()).isEqualTo("Thông báo họp phụ huynh cuối HK1 2026–2027");
        assertThat(draft3.path("content").asString()).contains("Học sinh mặc đồng phục lễ phục khi tham dự");

        // 5. Upload 2 ảnh PNG hợp lệ (ảnh 1 -> bìa, ảnh 2 -> gallery) + kiểm tra chặn IDOR ảnh của người khác
        UUID coverId = uploadPng(bgh, "anh-bia-hop-ph.png");
        UUID galleryId = uploadPng(bgh, "hoat-dong-ph.png");
        UUID foreignId = uploadPng(otherEditor, "other-private.png");

        mvc.perform(post("/api/v1/ai/ask").with(user(bgh)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "question", "Thêm ảnh này",
                                "attachments", List.of(Map.of("fileId", foreignId.toString(), "role", "AUTO"))))))
                .andExpect(status().isForbidden());

        JsonNode turn4 = ask(bgh, Map.of(
                "question", "Thêm 2 ảnh này với chú thích Quang cảnh hội nghị phụ huynh",
                "attachments", List.of(
                        Map.of("fileId", coverId.toString(), "fileName", "anh-bia-hop-ph.png", "role", "AUTO"),
                        Map.of("fileId", galleryId.toString(), "fileName", "hoat-dong-ph.png", "role", "AUTO")
                )));
        JsonNode draft4 = turn4.path("contentDraft");
        assertThat(draft4.path("imageFileId").asString()).isEqualTo(coverId.toString());
        assertThat(draft4.path("gallery")).hasSize(1);
        assertThat(draft4.path("gallery").get(0).path("fileId").asString()).isEqualTo(galleryId.toString());
        assertThat(draft4.path("gallery").get(0).path("caption").asString()).isEqualTo("Quang cảnh hội nghị phụ huynh");

        // Kiểm tra tồn tại bản nháp qua GET /api/v1/ai/content-draft (giữ trạng thái khi tải lại trang)
        mvc.perform(get("/api/v1/ai/content-draft").with(user(bgh)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.title").value("Thông báo họp phụ huynh cuối HK1 2026–2027"))
                .andExpect(jsonPath("$.data.imageFileId").value(coverId.toString()));

        // 6. Lượt 5: Xác nhận "đăng luôn" -> xuất bản thành công & hiển thị thực tế trên cổng công khai + ảnh 200 OK
        JsonNode turn5 = ask(bgh, Map.of("question", "đăng luôn"));
        JsonNode publishedDraft = turn5.path("contentDraft");
        assertThat(publishedDraft.path("draftState").asString()).isEqualTo("PUBLISHED");
        assertThat(publishedDraft.path("postStatus").asString()).isEqualTo("PUBLISHED");
        long postId = publishedDraft.path("linkedPostId").asLong();
        String publicUrl = publishedDraft.path("publicUrl").asString();
        assertThat(postId).isPositive();
        assertThat(publicUrl).startsWith("/ban-tin-truong/");
        assertThat(publishedDraft.path("adminUrl").asString()).isEqualTo("/portal/noi-dung?article=" + postId);

        mvc.perform(get("/api/v1/public/articles/" + postId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.title").value("Thông báo họp phụ huynh cuối HK1 2026–2027"))
                .andExpect(jsonPath("$.data.imageUrl").value("/api/v1/public/assets/" + coverId));

        mvc.perform(get("/api/v1/public/assets/" + coverId))
                .andExpect(status().isOk())
                .andExpect(content().contentType("image/png"));
        mvc.perform(get("/api/v1/public/assets/" + galleryId))
                .andExpect(status().isOk())
                .andExpect(content().contentType("image/png"));

        mvc.perform(get("/api/v1/portal/home"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.school[0].title").value("Thông báo họp phụ huynh cuối HK1 2026–2027"));

        mvc.perform(get("/api/v1/portal/article").param("url", "https://thptphanvanhon.hcm.edu.vn" + publicUrl))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cms").value(true))
                .andExpect(jsonPath("$.photo").value("/api/v1/public/assets/" + coverId))
                .andExpect(jsonPath("$.images[0].src").value("/api/v1/public/assets/" + galleryId))
                .andExpect(jsonPath("$.images[0].caption").value("Quang cảnh hội nghị phụ huynh"));

        // 7. Sửa bài vừa đăng -> quy trình an toàn Thu hồi -> Sửa -> Đăng lại (giữ nguyên lịch sử phiên bản)
        JsonNode editPub = ask(bgh, Map.of("question", "Sửa tiêu đề bài vừa đăng thành Lịch họp phụ huynh cuối HK1 (Bản mới)"));
        assertThat(editPub.path("contentDraft").path("draftState").asString()).isEqualTo("EDITING");
        assertThat(editPub.path("contentDraft").path("linkedPostId").asLong()).isEqualTo(postId);

        JsonNode republish = ask(bgh, Map.of("question", "đăng lại"));
        assertThat(republish.path("contentDraft").path("draftState").asString()).isEqualTo("PUBLISHED");
        assertThat(republish.path("contentDraft").path("title").asString()).isEqualTo("Lịch họp phụ huynh cuối HK1 (Bản mới)");

        mvc.perform(get("/api/v1/public/articles/" + postId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.title").value("Lịch họp phụ huynh cuối HK1 (Bản mới)"));

        Integer revCount = jdbc.queryForObject("SELECT COUNT(*) FROM content_revisions WHERE post_id = ?", Integer.class, postId);
        assertThat(revCount).isGreaterThanOrEqualTo(3);
    }

    @Test
    void supportsExplicitImmediatePublish3AAndScheduledPublishDueAndClearConversation() throws Exception {
        UserPrincipal bgh = createUser("cap_pht", "pho_hieu_truong", "GLOBAL", "*", "Trần Phó Hiệu Trưởng");

        // 1. 3A: Chỉ đăng lập tức từ câu đầu nếu nói rõ "không cần hỏi lại"
        JsonNode immediate = ask(bgh, Map.of(
                "question", "Soạn và đăng ngay không cần hỏi lại thông báo lịch nghỉ Tết Dương lịch 2027, mục Thông báo"));
        assertThat(immediate.path("contentDraft").path("draftState").asString()).isEqualTo("PUBLISHED");
        long immediateId = immediate.path("contentDraft").path("linkedPostId").asLong();
        mvc.perform(get("/api/v1/public/articles/" + immediateId))
                .andExpect(status().isOk());

        // 2. Hẹn giờ đăng bài + kiểm tra ContentService.publishDue()
        JsonNode schedDraft = ask(bgh, Map.of("question", "Soạn bài mới về Ngày hội Khoa học kỹ thuật 2027, mục Hoạt động"));
        assertThat(schedDraft.path("contentDraft").path("draftState").asString()).isEqualTo("EDITING");

        // Thời điểm quá khứ -> 400 Bad Request
        mvc.perform(post("/api/v1/ai/content-draft/action").with(user(bgh)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "action", "SCHEDULE_PUBLISH",
                                "scheduledAt", Instant.now().minus(1, ChronoUnit.HOURS).toString()))))
                .andExpect(status().isBadRequest());

        // Thời điểm tương lai -> SCHEDULED, chưa công khai -> đến giờ publishDue() tự chuyển PUBLISHED
        String futureIso = Instant.now().plus(2, ChronoUnit.HOURS).toString();
        String schedResRaw = mvc.perform(post("/api/v1/ai/content-draft/action").with(user(bgh)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "action", "SCHEDULE_PUBLISH",
                                "scheduledAt", futureIso))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.draft.draftState").value("SCHEDULED"))
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        long scheduledPostId = mapper.readTree(schedResRaw).path("data").path("draft").path("linkedPostId").asLong();

        mvc.perform(get("/api/v1/public/articles/" + scheduledPostId))
                .andExpect(status().isNotFound());

        entityManager.flush();
        jdbc.update("UPDATE content_posts SET scheduled_at = ? WHERE id = ?",
                Timestamp.from(Instant.now().minusSeconds(15)), scheduledPostId);
        entityManager.clear();
        int publishedCount = contentService.publishDue();
        assertThat(publishedCount).isGreaterThanOrEqualTo(1);

        mvc.perform(get("/api/v1/public/articles/" + scheduledPostId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("PUBLISHED"));

        // 3. DELETE /api/v1/ai/conversation dọn nháp đang soạn dở nhưng KHÔNG đụng bài đã đăng
        ask(bgh, Map.of("question", "Soạn bài mới về câu lạc bộ bóng rổ trường"));
        mvc.perform(get("/api/v1/ai/content-draft").with(user(bgh)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.draftState").value("EDITING"));

        mvc.perform(delete("/api/v1/ai/conversation").with(user(bgh)).with(csrf()))
                .andExpect(status().isOk());

        mvc.perform(get("/api/v1/ai/content-draft").with(user(bgh)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data").doesNotExist());

        // Bài đã đăng trước đó vẫn còn nguyên công khai
        mvc.perform(get("/api/v1/public/articles/" + immediateId))
                .andExpect(status().isOk());
    }

    @Test
    void geminiArticleDraftMasksOfficialContactsAndBlocksStrictPersonalIds() throws Exception {
        AtomicInteger calls = new AtomicInteger(0);
        AtomicReference<String> capturedBody = new AtomicReference<>();

        HttpServer mockServer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        mockServer.createContext("/", exchange -> {
            calls.incrementAndGet();
            capturedBody.set(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            String jsonReply = """
                    {
                      "action": "DRAFT_EDIT",
                      "title": "Thông báo tuyển sinh lớp 10 năm học 2026–2027",
                      "summary": "Liên hệ Văn phòng qua số [SDT_1] hoặc email [EMAIL_1].",
                      "content": "## Liên hệ\\n- Điện thoại: **[SDT_1]**\\n- Email: **[EMAIL_1]**",
                      "categoryId": "TUYEN_SINH",
                      "channel": "ANNOUNCEMENT",
                      "urgency": "NORMAL",
                      "isFeatured": true,
                      "scheduledAtIso": null,
                      "coverFileId": null,
                      "gallery": [],
                      "assistantReply": "Đã soạn dự thảo kèm thông tin liên hệ [SDT_1] và [EMAIL_1]."
                    }
                    """;
            String geminiResp = mapper.writeValueAsString(Map.of(
                    "candidates", List.of(Map.of(
                            "finishReason", "STOP",
                            "content", Map.of("parts", List.of(Map.of("text", jsonReply)))))));
            byte[] bytes = geminiResp.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json; charset=UTF-8");
            exchange.sendResponseHeaders(200, bytes.length);
            exchange.getResponseBody().write(bytes);
            exchange.close();
        });
        mockServer.start();

        try {
            int port = mockServer.getAddress().getPort();
            GeminiLlmClient mockGemini = new GeminiLlmClient(
                    mapper, null, "gemini", "mock-key", "gemini-4-hydrogen", "http://127.0.0.1:" + port,
                    "", "claude-sonnet-4-5", "https://api.anthropic.com",
                    "", "gpt-4.1-mini", "https://api.openai.com",
                    false, 100, true);

            // 1. SĐT & Email công vụ -> mask trước khi gửi sang Gemini, khôi phục nguyên vẹn trong bản nháp trả về
            var okOut = mockGemini.generateOrEditArticleDraft(
                    "Soạn thông báo tuyển sinh, liên hệ 02837123456 hoặc vanphong@thptphanvanhon.edu.vn",
                    "",
                    List.of(new GeminiLlmClient.ArticleCategoryContext("TUYEN_SINH", "Tuyển sinh")),
                    List.of(),
                    true,
                    "2026-12-15T09:00:00+07:00",
                    List.of());
            assertThat(calls.get()).isEqualTo(1);
            assertThat(capturedBody.get())
                    .contains("[SDT_1]")
                    .contains("[EMAIL_1]")
                    .contains("\"responseMimeType\":\"application/json\"")
                    .contains("\"maxOutputTokens\":4096")
                    .doesNotContain("02837123456")
                    .doesNotContain("vanphong@thptphanvanhon.edu.vn");
            assertThat(okOut.proposal()).isPresent();
            assertThat(okOut.proposal().get().summary()).contains("02837123456").contains("vanphong@thptphanvanhon.edu.vn");
            assertThat(okOut.proposal().get().content()).contains("02837123456").contains("vanphong@thptphanvanhon.edu.vn");

            // 2. Mã HS hoặc CCCD 12 số -> chặn tuyệt đối, KHÔNG gọi Gemini (calls giữ nguyên = 1)
            var blockedStudent = mockGemini.generateOrEditArticleDraft(
                    "Soạn bài khen thưởng em DS-HS-9101",
                    "", List.of(), List.of(), true, "2026-12-15T09:00:00+07:00", List.of());
            assertThat(blockedStudent.proposal()).isEmpty();
            assertThat(calls.get()).isEqualTo(1);

            var blockedCccd = mockGemini.generateOrEditArticleDraft(
                    "Soạn bài có CCCD 079209001234",
                    "", List.of(), List.of(), true, "2026-12-15T09:00:00+07:00", List.of());
            assertThat(blockedCccd.proposal()).isEmpty();
            assertThat(calls.get()).isEqualTo(1);

            // 3. Mã HS nằm trong chú thích ảnh đính kèm -> vẫn chặn tuyệt đối (calls giữ nguyên = 1)
            var blockedAttachmentPii = mockGemini.generateOrEditArticleDraft(
                    "Thêm ảnh này",
                    "",
                    List.of(),
                    List.of(new GeminiLlmClient.ArticleAttachmentContext(
                            "11111111-1111-1111-1111-111111111111", "photo.png", "AUTO", "Khen thưởng DS-HS-9101")),
                    true, "2026-12-15T09:00:00+07:00", List.of());
            assertThat(blockedAttachmentPii.proposal()).isEmpty();
            assertThat(calls.get()).isEqualTo(1);

            // 4. UUID chứa 12 chữ số ở cuối (11111111-...-111111111111) không bị nhận nhầm thành CCCD,
            //    đồng thời SĐT trong chú thích ảnh vẫn được mask -> [SDT_1] trước khi gửi đi
            var okUuidAndAttachmentPhone = mockGemini.generateOrEditArticleDraft(
                    "Thêm ảnh này",
                    "{\"coverFileId\":\"11111111-1111-1111-1111-111111111111\"}",
                    List.of(new GeminiLlmClient.ArticleCategoryContext("TUYEN_SINH", "Tuyển sinh")),
                    List.of(new GeminiLlmClient.ArticleAttachmentContext(
                            "22222222-2222-2222-2222-222222222222", "photo.png", "GALLERY", "Liên hệ 0909123456")),
                    true, "2026-12-15T09:00:00+07:00", List.of());
            assertThat(calls.get()).isEqualTo(2);
            assertThat(capturedBody.get())
                    .contains("11111111-1111-1111-1111-111111111111")
                    .contains("22222222-2222-2222-2222-222222222222")
                    .contains("[SDT_1]")
                    .doesNotContain("0909123456");
            assertThat(okUuidAndAttachmentPhone.proposal()).isPresent();
            assertThat(okUuidAndAttachmentPhone.proposal().get().summary()).contains("0909123456");
        } finally {
            mockServer.stop(0);
        }
    }

    @Test
    void handlesVietnameseDateEdgeCasesWithoutStackOverflowAndPreservesNewDraftIsolation() throws Exception {
        // 1. Giờ 1 chữ số ISO & ngày sai không gây StackOverflowError
        Optional<Instant> singleDigit = AiContentAssistantService.parseVietnameseDateTime("hẹn đăng 2026-12-20 8:00", null);
        assertThat(singleDigit).isPresent();
        ZonedDateTime z1 = singleDigit.get().atZone(AiTextUtils.VN_ZONE);
        assertThat(z1.getYear()).isEqualTo(2026);
        assertThat(z1.getMonthValue()).isEqualTo(12);
        assertThat(z1.getDayOfMonth()).isEqualTo(20);
        assertThat(z1.getHour()).isEqualTo(8);
        assertThat(AiContentAssistantService.parseVietnameseDateTime("hẹn đăng 2026-02-30 08:00", null)).isEmpty();

        // 2. Cách nói tiếng Việt: ngày trước giờ, "giờ ... phút chiều mai", "tối nay"
        LocalDate today = LocalDate.now(AiTextUtils.VN_ZONE);
        LocalDate tomorrow = today.plusDays(1);

        Optional<Instant> dayFirst = AiContentAssistantService.parseVietnameseDateTime("hẹn đăng ngày mai lúc 8h sáng", null);
        assertThat(dayFirst).isPresent();
        assertThat(dayFirst.get().atZone(AiTextUtils.VN_ZONE).toLocalDate()).isEqualTo(tomorrow);
        assertThat(dayFirst.get().atZone(AiTextUtils.VN_ZONE).getHour()).isEqualTo(8);

        Optional<Instant> withPhut = AiContentAssistantService.parseVietnameseDateTime("hẹn đăng lúc 8 giờ 30 phút chiều mai", null);
        assertThat(withPhut).isPresent();
        assertThat(withPhut.get().atZone(AiTextUtils.VN_ZONE).toLocalDate()).isEqualTo(tomorrow);
        assertThat(withPhut.get().atZone(AiTextUtils.VN_ZONE).getHour()).isEqualTo(20);
        assertThat(withPhut.get().atZone(AiTextUtils.VN_ZONE).getMinute()).isEqualTo(30);

        Optional<Instant> tonight = AiContentAssistantService.parseVietnameseDateTime("hẹn đăng 7h30 tối nay", null);
        assertThat(tonight).isPresent();
        assertThat(tonight.get().atZone(AiTextUtils.VN_ZONE).toLocalDate()).isEqualTo(today);
        assertThat(tonight.get().atZone(AiTextUtils.VN_ZONE).getHour()).isEqualTo(19);
        assertThat(tonight.get().atZone(AiTextUtils.VN_ZONE).getMinute()).isEqualTo(30);

        // 3. Sau khi đăng bài 1, soạn thông báo mới (dù không ghi chữ "mới") KHÔNG ghi đè bài 1
        UserPrincipal bgh = createUser("cap_iso", "hieu_truong", "GLOBAL", "*", "Phạm Hiệu Trưởng");
        UUID cover1 = uploadPng(bgh, "cover1.png");
        JsonNode pub1 = ask(bgh, Map.of(
                "question", "Soạn và đăng ngay không cần hỏi lại thông báo lễ khai giảng 2026",
                "attachments", List.of(Map.of("fileId", cover1.toString(), "role", "COVER"))));
        long post1Id = pub1.path("contentDraft").path("linkedPostId").asLong();
        assertThat(post1Id).isPositive();

        // Sửa bài vừa đăng kèm ảnh mới -> ảnh xem trước dùng /api/v1/files/{id} (HTTP 200), KHÔNG trả /api/v1/public/assets/{id} (404)
        UUID cover2 = uploadPng(bgh, "cover2.png");
        JsonNode editWithNewImg = ask(bgh, Map.of(
                "question", "Sửa bài vừa đăng và đổi ảnh bìa bằng ảnh này",
                "attachments", List.of(Map.of("fileId", cover2.toString(), "role", "COVER"))));
        String previewUrl = editWithNewImg.path("contentDraft").path("coverImageUrl").asString();
        assertThat(previewUrl).isEqualTo("/api/v1/files/" + cover2);
        mvc.perform(get(previewUrl).with(user(bgh))).andExpect(status().isOk());

        // Đăng lại rồi soạn bài tiếp theo không có chữ "mới" -> phải tách bản nháp mới (linkedPostId == null)
        ask(bgh, Map.of("question", "đăng lại"));
        JsonNode freshAfterPub = ask(bgh, Map.of("question", "Soạn thông báo lịch thi học kỳ 2 năm học 2026-2027, mục Thông báo"));
        assertThat(freshAfterPub.path("contentDraft").path("linkedPostId").isNull()).isTrue();
        assertThat(freshAfterPub.path("contentDraft").path("title").asString()).doesNotContain("khai giảng");

        // Khi đang sửa nháp, gõ "Soạn bài mới ..." -> tạo nháp mới sạch, không ghép vào nháp cũ
        JsonNode explicitFresh = ask(bgh, Map.of("question", "Soạn bài mới về Ngày hội STEM 2027"));
        assertThat(explicitFresh.path("contentDraft").path("title").asString()).containsIgnoringCase("STEM");
        assertThat(explicitFresh.path("contentDraft").path("content").asString()).doesNotContain("lịch thi học kỳ 2");

        // Follow-up chỉnh danh mục, bật nổi bật, đổi tiêu đề kèm hẹn giờ, và không chiếm câu hỏi trường học khác
        JsonNode catChg = ask(bgh, Map.of("question", "Chuyển sang mục Hoạt động"));
        assertThat(catChg.path("answerMode").asString()).isEqualTo("CONTENT_ASSISTANT");
        assertThat(catChg.path("contentDraft").path("categoryId").asString()).isEqualTo("HOAT_DONG");

        JsonNode feat = ask(bgh, Map.of("question", "Bật nổi bật"));
        assertThat(feat.path("contentDraft").path("isFeatured").asBoolean()).isTrue();

        JsonNode titleSched = ask(bgh, Map.of("question", "Đổi tiêu đề thành Ngày hội STEM cấp trường và hẹn đăng lúc 8h sáng mai"));
        assertThat(titleSched.path("contentDraft").path("title").asString()).isEqualTo("Ngày hội STEM cấp trường");

        // Câu hỏi sửa mật khẩu đăng nhập khi có nháp đang mở không bị ghép vào bài viết
        ask(bgh, Map.of("question", "Soạn bài mới về câu lạc bộ tin học"));
        JsonNode unrelated = ask(bgh, Map.of("question", "Cách sửa mật khẩu đăng nhập?"));
        assertThat(unrelated.path("answerMode").asString()).isNotEqualTo("CONTENT_ASSISTANT");

        // 4. Các biên an toàn: tệp giả PNG bị từ chối magic-byte, >10 ảnh trong 1 lượt bị từ chối, danh mục ẩn khi bấm Đăng ngay -> 400
        MockMultipartFile fakePng = new MockMultipartFile("file", "fake.png", "image/png", "not-a-real-png".getBytes(StandardCharsets.UTF_8));
        mvc.perform(multipart("/api/v1/files").file(fakePng).with(user(bgh)).with(csrf()))
                .andExpect(status().isBadRequest());

        List<Map<String, Object>> elevenAttachments = new ArrayList<>();
        for (int i = 0; i < 11; i++) {
            elevenAttachments.add(Map.of("fileId", cover1.toString(), "role", "AUTO"));
        }
        mvc.perform(post("/api/v1/ai/ask").with(user(bgh)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("question", "Thêm 11 ảnh", "attachments", elevenAttachments))))
                .andExpect(status().isBadRequest());

        // Ẩn danh mục sau khi đã tạo nháp -> bấm PUBLISH_NOW trả 400 rõ ràng
        ask(bgh, Map.of("question", "Soạn bài mới về giải bóng đá học sinh, mục Hoạt động"));
        jdbc.update("UPDATE content_categories SET active = FALSE WHERE id = 'HOAT_DONG'");
        entityManager.flush();
        entityManager.clear();
        mvc.perform(post("/api/v1/ai/content-draft/action").with(user(bgh)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"action\":\"PUBLISH_NOW\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void enforcesRule3AReplyAndImageDeletionWhenLlmResponds() throws Exception {
        UserPrincipal bgh = createUser("cap_llm", "hieu_truong", "GLOBAL", "*", "Nguyễn BGH LLM");
        UUID imgA = uploadPng(bgh, "a.png");
        UUID imgB = uploadPng(bgh, "b.png");
        UUID imgC = uploadPng(bgh, "c.png");

        AtomicReference<String> nextJsonReply = new AtomicReference<>();
        HttpServer mockServer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        mockServer.createContext("/", exchange -> {
            String geminiResp = mapper.writeValueAsString(Map.of(
                    "candidates", List.of(Map.of(
                            "finishReason", "STOP",
                            "content", Map.of("parts", List.of(Map.of("text", nextJsonReply.get())))))));
            byte[] bytes = geminiResp.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json; charset=UTF-8");
            exchange.sendResponseHeaders(200, bytes.length);
            exchange.getResponseBody().write(bytes);
            exchange.close();
        });
        mockServer.start();

        try {
            GeminiLlmClient mockGemini = new GeminiLlmClient(
                    mapper, null, "gemini", "mock-key", "gemini-4-hydrogen",
                    "http://127.0.0.1:" + mockServer.getAddress().getPort(),
                    "", "", "https://api.anthropic.com", "", "", "https://api.openai.com",
                    false, 100, true);
            AiContentAssistantService svc = new AiContentAssistantService(
                    jdbc, mapper, contentService, postRepo, categoryRepo, fileRepo, mockGemini, auditService);

            // 1. 3A: Lượt 1 không ghi "không cần hỏi lại", dù LLM đề xuất PUBLISH_NOW + viết "Đã đăng thành công"
            //    -> hệ thống giữ trạng thái EDITING và KHÔNG trả lời sai sự thật là đã đăng
            nextJsonReply.set(mapper.writeValueAsString(Map.ofEntries(
                    Map.entry("action", "PUBLISH_NOW"),
                    Map.entry("title", "Thông báo nghỉ lễ 30/4"),
                    Map.entry("summary", "Lịch nghỉ lễ toàn trường."),
                    Map.entry("content", "## Lịch nghỉ\n- Từ 30/4 đến 01/5"),
                    Map.entry("categoryId", "THONG_BAO"),
                    Map.entry("channel", "ANNOUNCEMENT"),
                    Map.entry("urgency", "NORMAL"),
                    Map.entry("isFeatured", false),
                    Map.entry("coverFileId", imgA.toString()),
                    Map.entry("gallery", List.of(
                            Map.of("fileId", imgB.toString(), "caption", "Ảnh B"),
                            Map.of("fileId", imgC.toString(), "caption", "Ảnh C"))),
                    Map.entry("assistantReply", "Đã đăng bài thành công lên trang chủ!"))));

            var turn1 = svc.tryHandle(
                    "Soạn và đăng bài thông báo nghỉ lễ 30/4",
                    AiTextUtils.normalizeAscii("Soạn và đăng bài thông báo nghỉ lễ 30/4"),
                    List.of(),
                    List.of(
                            new AiContentAssistantService.AttachmentInput(imgA, "a.png", "COVER", "Bìa"),
                            new AiContentAssistantService.AttachmentInput(imgB, "b.png", "GALLERY", "Ảnh B"),
                            new AiContentAssistantService.AttachmentInput(imgC, "c.png", "GALLERY", "Ảnh C")),
                    bgh);
            assertThat(turn1).isPresent();
            assertThat(turn1.get().contentDraft().draftState()).isEqualTo("EDITING");
            assertThat(turn1.get().contentDraft().linkedPostId()).isNull();
            assertThat(turn1.get().answer()).doesNotContain("Đã đăng bài thành công");
            assertThat(turn1.get().contentDraft().gallery()).hasSize(2);

            // 2. Xóa ảnh bìa & xóa ảnh thứ 2: dù LLM lỡ giữ coverFileId cũ, vẫn xóa sạch ảnh bìa & không hồi sinh ảnh C đã xóa
            nextJsonReply.set(mapper.writeValueAsString(Map.ofEntries(
                    Map.entry("action", "DRAFT_EDIT"),
                    Map.entry("title", "Thông báo nghỉ lễ 30/4"),
                    Map.entry("summary", "Lịch nghỉ lễ toàn trường."),
                    Map.entry("content", "## Lịch nghỉ\n- Từ 30/4 đến 01/5"),
                    Map.entry("categoryId", "THONG_BAO"),
                    Map.entry("channel", "ANNOUNCEMENT"),
                    Map.entry("urgency", "NORMAL"),
                    Map.entry("isFeatured", false),
                    Map.entry("coverFileId", imgA.toString()),
                    Map.entry("gallery", List.of(Map.of("fileId", imgB.toString(), "caption", "Ảnh B"))),
                    Map.entry("assistantReply", "Đã xóa ảnh bìa và ảnh thứ 2."))));

            var turn2 = svc.tryHandle(
                    "Xóa ảnh bìa và xóa ảnh thứ 2",
                    AiTextUtils.normalizeAscii("Xóa ảnh bìa và xóa ảnh thứ 2"),
                    List.of(),
                    List.of(),
                    bgh);
            assertThat(turn2).isPresent();
            assertThat(turn2.get().contentDraft().imageFileId()).isNull();
            assertThat(turn2.get().contentDraft().gallery())
                    .extracting(AiContentAssistantService.GalleryDraftItem::fileId)
                    .containsExactly(imgB);

            // 3. (#3) Người dùng viết "sửa tiêu đề ... rồi đăng luôn": dù LLM trả action="DRAFT_EDIT", hệ thống vẫn đăng ngay
            nextJsonReply.set(mapper.writeValueAsString(Map.ofEntries(
                    Map.entry("action", "DRAFT_EDIT"),
                    Map.entry("title", "Thông báo nghỉ lễ 30/4 - 01/5"),
                    Map.entry("summary", "Lịch nghỉ lễ toàn trường."),
                    Map.entry("content", "## Lịch nghỉ\n- Từ 30/4 đến 01/5"),
                    Map.entry("categoryId", "THONG_BAO"),
                    Map.entry("channel", "ANNOUNCEMENT"),
                    Map.entry("urgency", "NORMAL"),
                    Map.entry("isFeatured", false),
                    Map.entry("gallery", List.of(Map.of("fileId", imgB.toString(), "caption", "Ảnh B"))),
                    Map.entry("assistantReply", "Đã sửa tiêu đề."))));

            var turn3 = svc.tryHandle(
                    "Sửa tiêu đề thành Thông báo nghỉ lễ 30/4 - 01/5 rồi đăng luôn",
                    AiTextUtils.normalizeAscii("Sửa tiêu đề thành Thông báo nghỉ lễ 30/4 - 01/5 rồi đăng luôn"),
                    List.of(),
                    List.of(),
                    bgh);
            assertThat(turn3).isPresent();
            assertThat(turn3.get().contentDraft().draftState()).isEqualTo("PUBLISHED");
            assertThat(turn3.get().contentDraft().linkedPostId()).isPositive();

            // 4. (#3) LLM trả action="DISCARD" cho bản nháp mới -> hủy sạch bản nháp trong khung chat
            nextJsonReply.set(mapper.writeValueAsString(Map.ofEntries(
                    Map.entry("action", "DRAFT_EDIT"),
                    Map.entry("title", "Bài nháp tạm"),
                    Map.entry("summary", "Tóm tắt tạm."),
                    Map.entry("content", "Nội dung tạm."),
                    Map.entry("categoryId", "TIN_TUC"),
                    Map.entry("channel", "ARTICLE"),
                    Map.entry("urgency", "NORMAL"),
                    Map.entry("isFeatured", false),
                    Map.entry("gallery", List.of()),
                    Map.entry("assistantReply", "Đã tạo nháp tạm."))));
            var tempDraft = svc.tryHandle(
                    "Soạn bài mới về câu lạc bộ cờ vua",
                    AiTextUtils.normalizeAscii("Soạn bài mới về câu lạc bộ cờ vua"),
                    List.of(),
                    List.of(),
                    bgh);
            assertThat(tempDraft).isPresent();
            assertThat(tempDraft.get().contentDraft().draftState()).isEqualTo("EDITING");

            nextJsonReply.set(mapper.writeValueAsString(Map.ofEntries(
                    Map.entry("action", "DISCARD"),
                    Map.entry("title", "Bài nháp tạm"),
                    Map.entry("summary", "Tóm tắt tạm."),
                    Map.entry("content", "Nội dung tạm."),
                    Map.entry("categoryId", "TIN_TUC"),
                    Map.entry("channel", "ARTICLE"),
                    Map.entry("urgency", "NORMAL"),
                    Map.entry("isFeatured", false),
                    Map.entry("gallery", List.of()),
                    Map.entry("assistantReply", "Đã hủy bản nháp."))));
            var discarded = svc.tryHandle(
                    "Thôi bài này không cần viết nữa",
                    AiTextUtils.normalizeAscii("Thôi bài này không cần viết nữa"),
                    List.of(),
                    List.of(),
                    bgh);
            assertThat(discarded).isPresent();
            assertThat(discarded.get().contentDraft()).isNull();
            assertThat(svc.getCurrentDraft(bgh)).isNull();
        } finally {
            mockServer.stop(0);
        }
    }

    @Test
    void verifiesGoi1FixesSyncStateForceDraftImageOnlyOfflineDeleteAndScheduling() throws Exception {
        UserPrincipal bgh = createUser("cap_g1", "hieu_truong", "GLOBAL", "*", "Lê Hiệu Trưởng G1");

        // #1 & #6: Lưu nháp -> xuất bản ngoài Chatbot qua ContentService -> GET /content-draft tự đồng bộ PUBLISHED
        //          -> soạn bài mới cấp draft.id mới, linkedPostId = null, không đụng bài đã xuất bản
        JsonNode d1 = ask(bgh, Map.of("question", "Soạn thông báo khai giảng năm học 2026-2027, mục Thông báo"));
        long firstDraftId = d1.path("contentDraft").path("id").asLong();
        String saveRes = mvc.perform(post("/api/v1/ai/content-draft/action").with(user(bgh)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"action\":\"SAVE_DRAFT\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.draft.draftState").value("SAVED_DRAFT"))
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        long savedPostId = mapper.readTree(saveRes).path("data").path("draft").path("linkedPostId").asLong();

        var postEntity = postRepo.findById(savedPostId).orElseThrow();
        var submittedDto = contentService.submit(savedPostId, new ContentDtos.TransitionInput(postEntity.getVersion(), "Trình duyệt"), bgh);
        contentService.review(savedPostId, new ContentDtos.ReviewInput(submittedDto.version(), "APPROVE", "Duyệt ngoài chatbot", null), bgh);

        mvc.perform(get("/api/v1/ai/content-draft").with(user(bgh)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.draftState").value("PUBLISHED"))
                .andExpect(jsonPath("$.data.postStatus").value("PUBLISHED"));

        JsonNode d2 = ask(bgh, Map.of("question", "Soạn thông báo lịch nghỉ lễ Quốc khánh 2/9/2027"));
        assertThat(d2.path("contentDraft").path("id").asLong()).isNotEqualTo(firstDraftId);
        assertThat(d2.path("contentDraft").path("linkedPostId").isNull()).isTrue();
        assertThat(d2.path("contentDraft").path("draftState").asString()).isEqualTo("EDITING");
        mvc.perform(get("/api/v1/public/articles/" + savedPostId))
                .andExpect(status().isOk());

        // #2: forceContentDraft=true đi thẳng vào luồng soạn bài dù câu ngắn không có từ khóa "soạn bài";
        //     endpoint public phải chặn 403 khi forceContentDraft=true
        mvc.perform(delete("/api/v1/ai/conversation").with(user(bgh)).with(csrf()))
                .andExpect(status().isOk());
        JsonNode forced = ask(bgh, Map.of(
                "question", "Lịch nghỉ lễ 30/4 - 01/5 toàn trường năm 2027",
                "forceContentDraft", true));
        assertThat(forced.path("answerMode").asString()).isEqualTo("CONTENT_ASSISTANT");
        assertThat(forced.path("contentDraft").path("draftState").asString()).isEqualTo("EDITING");
        assertThat(forced.path("contentDraft").path("title").asString()).contains("30/4");

        mvc.perform(post("/api/v1/public/ai/ask").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "question", "Lịch nghỉ lễ 30/4",
                                "forceContentDraft", true))))
                .andExpect(status().isForbidden());

        // #4: Gửi ảnh trống (chưa có nháp) -> tạo nháp chờ nội dung kèm ảnh -> gửi thêm ảnh -> nhập chủ đề giữ nguyên toàn bộ ảnh
        mvc.perform(delete("/api/v1/ai/conversation").with(user(bgh)).with(csrf()))
                .andExpect(status().isOk());
        UUID p1 = uploadPng(bgh, "p1.png");
        UUID p2 = uploadPng(bgh, "p2.png");
        UUID p3 = uploadPng(bgh, "p3.png");
        UUID p4 = uploadPng(bgh, "p4.png");

        JsonNode imgOnly1 = ask(bgh, Map.of(
                "question", "Đính kèm hình ảnh cho bài viết",
                "attachments", List.of(Map.of("fileId", p1.toString(), "fileName", "p1.png", "role", "AUTO"))));
        assertThat(imgOnly1.path("answerMode").asString()).isEqualTo("CONTENT_ASSISTANT");
        assertThat(imgOnly1.path("contentDraft").path("title").asString())
                .isEqualTo(AiContentAssistantService.IMAGE_ONLY_PLACEHOLDER_TITLE);
        assertThat(imgOnly1.path("contentDraft").path("imageFileId").asString()).isEqualTo(p1.toString());

        JsonNode imgOnly2 = ask(bgh, Map.of(
                "question", "Đính kèm hình ảnh cho bài viết",
                "attachments", List.of(
                        Map.of("fileId", p2.toString(), "fileName", "p2.png", "role", "AUTO"),
                        Map.of("fileId", p3.toString(), "fileName", "p3.png", "role", "AUTO"),
                        Map.of("fileId", p4.toString(), "fileName", "p4.png", "role", "AUTO"))));
        assertThat(imgOnly2.path("contentDraft").path("imageFileId").asString()).isEqualTo(p1.toString());
        assertThat(imgOnly2.path("contentDraft").path("gallery")).hasSize(3);

        JsonNode composed = ask(bgh, Map.of("question", "Soạn thông báo Hội trại truyền thống 26/3 toàn trường"));
        assertThat(composed.path("contentDraft").path("title").asString()).containsIgnoringCase("26/3");
        assertThat(composed.path("contentDraft").path("imageFileId").asString()).isEqualTo(p1.toString());
        assertThat(composed.path("contentDraft").path("gallery")).hasSize(3);

        // #8: Xóa ảnh theo thứ tự khi offline ("gỡ ảnh bìa", "xóa ảnh thứ 2", "xóa ảnh cuối")
        JsonNode rmCover = ask(bgh, Map.of("question", "Gỡ ảnh bìa"));
        assertThat(rmCover.path("contentDraft").path("imageFileId").isNull()).isTrue();
        assertThat(rmCover.path("contentDraft").path("gallery")).hasSize(3);

        JsonNode rmSecond = ask(bgh, Map.of("question", "Xóa ảnh thứ 2"));
        assertThat(rmSecond.path("contentDraft").path("gallery")).hasSize(2);
        assertThat(rmSecond.path("contentDraft").path("gallery").get(0).path("fileId").asString()).isEqualTo(p2.toString());
        assertThat(rmSecond.path("contentDraft").path("gallery").get(1).path("fileId").asString()).isEqualTo(p4.toString());

        JsonNode rmLast = ask(bgh, Map.of("question", "Xóa ảnh cuối"));
        assertThat(rmLast.path("contentDraft").path("gallery")).hasSize(1);
        assertThat(rmLast.path("contentDraft").path("gallery").get(0).path("fileId").asString()).isEqualTo(p2.toString());

        // #5 & #9: Xuất bản -> bấm DISCARD trả lời "Đã đóng thẻ xem trước..." (không nói "Đã hủy bản nháp");
        //          và DELETE /api/v1/ai/conversation dọn sạch cả thẻ PUBLISHED mà vẫn giữ bài công khai
        JsonNode pubRes = ask(bgh, Map.of("question", "đăng luôn"));
        long publishedId = pubRes.path("contentDraft").path("linkedPostId").asLong();
        assertThat(pubRes.path("contentDraft").path("draftState").asString()).isEqualTo("PUBLISHED");

        mvc.perform(post("/api/v1/ai/content-draft/action").with(user(bgh)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"action\":\"DISCARD\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.message").value(org.hamcrest.Matchers.containsString("Đã đóng thẻ xem trước")));

        // Tạo lại 1 bài PUBLISHED nữa rồi bấm Xóa hội thoại (DELETE /api/v1/ai/conversation) -> phải dọn sạch thẻ
        JsonNode pub2 = ask(bgh, Map.of("question", "Soạn và đăng ngay không cần hỏi lại thông báo tổng kết năm học 2026-2027"));
        long pub2Id = pub2.path("contentDraft").path("linkedPostId").asLong();
        assertThat(pub2.path("contentDraft").path("draftState").asString()).isEqualTo("PUBLISHED");

        mvc.perform(delete("/api/v1/ai/conversation").with(user(bgh)).with(csrf()))
                .andExpect(status().isOk());
        mvc.perform(get("/api/v1/ai/content-draft").with(user(bgh)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data").doesNotExist());
        mvc.perform(get("/api/v1/public/articles/" + publishedId)).andExpect(status().isOk());
        mvc.perform(get("/api/v1/public/articles/" + pub2Id)).andExpect(status().isOk());

        // #10: Phân tích ngày giờ hẹn đăng — chọn mốc cuối (giờ hẹn đăng) & hỗ trợ thứ trong tuần ("thứ 2 tuần sau")
        String multiDateRaw = "Hẹn đăng bài họp phụ huynh ngày 18/12 lúc 8h vào 14h ngày 20/12/2026";
        Optional<Instant> multiDate = AiContentAssistantService.parseScheduledPublishDateTime(
                multiDateRaw, AiTextUtils.normalizeAscii(multiDateRaw));
        assertThat(multiDate).isPresent();
        ZonedDateTime mz = multiDate.get().atZone(AiTextUtils.VN_ZONE);
        assertThat(mz.getYear()).isEqualTo(2026);
        assertThat(mz.getMonthValue()).isEqualTo(12);
        assertThat(mz.getDayOfMonth()).isEqualTo(20);
        assertThat(mz.getHour()).isEqualTo(14);

        Optional<Instant> nextMonday = AiContentAssistantService.parseVietnameseDateTime("hẹn đăng 8h sáng thứ 2 tuần sau", null);
        assertThat(nextMonday).isPresent();
        ZonedDateTime nmz = nextMonday.get().atZone(AiTextUtils.VN_ZONE);
        LocalDate expectedNextMonday = LocalDate.now(AiTextUtils.VN_ZONE)
                .with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))
                .plusWeeks(1);
        assertThat(nmz.toLocalDate()).isEqualTo(expectedNextMonday);
        assertThat(nmz.getHour()).isEqualTo(8);
        assertThat(nmz.getMinute()).isEqualTo(0);
    }
}
