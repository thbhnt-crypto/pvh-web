package vn.edu.thptphanvanhon.backend.modules.admission;

import jakarta.persistence.EntityManager;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.edu.thptphanvanhon.backend.AbstractIntegrationTest;
import vn.edu.thptphanvanhon.backend.core.security.PublicRateLimiter;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.doThrow;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {"ADMISSION_MOCK_ENABLED=true", "app.admission.news.enabled=false"})
@AutoConfigureMockMvc
@Transactional
@EnabledIfSystemProperty(named = "liveIntegration", matches = "true")
class AdmissionIntegrationTest extends AbstractIntegrationTest {
    private static final String API = "/api/v1/admission/campaigns";
    private static final String PUBLIC = "/api/v1/public/admission";
    private static final String MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired ObjectMapper json;
    @Autowired UserRepository users;
    @Autowired EntityManager em;
    @MockitoSpyBean AdmissionNews news;

    @Test
    void ts01_validatesWorkbookPreviewsAndChecksToken() throws Exception {
        var staff = role("giao_vu");
        long campaign = campaign(6, 1, null, LocalDate.now().plusDays(10), Map.of("A",6));
        var file = workbook(List.of(AdmissionApiSource.sample().getFirst()));
        var data = data(mvc.perform(multipart(API + "/{id}/import/preview", campaign).file(file).with(user(staff)).with(csrf())));
        assertThat(data.get("canImport").asBoolean()).isTrue();
        assertThat(data.get("totalRows").asInt()).isEqualTo(1);

        try (var invalid = new XSSFWorkbook(new ByteArrayInputStream(file.getBytes()));
             var bytes = new ByteArrayOutputStream()) {
            var sheet = invalid.getSheetAt(0);
            var first = sheet.getRow(1);
            first.getCell(3).setCellValue("2012-02-30");
            first.getCell(6).setBlank();
            var duplicate = sheet.createRow(2);
            for (var cell : first) {
                if (cell.getCellType() == org.apache.poi.ss.usermodel.CellType.STRING) {
                    duplicate.createCell(cell.getColumnIndex()).setCellValue(cell.getStringCellValue());
                }
            }
            invalid.write(bytes);
            var bad = new MockMultipartFile("file", "loi.xlsx", MIME, bytes.toByteArray());
            var validation = data(mvc.perform(multipart(API + "/{id}/import/preview", campaign).file(bad)
                    .with(user(staff)).with(csrf())));
            assertThat(validation.get("errorRowCount").asInt()).isEqualTo(2);
            assertThat(validation.toString()).contains("Trùng số báo danh", "Ngày sinh", "Trường THCS");
            mvc.perform(multipart(API + "/{id}/import/confirm", campaign).file(bad)
                            .param("previewToken", data.get("previewToken").asText()).with(user(staff)).with(csrf()))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("PREVIEW_MISMATCH"));
        }
        mvc.perform(multipart(API + "/{id}/import/confirm", campaign).file(file)
                        .param("previewToken", data.get("previewToken").asText()).with(user(staff)).with(csrf()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.inserted").value(1));
    }

    @Test
    void ts02_publicCodePrivacyExpiryAndPaperwork() throws Exception {
        var staff = role("giao_vu");
        long id = campaign(2, 1, null, AdmissionService.today().plusDays(1), Map.of("A",2));
        String lookup = AdmissionService.newCode();
        long a = applicant(id, 1, 26, "TRUNG_TUYEN", null, null, lookup);
        mvc.perform(post(PUBLIC + "/lookup").contentType(MediaType.APPLICATION_JSON).content(body("lookupCode", lookup)))
                .andExpect(status().isForbidden());
        mvc.perform(post(PUBLIC + "/lookup").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(body("lookupCode", AdmissionService.newCode())))
                .andExpect(status().isNotFound());
        mvc.perform(post(PUBLIC + "/confirm").with(csrf()).contentType(MediaType.APPLICATION_JSON).content(body("lookupCode", lookup)))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store"))
                .andExpect(jsonPath("$.data.confirmed").value(true))
                .andExpect(jsonPath("$.data.statusLabel").value("Trúng tuyển"))
                .andExpect(jsonPath("$.data.fullName").doesNotExist())
                .andExpect(jsonPath("$.data.examNumber").doesNotExist());
        mvc.perform(post(PUBLIC + "/choices").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("lookupCode",lookup,"firstChoice","A"))))
                .andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT first_choice FROM admission_applications WHERE id=?", String.class, a)).isEqualTo("A");
        mvc.perform(put(API + "/{id}/applications/{a}/enrollment",id,a).with(user(staff)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"DA_NHAP_HOC\",\"checklist\":{\"transcript\":true,\"birthCertificate\":true,\"graduationCertificate\":true,\"photo\":true}}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.status").value("DA_NHAP_HOC"));

