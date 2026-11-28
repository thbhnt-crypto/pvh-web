package vn.edu.thptphanvanhon.backend.modules.grading;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import vn.edu.thptphanvanhon.backend.AbstractIntegrationTest;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.grading.dto.GradeDtos.AssessmentInput;
import vn.edu.thptphanvanhon.backend.modules.grading.service.GradeService;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;

import java.math.BigDecimal;
import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@EnabledIfSystemProperty(named = "liveIntegration", matches = "true")
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class Tt22GradingIntegrationTest extends AbstractIntegrationTest {
    private static final JsonMapper JSON = JsonMapper.builder().build();

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired UserRepository users;
    @Autowired GradeService legacyGrades;

    private UserPrincipal principalOf(Long userId) {
        return UserPrincipal.create(users.findById(userId).orElseThrow());
    }

    private Long createUserWithGrant(String prefix, String roleId, String scopeType, String scopeId) {
        String uname = prefix + "_" + UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        Long id = jdbc.queryForObject("""
                INSERT INTO users(username, email, password_hash, full_name, status)
                VALUES (?, ?, 'hash', ?, 'ACTIVE') RETURNING id
                """, Long.class, uname, uname + "@demo.example.test", "Test " + prefix);
        jdbc.update("INSERT INTO user_role_scopes(user_id, role_id, scope_type, scope_id) VALUES (?, ?, ?, ?)",
                id, roleId, scopeType, scopeId);
        return id;
    }

    @Test
    void fullTt22LifecycleMakeupCommentVisibilitySignoffResignAndExport() throws Exception {
        String tag = UUID.randomUUID().toString().replace("-", "").substring(0, 6);

        // Create 3 academic years so we can verify 3-year transcript
        Long y1 = jdbc.queryForObject("INSERT INTO academic_years(name,start_date,end_date,is_current) VALUES (?,'2024-09-05','2025-05-31',false) RETURNING id", Long.class, "Y1-" + tag);
        Long y2 = jdbc.queryForObject("INSERT INTO academic_years(name,start_date,end_date,is_current) VALUES (?,'2025-09-05','2026-05-31',false) RETURNING id", Long.class, "Y2-" + tag);
        Long y3 = jdbc.queryForObject("INSERT INTO academic_years(name,start_date,end_date,is_current) VALUES (?,'2026-09-05','2027-05-31',false) RETURNING id", Long.class, "Y3-" + tag);

        Long y1t1 = jdbc.queryForObject("INSERT INTO terms(academic_year_id,name,term_number,start_date,end_date) VALUES (?,'HK1',1,'2024-09-05','2025-01-15') RETURNING id", Long.class, y1);
        Long y2t1 = jdbc.queryForObject("INSERT INTO terms(academic_year_id,name,term_number,start_date,end_date) VALUES (?,'HK1',1,'2025-09-05','2026-01-15') RETURNING id", Long.class, y2);
        Long t1 = jdbc.queryForObject("INSERT INTO terms(academic_year_id,name,term_number,start_date,end_date) VALUES (?,'HK1',1,'2026-09-05','2027-01-15') RETURNING id", Long.class, y3);
        Long t2 = jdbc.queryForObject("INSERT INTO terms(academic_year_id,name,term_number,start_date,end_date) VALUES (?,'HK2',2,'2027-01-16','2027-05-31') RETURNING id", Long.class, y3);

        Long htId = createUserWithGrant("ht", "hieu_truong", "GLOBAL", "*");
        Long giaoVuId = createUserWithGrant("gvu", "giao_vu", "GLOBAL", "*");
        Long adminId = createUserWithGrant("adm", "admin", "GLOBAL", "*");
        Long gvcnId = createUserWithGrant("gvcn", "teacher", "GLOBAL", "*");
        Long gvOtherId = createUserWithGrant("gv_other", "gv_bomon", "SUBJECT", "TOAN");

        Long c10 = jdbc.queryForObject("INSERT INTO classes(academic_year_id,name,grade_level,homeroom_teacher_id) VALUES (?,'10A1',10,?) RETURNING id", Long.class, y1, gvcnId);
        Long c11 = jdbc.queryForObject("INSERT INTO classes(academic_year_id,name,grade_level,homeroom_teacher_id) VALUES (?,'11A1',11,?) RETURNING id", Long.class, y2, gvcnId);
        Long c12 = jdbc.queryForObject("INSERT INTO classes(academic_year_id,name,grade_level,homeroom_teacher_id) VALUES (?,'12A1',12,?) RETURNING id", Long.class, y3, gvcnId);
        jdbc.update("INSERT INTO user_role_scopes(user_id, role_id, scope_type, scope_id) VALUES (?, 'gv_chunhiem', 'CLASS', ?)", gvcnId, c12.toString());

        // Student 1 (makeup L2 replaces L1 EXCUSED) & Student 2 (UNEXCUSED without makeup -> 0)
        Long stu1Id = createUserWithGrant("hs1", "student", "SELF", "self");
        Long stu2Id = createUserWithGrant("hs2", "student", "SELF", "self");
        jdbc.update("INSERT INTO students(id,student_code,moet_student_id,date_of_birth,gender,enrollment_year) VALUES (?,?,?,'2009-04-15','NAM',2024)",
                stu1Id, "HS1-" + tag, "MOET1-" + tag);
        jdbc.update("INSERT INTO students(id,student_code,moet_student_id,date_of_birth,gender,enrollment_year) VALUES (?,?,?,'2009-08-20','NU',2024)",
                stu2Id, "HS2-" + tag, "MOET2-" + tag);

        jdbc.update("INSERT INTO enrollments(student_id,class_id,academic_year_id,status) VALUES (?,?,?,'STUDYING'),(?,?,?,'STUDYING'),(?,?,?,'STUDYING')",
                stu1Id, c10, y1, stu1Id, c11, y2, stu1Id, c12, y3);
        jdbc.update("INSERT INTO enrollments(student_id,class_id,academic_year_id,status) VALUES (?,?,?,'STUDYING')",
                stu2Id, c12, y3);

        // Verified guardian for stu1
        Long phId = createUserWithGrant("ph1", "guardian", "GLOBAL", "*");
        Long guardianRowId = jdbc.queryForObject("INSERT INTO guardians(user_id,relationship) VALUES (?,'MOTHER') RETURNING id", Long.class, phId);
        jdbc.update("INSERT INTO guardian_student_links(guardian_id,student_id,status,relationship,verified_by,verified_at) VALUES (?,?,'VERIFIED','MOTHER',?,now())",
                guardianRowId, stu1Id, htId);

        // Assign 6 SCORE subjects + 1 COMMENT subject (THE_DUC) to c12 in t1 & t2
        String[] scoreSubjects = {"TOAN", "VAN", "ANH", "SU", "QPAN", "LY"};
        Map<String, Long> subjectTeachers = new LinkedHashMap<>();
        for (String sub : scoreSubjects) {
            Long tid = createUserWithGrant("gv_" + sub.toLowerCase(Locale.ROOT), "gv_bomon", "SUBJECT", sub);
            subjectTeachers.put(sub, tid);
            jdbc.update("INSERT INTO teaching_assignments(academic_year_id,term_id,class_id,subject_id,teacher_id) VALUES (?,?,?,?,?),(?,?,?,?,?)",
                    y3, t1, c12, sub, tid, y3, t2, c12, sub, tid);
        }
        Long gvTdId = createUserWithGrant("gv_td", "gv_bomon", "SUBJECT", "THE_DUC");
        subjectTeachers.put("THE_DUC", gvTdId);
        jdbc.update("INSERT INTO teaching_assignments(academic_year_id,term_id,class_id,subject_id,teacher_id) VALUES (?,?,?,?,?),(?,?,?,?,?)",
                y3, t1, c12, "THE_DUC", gvTdId, y3, t2, c12, "THE_DUC", gvTdId);
        jdbc.update("INSERT INTO teaching_assignments(academic_year_id,term_id,class_id,subject_id,teacher_id) VALUES (?,?,?,?,?),(?,?,?,?,?)",
                y1, y1t1, c10, "TOAN", subjectTeachers.get("TOAN"), y2, y2t1, c11, "TOAN", subjectTeachers.get("TOAN"));

        UserPrincipal pGiaoVu = principalOf(giaoVuId);
        UserPrincipal pHt = principalOf(htId);
        UserPrincipal pGvcn = principalOf(gvcnId);
        UserPrincipal pAdmin = principalOf(adminId);
        UserPrincipal pGvOther = principalOf(gvOtherId);
        UserPrincipal pStu1 = principalOf(stu1Id);
        UserPrincipal pPh1 = principalOf(phId);
        UserPrincipal pGvToan = principalOf(subjectTeachers.get("TOAN"));
        UserPrincipal pGvTd = principalOf(gvTdId);

        // 1. Permission checks: unassigned teacher & technical admin get 403
        mvc.perform(get("/api/v1/grading/gradebooks/{c}/TOAN", c12).param("termId", t1.toString()).with(user(pGvOther)))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/grading/students/{s}/transcript", stu1Id).with(user(pAdmin)))
                .andExpect(status().isForbidden());

        // 2. Verify TX column counts: TOAN (105 -> 4 TX), SU (52 -> 3 TX), QPAN (35 -> 2 TX), THE_DUC (COMMENT -> 2 TX)
        JsonNode uninitToan = JSON.readTree(mvc.perform(get("/api/v1/grading/gradebooks/{c}/TOAN", c12)
                        .param("termId", t1.toString()).with(user(pGvToan)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString()).get("data");
        assertEquals("UNINITIALIZED", uninitToan.get("status").asText());
        assertEquals(4, uninitToan.get("txCount").asInt());
        assertEquals(6, uninitToan.get("columns").size());

        JsonNode uninitSu = JSON.readTree(mvc.perform(get("/api/v1/grading/gradebooks/{c}/SU", c12)
                        .param("termId", t1.toString()).with(user(pGiaoVu)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertEquals(3, uninitSu.get("txCount").asInt());

        JsonNode uninitQpan = JSON.readTree(mvc.perform(get("/api/v1/grading/gradebooks/{c}/QPAN", c12)
                        .param("termId", t1.toString()).with(user(pGiaoVu)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertEquals(2, uninitQpan.get("txCount").asInt());

        // 3. Initialize & enter scores across HK1 & HK2
        // For TOAN HK1:
        // - stu1: TX = [9, 9, 10, 8], GK L1 = EXCUSED ("Ốm"), GK L2 = 8.5, CK L1 = 9.0 => (36 + 17 + 27)/9 = 80/9 = 8.9
        // - stu2: TX = [7, 7, 7, 7], GK L1 = UNEXCUSED ("Bỏ thi"), no L2 => 0, CK L1 = 6.0 => (28 + 0 + 18)/9 = 46/9 = 5.1
        JsonNode initToanT1 = JSON.readTree(mvc.perform(post("/api/v1/grading/gradebooks/{c}/TOAN/initialize", c12)
                        .with(user(pGvToan)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"termId\":" + t1 + "}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertEquals("OPEN", initToanT1.get("status").asText());

        long tx1Id = initToanT1.get("columns").get(0).get("assessmentId").asLong();
        long tx2Id = initToanT1.get("columns").get(1).get("assessmentId").asLong();
        long tx3Id = initToanT1.get("columns").get(2).get("assessmentId").asLong();
        long tx4Id = initToanT1.get("columns").get(3).get("assessmentId").asLong();
        long gkId = initToanT1.get("columns").get(4).get("assessmentId").asLong();
        long ckId = initToanT1.get("columns").get(5).get("assessmentId").asLong();

        String batchToanT1 = """
                {
                  "termId": %d,
                  "version": 0,
                  "scores": [
                    {"studentId": %d, "assessmentId": %d, "attempt": 1, "value": 9.0},
                    {"studentId": %d, "assessmentId": %d, "attempt": 1, "value": 9.0},
                    {"studentId": %d, "assessmentId": %d, "attempt": 1, "value": 10.0},
                    {"studentId": %d, "assessmentId": %d, "attempt": 1, "value": 8.0},
                    {"studentId": %d, "assessmentId": %d, "attempt": 1, "absenceType": "EXCUSED", "absenceReason": "Nghỉ ốm có giấy phép"},
                    {"studentId": %d, "assessmentId": %d, "attempt": 2, "value": 8.5},
                    {"studentId": %d, "assessmentId": %d, "attempt": 1, "value": 9.0},
                    {"studentId": %d, "assessmentId": %d, "attempt": 1, "value": 7.0},
                    {"studentId": %d, "assessmentId": %d, "attempt": 1, "value": 7.0},
                    {"studentId": %d, "assessmentId": %d, "attempt": 1, "value": 7.0},
                    {"studentId": %d, "assessmentId": %d, "attempt": 1, "value": 7.0},
                    {"studentId": %d, "assessmentId": %d, "attempt": 1, "absenceType": "UNEXCUSED", "absenceReason": "Vắng không phép"},
                    {"studentId": %d, "assessmentId": %d, "attempt": 1, "value": 6.0}
                  ]
                }
                """.formatted(t1,
                stu1Id, tx1Id, stu1Id, tx2Id, stu1Id, tx3Id, stu1Id, tx4Id,
                stu1Id, gkId, stu1Id, gkId, stu1Id, ckId,
                stu2Id, tx1Id, stu2Id, tx2Id, stu2Id, tx3Id, stu2Id, tx4Id,
                stu2Id, gkId, stu2Id, ckId);

        JsonNode savedToanT1 = JSON.readTree(mvc.perform(put("/api/v1/grading/gradebooks/{c}/TOAN/scores", c12)
                        .with(user(pGvToan)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(batchToanT1))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");

        assertEquals(1L, savedToanT1.get("version").asLong());
        for (JsonNode stNode : savedToanT1.get("students")) {
            if (stNode.get("studentId").asLong() == stu1Id) {
                assertEquals(new BigDecimal("8.9"), stNode.get("result").get("average").decimalValue());
                assertThat(stNode.get("result").get("complete").asBoolean()).isTrue();
            } else {
                assertEquals(new BigDecimal("5.1"), stNode.get("result").get("average").decimalValue());
                assertThat(stNode.get("result").get("complete").asBoolean()).isTrue();
            }
        }

        // 4. Before PUBLISH: Student & Guardian must NOT see unpublished scores!
        JsonNode stuBeforePub = JSON.readTree(mvc.perform(get("/api/v1/grading/students/{s}/results", stu1Id)
                        .param("academicYearId", y3.toString()).with(user(pStu1)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        JsonNode toanForStuBefore = findSubject(stuBeforePub.get("subjects"), "TOAN");
        JsonNode hk1Before = toanForStuBefore.get("terms").get(0);
        assertThat(hk1Before.get("published").asBoolean()).isFalse();
        assertThat(hk1Before.get("average").isNull()).isTrue();
        assertThat(hk1Before.get("txScores")).isEmpty();
        assertThat(hk1Before.get("gkScore").isNull()).isTrue();
        assertThat(hk1Before.get("ckScore").isNull()).isTrue();

        // 5. Lock TOAN HK1 -> verify legacy API also blocked on LOCKED gradebook -> Publish TOAN HK1
        JsonNode lockedToanT1 = JSON.readTree(mvc.perform(put("/api/v1/grading/gradebooks/{c}/TOAN/status", c12)
                        .with(user(pGiaoVu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"termId\":" + t1 + ",\"version\":1,\"action\":\"LOCK\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertEquals("LOCKED", lockedToanT1.get("status").asText());

        // Legacy API must also reject creating/modifying assessments when gradebook is LOCKED
        assertThrows(Exception.class, () -> legacyGrades.createAssessment(
                new AssessmentInput(c12, t1, "TOAN", "Cột thêm trái phép", "ORAL"), pGvToan));

        // Publish TOAN HK1
        mvc.perform(put("/api/v1/grading/gradebooks/{c}/TOAN/status", c12)
                        .with(user(pGiaoVu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"termId\":" + t1 + ",\"version\":2,\"action\":\"PUBLISH\"}"))
                .andExpect(status().isOk());

        // Now Student & Guardian see published TOAN HK1 with L2 makeup score (8.5) in gkScore!
        JsonNode stuAfterPub = JSON.readTree(mvc.perform(get("/api/v1/grading/students/{s}/results", stu1Id)
                        .param("academicYearId", y3.toString()).with(user(pPh1)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        JsonNode hk1After = findSubject(stuAfterPub.get("subjects"), "TOAN").get("terms").get(0);
        assertThat(hk1After.get("published").asBoolean()).isTrue();
        assertEquals(new BigDecimal("8.9"), hk1After.get("average").decimalValue());
        assertEquals(4, hk1After.get("txScores").size());
        assertEquals(new BigDecimal("8.5"), hk1After.get("gkScore").decimalValue());
        assertEquals(new BigDecimal("9.0"), hk1After.get("ckScore").decimalValue());

        // 6. Populate remaining subjects of HK1 & all subjects of HK2 (including COMMENT subject THE_DUC), lock & publish all
        fillAndPublishRemainingSubjects(c12, t1, t2, stu1Id, stu2Id, subjectTeachers, pGiaoVu);

        // Verify COMMENT subject shape in student results: txScores=[], gkScore=null, ckScore=null, commentValue="DAT"
        JsonNode fullResults = JSON.readTree(mvc.perform(get("/api/v1/grading/students/{s}/results", stu1Id)
                        .param("academicYearId", y3.toString()).with(user(pStu1)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        JsonNode tdSubj = findSubject(fullResults.get("subjects"), "THE_DUC");
        assertEquals("COMMENT", tdSubj.get("evaluationMode").asText());
        assertThat(tdSubj.get("terms").get(0).get("txScores")).isEmpty();
        assertThat(tdSubj.get("terms").get(0).get("gkScore").isNull()).isTrue();
        assertEquals("DAT", tdSubj.get("terms").get(0).get("commentValue").asText());
        assertEquals("DAT", tdSubj.get("year").get("commentValue").asText());

        // 7. GVCN enters conduct for HK1 & HK2
        mvc.perform(put("/api/v1/grading/classes/{c}/conduct/{s}", c12, stu1Id)
                        .with(user(pGvcn)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"termId\":" + t1 + ",\"version\":0,\"conductResult\":\"TOT\",\"homeroomComment\":\"Chăm ngoan HK1\"}"))
                .andExpect(status().isOk());
        mvc.perform(put("/api/v1/grading/classes/{c}/conduct/{s}", c12, stu1Id)
                        .with(user(pGvcn)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"termId\":" + t2 + ",\"version\":0,\"conductResult\":\"TOT\",\"homeroomComment\":\"Hoàn thành xuất sắc năm học\"}"))
                .andExpect(status().isOk());

        JsonNode classRes = JSON.readTree(mvc.perform(get("/api/v1/grading/classes/{c}/results", c12)
                        .param("termId", t2.toString()).with(user(pGvcn)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertEquals(2, classRes.get("students").size());

        // 8. 3-year transcript & Principal signoff -> revision 1 SIGNED
        JsonNode transcriptBeforeSign = JSON.readTree(mvc.perform(get("/api/v1/grading/students/{s}/transcript", stu1Id)
                        .with(user(pHt)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertEquals(3, transcriptBeforeSign.get("years").size());
        JsonNode y3Before = transcriptBeforeSign.get("years").get(2);
        assertEquals("UNSIGNED", y3Before.get("signoff").get("status").asText());
        assertEquals(1, y3Before.get("signoff").get("revision").asInt());
        assertThat(y3Before.get("permissions").get("canSign").asBoolean()).isTrue();

        JsonNode signedYear = JSON.readTree(mvc.perform(post("/api/v1/grading/students/{s}/transcript/{y}/sign", stu1Id, y3)
                        .with(user(pHt)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"revision\":1}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertEquals("SIGNED", signedYear.get("signoff").get("status").asText());
        assertEquals(1, signedYear.get("signoff").get("revision").asInt());
        assertEquals("LEN_LOP", signedYear.get("annual").get("promotionStatus").asText());

        // 9. Score change request AFTER signoff -> APPROVED -> transcript moves to revision 2 NEEDS_RESIGN + audit!
        Long ckScoreIdForStu1 = jdbc.queryForObject(
                "SELECT id FROM scores WHERE assessment_id = ? AND student_id = ? AND attempt = 1",
                Long.class, ckId, stu1Id);

        JsonNode changeReq = JSON.readTree(mvc.perform(post("/api/v1/score-change-requests")
                        .with(user(pGvToan)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"scoreId\":" + ckScoreIdForStu1 + ",\"version\":0,\"newValue\":10.0,\"reason\":\"Phúc khảo bài thi cuối kỳ\"}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString()).get("data");

        mvc.perform(put("/api/v1/score-change-requests/{id}/resolve", changeReq.get("id").asLong())
                        .with(user(pGiaoVu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"version\":0,\"status\":\"APPROVED\",\"reviewNotes\":\"Đã kiểm tra biên bản chấm lại\"}"))
                .andExpect(status().isOk());

        JsonNode y3AfterEdit = JSON.readTree(mvc.perform(get("/api/v1/grading/students/{s}/results", stu1Id)
                        .param("academicYearId", y3.toString()).with(user(pHt)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertEquals("NEEDS_RESIGN", y3AfterEdit.get("signoff").get("status").asText());
        assertEquals(2, y3AfterEdit.get("signoff").get("revision").asInt());

        Integer resignAudits = jdbc.queryForObject(
                "SELECT count(*) FROM audit_logs WHERE action = 'TRANSCRIPT_NEEDS_RESIGN' AND resource_id = ?",
                Integer.class, stu1Id + ":" + y3);
        assertThat(resignAudits).isGreaterThanOrEqualTo(1);

        // Principal re-signs revision 2
        JsonNode resignedYear = JSON.readTree(mvc.perform(post("/api/v1/grading/students/{s}/transcript/{y}/sign", stu1Id, y3)
                        .with(user(pHt)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"revision\":2}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertEquals("SIGNED", resignedYear.get("signoff").get("status").asText());
        assertEquals(2, resignedYear.get("signoff").get("revision").asInt());

        // 10. HTML A4 Export contains school header, student code, component scores, and signed status
        String html = mvc.perform(get("/api/v1/grading/students/{s}/transcript/export", stu1Id).with(user(pStu1)))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.TEXT_HTML))
                .andReturn().getResponse().getContentAsString();
        assertThat(html).contains("HỌC BẠ TRUNG HỌC PHỔ THÔNG", "HS1-" + tag, "ĐĐGtx", "Phiên bản 2");

        // 11. TT22 Điều 9.3 + Điều 12–14: stu2 có 2 môn ĐTBmcn < 3.5 (tụt do 2 môn -> không điều chỉnh, học tập CHUA_DAT)
        //     đồng thời rèn luyện cả năm CHUA_DAT -> promotionStatus = REN_LUYEN_HE_VA_KIEM_TRA_LAI + cờ riêng + HTML học bạ
        jdbc.update("UPDATE subject_term_results SET avg_score = 1.5 WHERE student_id = ? AND subject_id IN ('TOAN', 'VAN') AND term_id = ?", stu2Id, t2);
        mvc.perform(put("/api/v1/grading/classes/{c}/conduct/{s}", c12, stu2Id)
                        .with(user(pGvcn)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"termId\":" + t1 + ",\"version\":0,\"conductResult\":\"CHUA_DAT\",\"homeroomComment\":\"Cần chấn chỉnh chuyên cần\"}"))
                .andExpect(status().isOk());
        mvc.perform(put("/api/v1/grading/classes/{c}/conduct/{s}", c12, stu2Id)
                        .with(user(pGvcn)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"termId\":" + t2 + ",\"version\":0,\"conductResult\":\"CHUA_DAT\",\"homeroomComment\":\"Phải rèn luyện hè và thi lại\"}"))
                .andExpect(status().isOk());

        JsonNode stu2Year = JSON.readTree(mvc.perform(get("/api/v1/grading/students/{s}/results", stu2Id)
                        .param("academicYearId", y3.toString()).with(user(pHt)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertEquals("CHUA_DAT", stu2Year.get("annual").get("learningResult").asText());
        assertEquals("CHUA_DAT", stu2Year.get("annual").get("conductResult").asText());
        assertEquals("REN_LUYEN_HE_VA_KIEM_TRA_LAI", stu2Year.get("annual").get("promotionStatus").asText());
        assertThat(stu2Year.get("annual").get("requiresSummerConduct").asBoolean()).isTrue();
        assertThat(stu2Year.get("annual").get("requiresRetest").asBoolean()).isTrue();

        String stu2Html = mvc.perform(get("/api/v1/grading/students/{s}/transcript/export", stu2Id).with(user(pHt)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(stu2Html).contains("Rèn luyện trong hè và kiểm tra, đánh giá lại");
    }

    @Test
    void studyTopicColumnConfigurableTermsNoStandaloneChuyenDeAndInProgressPartialPublish() throws Exception {
        String tag = UUID.randomUUID().toString().replace("-", "").substring(0, 6);
        Long y = jdbc.queryForObject("INSERT INTO academic_years(name,start_date,end_date,is_current) VALUES (?,'2026-09-05','2027-05-31',false) RETURNING id", Long.class, "YCD-" + tag);
        Long t1 = jdbc.queryForObject("INSERT INTO terms(academic_year_id,name,term_number,start_date,end_date) VALUES (?,'HK1',1,'2026-09-05','2027-01-15') RETURNING id", Long.class, y);
        Long t2 = jdbc.queryForObject("INSERT INTO terms(academic_year_id,name,term_number,start_date,end_date) VALUES (?,'HK2',2,'2027-01-16','2027-05-31') RETURNING id", Long.class, y);

        Long comboId = jdbc.queryForObject("INSERT INTO subject_combinations(code,name,academic_year_id) VALUES (?,'KHTN',?) RETURNING id", Long.class, "CB-" + tag, y);
        // 4 elective SCORE subjects -> sorted ASC: HOA, LY, SINH get study-topic column CĐ; TIN_HOC does not
        for (String sub : List.of("LY", "HOA", "SINH", "TIN_HOC")) {
            jdbc.update("INSERT INTO subject_combination_items(combination_id,subject_id) VALUES (?,?)", comboId, sub);
        }

        Long giaoVuId = createUserWithGrant("gvu_cd", "giao_vu", "GLOBAL", "*");
        Long gvLyId = createUserWithGrant("gv_ly_cd", "gv_bomon", "SUBJECT", "LY");
        Long gvTinId = createUserWithGrant("gv_tin_cd", "gv_bomon", "SUBJECT", "TIN_HOC");
        Long gvHdtnId = createUserWithGrant("gv_hdtn_cd", "gv_bomon", "SUBJECT", "HDTN_HN");
        Long stuId = createUserWithGrant("hs_cd", "student", "SELF", "self");
        jdbc.update("INSERT INTO students(id,student_code,moet_student_id,date_of_birth,gender,enrollment_year) VALUES (?,?,?,'2010-03-12','NAM',2025)",
                stuId, "HSCD-" + tag, "MOETCD-" + tag);

        Long clsId = jdbc.queryForObject("INSERT INTO classes(academic_year_id,name,grade_level,homeroom_teacher_id,combination_id) VALUES (?,'11A1',11,?,?) RETURNING id",
                Long.class, y, gvLyId, comboId);
        jdbc.update("INSERT INTO enrollments(student_id,class_id,academic_year_id,status) VALUES (?,?,?,'STUDYING')", stuId, clsId, y);

        // Assign LY, TIN_HOC, HDTN_HN and CHUYEN_DE (for TKB)
        jdbc.update("INSERT INTO teaching_assignments(academic_year_id,term_id,class_id,subject_id,teacher_id) VALUES (?,?,?,?,?),(?,?,?,?,?)",
                y, t1, clsId, "LY", gvLyId, y, t2, clsId, "LY", gvLyId);
        jdbc.update("INSERT INTO teaching_assignments(academic_year_id,term_id,class_id,subject_id,teacher_id) VALUES (?,?,?,?,?)",
                y, t1, clsId, "TIN_HOC", gvTinId);
        jdbc.update("INSERT INTO teaching_assignments(academic_year_id,term_id,class_id,subject_id,teacher_id) VALUES (?,?,?,?,?)",
                y, t1, clsId, "HDTN_HN", gvHdtnId);
        jdbc.update("INSERT INTO teaching_assignments(academic_year_id,term_id,class_id,subject_id,teacher_id) VALUES (?,?,?,?,?)",
                y, t1, clsId, "CHUYEN_DE", gvLyId);

        UserPrincipal pGiaoVu = principalOf(giaoVuId);
        UserPrincipal pGvLy = principalOf(gvLyId);
        UserPrincipal pStu = principalOf(stuId);

        // 1. Standalone CHUYEN_DE gradebook is rejected (400)
        mvc.perform(get("/api/v1/grading/gradebooks/{c}/CHUYEN_DE", clsId).param("termId", t1.toString()).with(user(pGiaoVu)))
                .andExpect(status().isBadRequest());

        // 2. COMMENT subject HDTN_HN (105 tiết) keeps 2 TX columns per Điều 6 khoản 2 điểm a TT22
        JsonNode hdtnGb = JSON.readTree(mvc.perform(get("/api/v1/grading/gradebooks/{c}/HDTN_HN", clsId)
                        .param("termId", t1.toString()).with(user(pGiaoVu)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertEquals(2, hdtnGb.get("txCount").asInt());

        // 3. Default chuyen_de_tx_terms = [1, 2]: LY gets 3 + 1 = 4 TX columns (4th is key=CD, title=CĐ, studyTopic=true); TIN_HOC keeps 3
        jdbc.update("INSERT INTO grading_rules(rule_key,effective_from,value_json) VALUES ('chuyen_de_tx_terms','2021-09-05','[1, 2]'::jsonb) ON CONFLICT (rule_key,effective_from) DO UPDATE SET value_json='[1, 2]'::jsonb");
        JsonNode lyInitT1 = JSON.readTree(mvc.perform(post("/api/v1/grading/gradebooks/{c}/LY/initialize", clsId)
                        .with(user(pGvLy)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"termId\":" + t1 + "}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertEquals(4, lyInitT1.get("txCount").asInt());
        JsonNode cdCol = lyInitT1.get("columns").get(3);
        assertEquals("CD", cdCol.get("key").asText());
        assertEquals("CĐ", cdCol.get("title").asText());
        assertThat(cdCol.get("studyTopic").asBoolean()).isTrue();

        JsonNode tinGb = JSON.readTree(mvc.perform(get("/api/v1/grading/gradebooks/{c}/TIN_HOC", clsId)
                        .param("termId", t1.toString()).with(user(pGiaoVu)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertEquals(3, tinGb.get("txCount").asInt());

        // 4. Mid-semester partial publish on OPEN gradebook: enter TX1=8.5 (published), TX2=9.0 (unpublished), GK=8.0 (published), CK empty
        long tx1Id = lyInitT1.get("columns").get(0).get("assessmentId").asLong();
        long tx2Id = lyInitT1.get("columns").get(1).get("assessmentId").asLong();
        long gkId = lyInitT1.get("columns").get(4).get("assessmentId").asLong();

        String partialPayload = """
                {
                  "termId": %d,
                  "version": 0,
                  "scores": [
                    {"studentId": %d, "assessmentId": %d, "attempt": 1, "value": 8.5},
                    {"studentId": %d, "assessmentId": %d, "attempt": 1, "value": 9.0},
                    {"studentId": %d, "assessmentId": %d, "attempt": 1, "value": 8.0}
                  ]
                }
                """.formatted(t1, stuId, tx1Id, stuId, tx2Id, stuId, gkId);
        mvc.perform(put("/api/v1/grading/gradebooks/{c}/LY/scores", clsId)
                        .with(user(pGvLy)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(partialPayload))
                .andExpect(status().isOk());

        jdbc.update("UPDATE assessments SET is_published = true WHERE id IN (?, ?)", tx1Id, gkId);

        JsonNode stuMidTerm = JSON.readTree(mvc.perform(get("/api/v1/grading/students/{s}/results", stuId)
                        .param("academicYearId", y.toString()).with(user(pStu)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        // CHUYEN_DE must NOT appear in subjects[]
        for (JsonNode subNode : stuMidTerm.get("subjects")) {
            assertThat(subNode.get("subjectId").asText()).isNotEqualTo("CHUYEN_DE");
        }
        JsonNode lyTerm1 = findSubject(stuMidTerm.get("subjects"), "LY").get("terms").get(0);
        assertThat(lyTerm1.get("complete").asBoolean()).isFalse();
        assertThat(lyTerm1.get("average").isNull()).isTrue();
        assertEquals(new BigDecimal("8.5"), lyTerm1.get("txScores").get(0).decimalValue());
        assertThat(lyTerm1.get("txScores").get(1).isNull()).isTrue(); // TX2 unpublished -> hidden from student
        assertEquals(new BigDecimal("8.0"), lyTerm1.get("gkScore").decimalValue());
        assertThat(lyTerm1.get("ckScore").isNull()).isTrue(); // CK empty

        // 5. Switch config chuyen_de_tx_terms = [2] (Option A): HK1 has 3 TX columns, HK2 has 4 TX columns (with CĐ)
        jdbc.update("UPDATE grading_rules SET value_json = '[2]'::jsonb WHERE rule_key = 'chuyen_de_tx_terms'");
        JsonNode lyHk1OptA = JSON.readTree(mvc.perform(get("/api/v1/grading/gradebooks/{c}/LY", clsId)
                        .param("termId", t1.toString()).with(user(pGiaoVu)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertEquals(3, lyHk1OptA.get("txCount").asInt());

        JsonNode lyHk2OptA = JSON.readTree(mvc.perform(get("/api/v1/grading/gradebooks/{c}/LY", clsId)
                        .param("termId", t2.toString()).with(user(pGiaoVu)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertEquals(4, lyHk2OptA.get("txCount").asInt());
        assertEquals("CD", lyHk2OptA.get("columns").get(3).get("key").asText());
    }

    @Test
    void midTermClassTransferMakeupUnexcusedAndDistinctAbsenceDays() throws Exception {
        String tag = UUID.randomUUID().toString().replace("-", "").substring(0, 6);
        Long y = jdbc.queryForObject("INSERT INTO academic_years(name,start_date,end_date,is_current) VALUES (?,'2026-09-05','2027-05-31',false) RETURNING id", Long.class, "YTR-" + tag);
        Long t1 = jdbc.queryForObject("INSERT INTO terms(academic_year_id,name,term_number,start_date,end_date) VALUES (?,'HK1',1,'2026-09-05','2027-01-15') RETURNING id", Long.class, y);
        Long t2 = jdbc.queryForObject("INSERT INTO terms(academic_year_id,name,term_number,start_date,end_date) VALUES (?,'HK2',2,'2027-01-16','2027-05-31') RETURNING id", Long.class, y);

        Long giaoVuId = createUserWithGrant("gvu_tr", "giao_vu", "GLOBAL", "*");
        Long htId = createUserWithGrant("ht_tr", "hieu_truong", "GLOBAL", "*");
        Long gvcn1Id = createUserWithGrant("gvcn1_tr", "teacher", "GLOBAL", "*");
        Long gvcn2Id = createUserWithGrant("gvcn2_tr", "teacher", "GLOBAL", "*");

        Long c10A1 = jdbc.queryForObject("INSERT INTO classes(academic_year_id,name,grade_level,homeroom_teacher_id) VALUES (?,'10A1',10,?) RETURNING id", Long.class, y, gvcn1Id);
        Long c10A2 = jdbc.queryForObject("INSERT INTO classes(academic_year_id,name,grade_level,homeroom_teacher_id) VALUES (?,'10A2',10,?) RETURNING id", Long.class, y, gvcn2Id);
        Long c11A1 = jdbc.queryForObject("INSERT INTO classes(academic_year_id,name,grade_level,homeroom_teacher_id) VALUES (?,'11A1',11,?) RETURNING id", Long.class, y, gvcn1Id);
        jdbc.update("INSERT INTO user_role_scopes(user_id, role_id, scope_type, scope_id) VALUES (?, 'gv_chunhiem', 'CLASS', ?),(?, 'gv_chunhiem', 'CLASS', ?)",
                gvcn1Id, c10A1.toString(), gvcn2Id, c10A2.toString());

        Long stuId = createUserWithGrant("hs_tr", "student", "SELF", "self");
        Long peerId = createUserWithGrant("hs_peer", "student", "SELF", "self");
        jdbc.update("INSERT INTO students(id,student_code,moet_student_id,date_of_birth,gender,enrollment_year) VALUES (?,?,?,'2011-04-10','NAM',2026),(?,?,?,'2011-06-12','NU',2026)",
                stuId, "HSTR-" + tag, "MOETTR-" + tag, peerId, "HSP-" + tag, "MOETP-" + tag);
        jdbc.update("INSERT INTO enrollments(student_id,class_id,academic_year_id,status) VALUES (?,?,?,'STUDYING'),(?,?,?,'STUDYING')",
                stuId, c10A1, y, peerId, c10A2, y);

        String[] scoreSubjects = {"TOAN", "VAN", "ANH", "SU", "QPAN", "LY"};
        Map<String, Long> subjectTeachers = new LinkedHashMap<>();
        for (String sub : scoreSubjects) {
            Long tid = createUserWithGrant("gvtr_" + sub.toLowerCase(Locale.ROOT), "gv_bomon", "SUBJECT", sub);
            subjectTeachers.put(sub, tid);
            jdbc.update("INSERT INTO teaching_assignments(academic_year_id,term_id,class_id,subject_id,teacher_id) VALUES (?,?,?,?,?),(?,?,?,?,?),(?,?,?,?,?),(?,?,?,?,?)",
                    y, t1, c10A1, sub, tid, y, t2, c10A1, sub, tid,
                    y, t1, c10A2, sub, tid, y, t2, c10A2, sub, tid);
        }
        Long gvTdId = createUserWithGrant("gvtr_td", "gv_bomon", "SUBJECT", "THE_DUC");
        subjectTeachers.put("THE_DUC", gvTdId);
        jdbc.update("INSERT INTO teaching_assignments(academic_year_id,term_id,class_id,subject_id,teacher_id) VALUES (?,?,?,?,?),(?,?,?,?,?),(?,?,?,?,?),(?,?,?,?,?)",
                y, t1, c10A1, "THE_DUC", gvTdId, y, t2, c10A1, "THE_DUC", gvTdId,
                y, t1, c10A2, "THE_DUC", gvTdId, y, t2, c10A2, "THE_DUC", gvTdId);

        UserPrincipal pGiaoVu = principalOf(giaoVuId);
        UserPrincipal pHt = principalOf(htId);
        UserPrincipal pGvcn1 = principalOf(gvcn1Id);
        UserPrincipal pGvcn2 = principalOf(gvcn2Id);
        UserPrincipal pGvToan = principalOf(subjectTeachers.get("TOAN"));

        // 1. Khởi tạo TOAN lớp cũ 10A1, kiểm tra chặn nhập L2 khi L1 không phải EXCUSED
        JsonNode initOldToan = JSON.readTree(mvc.perform(post("/api/v1/grading/gradebooks/{c}/TOAN/initialize", c10A1)
                        .with(user(pGvToan)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"termId\":" + t1 + "}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        long oTx1 = initOldToan.get("columns").get(0).get("assessmentId").asLong();
        long oTx2 = initOldToan.get("columns").get(1).get("assessmentId").asLong();
        long oTx3 = initOldToan.get("columns").get(2).get("assessmentId").asLong();
        long oTx4 = initOldToan.get("columns").get(3).get("assessmentId").asLong();
        long oGk = initOldToan.get("columns").get(4).get("assessmentId").asLong();

        mvc.perform(put("/api/v1/grading/gradebooks/{c}/TOAN/scores", c10A1)
                        .with(user(pGvToan)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"termId":%d,"version":0,"scores":[
                                  {"studentId":%d,"assessmentId":%d,"attempt":1,"value":7.0},
                                  {"studentId":%d,"assessmentId":%d,"attempt":2,"value":8.5}
                                ]}
                                """.formatted(t1, stuId, oGk, stuId, oGk)))
                .andExpect(status().isBadRequest());

        // Nhập điểm giữa kỳ ở 10A1: TX=[8,8,8,8], GK L1=EXCUSED, GK L2=UNEXCUSED (bỏ thi bù -> 0.0), CK chưa nhập
        mvc.perform(put("/api/v1/grading/gradebooks/{c}/TOAN/scores", c10A1)
                        .with(user(pGvToan)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"termId":%d,"version":0,"scores":[
                                  {"studentId":%d,"assessmentId":%d,"attempt":1,"value":8.0},
                                  {"studentId":%d,"assessmentId":%d,"attempt":1,"value":8.0},
                                  {"studentId":%d,"assessmentId":%d,"attempt":1,"value":8.0},
                                  {"studentId":%d,"assessmentId":%d,"attempt":1,"value":8.0},
                                  {"studentId":%d,"assessmentId":%d,"attempt":1,"absenceType":"EXCUSED","absenceReason":"Nghỉ ốm"},
                                  {"studentId":%d,"assessmentId":%d,"attempt":2,"absenceType":"UNEXCUSED","absenceReason":"Bỏ thi bù"}
                                ]}
                                """.formatted(t1, stuId, oTx1, stuId, oTx2, stuId, oTx3, stuId, oTx4, stuId, oGk, stuId, oGk)))
                .andExpect(status().isOk());

        mvc.perform(put("/api/v1/grading/classes/{c}/conduct/{s}", c10A1, stuId)
                        .with(user(pGvcn1)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"termId\":" + t1 + ",\"version\":0,\"conductResult\":\"TOT\",\"homeroomComment\":\"Tốt ở 10A1\"}"))
                .andExpect(status().isOk());

        // Điểm danh ở 10A1: 20 ngày nghỉ (trong đó 5 ngày có cả MORNING & AFTERNOON = 25 bản ghi, vẫn chỉ tính 20 buổi nghỉ theo 01 buổi/ngày)
        java.time.LocalDate baseT1 = java.time.LocalDate.of(2026, 9, 10);
        for (int i = 0; i < 20; i++) {
            java.time.LocalDate d = baseT1.plusDays(i);
            Long sMorning = jdbc.queryForObject("INSERT INTO attendance_sessions(class_id,session_date,session_type) VALUES (?,?,'MORNING') RETURNING id", Long.class, c10A1, d);
            jdbc.update("INSERT INTO attendance_records(session_id,student_id,status) VALUES (?,?,'EXCUSED_ABSENCE')", sMorning, stuId);
            if (i < 5) {
                Long sAfternoon = jdbc.queryForObject("INSERT INTO attendance_sessions(class_id,session_date,session_type) VALUES (?,?,'AFTERNOON') RETURNING id", Long.class, c10A1, d);
                jdbc.update("INSERT INTO attendance_records(session_id,student_id,status) VALUES (?,?,'EXCUSED_ABSENCE')", sAfternoon, stuId);
            }
        }

        // 2. Chặn chuyển lớp khác khối (10A1 -> 11A1)
        mvc.perform(post("/api/v1/students/{s}/enrollments", stuId)
                        .with(user(pGiaoVu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"academicYearId\":" + y + ",\"classId\":" + c11A1 + ",\"status\":\"STUDYING\"}"))
                .andExpect(status().isBadRequest());

        // Chuyển lớp cùng khối giữa kỳ (10A1 -> 10A2)
        mvc.perform(post("/api/v1/students/{s}/enrollments", stuId)
                        .with(user(pGiaoVu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"academicYearId\":" + y + ",\"classId\":" + c10A2 + ",\"status\":\"STUDYING\"}"))
                .andExpect(status().isCreated());

        Integer histCnt = jdbc.queryForObject(
                "SELECT count(*) FROM student_status_history WHERE student_id = ? AND from_class_id = ? AND to_class_id = ? AND to_status = 'STUDYING'",
                Integer.class, stuId, c10A1, c10A2);
        assertThat(histCnt).isEqualTo(1);

        // 3. Mở sổ TOAN lớp mới 10A2: điểm TX1..4 và GK L1+L2 của stuId đã được chuyển sang, nhập nốt CK = 8.0 và điểm cho peerId
        JsonNode initNewToan = JSON.readTree(mvc.perform(post("/api/v1/grading/gradebooks/{c}/TOAN/initialize", c10A2)
                        .with(user(pGvToan)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"termId\":" + t1 + "}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        long nTx1 = initNewToan.get("columns").get(0).get("assessmentId").asLong();
        long nTx2 = initNewToan.get("columns").get(1).get("assessmentId").asLong();
        long nTx3 = initNewToan.get("columns").get(2).get("assessmentId").asLong();
        long nTx4 = initNewToan.get("columns").get(3).get("assessmentId").asLong();
        long nGk = initNewToan.get("columns").get(4).get("assessmentId").asLong();
        long nCk = initNewToan.get("columns").get(5).get("assessmentId").asLong();

        JsonNode savedNewToan = JSON.readTree(mvc.perform(put("/api/v1/grading/gradebooks/{c}/TOAN/scores", c10A2)
                        .with(user(pGvToan)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"termId":%d,"version":%d,"scores":[
                                  {"studentId":%d,"assessmentId":%d,"attempt":1,"value":8.0},
                                  {"studentId":%d,"assessmentId":%d,"attempt":1,"value":8.5},
                                  {"studentId":%d,"assessmentId":%d,"attempt":1,"value":8.5},
                                  {"studentId":%d,"assessmentId":%d,"attempt":1,"value":8.5},
                                  {"studentId":%d,"assessmentId":%d,"attempt":1,"value":8.5},
                                  {"studentId":%d,"assessmentId":%d,"attempt":1,"value":8.5},
                                  {"studentId":%d,"assessmentId":%d,"attempt":1,"value":8.5}
                                ]}
                                """.formatted(t1, initNewToan.get("version").asLong(),
                                stuId, nCk,
                                peerId, nTx1, peerId, nTx2, peerId, nTx3, peerId, nTx4, peerId, nGk, peerId, nCk)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");

        for (JsonNode stNode : savedNewToan.get("students")) {
            if (stNode.get("studentId").asLong() == stuId) {
                // (8+8+8+8 + 0*2 + 8*3)/9 = 56/9 = 6.222... -> 6.2, complete = true!
                assertEquals(new BigDecimal("6.2"), stNode.get("result").get("average").decimalValue());
                assertThat(stNode.get("result").get("complete").asBoolean()).isTrue();
            }
        }

        JsonNode lockedNewToan = JSON.readTree(mvc.perform(put("/api/v1/grading/gradebooks/{c}/TOAN/status", c10A2)
                        .with(user(pGiaoVu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"termId\":" + t1 + ",\"version\":" + savedNewToan.get("version").asLong() + ",\"action\":\"LOCK\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        mvc.perform(put("/api/v1/grading/gradebooks/{c}/TOAN/status", c10A2)
                        .with(user(pGiaoVu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"termId\":" + t1 + ",\"version\":" + lockedNewToan.get("version").asLong() + ",\"action\":\"PUBLISH\"}"))
                .andExpect(status().isOk());

        fillAndPublishRemainingSubjects(c10A2, t1, t2, stuId, peerId, subjectTeachers, pGiaoVu);

        // GVCN lớp mới 10A2 cập nhật tiếp rèn luyện HK1 (version=1) và HK2 (version=0) không bị lỗi 409 STALE_VERSION
        mvc.perform(put("/api/v1/grading/classes/{c}/conduct/{s}", c10A2, stuId)
                        .with(user(pGvcn2)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"termId\":" + t1 + ",\"version\":1,\"conductResult\":\"TOT\",\"homeroomComment\":\"Hòa nhập tốt ở 10A2\"}"))
                .andExpect(status().isOk());
        mvc.perform(put("/api/v1/grading/classes/{c}/conduct/{s}", c10A2, stuId)
                        .with(user(pGvcn2)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"termId\":" + t2 + ",\"version\":0,\"conductResult\":\"TOT\",\"homeroomComment\":\"Cả năm tốt\"}"))
                .andExpect(status().isOk());

        // 4. Điểm danh thêm 25 ngày nghỉ ở lớp mới 10A2 trong HK2 -> tổng cả năm = 20 + 25 = 45 buổi -> LEN_LOP
        java.time.LocalDate baseT2 = java.time.LocalDate.of(2027, 2, 1);
        for (int i = 0; i < 25; i++) {
            java.time.LocalDate d = baseT2.plusDays(i);
            Long sId = jdbc.queryForObject("INSERT INTO attendance_sessions(class_id,session_date,session_type) VALUES (?,?,'MORNING') RETURNING id", Long.class, c10A2, d);
            jdbc.update("INSERT INTO attendance_records(session_id,student_id,status) VALUES (?,?,'UNEXCUSED_ABSENCE')", sId, stuId);
        }

        JsonNode res45 = JSON.readTree(mvc.perform(get("/api/v1/grading/students/{s}/results", stuId)
                        .param("academicYearId", y.toString()).with(user(pHt)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertEquals(20, res45.get("annual").get("excusedAbsences").asInt());
        assertEquals(25, res45.get("annual").get("unexcusedAbsences").asInt());
        assertEquals("LEN_LOP", res45.get("annual").get("promotionStatus").asText());

        // Thêm 1 ngày nghỉ thứ 46 -> chuyển ngay sang O_LAI (Điều 12 khoản 2 điểm b TT22)
        Long s46 = jdbc.queryForObject("INSERT INTO attendance_sessions(class_id,session_date,session_type) VALUES (?,'2027-05-10','MORNING') RETURNING id", Long.class, c10A2);
        jdbc.update("INSERT INTO attendance_records(session_id,student_id,status) VALUES (?,?,'EXCUSED_ABSENCE')", s46, stuId);

        JsonNode res46 = JSON.readTree(mvc.perform(get("/api/v1/grading/students/{s}/results", stuId)
                        .param("academicYearId", y.toString()).with(user(pHt)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertEquals(21, res46.get("annual").get("excusedAbsences").asInt());
        assertEquals(25, res46.get("annual").get("unexcusedAbsences").asInt());
        assertEquals("O_LAI", res46.get("annual").get("promotionStatus").asText());
    }

    private void fillAndPublishRemainingSubjects(
            Long classId, Long t1, Long t2, Long stu1Id, Long stu2Id,
            Map<String, Long> subjectTeachers, UserPrincipal pGiaoVu) throws Exception {
        for (Map.Entry<String, Long> entry : subjectTeachers.entrySet()) {
            String sub = entry.getKey();
            UserPrincipal teacher = principalOf(entry.getValue());
            for (Long termId : List.of(t1, t2)) {
                if ("TOAN".equals(sub) && termId.equals(t1)) {
                    continue;
                }
                JsonNode gb = JSON.readTree(mvc.perform(post("/api/v1/grading/gradebooks/{c}/{s}/initialize", classId, sub)
                                .with(user(teacher)).with(csrf())
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"termId\":" + termId + "}"))
                        .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");

                List<String> items = new ArrayList<>();
                for (JsonNode col : gb.get("columns")) {
                    long aId = col.get("assessmentId").asLong();
                    for (Long stId : List.of(stu1Id, stu2Id)) {
                        if ("COMMENT".equals(gb.get("evaluationMode").asText())) {
                            items.add("{\"studentId\":" + stId + ",\"assessmentId\":" + aId + ",\"attempt\":1,\"commentValue\":\"DAT\"}");
                        } else {
                            String val = stId.equals(stu1Id) ? "9.2" : "7.0";
                            items.add("{\"studentId\":" + stId + ",\"assessmentId\":" + aId + ",\"attempt\":1,\"value\":" + val + "}");
                        }
                    }
                }
                String payload = "{\"termId\":" + termId + ",\"version\":" + gb.get("version").asLong()
                        + ",\"scores\":[" + String.join(",", items) + "]}";
                JsonNode afterSave = JSON.readTree(mvc.perform(put("/api/v1/grading/gradebooks/{c}/{s}/scores", classId, sub)
                                .with(user(teacher)).with(csrf())
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(payload))
                        .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");

                JsonNode afterLock = JSON.readTree(mvc.perform(put("/api/v1/grading/gradebooks/{c}/{s}/status", classId, sub)
                                .with(user(pGiaoVu)).with(csrf())
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"termId\":" + termId + ",\"version\":" + afterSave.get("version").asLong() + ",\"action\":\"LOCK\"}"))
                        .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");

                mvc.perform(put("/api/v1/grading/gradebooks/{c}/{s}/status", classId, sub)
                                .with(user(pGiaoVu)).with(csrf())
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"termId\":" + termId + ",\"version\":" + afterLock.get("version").asLong() + ",\"action\":\"PUBLISH\"}"))
                        .andExpect(status().isOk());
            }
        }
    }

    private static JsonNode findSubject(JsonNode subjects, String id) {
        for (JsonNode s : subjects) {
            if (id.equals(s.get("subjectId").asText())) {
                return s;
            }
        }
        throw new AssertionError("Missing subject " + id);
    }
}
