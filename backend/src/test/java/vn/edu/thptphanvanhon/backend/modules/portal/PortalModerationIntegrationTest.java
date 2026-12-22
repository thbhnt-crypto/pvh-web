package vn.edu.thptphanvanhon.backend.modules.portal;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;
import vn.edu.thptphanvanhon.backend.AbstractIntegrationTest;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.user.dto.GrantDto;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@Transactional
class PortalModerationIntegrationTest extends AbstractIntegrationTest {

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private JdbcTemplate jdbc;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    private Long ensureUser(String username) {
        return jdbc.queryForObject("""
                INSERT INTO users(username, email, full_name, password_hash, status, must_change_password, security_version)
                VALUES (?, ?, ?, '{noop}test', 'ACTIVE', false, 1)
                ON CONFLICT (username) DO UPDATE SET status = 'ACTIVE'
                RETURNING id
                """, Long.class, username, username + "@test.example", "Test " + username);
    }

    private UsernamePasswordAuthenticationToken actor(long userId, String username, String roleId, String scopeType, String scopeId) {
        List<SimpleGrantedAuthority> auths = new ArrayList<>();
        auths.add(new SimpleGrantedAuthority("ROLE_" + roleId.toUpperCase(Locale.ROOT)));
        if ("admin".equals(roleId)) {
            auths.add(new SimpleGrantedAuthority("DEPT_WRITE"));
        }
        UserPrincipal principal = UserPrincipal.builder()
                .id(userId)
                .username(username)
                .email(username + "@test.example")
                .status("ACTIVE")
                .mustChangePassword(false)
                .securityVersion(1L)
                .grants(List.of(GrantDto.builder().roleId(roleId).scopeType(scopeType).scopeId(scopeId).build()))
                .authorities(auths)
                .build();
        return new UsernamePasswordAuthenticationToken(principal, null, auths);
    }

    @Test
    void portalQuestionsAndExternalNewsModerationEnforcesRbacOptimisticLockAndAudit() throws Exception {
        Long vpId = ensureUser("kt_test_van_phong");
        Long adminId = ensureUser("kt_test_admin");
        Long studentId = ensureUser("kt_test_student");

        Long qId = jdbc.queryForObject("""
                INSERT INTO public_questions(full_name, address, email, phone, subject, content)
                VALUES ('KT Người hỏi', 'Xã Bà Điểm', 'kt_hda@demo.example.test', '0900000001', 'KT Hỏi tuyển sinh', 'Nội dung câu hỏi kiểm thử M6')
                RETURNING id
                """, Long.class);

        Long newsId = jdbc.queryForObject("""
                INSERT INTO external_news_items(source_key, external_url, title, summary, published_at, listed_date_text)
                VALUES ('schoolNews', 'https://thptphanvanhon.hcm.edu.vn/kt-m6-news-item', 'KT Bản tin đồng bộ M6', 'Tóm tắt kiểm thử', ?, '28/11/2026')
                ON CONFLICT (external_url) DO UPDATE SET hidden = FALSE, version = 0
                RETURNING id
                """, Long.class, OffsetDateTime.now());

        // P2: Technical admin and student are forbidden from portal moderation
        mockMvc.perform(get("/api/v1/admin/portal-questions")
                        .with(authentication(actor(adminId, "kt_test_admin", "admin", "GLOBAL", "*"))))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/admin/external-news")
                        .with(authentication(actor(studentId, "kt_test_student", "student", "GLOBAL", "*"))))
                .andExpect(status().isForbidden());

        // R1 & R2: Van phong lists and reads public questions
        var vpAuth = actor(vpId, "kt_test_van_phong", "van_phong", "GLOBAL", "*");
        mockMvc.perform(get("/api/v1/admin/portal-questions").param("q", "KT Hỏi tuyển sinh")
                        .with(authentication(vpAuth)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].id").value(qId));

        // U1 & U2: Answer question -> version increments to 1; stale version 0 -> 409
        mockMvc.perform(put("/api/v1/admin/portal-questions/{id}/answer", qId)
                        .with(authentication(vpAuth))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"version\":0,\"answer\":\"Nhà trường đã tiếp nhận và hướng dẫn hồ sơ.\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("ANSWERED"))
                .andExpect(jsonPath("$.data.version").value(1));

        mockMvc.perform(put("/api/v1/admin/portal-questions/{id}/answer", qId)
                        .with(authentication(vpAuth))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"version\":0,\"answer\":\"Ghi đè sai version\"}"))
                .andExpect(status().isConflict());

        // D2: Non-SPAM question cannot be hard-deleted (409); mark SPAM -> delete succeeds (204)
        mockMvc.perform(delete("/api/v1/admin/portal-questions/{id}", qId)
                        .with(authentication(vpAuth))
                        .with(csrf()))
                .andExpect(status().isConflict());

        mockMvc.perform(put("/api/v1/admin/portal-questions/{id}/spam", qId)
                        .with(authentication(vpAuth))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"version\":1}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("SPAM"));

        // TIN: Hide external news requires reason (C2/400), succeeds with reason, stale version -> 409
        mockMvc.perform(put("/api/v1/admin/external-news/{id}/visibility", newsId)
                        .with(authentication(vpAuth))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"version\":0,\"hidden\":true,\"reason\":\"\"}"))
                .andExpect(status().isBadRequest());

        mockMvc.perform(put("/api/v1/admin/external-news/{id}/visibility", newsId)
                        .with(authentication(vpAuth))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"version\":0,\"hidden\":true,\"reason\":\"Tin trùng lặp kiểm thử\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.hidden").value(true))
                .andExpect(jsonPath("$.data.version").value(1));