        String expiredCode = AdmissionService.newCode();
        long expired = campaign(1, 1, null, AdmissionService.today().minusDays(2), Map.of("A",1));
        applicant(expired, 2, 22, "TRUNG_TUYEN", null, null, expiredCode);
        mvc.perform(post(PUBLIC + "/confirm").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(body("lookupCode", expiredCode))).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ENROLLMENT_EXPIRED"));
    }

    @Test
    void ts03_quotaUsesScoresAndFallbackChoice() throws Exception {
        var staff = role("giao_vu");
        long id = campaign(4, 2, null, LocalDate.now().plusDays(10), Map.of("A",2,"B",2));
        long low = applicant(id,1,20,"DA_NHAP_HOC","A","B",null);
        long high = applicant(id,2,28,"DA_NHAP_HOC","A","B",null);
        applicant(id,3,26,"DA_NHAP_HOC","A","B",null);
        applicant(id,4,21,"DA_NHAP_HOC","A","B",null);
        mvc.perform(post(API + "/{id}/placement/preview",id).with(user(staff)).with(csrf()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.blockers.length()").value(0))
                .andExpect(jsonPath("$.data.classes[0].size").value(2))
                .andExpect(jsonPath("$.data.classes[1].size").value(2));
        assertThat(assigned(low)).isEqualTo("B");
        assertThat(assigned(high)).isEqualTo("A");

        var deadline = AdmissionService.today().plusDays(5);
        var policy = new AdmissionDtos.CampaignInput(null,2027,2,2,deadline,deadline.plusDays(2),true,
                List.of(new AdmissionDtos.OfferInput("A",1,List.of()),new AdmissionDtos.OfferInput("B",1,List.of())),
                false,"SCORE_EXAM_NUMBER");
        var created = mvc.perform(post(API).with(user(staff)).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsBytes(policy))).andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.choicePriority").value("SCORE_EXAM_NUMBER"));
        long configured = json.readTree(created.andReturn().getResponse().getContentAsByteArray()).get("data").get("id").asLong();
        long first = applicant(configured,1,26,"DA_NHAP_HOC","A","B",null);
        long second = applicant(configured,2,26,"DA_NHAP_HOC","A","B",null);
        jdbc.update("UPDATE admission_applications SET exam_number='K01' WHERE id=?",second);
        mvc.perform(post(API + "/{id}/placement/preview",configured).with(user(staff)).with(csrf())).andExpect(status().isOk());
        assertThat(assigned(first)).isEqualTo("B");
        assertThat(assigned(second)).isEqualTo("A");
    }

    @Test
    void ts04_balancesRespectsGroupsAllowsManualMovesAndEnforcesCapacity() throws Exception {
        var staff = role("giao_vu");
        var bg = role("hieu_truong");
        long id = campaign(6, 2, null, LocalDate.now().plusDays(10), Map.of("A",6));
        for (int i = 1; i <= 6; i++) {
            long a = applicant(id,i,29-i,"DA_NHAP_HOC","A",null,null);
            if (i <= 2) jdbc.update("UPDATE admission_applications SET fixed_class_name='10A1',together_group='GROUP' WHERE id=?", a);
        }
        var draft = data(mvc.perform(post(API + "/{id}/placement/preview",id).with(user(staff)).with(csrf())));
        assertThat(draft.get("classes").get(0).get("size").asInt()).isEqualTo(3);
        assertThat(draft.get("classes").get(1).get("size").asInt()).isEqualTo(3);
        assertThat(draft.get("statusLabel").asText()).isEqualTo("Bản nháp");
        Long swapA = jdbc.queryForObject("""
                SELECT id FROM admission_applications WHERE campaign_id=? AND class_name='10A1' AND fixed_class_name IS NULL
                """, Long.class, id);
        long swapB = draft.get("classes").get(1).get("applicationIds").get(0).asLong();
        var edit = new AdmissionDtos.EditPlacement(draft.get("version").asLong(),
                List.of(new AdmissionDtos.Move(swapA,"10A2"),new AdmissionDtos.Move(swapB,"10A1")), List.of());
        var edited = data(mvc.perform(put(API + "/{id}/placement", id).with(user(staff)).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(edit))));
        mvc.perform(post(API + "/{id}/placement/approve",id).with(user(bg)).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content(body("version", edited.get("version").asLong()))).andExpect(status().isOk());

        long over = campaign(46,1,null,LocalDate.now().plusDays(10),Map.of("A",46));
        for (int i=1; i<=46; i++) applicant(over,i,22,"DA_NHAP_HOC","A",null,null);
        mvc.perform(post(API + "/{id}/placement/preview",over).with(user(staff)).with(csrf()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.unassigned.length()").value(46))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("45 học sinh/lớp")));
    }

    @Test
    void ts05_createsProfilesAndAccountsAndCanRetryCompletion() throws Exception {
        var completed = complete();
        var first = data(completed.response());
        assertThat(first.get("createdStudents").asInt()).isEqualTo(1);
        mvc.perform(post(API + "/{id}/complete",completed.campaign()).with(user(completed.staff())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(body("version",completed.version())))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.createdStudents").value(1));
        var student = jdbc.queryForMap("""
                SELECT s.student_code,s.identity_number,s.previous_school,u.must_change_password,s.admission_year_score
                FROM students s JOIN users u ON u.id=s.id WHERE s.id=?
                """, completed.student());
        assertThat(student.get("student_code").toString()).startsWith("M10D2027");
        assertThat(student.get("identity_number")).isEqualTo("031212121212");
        assertThat(student.get("must_change_password")).isEqualTo(true);
        mvc.perform(get(API + "/{id}/classes/export",completed.campaign()).param("format","cards").with(user(completed.staff())))
                .andExpect(status().isOk()).andExpect(content().string(org.hamcrest.Matchers.not(
                        org.hamcrest.Matchers.containsString("031212121212"))));
    }

    @Test
    void ts06_enqueuesInvitationAndExistingGuardianLinkWorks() throws Exception {
        var result = complete();
        data(result.response());
        em.flush();
        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM mail_deliveries WHERE recipient=? AND subject LIKE 'Tiếp nhận học sinh%'
                """, Long.class, result.guardianEmail())).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM password_reset_tokens WHERE user_id=?",
                Long.class,result.student())).isEqualTo(1);
        var guardian = role("guardian");
        jdbc.update("INSERT INTO guardians(user_id) VALUES (?)", guardian.getId());
        Map<String, Object> stuInfo = jdbc.queryForMap("SELECT student_code, date_of_birth FROM students WHERE id=?", result.student());
        var request = mvc.perform(post("/api/v1/guardians/link-requests").with(user(guardian)).with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsBytes(Map.of(
                        "studentCode", stuInfo.get("student_code").toString(),
                        "studentDateOfBirth", stuInfo.get("date_of_birth").toString(),
                        "relationship", "MOTHER"))))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.data.status").value("PENDING"));
        long linkId = json.readTree(request.andReturn().getResponse().getContentAsByteArray()).get("data").get("id").asLong();
        mvc.perform(post("/api/v1/guardians/verify-link").with(user(result.staff())).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(Map.of("linkId",linkId,
                        "status","VERIFIED","verificationNotes","Đối chiếu hồ sơ mô phỏng"))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.status").value("VERIFIED"));
        mvc.perform(get("/api/v1/guardians/my-links").with(user(guardian)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data[0].studentId").value(result.student()));
    }

    @Test
    void ts07_publishedRosterMatchesEnrollmentAndSubjectChoice() throws Exception {
        var result = complete();
        long matching = jdbc.queryForObject("""
                SELECT count(*) FROM admission_applications a JOIN admission_campaigns z ON z.id=a.campaign_id
                JOIN admission_placement_classes p ON p.campaign_id=z.id AND p.class_name=a.class_name
                JOIN enrollments e ON e.student_id=a.student_id AND e.class_id=p.published_class_id AND e.academic_year_id=z.academic_year_id
                JOIN student_subject_choices ch ON ch.student_id=a.student_id AND ch.academic_year_id=e.academic_year_id
                JOIN subject_combinations c ON c.id=ch.combination_id AND c.code=a.assigned_combination
                WHERE z.id=? AND e.status='STUDYING'
                """,Long.class,result.campaign());
        assertThat(matching).isEqualTo(1);
        mvc.perform(get(API + "/{id}/classes/export",result.campaign()).with(user(result.staff())))
                .andExpect(status().isOk()).andExpect(content().contentType(MIME));
    }

    @Test
    void ts08_onlyStaffAndAssignedTeacherSeeTheirViews() throws Exception {
        var result = complete();
        var unauthorized = role("admin");
        mvc.perform(get(API).with(user(unauthorized))).andExpect(status().isForbidden());
        mvc.perform(get(API)).andExpect(status().isUnauthorized());
        long draft = campaign(1,1,null,LocalDate.now().plusDays(10),Map.of("A",1));
        mvc.perform(post(API + "/{id}/placement/approve",draft).with(user(result.staff())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(body("version",0)))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/admission/my-classes").with(user(role("gv_chunhiem"))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(0));
        em.clear();
        mvc.perform(get("/api/v1/admission/my-classes").with(user(principal(result.teacherId()))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data[0].students.length()").value(1))
                .andExpect(jsonPath("$.data[0].students[0].guardianEmail").doesNotExist());
    }

    @Test
    void ts09_publicNewsRetainsCacheWhenFeedFailsAndExcludesPersonalLookup() throws Exception {
        var feed = AdmissionNews.FEEDS.getFirst();
        doReturn("""
                <a href="/tuyen-sinh/x/ct/101/101">Lịch tuyển sinh lớp 10 năm 2060–2061</a>
                <a href="/tuyen-sinh/x/ct/101/102">Điểm chuẩn tuyển sinh lớp 10 năm 2060–2061</a>
                <a href="/tuyen-sinh/x/ct/101/103">Tra cứu điểm thi tuyển sinh lớp 10 năm 2060–2061</a>
                """).when(news).fetch(feed);
        assertThat(news.refresh(feed).found()).isEqualTo(2);
        assertThat(news.list(2060,null)).hasSize(2);
        var before = news.list(2060,"CUTOFF").getFirst();
        doThrow(new IOException("fixture offline")).when(news).fetch(feed);
        assertThat(news.refresh(feed).status()).isEqualTo("FAILED");
        assertThat(news.list(2060,"CUTOFF").getFirst()).isEqualTo(before);
        mvc.perform(get(PUBLIC + "/news").param("year","2060").param("type","CUTOFF"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(1))
                .andExpect(jsonPath("$.data[0].fetchedAt").exists()).andExpect(jsonPath("$.data[0].sourceUrl").exists());
    }

    @Test
    void ts10_loopbackApiAndExcelMatchAndLogDuplicates() throws Exception {
        var staff = role("giao_vu");
        long file = campaign(180,4,null,LocalDate.now().plusDays(20),Map.of("A",180));
        long api = campaign(180,4,null,LocalDate.now().plusDays(20),Map.of("A",180));
        byte[] payload = mvc.perform(get(API + "/{id}/import/template", file).param("sample","true").with(user(staff)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray();
        var xlsx = new MockMultipartFile("file","mau.xlsx",MIME,payload);
        var preview = data(mvc.perform(multipart(API + "/{id}/import/preview",file).file(xlsx)
                .with(user(staff)).with(csrf())));
        mvc.perform(multipart(API + "/{id}/import/confirm",file).file(xlsx)
                        .param("previewToken",preview.get("previewToken").asText()).with(user(staff)).with(csrf()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.inserted").value(180));
        mvc.perform(post(API + "/{id}/sync",api).with(user(staff)).with(csrf())).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.inserted").value(180));
        mvc.perform(post(API + "/{id}/sync",api).with(user(staff)).with(csrf())).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.inserted").value(0)).andExpect(jsonPath("$.data.duplicates").value(180));
        mvc.perform(get(API + "/{id}/sync-logs",api).with(user(staff))).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(2)).andExpect(jsonPath("$.data[0].duplicates").value(180));
        assertThat(fingerprint(file)).isEqualTo(fingerprint(api));
    }

    @Test
    void completedSeededDemoResetRemovesOnlyOwnedAcademicDataAndMail() throws Exception {
        var completed = complete(true);
        em.flush();
        long publishedClass = jdbc.queryForObject("""
                SELECT published_class_id FROM admission_placement_classes WHERE campaign_id=?
                """,Long.class,completed.campaign());
        var ownedMail = jdbc.queryForList("""
                SELECT delivery_id FROM admission_demo_deliveries WHERE campaign_id=?
                """,UUID.class,completed.campaign());
        assertThat(ownedMail).hasSize(2);
        UUID unrelated = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO mail_deliveries(id,recipient,subject,encrypted_body,created_at,expires_at)
                VALUES (?,?,'Một thư khác','fx',now(),now()+interval '1 day')
                """,unrelated,completed.guardianEmail());

        Path reset = Path.of("..","infra","scripts","seed-demo-school","reset_m10.sql");
        jdbc.execute(Files.readString(reset));

        assertThat(jdbc.queryForObject("SELECT count(*) FROM admission_campaigns WHERE id=?",
                Long.class,completed.campaign())).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM classes WHERE id=?",
                Long.class,publishedClass)).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM users WHERE id=?",
                Long.class,completed.student())).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM users WHERE id=?",
                Long.class,completed.teacherId())).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM enrollments WHERE student_id=?",
                Long.class,completed.student())).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM student_subject_choices WHERE student_id=?",
                Long.class,completed.student())).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM password_reset_tokens WHERE user_id=?",
                Long.class,completed.student())).isZero();
        for (UUID delivery : ownedMail) {
            assertThat(jdbc.queryForObject("SELECT count(*) FROM mail_deliveries WHERE id=?",
                    Long.class,delivery)).isZero();
        }
        assertThat(jdbc.queryForObject("SELECT count(*) FROM mail_deliveries WHERE id=?",
                Long.class,unrelated)).isEqualTo(1);
    }

    private record Completed(long campaign, long version, long student, long teacherId, String guardianEmail,
                             UserPrincipal staff, ResultActions response) {}

    private Completed complete() throws Exception {
        return complete(false);
    }

    private Completed complete(boolean seeded) throws Exception {
        var staff = role("giao_vu");
        var bg = role("hieu_truong");
        var teacher = role("teacher");
        long year = jdbc.queryForObject("""
                INSERT INTO academic_years(name,start_date,end_date) VALUES (?,'2027-09-05','2028-05-31') RETURNING id
                """,Long.class,seeded ? "DEMO M10 2027–2028" : "DEMO M10 TEST " + UUID.randomUUID().toString().substring(0,8));
        jdbc.update("INSERT INTO subject_combinations(academic_year_id,code,name) VALUES (?,'A','Tổ hợp A')",year);
        long id = campaign(1,1,year,LocalDate.now().plusDays(10),Map.of("A",1));
        if (seeded) jdbc.update("UPDATE admission_campaigns SET seed_key='M10-2027' WHERE id=?",id);
        long a = applicant(id,1,26,"DA_NHAP_HOC","A",null,null);
        String email = "ph-" + id + "@example.test";
        jdbc.update("UPDATE admission_applications SET guardian_email=?,identity_number='031212121212' WHERE id=?", email,a);
        long version = data(mvc.perform(post(API + "/{id}/placement/preview",id).with(user(staff)).with(csrf())))
                .get("version").asLong();
        version = data(mvc.perform(put(API + "/{id}/placement",id).with(user(staff)).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(new AdmissionDtos.EditPlacement(
                        version,List.of(),List.of(new AdmissionDtos.Homeroom("10A1",teacher.getId()))))))).get("version").asLong();
        mvc.perform(post(API + "/{id}/placement/approve",id).with(user(bg)).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content(body("version",version))).andExpect(status().isOk());
        ResultActions result = mvc.perform(post(API + "/{id}/complete",id).with(user(staff)).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(body("version",version)));
        result.andExpect(status().isOk());
        return new Completed(id,version,jdbc.queryForObject("SELECT student_id FROM admission_applications WHERE id=?",
                Long.class,a),teacher.getId(),email,staff,result);
    }

    private UserPrincipal role(String role) {
        String name = "m10_" + UUID.randomUUID().toString().substring(0,12);
        long id = jdbc.queryForObject("""
                INSERT INTO users(username,email,full_name,password_hash) VALUES (?,?,'M10 fixture','x') RETURNING id
                """, Long.class,name,name + "@example.test");
        jdbc.update("INSERT INTO user_role_scopes(user_id,role_id,scope_type,scope_id) VALUES (?,?,'GLOBAL','*')",id,role);
        return principal(id);
    }

    private UserPrincipal principal(long id) { return UserPrincipal.create(users.findById(id).orElseThrow()); }

    private long campaign(int quota, int classes, Long year, LocalDate deadline, Map<String, Integer> offers) {
        long id = jdbc.queryForObject("""
                INSERT INTO admission_campaigns(academic_year_id,intake_year,quota,planned_classes,enrollment_deadline,choice_deadline,demo)
                VALUES (?,2027,?,?,?,?,true) RETURNING id
                """, Long.class,year,quota,classes,deadline,deadline.plusDays(2));
        offers.forEach((code,count) -> jdbc.update("""
                INSERT INTO admission_offers(campaign_id,combination_code,quota) VALUES (?,?,?)
                """,id,code,count));
        return id;
    }

    private long applicant(long campaign, int i, int total, String status, String first, String second, String lookup) {
        return jdbc.queryForObject("""
                INSERT INTO admission_applications(campaign_id,application_code,exam_number,full_name,birth_date,gender,
                   middle_school,math_score,literature_score,language_score,total_score,winning_preference,lookup_hash,
                   status,first_choice,second_choice) VALUES (?,?,?,?,'2012-04-21',?,'THCS Mô phỏng',8,8,8,?,1,?,?,?,?) RETURNING id
                """,Long.class,campaign,"H"+i,"S"+i,"Học sinh "+i,i%2==0?"FEMALE":"MALE",total,
                PublicRateLimiter.digest(lookup == null ? AdmissionService.newCode() : lookup),status,first,second);
    }

    private MockMultipartFile workbook(List<AdmissionDtos.Applicant> rows) {
        return new MockMultipartFile("file","mau.xlsx",MIME,AdmissionWorkbook.template(rows).getBody());
    }

    private String assigned(long id) {
        return jdbc.queryForObject("SELECT assigned_combination FROM admission_applications WHERE id=?",String.class,id);
    }

    private String fingerprint(long id) {
        return jdbc.queryForObject("""
                SELECT jsonb_agg(to_jsonb(a)-ARRAY['id','campaign_id','lookup_hash'] ORDER BY application_code)::text
                FROM admission_applications a WHERE campaign_id=?
                """, String.class,id);
    }

    private String body(String key, Object value) { return json.writeValueAsString(Map.of(key,value)); }

    private JsonNode data(ResultActions result) throws Exception {
        return json.readTree(result.andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray()).get("data");
    }
}
