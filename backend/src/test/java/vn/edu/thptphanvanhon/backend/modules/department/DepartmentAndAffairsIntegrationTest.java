package vn.edu.thptphanvanhon.backend.modules.department;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.edu.thptphanvanhon.backend.AbstractIntegrationTest;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.user.dto.GrantDto;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = "app.portal.news-sync.enabled=false")
@AutoConfigureMockMvc
@Transactional
class DepartmentAndAffairsIntegrationTest extends AbstractIntegrationTest {

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired ObjectMapper json;

    @Test
    void departmentWorkflowEnforcesPq03ResubmitMeetingsAndReportAverages() throws Exception {
        long headToan = createUser("m4_head_toan");
        long teacherToan = createUser("m4_gv_toan");
        long headVan = createUser("m4_head_van");
        long vp = createUser("m4_vp");
        long student = createUser("m4_hs_report");

        jdbc.update("INSERT INTO department_members(department_id, user_id, role_in_dept) VALUES ('TO_TOAN',?,'HEAD'),('TO_TOAN',?,'MEMBER'),('TO_VAN',?,'HEAD')",
                headToan, teacherToan, headVan);
        jdbc.update("INSERT INTO students(id, student_code, date_of_birth, gender, enrollment_year) VALUES (?,'M4-HS-REP','2009-05-10','NAM',2024)", student);

        long yearId = jdbc.queryForObject("INSERT INTO academic_years(name,start_date,end_date) VALUES ('M4-DEPT-2026','2026-09-05','2027-05-31') RETURNING id", Long.class);
        jdbc.update("INSERT INTO subject_year_results(student_id, subject_id, academic_year_id, avg_score, is_complete) VALUES (?,'TOAN',?,8.4,TRUE)", student, yearId);

        UserPrincipal pHeadToan = actor(headToan, "to_truong", "DEPARTMENT", "TO_TOAN");
        UserPrincipal pTeacherToan = actor(teacherToan, "teacher", "DEPARTMENT", "TO_TOAN");
        UserPrincipal pHeadVan = actor(headVan, "to_truong", "DEPARTMENT", "TO_VAN");
        UserPrincipal pVp = actor(vp, "pho_hieu_truong", "GLOBAL", "*");

        // PQ-03: Tổ trưởng Toán chỉ thấy TO_TOAN, không xem được TO_VAN
        mvc.perform(with(get("/api/v1/departments"), pHeadToan))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(1))
                .andExpect(jsonPath("$.data[0].id").value("TO_TOAN"));
        mvc.perform(with(get("/api/v1/departments/TO_VAN"), pHeadToan))
                .andExpect(status().isForbidden());
        // PHT xem được toàn bộ 11 tổ/bộ phận chuẩn
        mvc.perform(with(get("/api/v1/departments"), pVp))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(11));

        // NV-05: GV soạn kế hoạch -> gửi -> Tổ trưởng từ chối (lý do) -> sửa & gửi lại -> Tổ trưởng duyệt -> PHT duyệt
        String createRes = mvc.perform(with(post("/api/v1/departments/TO_TOAN/plans").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"academicYearId":%d,"planType":"TEACHING","period":"YEAR","periodValue":"2026-2027",
                                 "title":"Kế hoạch Toán nháp","content":"Nội dung bản 1","progressPercent":20}
                                """.formatted(yearId)), pTeacherToan))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status").value("DRAFT"))
                .andReturn().getResponse().getContentAsString();
        JsonNode created = json.readTree(createRes).get("data");
        long planId = created.get("id").asLong();

        // Gửi duyệt
        mvc.perform(with(post("/api/v1/departments/TO_TOAN/plans/" + planId + "/review").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"version\":0,\"action\":\"SUBMIT\"}"), pTeacherToan))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("SUBMITTED"));

        // Tổ trưởng Văn duyệt kế hoạch tổ Toán -> 403
        mvc.perform(with(post("/api/v1/departments/TO_TOAN/plans/" + planId + "/review").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"version\":1,\"action\":\"APPROVE_HEAD\"}"), pHeadVan))
                .andExpect(status().isForbidden());

        // Tổ trưởng Toán từ chối không ghi lý do -> 400; có lý do -> REJECTED
        mvc.perform(with(post("/api/v1/departments/TO_TOAN/plans/" + planId + "/review").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"version\":1,\"action\":\"REJECT\"}"), pHeadToan))
                .andExpect(status().isBadRequest());

        mvc.perform(with(post("/api/v1/departments/TO_TOAN/plans/" + planId + "/review").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"version\":1,\"action\":\"REJECT\",\"reviewNotes\":\"Bổ sung phân phối chuyên đề\"}"), pHeadToan))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("REJECTED"));

        // Tác giả sửa nội dung và gửi lại -> Tổ trưởng duyệt -> PHT duyệt
        mvc.perform(with(put("/api/v1/departments/TO_TOAN/plans/" + planId).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"version\":2,\"title\":\"Kế hoạch Toán hoàn chỉnh\",\"content\":\"Đã bổ sung chuyên đề\",\"progressPercent\":65}"), pTeacherToan))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.version").value(3));

        mvc.perform(with(post("/api/v1/departments/TO_TOAN/plans/" + planId + "/review").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"version\":3,\"action\":\"SUBMIT\"}"), pTeacherToan))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("SUBMITTED"));

        mvc.perform(with(post("/api/v1/departments/TO_TOAN/plans/" + planId + "/review").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"version\":4,\"action\":\"APPROVE_HEAD\",\"reviewNotes\":\"Đồng ý trình BGH\"}"), pHeadToan))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("APPROVED_BY_HEAD"));

        mvc.perform(with(post("/api/v1/departments/TO_TOAN/plans/" + planId + "/review").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"version\":5,\"action\":\"APPROVE_VP\",\"reviewNotes\":\"Phê duyệt thực hiện\"}"), pVp))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("APPROVED_BY_VP"));

        // Họp tổ & biên bản + điểm danh -> Báo cáo tổ (buổi SCHEDULED chưa có điểm danh và chặn ghi biên bản sớm)
        String meetRes = mvc.perform(with(post("/api/v1/departments/TO_TOAN/meetings").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"scheduledAt":"2026-10-10T07:00:00Z","location":"Phòng Toán","title":"Họp tháng 10","agenda":"Thống nhất đề GK1","secretaryId":%d}
                                """.formatted(teacherToan)), pHeadToan))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status").value("SCHEDULED"))
                .andExpect(jsonPath("$.data.attendees").isEmpty())
                .andReturn().getResponse().getContentAsString();
        long meetingId = json.readTree(meetRes).get("data").get("id").asLong();

        mvc.perform(with(put("/api/v1/departments/TO_TOAN/meetings/" + meetingId).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"version":0,"status":"SCHEDULED","attendees":[{"userId":%d,"attendance":"PRESENT"}]}
                                """.formatted(headToan)), pTeacherToan))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("MEETING_NOT_HELD"));

        mvc.perform(with(put("/api/v1/departments/TO_TOAN/meetings/" + meetingId).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"version":0,"minutes":"Biên bản đã chốt","status":"DONE",
                                 "attendees":[{"userId":%d,"attendance":"PRESENT"},{"userId":%d,"attendance":"EXCUSED","note":"Coi thi"}]}
                                """.formatted(headToan, teacherToan)), pTeacherToan))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("DONE"))
                .andExpect(jsonPath("$.data.attendees.length()").value(2));

        mvc.perform(with(get("/api/v1/departments/TO_TOAN/report").param("academicYearId", Long.toString(yearId)), pHeadToan))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.plansSummary.byStatus.APPROVED_BY_VP").value(1))
                .andExpect(jsonPath("$.data.meetingsSummary.doneCount").value(1))
                .andExpect(jsonPath("$.data.subjectAverages[0].subjectId").value("TOAN"))
                .andExpect(jsonPath("$.data.subjectAverages[0].averageScore").value(8.4));

        // Góp ý Claude: Tổ trưởng tự soạn kế hoạch -> khi gửi đi thẳng sang APPROVED_BY_HEAD, không được tự APPROVE_HEAD
        String headPlanRes = mvc.perform(with(post("/api/v1/departments/TO_TOAN/plans").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"academicYearId":%d,"planType":"MEETING","period":"MONTH","periodValue":"2026-11",
                                 "title":"Kế hoạch sinh hoạt do Tổ trưởng soạn","content":"Nội dung sinh hoạt"}
                                """.formatted(yearId)), pHeadToan))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status").value("DRAFT"))
                .andReturn().getResponse().getContentAsString();
        long headPlanId = json.readTree(headPlanRes).get("data").get("id").asLong();

        mvc.perform(with(post("/api/v1/departments/TO_TOAN/plans/" + headPlanId + "/review").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"version\":0,\"action\":\"APPROVE_HEAD\"}"), pHeadToan))
                .andExpect(status().isForbidden());

        mvc.perform(with(post("/api/v1/departments/TO_TOAN/plans/" + headPlanId + "/review").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"version\":0,\"action\":\"SUBMIT\"}"), pHeadToan))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("APPROVED_BY_HEAD"));
    }

    @Test
    void studentRewardsAndDisciplinesSupportProposalApprovalRevocationAndPrivacy() throws Exception {
        long student = createUser("m4_aff_hs");
        long homeroom = createUser("m4_aff_gvcn");
        long registrar = createUser("m4_aff_gv");

        jdbc.update("INSERT INTO students(id, student_code, date_of_birth, gender, enrollment_year) VALUES (?,'M4-HS-AFF','2010-02-15','NU',2025)", student);
        long yearId = jdbc.queryForObject("INSERT INTO academic_years(name,start_date,end_date,is_current) VALUES ('M4-AFF-2026','2026-09-05','2027-05-31',FALSE) RETURNING id", Long.class);
        long classId = jdbc.queryForObject("INSERT INTO classes(academic_year_id,name,grade_level,homeroom_teacher_id) VALUES (?,'M4-11A1',11,?) RETURNING id", Long.class, yearId, homeroom);
        jdbc.update("INSERT INTO enrollments(student_id,class_id,academic_year_id,status) VALUES (?,?,?,'STUDYING')", student, classId, yearId);

        UserPrincipal pHomeroom = actor(homeroom, "gv_chunhiem", "CLASS", Long.toString(classId));
        UserPrincipal pRegistrar = actor(registrar, "giao_vu", "GLOBAL", "*");
        UserPrincipal pStudent = actor(student, "student", "SELF", "self");

        // GVCN tạo đề xuất khen thưởng -> PROPOSED; HS chưa thấy bản nháp
        String rRes = mvc.perform(with(post("/api/v1/profiles/students/" + student + "/rewards").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"academicYearId":%d,"level":"TRUONG","title":"HS Tiêu biểu tháng 10","content":"Tích cực phong trào"}
                                """.formatted(yearId)), pHomeroom))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status").value("PROPOSED"))
                .andReturn().getResponse().getContentAsString();
        long rewardId = json.readTree(rRes).get("data").get("id").asLong();

        mvc.perform(with(get("/api/v1/profiles/students/" + student + "/rewards"), pStudent))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data").isEmpty());

        // Giáo vụ duyệt -> APPROVED; HS xem thấy ngay
        mvc.perform(with(put("/api/v1/profiles/students/" + student + "/rewards/" + rewardId).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"level":"TRUONG","title":"HS Tiêu biểu tháng 10","content":"Tích cực phong trào",
                                 "decisionNo":"QĐ-KT-10","decidedAt":"2026-10-30","status":"APPROVED","version":0}
                                """), pRegistrar))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("APPROVED"));

        // Giáo vụ ghi quyết định kỷ luật rồi thu hồi
        String dRes = mvc.perform(with(post("/api/v1/profiles/students/" + student + "/disciplines").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"academicYearId":%d,"form":"KHIEN_TRACH","reason":"Nghỉ sinh hoạt không báo","decisionNo":"QĐ-KL-01","decidedAt":"2026-11-05"}
                                """.formatted(yearId)), pRegistrar))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status").value("ACTIVE"))
                .andReturn().getResponse().getContentAsString();
        long discId = json.readTree(dRes).get("data").get("id").asLong();

        // GVCN không được tự thu hồi -> 403; Giáo vụ thu hồi -> REVOKED
        mvc.perform(with(post("/api/v1/profiles/students/" + student + "/disciplines/" + discId + "/revoke").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"revokeReason\":\"Đã khắc phục tốt\"}"), pHomeroom))
                .andExpect(status().isForbidden());

        mvc.perform(with(post("/api/v1/profiles/students/" + student + "/disciplines/" + discId + "/revoke").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"revokeReason\":\"Đã khắc phục tốt\",\"version\":0}"), pRegistrar))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("REVOKED"));

        mvc.perform(with(get("/api/v1/profiles/students/" + student + "/rewards"), pStudent))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(2));
        mvc.perform(with(get("/api/v1/profiles/students/" + student + "/affairs"), pStudent))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.rewards.length()").value(1))
                .andExpect(jsonPath("$.data.disciplines[0].status").value("REVOKED"))
                .andExpect(jsonPath("$.data.permissions.canDecide").value(false));
    }

    private long createUser(String username) {
        return jdbc.queryForObject("INSERT INTO users(username,email,password_hash,full_name) VALUES (?,?,?,?) RETURNING id",
                Long.class, username, username + "@demo.example.test", "disabled", "Kiểm thử " + username);
    }

    private static UserPrincipal actor(long id, String role, String scopeType, String scopeId) {
        return UserPrincipal.builder()
                .id(id).username("u" + id).status("ACTIVE").securityVersion(1L)
                .grants(List.of(new GrantDto(role, scopeType, scopeId)))
                .permissions(List.of()).authorities(List.of()).build();
    }

    private static MockHttpServletRequestBuilder with(MockHttpServletRequestBuilder req, UserPrincipal actor) {
        return req.with(authentication(new UsernamePasswordAuthenticationToken(actor, null, List.of())));
    }
}