        mockMvc.perform(put("/api/v1/admin/external-news/{id}/visibility", newsId)
                        .with(authentication(vpAuth))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"version\":0,\"hidden\":false}"))
                .andExpect(status().isConflict());

        Long auditCount = jdbc.queryForObject("""
                SELECT COUNT(*) FROM audit_logs
                WHERE action IN ('PUBLIC_QUESTION_ANSWERED', 'PUBLIC_QUESTION_MARKED_SPAM', 'EXTERNAL_NEWS_HIDDEN')
                """, Long.class);
        assertThat(auditCount).isGreaterThanOrEqualTo(3L);
    }

    @Test
    void duplicateSubjectCreationReturns409AndReferencedDeletesAreBlocked() throws Exception {
        Long gvuId = ensureUser("kt_test_giao_vu");
        Long adminId = ensureUser("kt_test_admin2");
        var gvuAuth = actor(gvuId, "kt_test_giao_vu", "giao_vu", "GLOBAL", "*");
        var adminAuth = actor(adminId, "kt_test_admin2", "admin", "GLOBAL", "*");

        // Ensure TOAN exists and has a reference in exam_questions so D2 returns 409
        jdbc.update("""
                INSERT INTO subjects(id, name, credits, weekly_periods, periods_per_week, periods_per_year)
                VALUES ('TOAN', 'Toán', 3, 4, 4, 140)
                ON CONFLICT (id) DO NOTHING
                """);
        jdbc.update("""
                INSERT INTO qb_questions(subject_id, grade, type, difficulty, source, status, content, owner_id)
                VALUES ('TOAN', 12, 'MCQ', 'NB', 'TEACHER', 'DRAFT', 'KT Ref Question', ?)
                """, gvuId);

        // C3: Duplicate subject ID returns 409 CONFLICT instead of overwriting TOAN
        mockMvc.perform(post("/api/v1/subjects")
                        .with(authentication(gvuAuth))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"TOAN\",\"name\":\"Toán ghi đè\",\"credits\":3,\"weeklyPeriods\":4}"))
                .andExpect(status().isConflict());

        // D1 & D2: Create KT_M6_SUBJ, delete succeeds (204); deleting TOAN in use returns 409
        mockMvc.perform(post("/api/v1/subjects")
                        .with(authentication(gvuAuth))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"KT_M6_SUBJ\",\"name\":\"Môn kiểm thử M6\",\"credits\":2,\"weeklyPeriods\":2}"))
                .andExpect(status().isCreated());

        mockMvc.perform(delete("/api/v1/subjects/KT_M6_SUBJ")
                        .with(authentication(gvuAuth))
                        .with(csrf()))
                .andExpect(status().isNoContent());

        mockMvc.perform(delete("/api/v1/subjects/TOAN")
                        .with(authentication(gvuAuth))
                        .with(csrf()))
                .andExpect(status().isConflict());

        // DEP D1 & D2: Create empty KT_M6_DEP, delete succeeds; create KT_M6_DEP2 with member -> delete blocked 409
        mockMvc.perform(post("/api/v1/departments")
                        .with(authentication(adminAuth))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"KT_M6_DEP\",\"code\":\"KT_M6_DEP\",\"name\":\"Tổ kiểm thử M6\",\"type\":\"ACADEMIC\"}"))
                .andExpect(status().isCreated());

        mockMvc.perform(delete("/api/v1/departments/KT_M6_DEP")
                        .with(authentication(adminAuth))
                        .with(csrf()))
                .andExpect(status().isNoContent());

        mockMvc.perform(post("/api/v1/departments")
                        .with(authentication(adminAuth))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"KT_M6_DEP2\",\"code\":\"KT_M6_DEP2\",\"name\":\"Tổ có TV\",\"type\":\"ACADEMIC\"}"))
                .andExpect(status().isCreated());
        jdbc.update("INSERT INTO department_members(department_id, user_id, role_in_dept) VALUES ('KT_M6_DEP2', ?, 'MEMBER')", gvuId);

        mockMvc.perform(delete("/api/v1/departments/KT_M6_DEP2")
                        .with(authentication(adminAuth))
                        .with(csrf()))
                .andExpect(status().isConflict());

        // LOI-BE-07: Missing/non-positive titleId on POST /api/v1/library/loan-requests returns 400 (not 409)
        Long stuId = ensureUser("kt_test_loan_stu");
        var stuAuth = actor(stuId, "kt_test_loan_stu", "student", "SELF", "self");
        mockMvc.perform(post("/api/v1/library/loan-requests")
                        .with(authentication(stuAuth))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest());

        // LOI-BE-12 (AGY-GY-04): POST /api/v1/academic-years and /terms without isCurrent defaults to false (201 Created)
        mockMvc.perform(post("/api/v1/academic-years")
                        .with(authentication(gvuAuth))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"KT-NAM-NO-ISCURRENT\",\"startDate\":\"2029-09-05\",\"endDate\":\"2030-05-31\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.isCurrent").value(false));
        Long ktYearId = jdbc.queryForObject("SELECT id FROM academic_years WHERE name = 'KT-NAM-NO-ISCURRENT'", Long.class);

        mockMvc.perform(post("/api/v1/academic-years/" + ktYearId + "/terms")
                        .with(authentication(gvuAuth))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"HK1 2029-2030\",\"termNumber\":1,\"startDate\":\"2029-09-05\",\"endDate\":\"2030-01-15\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.isCurrent").value(false));
    }

    @Test
    void newsSourceManagementEnforcesRbacOptimisticLockAndAudit() throws Exception {
        Long bghId = ensureUser("kt_src_hieu_truong");
        Long adminId = ensureUser("kt_src_admin");
        Long studentId = ensureUser("kt_src_student");
        var bghAuth = actor(bghId, "kt_src_hieu_truong", "hieu_truong", "GLOBAL", "*");
        var adminAuth = actor(adminId, "kt_src_admin", "admin", "GLOBAL", "*");
        var studentAuth = actor(studentId, "kt_src_student", "student", "SELF", "self");

        // RBAC: admin kỹ thuật và học sinh bị chặn 403
        mockMvc.perform(get("/api/v1/admin/external-news/sources").with(authentication(adminAuth)))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/admin/external-news/sources").with(authentication(studentAuth)))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/v1/admin/external-news/sources/schoolNews/sync")
                        .with(authentication(adminAuth)).with(csrf()))
                .andExpect(status().isForbidden());

        // BGH đọc được danh sách 17 nguồn tự động
        mockMvc.perform(get("/api/v1/admin/external-news/sources").with(authentication(bghAuth)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(17))
                .andExpect(jsonPath("$.data[?(@.key=='schoolNews')].name").isNotEmpty());

        Long currentVersion = jdbc.queryForObject("SELECT version FROM news_sources WHERE key = 'schoolNews'", Long.class);
        assertThat(currentVersion).isNotNull();

        // Cập nhật bật/tắt + chu kỳ -> version tăng +1, gửi lại version cũ bị 409 Conflict
        mockMvc.perform(put("/api/v1/admin/external-news/sources/schoolNews")
                        .with(authentication(bghAuth))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"version\":" + currentVersion + ",\"enabled\":false,\"refreshSeconds\":300}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.enabled").value(false))
                .andExpect(jsonPath("$.data.refreshSeconds").value(300))
                .andExpect(jsonPath("$.data.version").value(currentVersion + 1));

        mockMvc.perform(put("/api/v1/admin/external-news/sources/schoolNews")
                        .with(authentication(bghAuth))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"version\":" + currentVersion + ",\"enabled\":true,\"refreshSeconds\":180}"))
                .andExpect(status().isConflict());

        Integer auditCount = jdbc.queryForObject(
                "SELECT COUNT(*) FROM audit_logs WHERE action = 'EXTERNAL_NEWS_SOURCE_UPDATED' AND resource_id = 'schoolNews'",
                Integer.class);
        assertThat(auditCount).isGreaterThanOrEqualTo(1);

        // Quét nguồn không tồn tại -> 404
        mockMvc.perform(post("/api/v1/admin/external-news/sources/khong_ton_tai/sync")
                        .with(authentication(bghAuth))
                        .with(csrf()))
                .andExpect(status().isNotFound());
    }
}
